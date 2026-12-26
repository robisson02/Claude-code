// SPDX-License-Identifier: GPL-3.0-only
package fr.trousseau.coffre

import java.io.File
import java.security.GeneralSecurityException
import java.text.Normalizer
import java.util.Base64
import javax.crypto.Cipher
import javax.crypto.SecretKeyFactory
import javax.crypto.spec.GCMParameterSpec
import javax.crypto.spec.PBEKeySpec
import javax.crypto.spec.SecretKeySpec
import kotlin.random.Random
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Test

/** Sauvegardes abîmées, hostiles, venues du coffre web, restaurées deux fois ou par-dessus un coffre qui a changé. */
class RestaurationTest : BancCoffre() {
    private val phrase = "quatre mots jamais réunis"

    /** Une sauvegarde faite sans notre code, avec n'importe quel contenu. */
    private fun boite(clair: String, tours: Int = 100_000, format: String? = "trousseau"): ByteArray {
        val sel = Random.nextBytes(16); val iv = Random.nextBytes(12)
        val cle = SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256").generateSecret(PBEKeySpec(phrase.toCharArray(), sel, tours, 256)).encoded
        val ct = Cipher.getInstance("AES/GCM/NoPadding").run { init(Cipher.ENCRYPT_MODE, SecretKeySpec(cle, "AES"), GCMParameterSpec(128, iv)); doFinal(clair.toByteArray()) }
        fun b(o: ByteArray) = Base64.getEncoder().encodeToString(o)
        val fin = if (format == null) "" else ""","format":"$format""""
        return """{"v":1,"kdf":"PBKDF2-SHA256","iter":$tours,"salt":"${b(sel)}","iv":"${b(iv)}","ct":"${b(ct)}"$fin}""".toByteArray()
    }
    private fun fiche(nom: String, parties: String, categorie: String = "MOT_DE_PASSE") = """{"categorie":"$categorie","nom":"$nom","parties":{$parties}}"""
    private fun fiches(vararg f: String) = """{"fiches":[${f.joinToString(",")}]}"""
    private fun lue(clair: String) = AncienneSauvegarde.dechiffrer(boite(clair), phrase)
    private fun importer(cle: ByteArray, contenus: List<Contenu>) = coffre.importer(cle, contenus).let { listOf(it.ajoutees, it.dejaLa) }

    // ----- ce qui arrive vraiment à une sauvegarde -----

    /** Faits par la vraie page docs/coffre dans Chromium ; les mots de passe sont ceux que la page affichait. */
    @Test fun `les exports de la vraie page web`() {
        fun fichier(nom: String) = File("src/test/resources/$nom").readBytes()
        val lues = AncienneSauvegarde.dechiffrer(fichier("coffre-web.json"), "Clé d'été à Noël 2026")
        assertEquals(listOf(
            mdp("Banque des Exemples", "lv0P=bH^"),
            mdp("Boutique \"Exemple\" \\ <b>", "79R5+ZvgBqphsl3_EIXGhZ#95_JIGj#xWUT#%lenS=t74TmequcDU~Hj$&$2+pAO"),
            mdp("Épicerie « Fictive » 😀", "H44g&jW0pK9g7ZdCBNq0A5Bx"),
            mdp("Banque des Exemples", "~@N^9l~~dFSkX7+R"),
        ).map { it.propre() }, lues)
        val cle = cle()
        assertEquals(listOf(4, 0), importer(cle, lues))
        assertEquals("deux fois le même fichier", listOf(0, 4), importer(cle, lues))
        relancer()
        assertEquals("deux fiches du même nom, chacune son mot de passe", setOf("lv0P=bH^", "~@N^9l~~dFSkX7+R"),
            coffre.toutOuvrir(cle).filter { it.nom.startsWith("Banque") }.map { it.parties[Partie.MOT_DE_PASSE] }.toSet())
        // La page n'arrange pas les accents du code : créé avec des « é » en deux morceaux, il doit s'ouvrir quand même.
        for (forme in Normalizer.Form.entries) assertEquals("$forme", "9DqB7kZL8sbba\$q+",
            AncienneSauvegarde.dechiffrer(fichier("coffre-web-nfd.json"), Normalizer.normalize("Clé d'été à Noël 2026", forme)).single().parties[Partie.MOT_DE_PASSE])
    }

    /** Ce qui ne se voit pas en recopiant la phrase notée sur un papier ne doit pas enfermer la personne dehors. */
    @Test fun `une phrase retapee avec d'autres espaces ou une autre apostrophe`() {
        val octets = AncienFichier.chiffrer(listOf(banque.propre()), "  l'été à  la mer\u00A0! ")
        for (p in listOf("l'été à la mer !", "l’été à la mer\u202F!", " l'e\u0301te\u0301 a\u0300 la  mer ! "))
            assertEquals(p, listOf(banque.propre()), AncienneSauvegarde.dechiffrer(octets, p))
        for (p in listOf("l'ete a la mer !", "L'été à la mer !", "l'été à la mer", ""))
            assertThrows(p, MauvaisSecret::class.java) { AncienneSauvegarde.dechiffrer(octets, p) }
    }

    @Test fun `une fiche abimee n'empeche pas de sauvegarder les autres`() {
        val cle = cle()
        val a = coffre.enregistrer(cle, null, banque); coffre.enregistrer(cle, null, carte)
        val scelle = Base64.getEncoder().encodeToString(a.scelle)
        fichier.writeText(fichier.readText().replace(scelle, scelle.replaceRange(30, 31, if (scelle[30] == 'A') "B" else "A")))
        relancer()
        assertThrows(GeneralSecurityException::class.java) { coffre.ouvrir(cle, a.id) }
        assertEquals(listOf(Contenu(Categorie.MOT_DE_PASSE, banque.nom, mapOf(Partie.IDENTIFIANT to "marie.exemple")), carte.propre()), coffre.toutOuvrir(cle))
    }

    @Test fun `cle perdue, deux fiches du meme nom retrouvent chacune son secret`() {
        var cle = cle()
        val jumelles = listOf(mdp("Boutique", "premier-secret"), mdp("Boutique", "second-secret")).map { it.propre() }
        for (c in jumelles) coffre.enregistrer(cle, null, c)
        val sauvegarde = coffre.toutOuvrir(cle)
        FauxMagasin.cles.clear(); coffre.abandonnerSecretsPerdus(); cle = cle()
        val incomplete = coffre.toutOuvrir(cle) // sauvegarde faite pendant que tout est à compléter
        assertEquals(listOf(2, 0), importer(cle, sauvegarde))
        assertEquals(jumelles, coffre.toutOuvrir(cle))
        assertEquals("elle n'apporte rien : pas de fiche vide en plus", listOf(0, 2), importer(cle, incomplete))
        assertEquals(2, coffre.fiches.size)
    }

    @Test fun `un e-mail avec des morceaux en trop n'est ajoute qu'une fois`() {
        val cle = cle()
        val contenus = lue(fiches(fiche("Perso", """"EMAIL":"marie@exemple.fr","TITULAIRE":"x"""", "EMAIL")))
        assertEquals(listOf(1, 0), importer(cle, contenus))
        repeat(3) { assertEquals(listOf(0, 1), importer(cle, contenus)) }
    }

    @Test fun `restauration coupee en route, puis recommencee`() {
        val cle = cle()
        coffre.enregistrer(cle, null, courriel)
        val avant = fichier.readBytes()
        assertEquals(listOf(2, 0), importer(cle, listOf(banque, carte)))
        val apres = fichier.readBytes()
        for (n in 0..apres.size step 50) { // tué pendant l'écriture : rien n'est ajouté
            fichier.writeBytes(avant); File("$fichier.neuf").writeBytes(apres.copyOf(n)); relancer()
            assertEquals(listOf(courriel.propre()), coffre.toutOuvrir(cle))
        }
        assertEquals(listOf(2, 1), importer(cle, listOf(banque, carte, courriel)))
        assertEquals(listOf(0, 3), importer(cle, listOf(banque, carte, courriel)))
    }

    /** Des secrets de toutes les écritures : ce qui est relu est ce qui a été écrit, à la lettre près. */
    @Test fun `aller et retour de valeurs tirees au hasard`() {
        val hasard = Random(42)
        val lettres = "aé€œ\"\\/\u0000\n\t\u2028😀🏴󠁧󠁢󠁥󠁮󠁧󠁿\u0301\u202E'’{}[]:, ".codePoints().toArray()
        val contenus = List(300) { i ->
            val valeur = buildString { repeat(1 + hasard.nextInt(40)) { appendCodePoint(lettres[hasard.nextInt(lettres.size)]) } }
            mdp("Fiche $i", valeur, "id$i")
        }
        val cle = cle()
        for (c in contenus.take(100)) coffre.enregistrer(cle, null, c)
        relancer()
        assertEquals(contenus.take(100).map { it.propre() }, coffre.toutOuvrir(cle))
        for ((a, b) in contenus.take(100) zip coffre.toutOuvrir(cle)) assertEquals(a.parties[Partie.MOT_DE_PASSE], b.parties[Partie.MOT_DE_PASSE])
        assertEquals(contenus.map { it.propre() }, AncienneSauvegarde.dechiffrer(AncienFichier.chiffrer(contenus, phrase), phrase))
        for (c in contenus) assertEquals(c.propre(), c.propre().propre())
    }

    // ----- fichiers hostiles -----

    @Test fun `sauvegarde abimee n'importe ou, jamais un contenu faux`() {
        val bonne = boite(fiches(fiche("Banque", """"MOT_DE_PASSE":"abc"""")))
        val attendu = listOf(mdp("Banque", "abc").propre())
        assertEquals(attendu, AncienneSauvegarde.dechiffrer(bonne, phrase))
        val essais = bonne.indices.step(4).map { i -> bonne.copyOf().also { it[i] = (it[i].toInt() xor 1).toByte() } } +
            bonne.indices.step(11).map(bonne::copyOf)
        for (o in essais) try {
            assertEquals(attendu, AncienneSauvegarde.dechiffrer(o, phrase)) // un octet sans importance
        } catch (e: MauvaisSecret) {
        } catch (e: FichierInconnu) {
        }
    }

    @Test fun `contenus hostiles refuses sans planter`() {
        val profond = "[".repeat(1_000_000)
        for (clair in listOf("", "null", "[]", "{}", """{"fiches":{}}""", """{"fiches":[$profond""", """{"x":$profond,"fiches":[]}""",
            fiches(fiche("Maison", """"MOT_DE_PASSE":"a"""", "WIFI")), fiches(fiche("Maison", """"REMARQUE":"a"""")),
            fiches(fiche("Maison", """"MOT_DE_PASSE":null""")), """{"items":[{"title":"a","pw":"b"}]}""")) {
            val e = assertThrows(clair.take(60), FichierInconnu::class.java) { lue(clair) }
            assertEquals("rien du contenu dans l'erreur", null, e.message ?: e.cause)
        }
        assertFalse(AncienneSauvegarde.reconnait("{\"v\":1,\"x\":$profond".toByteArray()))
        assertFalse(AncienneSauvegarde.reconnait(profond.toByteArray()))
        for (tours in listOf("2147483647", "99999999999999999999", "-600000", "0", "99999", "null")) {
            val octets = String(boite(fiches())).replace("100000", tours).toByteArray()
            assertFalse(tours, AncienneSauvegarde.reconnait(octets))
            assertThrows(FichierInconnu::class.java) { AncienneSauvegarde.dechiffrer(octets, phrase) }
        }
    }

    @Test fun `noms trompeurs ou demesures`() {
        val demesure = "N" + "😀".repeat(500_000)
        val lues = lue(fiches(
            fiche("""\u202Etnemeriv\u202C ed\u2066 euqnaB""", """"IDENTIFIANT":"marie\r\nexemple","MOT_DE_PASSE":"a\nb""""),
            fiche("""Ligne 1\n\n\nLigne 2\u0000\u2028fin""", """"MOT_DE_PASSE":"c""""),
            fiche("""\u202E\u200F""", """"MOT_DE_PASSE":"d""""),
            fiche(demesure, """"IDENTIFIANT":"$demesure","MOT_DE_PASSE":"e""""),
            fiche("""Famille 👩‍👧 et été""", """"MOT_DE_PASSE":"f""""),
            fiche("""Moitié \uD83D""", """"MOT_DE_PASSE":"g""""),
        ))
        assertEquals("aucun caractère qui retourne ou coupe le texte", listOf("tnemeriv ed euqnaB", "Ligne 1   Ligne 2  fin", "Sans titre"), lues.take(3).map { it.nom })
        assertEquals("marie  exemple", lues[0].visible)
        assertEquals("le mot de passe reste tel quel", "a\nb", lues[0].parties[Partie.MOT_DE_PASSE])
        assertTrue("la liste doit rester utilisable", lues[3].nom.length <= 1000 && lues[3].visible.length <= 1000)
        assertEquals(listOf("Famille 👩‍👧 et été", "Moitié"), lues.drop(4).map { it.nom })
        val cle = cle()
        assertEquals(listOf(6, 0), importer(cle, lues))
        relancer()
        assertEquals(listOf(0, 6), importer(cle, lues))
        assertEquals(lues, AncienneSauvegarde.dechiffrer(AncienFichier.chiffrer(coffre.toutOuvrir(cle), phrase), phrase))
    }

    // ----- la taille -----

    @Test fun `trente mille fiches dans une sauvegarde hostile`() {
        val octets = boite(fiches(*Array(30_000) { fiche("n$it", """"MOT_DE_PASSE":"$it"""") }))
        assertTrue("l'appli lit jusqu'à 5 Mo", octets.size < 5_000_000)
        val lues = AncienneSauvegarde.dechiffrer(octets, phrase)
        val cle = cle()
        val debut = System.nanoTime()
        assertEquals(listOf(30_000, 0), importer(cle, lues))
        val duree = (System.nanoTime() - debut) / 1_000_000
        assertTrue("$duree ms : le temps ne doit pas croître comme le carré du nombre de fiches", duree < 4_000)
    }
}

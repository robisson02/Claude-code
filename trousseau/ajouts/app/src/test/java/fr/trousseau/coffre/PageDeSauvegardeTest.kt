// SPDX-License-Identifier: GPL-3.0-only
package fr.trousseau.coffre

import java.io.File
import java.security.MessageDigest
import java.util.Base64
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Test

/** La page de sauvegarde, sans rien d'Android : ce qui l'ouvre, ce qui ne l'ouvre pas. Toutes les valeurs sont inventées. */
class PageDeSauvegardeTest {
    private val gabarit get() = UnePage.gabarit
    private val cleDuCoffre = Enveloppe.nouvelleCle()
    private val question = UnePage.QUESTION
    private val reponse = UnePage.REPONSE
    private val motDePasse = UnePage.MOT_DE_PASSE

    private val contenus = listOf(
        Contenu(Categorie.MOT_DE_PASSE, "Banque « des » Exemples", mapOf(Partie.IDENTIFIANT to "marie", Partie.MOT_DE_PASSE to "é\"\\ €😀</script> ")),
        Contenu(Categorie.CARTE, "Carte bleue", mapOf(Partie.NUMERO to "4242424242424242", Partie.EXPIRATION to "05/2031", Partie.CVC to "737")),
        Contenu(Categorie.EMAIL, "Perso", mapOf(Partie.EMAIL to "marie@exemple.fr")),
    )
    private fun fiche(i: Int, c: Contenu, cle: ByteArray = cleDuCoffre) =
        Fiche("fiche-$i", c.categorie, c.nom, c.visible, c.sceller(cle, "fiche-$i"), modifiee = 1, utilisee = 5, applis = listOf("com.exemple.boutique"))
    private val fiches = contenus.mapIndexed { i, c -> fiche(i, c) }

    private val posee by lazy { PageDeSauvegarde.poser(question, reponse, motDePasse, cleDuCoffre, PEU_DE_TOURS) }
    private fun ecrire(f: List<Fiche> = fiches, p: SerrurePosee = posee, quand: Long = 1_798_300_800_000) =
        PageDeSauvegarde.ecrire(gabarit, p.serrure, p.cle, f, quand)
    private fun lue(octets: ByteArray) = requireNotNull(PageDeSauvegarde.lire(octets)) { "page non reconnue" }

    // ----- aller et retour -----

    @Test fun `aller et retour`() {
        val octets = ecrire()
        val lue = lue(octets)
        assertEquals(question, lue.question)
        assertEquals(contenus, lue.ouvrir(reponse, motDePasse))
        val texte = octets.decodeToString().substringAfter("id=\"donnees\">").substringBefore("</script")
        for (secret in listOf("Banque", "Carte bleue", "marie", "424242", "05/2031", "MOT_DE_PASSE", "Mamie", "mamiecoeur", "quatre mots", "com.exemple.boutique"))
            assertFalse("« $secret » se lit dans le fichier", secret in texte)
    }

    /**
     * Écrite par un programme Python qui ne partage rien avec Trousseau, puis refaite par Trousseau, avec son vrai nombre de tours.
     * De vrais navigateurs ouvrent ensuite celle-ci. Voir trousseau/page.
     */
    @Test fun `une page faite d'apres la seule description du format`() {
        val dePython = gabarit.replace("@DONNEES@", File("src/test/resources/sauvegarde-python.json").readText().trim().replace("<", "\\u003c"))
        val fiches = lue(dePython.toByteArray()).ouvrir(" mamie cœur d’été", "quatre  mots jamais réunis ")
        assertEquals(9, fiches.size)
        assertEquals(mapOf(Partie.IDENTIFIANT to "marie.exemple", Partie.MOT_DE_PASSE to "Tulipe-42 zkQ!é<b>"), fiches[0].parties)
        assertEquals("  deux espaces  ", fiches[2].parties[Partie.MOT_DE_PASSE])
        assertEquals("</script><script>alert(1)</script>", fiches[3].parties[Partie.MOT_DE_PASSE])
        assertEquals("perdue avant : il reste ce qui se voyait", mapOf(Partie.IDENTIFIANT to "ancien"), fiches[4].parties)
        assertEquals("4242424242424242", fiches[5].parties[Partie.NUMERO])
        assertEquals(mapOf(Partie.EMAIL to "marie@exemple.fr"), fiches[7].parties)

        val rangees = fiches.mapIndexed { i, c -> fiche(i, c).let { if (i == 4) it.copy(scelle = null) else it } }
        val page = ecrire(rangees, PageDeSauvegarde.poser(question, reponse, motDePasse, cleDuCoffre))
        assertTrue("\"iter\":2000000" in page.decodeToString())
        assertEquals(fiches, lue(page).ouvrir(reponse, motDePasse))
        File("build/essais").apply { mkdirs() }.resolve("Sauvegarde Trousseau.html").writeBytes(page)
    }

    @Test fun `une fiche abimee n'empeche pas de lire les autres`() {
        val abimee = fiches[0].copy(scelle = fiches[0].scelle!!.clone().also { it[40] = (it[40] + 1).toByte() })
        val dUneAutreCle = fiche(9, contenus[1], Enveloppe.nouvelleCle())
        val lues = lue(ecrire(listOf(abimee, dUneAutreCle, fiches[1]))).ouvrir(reponse, motDePasse)
        assertEquals(listOf(mapOf(Partie.IDENTIFIANT to "marie"), emptyMap(), contenus[1].parties), lues.map { it.parties })
    }

    // ----- ce qui l'ouvre -----

    /** Le même tableau que pour la page dans un navigateur : trousseau/page le vérifie là-bas. */
    @Test fun `ce qui ne compte pas dans ce qu'on tape`() {
        for (cas in Json.parseToJsonElement(File("src/test/resources/normalisation.json").readText()).jsonArray.map { it.jsonObject }) {
            val (champ, entree, sortie) = listOf("champ", "entree", "sortie").map { cas.getValue(it).jsonPrimitive.content }
            assertEquals("$champ : $entree", sortie, if (champ == "reponse") PageDeSauvegarde.reponseNette(entree) else PageDeSauvegarde.motDePasseNet(entree))
        }
    }

    @Test fun `la bonne reponse et le bon mot de passe, tous les deux`() {
        val page = lue(ecrire())
        for ((r, m) in listOf(
            "mamie coeur d ete" to motDePasse, "MAMIE CŒUR D’ÉTÉ !" to " quatre  mots jamais re\u0301unis\n",
            reponse to "quatre mots jamais reunis", reponse to "Quatre Mots Jamais Réunis", reponse to "quatremotsjamaisreunis",
        )) assertEquals(contenus, page.ouvrir(r, m))
        for ((r, m) in listOf(
            "Mamie" to motDePasse, "" to motDePasse, reponse to "", reponse to "quatre mots jamais réuni", reponse to "quatre mots, jamais réunis",
            motDePasse to reponse, "" to "$reponse\n$motDePasse", "$reponse\n$motDePasse" to "", "mamiecoeurdete\nquatre" to "mots jamais réunis",
        )) assertThrows("$r / $m", MauvaisSecret::class.java) { page.ouvrir(r, m) }
    }

    /** Le dernier garde-fou : avec rien, tout le monde l'ouvrirait. */
    @Test fun `pas de serrure sans reponse ni mot de passe`() {
        for ((r, m) in listOf("" to motDePasse, " ! " to motDePasse, reponse to "", reponse to " \u200B\u0301 ", "" to ""))
            assertThrows("$r / $m", IllegalArgumentException::class.java) { PageDeSauvegarde.poser(question, r, m, cleDuCoffre, PEU_DE_TOURS) }
    }

    @Test fun `deux serrures n'ont ni le meme sel ni la meme cle`() {
        val autre = PageDeSauvegarde.poser(question, reponse, motDePasse, cleDuCoffre, PEU_DE_TOURS)
        assertNotEquals(posee.serrure.salt, autre.serrure.salt); assertNotEquals(posee.serrure.cles, autre.serrure.cles)
        assertFalse(posee.cle.contentEquals(autre.cle))
        assertNotEquals("deux écritures non plus", String(ecrire()), String(ecrire()))
    }

    // ----- fichiers abîmés ou trafiqués -----

    private val donnees get() = ecrire().decodeToString()
    private fun String.changer(champ: String, quoi: (String) -> String) = Regex("\"$champ\":\"?([^\",}]*)").let { r ->
        val g = requireNotNull(r.find(this)?.groups?.get(1)) { champ }
        replaceRange(g.range, quoi(g.value))
    }
    private fun String.uneLettre(i: Int) = replaceRange(i, i + 1, if (this[i] == 'A') "B" else "A")

    @Test fun `rien de trafique ne s'ouvre`() {
        val bon = donnees
        for (champ in listOf("question", "salt", "cles", "contenu")) for (ou in listOf(0, 5, 20)) {
            val page = PageDeSauvegarde.lire(bon.changer(champ) { it.uneLettre(ou.coerceAtMost(it.length - 3)) }.toByteArray())
            assertThrows("$champ, $ou", Exception::class.java) { requireNotNull(page).ouvrir(reponse, motDePasse) }
                .let { assertTrue("$champ : $it", it is MauvaisSecret || it is FichierInconnu) }
        }
        assertThrows(MauvaisSecret::class.java) { lue(bon.changer("iter") { "150000" }.toByteArray()).ouvrir(reponse, motDePasse) }
        // le contenu d'une autre sauvegarde de la même personne, avec la même serrure ou non
        val autre = PageDeSauvegarde.poser(question, reponse, motDePasse, cleDuCoffre, PEU_DE_TOURS)
        val contenuDAilleurs = Regex("\"contenu\":\"([^\"]*)").find(ecrire(p = autre).decodeToString())!!.groupValues[1]
        assertThrows(FichierInconnu::class.java) { lue(bon.changer("contenu") { contenuDAilleurs }.toByteArray()).ouvrir(reponse, motDePasse) }
    }

    @Test fun `ce qui n'est pas une page de Trousseau`() {
        val bon = donnees
        assertNotNull(PageDeSauvegarde.lire(bon.toByteArray()))
        val profond = "[".repeat(1_000_000)
        val mauvais = mapOf(
            "vide" to "", "le gabarit" to gabarit, "coupée dans les données" to bon.take(bon.indexOf("\"contenu\"") + 40), "sans la fin" to bon.take(bon.lastIndexOf("</script") - 5).substringBeforeLast("id=\"donnees\">") + "id=\"donnees\">{",
            "un autre json" to "<script type=\"application/json\" id=\"donnees\">{\"v\":1}</script>", "un ancien fichier" to AncienFichier.chiffrer(emptyList(), motDePasse, 100_000).decodeToString(),
            "profond" to "<script type=\"application/json\" id=\"donnees\">{\"x\":$profond}</script>",
            "version" to bon.changer("v") { "2" }, "format" to bon.changer("format") { "autre" }, "kdf" to bon.changer("kdf") { "PBKDF2-SHA1" },
            "trop peu de tours" to bon.changer("iter") { "1000" }, "trop de tours" to bon.changer("iter") { "2147483647" }, "tours illisibles" to bon.changer("iter") { "99999999999" },
            "sel court" to bon.changer("salt") { "AAAA" }, "sel illisible" to bon.changer("salt") { "***" }, "clés vides" to bon.changer("cles") { "" }, "contenu vide" to bon.changer("contenu") { "" },
        )
        for ((quoi, texte) in mauvais) assertNull(quoi, PageDeSauvegarde.lire(texte.toByteArray()))
    }

    /** Aucune erreur ne cite ce qu'elle a lu. */
    @Test fun `un contenu inattendu ne sort pas dans l'erreur`() {
        val e = assertThrows(FichierInconnu::class.java) {
            val fausse = posee.serrure
            val page = ecrire().decodeToString().changer("contenu") { sceller(posee.cle, """{"quand":1,"fiches":[{"secret":"Tulipe"}]}""", "trousseau-page|1|contenu|${fausse.cles}") }
            lue(page.toByteArray()).ouvrir(reponse, motDePasse)
        }
        assertNull(e.message); assertNull(e.cause)
    }
    private fun sceller(cle: ByteArray, clair: String, lien: String): String {
        val iv = ByteArray(12) { 7 }
        val moteur = javax.crypto.Cipher.getInstance("AES/GCM/NoPadding")
        moteur.init(1, javax.crypto.spec.SecretKeySpec(cle, "AES"), javax.crypto.spec.GCMParameterSpec(128, iv)); moteur.updateAAD(lien.toByteArray())
        return Base64.getEncoder().encodeToString(iv + moteur.doFinal(clair.toByteArray()))
    }

    @Test fun `une question hostile reste une question`() {
        for (q in listOf("</script><script>alert(1)</script>", "<!--<script>", "\"}, \\\" \u2028 & &lt; @DONNEES@", "🐈?")) {
            val p = PageDeSauvegarde.poser(q, reponse, motDePasse, cleDuCoffre, PEU_DE_TOURS)
            val texte = ecrire(p = p).decodeToString()
            assertEquals(q, lue(texte.toByteArray()).question); assertEquals(contenus, lue(texte.toByteArray()).ouvrir(reponse, motDePasse))
            assertEquals("rien n'est sorti des données", Regex("<script").findAll(gabarit).count(), Regex("<script").findAll(texte).count())
        }
    }

    // ----- ce qui fait réécrire le fichier -----

    @Test fun `l'empreinte ne change qu'avec ce qui compte`() {
        fun e(f: List<Fiche> = fiches, g: String = gabarit, s: Serrure = posee.serrure) = PageDeSauvegarde.empreinte(g, s, f)
        assertEquals("servir n'est pas changer", e(), e(fiches.map { it.copy(utilisee = 99, applis = emptyList()) }))
        val autres = listOf(e(fiches.drop(1)), e(fiches.reversed()), e(listOf(fiches[0].copy(nom = "x")) + fiches.drop(1)), e(g = "$gabarit "),
            e(s = PageDeSauvegarde.poser(question, reponse, motDePasse, cleDuCoffre, PEU_DE_TOURS).serrure))
        assertEquals(6, (autres + e()).toSet().size)
    }

    @Test fun `deja ecrit, ou pas`() {
        val octets = ecrire(quand = 1234)
        fun deja(o: ByteArray = octets, g: String = gabarit, f: List<Fiche> = fiches, p: SerrurePosee = posee) = PageDeSauvegarde.dejaEcrit(o, g, p.serrure, p.cle, f)
        assertEquals(1234L, deja()); assertEquals("des espaces à la fin", 1234L, deja(octets + "   ".toByteArray()))
        assertNull(deja(f = fiches.drop(1))); assertNull("une nouvelle page", deja(g = gabarit.replace("Trousseau", "Autre")))
        assertNull("coupé", deja(octets.copyOf(octets.size / 2))); assertNull(deja(ByteArray(0)))
        assertNull(deja(p = PageDeSauvegarde.poser(question, reponse, motDePasse, cleDuCoffre, PEU_DE_TOURS)))
        assertNull("abîmé", deja(octets.decodeToString().changer("contenu") { it.uneLettre(30) }.toByteArray()))
    }

    // ----- la page elle-même -----

    /** Le navigateur ne lance que ce script-là : un changement de la page sans refaire son empreinte la rendrait muette. */
    @Test fun `la page n'autorise que son propre script, et ne parle a personne`() {
        assertEquals(1, Regex("@DONNEES@").findAll(gabarit).count())
        val regle = requireNotNull(Regex("http-equiv=\"Content-Security-Policy\" content=\"([^\"]*)\"").find(gabarit)).groupValues[1]
        val script = requireNotNull(Regex("<script>(.*?)</script>", RegexOption.DOT_MATCHES_ALL).find(gabarit)).groupValues[1]
        val empreinte = Base64.getEncoder().encodeToString(MessageDigest.getInstance("SHA-256").digest(script.toByteArray()))
        assertTrue(regle, "default-src 'none'" in regle && "script-src 'sha256-$empreinte'" in regle && "unsafe" !in regle.substringAfter("script-src").substringBefore(";"))
        assertTrue("avant tout le reste", gabarit.indexOf("Content-Security-Policy") < gabarit.indexOf("<style") && gabarit.indexOf("<style") < gabarit.indexOf("<script"))
        assertTrue("les accents dès le début", gabarit.toByteArray().decodeToString().indexOf("charset") in 1..1000)
        val adresses = Regex("https?://[^\"' )<]+").findAll(gabarit).map { it.value }.toSet() - "http://www.w3.org/2000/svg"
        assertEquals("aucune adresse", emptySet<String>(), adresses)
        assertFalse(Regex("""\b(fetch|XMLHttpRequest|WebSocket|sendBeacon|eval|innerHTML|localStorage|sessionStorage|document\.cookie)\b""").containsMatchIn(script))
    }

    private companion object { const val PEU_DE_TOURS = 100_000 }
}

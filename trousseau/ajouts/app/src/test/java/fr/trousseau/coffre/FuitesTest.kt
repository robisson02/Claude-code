// SPDX-License-Identifier: GPL-3.0-only
package fr.trousseau.coffre

import android.content.Context
import helium314.keyboard.latin.utils.Log
import java.io.File
import java.security.GeneralSecurityException
import java.util.Base64
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Test
import org.robolectric.shadows.ShadowLog

/** Aucune valeur dans une erreur, un journal, un texte de débogage, ni un fichier hors du dossier du coffre. */
class FuitesTest : BancCoffre() {
    private val secrets = listOf("Tulipe", "4242424242424242", "4242 4242", "05/2031", "MARIE EXEMPLE", "Kravolin")
    private val prives = secrets + listOf("Banque des Exemples", "marie.exemple", "marie@exemple.fr")
    private fun sansValeur(quoi: String, texte: String) = prives.forEach { assertFalse("$quoi : « $it » dans $texte", it in texte) }

    @Test fun `un contenu inattendu ne fait pas sortir le secret dans l'erreur`() {
        val cle = cle()
        val a = coffre.enregistrer(cle, null, banque)
        for (clair in listOf("""{"MOT_DE_PASSE":"Tulipe","REMARQUE":"Kravolin"}""", """{"MOT_DE_PASSE":["Kravolin"]}""", "Kravolin", """{"MOT_DE_PASSE":"Tulipe""")) {
            val autre = Enveloppe.sceller(cle, a.id, clair.toByteArray()) // d'une version plus récente, par exemple
            fichier.writeText(fichier.readText().replace(Base64.getEncoder().encodeToString(coffre.fiches[0].scelle), Base64.getEncoder().encodeToString(autre)))
            relancer()
            sansValeur("erreur", assertThrows(GeneralSecurityException::class.java) { coffre.ouvrir(cle, a.id) }.stackTraceToString())
            coffre.toutOuvrir(cle); coffre.importer(cle, listOf(courriel)); coffre.supprimer(coffre.fiches[1].id)
        }
    }

    @Test fun `toute une vie du coffre sans une valeur hors de son dossier`() {
        val cle = cle()
        val erreurs = mutableListOf<Throwable>()
        fun essayer(bloc: () -> Unit) { try { bloc() } catch (e: Exception) { erreurs += e } }
        val ids = listOf(banque, carte, courriel).map { coffre.enregistrer(cle, null, it).id }
        val octets = AncienFichier.chiffrer(coffre.toutOuvrir(cle), "Kravolin et Tulipe")
        val etat = coffre.etat.value
        essayer { coffre.enregistrer(null, null, banque) }
        essayer { coffre.enregistrer(ByteArray(32), null, carte) }
        essayer { coffre.ouvrir(ByteArray(32), ids[0]) }
        essayer { coffre.ouvrir(cle, "absente") }
        essayer { AncienneSauvegarde.dechiffrer(octets, "Kravolin") }
        essayer { AncienneSauvegarde.dechiffrer(octets.copyOf(80), "Kravolin et Tulipe") }
        File("$fichier.neuf").mkdirs(); essayer { coffre.enregistrer(cle, null, banque) }; File("$fichier.neuf").delete()
        coffre.importer(cle, AncienneSauvegarde.dechiffrer(octets, "Kravolin et Tulipe"))
        fichier.writeText(fichier.readText().drop(1)); essayer { relancer(); coffre.enregistrer(cle, null, banque) }
        assertEquals(8, erreurs.size)
        for (e in erreurs) sansValeur("erreur", e.stackTraceToString())
        sansValeur("texte", "$etat ${(etat as EtatCoffre.Lu).fiches} ${coffre.preparerCle(false)} $banque ${coffre.fiches} $coffre")
        sansValeur("journal d'Android", ShadowLog.getLogs().joinToString("\n") { "${it.msg} ${it.throwable?.stackTraceToString()}" })
        sansValeur("journal du clavier, joint aux rapports de plantage", Log.getLog().joinToString("\n"))
        val racines = listOf(app.dataDir, app.createDeviceProtectedStorageContext().dataDir, app.externalCacheDir!!.parentFile!!)
        for (f in racines.flatMap { it.walk() }.filter { it.isFile && !it.startsWith(dossier) }) sansValeur("$f", String(f.readBytes()))
        for (f in dossier.listFiles()!!) secrets.forEach { assertFalse("« $it » en clair dans $f", it in String(f.readBytes())) }
        assertTrue(app.getSharedPreferences("${app.packageName}_preferences", Context.MODE_PRIVATE).all.keys.none { "coffre" in it.lowercase() })
    }

    /** Échanger deux secrets, ou en remettre un sous un autre nom de fiche, se voit à l'ouverture. Les tirages ne se répètent pas. */
    @Test fun `secrets deplaces et tirages`() {
        val cle = cle()
        val fiches = List(200) { coffre.enregistrer(cle, null, mdp("Même nom", "même secret")) }
        assertEquals("jamais deux fois le même tirage", 200, fiches.map { it.scelle!!.copyOfRange(1, 13).toList() }.toSet().size)
        assertEquals("même secret, contenus tous différents", 200, fiches.map { it.scelle!!.toList() }.toSet().size)
        for ((a, b) in fiches.zipWithNext().take(20)) {
            assertNotEquals(a.id, b.id)
            assertThrows(GeneralSecurityException::class.java) { Enveloppe.ouvrir(cle, a.id, b.scelle!!) }
        }
    }
}

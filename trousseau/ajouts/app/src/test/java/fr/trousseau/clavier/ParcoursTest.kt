// SPDX-License-Identifier: GPL-3.0-only
package fr.trousseau.clavier

import android.hardware.biometrics.BiometricPrompt
import fr.trousseau.coffre.Categorie
import fr.trousseau.coffre.Contenu
import fr.trousseau.coffre.FausseFenetre
import fr.trousseau.coffre.Partie
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import kotlin.test.AfterTest
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertTrue

/** Des gestes qui s'enchaînent, comme une personne qui hésite. */
@RunWith(RobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = [36], qualifiers = "fr-w360dp-h780dp-xhdpi", shadows = [FausseFenetre::class])
class ParcoursTest {
    private lateinit var appli: Appli
    @AfterTest fun fermer() = appli.fermer()

    private fun motDePasse(nom: String, valeur: String = "tulipe") = Contenu(Categorie.MOT_DE_PASSE, nom, mapOf(Partie.MOT_DE_PASSE to valeur))

    @Test fun deuxFichesDuMemeNom() {
        appli = Appli(listOf(motDePasse("Banque", "a1")))
        appli.toucher("ajouter"); appli.ecrire("nom", "Banque"); appli.ecrire("motdepasse", "b2"); appli.toucher("enregistrer"); appli.doigt()
        assertEquals(listOf("Banque", "Banque"), appli.liste())
        appli.toucher("Banque"); appli.doigt(); appli.toucher("supprimer"); appli.toucher("Garder"); assertTrue(appli.la("copier_MOT_DE_PASSE"))
        appli.toucher("supprimer"); appli.toucher("confirmer", fois = 2)
        assertEquals(listOf("Banque"), appli.liste())
        appli.toucher("Banque"); appli.doigt(); appli.toucher("supprimer"); appli.toucher("confirmer")
        assertTrue(appli.la("ajouter_mot_de_passe"), "le coffre est de nouveau vide")
        appli.toucher("ajouter_mot_de_passe"); appli.ecrire("nom", "Banque"); appli.ecrire("motdepasse", "c3"); appli.toucher("enregistrer", fois = 2); appli.doigt()
        assertEquals("c3", appli.ouvrir("Banque").parties[Partie.MOT_DE_PASSE]); assertEquals(1, appli.coffre.fiches.size)
    }

    @Test fun nomsBizarres() {
        val noms = listOf("🏦 Banque d'à côté", "Œuvres & Cie", "École", "A".repeat(3_000), "  ".plus("Espaces ").plus(" "), "👩‍👩‍👧 Famille", "e", "1", "Zoé", "ça")
        appli = Appli(noms.map { motDePasse(it) })
        appli.ecrire("rechercher", "œuv"); assertEquals(listOf("Œuvres & Cie"), appli.liste())
        appli.ecrire("rechercher", "ECOLE"); assertEquals(listOf("École"), appli.liste())
        appli.ecrire("rechercher", "👩‍👩‍👧"); assertEquals(listOf("👩‍👩‍👧 Famille"), appli.liste())
        // on ouvre, on supprime : la recherche est toujours là, sans la fiche, et le retour l'efface avant de quitter
        appli.toucher("👩‍👩‍👧 Famille"); appli.doigt(); appli.toucher("supprimer"); appli.toucher("confirmer")
        assertTrue(appli.voit("Aucune fiche trouvée.")); appli.retour(); assertEquals("", appli.champ("rechercher")); assertFalse(appli.activite.isFinishing)
        // une de moins : plus de recherche, et toute la liste
        appli.ecrire("rechercher", "zoe"); appli.toucher("Zoé"); appli.doigt(); appli.toucher("supprimer"); appli.toucher("confirmer")
        assertFalse(appli.la("rechercher")); assertEquals(8, appli.coffre.fiches.size); assertTrue("École" in appli.liste())
    }

    /** Capteur bloqué, puis de nouveau libre : le formulaire attend, et rien n'est enregistré deux fois. */
    @Test fun capteurBloqueEnEnregistrant() {
        appli = Appli()
        appli.toucher("ajouter_mot_de_passe"); appli.ecrire("nom", "Banque"); appli.ecrire("motdepasse", "tulipe")
        for ((code, debut) in listOf(BiometricPrompt.BIOMETRIC_ERROR_LOCKOUT to "Trop d'essais.", BiometricPrompt.BIOMETRIC_ERROR_LOCKOUT_PERMANENT to "L'empreinte est bloquée.",
            BiometricPrompt.BIOMETRIC_ERROR_HW_UNAVAILABLE to "Le capteur d'empreinte", BiometricPrompt.BIOMETRIC_ERROR_NO_DEVICE_CREDENTIAL to "")) {
            appli.toucher("enregistrer"); appli.fenetre().rappel.onAuthenticationError(code, "x"); appli.attendre(); FausseFenetre.ouvertes.clear()
            assertTrue(appli.message.orEmpty().let { it.isNotEmpty() && it.startsWith(debut) }, "$code : ${appli.message}")
            appli.lireOk(); assertEquals("tulipe", appli.champ("motdepasse")); assertEquals(0, appli.coffre.fiches.size)
        }
        appli.toucher("enregistrer"); appli.doigt(); assertEquals(listOf("Banque"), appli.liste())
    }

    /** « Vérifiez le numéro » est à l'écran quand le téléphone tourne, puis quand l'appli est quittée. */
    @Test fun leDouteSurvitAuChangementDEcran() {
        appli = Appli()
        appli.toucher("ajouter_carte"); appli.ecrire("nom", "Carte bleue"); appli.ecrire("numero", "4242424242424241"); appli.ecrire("expiration", "1331"); appli.toucher("enregistrer")
        assertEquals("expiration", appli.curseur); assertFalse(appli.voit("Vérifiez le numéro"))
        appli.ecrire("expiration", ""); appli.toucher("enregistrer"); assertTrue(appli.voit("Vérifiez le numéro"))
        appli.refaire(); appli.tourner(); appli.quitter(); appli.revenir(); assertTrue(appli.voit("Vérifiez le numéro"))
        appli.toucher("confirmer", fois = 2); appli.doigt()
        assertEquals("4242424242424241", appli.ouvrir("Carte bleue").parties[Partie.NUMERO]); assertEquals(1, appli.coffre.fiches.size); assertTrue("Carte bleue" in appli.liste())
    }

    /** Partir du milieu de la liste vers les réglages et la sauvegarde, puis revenir. */
    @Test fun troisCentsFichesEtRetour() {
        appli = Appli((1..300).map { motDePasse("Site %03d".format(it)) })
        appli.ecrire("rechercher", "site 217"); appli.toucher("Site 217"); appli.doigt(); appli.toucher("modifier"); appli.ecrire("nom", "Zèbre"); appli.toucher("enregistrer")
        assertTrue("Zèbre" in appli.liste(), "la liste montre la fiche renommée : ${appli.liste()}"); assertTrue(FausseFenetre.ouvertes.isEmpty())
        appli.toucher("sauvegarde", fois = 2); assertTrue(appli.la("sauvegarder")); appli.retour(); assertTrue("Zèbre" in appli.liste(), "au même endroit")
        appli.toucher("reglages", fois = 2); appli.retour(); assertTrue("Zèbre" in appli.liste())
    }
}

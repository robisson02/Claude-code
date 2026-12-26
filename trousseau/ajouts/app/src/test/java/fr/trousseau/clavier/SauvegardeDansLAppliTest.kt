// SPDX-License-Identifier: GPL-3.0-only
package fr.trousseau.clavier

import android.app.Activity
import android.content.Intent
import android.net.Uri
import fr.trousseau.coffre.Contenu
import fr.trousseau.coffre.FausseFenetre
import fr.trousseau.coffre.FauxMagasin
import fr.trousseau.coffre.Sauvegarde
import java.io.File
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import kotlin.test.AfterTest
import kotlin.test.BeforeTest
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertNull
import kotlin.test.assertTrue

/** Une sauvegarde depuis l'icône de l'appli : vraie activité, vraie fenêtre d'empreinte, faux rangement de fichiers. */
@RunWith(RobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = [36], qualifiers = "fr-w360dp-h780dp-xhdpi", shadows = [FausseFenetre::class])
class SauvegardeDansLAppliTest {
    private lateinit var appli: Appli

    @BeforeTest fun preparer() = FauxRangement.installer(File(RuntimeEnvironment.getApplication().cacheDir, "rangement"))
    @AfterTest fun ranger() = appli.fermer()

    private fun ouvrir(fiches: List<Contenu> = Fiches.toutes, avant: () -> Unit = {}) { appli = Appli(fiches, avant = avant) }

    private fun fenetreDeFichiers() = shadowOf(appli.activite).peekNextStartedActivityForResult()

    /** La fenêtre de fichiers d'Android passe devant, puis rend [adresse]. */
    private fun choisir(adresse: Uri) {
        appli.attendre("la fenêtre de fichiers") { fenetreDeFichiers() != null }
        val demande = shadowOf(appli.activite).nextStartedActivityForResult.intent
        appli.pilote.pause().stop()
        shadowOf(appli.activite).receiveResult(demande, Activity.RESULT_OK, Intent().setData(adresse))
        appli.pilote.restart().start().resume(); appli.attendre()
    }
    private fun attendreTexte(texte: String) = appli.attendre("« $texte »") { appli.voit(texte) }

    private fun jusquAuChoixDeLEndroit() {
        appli.toucher("sauvegarde"); appli.toucher("sauvegarder")
        appli.ecrire("phrase", PHRASE)
        appli.toucher("continuer", fois = 2); appli.doigt()
        appli.attendre("la fenêtre de fichiers") { fenetreDeFichiers() != null }
    }

    @Test fun `faire une sauvegarde, de l'accueil a l'accueil`() {
        ouvrir()
        jusquAuChoixDeLEndroit()
        assertFalse(appli.protege, "la phrase n'est plus à l'écran")
        choisir(FauxRangement.fichier("s.json"))
        attendreTexte("Sauvegarde enregistrée.")
        appli.toucher("compris"); appli.retour()
        assertTrue(appli.textes().any { it.startsWith("Faite le ") && "changé" !in it }, appli.textes().toString())
        assertEquals(Fiches.toutes.toSet(), Sauvegarde.dechiffrer(FauxRangement.lire("s.json")!!, PHRASE).toSet())
    }

    @Test fun `cle perdue, d'une fiche a la fiche retrouvee`() {
        val sauvegarde = Sauvegarde.chiffrer(Fiches.toutes, PHRASE)
        ouvrir { FauxMagasin.cles.clear() }
        appli.toucher(Fiches.banque.nom)
        attendreTexte("Coffre")
        appli.toucher("restaurer"); appli.toucher("restaurer")
        choisir(FauxRangement.fichier("s.json", sauvegarde))
        attendreTexte("Phrase de la sauvegarde")
        appli.ecrire("phrase", PHRASE); appli.toucher("continuer")
        appli.doigt()
        attendreTexte("Sauvegarde restaurée.")
        appli.toucher("compris")
        appli.attendre("l'accueil") { appli.la("pastille_CARTE") }
        assertEquals(Fiches.banque, appli.ouvrir(Fiches.banque.nom)); assertEquals(Fiches.carte, appli.ouvrir(Fiches.carte.nom))
        assertEquals(4, appli.coffre.fiches.size)
    }

    @Test fun `Android ferme l'appli pendant le choix de l'endroit`() {
        ouvrir()
        jusquAuChoixDeLEndroit()
        val demande = shadowOf(appli.activite).nextStartedActivityForResult
        appli.mourir { it.activityResultRegistry.dispatchResult(demande.requestCode, Activity.RESULT_OK, Intent().setData(FauxRangement.fichier("s.json"))) }
        attendreTexte("Sauvegarde non enregistrée.")
        assertNull(FauxRangement.lire("s.json"), "le fichier vide passerait pour une sauvegarde")
        appli.toucher("compris"); appli.retour()
        assertTrue(appli.voit("Jamais faite"))
    }

    private companion object { const val PHRASE = "les cinq chats du jardin bleu" }
}

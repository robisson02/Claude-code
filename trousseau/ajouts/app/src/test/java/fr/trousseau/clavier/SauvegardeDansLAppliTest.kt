// SPDX-License-Identifier: GPL-3.0-only
package fr.trousseau.clavier

import android.app.Activity
import android.content.Intent
import android.net.Uri
import fr.trousseau.coffre.AncienFichier
import fr.trousseau.coffre.Categorie
import fr.trousseau.coffre.Coffre
import fr.trousseau.coffre.Contenu
import fr.trousseau.coffre.DerivationPressee
import fr.trousseau.coffre.FausseFenetre
import fr.trousseau.coffre.FauxMagasin
import fr.trousseau.coffre.Partie
import fr.trousseau.coffre.UnePage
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

/** La sauvegarde depuis l'icône de l'appli : vraie activité, vraie fenêtre d'empreinte, faux rangement de fichiers. */
@RunWith(RobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = [36], qualifiers = "fr-w360dp-h780dp-xhdpi", shadows = [FausseFenetre::class])
class SauvegardeDansLAppliTest {
    private lateinit var appli: Appli

    @BeforeTest fun preparer() { FauxRangement.installer(File(RuntimeEnvironment.getApplication().cacheDir, "rangement")); DerivationPressee.installer() }
    @AfterTest fun ranger() { appli.fermer(); DerivationPressee.retirer() }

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
        appli.toucher("sauvegarde"); appli.toucher("activer")
        appli.ecrire("question", UnePage.QUESTION); appli.ecrire("reponse", UnePage.REPONSE); appli.ecrire("mot_de_passe", UnePage.MOT_DE_PASSE)
        assertTrue(appli.protege)
        appli.toucher("continuer", fois = 2); appli.doigt()
        attendreTexte("Dans Google Drive")
        assertFalse(appli.protege, "plus rien de secret à l'écran")
        appli.toucher("endroit")
        appli.attendre("la fenêtre de fichiers") { fenetreDeFichiers() != null }
    }
    private fun surLOrdinateur() = UnePage.ouvrir(FauxRangement.lire("s.html")).toSet()

    @Test fun `activer la sauvegarde, de l'accueil a l'accueil`() {
        ouvrir()
        jusquAuChoixDeLEndroit()
        choisir(FauxRangement.fichier("s.html"))
        attendreTexte("Sauvegarde activée.")
        appli.toucher("compris"); appli.retour()
        assertTrue(appli.voit("À jour"), "${appli.textes()}")
        assertEquals(Fiches.toutes.toSet(), surLOrdinateur())
    }

    /** Une clé perdue : ce qui était dans la sauvegarde y reste, revient dans le coffre, et la sauvegarde continue. */
    @Test fun `cle perdue, d'une fiche a la fiche retrouvee`() {
        ouvrir()
        jusquAuChoixDeLEndroit(); choisir(FauxRangement.fichier("s.html")); attendreTexte("Sauvegarde activée.")
        appli.toucher("compris"); appli.retour()
        FauxMagasin.cles.clear()
        appli.toucher(Fiches.banque.nom)
        attendreTexte("Coffre")
        appli.toucher("restaurer"); appli.toucher("restaurer")
        choisir(Uri.parse("content://essai.rangement/s.html"))
        attendreTexte(UnePage.QUESTION)
        appli.ecrire("reponse", UnePage.REPONSE); appli.ecrire("mot_de_passe", UnePage.MOT_DE_PASSE); appli.toucher("continuer")
        appli.doigt()
        attendreTexte("Sauvegarde restaurée.")
        appli.toucher("Continuer"); attendreTexte("Sauvegarde activée."); appli.toucher("compris")
        assertTrue(appli.voit("À jour"), "${appli.textes()}")
        appli.retour()
        appli.attendre("l'accueil") { appli.la("pastille_CARTE") }
        assertEquals(Fiches.banque, appli.ouvrir(Fiches.banque.nom)); assertEquals(Fiches.carte, appli.ouvrir(Fiches.carte.nom))
        assertEquals(4, appli.coffre.fiches.size); assertEquals(Fiches.toutes.toSet(), surLOrdinateur())
    }

    /** Un fichier fait par une version d'avant. */
    @Test fun `cle perdue, avec une ancienne sauvegarde`() {
        val sauvegarde = AncienFichier.chiffrer(Fiches.toutes, "les cinq chats du jardin bleu")
        ouvrir { FauxMagasin.cles.clear() }
        appli.toucher(Fiches.banque.nom)
        attendreTexte("Coffre")
        appli.toucher("restaurer"); appli.toucher("restaurer")
        choisir(FauxRangement.fichier("s.json", sauvegarde))
        attendreTexte("Phrase de la sauvegarde")
        appli.ecrire("mot_de_passe", "les cinq chats du jardin bleu"); appli.toucher("continuer")
        appli.doigt()
        attendreTexte("Sauvegarde restaurée.")
        appli.toucher("compris")
        appli.attendre("l'accueil") { appli.la("pastille_CARTE") }
        assertEquals(Fiches.banque, appli.ouvrir(Fiches.banque.nom)); assertEquals(4, appli.coffre.fiches.size)
    }

    /** Sous trente fiches, personne ne verrait la ligne « Sauvegarde » : quand il y a quelque chose à faire, elle passe devant. */
    @Test fun `une sauvegarde arretee se voit des l'accueil`() {
        ouvrir((1..30).map { Contenu(Categorie.EMAIL, "Site n° %02d".format(it), mapOf(Partie.EMAIL to "adresse$it@exemple.fr")) }) {
            val coffre = Coffre.de(RuntimeEnvironment.getApplication())
            coffre.sauvegarde.ranger(FauxRangement.fichier("s.html"), coffre.preparerSauvegarde(Appli.cle(coffre), UnePage.QUESTION, UnePage.REPONSE, UnePage.MOT_DE_PASSE), false)
        }
        assertFalse(appli.la("sauvegarde"), "tout va bien : elle est en bas de la liste")
        FauxRangement.fichier("s.html", UnePage.faire(Fiches.toutes)); appli.coffre.supprimer(appli.id("Site n° 30"))
        assertTrue(appli.coffre.sauvegarde.mettreAJour()); appli.attendre()
        assertTrue(appli.la("sauvegarde")); assertTrue(appli.voit("Arrêtée"))
        val textes = appli.textes()
        assertTrue(textes.indexOf("Sauvegarde") < textes.indexOf("Site n° 01"), "$textes")
        appli.ecrire("rechercher", "site"); assertFalse(appli.la("sauvegarde")); appli.retour()
        appli.toucher("sauvegarde"); assertTrue(appli.voit("Ce fichier contient maintenant la sauvegarde d'un autre téléphone. Activez-en une nouvelle pour celui-ci."))
    }

    /** Fermée au milieu d'un changement, l'appli n'a rien pu en dire : l'accueil le dit, puis se tait. */
    @Test fun `un changement interrompu se voit des l'accueil`() {
        ouvrir {
            val coffre = Coffre.de(RuntimeEnvironment.getApplication())
            coffre.sauvegarde.ranger(FauxRangement.fichier("s.html"), coffre.preparerSauvegarde(Appli.cle(coffre), UnePage.QUESTION, UnePage.REPONSE, UnePage.MOT_DE_PASSE), false)
            coffre.sauvegarde.noterUnChangement(true)
        }
        val textes = appli.textes()
        assertTrue(textes.indexOf("Changement interrompu") in 0 until textes.indexOf(Fiches.banque.nom), "$textes")
        appli.toucher("sauvegarde"); attendreTexte("Changement interrompu.")
        appli.toucher("compris"); appli.attendre("c'est noté") { appli.coffre.sauvegarde.etat.value?.changement == false }
        appli.retour()
        assertTrue(appli.voit("À jour"), "${appli.textes()}"); assertFalse(appli.voit("Changement interrompu"))
    }

    @Test fun `Android ferme l'appli pendant le choix de l'endroit`() {
        ouvrir()
        jusquAuChoixDeLEndroit()
        val demande = shadowOf(appli.activite).nextStartedActivityForResult
        appli.mourir { it.activityResultRegistry.dispatchResult(demande.requestCode, Activity.RESULT_OK, Intent().setData(FauxRangement.fichier("s.html"))) }
        attendreTexte("Sauvegarde non enregistrée.")
        assertNull(FauxRangement.lire("s.html"), "le fichier vide passerait pour une sauvegarde")
        appli.toucher("compris"); appli.retour()
        assertTrue(appli.voit("Pas encore activée"))
    }
}

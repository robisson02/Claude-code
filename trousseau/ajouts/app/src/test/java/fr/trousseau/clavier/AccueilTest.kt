// SPDX-License-Identifier: GPL-3.0-only
package fr.trousseau.clavier

import android.provider.Settings
import fr.trousseau.coffre.FausseFenetre
import helium314.keyboard.latin.R
import helium314.keyboard.settings.SettingsActivity
import org.junit.runner.RunWith
import org.robolectric.Robolectric
import org.robolectric.RobolectricTestRunner
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertNull
import kotlin.test.assertTrue

/** Avant les fiches : activer le clavier. Et les écrans où mène l'accueil. */
@RunWith(RobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = [36], qualifiers = "fr-w360dp-h780dp-xhdpi", shadows = [FausseFenetre::class])
class AccueilTest {
    private fun avec(appli: Appli, essai: Appli.() -> Unit) = try { appli.essai() } finally { appli.fermer() }

    @Test fun lesDeuxEtapes() = avec(Appli(clavier = EtatClavier.A_ACTIVER)) {
        assertNull(activite.actionBar, "pas de barre de titre d'Android au-dessus de la nôtre")
        assertTrue(voit("Ouvrir la liste des claviers")); assertFalse(voit("Choisir Trousseau"))
        assertTrue(la("ajouter_carte"), "le coffre n'attend pas le clavier")
        toucher("Ouvrir la liste des claviers")
        assertEquals(Settings.ACTION_INPUT_METHOD_SETTINGS, shadowOf(activite).nextStartedActivity.action)

        // la personne l'autorise dans les réglages d'Android, puis revient
        quitter(); Appli.clavier(EtatClavier.A_CHOISIR); revenir()
        assertTrue(voit("Choisir Trousseau")); assertTrue(voit("Trousseau est autorisé"))

        // elle le choisit dans la petite fenêtre du système : l'activité n'est pas mise en pause
        Appli.clavier(EtatClavier.PRET); attendre()
        assertFalse(voit("Activer le clavier"))
    }

    @Test fun licences() = avec(Appli()) {
        session.aller(Lieu.Licences); attendre()
        assertTrue(voit("HeliBoard, OpenBoard"))
        toucher("Lire la licence"); assertTrue(textes().any { "GNU GENERAL PUBLIC LICENSE" in it })
        // retour : du texte à la liste, puis de la liste à l'accueil, sans quitter l'appli
        retour(); assertTrue(voit("HeliBoard, OpenBoard"))
        retour(); assertTrue(la("reglages")); assertFalse(activite.isFinishing)
    }

    /** Clavier pas encore choisi : les réglages s'ouvrent tels quels, sans l'assistant de HeliBoard qui referait les deux étapes. */
    @Test fun reglagesSansAssistant() {
        Appli.clavier(EtatClavier.A_ACTIVER)
        val ouverture = Robolectric.buildActivity(SettingsActivity::class.java).setup()
        val reglages = ouverture.get()
        Ecran.attendre()
        val textes = Ecran.textes(reglages.window.decorView)
        assertTrue(reglages.getString(R.string.settings_screen_appearance) in textes, textes.toString())
        assertFalse(reglages.getString(R.string.setup_start_action) in textes)
        assertFalse(reglages.getString(R.string.setup_step1_action) in textes)
        Ecran.toucher(reglages.window.decorView, reglages.getString(R.string.settings_screen_correction))
        Ecran.fermer(ouverture)
    }
}

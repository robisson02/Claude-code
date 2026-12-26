// SPDX-License-Identifier: GPL-3.0-only
package helium314.keyboard.rendu

import helium314.keyboard.keyboard.internal.keyboard_parser.floris.KeyCode
import helium314.keyboard.latin.inputlogic.InputLogic
import helium314.keyboard.latin.utils.ToolbarKey
import helium314.keyboard.latin.utils.addPinnedKey
import helium314.keyboard.latin.utils.prefs
import helium314.keyboard.settings.SettingsActivity
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Test
import org.robolectric.util.ReflectionHelpers

/** Captures de référence du clavier et des écrans. Toutes les données affichées sont inventées. */
class RenduTest : Rendu() {

    // --- le clavier entier : barre de suggestions et touches

    @Test
    fun clavierTexte() = capture("clavier-texte") {
        val c = clavier(Champ.TEXTE).taper("bonj")
        assertEquals("Bonj", c.texte) // majuscule automatique au début d'une phrase
    }

    @Test
    fun clavierEmail() = capture("clavier-email") { clavier(Champ.EMAIL) }

    @Test
    fun clavierMotDePasse() = capture("clavier-mot-de-passe") { clavier(Champ.MOT_DE_PASSE) }

    @Test
    fun clavierNombre() = capture("clavier-nombre") { clavier(Champ.NOMBRE) }

    /** Une touche de la barre d'outils que la personne a épinglée : à côté des suggestions, avant la touche Coffre. */
    @Test
    fun clavierToucheEpinglee() {
        capture("clavier-touche-epinglee") {
            addPinnedKey(app.prefs(), ToolbarKey.CLIPBOARD)
            clavier(Champ.TEXTE).taper("bonj")
        }
        capture("clavier-touche-epinglee-adresses", cadre = Cadre.CLAVIER) {
            addPinnedKey(app.prefs(), ToolbarKey.CLIPBOARD)
            clavier(Champ.EMAIL).suggestions("ca", "camille.dubois@exemple.fr", "contact@boulangerie-dupont.example")
        }
    }

    @Test
    fun clavierOutils() = capture("clavier-outils") { clavier(Champ.TEXTE).outils() }

    @Test
    fun clavierSymboles() = capture("clavier-symboles") {
        val c = clavier(Champ.TEXTE).appuyer(KeyCode.SYMBOL_ALPHA)
        assertNull(c.clavier.getKey('A'.code))
        assertNotNull(c.clavier.getKey('@'.code))
    }

    /** Seulement le clavier, avec des suggestions imposées : deux longues adresses parmi les mots. */
    @Test
    fun clavierAdresses() = capture("clavier-adresses", cadre = Cadre.CLAVIER) {
        clavier(Champ.EMAIL).suggestions("ca", "camille.dubois@exemple.fr", "contact@boulangerie-dupont.example")
    }

    @Test
    fun clavierAccents() = capture("clavier-accents") { clavier(Champ.TEXTE).maintenir('e') }

    /** Même clavier avec les trois boutons de navigation au lieu des gestes. */
    @Test
    fun clavierBoutons() = capture("clavier-boutons", barres = Barres.BOUTONS) {
        val c = clavier(Champ.TEXTE).taper("bonj")
        assertEquals("Bonj", c.texte)
    }

    // --- le presse-papiers à la place des touches ; pour le panneau du coffre, voir CoffrePanneauTest

    @Test
    fun pressePapiers() = capture("presse-papiers") {
        clavier(Champ.TEXTE).pressePapiers(
            listOf(
                "12 rue des Lilas, 35000 Rennes",
                "Rendez-vous mardi à 14 h 30 devant la médiathèque",
                "exemple.fr",
                "Merci beaucoup, à très vite !",
                "Liste : farine, œufs, beurre, sucre, levure, et une gousse de vanille s'il en reste",
            ),
            epingles = 1,
        )
    }

    /** Au doigt : ouvrir le panneau depuis la barre, toucher une ligne, elle s'écrit dans le champ. */
    @Test
    fun panneauVersChamp() = capture("panneau-vers-champ") {
        val c = clavier(Champ.LIGNE)
        c.pressePapiers(listOf("exemple.fr", "Merci beaucoup, à très vite !")).code(KeyCode.ALPHA) // rempli, puis refermé
        c.outils()
        toucher("Presse-papiers")
        photo("ouvert")
        toucher("exemple.fr")
        assertEquals("exemple.fr", c.texte)
    }

    /**
     * Écrire un secret (inventé) dans un champ ordinaire sans que HeliBoard en reprenne la fin, la propose puis l'apprenne :
     * il faut passer par sa RichInputConnection, qui s'attend alors au déplacement du curseur. `onTextInput` (ce que fait le
     * presse-papiers) et un `commitText` direct échouent à ce test.
     */
    @Test
    fun secretNiReprisNiAppris() = capture("secret-ecrit", listOf(Mode.JOUR)) {
        val c = clavier(Champ.EMAIL)
        ReflectionHelpers.getField<InputLogic>(c.ime, "mInputLogic").mConnection.run {
            beginBatchEdit()
            finishComposingText()
            commitText("Z7k?bonj", 1)
            endBatchEdit()
        }
        patienter()
        assertNull(c.motEnCours)
        c.code(' '.code)
        assertEquals("Z7k?bonj ", c.texte)
        assertEquals(emptySet<String>(), c.motsAppris)
    }

    // --- les écrans Compose

    @Test
    fun reglages() = capture("reglages") {
        activite(SettingsActivity::class.java)
        photo()
        toucher("Apparence")
        photo("apparence")
        toucher("Style")
        photo("dialogue")
    }
}

// SPDX-License-Identifier: GPL-3.0-only
package helium314.keyboard.latin.coffre

import android.text.InputType
import fr.trousseau.coffre.Partie
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertTrue

class RemplacementTest {
    /** « | » marque le curseur, ou les deux bouts de la sélection. */
    private fun Remplacement.essai(champ: String, valeur: String): String {
        val a = champ.indexOf('|')
        val b = champ.lastIndexOf('|')
        val texte = champ.replace("|", "")
        val fin = if (b > a) b - 1 else a
        val (avant, apres) = aEffacer(texte, a, fin, valeur)
        return texte.substring(0, a - avant) + valeur + texte.substring(fin + apres)
    }

    @Test fun `tout`() {
        assertEquals("nouveau", Remplacement.TOUT.essai("anc|ien", "nouveau"))
        assertEquals("nouveau", Remplacement.TOUT.essai("|ancien|", "nouveau"))
        assertEquals("nouveau", Remplacement.TOUT.essai("|", "nouveau"))
        val message = "un texte que la personne a écrit ".repeat(4)
        assertEquals(message + "nouveau", Remplacement.TOUT.essai("$message|", "nouveau"))
        assertEquals("a\nbnouveau", Remplacement.TOUT.essai("a\nb|", "nouveau"))
        assertEquals(0 to 0, Remplacement.TOUT.aEffacer("ancien", -1, -1, "nouveau"))
    }

    @Test fun `morceau d'une liste d'adresses`() {
        val e = "marie@exemple.fr"
        assertEquals(e, Remplacement.MORCEAU.essai("|", e))
        assertEquals(e, Remplacement.MORCEAU.essai("mar|", e))
        assertEquals(e, Remplacement.MORCEAU.essai("ma|rie@ex", e))
        assertEquals("a@b.fr, $e", Remplacement.MORCEAU.essai("a@b.fr, ma|", e))
        assertEquals("a@b.fr,$e;c@d.fr", Remplacement.MORCEAU.essai("a@b.fr,ma|r;c@d.fr", e))
        assertEquals("Marie <$e>", Remplacement.MORCEAU.essai("Marie <mar|>", e))
        assertEquals("a@b.fr, $e", Remplacement.MORCEAU.essai("a@b.fr, |", e))
    }

    @Test fun `debut deja tape`() {
        assertEquals("marie.exemple", Remplacement.DEBUT.essai("mar|", "marie.exemple"))
        assertEquals("marie.exemple", Remplacement.DEBUT.essai("MAR|", "marie.exemple"))
        assertEquals("id : marie.exemple", Remplacement.DEBUT.essai("id : mar|", "marie.exemple"))
        assertEquals("note marie.exemple", Remplacement.DEBUT.essai("note |", "marie.exemple"))
        assertEquals("abcmarie.exemple", Remplacement.DEBUT.essai("abc|", "marie.exemple"))
        assertEquals("marmarie.exemplecel", Remplacement.DEBUT.essai("mar|cel", "marie.exemple"))
        assertEquals("un marie.exemple trois", Remplacement.DEBUT.essai("un |deux| trois", "marie.exemple"))
    }

    @Test fun `second appui sur le meme bouton, rien n'est double`() {
        for (r in Remplacement.entries) {
            assertEquals("marie.exemple", r.essai("marie.exemple|", "marie.exemple"), "$r")
            assertEquals("Marie Exemple", r.essai("Marie Exemple|", "Marie Exemple"), "$r")
            assertEquals("Marie Exemple", r.essai("marie ex|", "Marie Exemple"), "$r")
        }
        assertEquals("de Marie Exemple", Remplacement.DEBUT.essai("de Marie Exemple|", "Marie Exemple"))
    }

    @Test fun `choix selon le type de champ`() {
        val texte = InputType.TYPE_CLASS_TEXT
        fun toujours(attendu: Remplacement, inputType: Int) =
            Partie.entries.forEach { assertEquals(attendu, Remplacement.pour(inputType, it), "$it") }
        toujours(Remplacement.TOUT, texte or InputType.TYPE_TEXT_VARIATION_PASSWORD)
        toujours(Remplacement.TOUT, texte or InputType.TYPE_TEXT_VARIATION_WEB_PASSWORD)
        toujours(Remplacement.TOUT, texte or InputType.TYPE_TEXT_VARIATION_VISIBLE_PASSWORD)
        toujours(Remplacement.TOUT, InputType.TYPE_CLASS_NUMBER or InputType.TYPE_NUMBER_VARIATION_PASSWORD)
        toujours(Remplacement.TOUT, InputType.TYPE_CLASS_PHONE)
        toujours(Remplacement.MORCEAU, texte or InputType.TYPE_TEXT_VARIATION_EMAIL_ADDRESS)
        toujours(Remplacement.MORCEAU, texte or InputType.TYPE_TEXT_VARIATION_WEB_EMAIL_ADDRESS or InputType.TYPE_TEXT_FLAG_MULTI_LINE)
        toujours(Remplacement.DEBUT, texte or InputType.TYPE_TEXT_FLAG_MULTI_LINE)
        toujours(Remplacement.DEBUT, texte or InputType.TYPE_TEXT_FLAG_IME_MULTI_LINE)
        val ligne = texte or InputType.TYPE_TEXT_VARIATION_WEB_EDIT_TEXT
        assertEquals(Remplacement.MORCEAU, Remplacement.pour(ligne, Partie.IDENTIFIANT))
        assertEquals(Remplacement.MORCEAU, Remplacement.pour(ligne, Partie.EMAIL))
        assertEquals(Remplacement.TOUT, Remplacement.pour(ligne, Partie.TITULAIRE))
        assertEquals(Remplacement.TOUT, Remplacement.pour(ligne, Partie.MOT_DE_PASSE))
    }

    @Test fun `secrets recents`() {
        val s = SecretsRecents()
        assertFalse(s.connaitUnSecret)
        s.noter("4970000000000000") // un nombre n'est jamais composé
        s.noter("abc") // trop court pour être reconnu sans erreur
        assertFalse(s.connaitUnSecret)
        s.noter("Kravolin9")
        assertTrue(s.presentDans("Kravolin9"))
        assertTrue(s.presentDans("mot de passe : Kravolin9 merci"))
        assertFalse(s.presentDans("kravolin9"))
        assertFalse(s.presentDans("Kravolin"))
        assertFalse(s.presentDans(""))
        repeat(20) { s.noter("autre-secret-$it") }
        assertFalse(s.presentDans("Kravolin9")) // les plus anciens sont oubliés
        assertTrue(s.presentDans("autre-secret-19"))
    }
}

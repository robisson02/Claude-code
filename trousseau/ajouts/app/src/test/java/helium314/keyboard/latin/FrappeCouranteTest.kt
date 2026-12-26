// SPDX-License-Identifier: GPL-3.0-only
package helium314.keyboard.latin

import android.text.InputType
import android.text.InputType.TYPE_TEXT_VARIATION_PASSWORD
import android.text.InputType.TYPE_TEXT_VARIATION_VISIBLE_PASSWORD
import android.text.InputType.TYPE_TEXT_VARIATION_WEB_PASSWORD
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import kotlin.test.assertEquals
import kotlin.test.assertTrue

/**
 * Le français de tous les jours, tapé touche par touche sur le clavier entier : une phrase juste ressort telle quelle, et les
 * fautes les plus courantes sont réparées. Les majuscules ne comptent que dans la liste « exactes ».
 */
@RunWith(RobolectricTestRunner::class)
@Config(shadows = [ServiceBranche::class, AttenteSansLimite::class], qualifiers = BancClavier.TELEPHONE)
class FrappeCouranteTest {
    private fun verifier(cas: List<Pair<String, String>>, majuscules: Boolean = false) {
        val clavier = BancClavier(rapide = true)
        val echecs = cas.mapNotNull { (tape, voulu) ->
            clavier.moteur(true).viderHistorique()
            clavier.ouvrirChamp("")
            clavier.taper("$tape ")
            val ecrit = clavier.texte.trimEnd()
            if (ecrit.equals(voulu, ignoreCase = !majuscules)) null else "« $tape » → « $ecrit » (attendu « $voulu »)"
        }
        assertTrue(echecs.isEmpty(), "${echecs.size} échec(s) :\n" + echecs.joinToString("\n"))
    }

    /** Les lignes d'une liste de src/test/resources/frappe : ce qui est tapé, puis, après une tabulation, ce qui doit s'écrire. */
    private fun cas(liste: String) = javaClass.getResource("/frappe/$liste.txt")!!.readText().lines().filter { it.isNotBlank() }
        .map { it.substringBefore('\t') to it.substringAfter('\t') }

    @Test fun `une phrase juste ne change pas`() = verifier(cas("justes"))

    @Test fun `les fautes courantes se réparent`() = verifier(cas("fautes"))

    /** « en Chine » et « joyeux Noël », mais « tu iras » et « un ovni » ; « tu me surprends » ne devient pas « sur prends ». */
    @Test fun `les noms propres ont leur majuscule, les mots ordinaires restent entiers`() = verifier(cas("exactes"), majuscules = true)

    /** « tu es la » attend de savoir si la phrase est finie : une ponctuation tapée à part ou une double espace le disent aussi. */
    @Test fun `la fin de la phrase relit le dernier mot, sauf dans un mot de passe`() {
        val clavier = BancClavier(rapide = false)
        fun taper(texte: String): String { clavier.moteur(true).viderHistorique().ouvrirChamp(""); return clavier.taper(texte).texte }
        assertEquals("Tu es là ?", taper("tu es la ?")); assertEquals("Tu es là ", clavier.effacer().texte)
        assertEquals("Tu es là. ", taper("tu es la  "))
        assertEquals("Je suis là-bas ", taper("je suis la bas ")); assertEquals("Je suis là-bas ", clavier.effacer().taper(" ").texte)
        assertEquals("Bien sûr.", taper("bien sur.")); assertEquals("Bien sur. Oui ", clavier.effacer().taper(" oui ").texte, "annulé, donc plus refait")
        for (variante in listOf(TYPE_TEXT_VARIATION_PASSWORD, TYPE_TEXT_VARIATION_VISIBLE_PASSWORD, TYPE_TEXT_VARIATION_WEB_PASSWORD))
            assertEquals("tu es la ? je vais a paris !", clavier.ouvrirChamp("", InputType.TYPE_CLASS_TEXT or variante).taper("tu es la ? je vais a paris !").texte)
    }
}

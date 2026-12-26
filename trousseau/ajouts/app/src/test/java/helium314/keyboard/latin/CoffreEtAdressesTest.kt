// SPDX-License-Identifier: GPL-3.0-only
package helium314.keyboard.latin

import android.text.InputType
import android.view.inputmethod.BaseInputConnection
import fr.trousseau.coffre.Partie
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import kotlin.test.assertTrue
import kotlin.test.fail

/**
 * Le coffre écrit au milieu d'une frappe que la protection des sites suivait encore (« parcontre. » attend d'être séparé,
 * « téléphone. » de redevenir « telephone.fr ») : la valeur écrite ne doit plus jamais changer.
 */
@RunWith(RobolectricTestRunner::class)
@Config(shadows = [ServiceBranche::class, AttenteSansLimite::class], qualifiers = BancClavier.TELEPHONE)
class CoffreEtAdressesTest {
    private fun BancClavier.coffre(valeur: String, partie: Partie) {
        val debut = champ.selectionStart
        val fin = champ.selectionEnd
        assertTrue(latinIME.mCoffre.saisir(valeur, partie))
        attendre(200) // l'ancien contenu est effacé un instant avant l'écriture
        latinIME.onUpdateSelection(debut, fin, champ.selectionStart, champ.selectionEnd,
            BaseInputConnection.getComposingSpanStart(champ.text), BaseInputConnection.getComposingSpanEnd(champ.text))
        attendre(200)
    }

    @Test
    fun `la valeur ecrite par le coffre ne change plus`() {
        val uneLigne = InputType.TYPE_CLASS_TEXT
        val message = uneLigne or InputType.TYPE_TEXT_FLAG_MULTI_LINE or InputType.TYPE_TEXT_FLAG_CAP_SENTENCES
        val echecs = mutableListOf<String>()
        for (moteur in listOf(true, false)) {
            val clavier = BancClavier(moteur, rapide = !moteur)
            for (type in listOf(message, uneLigne)) for (partie in listOf(Partie.MOT_DE_PASSE, Partie.IDENTIFIANT))
                for (avant in listOf("voila parcontre.", "laplacedesartisans.", "va sur telephone.", "ecris a jean.dup"))
                    for (valeur in listOf("parcontre", "laplacedesartisans", "fr", "telephone.Ecole9"))
                        for (apres in listOf(" ok", ".fr ", "<< ")) { // « < » : retour arrière
                            clavier.moteur(moteur).ouvrirChamp("", type).viderHistorique()
                            clavier.taper(avant).coffre(valeur, partie)
                            var attendu = valeur
                            for (c in apres) {
                                if (c == '<') clavier.effacer() else clavier.touche(c)
                                attendu = if (c == '<') attendu.dropLast(1) else attendu + c
                                if (clavier.texte.endsWith(attendu)) continue
                                echecs += "« $avant », $partie « $valeur », puis « $apres » : « ${clavier.texte} » " +
                                    "(moteur $moteur, type $type)"
                                break
                            }
                        }
        }
        if (echecs.isNotEmpty()) fail("${echecs.size} valeurs changées\n" + echecs.joinToString("\n"))
    }
}

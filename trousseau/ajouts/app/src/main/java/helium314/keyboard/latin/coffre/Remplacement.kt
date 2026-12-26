// SPDX-License-Identifier: GPL-3.0-only
package helium314.keyboard.latin.coffre

import android.text.InputType
import fr.trousseau.coffre.Partie
import helium314.keyboard.latin.utils.InputTypeUtils

/** Ce que la valeur du coffre remplace dans le champ, en plus de la sélection. */
enum class Remplacement {
    /** Tout le contenu : le champ ne contient qu'une valeur. */
    TOUT,
    /** Le morceau que touche le curseur : l'adresse commencée, sans toucher aux autres ni aux mots d'une recherche. */
    MORCEAU,
    /** Seulement le début déjà tapé de la valeur : dans un message, on n'efface rien d'autre. */
    DEBUT;

    /** Nombre de caractères à effacer avant et après la sélection, qui va de [selDebut] à [selFin] dans [texte]. */
    fun aEffacer(texte: CharSequence, selDebut: Int, selFin: Int, valeur: CharSequence): Pair<Int, Int> {
        val a = minOf(selDebut, selFin)
        val b = maxOf(selDebut, selFin)
        if (a < 0 || b > texte.length) return RIEN // l'appli ne sait pas où est son curseur
        return when (this) {
            TOUT -> if (texte.length > LONGUEUR_MAX || '\n' in texte) RIEN else a to texte.length - b
            MORCEAU -> maxOf(dejaTape(texte, a, valeur), texte.take(a).takeLastWhile { !separe(it) }.length) to
                texte.drop(b).takeWhile { !separe(it) }.length
            DEBUT -> if (a == b && (b == texte.length || separe(texte[b]))) dejaTape(texte, a, valeur) to 0 else RIEN
        }
    }

    companion object {
        /** Au-delà, ce n'est plus une valeur mais un texte écrit par la personne. */
        private const val LONGUEUR_MAX = 100
        private val RIEN = 0 to 0

        private fun separe(c: Char) = c.isWhitespace() || c in ",;<>()\""

        /** Longueur du début de [valeur] déjà présent avant [curseur] ; un second appui sur un bouton ne double donc rien. */
        private fun dejaTape(texte: CharSequence, curseur: Int, valeur: CharSequence) =
            (minOf(curseur, valeur.length) downTo 1).firstOrNull { n ->
                val debut = curseur - n
                (debut == 0 || separe(texte[debut - 1])) && texte.regionMatches(debut, valeur, 0, n, ignoreCase = true)
            } ?: 0

        fun pour(inputType: Int, partie: Partie): Remplacement {
            val variation = inputType and InputType.TYPE_MASK_VARIATION
            val plusieursLignes = InputType.TYPE_TEXT_FLAG_MULTI_LINE or InputType.TYPE_TEXT_FLAG_IME_MULTI_LINE
            return when {
                inputType and InputType.TYPE_MASK_CLASS != InputType.TYPE_CLASS_TEXT -> TOUT
                InputTypeUtils.isPasswordInputType(inputType) || InputTypeUtils.isVisiblePasswordInputType(inputType) -> TOUT
                InputTypeUtils.isEmailVariation(variation) -> MORCEAU
                inputType and plusieursLignes != 0 -> DEBUT
                partie == Partie.IDENTIFIANT || partie == Partie.EMAIL -> MORCEAU
                else -> TOUT
            }
        }
    }
}

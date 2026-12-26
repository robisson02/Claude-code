// SPDX-License-Identifier: GPL-3.0-only
//
// Ce que les champs gardent de ce qu'on y tape. Pour une carte, seuls les chiffres : les espaces du numéro et la barre de
// la date sont dessinés par l'écran. On peut donc les taper, les coller ou effacer au milieu sans rien dérégler.

package fr.trousseau.clavier

import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.TextRange
import androidx.compose.ui.text.input.OffsetMapping
import androidx.compose.ui.text.input.TextFieldValue
import androidx.compose.ui.text.input.TransformedText
import androidx.compose.ui.text.input.VisualTransformation
import fr.trousseau.coffre.Carte

/** [avant] : le champ tel qu'il est. [neuf] : ce qu'il deviendrait. Rend ce qu'il devient. */
typealias Filtre = (avant: TextFieldValue, neuf: TextFieldValue) -> TextFieldValue

val ToutGarder: Filtre = { _, neuf -> neuf }

/** Un retour à la ligne collé avec le reste ne se verrait pas dans un champ d'une ligne. */
val SansRetourALaLigne: Filtre = garder({ it != '\n' && it != '\r' }) { _, _, texte -> texte }

val NumeroDeCarte: Filtre = garder(::estChiffre) { avant, _, chiffres -> chiffres.auPlus(19, avant) }
val CodeDeCarte: Filtre = garder(::estChiffre) { avant, _, chiffres -> chiffres.auPlus(4, avant) }

/** Mois et année, sur quatre chiffres : « 5/31 », « 0531 » et « 05/2031 » donnent « 0531 ». */
val DateDeCarte: Filtre = garder(::estChiffre) { avant, neuf, chiffres ->
    val onTapeAuBout = neuf.selection.end == neuf.text.length && neuf.text.length >= avant.text.length
    val date = Carte.expiration(neuf.text)
    when {
        date != null -> dateCourte(date)
        chiffres.length > 4 -> chiffres.takeIf { it.length <= 6 && it.startsWith("20", 2) } // « 05/203 » : l'année s'écrit en entier
        chiffres.length < 4 && (MOIS_SEUL.containsMatchIn(neuf.text) || onTapeAuBout && moisImpossible(chiffres)) -> "0$chiffres"
        else -> chiffres
    }
}

/** « 05/2031 » : « 0531 ». */
fun dateCourte(date: String) = date.take(2) + date.takeLast(2)

/** « 5/ » : le zéro manque. */
private val MOIS_SEUL = Regex("^[1-9][^0-9]")
/** « 5 » ou « 13 » ne peuvent commencer qu'un mois d'un seul chiffre. */
private fun moisImpossible(chiffres: String) = chiffres.isNotEmpty() && (chiffres[0] in '2'..'9' || chiffres.length > 1 && chiffres.take(2).toInt() > 12)

private fun estChiffre(c: Char) = c in '0'..'9'

/** Trop long : un collage dans un champ vide est raccourci, une frappe de trop est refusée. */
private fun String.auPlus(max: Int, avant: TextFieldValue) = when {
    length <= max -> this
    avant.text.isEmpty() -> take(max)
    else -> null
}

/** Ne garde que les caractères [voulus], arrangés par [forme] ; nul : rien ne change. Le curseur garde sa distance à la fin. */
private fun garder(voulus: (Char) -> Boolean, forme: (avant: TextFieldValue, neuf: TextFieldValue, texte: String) -> String?): Filtre = { avant, neuf ->
    val texte = forme(avant, neuf, neuf.text.filter(voulus))
    fun place(position: Int) = (texte.orEmpty().length - neuf.text.drop(position).count(voulus)).coerceAtLeast(0)
    when (texte) {
        null -> avant
        neuf.text -> neuf
        else -> TextFieldValue(texte, TextRange(place(neuf.selection.start), place(neuf.selection.end)))
    }
}

/** Dessine [signe] dans un texte qui ne le contient pas. [coupures] : combien de caractères il y a devant chacun. */
class Separateurs(private val signe: Char, private val coupures: (texte: String) -> List<Int>) : VisualTransformation {
    override fun filter(text: AnnotatedString): TransformedText {
        val places = coupures(text.text)
        val dessin = StringBuilder(text.text)
        for (place in places.asReversed()) dessin.insert(place, signe)
        return TransformedText(AnnotatedString(dessin.toString()), object : OffsetMapping {
            override fun originalToTransformed(offset: Int) = offset + places.count { it <= offset }
            override fun transformedToOriginal(offset: Int) = offset - places.withIndex().count { (rang, place) -> place + rang < offset }
        })
    }
}

/** Les mêmes groupes que [Carte.grouper], pendant la frappe. */
val NumeroGroupe = Separateurs(' ') { n -> (if (Carte.amex(n)) listOf(4, 10) else listOf(4, 8, 12, 16)).filter { it < n.length } }

/** La barre apparaît dès que le mois est écrit. */
val DateAvecBarre = Separateurs('/') { d -> if (d.length >= 2) listOf(2) else emptyList() }

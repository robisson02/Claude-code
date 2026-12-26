// SPDX-License-Identifier: GPL-3.0-only
package fr.trousseau.clavier

import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.TextRange
import androidx.compose.ui.text.input.TextFieldValue
import androidx.compose.ui.text.input.VisualTransformation
import fr.trousseau.coffre.Carte
import org.junit.Test
import kotlin.random.Random
import kotlin.test.assertEquals
import kotlin.test.assertTrue

/** Les champs de carte : ce qu'on tape, colle ou efface, et où se retrouve le curseur (« | »). */
class SaisiesTest {
    private fun etat(dessin: String): TextFieldValue {
        val (debut, fin) = dessin.indexOf('|') to dessin.lastIndexOf('|')
        val texte = dessin.replace("|", "")
        return TextFieldValue(texte, if (debut < 0) TextRange(texte.length) else TextRange(debut, if (fin > debut) fin - 1 else debut))
    }
    private fun TextFieldValue.dessin() = if (selection.collapsed) text.substring(0, selection.start) + "|" + text.substring(selection.start)
        else text.substring(0, selection.start) + "|" + text.substring(selection.start, selection.end) + "|" + text.substring(selection.end)

    /** Un clavier : il écrit à la place de ce qui est sélectionné, ou efface le caractère d'avant. */
    private fun TextFieldValue.ecrire(texte: String) =
        TextFieldValue(text.replaceRange(selection.min, selection.max, texte), TextRange(selection.min + texte.length))
    private fun TextFieldValue.effacer() = when {
        !selection.collapsed -> ecrire("")
        selection.start == 0 -> this
        else -> TextFieldValue(text.removeRange(selection.start - 1, selection.start), TextRange(selection.start - 1))
    }
    private fun Filtre.taper(depart: String, touches: String): String =
        touches.fold(etat(depart)) { e, c -> this(e, if (c == '<') e.effacer() else e.ecrire(c.toString())) }.dessin()
    private fun Filtre.coller(depart: String, texte: String) = etat(depart).let { this(it, it.ecrire(texte)) }.dessin()

    @Test fun numero() {
        assertEquals("4242424242424242|", NumeroDeCarte.taper("", "4242 4242 4242 4242"))
        assertEquals("4242424242424242|", NumeroDeCarte.coller("", "4242 4242 4242 4242"))
        assertEquals("4242424242424242|", NumeroDeCarte.coller("", "N° 4242-4242-4242-4242\n"))
        assertEquals("4242|4242", NumeroDeCarte.taper("42|4242", "42"))
        assertEquals("42|4242", NumeroDeCarte.taper("4242|4242", "<<"))
        assertEquals("|", NumeroDeCarte.taper("|4242|", "<"))
        assertEquals("7|42", NumeroDeCarte.coller("|42|42", "7"))
        assertEquals("42|42", NumeroDeCarte.taper("42|42", "a é-"), "le curseur ne bouge pas pour rien")
        assertEquals("1234567890123456789|", NumeroDeCarte.taper("", "12345678901234567890"))
        assertEquals("12|34567890123456789", NumeroDeCarte.taper("12|34567890123456789", "0"), "plein : le dernier chiffre n'est pas poussé dehors")
        assertEquals("1234567890123456789|", NumeroDeCarte.coller("", "1234 5678 9012 3456 7890"))
    }

    @Test fun code() {
        assertEquals("1234|", CodeDeCarte.taper("", "12345"))
        assertEquals("12|", CodeDeCarte.taper("", "123<"))
    }

    @Test fun date() {
        for (saisie in listOf("0531", "531", "05/31", "5/31", "05/2031", "052031", "5/2031", "05 31", "05-31", "05.31"))
            assertEquals("0531|", DateDeCarte.taper("", saisie), "tapé : $saisie")
        for (saisie in listOf("0531", "05/31", "5/31", "05/2031", "052031", "5/2031", "05 / 31", " 05/31\n", "5-2031"))
            assertEquals("0531|", DateDeCarte.coller("", saisie), "collé : $saisie")
        assertEquals("1231|", DateDeCarte.taper("", "12/31")); assertEquals("1031|", DateDeCarte.taper("", "1031"))
        assertEquals("0131|", DateDeCarte.taper("", "1/31")); assertEquals("0131|", DateDeCarte.taper("", "131"))
        assertEquals("0227|", DateDeCarte.taper("", "227")); assertEquals("1127|", DateDeCarte.taper("", "1127"))
        assertEquals("0531|", DateDeCarte.taper("", "05/31/")); assertEquals("0531|", DateDeCarte.taper("", "05319"))
        assertEquals("0520|", DateDeCarte.taper("", "05/20")); assertEquals("05203|", DateDeCarte.taper("", "05/203"))
        assertEquals("0531|", DateDeCarte.coller("|1227|", "05/31"))
    }

    @Test fun dateRetouchee() {
        assertEquals("05|", DateDeCarte.taper("", "053<")); assertEquals("0|", DateDeCarte.taper("", "5<")); assertEquals("|", DateDeCarte.taper("", "5<<"))
        assertEquals("0|", DateDeCarte.taper("0531", "<<<")); assertEquals("0627|", DateDeCarte.taper("0531", "<<<<627"))
        // le mois, au milieu : rien ne s'ajoute tout seul
        assertEquals("|31", DateDeCarte.taper("05|31", "<<")); assertEquals("12|31", DateDeCarte.taper("05|31", "<<12"))
        assertEquals("5|31", DateDeCarte.taper("05|31", "<<5")); assertEquals("531|", DateDeCarte.taper("0|531", "<").replace("|", "") + "|")
        assertEquals("0|531", DateDeCarte.taper("|531", "0"))
        assertEquals("0531|", DateDeCarte.taper("0531|", "7")); assertEquals("05|31", DateDeCarte.taper("05|31", "7"))
        // tout sélectionné puis retapé
        assertEquals("0627|", DateDeCarte.taper("|0531|", "627")); assertEquals("0627|", DateDeCarte.taper("|0531|", "6/27"))
        assertEquals("1127|", DateDeCarte.taper("|0531|", "1127"))
    }

    /** Un téléphone lent : deux touches arrivent avant que le champ n'ait reçu la forme corrigée de la première. */
    @Test fun deuxTouchesDansLaMemeImage() {
        fun Filtre.vite(a: String, b: String): String {
            val brut = etat("").ecrire(a)
            return this(this(etat(""), brut), brut.ecrire(b)).dessin()
        }
        assertEquals("053|", DateDeCarte.vite("5", "3")); assertEquals("05|", DateDeCarte.vite("5", "/"))
        assertEquals("013|", DateDeCarte.vite("1", "3")); assertEquals("12|", DateDeCarte.vite("1", "2"))
        assertEquals("4|", NumeroDeCarte.vite("a", "4"))
    }

    @Test fun uneLigne() {
        assertEquals("tulipe 42|", SansRetourALaLigne.coller("", "tulipe 42\r\n"))
        val compose = TextFieldValue("Banq", TextRange(4), TextRange(0, 4))
        assertEquals(compose, SansRetourALaLigne(etat("Ban"), compose), "le mot en cours reste souligné")
    }

    private fun dessiner(t: VisualTransformation, texte: String) = t.filter(AnnotatedString(texte))

    @Test fun dessins() {
        assertEquals("4242 4242 4242 4242", dessiner(NumeroGroupe, "4242424242424242").text.text)
        assertEquals("3782 822463 10005", dessiner(NumeroGroupe, "378282246310005").text.text)
        assertEquals("4242", dessiner(NumeroGroupe, "4242").text.text); assertEquals("4242 4", dessiner(NumeroGroupe, "42424").text.text)
        assertEquals("", dessiner(DateAvecBarre, "").text.text); assertEquals("0", dessiner(DateAvecBarre, "0").text.text)
        assertEquals("05/", dessiner(DateAvecBarre, "05").text.text); assertEquals("05/31", dessiner(DateAvecBarre, "0531").text.text)
        assertEquals("05/203", dessiner(DateAvecBarre, "05203").text.text)
    }

    /** Compose arrête l'appli si une position sort du texte : toutes sont essayées, pour toutes les longueurs. */
    @Test fun curseur() {
        val textes = listOf("4242424242424242424", "3782822463100051234").flatMap { n -> (0..n.length).map { NumeroGroupe to n.take(it) } } +
            listOf("052031", "123456").flatMap { d -> (0..d.length).map { DateAvecBarre to d.take(it) } }
        for ((forme, texte) in textes) {
            val vu = dessiner(forme, texte)
            if (forme == NumeroGroupe) assertEquals(Carte.grouper(texte), vu.text.text)
            val places = (0..texte.length).map(vu.offsetMapping::originalToTransformed)
            assertEquals(places.sorted().distinct(), places, texte); assertTrue(places.first() == 0 && places.last() == vu.text.length, texte)
            for ((i, place) in places.withIndex()) {
                assertEquals(i, vu.offsetMapping.transformedToOriginal(place), texte)
                assertEquals(texte.take(i), vu.text.text.take(place).filter { it.isDigit() }, "devant le curseur : $texte")
            }
            val retours = (0..vu.text.length).map(vu.offsetMapping::transformedToOriginal)
            assertEquals(retours.sorted(), retours); assertTrue(retours.all { it in 0..texte.length })
        }
    }

    /** N'importe quelle suite de gestes : le champ ne contient jamais que des chiffres, et le curseur reste dedans. */
    @Test fun gestesAuHasard() {
        val hasard = Random(42)
        for ((filtre, max) in listOf(NumeroDeCarte to 19, DateDeCarte to 6, CodeDeCarte to 4)) repeat(3_000) {
            var e = etat("")
            repeat(15) {
                e = e.copy(selection = TextRange(hasard.nextInt(e.text.length + 1), hasard.nextInt(e.text.length + 1)))
                val collage = List(hasard.nextInt(1, 9)) { "0123456789/ -a\n"[hasard.nextInt(15)] }.joinToString("")
                e = filtre(e, if (hasard.nextInt(3) == 0) e.effacer() else e.ecrire(collage))
                assertTrue(e.text.length <= max && e.text.all { it in '0'..'9' }, e.text)
                assertTrue(e.selection.min >= 0 && e.selection.max <= e.text.length)
            }
        }
    }
}

// SPDX-License-Identifier: GPL-3.0-only
package helium314.keyboard.latin.coffre

import android.text.InputType
import fr.trousseau.coffre.Partie
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertNull
import kotlin.test.assertTrue

/** La règle d'écriture seule, sur un champ simulé ; EcritureDansUnChampTest la rejoue avec le vrai clavier. */
class EcritureTest {
    private val message = "Vérifiez la date : ce champ attend une autre forme."
    private val autresFormes = listOf("05/2031", "05", "31", "2031")
    private val annee = listOf("2031", "31")

    /** [page] : ce que la page fait du contenu après chaque écriture ou effacement. */
    private inner class Champ(contenu: String = "", private val page: Champ.(String) -> String = { it }) : ChampOuvert {
        var texte = contenu
        var debut = contenu.length
        var fin = contenu.length
        /** L'appli dit ce que contient le champ. */
        var parle = true
        var efface = true
        /** Android a remplacé la connexion : tout ce qu'on y fait est perdu, sans erreur. Une réponse par question, puis elle vit. */
        val mortes = ArrayDeque<Boolean>()
        /** Combien d'écritures sont encore perdues en route. */
        var perdues = 0
        var suivant = false
        val ecrits = mutableListOf<String>()
        var lectures = 0
        val resultats = mutableListOf<Pair<Suite?, Suite?>>()
        private var prevue: (() -> Unit)? = null

        override fun lire(): ChampOuvert.Contenu? {
            lectures++
            return if (parle) ChampOuvert.Contenu(texte, debut, fin) else null
        }

        private fun change(nouveau: String) { texte = page(nouveau); debut = texte.length; fin = debut }

        override fun effacer(avant: Int, apres: Int): Boolean {
            if (efface) change(texte.take(maxOf(debut - avant, 0)) + texte.substring(debut, fin) + texte.drop(minOf(fin + apres, texte.length)))
            return true
        }

        override fun ecrire(texte: String, seul: Boolean): Boolean {
            ecrits += texte
            if (perdues-- <= 0) change(this.texte.replaceRange(debut, fin, texte))
            return true
        }

        override fun encoreLeMeme() = !suivant
        override fun repond() = mortes.removeFirstOrNull() != true
        override fun plusTard(delai: Long, action: () -> Unit) { prevue = action }
        fun laisserFaire() { while (true) { val action = prevue ?: break; prevue = null; action() } }

        /** Un appui sur le bouton de la partie. */
        fun appuyer(partie: Partie, valeur: String, type: Int = InputType.TYPE_CLASS_PHONE): Champ {
            val echeance = if (partie == Partie.EXPIRATION) Echeance.de(valeur) else null
            return commencer(partie, echeance?.formes ?: listOf(valeur), echeance, type)
        }

        fun commencer(partie: Partie, formes: List<String>, echeance: Echeance?, type: Int = InputType.TYPE_CLASS_PHONE): Champ {
            Ecriture(this, partie, formes, echeance) { ici, ensuite -> resultats += ici to ensuite }
                .commencer(lire(), Remplacement.pour(type, partie))
            laisserFaire()
            return this
        }

        fun suite() = resultats.single().first
        fun ensuite() = resultats.single().second
    }

    private fun verifier(champ: Champ, ecrits: List<String>, texte: String) {
        assertEquals(ecrits, champ.ecrits)
        assertEquals(texte, champ.texte)
    }

    /**
     * Les réponses relevées dans 76 champs de date réels (cleave, IMask, inputmask, react-number-format…), avec le
     * nombre de fois où chacune a été vue : ce qui est écrit, et ce que le champ montre ensuite.
     */
    @Test fun `les reponses relevees dans de vraies pages`() {
        val relevees = listOf(
            listOf("05/31" to "05/31"), listOf("05/31" to "05 / 31"), listOf("05/31" to "05/2031"), listOf("05/31" to "0531"),
            listOf("05/31" to "05/31yy", "05/2031" to "05/2031"),
            listOf("05/31" to "05/31  ", "05/2031" to "05/2031"),
            listOf("05/31" to "", "0531" to "0531"), listOf("05/31" to "", "0531" to "05/31"),
            listOf("05/31" to "05/3", "0531" to "0531"),
            listOf("05/31" to "09/y5", "0531" to "05/31"),
        )
        for (reponses in relevees) for (avant in listOf("", "12/29", "12 / 29", "1229", "12/2", "mm/yyyy", "__ / __", "12/29yy", "12/29  ")) {
            // Un champ resté vide : la date s'est peut-être perdue en route, elle est écrite une seconde fois.
            val ecrites = reponses.flatMap { if (it.second.isEmpty()) listOf(it, it) else listOf(it) }
            val restantes = ArrayDeque(ecrites)
            val champ = Champ(avant) { nouveau -> if (nouveau.isEmpty() || nouveau == avant) nouveau else restantes.removeFirst().second }
            champ.appuyer(Partie.EXPIRATION, "05/2031")
            verifier(champ, ecrites.map { it.first }, reponses.last().second)
            assertNull(champ.suite(), "$avant puis $reponses")
            assertNull(champ.ensuite())
        }
    }

    @Test fun `le champ met lui-meme la barre`() {
        val champ = Champ { it.replace(Regex("^(\\d\\d)(.+)")) { m -> m.groupValues[1] + "/" + m.groupValues[2] } }
        verifier(champ.appuyer(Partie.EXPIRATION, "05/2031"), listOf("05/31", "0531"), "05/31")
        assertNull(champ.suite())
    }

    @Test fun `aucune forme ne va, trois essais puis la personne choisit`() {
        val champ = Champ("12/29") { if (it.isEmpty()) "" else "?" }
        verifier(champ.appuyer(Partie.EXPIRATION, "05/2031"), listOf("05/31", "0531", "05/2031"), "?")
        assertEquals(message, champ.suite()?.message)
        assertEquals(autresFormes, champ.suite()?.formes)
    }

    @Test fun `champ du mois seul, l'annee vient dans le champ suivant`() {
        val mois = Champ { it.take(2) }.appuyer(Partie.EXPIRATION, "05/2031")
        verifier(mois, listOf("05/31"), "05")
        assertNull(mois.suite())
        assertNull(mois.ensuite()?.message)
        assertEquals(annee, mois.ensuite()?.formes)
        val echeance = Echeance.de("05/2031")
        verifier(Champ { it.take(2) }.commencer(Partie.EXPIRATION, annee, echeance), annee, "31")
        verifier(Champ { it.take(4) }.commencer(Partie.EXPIRATION, annee, echeance), listOf("2031"), "2031")
        val choisi = Champ("0531").commencer(Partie.EXPIRATION, listOf("05"), echeance) // un champ libre, corrigé par la personne
        verifier(choisi, listOf("05"), "05")
        assertEquals(annee, choisi.ensuite()?.formes)
    }

    @Test fun `un choix que le champ refuse laisse les autres`() {
        val champ = Champ { "" }.commencer(Partie.EXPIRATION, listOf("05/2031"), Echeance.de("05/2031"))
        assertEquals(autresFormes, champ.suite()?.formes)
    }

    @Test fun `la page passe au champ suivant, on n'y touche pas`() {
        val champ = Champ { suivant = true; "" }
        verifier(champ.appuyer(Partie.EXPIRATION, "05/2031"), listOf("05/31"), "")
        assertEquals(emptyList(), champ.resultats)
        val plein = Champ("12/29") { suivant = true; it } // dès l'effacement
        verifier(plein.appuyer(Partie.EXPIRATION, "05/2031"), emptyList(), "")
    }

    @Test fun `la page change de champ pendant un nouvel essai`() {
        var changements = 0
        val champ = Champ { if (++changements == 2) suivant = true; if (it.isEmpty()) "" else "?" }
        verifier(champ.appuyer(Partie.EXPIRATION, "05/2031"), listOf("05/31"), "")
    }

    @Test fun `dans un message, une seule ecriture et rien n'est efface`() {
        val type = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_FLAG_MULTI_LINE
        val champ = Champ("Bonjour, la carte expire le ")
        verifier(champ.appuyer(Partie.EXPIRATION, "05/2031", type), listOf("05/31"), "Bonjour, la carte expire le 05/31")
        assertEquals(1, champ.lectures)
        val refuse = Champ("Bonjour ") { "Bonjour ?" }
        verifier(refuse.appuyer(Partie.EXPIRATION, "05/2031", type), listOf("05/31"), "Bonjour ?")
        assertNull(refuse.suite())
        val vide = Champ { if (it == "05/31") "" else it } // une ligne d'une page web, annoncée comme un message
        verifier(vide.appuyer(Partie.EXPIRATION, "05/2031", type), listOf("05/31", "05/31", "0531"), "0531")
    }

    @Test fun `un champ qui ne s'efface pas ne recoit la date qu'une fois`() {
        val champ = Champ("12/29").apply { efface = false }
        verifier(champ.appuyer(Partie.EXPIRATION, "05/2031"), listOf("05/31"), "12/2905/31")
        assertEquals(autresFormes, champ.suite()?.formes)
    }

    @Test fun `l'appli ne donne pas son texte, une ecriture sans relecture`() {
        for (partie in listOf(Partie.EXPIRATION, Partie.MOT_DE_PASSE)) {
            val champ = Champ().apply { parle = false }
            verifier(champ.appuyer(partie, "05/2031"), listOf(if (partie == Partie.EXPIRATION) "05/31" else "05/2031"), champ.ecrits[0])
            assertEquals(1, champ.lectures)
            assertNull(champ.suite())
        }
        // Elle répondait, puis plus rien : ne rien affirmer, ne rien réécrire.
        val champ = Champ { parle = false; "" }
        verifier(champ.appuyer(Partie.EXPIRATION, "05/2031"), listOf("05/31"), "")
        assertNull(champ.suite())
    }

    @Test fun `perdue en route, la valeur est ecrite une seconde fois, jamais davantage`() {
        for ((partie, valeur) in listOf(Partie.MOT_DE_PASSE to "Kravolin.zubrec/9", Partie.EXPIRATION to "05/2031")) for (avant in listOf("", "ancien")) {
            val ecrite = if (partie == Partie.EXPIRATION) "05/31" else valeur
            val champ = Champ(avant).apply { perdues = 1 }
            verifier(champ.appuyer(partie, valeur), listOf(ecrite, ecrite), ecrite)
            assertNull(champ.suite())
        }
        val perdu = Champ().apply { perdues = 9 }
        verifier(perdu.appuyer(Partie.MOT_DE_PASSE, "Kravolin.zubrec/9"), List(2) { "Kravolin.zubrec/9" }, "")
        assertNull(perdu.suite(), "rien n'est affirmé")
        // L'appli cache son texte en le disant vide : la valeur, déjà là, est remplacée et non ajoutée.
        val cache = object { var vrai = "" }
        val champ = Champ()
        Ecriture(object : ChampOuvert by champ {
            override fun lire() = ChampOuvert.Contenu("", 0, 0)
            override fun effacer(avant: Int, apres: Int) = true.also { cache.vrai = cache.vrai.dropLast(avant) }
            override fun ecrire(texte: String, seul: Boolean) = true.also { cache.vrai += texte }
        }, Partie.MOT_DE_PASSE, listOf("Kravolin.zubrec/9"), null) { _, _ -> }.commencer(ChampOuvert.Contenu("", 0, 0), Remplacement.TOUT)
        champ.laisserFaire()
        assertEquals("Kravolin.zubrec/9", cache.vrai)
    }

    @Test fun `connexion morte, rien n'y est ecrit`() {
        val revenue = Champ("ancien").apply { mortes += listOf(true, true) }
        verifier(revenue.appuyer(Partie.MOT_DE_PASSE, "Kravolin.zubrec/9"), listOf("Kravolin.zubrec/9"), "Kravolin.zubrec/9")
        val perdue = Champ("ancien").apply { mortes += List(9) { true } }
        verifier(perdue.appuyer(Partie.MOT_DE_PASSE, "Kravolin.zubrec/9"), emptyList(), "")
        assertEquals(6, perdue.mortes.size, "trois questions, pas davantage")
        assertEquals(emptyList(), perdue.resultats)
        // Morte avant le deuxième essai d'une date.
        val essai = Champ { if (it == "05/31") "05/3" else it }
        essai.mortes += listOf(true)
        verifier(essai.appuyer(Partie.EXPIRATION, "05/2031"), listOf("05/31", "0531"), "0531")
    }

    @Test fun `mot de passe coupe par la page`() {
        val valeur = "Kravolin.zubrec/Tamosk9-Pervuzol"
        val coupe = Champ { it.take(20) }.appuyer(Partie.MOT_DE_PASSE, valeur)
        verifier(coupe, listOf(valeur), valeur.take(20))
        assertEquals("Ce champ n'accepte que 20 caractères : le mot de passe est incomplet.", coupe.suite()?.message)
        assertEquals(emptyList(), coupe.suite()?.formes)
        val points = Champ { "•".repeat(minOf(it.length, 20)) }.appuyer(Partie.MOT_DE_PASSE, valeur)
        assertEquals("Ce champ n'accepte que 20 caractères : le mot de passe est incomplet.", points.suite()?.message)
        for (page in listOf<(String) -> String>({ it }, { "•".repeat(it.length) }, { "" }, { it.uppercase() }))
            assertNull(Champ { page(it) }.appuyer(Partie.MOT_DE_PASSE, valeur).suite())
        // Un point par caractère visible, ou deux pour une émoticône : les deux sont complets.
        for (n in listOf(2, 3)) assertNull(Champ { "•".repeat(n) }.appuyer(Partie.MOT_DE_PASSE, "a😀").suite())
    }

    @Test fun `les autres parties ne sont pas relues`() {
        for (partie in listOf(Partie.NUMERO, Partie.CVC, Partie.IDENTIFIANT, Partie.EMAIL, Partie.TITULAIRE)) {
            val champ = Champ("ancien") { it.take(9) }.appuyer(partie, "4242424242424242")
            verifier(champ, listOf("4242424242424242"), "424242424")
            assertEquals(1, champ.lectures, "$partie")
        }
    }

    @Test fun `une date qui n'est pas de la forme attendue est ecrite telle quelle`() {
        assertNull(Echeance.de("05/31"))
        assertNull(Echeance.de(""))
        verifier(Champ().appuyer(Partie.EXPIRATION, "05/31"), listOf("05/31"), "05/31")
    }

    @Test fun `date masquee`() {
        val champ = Champ { "•".repeat(it.filter(Char::isDigit).length) }
        verifier(champ.appuyer(Partie.EXPIRATION, "05/2031"), listOf("05/31", "0531"), "••••")
        assertNull(champ.suite())
    }

    @Test fun `le texte d'une suite ne sort jamais dans un journal`() {
        val suite = Echeance.de("05/2031")!!.autresFormes
        assertFalse("2031" in "$suite ${suite.echeance}")
        assertTrue(suite.formes.isNotEmpty())
    }
}

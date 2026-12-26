package fr.correcteurreel

import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertNull
import kotlin.test.assertTrue
import kotlin.test.fail

/** Reconnaissance des sites et e-mails, sans Android ni dictionnaire. */
class AdressesTest {
    @Test
    fun `sites, e-mails, pseudos et fichiers sont reconnus`() {
        val manques = listOf(
            "laplacedesartisans.fr", "va sur ecole.fr", "ECOLE.FR", "impots.gouv.fr", "impots.gouv", "mon-site.co.uk", "24heures.fr",
            "www.telephone", "https://telephone", "https", "ecole.fr/page?x=1", "ecole.fr.", "ecole.fr:8080/telephone", "site:ecole.fr",
            "wa.me/", "bit.ly/telephone", "(ecole.fr", "l'ecole.fr", "ecole.fr.merci", "t.co", "jean@", "jean.dupont@orange",
            "@laplacedesartisans", "jean_dupont", "photo.jpg", "resume.pdf",
        ).filterNot(::finitParUneAdresse)
        if (manques.isNotEmpty()) fail("non reconnus : $manques")
    }

    @Test
    fun `le français ordinaire n'est pas pris pour une adresse`() {
        val erreurs = listOf(
            "", "bonjour", "bonjour.", "bonjour.je", "voila.la", "fini.de", "ca va.et toi", "tu.es", "voila.comment", "bonjour...fr",
            "M.", "M.Dupont", "etc.", "p.ex.", "J.-C.", "s.n.c.f.", "3.50", "12.10.2026", "14.30", "et/ou", "km/h", "telephone:",
            "ecole.fr ", "ecole.fr, telephone", "_telephone_", "#laplacedesartisans", "rendez-vous",
        ).filter(::finitParUneAdresse)
        if (erreurs.isNotEmpty()) fail("pris pour des adresses : $erreurs")
    }

    @Test
    fun `seuls un site ou un e-mail entiers sont à retenir`() {
        val attendu = mapOf(
            "marie@exemple.fr" to "marie@exemple.fr", "Marie.Exemple@Exemple.fr." to "marie.exemple@exemple.fr",
            "Www.Banque-des-exemples.fr" to "www.banque-des-exemples.fr", "exemple.com/" to "exemple.com", "impots.gouv.fr" to "impots.gouv.fr",
            "wa.me/33600000000" to "wa.me/33600000000", "Exemple.fr/Page" to "exemple.fr/Page",
            "marie@" to null, "marie@exemple" to null, "marie@exemple.f" to null, "www.exemple" to null, "exemple" to null, "exemple." to null,
            "@exemple" to null, "jean_dupont" to null, "facture.pdf" to null, "fini.je" to null, "3.50" to null, "12.10.2026" to null,
            "https://exemple.fr/page?jeton=1" to null, "" to null,
        )
        assertEquals(attendu, attendu.mapValues { adresseEntiere(it.key) })
    }

    @Test
    fun `les adresses sont masquées pour la grammaire, sans déplacer le texte`() {
        val texte = "ils vont sur ecole.fr et jean@telephone.fr puis mange. Fin."
        assertEquals("ils vont sur xxxxxxxx et xxxxxxxxxxxxxxxxx puis mange. Fin.", masquerAdresses(texte))
        assertEquals("il est la. bien", masquerAdresses("il est la. bien"))
    }

    /** Un clavier réduit à l'essentiel : corrige à chaque séparateur d'après une petite table. */
    private class MiniClavier {
        val suivi = SuiviAdresse()
        val texte = StringBuilder()
        val vus = mutableListOf<String>()
        private var mot = ""

        fun taper(s: String): MiniClavier {
            for (c in s) {
                if (c.isLetterOrDigit() || c in "'-@") {
                    mot += c
                } else {
                    val tape = mot
                    val sep = c.toString()
                    val ecrit = if (suivi.dansUneAdresse(texte.toString(), sep)) tape
                    else suivi.motAEcrire(texte.toString(), tape, CORRECTIONS[tape] ?: tape, sep)
                    texte.setLength(texte.length - tape.length)
                    texte.append(ecrit)
                    mot = ""
                }
                texte.append(c)
                suivi.apresTouche(texte.toString(), mot)?.let {
                    texte.setLength(it.debut)
                    texte.append(it.nouvelleFin)
                }
                vus += texte.toString()
            }
            return this
        }

        /** Mot choisi dans la barre : le clavier ajoutera lui-même une espace avant la prochaine lettre. */
        fun espaceAuto(): MiniClavier {
            mot = ""
            texte.append(' ')
            suivi.espaceAjoutee(texte.toString())
            return this
        }

        override fun toString() = texte.toString()
    }

    private fun verifier(vararg cas: Pair<String, String>) {
        val echecs = cas.filter { (tape, attendu) -> MiniClavier().taper(tape).toString() != attendu }
            .map { (tape, attendu) -> "« $tape » → « ${MiniClavier().taper(tape)} » (attendu « $attendu »)" }
        if (echecs.isNotEmpty()) fail(echecs.joinToString("\n"))
    }

    @Test
    fun `une adresse retrouve ce qui a été tapé, une phrase garde ses corrections`() = verifier(
        "telephone." to "téléphone.",
        "telephone.f" to "téléphone.f",
        "telephone.fr" to "telephone.fr",
        "va sur telephone.fr, puis telephone." to "va sur telephone.fr, puis téléphone.",
        "telephone.telephone.fr" to "telephone.telephone.fr",
        "telephone.telephone@ecole.fr " to "telephone.telephone@ecole.fr ",
        "telephone.je " to "téléphone.je ",
        "telephone.comment " to "téléphone.comment ",
        "telephone.fr.telephone " to "telephone.fr.telephone ",
        "1telephone.fr " to "1telephone.fr ",
        "wa.me/telephone " to "wa.me/telephone ",
        "telephone_ " to "telephone_ ",
    )

    @Test
    fun `un mot n'est séparé que si rien n'est collé après`() = verifier(
        "parcontre " to "par contre ",
        "parcontre, " to "par contre, ",
        "parcontre." to "parcontre.",
        "parcontre. " to "par contre. ",
        "parcontre.." to "par contre..",
        "parcontre...mais " to "par contre...mais ",
        "(parcontre.)" to "(par contre.)",
        "parcontre.fr " to "parcontre.fr ",
        "parcontre.xyzz " to "parcontre.xyzz ",
        "telephone.parcontre " to "téléphone.par contre ",
        "#parcontre " to "#parcontre ",
    )

    @Test
    fun `un site n'est jamais affiché coupé`() {
        val vus = MiniClavier().taper("parcontre.fr ").vus
        assertEquals("parcontre.fr ".indices.map { "parcontre.fr ".substring(0, it + 1) }, vus)
    }

    @Test
    fun `l'espace mise par le clavier est retirée dans une adresse seulement`() {
        assertEquals("orange.fr", MiniClavier().taper("orange.").espaceAuto().taper("fr").toString())
        assertEquals("Orange.fr ", MiniClavier().taper("Orange.").espaceAuto().taper("Fr ").toString())
        assertEquals("orange.com/Page ", MiniClavier().taper("orange.").espaceAuto().taper("com/Page ").toString())
        assertEquals("jean@gmail.com ", MiniClavier().taper("jean").espaceAuto().taper("@gmail.com ").toString())
        assertEquals("telephone.dupont@gmail.com ", MiniClavier().taper("telephone.dupont").espaceAuto().taper("@gmail.com ").toString())
        assertEquals("téléphone.dupont comment ", MiniClavier().taper("telephone.dupont").espaceAuto().taper("comment ").toString())
        assertEquals("Fini. Comment ", MiniClavier().taper("Fini.").espaceAuto().taper("Comment ").toString())
        assertEquals("Fini. Info ", MiniClavier().taper("Fini.").espaceAuto().taper("Info ").toString())
        assertEquals("sur orange.fr ", MiniClavier().taper("sur").espaceAuto().taper("orange.").espaceAuto().taper("fr ").toString())
        assertEquals("salut @paul ", MiniClavier().taper("salut").espaceAuto().taper("@paul ").toString())
        assertEquals("Fini. telephone.fr ", MiniClavier().taper("Fini.").espaceAuto().taper("telephone.fr ").toString())
        assertEquals("bonjour orange.fr ", MiniClavier().taper("bonjour").espaceAuto().taper("orange.fr ").toString())
    }

    @Test
    fun `un mot corrigé n'est appris que s'il ne peut plus faire partie d'une adresse`() {
        fun apprend(motTape: String, correction: String, separateur: String) = SuiviAdresse().run {
            aRetenir(motAEcrire(motTape, motTape, correction, separateur), separateur)
        }
        assertTrue(apprend("telephone", "téléphone", " "))
        assertTrue(apprend("bonjour", "bonjour", "."))
        assertFalse(apprend("monsite", "monstre", ".")) // « .fr » va peut-être suivre
        assertFalse(apprend("parcontre", "par contre", "."))
        assertFalse(apprend("telephone", "telephone", "@"))
        // après une espace mise par le clavier, c'est un nouveau mot
        assertTrue(SuiviAdresse().run { espaceAjoutee("bonjour "); aRetenir("bonjour jean", ".") })
    }

    @Test
    fun `une correction annulée ou un curseur déplacé fait tout oublier`() {
        val suivi = SuiviAdresse()
        assertEquals("téléphone", suivi.motAEcrire("telephone", "telephone", "téléphone", "."))
        assertNull(suivi.apresTouche("telephone.f", "f")) // le mot tapé a été remis par un retour arrière
        assertNull(suivi.apresTouche("telephone.fr", "fr"))
        suivi.motAEcrire("telephone", "telephone", "téléphone", ".")
        assertNull(suivi.apresTouche("ailleurs f", "f"))
        assertNull(suivi.apresTouche("téléphone.fr", "fr"))
        // un emoji compte pour deux caractères
        suivi.motAEcrire("parcontre", "parcontre", "par contre", ".")
        assertEquals("par contre.😀", suivi.apresTouche("parcontre.😀", "")?.nouvelleFin)
        // le curseur est revenu au bout du mot corrigé, et l'utilisateur continue ce mot
        suivi.motAEcrire("telephone", "telephone", "téléphone", ".")
        assertNull(suivi.apresTouche("téléphone@", "téléphone@"))
    }

    private companion object {
        val CORRECTIONS = mapOf("telephone" to "téléphone", "parcontre" to "par contre", "ecole" to "école")
    }
}

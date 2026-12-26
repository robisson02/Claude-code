// SPDX-License-Identifier: GPL-3.0-only
package helium314.keyboard.latin

import android.text.InputType
import fr.correcteurreel.finitParUneAdresse
import helium314.keyboard.latin.settings.Settings
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import kotlin.test.assertEquals
import kotlin.test.assertTrue
import kotlin.test.fail

/**
 * Le clavier entier, touche par touche, avec le vrai dictionnaire (voir [BancClavier]) : un site ou un e-mail ressort
 * exactement comme il a été tapé, et le français ordinaire reste corrigé.
 *
 * Chaque cas est joué quatre fois : moteur chargé ou non (il se charge en arrière-plan), frappe lente ou rapide.
 */
@RunWith(RobolectricTestRunner::class)
@Config(shadows = [ServiceBranche::class, AttenteSansLimite::class], qualifiers = BancClavier.TELEPHONE)
class SitesEtEmailsTest {
    private val sansMajuscule = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_FLAG_AUTO_CORRECT or
        InputType.TYPE_TEXT_FLAG_MULTI_LINE
    private val avecMajuscule = sansMajuscule or InputType.TYPE_TEXT_FLAG_CAP_SENTENCES

    /** Joue [scenario] dans les quatre états et rassemble les échecs. */
    private fun partout(moteurs: List<Boolean> = listOf(false, true), scenario: (BancClavier) -> List<String>) {
        val echecs = mutableListOf<String>()
        for (rapide in listOf(false, true)) {
            val clavier = BancClavier(rapide = rapide, type = sansMajuscule)
            for (moteur in moteurs) {
                clavier.moteur(moteur)
                scenario(clavier).forEach {
                    echecs += "[moteur ${if (moteur) "chargé" else "absent"}, frappe ${if (rapide) "rapide" else "lente"}] $it"
                }
            }
        }
        if (echecs.isNotEmpty()) fail("${echecs.size} échec(s) :\n" + echecs.joinToString("\n"))
    }

    private fun BancClavier.nouveau(type: Int = sansMajuscule) = viderHistorique().ouvrirChamp("", type)

    /** Tape chaque texte dans un champ vide et compare le résultat. */
    private fun BancClavier.verifier(cas: List<Pair<String, String>>) = cas.mapNotNull { (tape, attendu) ->
        nouveau().taper(tape)
        if (texte == attendu) null else "« $tape » → « $texte » (attendu « $attendu »)"
    }

    @Test fun `un site ou un e-mail reste exactement comme il est tapé`() = partout { clavier ->
        ADRESSES.flatMap { adresse ->
            listOf("", "va sur ").mapNotNull { debut ->
                clavier.nouveau().taper("$debut$adresse")
                val sansEspaceFinale = clavier.texte
                clavier.taper(" ")
                when {
                    sansEspaceFinale != "$debut$adresse" -> "« $debut$adresse » → « $sansEspaceFinale »"
                    clavier.texte != "$debut$adresse " -> "« $debut$adresse  » → « ${clavier.texte} »"
                    else -> null
                }
            }
        }
    }

    @Test fun `un site n'est jamais coupé, même un instant`() = partout { clavier ->
        listOf("laplacedesartisans.fr ", "www.laplacedesartisans.fr ", "contact@laplacedesartisans.fr ", "parcontre.com ",
            "boulangeriedupont.fr ", "https://laplacedesartisans.fr/bonjour ", "instagram.com/laplacedesartisans ").mapNotNull { site ->
            clavier.nouveau().taper(site)
            val vu = clavier.journal.toList()
            val attendu = site.indices.map { site.substring(0, it + 1) }
            if (vu == attendu) null else "« $site » est passé par ${vu - attendu.toSet()}"
        }
    }

    @Test fun `la ponctuation autour d'un site ne change rien`() = partout { clavier ->
        clavier.verifier(listOf(
            "(ecole.fr) " to "(ecole.fr) ",
            "\"telephone.fr\" " to "\"telephone.fr\" ",
            "l'ecole.fr " to "l'ecole.fr ",
            "telephone.fr, puis ecole.fr. " to "telephone.fr, puis ecole.fr. ",
            "telephone.fr! ecole.fr? " to "telephone.fr! ecole.fr? ",
            "telephone.fr.merci " to "telephone.fr.merci ",
            "site:ecole.fr " to "site:ecole.fr ",
            "telephone.fr\nbonjour " to "telephone.fr\nbonjour ",
        ))
    }

    @Test fun `le français ordinaire reste corrigé`() = partout { clavier ->
        clavier.verifier(FRANCAIS)
    }

    @Test fun `un mot ou une abréviation ajoutés au lexique ne sont pas corrigés`() = partout(listOf(true)) { clavier ->
        clavier.verifier(listOf(
            "mon iban " to "mon iban ", "ok " to "ok ", "mdr " to "mdr ", "oula " to "oula ", "la maif " to "la maif ",
            "la tva " to "la TVA ", // un sigle : le dictionnaire du clavier lui met ses majuscules
        ))
    }

    @Test fun `la grammaire du moteur continue autour des sites, sans y toucher`() = partout(listOf(true)) { clavier ->
        clavier.verifier(listOf(
            "je vais a paris " to "je vais à Paris ",
            "ils mange. " to "ils mangent. ",
            "ils mange.fr " to "ils mange.fr ",
            "les enfants sont sur ecole.fr et ils mange " to "les enfants sont sur ecole.fr et ils mangent ",
            "monsite.net parlent bien " to "monsite.net parlent bien ",
            "il est la. " to "il est là. ",
            "p. ex. le pain " to "p. ex. le pain ",
            "r. des fleurs " to "r. des fleurs ",
        ))
    }

    @Test fun `la correction avant un point est immédiate`() = partout { clavier ->
        clavier.verifier(listOf("bonjour telephone." to "bonjour téléphone.", "l'ecole." to "l'école."))
    }

    @Test fun `retour arrière au milieu d'un site`() = partout { clavier ->
        listOf<Pair<String, BancClavier.() -> Unit>>(
            "laplacedesartisans.com " to { taper("laplacedesartisans.fr").effacer(2).taper("com ") },
            "telephone.com " to { taper("telephone.fr").effacer(2).taper("com ") },
            "telephone.fr " to { taper("telephone.fe").effacer().taper("r ") },
            "monsite.com " to { taper("monsite.fr").effacer(5).taper("te.com ") },
            "telephone.fr " to { taper("telephonne").effacer(2).taper("e.fr ") },
        ).mapNotNull { (attendu, gestes) ->
            clavier.nouveau().gestes()
            if (clavier.texte == attendu) null else "« ${clavier.texte} » (attendu « $attendu »)"
        }
    }

    @Test fun `annuler une correction puis continuer`() = partout { clavier ->
        listOf<Pair<String, BancClavier.() -> Unit>>(
            "telephone." to { taper("telephone.").effacer() },
            "telephone.fr " to { taper("telephone.").effacer().taper("fr ") },
            "telephone.je " to { taper("telephone.").effacer().taper("je ") },
            "telephone " to { taper("telephone ").effacer().taper(" ") },
            "parcontre " to { taper("parcontre ").effacer().taper(" ") },
        ).mapNotNull { (attendu, gestes) ->
            clavier.moteur(clavier.saisie != null).nouveau().gestes() // moteur neuf : il retient les corrections annulées
            if (clavier.texte == attendu) null else "« ${clavier.texte} » (attendu « $attendu »)"
        }
    }

    @Test fun `une abréviation gardée deux fois en minuscules le reste`() {
        val clavier = BancClavier(type = sansMajuscule)
        repeat(2) { clavier.nouveau().taper("mdr ").effacer().taper(" ") }
        assertEquals("mdr ", clavier.nouveau().taper("mdr ").texte)
    }

    @Test fun `mot choisi dans la barre puis fin de site`() = partout { clavier ->
        listOf<Triple<Int, String, BancClavier.() -> Unit>>(
            Triple(sansMajuscule, "laplacedesartisans.fr") { taper("laplacedesartisans").choisir("laplacedesartisans").taper(".fr") },
            Triple(sansMajuscule, "laplacedesartisans.fr ") { taper("laplacedesartisans").choisir("laplacedesartisans").taper(".fr ") },
            Triple(sansMajuscule, "Google.com/telephone ") { taper("goog").choisir("Google").taper(".com/telephone ") },
            Triple(avecMajuscule, "Google.fr ") { taper("goog").choisir("Google").taper(".fr ") },
            Triple(sansMajuscule, "va sur Google.fr ") { taper("va sur").choisir("sur").taper("goog").choisir("Google").taper(".fr ") },
            Triple(sansMajuscule, "jean.Dupont@orange.fr ") { taper("jean.dupon").choisir("Dupont").taper("@orange.fr ") },
            // Phrase ordinaire : le clavier met toujours lui-même l'espace après le point.
            Triple(sansMajuscule, "c'est fini. je pars ") { taper("c'est fini").choisir("fini").taper(".je pars ") },
            Triple(avecMajuscule, "C'est fini. Comment vas ") { taper("c'est fini").choisir("fini").taper(".comment vas ") },
            Triple(avecMajuscule, "C'est fini. Info ") { taper("c'est fini").choisir("fini").taper(".info ") },
            Triple(sansMajuscule, "bonjour @paul ") { taper("bonjour").choisir("bonjour").taper("@paul ") },
        ).mapNotNull { (type, attendu, gestes) ->
            clavier.nouveau(type).gestes()
            if (clavier.texte == attendu) null else "« ${clavier.texte} » (attendu « $attendu »)"
        }
    }

    @Test fun `curseur replacé dans un site`() = partout { clavier ->
        listOf<Pair<String, BancClavier.() -> Unit>>(
            "telephones.fr" to { ouvrirChamp("telephone.fr", sansMajuscule).placerCurseur(9).taper("s") },
            "laplacedesartisans.fr " to { ouvrirChamp("laplacedesartisans", sansMajuscule).placerCurseur(18).taper(".fr ") },
            "telephone.fr/ecole " to { ouvrirChamp("telephone.fr", sansMajuscule).placerCurseur(12).taper("/ecole ") },
            // Le mot corrigé redevient le mot en cours de frappe : c'est l'utilisateur qui le retouche.
            "l'école@fr." to { taper("lecole.").placerCurseur(7).taper("@fr") },
            "téléphones.fr." to { taper("telephone.").placerCurseur(9).taper("s.fr") },
        ).mapNotNull { (attendu, gestes) ->
            clavier.nouveau().gestes()
            if (clavier.texte == attendu) null else "« ${clavier.texte} » (attendu « $attendu »)"
        }
    }

    @Test fun `réglage « espace après la ponctuation »`() = partout { clavier ->
        clavier.reglage(Settings.PREF_AUTOSPACE_AFTER_PUNCTUATION, true)
        try {
            clavier.verifier(listOf(
                "laplacedesartisans.fr " to "laplacedesartisans.fr ",
                "telephone.fr " to "telephone.fr ",
                "voila.je pars " to "voilà. je pars ",
            ))
        } finally {
            clavier.reglage(Settings.PREF_AUTOSPACE_AFTER_PUNCTUATION, false)
        }
    }

    @Test fun `les morceaux d'un site ou d'un e-mail ne sont pas appris`() = partout { clavier ->
        listOf("laplacedesartisans.fr ", "jean.dupont@orange.fr ", "dupont@gmail.com ", "www.telephone.org ", "monsite.fr ").mapNotNull { adresse ->
            clavier.nouveau().taper(adresse)
            // Ni la fin de l'adresse, ni le mot que le clavier avait mis un instant à la place (« monstre.fr »).
            val appris = clavier.historique.filter { it.lowercase() in setOf("fr", "com", "org", "www") || '@' in it || it !in adresse }
            if (appris.isEmpty()) null else "« $adresse » a fait apprendre $appris"
        }
    }

    /** Tape [texte] et relève, à chaque touche où [quand] est vrai, ce que la bande propose de couper ou annonce de corriger. */
    private fun BancClavier.proposeDeCouper(texte: String, quand: () -> Boolean = { true }): List<String> = texte.mapNotNull { c ->
        taper("$c").suggestionsAJour()
        val coupes = suggestions.filter { ' ' in it } + listOfNotNull(correctionPrevue)
        if (coupes.isEmpty() || !quand()) null else "« ${this.texte} » : $coupes"
    }

    @Test fun `la barre ne propose pas de couper une adresse`() = partout { clavier ->
        listOf("www.laplacedesartisans.fr", "https://laplacedesartisans", "laplacedesartisans@orange.fr", "contact@laplacedesartisans",
            "jean_laplacedesartisans", "instagram.com/laplacedesartisans", "laplacedesartisans.fr").flatMap { adresse ->
            clavier.nouveau().proposeDeCouper(adresse) { finitParUneAdresse(clavier.texte) }
        } + listOf(5, 18).flatMap { position ->
            clavier.nouveau().ouvrirChamp("laplacedesartisans.fr", sansMajuscule).placerCurseur(position)
            clavier.suggestions.filter { ' ' in it }.map { "curseur en $position : $it" }
        }
    }

    /** Quand on touche une adresse déjà écrite, « org » n'est pas le début d'« organisé ». */
    @Test fun `une adresse entière n'a rien à compléter`() = partout { clavier ->
        listOf("laplacedesartisans.fr", "jeanne.essai@example.org", "www.exemple.fr/contact", "impots.gouv.fr").flatMap { adresse ->
            listOf(sansMajuscule, InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_EMAIL_ADDRESS).flatMap { type ->
                listOf(3, adresse.indexOf('.') + 1, adresse.length).mapNotNull { position ->
                    clavier.nouveau().ouvrirChamp("va sur $adresse", type).placerCurseur("va sur ".length + position)
                    if (clavier.suggestions.isEmpty()) null else "« $adresse », curseur en $position : ${clavier.suggestions.take(4)}"
                }
            }
        }
    }

    @Test fun `dans un champ d'adresse, rien n'est coupé ni corrigé`() = partout { clavier ->
        listOf(InputType.TYPE_TEXT_VARIATION_URI, InputType.TYPE_TEXT_VARIATION_EMAIL_ADDRESS, InputType.TYPE_TEXT_VARIATION_WEB_EMAIL_ADDRESS)
            .flatMap { listOf(it, it or InputType.TYPE_TEXT_FLAG_AUTO_CORRECT) }.flatMap { variante ->
                listOf("laplacedesartisans", "parcontre", "telephone", "ecole.").flatMap { mot ->
                    val propositions = clavier.nouveau(InputType.TYPE_CLASS_TEXT or variante).proposeDeCouper(mot)
                    clavier.taper(" ")
                    propositions + if (clavier.texte == "$mot ") emptyList() else listOf("« $mot  » → « ${clavier.texte} »")
                }
            }
    }

    @Test fun `ailleurs, la barre propose toujours de séparer deux mots collés`() = partout { clavier ->
        listOf("parcontre" to "par contre", "alamaison" to "à la maison").mapNotNull { (colle, separe) ->
            clavier.nouveau().taper("va sur $colle").suggestionsAJour()
            if (clavier.correctionPrevue == separe) null else "« $colle » : ${clavier.suggestions}"
        }
    }

    @Test fun `un nom de site tapé seul, la barre propose de le séparer sans jamais le faire d'elle-même`() = partout { clavier ->
        clavier.nouveau().taper("va sur laplacedesartisans").suggestionsAJour()
        val propose = "la place des artisans" in clavier.suggestions && clavier.correctionPrevue == null
        listOf(" ", ", ", ". ", "! ", "\n", " et alamaison ").mapNotNull { suite ->
            clavier.nouveau().taper("va sur laplacedesartisans$suite")
            val attendu = "va sur laplacedesartisans" + suite.replace("alamaison", "à la maison")
            if (propose && clavier.texte == attendu) null else "« $attendu » → « ${clavier.texte} », ${clavier.suggestions}"
        }
    }

    @Test fun `le moteur finit de se charger pendant la frappe`() {
        val clavier = BancClavier(moteur = false, type = sansMajuscule)
        clavier.taper("va sur laplacedes").moteur(true).taper("artisans.fr et telephone.").moteur(false).taper("fr ")
        assertEquals("va sur laplacedesartisans.fr et telephone.fr ", clavier.texte)
    }

    @Test fun `majuscule automatique en début de message`() {
        val clavier = BancClavier(moteur = false, type = avecMajuscule)
        assertEquals("Laplacedesartisans.fr ", clavier.taper("laplacedesartisans.fr ").texte)
        assertTrue(clavier.journal.none { "place des" in it }, clavier.journal.toString())
    }

    companion object {
        val ADRESSES = listOf(
            // Sites
            "laplacedesartisans.fr", "www.laplacedesartisans.fr", "https://laplacedesartisans.fr", "http://ecole.fr",
            "www.mon-site.fr/page?x=1", "https://www.mon-site.fr/page?x=1&nom=telephone", "monsite.fr", "mon-site.fr",
            "telephone.fr", "ecole.fr", "boulangeriedupont.fr", "recettesdecuisine.com", "leboncoin.fr", "parcontre.com",
            "impots.gouv.fr", "ecole.asso.fr", "fr.wikipedia.org/wiki/telephone", "instagram.com/laplacedesartisans",
            "monsite.co.uk", "24heures.fr", "1telephone.fr", "laplacedesartisans2.fr", "ecole.fr:8080/telephone",
            "wa.me/33612345678", "bit.ly/telephone", "ecole.shop", "telephone.be",
            "https://www.laplacedesartisans.fr/boutique/patisserie/gateaux?categorie=telephone&page=2",
            // E-mails, pseudos, identifiants
            "jean.dupont@orange.fr", "prenom.nom@etudiant.univ-lille.fr", "contact@laplacedesartisans.fr", "dupont@gmail.com",
            "jean_dupont@hotmail.fr", "jean+telephone@gmail.com", "service-client@telephone.fr", "telephone@ecole.fr",
            "@laplacedesartisans", "jean_dupont",
            // Fichiers
            "photo.jpg", "resume.pdf", "ecole.docx",
        )

        /** Même résultat avec et sans moteur. */
        val FRANCAIS = listOf(
            // Accents, y compris avant chaque ponctuation
            "telephone " to "téléphone ", "telephone. " to "téléphone. ", "telephone, " to "téléphone, ",
            "telephone! ecole? cafe; " to "téléphone! école? café; ", "telephone: ecole " to "téléphone: école ",
            "telephone...ecole... " to "téléphone...école... ", "(telephone) " to "(téléphone) ", "l'ecole " to "l'école ",
            "aujourdhui " to "aujourd'hui ", "telephone/mail et/ou " to "téléphone/mail et/ou ", "_telephone_ " to "_téléphone_ ",
            // Espace oubliée après un point : ce n'est pas un site
            "bonjour.je telephone " to "bonjour.je téléphone ", "voila.je pars " to "voilà.je pars ",
            "voila.comment vas " to "voilà.comment vas ", "voila.merci.telephone " to "voilà.merci.téléphone ",
            "voila.la suite " to "voilà.la suite ",
            // Mots collés : séparés à l'espace et à la ponctuation, et à l'espace qui suit un point
            "parcontre " to "par contre ", "parcontre, " to "par contre, ", "parcontre! " to "par contre! ",
            "parcontre. " to "par contre. ", "parcontre..." to "par contre...", "(parcontre.) " to "(par contre.) ",
            "parcontre...mais " to "par contre...mais ", "voila.parcontre " to "voilà.par contre ",
            "cestbon " to "c'est bon ", "alamaison " to "à la maison ", "ducoup " to "du coup ", "enfait " to "en fait ",
            "abientot. " to "à bientôt. ", "quil " to "qu'il ", "davance " to "d'avance ", "bonnejournee " to "bonne journée ",
            "sil " to "s'il ", "dacord " to "d'accord ", "daccord. " to "d'accord. ",
            // Trois espaces oubliées ou plus : un nom de site ou un pseudo
            "laplacedesartisans " to "laplacedesartisans ", "laplacedesartisans. " to "laplacedesartisans. ",
            // Ceux que le clavier ne sait pas séparer restent tels quels : surtout pas « jésus », « devais », « suis », « c' »
            "jesuis " to "jesuis ", "jevais " to "jevais ", "onva " to "onva ", "jsuis " to "jsuis ", "cc " to "cc ",
            // Majuscules et « œ », que le clavier connaît et pas notre moteur
            "paris " to "Paris ", "noel. " to "Noël. ", "noël " to "Noël ", "j'habite en france " to "j'habite en France ",
            "lyon " to "Lyon ", "l'allemagne " to "l'Allemagne ", "la sncf " to "la SNCF ",
            "ecoeurant " to "écœurant ", "mes voeux " to "mes vœux ", "la pierre " to "la pierre ", "une rose " to "une rose ",
            // Abréviations, nombres, heures, majuscules, traits d'union, points de suspension
            "M. Dupont " to "M. Dupont ", "etc. " to "etc. ", "p. ex. " to "p. ex. ", "J.-C. " to "J.-C. ", "s.n.c.f. " to "s.n.c.f. ",
            "3.50 euros " to "3.50 euros ", "le 12.10.2026 " to "le 12.10.2026 ", "vers 14.30 " to "vers 14.30 ",
            "rendez-vous " to "rendez-vous ", "bonjour... oui " to "bonjour... oui ", "#laplacedesartisans " to "#laplacedesartisans ",
            "Jean Dupont. " to "Jean Dupont. ", "bonjour\noui " to "bonjour\noui ",
        )
    }
}

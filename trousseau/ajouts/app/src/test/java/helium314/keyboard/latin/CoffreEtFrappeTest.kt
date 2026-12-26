// SPDX-License-Identifier: GPL-3.0-only
package helium314.keyboard.latin

import android.os.Handler
import android.os.Looper
import android.text.InputType
import android.view.inputmethod.BaseInputConnection
import android.view.inputmethod.ExtractedText
import android.view.inputmethod.ExtractedTextRequest
import android.view.inputmethod.InputConnection
import android.view.inputmethod.InputConnectionWrapper
import fr.trousseau.coffre.Partie
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import kotlin.test.assertEquals
import kotlin.test.assertTrue
import kotlin.test.fail

/**
 * Une valeur du coffre écrite dans un champ de texte, puis la personne continue : ce qu'elle tape ensuite ne fait ni
 * corriger, ni rouvrir, ni apprendre la valeur.
 */
@RunWith(RobolectricTestRunner::class)
@Config(shadows = [ServiceBranche::class, AttenteSansLimite::class, HistoriqueEspion::class], qualifiers = BancClavier.TELEPHONE)
class CoffreEtFrappeTest {
    private val banc = BancClavier()
    private val coffre = banc.latinIME.mCoffre

    private val texte = InputType.TYPE_CLASS_TEXT
    private val types = mapOf(
        "texte" to texte,
        "message" to (texte or InputType.TYPE_TEXT_FLAG_MULTI_LINE or InputType.TYPE_TEXT_FLAG_CAP_SENTENCES or
            InputType.TYPE_TEXT_FLAG_AUTO_CORRECT),
        "page web" to (texte or InputType.TYPE_TEXT_VARIATION_WEB_EDIT_TEXT or InputType.TYPE_TEXT_FLAG_AUTO_CORRECT),
        "nom" to (texte or InputType.TYPE_TEXT_VARIATION_PERSON_NAME or InputType.TYPE_TEXT_FLAG_CAP_WORDS),
        "e-mail" to (texte or InputType.TYPE_TEXT_VARIATION_EMAIL_ADDRESS),
    )
    private val valeurs = listOf(
        Partie.IDENTIFIANT to "jean.dupont", Partie.IDENTIFIANT to "club des cinq", Partie.IDENTIFIANT to "ils mange a paris",
        Partie.IDENTIFIANT to "zubrec", Partie.IDENTIFIANT to "ecole", Partie.EMAIL to "marie.zubrec@exemple.fr",
        Partie.TITULAIRE to "MARIE EXEMPLE",
    )
    /** Des nombres : leur champ n'est pas traité comme un mot de passe. */
    private val nombres = listOf(
        Partie.NUMERO to "4242424242424242", Partie.NUMERO to "4242 4242 4242 4242", Partie.CVC to "123",
        Partie.EXPIRATION to "05/31", Partie.MOT_DE_PASSE to "271828",
    )

    private fun ouvrir(type: Int, contenu: String) {
        banc.ouvrirChamp(contenu, type)
        banc.latinIME.onStartInput(ServiceBranche.infos, false)
        banc.latinIME.onStartInputView(ServiceBranche.infos, false)
        banc.attendre(300)
        HistoriqueEspion.vider()
        banc.moteur(true)
    }

    private fun ecrire(valeur: String, partie: Partie) {
        val debut = banc.champ.selectionStart
        val fin = banc.champ.selectionEnd
        assertTrue(coffre.saisir(if (partie == Partie.EXPIRATION) "05/2031" else valeur, partie))
        banc.latinIME.onUpdateSelection(debut, fin, banc.champ.selectionStart, banc.champ.selectionEnd,
            BaseInputConnection.getComposingSpanStart(banc.champ.text), BaseInputConnection.getComposingSpanEnd(banc.champ.text))
        banc.attendre(1_000)
    }

    /** Ce que le clavier a retenu des mots de la valeur, comme mot ou comme mot précédent. */
    private fun appris(valeur: String): List<String> {
        val mots = Regex("\\p{L}{3,}|\\d{2,}").findAll(valeur.lowercase()).map { it.value }.toList()
        val profil = banc.saisie!!.correcteur.profil.exporter().toString().lowercase()
        return mots.filter { m -> HistoriqueEspion.mots.any { m in it.lowercase() } }.map { "mot $it" } +
            mots.filter { m -> HistoriqueEspion.precedents.any { m in it.lowercase() } }.map { "précédent $it" } +
            mots.filter { it in profil }.map { "profil $it" }
    }

    @Test fun `ce qui est tape ensuite ne change pas la valeur et n'en apprend rien`() {
        val echecs = mutableListOf<String>()
        for ((nom, type) in types) for (avant in listOf("", "Bonjour, voila ")) for ((partie, valeur) in valeurs + nombres) {
            if (avant.isNotEmpty() && nom != "message") continue
            fun essai(geste: String, attendu: String = avant + valeur, action: () -> Unit) {
                ouvrir(type, avant)
                ecrire(valeur, partie)
                action()
                val fautes = listOfNotNull(
                    "devient « ${banc.texte} »".takeUnless { banc.texte.startsWith(attendu) },
                    "retient ${appris(valeur)}".takeUnless { appris(valeur).isEmpty() },
                )
                if (fautes.isNotEmpty()) echecs += "$nom, $avant« $valeur », $geste : ${fautes.joinToString()}"
            }
            fun pasRouvert(quand: String) {
                if (banc.enCours.isNotEmpty()) echecs += "$nom, $avant« $valeur », $quand : « ${banc.enCours} » est rouvert"
            }
            val fin = (avant + valeur).length
            essai("des mots") { banc.taper(" bonjour tu va a lyon ") }
            essai("des lettres collées", avant + valeur + "s ") { banc.taper("s merci ") }
            essai("curseur dedans puis à la fin") {
                banc.placerCurseur(fin - 2); pasRouvert("curseur dedans")
                banc.placerCurseur(fin); pasRouvert("curseur à la fin")
                banc.taper(" merci ")
            }
            essai("un caractère effacé", avant + valeur.dropLast(1) + " ") { banc.effacer(); banc.taper(" merci ") }
            essai("clavier fermé puis rouvert") {
                banc.latinIME.onFinishInputView(false)
                banc.latinIME.onStartInputView(ServiceBranche.infos, true)
                banc.attendre(1_000); pasRouvert("clavier rouvert")
                banc.taper(" merci ")
            }
        }
        if (echecs.isNotEmpty()) fail("${echecs.size} valeurs touchées\n" + echecs.joinToString("\n"))
    }

    /** Un champ Compose : juste après une écriture, l'appli donne encore l'ancien texte, puis annonce le curseur. */
    private inner class EnRetard(vraie: InputConnection) : InputConnectionWrapper(vraie, false) {
        private var ancien: Pair<String, String>? = null
        private fun retarder(action: () -> Boolean): Boolean {
            val champ = banc.champ
            val debut = champ.selectionStart
            if (ancien == null) ancien = banc.texte.take(debut) to banc.texte.drop(champ.selectionEnd)
            Handler(Looper.getMainLooper()).postDelayed({ ancien = null }, 16)
            return action()
        }
        override fun commitText(texte: CharSequence, position: Int) = retarder { super.commitText(texte, position) }
        override fun deleteSurroundingText(avant: Int, apres: Int) = retarder { super.deleteSurroundingText(avant, apres) }
        override fun getTextBeforeCursor(n: Int, flags: Int) = ancien?.first?.takeLast(n) ?: super.getTextBeforeCursor(n, flags)
        override fun getTextAfterCursor(n: Int, flags: Int) = ancien?.second?.take(n) ?: super.getTextAfterCursor(n, flags)
        override fun getExtractedText(demande: ExtractedTextRequest?, flags: Int) = ancien?.let { (avant, apres) ->
            ExtractedText().apply { text = avant + apres; selectionStart = avant.length; selectionEnd = avant.length }
        } ?: super.getExtractedText(demande, flags)
    }

    @Test fun `l'appli donne son texte en retard, la valeur n'est pas rouverte`() {
        for ((partie, valeur) in valeurs + (Partie.MOT_DE_PASSE to "ils mange Zubrec9")) for (avant in listOf("", "mari")) {
            ouvrir(texte, avant)
            ServiceBranche.connexion = EnRetard(ServiceBranche.connexion!!)
            assertTrue(coffre.saisir(valeur, partie))
            val debut = avant.length
            banc.attendre(20)
            banc.latinIME.onUpdateSelection(debut, debut, banc.curseur, banc.curseur, -1, -1)
            banc.attendre(60)
            banc.latinIME.onUpdateSelection(debut, debut, banc.curseur, banc.curseur, -1, -1)
            banc.attendre(1_000)
            assertEquals("", banc.enCours, valeur)
            assertEquals(valeur, banc.texte)
            banc.taper(" merci ")
            assertEquals("$valeur merci ", banc.texte)
            assertEquals(emptyList(), appris(valeur), valeur)
        }
    }

    @Test fun `majuscules, la valeur arrive telle quelle et la lettre suivante n'est pas en majuscule`() {
        for (majuscules in listOf(InputType.TYPE_TEXT_FLAG_CAP_SENTENCES, InputType.TYPE_TEXT_FLAG_CAP_WORDS, InputType.TYPE_TEXT_FLAG_CAP_CHARACTERS)) {
            ouvrir(texte or majuscules, "")
            ecrire("jean.dupont", Partie.IDENTIFIANT)
            assertEquals("jean.dupont", banc.texte)
            banc.taper("a")
            assertEquals(if (majuscules == InputType.TYPE_TEXT_FLAG_CAP_CHARACTERS) "jean.dupontA" else "jean.duponta", banc.texte)
        }
    }
}

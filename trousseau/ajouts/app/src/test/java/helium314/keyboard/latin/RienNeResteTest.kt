// SPDX-License-Identifier: GPL-3.0-only
package helium314.keyboard.latin

import android.content.ClipData
import android.content.ClipDescription
import android.content.ClipboardManager
import android.os.PersistableBundle
import android.text.InputType
import android.view.inputmethod.EditorInfo
import android.widget.FrameLayout
import fr.trousseau.coffre.Partie
import helium314.keyboard.keyboard.internal.keyboard_parser.floris.KeyCode
import helium314.keyboard.latin.common.Constants
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import org.robolectric.util.ReflectionHelpers
import org.robolectric.util.ReflectionHelpers.ClassParameter
import kotlin.test.assertEquals
import kotlin.test.assertNotNull
import kotlin.test.assertNull
import kotlin.test.assertTrue

/** Ce que le clavier ne doit pas retenir : ce qui est tapé dans notre appli, et les secrets copiés. */
@RunWith(RobolectricTestRunner::class)
@Config(shadows = [ServiceBranche::class, AttenteSansLimite::class, HistoriqueEspion::class], qualifiers = BancClavier.TELEPHONE)
class RienNeResteTest {
    private val banc = BancClavier()
    private val clavier = banc.latinIME
    private val pressePapiers = clavier.getSystemService(ClipboardManager::class.java)
    private val historique = clavier.clipboardHistoryManager
    private val secret = "Kravolin.zubrec/Tamosk9"
    private val texte = InputType.TYPE_CLASS_TEXT

    @Before fun vider() = historique.clearHistory()

    private fun ouvrir(paquet: String, type: Int = texte or InputType.TYPE_TEXT_FLAG_CAP_SENTENCES or InputType.TYPE_TEXT_FLAG_AUTO_CORRECT) {
        banc.ouvrirChamp("", type)
        ServiceBranche.infos.packageName = paquet
        clavier.onStartInput(ServiceBranche.infos, false)
        clavier.onStartInputView(ServiceBranche.infos, false)
        banc.attendre(300)
        HistoriqueEspion.vider()
        banc.moteur(true)
    }

    private fun appris() = HistoriqueEspion.mots + banc.saisie!!.correcteur.profil.let { it.usages.keys + it.quarantaine.keys + it.bigrammes.keys }

    @Test fun `rien de ce qui est tape dans notre appli n'est appris`() {
        ouvrir(clavier.packageName)
        banc.taper("Zubrec banque bonjour ils mange ")
        banc.taper("lion").choisir("lion").taper(" zubrec ")
        assertEquals(emptyList(), appris())
        assertTrue("mangent" in banc.texte, "la correction reste : ${banc.texte}")
        ouvrir("fr.exemple")
        banc.taper("Zubrec banque ")
        assertEquals(listOf("Zubrec", "banque"), HistoriqueEspion.mots.toList(), "ailleurs, comme d'habitude")
        assertTrue("banque" in appris())
    }

    private fun copier(texte: String, sensible: Boolean = false) {
        val copie = ClipData.newPlainText("", texte)
        if (sensible) copie.description.extras = PersistableBundle().apply { putBoolean(ClipDescription.EXTRA_IS_SENSITIVE, true) }
        pressePapiers.setPrimaryClip(copie)
        dater()
    }
    /** Robolectric date les copies avec l'horloge simulée ; Android, avec la vraie. */
    private fun dater() = ReflectionHelpers.callInstanceMethod<Unit>(pressePapiers.primaryClip!!.description, "setTimestamp",
        ClassParameter.from(Long::class.javaPrimitiveType, System.currentTimeMillis()))
    private fun retenus() = (0 until historique.getHistorySize()).mapNotNull { historique.getHistoryEntry(it)?.text }
    private fun pastille(type: Int = texte) =
        historique.getClipboardSuggestionView(EditorInfo().apply { inputType = type }, FrameLayout(clavier))

    @Test fun `un secret copie n'entre ni dans l'historique ni dans la bande`() {
        copier("rendez-vous mardi")
        assertEquals(listOf("rendez-vous mardi"), retenus())
        assertNotNull(pastille())
        copier(secret, sensible = true)
        assertEquals(listOf("rendez-vous mardi"), retenus())
        assertNull(pastille())
        assertNull(pastille(texte or InputType.TYPE_TEXT_VARIATION_PASSWORD))
        assertEquals(secret, historique.getPrimaryClipIfText(), "la touche Coller le colle toujours")
        copier("à demain")
        assertNotNull(pastille())
        assertEquals(setOf("rendez-vous mardi", "à demain"), retenus().toSet())
    }

    @Test fun `un mot de passe ecrit par le coffre puis recopie n'est pas retenu`() {
        ouvrir("fr.exemple", texte)
        assertTrue(clavier.mCoffre.saisir(secret, Partie.MOT_DE_PASSE))
        banc.attendre(1_000)
        val avant = retenus()
        copier("mon mot de passe : $secret") // par le menu de l'appli
        assertEquals(avant, retenus())
        assertNull(pastille())
        copier("à demain")
        assertNotNull(pastille())
        clavier.onCodeInput(KeyCode.CLIPBOARD_COPY_ALL, Constants.NOT_A_COORDINATE, Constants.NOT_A_COORDINATE, false)
        dater()
        assertEquals(secret, pressePapiers.primaryClip!!.getItemAt(0).text.toString())
        assertTrue(pressePapiers.primaryClip!!.description.extras!!.getBoolean(ClipDescription.EXTRA_IS_SENSITIVE), "Android le cache aussi")
        assertNull(pastille())
        assertTrue(retenus().none { secret in it })
    }
}

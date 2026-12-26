// SPDX-License-Identifier: GPL-3.0-only
package helium314.keyboard.latin

import android.app.AlertDialog
import android.app.KeyguardManager
import android.content.Intent
import android.hardware.biometrics.BiometricPrompt
import android.os.Looper
import android.text.InputType
import android.view.ContextThemeWrapper
import android.view.inputmethod.EditorInfo
import android.widget.EditText
import fr.trousseau.coffre.CleCoffre
import fr.trousseau.coffre.EmpreinteActivity
import fr.trousseau.coffre.Enveloppe
import fr.trousseau.coffre.EtatCle
import fr.trousseau.coffre.FausseFenetre
import fr.trousseau.coffre.FauxMagasin
import fr.trousseau.coffre.Partie
import helium314.keyboard.ShadowInputMethodManager2
import helium314.keyboard.ShadowLocaleManagerCompat
import helium314.keyboard.event.Event
import helium314.keyboard.latin.coffre.OuvreurDeFiche
import helium314.keyboard.latin.correcteur.CorrecteurReel
import org.junit.runner.RunWith
import org.robolectric.Robolectric
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config
import org.robolectric.shadows.ShadowAlertDialog
import java.time.Duration
import kotlin.test.AfterTest
import kotlin.test.BeforeTest
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertNotNull
import kotlin.test.assertNull
import kotlin.test.assertTrue

/**
 * Du panneau au champ, avec le vrai clavier, le vrai remplissage, la vraie activité et le vrai chiffrement.
 * Simulés : la fenêtre du système, le magasin de clés, et les changements de fenêtre d'Android.
 */
@RunWith(RobolectricTestRunner::class)
// Le paquet inventé isole cette classe : InputLogicTest remplace Handler, ce qui casse les objets créés ici.
@Config(instrumentedPackages = ["bac.a.sable.empreinte"], shadows = [
    ShadowLocaleManagerCompat::class,
    ShadowInputMethodManager2::class,
    ShadowKeyboardSwitcher::class,
    ServiceDeSaisie::class,
    HistoriqueEspion::class,
    FausseFenetre::class,
])
class CoffreDeBoutEnBoutTest {
    init {
        // Le moteur français ne sert pas ici, et chaque dictionnaire de plus finit par épuiser la mémoire des tests.
        CorrecteurReel::class.java.getDeclaredField("chargementLance").apply { isAccessible = true }.setBoolean(null, true)
    }

    private val app = RuntimeEnvironment.getApplication()
    private val clavier = Robolectric.setupService(LatinIME::class.java)
    private val remplissage get() = clavier.mCoffre.remplissage
    private val secret = "Kravolin.zubrec/Tamosk9"
    private val motDePasse = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_PASSWORD

    private val cleCoffre = CleCoffre(app)
    private val scelles = mutableMapOf<String, ByteArray>()
    private var ouvertures = 0
    private val ouvreur = OuvreurDeFiche(clavier, remplissage, { cleCoffre.preparer(coffreVide = false) }, { "Nom de $it" }) { fiche, cle ->
        ouvertures++
        val (identifiant, mdp) = String(Enveloppe.ouvrir(cle, fiche, scelles.getValue(fiche))).split("\n")
        mapOf(Partie.IDENTIFIANT to identifiant, Partie.MOT_DE_PASSE to mdp)
    }

    private lateinit var champ: EditText
    private val texte get() = champ.text.toString()

    @BeforeTest fun preparer() {
        ServiceDeSaisie.raz(); HistoriqueEspion.mots.clear(); FausseFenetre.ouvertes.clear(); ShadowAlertDialog.reset()
        FauxMagasin.installer()
        shadowOf(app.getSystemService(KeyguardManager::class.java)).setIsDeviceSecure(true)
        // Dans l'appli : une empreinte crée le coffre, puis deux fiches sont enregistrées.
        val ouverture = (cleCoffre.preparer(coffreVide = true) as EtatCle.Prete).ouverture
        val cle = ouverture.finir(ouverture.chiffreur)
        scelles["fiche-1"] = Enveloppe.sceller(cle, "fiche-1", "marie.exemple\n$secret".toByteArray())
        scelles["fiche-2"] = Enveloppe.sceller(cle, "fiche-2", "paul.exemple\nautre-Secret2".toByteArray())
        champ = EditText(ContextThemeWrapper(app, android.R.style.Theme_Material_Light)).apply { id = 77; inputType = motDePasse }
        demarrer()
    }

    @AfterTest fun ranger() { FauxMagasin.retirer(); ouvreur.arreter() }

    private fun avancer(ms: Long) = shadowOf(Looper.getMainLooper()).idleFor(Duration.ofMillis(ms))

    private fun demarrer(visible: Boolean = true) {
        val info = EditorInfo()
        ServiceDeSaisie.ic = champ.onCreateInputConnection(info)
        info.packageName = "fr.exemple.appli"; info.fieldId = champ.id; info.autofillId = champ.autofillId
        ServiceDeSaisie.info = info
        clavier.onStartInput(info, false)
        if (visible) montrer()
    }

    private fun montrer() { ServiceDeSaisie.visible = true; clavier.onStartInputView(ServiceDeSaisie.info, false) }

    /** Notre fenêtre prend la place : le clavier se cache et n'a plus de champ. */
    private fun notreFenetreDevant() {
        clavier.onFinishInputView(false); ServiceDeSaisie.visible = false; clavier.onWindowHidden(); clavier.onFinishInput()
        ServiceDeSaisie.ic = null
        ServiceDeSaisie.info = EditorInfo().apply { packageName = app.packageName }
        clavier.onStartInput(ServiceDeSaisie.info, false)
    }

    private fun toucherLaFiche(fiche: String) =
        ouvreur.demander(remplissage.demander(fiche, Partie.MOT_DE_PASSE, clavier.mCoffre.champActuel()!!))

    private fun activite(): EmpreinteActivity {
        repeat(300) { if (shadowOf(app).peekNextStartedActivity() == null) { Thread.sleep(10); avancer(0) } }
        assertEquals(EmpreinteActivity::class.java.name, assertNotNull(shadowOf(app).nextStartedActivity).component!!.className)
        return Robolectric.buildActivity(EmpreinteActivity::class.java).setup().windowFocusChanged(true).get().also { notreFenetreDevant() }
    }

    private fun revenirAuChamp() {
        demarrer(visible = false); avancer(150)
        assertEquals("", texte, "rien tant que le clavier n'est pas revenu")
        assertEquals(1, ServiceDeSaisie.demandesAffichage, "le clavier est rappelé")
        montrer(); avancer(150)
    }

    @Test fun `une fiche touchee, un doigt, la valeur est dans le champ`() {
        toucherLaFiche("fiche-1")
        val a = activite()
        avancer(3_000)
        assertEquals("Nom de fiche-1", FausseFenetre.ouvertes.single().vraie.subtitle)
        assertEquals(0, ouvertures, "rien n'est déchiffré avant l'empreinte")
        FausseFenetre.ouvertes.single().bonDoigt()
        assertTrue(a.isFinishing)
        assertEquals("", texte)
        revenirAuChamp()
        assertEquals(secret, texte)
        avancer(20_000)
        assertEquals(secret, texte, "une seule fois")
        assertEquals(setOf(Partie.IDENTIFIANT, Partie.MOT_DE_PASSE), remplissage.partiesDisponibles())
        avancer(41_000)
        assertEquals(emptySet(), remplissage.partiesDisponibles())
        clavier.onEvent(Event.createEventForCodePointFromUnknownSource(' '.code)); avancer(1_000)
        assertEquals(emptyList(), HistoriqueEspion.mots)
    }

    @Test fun `annuler ramene le clavier sans rien ecrire`() {
        toucherLaFiche("fiche-1")
        val a = activite(); avancer(2_000)
        FausseFenetre.ouvertes.single().rappel.onAuthenticationError(BiometricPrompt.BIOMETRIC_ERROR_USER_CANCELED, null)
        assertTrue(a.isFinishing); assertNull(ShadowAlertDialog.getLatestAlertDialog())
        revenirAuChamp(); avancer(20_000)
        assertEquals("", texte); assertEquals(0, ouvertures); assertEquals(emptySet(), remplissage.partiesDisponibles())
    }

    @Test fun `ecran eteint pendant la demande, rien n'est dechiffre`() {
        toucherLaFiche("fiche-1"); activite()
        clavier.sendBroadcast(Intent(Intent.ACTION_SCREEN_OFF)); avancer(1_000)
        FausseFenetre.ouvertes.single().bonDoigt()
        demarrer(); avancer(20_000)
        assertEquals(0, ouvertures); assertEquals("", texte); assertEquals(emptySet(), remplissage.partiesDisponibles())
    }

    @Test fun `cle perdue ou fiche abimee, un message puis le clavier revient`() {
        fun essai(prepare: () -> Unit, attendu: String) {
            prepare()
            ServiceDeSaisie.demandesAffichage = 0; FausseFenetre.ouvertes.clear(); ShadowAlertDialog.reset(); demarrer()
            toucherLaFiche("fiche-1")
            val a = activite()
            FausseFenetre.ouvertes.singleOrNull()?.bonDoigt()
            val message = assertNotNull(ShadowAlertDialog.getLatestAlertDialog())
            assertTrue(attendu in shadowOf(message).message, shadowOf(message).message.toString())
            avancer(100_000)
            assertFalse(a.isFinishing, "le message attend d'être lu")
            message.getButton(AlertDialog.BUTTON_POSITIVE).performClick(); avancer(0)
            assertTrue(a.isFinishing)
            revenirAuChamp(); avancer(20_000)
            assertEquals("", texte); assertEquals(emptySet(), remplissage.partiesDisponibles())
        }
        essai({ scelles["fiche-1"]!!.let { it[20] = (it[20] + 1).toByte() } }, "abîmée")
        essai({ FauxMagasin.cles.clear() }, "ne peut plus ouvrir le coffre")
        assertEquals(0, FausseFenetre.ouvertes.size)
    }

    @Test fun `deux fiches touchees de suite, la derniere compte`() {
        toucherLaFiche("fiche-1"); toucherLaFiche("fiche-2")
        activite()
        assertEquals("Nom de fiche-2", FausseFenetre.ouvertes.single().vraie.subtitle)
        assertNull(shadowOf(app).nextStartedActivity, "une seule fenêtre")
        FausseFenetre.ouvertes.single().bonDoigt()
        revenirAuChamp()
        assertEquals("autre-Secret2", texte)
    }
}

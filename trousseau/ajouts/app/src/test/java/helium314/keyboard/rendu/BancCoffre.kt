// SPDX-License-Identifier: GPL-3.0-only
package helium314.keyboard.rendu

import android.app.KeyguardManager
import android.graphics.Rect
import android.inputmethodservice.InputMethodService
import android.os.Binder
import android.os.SystemClock
import android.text.InputType
import android.view.ContextThemeWrapper
import android.view.MotionEvent
import android.view.View
import android.view.ViewGroup
import android.view.inputmethod.EditorInfo
import android.view.inputmethod.InputBinding
import android.view.inputmethod.InputConnection
import android.widget.Button
import android.widget.EditText
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.TextView
import androidx.core.view.allViews
import fr.trousseau.coffre.Categorie
import fr.trousseau.coffre.CleCoffre
import fr.trousseau.coffre.Coffre
import fr.trousseau.coffre.Contenu
import fr.trousseau.coffre.EmpreinteActivity
import fr.trousseau.coffre.EtatCle
import fr.trousseau.coffre.FausseFenetre
import fr.trousseau.coffre.FauxMagasin
import fr.trousseau.coffre.Partie
import org.junit.After
import org.robolectric.Robolectric
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config
import org.robolectric.annotation.Implementation
import org.robolectric.annotation.Implements
import org.robolectric.shadows.ShadowChoreographer
import org.robolectric.shadows.ShadowService
import org.robolectric.util.ReflectionHelpers
import org.robolectric.util.ReflectionHelpers.ClassParameter
import java.io.File

/** Une appli est reliée au clavier, comme sur un vrai téléphone : sans cela, le coffre ne s'ouvre pas. */
@Implements(InputMethodService::class)
class ShadowAppliReliee : ShadowService() {
    @Implementation
    fun getCurrentInputBinding() = InputBinding(null, Binder(), 10_200, 1)
}

/**
 * Le vrai clavier devant un vrai coffre, dont les fiches sont inventées. Seuls sont simulés la fenêtre d'empreinte du système
 * et le magasin de clés.
 */
@Config(shadows = [ShadowAppliReliee::class, FausseFenetre::class])
abstract class BancCoffre : Rendu() {
    protected val banque = motDePasse("Banque des Exemples", "marie.exemple", "Kravolin.zubrec/9")
    protected val boutique = motDePasse("Boutique en ligne", "marie@exemple.fr", "Tamosk-41-violet")
    protected val mediatheque = motDePasse("Médiathèque", "", "lire+relire7")
    protected val carteBleue = carte("Carte bleue", "4242424242424242")
    protected val carteVoyage = carte("Carte de voyage", "5555555555554444")
    protected val personnel = email("Personnel", "marie@exemple.fr")
    protected val travail = email("Travail", "m.exemple@atelier-exemple.fr")

    protected fun motDePasse(nom: String, identifiant: String, valeur: String = "Inutile-0") =
        Contenu(Categorie.MOT_DE_PASSE, nom, mapOf(Partie.IDENTIFIANT to identifiant, Partie.MOT_DE_PASSE to valeur))
    protected fun carte(nom: String, numero: String) = Contenu(Categorie.CARTE, nom, mapOf(
        Partie.NUMERO to numero, Partie.EXPIRATION to "05/2031", Partie.CVC to "123", Partie.TITULAIRE to "MARIE EXEMPLE"))
    protected fun email(nom: String, adresse: String) = Contenu(Categorie.EMAIL, nom, mapOf(Partie.EMAIL to adresse))

    protected lateinit var coffre: Coffre
    private lateinit var cle: ByteArray

    @After fun rangerLeMagasin() { FauxMagasin.retirer() }

    /** Un coffre neuf, qui contient ces fiches ; la dernière est la plus récente. */
    protected fun Scene.remplirLeCoffre(vararg contenus: Contenu) {
        FauxMagasin.installer()
        FausseFenetre.ouvertes.clear()
        shadowOf(app.getSystemService(KeyguardManager::class.java)).apply { setIsDeviceSecure(true); setKeyguardLocked(false) }
        File(app.noBackupFilesDir, "coffre").deleteRecursively()
        Coffre.oublier()
        coffre = Coffre.de(app)
        val ouverture = (CleCoffre(app).preparer(coffreVide = true) as EtatCle.Prete).ouverture
        cle = ouverture.finir(ouverture.chiffreur)
        contenus.forEach { ajouter(it) }
    }

    protected fun ajouter(contenu: Contenu) {
        Thread.sleep(2) // deux fiches n'ont jamais la même date
        coffre.enregistrer(cle, null, contenu)
    }

    /** « Modifier » puis « Enregistrer » dans l'appli. */
    protected fun corriger(avant: Contenu, apres: Contenu) {
        Thread.sleep(2)
        coffre.enregistrer(cle, coffre.fiches.single { it.nom == avant.nom }.id, apres)
    }

    /** Un champ comme en déclarent les applis : [indice] est son texte grisé. */
    protected fun Scene.champ(indice: String, type: Int, action: Int = EditorInfo.IME_ACTION_NEXT) = EditText(contexte).apply {
        hint = indice; inputType = type; imeOptions = action; id = View.generateViewId()
    }

    /** Le clavier ouvert dans le premier de ces champs, les uns sous les autres. */
    protected fun Scene.clavierSur(vararg champs: EditText): ClavierOuvert {
        vue { activite ->
            val marge = (20 * activite.resources.displayMetrics.density).toInt()
            val page = LinearLayout(activite).apply { orientation = LinearLayout.VERTICAL; setPadding(marge, marge, marge, marge) }
            champs.forEach { page.addView(it, ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT) }
            FrameLayout(activite).apply { fitsSystemWindows = true; addView(page) }
        }
        champs.first().requestFocus()
        return ouvrirClavier()
    }

    private val Scene.contexte get() = ContextThemeWrapper(app,
        if (nuit) android.R.style.Theme_Material_NoActionBar else android.R.style.Theme_Material_Light_NoActionBar)

    /** La personne touche un autre champ sans que le clavier se ferme. [appli] : celle où il se trouve. */
    protected fun Scene.allerAu(champ: EditText, clavier: ClavierOuvert, appli: String = "exemple.application") {
        champ.requestFocus()
        val infos = EditorInfo().apply { packageName = appli; fieldId = champ.id }
        val connexion = champ.onCreateInputConnection(infos)
        ReflectionHelpers.callInstanceMethod<Any?>(InputMethodService::class.java, clavier.ime, "doStartInput",
            ClassParameter.from(InputConnection::class.java, connexion), ClassParameter.from(EditorInfo::class.java, infos),
            ClassParameter.from(Boolean::class.javaPrimitiveType!!, false))
        patienter()
    }

    /** Un bouton de la bande, qu'il faut peut-être faire défiler pour l'atteindre. */
    protected fun Scene.toucherLeBouton(texte: String, clavier: ClavierOuvert) {
        val bouton = clavier.barre.allViews.first { it is Button && it.text.toString() == texte }
        bouton.requestRectangleOnScreen(Rect(0, 0, bouton.width, bouton.height), true)
        patienter()
        toucher(texte)
    }

    /** Deux appuis vifs au même endroit, comme sur une icône d'ordinateur. */
    protected fun Scene.toucherDeuxFois(texte: String) = toucherPuis(texte) { encore -> encore() }

    /** Un appui vif, puis aussitôt [ensuite], qui reçoit de quoi appuyer encore au même endroit. */
    protected fun Scene.toucherPuis(texte: String, ensuite: (encore: () -> Unit) -> Unit) {
        val (racine, x, y) = Reperage.chercher(texte).last()
        val appuyer = {
            val debut = SystemClock.uptimeMillis()
            racine.dispatchTouchEvent(MotionEvent.obtain(debut, debut, MotionEvent.ACTION_DOWN, x, y, 0))
            patienter(60)
            racine.dispatchTouchEvent(MotionEvent.obtain(debut, SystemClock.uptimeMillis(), MotionEvent.ACTION_UP, x, y, 0))
            patienter(150)
        }
        ShadowChoreographer.setPaused(true) // sinon une animation se joue d'un coup, et l'horloge avance d'autant
        appuyer()
        ensuite(appuyer)
        ShadowChoreographer.setPaused(false)
        patienter()
    }

    /** Le bon doigt, sur la demande que vient de faire le clavier. */
    protected fun Scene.poserLeDoigt() {
        attendre("la demande d'empreinte") { shadowOf(app).peekNextStartedActivity() != null }
        check(shadowOf(app).nextStartedActivity.component!!.className == EmpreinteActivity::class.java.name)
        val fenetre = Robolectric.buildActivity(EmpreinteActivity::class.java).setup().windowFocusChanged(true)
        FausseFenetre.ouvertes.removeLast().bonDoigt()
        fenetre.pause().stop().destroy()
        patienter(1_500)
    }

    /** Les boutons de la bande, de gauche à droite. */
    protected val ClavierOuvert.boutons get() =
        barre.allViews.filter { it is Button && it.isShown }.map { (it as Button).text.toString() }.toList()
    /** Ce que TalkBack en dit. */
    protected val ClavierOuvert.lectures get() =
        barre.allViews.filter { it is Button && it.isShown }.map { it.contentDescription.toString() }.toList()
    /** Les autres textes de la bande : mots proposés, message. */
    protected val ClavierOuvert.mots get() = barre.allViews
        .filter { it is TextView && it !is Button && it.isShown && it.text.isNotEmpty() }.map { (it as TextView).text.toString() }.toList()

    protected companion object {
        const val TEXTE = InputType.TYPE_CLASS_TEXT
        const val SECRET = TEXTE or InputType.TYPE_TEXT_VARIATION_PASSWORD
        const val ADRESSE = TEXTE or InputType.TYPE_TEXT_VARIATION_EMAIL_ADDRESS
        const val CHIFFRES = InputType.TYPE_CLASS_NUMBER
    }
}

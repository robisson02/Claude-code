// SPDX-License-Identifier: GPL-3.0-only
package helium314.keyboard.rendu

import android.app.Activity
import android.app.Application
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.content.pm.ApplicationInfo
import android.content.pm.ServiceInfo
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Insets
import android.graphics.Paint
import android.graphics.RectF
import android.graphics.Typeface
import android.inputmethodservice.InputMethodService
import android.os.Binder
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.os.SystemClock
import android.provider.Settings.Secure
import android.text.InputType
import android.view.MotionEvent
import android.view.View
import android.view.ViewGroup
import android.view.WindowInsets
import android.view.WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS
import android.view.WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS
import android.view.WindowManager
import android.view.inputmethod.EditorInfo
import android.view.inputmethod.InputConnection
import android.view.inputmethod.InputMethodInfo
import android.view.inputmethod.InputMethodManager
import android.view.inputmethod.InputMethodSubtype
import android.view.inspector.WindowInspector
import android.widget.EditText
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.TextView
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.runtime.Composable
import androidx.compose.ui.platform.ViewRootForTest
import androidx.compose.ui.semantics.SemanticsNode
import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.semantics.getAllSemanticsNodes
import androidx.compose.ui.semantics.getOrNull
import fr.correcteurreel.ProfilUtilisateur
import fr.correcteurreel.Saisie
import helium314.keyboard.event.Event
import helium314.keyboard.keyboard.Key
import helium314.keyboard.keyboard.Keyboard
import helium314.keyboard.keyboard.KeyboardSwitcher
import helium314.keyboard.keyboard.MainKeyboardView
import helium314.keyboard.keyboard.internal.keyboard_parser.floris.KeyCode
import helium314.keyboard.latin.DictionaryFacilitator
import helium314.keyboard.latin.LatinIME
import helium314.keyboard.latin.R
import helium314.keyboard.latin.SuggestedWords
import helium314.keyboard.latin.SuggestedWords.SuggestedWordInfo
import helium314.keyboard.latin.WordComposer
import helium314.keyboard.latin.common.Constants
import helium314.keyboard.latin.correcteur.CorrecteurReel
import helium314.keyboard.latin.database.ClipboardDao
import helium314.keyboard.latin.database.Database
import helium314.keyboard.latin.inputlogic.InputLogic
import helium314.keyboard.latin.settings.Settings
import helium314.keyboard.latin.suggestions.SuggestionStripView
import helium314.keyboard.latin.utils.DeviceProtectedUtils
import helium314.keyboard.latin.utils.SubtypeSettings
import helium314.keyboard.latin.utils.prefs
import org.junit.runner.RunWith
import org.robolectric.Robolectric
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import org.robolectric.annotation.Implementation
import org.robolectric.annotation.Implements
import org.robolectric.annotation.LooperMode
import org.robolectric.shadows.ShadowInputMethodManager
import org.robolectric.shadows.ShadowLooper
import org.robolectric.util.ReflectionHelpers
import org.robolectric.util.ReflectionHelpers.ClassParameter
import java.io.File
import java.lang.reflect.Proxy
import java.util.concurrent.TimeUnit
import kotlin.math.roundToInt

/** Écran du Galaxy S24 : 1080 x 2340 px à 480 ppp, soit 360 x 780 dp ; téléphone en français. */
const val GALAXY_S24 = "fr-rFR-w360dp-h780dp-notnight-480dpi"

private const val TAILLE_DEMANDEE = "robolectric.windowManager.useRequestedSize"

/** Les deux apparences du téléphone. */
enum class Mode(val suffixe: String, internal val qualificatif: String) {
    JOUR("jour", "+notnight"),
    NUIT("nuit", "+night"),
}

/**
 * Barres du système : leur place (en dp) est réservée comme sur un vrai téléphone, leur dessin (heure, trait) est
 * symbolique. Ce sont les hauteurs standard d'Android ; celles du vrai téléphone peuvent être un peu différentes.
 */
enum class Barres(internal val haut: Int, internal val bas: Int) { AUCUNE(0, 0), GESTES(24, 24), BOUTONS(24, 48) }

/** Ce qu'on garde de la photo. */
enum class Cadre { ECRAN, CLAVIER }

/**
 * Banc de captures : affiche les vraies vues de l'application (clavier, panneaux, écrans Compose, dialogues) sur un
 * Galaxy S24 simulé par Robolectric en dessin natif, et les enregistre en PNG. Aucun émulateur nécessaire.
 *
 * ```
 * class MesCaptures : Rendu() {
 *     @Test fun email() = capture("clavier-email") { clavier(Champ.EMAIL) } // clavier-email-jour.png, clavier-email-nuit.png
 *     @Test fun ecran() = capture("mon-ecran") { compose { MonTheme { MonEcran() } } }
 * }
 * ```
 * Les images vont dans `app/build/rendu`, ou dans le dossier donné par la variable d'environnement RENDU_DOSSIER.
 */
@RunWith(RobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@LooperMode(LooperMode.Mode.PAUSED)
@Config(
    sdk = [36],
    qualifiers = GALAXY_S24,
    shadows = [ShadowClaviersInstalles::class],
    // Paquet qui n'existe pas : il suffit à donner aux captures leur propre bac à sable (leurs propres variables
    // statiques), pour qu'elles ne gênent pas les autres tests lancés dans la même machine virtuelle, ni l'inverse.
    instrumentedPackages = ["helium314.keyboard.rendu.isole"],
)
abstract class Rendu {

    /**
     * Monte [scene], attend que tout soit calme, puis enregistre `<nom>-jour.png` et `<nom>-nuit.png` (sauf si la scène
     * a déjà pris elle-même cette photo-là, par `photo()`).
     * Chaque mode repart d'une application neuve (réglages d'origine, presse-papiers vide, rien d'appris).
     */
    protected fun capture(
        nom: String,
        modes: List<Mode> = listOf(Mode.JOUR, Mode.NUIT),
        cadre: Cadre = Cadre.ECRAN,
        barres: Barres = Barres.GESTES,
        scene: Scene.() -> Unit,
    ) {
        for (mode in modes) {
            val debut = System.currentTimeMillis()
            // Les fenêtres (menus, dialogues) prennent la taille demandée et leur place, au lieu de tout l'écran.
            val avant = System.setProperty(TAILLE_DEMANDEE, "true")
            RuntimeEnvironment.setQualifiers(mode.qualificatif)
            reglerBarres(barres)
            remettreANeuf()
            val s = Scene(nom, mode, cadre, barres)
            try {
                s.scene()
                if ("" !in s.photosPrises) s.photo()
            } finally {
                s.fermer()
                if (avant == null) System.clearProperty(TAILLE_DEMANDEE) else System.setProperty(TAILLE_DEMANDEE, avant)
            }
            println("RENDU $nom ${mode.suffixe} : ${System.currentTimeMillis() - debut} ms")
        }
    }

    /** Remet à neuf ce que l'application garde en mémoire statique d'une capture à l'autre. */
    private fun remettreANeuf() {
        val app = RuntimeEnvironment.getApplication()
        app.prefs().edit().clear().commit()
        ReflectionHelpers.setStaticField(DeviceProtectedUtils::class.java, "prefs", null)
        app.prefs().edit().clear().commit()
        Settings.init(app)
        // elle ajoute les langues à celles déjà lues : dans l'appli, on ne passe ici qu'une fois
        ReflectionHelpers.getStaticField<MutableMap<*, *>>(SubtypeSettings::class.java, "resourceSubtypesByLocale").clear()
        SubtypeSettings.init(app)

        ReflectionHelpers.setStaticField(ClipboardDao::class.java, "instance", null)
        ReflectionHelpers.getStaticField<Database?>(Database::class.java, "instance")?.close()
        ReflectionHelpers.setStaticField(Database::class.java, "instance", null)
        app.deleteDatabase(Database.NAME)
        (app.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager).clearPrimaryClip()

        // Le lexique (long à charger) reste en mémoire, mais pas ce que le Correcteur Réel a appris.
        ReflectionHelpers.getStaticField<Saisie?>(CorrecteurReel::class.java, "saisie")?.correcteur?.let { it.profil = ProfilUtilisateur(it.lexique) }

        ShadowClaviersInstalles.declarer(app)
    }

    private fun reglerBarres(barres: Barres) {
        // org.robolectric.shadows.SystemUi n'est pas (encore) publique dans Robolectric 4.16.
        val systemUi = "org.robolectric.shadows.SystemUi"
        val classe = Class.forName(systemUi)
        fun comportement(interfaceVoulue: String, cote: String, dp: Int): Any {
            val type = Class.forName("$systemUi\$$interfaceVoulue")
            val bord = Class.forName("$systemUi\$SystemBar\$Side").enumConstants!!.first { it.toString() == cote }
            return Proxy.newProxyInstance(type.classLoader, arrayOf(type)) { objet, methode, arguments ->
                when (methode.name) {
                    "calculateSide" -> bord
                    "calculateSize" -> (dp * RuntimeEnvironment.getApplication().resources.displayMetrics.density).roundToInt()
                    "equals" -> objet === arguments[0]
                    "hashCode" -> System.identityHashCode(objet)
                    else -> interfaceVoulue
                }
            }
        }
        val systeme = classe.getDeclaredMethod("systemUiForDefaultDisplay").apply { isAccessible = true }.invoke(null)
        classe.declaredMethods.first { it.name == "setBehavior" }.apply { isAccessible = true }.invoke(
            systeme,
            comportement("StatusBarBehavior", "TOP", barres.haut),
            comportement("NavigationBarBehavior", "BOTTOM", barres.bas),
        )
    }
}

/** Ce qui est à l'écran pendant une capture. */
class Scene internal constructor(
    val nom: String,
    val mode: Mode,
    private val cadre: Cadre,
    private val barres: Barres,
) {
    val app: Application get() = RuntimeEnvironment.getApplication()
    val nuit get() = mode == Mode.NUIT
    internal val photosPrises = HashSet<String>()
    private val aFermer = ArrayDeque<() -> Unit>()

    /** Ouvre une vraie activité de l'application (avec son onCreate) et la laisse au premier plan. */
    fun <A : Activity> activite(classe: Class<A>, intention: Intent? = null): A = ouvrir(classe, intention, 0) {}

    /** Affiche un écran Compose en plein écran, dans une ComponentActivity (ViewModel, cycle de vie, retour : tout y est). */
    fun compose(contenu: @Composable () -> Unit): ComponentActivity =
        ouvrir(ComponentActivity::class.java) {
            enableEdgeToEdge()
            setContent(content = contenu)
        }

    /** Affiche une vue classique en plein écran, sous les barres du système (la vue tient compte des marges si elle veut). */
    fun vue(fabrique: (Activity) -> View): View {
        lateinit var vue: View
        ouvrir(Activity::class.java) {
            vue = fabrique(this).also { setContentView(it) }
            val clair = APPEARANCE_LIGHT_STATUS_BARS or APPEARANCE_LIGHT_NAVIGATION_BARS
            window.insetsController!!.setSystemBarsAppearance(if (nuit) 0 else clair, clair)
        }
        return vue
    }

    private fun <A : Activity> ouvrir(
        classe: Class<A>,
        intention: Intent? = null,
        theme: Int = themeNeutre,
        remplir: A.() -> Unit,
    ): A {
        val controleur = Robolectric.buildActivity(classe, intention)
        val activite = controleur.get()
        if (theme != 0) activite.setTheme(theme)
        controleur.create()
        activite.remplir()
        // Avec les gestes, Android ne pose pas de voile derrière la barre de navigation ; Robolectric l'ignore.
        if (barres == Barres.GESTES) activite.window.isNavigationBarContrastEnforced = false
        controleur.start().postCreate(null).resume().visible().topActivityResumed(true)
        aFermer.addFirst { controleur.pause().stop().destroy() }
        patienter()
        return activite
    }

    /**
     * Ouvre le vrai clavier (la fenêtre du service LatinIME) sous un vrai champ de saisie de type [champ],
     * qui contient déjà [texte].
     */
    fun clavier(champ: Champ = Champ.TEXTE, texte: String = "", attendreDictionnaires: Boolean = true): ClavierOuvert {
        lateinit var saisie: EditText
        vue { activite ->
            saisie = EditText(activite).apply {
                inputType = champ.type
                imeOptions = champ.action
                setText(texte)
                setSelection(text.length)
            }
            val page = LinearLayout(activite).apply {
                orientation = LinearLayout.VERTICAL
                setPadding(20.dp, 20.dp, 20.dp, 20.dp)
                addView(TextView(activite).apply { text = champ.etiquette; textSize = 14f })
                addView(saisie, ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT)
            }
            FrameLayout(activite).apply { fitsSystemWindows = true; addView(page) } // fitsSystemWindows remplace les marges
        }
        saisie.requestFocus()
        return ouvrirClavier(attendreDictionnaires)
    }

    /**
     * Ouvre le vrai clavier pour le champ qui a le focus dans l'écran déjà affiché (EditText ou champ Compose, choisi
     * avant avec [toucher]) et prévient cet écran de la place prise (`imePadding`), comme sur le téléphone.
     */
    fun ouvrirClavier(attendreDictionnaires: Boolean = true): ClavierOuvert {
        BibliothequeNative.charger()
        val cible = Photographe.fenetres().lastOrNull { it.findFocus()?.onCheckIsTextEditor() == true }?.findFocus()
        checkNotNull(cible) { "aucun champ de saisie n'a le focus : le toucher d'abord" }
        val controleur = Robolectric.buildService(LatinIME::class.java).create()
        val ime = controleur.get()
        val ouvert = ClavierOuvert(this, ime, cible)
        aFermer.addFirst {
            ouvert.annulerDoigt()
            ShadowClaviersInstalles.ouvert = null
            ime.hideWindow()
            controleur.destroy()
            ime.window.dismiss()
            ShadowLooper.idleMainLooper()
        }
        return ouvert.apply {
            ouvrir(attendreDictionnaires)
            val hauteur = app.resources.displayMetrics.heightPixels - hautDuClavier()
            cible.rootView.dispatchApplyWindowInsets(
                WindowInsets.Builder(cible.rootWindowInsets)
                    .setInsets(WindowInsets.Type.ime(), Insets.of(0, 0, 0, hauteur))
                    .setVisible(WindowInsets.Type.ime(), true)
                    .build()
            )
            patienter()
        }
    }

    /**
     * Touche du doigt ce qui porte [texte] à l'écran (texte ou description pour l'accessibilité), dans une vue classique
     * ou un écran Compose, puis laisse l'écran réagir. Le texte exact l'emporte sur un texte qui le contient.
     */
    fun toucher(texte: String, long: Boolean = false) {
        val cibles = Reperage.chercher(texte)
        check(cibles.isNotEmpty()) { "« $texte » n'est pas à l'écran. On y lit : ${Reperage.textes()}" }
        val (racine, x, y) = cibles.last() // la fenêtre du dessus
        val debut = SystemClock.uptimeMillis()
        racine.dispatchTouchEvent(MotionEvent.obtain(debut, debut, MotionEvent.ACTION_DOWN, x, y, 0))
        ShadowLooper.idleMainLooper(if (long) 700 else 50, TimeUnit.MILLISECONDS)
        racine.dispatchTouchEvent(MotionEvent.obtain(debut, SystemClock.uptimeMillis(), MotionEvent.ACTION_UP, x, y, 0))
        patienter()
    }

    /** Tous les textes visibles, de haut en bas : pratique pour vérifier un écran sans regarder l'image. */
    fun textes(): List<String> = Reperage.textes()

    /**
     * Laisse passer [ms] millisecondes de temps virtuel, image par image (animations, messages différés), en laissant
     * aussi travailler les fils d'arrière-plan.
     */
    fun patienter(ms: Long = 600) {
        repeat((ms / 16 + 1).toInt()) {
            ShadowLooper.idleMainLooper(16, TimeUnit.MILLISECONDS)
            Photographe.image()
            if (it % 8 == 0) Thread.sleep(2)
        }
    }

    /** Attend (en temps réel) qu'une coroutine, un dictionnaire ou un fil d'arrière-plan ait rendu [condition] vraie. */
    fun attendre(quoi: String, delaiMax: Long = 20_000, condition: () -> Boolean) {
        val fin = System.currentTimeMillis() + delaiMax
        while (!condition()) {
            check(System.currentTimeMillis() < fin) { "$quoi : toujours pas prêt après $delaiMax ms" }
            ShadowLooper.idleMainLooper()
            Thread.sleep(10)
        }
        ShadowLooper.idleMainLooper()
    }

    /**
     * Enregistre l'écran une fois calmé (les barres de défilement s'effacent en 1,5 s).
     * [suffixe] distingue plusieurs photos d'une même capture.
     */
    fun photo(suffixe: String = "", cadre: Cadre = this.cadre): File {
        check(photosPrises.add(suffixe)) { "$nom : la photo « $suffixe » existe déjà, elle serait écrasée" }
        patienter(1_600)
        val ecran = Photographe.ecran(barres)
        val image = when (cadre) {
            Cadre.ECRAN -> ecran
            Cadre.CLAVIER -> hautDuClavier().let { Bitmap.createBitmap(ecran, 0, it, ecran.width, ecran.height - it) }
        }
        val dossier = File(System.getenv("RENDU_DOSSIER") ?: "build/rendu").apply { mkdirs() }
        val fichier = File(dossier, listOf(nom, suffixe, mode.suffixe).filter { it.isNotEmpty() }.joinToString("-") + ".png")
        fichier.outputStream().use { image.compress(Bitmap.CompressFormat.PNG, 100, it) }
        println("RENDU -> ${fichier.absolutePath} (${image.width}x${image.height})")
        return fichier
    }

    private fun hautDuClavier(): Int {
        val fond = KeyboardSwitcher.getInstance().stripContainer.parent as View
        return IntArray(2).also { fond.getLocationOnScreen(it) }[1].coerceAtLeast(0)
    }

    internal fun fermer() {
        while (aFermer.isNotEmpty()) aFermer.removeFirst()()
        ShadowLooper.idleMainLooper()
        val restes = WindowInspector.getGlobalWindowViews()
        if (restes.isNotEmpty()) println("RENDU attention, fenêtres restées ouvertes : $restes")
    }

    private val themeNeutre
        get() = if (nuit) android.R.style.Theme_Material_NoActionBar else android.R.style.Theme_Material_Light_NoActionBar

    private val Int.dp get() = (this * app.resources.displayMetrics.density).roundToInt()
}

/** Champs de saisie tels que les applications et les pages web les déclarent. */
enum class Champ(val etiquette: String, val type: Int, val action: Int = EditorInfo.IME_ACTION_DONE) {
    TEXTE(
        "Message",
        InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_FLAG_CAP_SENTENCES or InputType.TYPE_TEXT_FLAG_AUTO_CORRECT
                or InputType.TYPE_TEXT_FLAG_MULTI_LINE,
        EditorInfo.IME_ACTION_NONE,
    ),
    LIGNE("Nom", InputType.TYPE_CLASS_TEXT, EditorInfo.IME_ACTION_NEXT),
    EMAIL(
        "Adresse e-mail",
        InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_EMAIL_ADDRESS,
        EditorInfo.IME_ACTION_NEXT,
    ),
    EMAIL_WEB(
        "Adresse e-mail (page web)",
        InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_WEB_EMAIL_ADDRESS,
        EditorInfo.IME_ACTION_NEXT,
    ),
    MOT_DE_PASSE("Mot de passe", InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_PASSWORD),
    MOT_DE_PASSE_WEB(
        "Mot de passe (page web)",
        InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_WEB_PASSWORD,
        EditorInfo.IME_ACTION_GO,
    ),
    NOMBRE("Numéro de carte", InputType.TYPE_CLASS_NUMBER, EditorInfo.IME_ACTION_NEXT),
    TELEPHONE("Téléphone", InputType.TYPE_CLASS_PHONE, EditorInfo.IME_ACTION_NEXT),
    SITE("Adresse du site", InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_URI, EditorInfo.IME_ACTION_GO),
    RECHERCHE("Rechercher", InputType.TYPE_CLASS_TEXT, EditorInfo.IME_ACTION_SEARCH),
}

/** Le vrai clavier, ouvert sous un vrai champ : ce qui est tapé arrive dans [cible] par l'InputConnection. */
class ClavierOuvert internal constructor(private val scene: Scene, val ime: LatinIME, val cible: View) {
    private val aiguillage get() = KeyboardSwitcher.getInstance()
    val touches: MainKeyboardView get() = aiguillage.mainKeyboardView
    val clavier: Keyboard get() = aiguillage.keyboard!!
    val barre: SuggestionStripView get() = ime.window.window!!.decorView.findViewById(R.id.suggestion_strip_view)
    /** Ce que l'application dit au clavier sur le champ. */
    val infos = EditorInfo()
    lateinit var connexion: InputConnection
        private set
    /** Ce que contient le champ. */
    val texte: String get() = "${connexion.getTextBeforeCursor(100_000, 0)}${connexion.getTextAfterCursor(100_000, 0)}"
    private val logique: InputLogic get() = ReflectionHelpers.getField(ime, "mInputLogic")
    /** Le mot que HeliBoard tient pour « en cours de frappe » (souligné, proposé dans la barre, bientôt appris), ou null. */
    val motEnCours: String?
        get() = ReflectionHelpers.getField<WordComposer>(logique, "mWordComposer").typedWord.takeIf { it.isNotEmpty() }
    /** Les mots tapés dans cette capture que HeliBoard (25 s après) ou le Correcteur Réel vont retenir. */
    val motsAppris: Set<String>
        get() {
            val dictionnaires = ReflectionHelpers.getField<Any>(ime, "mDictionaryFacilitator")
            val profil = ReflectionHelpers.getStaticField<Saisie?>(CorrecteurReel::class.java, "saisie")?.correcteur?.profil
            return ReflectionHelpers.getField<Map<String, *>>(dictionnaires, "wordsWaitingForHistory").keys +
                    profil?.run { usages.keys + quarantaine.keys + appris.keys }.orEmpty()
        }

    internal fun ouvrir(attendreDictionnaires: Boolean) {
        // Ce que fait le système : donner un jeton à la fenêtre, relier le champ, puis montrer le clavier.
        val jeton = Binder()
        ReflectionHelpers.setField(InputMethodService::class.java, ime, "mToken", jeton)
        ReflectionHelpers.callInstanceMethod<Any?>(ime.window, "setToken", ClassParameter.from(IBinder::class.java, jeton))
        // Robolectric ignore fitInsetsSides : sans ceci, il couperait la fenêtre du clavier au-dessus de la barre de
        // navigation, alors que sur un téléphone elle va jusqu'au bas de l'écran et reçoit la marge à respecter.
        ime.window.window!!.apply { attributes = attributes.apply { fitInsetsTypes = WindowInsets.Type.statusBars() } }
        infos.packageName = "exemple.application"
        infos.fieldId = 1
        connexion = checkNotNull(cible.onCreateInputConnection(infos)) { "$cible n'accepte pas de saisie" }
        curseur = Curseur(infos.initialSelStart, infos.initialSelEnd, -1, -1)
        ShadowClaviersInstalles.ouvert = this
        ReflectionHelpers.callInstanceMethod<Any?>(
            InputMethodService::class.java, ime, "doStartInput",
            ClassParameter.from(InputConnection::class.java, connexion),
            ClassParameter.from(EditorInfo::class.java, infos),
            ClassParameter.from(Boolean::class.javaPrimitiveType!!, false),
        )
        ime.showWindow(true)
        if (attendreDictionnaires) attendreDictionnaires()
        scene.patienter()
    }

    /** Attend le moteur Correcteur Réel et, si la bibliothèque native est là, le dictionnaire de HeliBoard. */
    fun attendreDictionnaires() {
        if (ime.resources.configuration.locales[0].language == "fr" || Settings.getValues().mLocale.language == "fr") {
            scene.attendre("le lexique du Correcteur Réel") {
                ReflectionHelpers.getStaticField<Any?>(CorrecteurReel::class.java, "saisie") != null
            }
        }
        if (BibliothequeNative.chargee) {
            val dictionnaires = ReflectionHelpers.getField<DictionaryFacilitator>(ime, "mDictionaryFacilitator")
            scene.attendre("le dictionnaire principal") { dictionnaires.hasAtLeastOneInitializedMainDictionary() }
        }
    }

    /** Tape [texte] sur les vraies touches (appui puis relâchement) ; ce qui n'a pas de touche visible est envoyé tel quel. */
    fun taper(texte: String): ClavierOuvert {
        texte.codePoints().forEach { signe ->
            val touche = touche(signe)
            if (touche != null) {
                poser(touche)
                lever()
            } else {
                ime.onEvent(Event.createEventForCodePointFromUnknownSource(signe))
            }
            ShadowLooper.idleMainLooper(40, TimeUnit.MILLISECONDS)
        }
        scene.patienter()
        return this
    }

    /**
     * Appuie sur la vraie touche qui porte ce [KeyCode] : « ?123 » (SYMBOL_ALPHA), effacer, majuscule... Celles qui
     * changent de clavier réagissent au doigt et non au code : pour elles, [code] ne ferait rien.
     */
    fun appuyer(code: Int): ClavierOuvert {
        poser(checkNotNull(clavier.getKey(code)) { "pas de touche de code $code sur ce clavier" })
        lever()
        scene.patienter()
        return this
    }

    /** Envoie un [KeyCode] comme le ferait un bouton de la barre d'outils (presse-papiers, tout sélectionner...). */
    fun code(code: Int): ClavierOuvert {
        ime.onCodeInput(code, Constants.NOT_A_COORDINATE, Constants.NOT_A_COORDINATE, false)
        scene.patienter()
        return this
    }

    /** Pose le doigt sur une touche et l'y laisse [ms] millisecondes : bulle de la lettre, puis menu des accents. */
    fun maintenir(signe: Char, ms: Long = 400): ClavierOuvert {
        poser(checkNotNull(touche(signe.code)) { "pas de touche « $signe » sur ce clavier" })
        scene.patienter(ms)
        return this
    }

    /** Lève le doigt posé par [maintenir]. */
    fun lever() {
        val (x, y) = doigt ?: return
        val t = SystemClock.uptimeMillis()
        touches.dispatchTouchEvent(MotionEvent.obtain(appui, t, MotionEvent.ACTION_UP, x, y, 0))
        doigt = null
    }

    /**
     * Ce que fait Android quand le clavier disparaît sous un doigt posé. HeliBoard compte les doigts en mémoire statique :
     * un doigt oublié passerait pour un deuxième doigt dans la capture suivante, qui perdrait sa majuscule automatique.
     */
    internal fun annulerDoigt() {
        val (x, y) = doigt ?: return
        touches.dispatchTouchEvent(MotionEvent.obtain(appui, SystemClock.uptimeMillis(), MotionEvent.ACTION_CANCEL, x, y, 0))
        doigt = null
    }

    /** Remplace ce qu'affiche la barre de suggestions ; le premier mot est celui qui est tapé. */
    fun suggestions(tape: String, vararg mots: String, corrige: Boolean = false): ClavierOuvert {
        fun info(mot: String, sorte: Int) =
            SuggestedWordInfo(mot, "", SuggestedWordInfo.MAX_SCORE, sorte, null, SuggestedWordInfo.NOT_AN_INDEX, SuggestedWordInfo.NOT_A_CONFIDENCE)
        val motTape = info(tape, SuggestedWordInfo.KIND_TYPED)
        val liste = ArrayList(listOf(motTape) + mots.map { info(it, SuggestedWordInfo.KIND_CORRECTION) })
        ime.setSuggestions(SuggestedWords(liste, null, motTape, false, corrige, false, SuggestedWords.INPUT_STYLE_TYPING, SuggestedWords.NOT_A_SEQUENCE_NUMBER))
        scene.patienter()
        return this
    }

    /** Déplie ou replie la barre d'outils (la flèche à gauche de la barre de suggestions). */
    fun outils(visibles: Boolean = true): ClavierOuvert {
        barre.setToolbarVisibility(visibles)
        scene.patienter()
        return this
    }

    /**
     * Remplit l'historique du presse-papiers avec des extraits inventés, puis l'ouvre comme la touche du clavier.
     * Les extraits datent des dernières minutes : HeliBoard efface au bout de 10 minutes ceux qui ne sont pas épinglés.
     */
    fun pressePapiers(extraits: List<String>, epingles: Int = 0): ClavierOuvert {
        val dao = checkNotNull(ClipboardDao.getInstance(ime))
        val maintenant = System.currentTimeMillis()
        extraits.forEachIndexed { i, extrait -> dao.addClip(maintenant - (i + 1) * 30_000L, i < epingles, extrait) }
        return code(KeyCode.CLIPBOARD)
    }

    // --- touches et curseur ---

    private var doigt: Pair<Float, Float>? = null
    private var appui = 0L

    private fun touche(signe: Int): Key? {
        if (!touches.isShown) return null
        return clavier.getKey(signe) ?: clavier.getKey(Character.toUpperCase(signe))
    }

    private fun poser(touche: Key) {
        val x = touches.paddingLeft + touche.x + touche.width / 2f
        val y = touches.paddingTop + touche.y + touche.height / 2f
        doigt = x to y
        appui = SystemClock.uptimeMillis()
        touches.dispatchTouchEvent(MotionEvent.obtain(appui, appui, MotionEvent.ACTION_DOWN, x, y, 0))
        ShadowLooper.idleMainLooper(30, TimeUnit.MILLISECONDS)
    }

    private data class Curseur(val debut: Int, val fin: Int, val motDebut: Int, val motFin: Int)
    private var curseur = Curseur(0, 0, -1, -1)

    /** Le champ signale au système que son curseur a bougé ; le système le répète au clavier, un peu après. */
    internal fun curseurDeplace(vue: View, debut: Int, fin: Int, motDebut: Int, motFin: Int) {
        val nouveau = Curseur(debut, fin, motDebut, motFin)
        val ancien = curseur
        if (vue !== cible || nouveau == ancien) return
        curseur = nouveau
        Handler(Looper.getMainLooper()).post { ime.onUpdateSelection(ancien.debut, ancien.fin, debut, fin, motDebut, motFin) }
    }
}

/** Retrouve ce qui est écrit à l'écran, dans les vues classiques comme dans Compose. */
internal object Reperage {
    /** Un endroit à toucher : la vue racine de la fenêtre, et le point dans cette fenêtre. */
    data class Cible(val racine: View, val x: Float, val y: Float)

    private class Texte(val texte: String, val cible: Cible)

    fun chercher(texte: String): List<Cible> {
        val tous = tout()
        val exacts = tous.filter { it.texte.equals(texte, ignoreCase = true) }
        return exacts.ifEmpty { tous.filter { it.texte.contains(texte, ignoreCase = true) } }.map { it.cible }
    }

    fun textes(): List<String> = tout().sortedBy { it.cible.y }.map { it.texte }.distinct()

    private fun tout(): List<Texte> = Photographe.fenetres().flatMap { racine -> ArrayList<Texte>().also { parcourir(racine, racine, it) } }

    private fun parcourir(vue: View, racine: View, sortie: MutableList<Texte>) {
        if (!vue.isShown || vue.width == 0 || vue.height == 0) return
        val coin = IntArray(2).also { vue.getLocationInWindow(it) }
        if (vue is ViewRootForTest) {
            for (noeud in vue.semanticsOwner.getAllSemanticsNodes(mergingEnabled = false)) {
                val centre = noeud.boundsInWindow.center
                if (noeud.boundsInWindow.isEmpty) continue
                for (texte in noeud.ecrit()) sortie += Texte(texte, Cible(racine, centre.x, centre.y))
            }
        }
        val cible = Cible(racine, coin[0] + vue.width / 2f, coin[1] + vue.height / 2f)
        val ecrit = (vue as? TextView)?.text?.toString().orEmpty().ifEmpty { vue.contentDescription?.toString().orEmpty() }
        if (ecrit.isNotBlank()) sortie += Texte(ecrit, cible)
        if (vue is ViewGroup) for (i in 0 until vue.childCount) parcourir(vue.getChildAt(i), racine, sortie)
    }

    private fun SemanticsNode.ecrit(): List<String> =
        (config.getOrNull(SemanticsProperties.Text).orEmpty().map { it.text }
                + listOfNotNull(config.getOrNull(SemanticsProperties.EditableText)?.text)
                + config.getOrNull(SemanticsProperties.ContentDescription).orEmpty()).filter { it.isNotBlank() }
}

/** Photographie toutes les fenêtres ouvertes, empilées comme sur le téléphone. */
internal object Photographe {
    private val moteur = Class.forName("org.robolectric.shadows.HardwareRenderingScreenshot")

    /**
     * Une image de l'écran, comme Android en fait 60 par seconde : les vues qui ont changé se redessinent (sans calculer
     * les pixels). Robolectric ne le fait pas, or c'est en se dessinant que Compose remet en page ce qui bouge
     * (navigation, animations), qu'un défilement avance et que sa barre s'efface.
     */
    fun image() {
        for (fenetre in WindowInspector.getGlobalWindowViews()) {
            if (!fenetre.isShown || fenetre.width == 0 || fenetre.height == 0) continue
            val racine = ReflectionHelpers.callInstanceMethod<Any?>(View::class.java, fenetre, "getViewRootImpl") ?: continue
            val moteurDeRendu = ReflectionHelpers.getField<Any?>(ReflectionHelpers.getField(racine, "mAttachInfo"), "mThreadedRenderer") ?: continue
            ReflectionHelpers.callInstanceMethod<Any?>(moteurDeRendu, "updateViewTreeDisplayList", ClassParameter.from(View::class.java, fenetre))
        }
    }

    fun ecran(barres: Barres): Bitmap {
        val metriques = RuntimeEnvironment.getApplication().resources.displayMetrics
        val ecran = Bitmap.createBitmap(metriques.widthPixels, metriques.heightPixels, Bitmap.Config.ARGB_8888)
        val toile = Canvas(ecran)
        toile.drawColor(Color.BLACK)
        val fenetres = fenetres()
        for (vue in fenetres) {
            val attributs = vue.layoutParams as WindowManager.LayoutParams
            if (attributs.flags and WindowManager.LayoutParams.FLAG_DIM_BEHIND != 0)
                toile.drawColor(Color.argb((attributs.dimAmount * 255).roundToInt(), 0, 0, 0))
            val image = Bitmap.createBitmap(vue.width, vue.height, Bitmap.Config.ARGB_8888)
            ReflectionHelpers.callStaticMethod<Any?>(
                moteur, "takeScreenshot",
                ClassParameter.from(View::class.java, vue), ClassParameter.from(Bitmap::class.java, image),
            )
            val coin = IntArray(2).also { vue.getLocationOnScreen(it) }
            toile.drawBitmap(image, coin[0].toFloat(), coin[1].toFloat(), null)
        }
        if (barres != Barres.AUCUNE) dessinerBarres(toile, ecran, fenetres, barres, metriques.density)
        return ecran
    }

    /** Fenêtres visibles, de la plus basse à la plus haute (application, puis ses menus, puis le clavier, puis ses bulles). */
    fun fenetres(): List<View> {
        val vues = WindowInspector.getGlobalWindowViews().filter { it.isShown && it.width > 0 && it.height > 0 }
        fun attributs(vue: View) = vue.layoutParams as WindowManager.LayoutParams
        fun etage(vue: View): Int {
            val a = attributs(vue)
            val sousFenetre = a.type in WindowManager.LayoutParams.FIRST_SUB_WINDOW..WindowManager.LayoutParams.LAST_SUB_WINDOW
            val parent = if (sousFenetre) vues.firstOrNull { it !== vue && it.windowToken == a.token } else null
            return if (parent != null) attributs(parent).type else a.type
        }
        return vues.sortedBy { etage(it) }
    }

    /** L'heure, la batterie et le trait de navigation : un simple repère, dans la couleur que l'application demande au système. */
    private fun dessinerBarres(toile: Canvas, ecran: Bitmap, fenetres: List<View>, barres: Barres, d: Float) {
        // La valeur effective de la fenêtre, qui tient compte aussi des anciens drapeaux setSystemUiVisibility.
        fun apparence(vue: View?): Int {
            val racine = vue?.let { ReflectionHelpers.callInstanceMethod<Any?>(View::class.java, it, "getViewRootImpl") } ?: return 0
            val attributs = ReflectionHelpers.getField<WindowManager.LayoutParams>(racine, "mWindowAttributes")
            return ReflectionHelpers.getField(ReflectionHelpers.getField<Any>(attributs, "insetsFlags"), "appearance")
        }
        val type = { vue: View -> (vue.layoutParams as WindowManager.LayoutParams).type }
        val application = fenetres.lastOrNull { type(it) == WindowManager.LayoutParams.TYPE_BASE_APPLICATION }
        val basDecran = fenetres.lastOrNull { type(it) == WindowManager.LayoutParams.TYPE_INPUT_METHOD } ?: application
        val encre = Paint(Paint.ANTI_ALIAS_FLAG)
        encre.color = if (apparence(application) and APPEARANCE_LIGHT_STATUS_BARS != 0) 0xFF1B1B1B.toInt() else Color.WHITE
        encre.textSize = 14 * d
        encre.typeface = Typeface.create(Typeface.DEFAULT, 500, false)
        toile.drawText("9:41", 24 * d, 17 * d, encre)
        val l = ecran.width.toFloat()
        encre.style = Paint.Style.STROKE
        encre.strokeWidth = d
        toile.drawRoundRect(RectF(l - 46 * d, 7.5f * d, l - 26 * d, 17.5f * d), 3 * d, 3 * d, encre)
        encre.style = Paint.Style.FILL
        toile.drawRoundRect(RectF(l - 44 * d, 9.5f * d, l - 32 * d, 15.5f * d), 1.5f * d, 1.5f * d, encre)

        val h = ecran.height.toFloat()
        val milieu = l / 2
        val marge = (basDecran ?: application)?.rootWindowInsets?.getInsets(WindowInsets.Type.navigationBars())?.bottom ?: 0
        if (barres == Barres.GESTES) {
            // Le système choisit seul la teinte du trait, d'après ce qu'il recouvre.
            val fond = ecran.getPixel((milieu + 60 * d).toInt().coerceAtMost(ecran.width - 1), (h - 10 * d).toInt())
            encre.color = if (Color.luminance(fond) > 0.4f) 0x991B1B1B.toInt() else 0xCCFFFFFF.toInt()
            toile.drawRoundRect(RectF(milieu - 54 * d, h - 12 * d, milieu + 54 * d, h - 8 * d), 2 * d, 2 * d, encre)
        } else {
            encre.color = if (apparence(basDecran) and APPEARANCE_LIGHT_NAVIGATION_BARS != 0) 0xFF1B1B1B.toInt() else Color.WHITE
            encre.style = Paint.Style.STROKE
            encre.strokeWidth = 1.8f * d
            val y = h - marge / 2f
            for (i in -1..1) toile.drawLine(milieu - 90 * d + i * 5 * d, y - 7 * d, milieu - 90 * d + i * 5 * d, y + 7 * d, encre)
            toile.drawRoundRect(RectF(milieu - 7 * d, y - 7 * d, milieu + 7 * d, y + 7 * d), 3 * d, 3 * d, encre)
            toile.drawLine(milieu + 94 * d, y - 7 * d, milieu + 86 * d, y, encre)
            toile.drawLine(milieu + 86 * d, y, milieu + 94 * d, y + 7 * d, encre)
        }
    }
}

/**
 * libjni_latinime compilée pour cette machine (voir compiler-jni-hote.sh). Facultative : sans elle, le clavier s'affiche
 * et le moteur Correcteur Réel propose ses mots, mais pas le dictionnaire de HeliBoard.
 */
internal object BibliothequeNative {
    var chargee = false
        private set
    private var essayee = false

    fun charger() {
        if (essayee) return
        essayee = true
        val fichier = File(System.getenv("RENDU_JNI") ?: "build/rendu-jni/libjni_latinime.so").absoluteFile
        if (!fichier.exists()) {
            println("RENDU sans bibliothèque native ($fichier absent) : suggestions du Correcteur Réel seul")
            return
        }
        try {
            // Une même bibliothèque ne se charge qu'une fois par machine virtuelle : chacun la sienne.
            val copie = File.createTempFile("jni_latinime", ".so").apply { deleteOnExit() }
            System.load(fichier.copyTo(copie, overwrite = true).path)
            chargee = true
        } catch (e: UnsatisfiedLinkError) {
            println("RENDU bibliothèque native inutilisable : ${e.message}")
        }
    }
}

/** Le téléphone tel que l'application le voit : ce clavier est activé et choisi, et une saisie vocale est installée. */
@Implements(InputMethodManager::class)
class ShadowClaviersInstalles : ShadowInputMethodManager() {
    @Implementation
    override fun getInputMethodList(): List<InputMethodInfo> = installes

    @Implementation
    override fun getEnabledInputMethodList(): List<InputMethodInfo> = installes

    @Implementation
    fun getShortcutInputMethodsAndSubtypes(): Map<InputMethodInfo, List<InputMethodSubtype>> = mapOf(vocale to listOf(voix))

    @Implementation
    fun updateSelection(vue: View, debut: Int, fin: Int, motDebut: Int, motFin: Int) {
        ouvert?.curseurDeplace(vue, debut, fin, motDebut, motFin)
    }

    companion object {
        internal var ouvert: ClavierOuvert? = null
        private var installes = emptyList<InputMethodInfo>()
        private val vocale = InputMethodInfo("exemple.vocale", "SaisieVocale", "Saisie vocale", null)
        private val voix = InputMethodSubtype.InputMethodSubtypeBuilder().setSubtypeLocale("fr").setSubtypeMode("voice").build()

        internal fun declarer(app: Application) {
            val service = ServiceInfo().apply {
                packageName = app.packageName
                name = LatinIME::class.java.name
                applicationInfo = ApplicationInfo(app.applicationInfo)
            }
            val clavier = InputMethodInfo(app.packageName, service.name, "Clavier", null)
            installes = listOf(clavier)
            Secure.putString(app.contentResolver, Secure.DEFAULT_INPUT_METHOD, clavier.id)
        }
    }
}

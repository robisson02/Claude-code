// SPDX-License-Identifier: GPL-3.0-only
//
// Banc d'essai : le clavier entier, touche par touche, comme sur le téléphone.
//   - le vrai service LatinIME, la vraie disposition azerty (et la position de ses touches), les vrais réglages ;
//   - la vraie bibliothèque native de suggestions, compilée pour cette machine par trousseau/tester.sh ;
//   - le vrai dictionnaire main_fr.dict et, au choix, notre moteur chargé ou pas encore chargé ;
//   - un vrai EditText d'Android au bout de la connexion, avec les notifications de curseur qu'il envoie au clavier.
//
// Un seul banc à la fois : HeliBoard n'a qu'un KeyboardSwitcher, qui suit le dernier service créé.
//
// Classe de test à annoter ainsi :
//   @RunWith(RobolectricTestRunner::class)
//   @Config(shadows = [ServiceBranche::class, AttenteSansLimite::class], qualifiers = BancClavier.TELEPHONE)

package helium314.keyboard.latin

import android.app.Activity
import android.inputmethodservice.InputMethodService
import android.os.Binder
import android.os.Handler
import android.os.Looper
import android.text.InputType
import android.text.Selection
import android.view.inputmethod.BaseInputConnection
import android.view.inputmethod.EditorInfo
import android.view.inputmethod.InputBinding
import android.view.inputmethod.InputConnection
import android.widget.EditText
import androidx.core.content.edit
import fr.correcteurreel.Correcteur
import fr.correcteurreel.Lexique
import fr.correcteurreel.Saisie
import helium314.keyboard.keyboard.KeyboardSwitcher
import helium314.keyboard.keyboard.internal.keyboard_parser.floris.KeyCode
import helium314.keyboard.latin.common.Constants
import helium314.keyboard.latin.common.LocaleUtils.constructLocale
import helium314.keyboard.latin.correcteur.CorrecteurReel
import helium314.keyboard.latin.utils.AsyncResultHolder
import helium314.keyboard.latin.utils.SubtypeSettings
import helium314.keyboard.latin.utils.prefs
import org.robolectric.Robolectric
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Implementation
import org.robolectric.annotation.Implements
import org.robolectric.annotation.RealObject
import org.robolectric.shadow.api.Shadow
import org.robolectric.util.ReflectionHelpers.ClassParameter
import java.io.File
import java.time.Duration
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit

/** Relie le service de saisie au champ de texte du banc. */
@Implements(InputMethodService::class)
class ServiceBranche {
    companion object {
        var connexion: InputConnection? = null
        var infos = EditorInfo()
    }
    @Implementation fun getCurrentInputEditorInfo(): EditorInfo = infos
    @Implementation fun getCurrentInputConnection(): InputConnection? = connexion
    @Implementation fun isInputViewShown() = true
    /** L'appli au bout de la connexion. */
    @Implementation fun getCurrentInputBinding() = InputBinding(null, Binder(), 10_200, 1)
}

/** Le clavier n'attend ses suggestions que 200 ms : ici on attend toujours le résultat, même si la machine est chargée. */
@Implements(AsyncResultHolder::class)
class AttenteSansLimite {
    @RealObject private lateinit var reel: AsyncResultHolder<*>
    @Implementation fun get(defaut: Any?, @Suppress("UNUSED_PARAMETER") delai: Long): Any? =
        Shadow.directlyOn<Any?, AsyncResultHolder<*>>(
            reel, AsyncResultHolder::class.java, "get",
            ClassParameter.from(Any::class.java, defaut), ClassParameter.from(Long::class.javaPrimitiveType, 60_000L),
        )
}

class BancClavier(
    moteur: Boolean = true,
    /** Frappe lente : les suggestions s'affichent entre deux touches. Rapide : elles sont calculées à la ponctuation. */
    private val rapide: Boolean = false,
    private val type: Int = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_FLAG_CAP_SENTENCES or
        InputType.TYPE_TEXT_FLAG_AUTO_CORRECT or InputType.TYPE_TEXT_FLAG_MULTI_LINE,
    /** Avant le premier déverrouillage du téléphone, HeliBoard ne peut pas sortir le sien de l'APK. */
    dictionnaire: Boolean = true,
) {
    private val activite = Robolectric.buildActivity(Activity::class.java).setup().get()
    private val clavier = KeyboardSwitcher.getInstance()
    val latinIME: LatinIME
    val champ = EditText(activite)
    /** Texte du champ après chaque touche : permet de voir un mot coupé puis rétabli. */
    val journal = mutableListOf<String>()

    init {
        chargerNatif()
        actuel?.viderHistorique() // sinon les derniers mots du banc précédent seraient appris pendant les essais de celui-ci
        actuel = this
        prive(CorrecteurReel::class.java, "chargementLance").set(null, true) // le banc pose lui-même le moteur
        latinIME = Robolectric.setupService(LatinIME::class.java)
        clavier.onCreateInputView(latinIME, true)
        latinIME.switchToSubtype(SubtypeSettings.getResourceSubtypesForLocale("fr".constructLocale()).first())
        moteur(moteur)
        ouvrirChamp("")
        if (dictionnaire) attendreDictionnaire()
        facilitateur.clearUserHistoryDictionary(latinIME)
    }

    // --- État -------------------------------------------------------------------------------------------

    val texte get() = champ.text.toString()
    val curseur get() = champ.selectionEnd
    /** Le mot souligné, que le clavier peut encore changer. */
    val enCours: String get() {
        val debut = BaseInputConnection.getComposingSpanStart(champ.text)
        val fin = BaseInputConnection.getComposingSpanEnd(champ.text)
        return if (debut < 0 || fin < 0) "" else champ.text.substring(minOf(debut, fin), maxOf(debut, fin))
    }
    /** Ce que montre la barre de suggestions (sans la forme tapée, toujours en premier). */
    val suggestions: List<String> get() {
        val s = latinIME.mInputLogic.mSuggestedWords
        return (1 until s.size()).map { s.getWord(it) }
    }
    /** Le mot que le clavier mettrait à la place de celui qui est tapé, ou null. */
    val correctionPrevue: String? get() {
        val s = latinIME.mInputLogic.mSuggestedWords
        return if (s.mWillAutoCorrect && s.size() > 1) s.getWord(1) else null
    }
    /** Mots qui attendent d'entrer dans l'historique d'HeliBoard (il patiente 25 secondes, en temps réel). */
    val historique: Set<String> get() = synchronized(attente) { attente.keys.map { it as String }.toSet() }
    val saisie get() = prive(CorrecteurReel::class.java, "saisie").get(null) as Saisie?

    /** Oublie les mots en attente, pour ne pas mélanger deux essais. */
    fun viderHistorique(): BancClavier {
        synchronized(attente) {
            attente.values.forEach { (it as kotlinx.coroutines.Job).cancel() }
            attente.clear()
        }
        return this
    }

    // --- Gestes -----------------------------------------------------------------------------------------

    /** Tape un texte. Une majuscule automatique proposée par le clavier est acceptée, comme par un vrai utilisateur. */
    fun taper(s: String): BancClavier {
        s.forEach(::touche)
        return this
    }

    fun touche(c: Char) {
        val clavierAffiche = clavier.keyboard!!
        val majuscule = clavierAffiche.mId.element.isAlphabetShifted && c.isLetter()
        val code = if (majuscule) c.uppercaseChar().code else c.code
        val touche = clavierAffiche.getKey(code)
        val x = touche?.let { it.x + it.width / 2 } ?: Constants.NOT_A_COORDINATE
        val y = touche?.let { it.y + it.height / 2 } ?: Constants.NOT_A_COORDINATE
        action { latinIME.onCodeInput(code, x, y, false) }
    }

    fun effacer(fois: Int = 1): BancClavier {
        repeat(fois) { action { latinIME.onCodeInput(KeyCode.DELETE, Constants.NOT_A_COORDINATE, Constants.NOT_A_COORDINATE, false) } }
        return this
    }

    /** Touche qui écrit plusieurs caractères d'un coup, comme « .com ». */
    fun toucheTexte(s: String): BancClavier {
        action { latinIME.onTextInput(s) }
        return this
    }

    /** Touche un mot de la barre de suggestions. */
    fun choisir(mot: String): BancClavier {
        suggestionsAJour()
        val s = latinIME.mInputLogic.mSuggestedWords
        val i = (0 until s.size()).firstOrNull { s.getWord(it) == mot }
            ?: throw AssertionError("« $mot » n'est pas proposé : ${(0 until s.size()).map { s.getWord(it) }}")
        action { latinIME.pickSuggestionManually(s.getInfo(i)) }
        return this
    }

    /** L'utilisateur touche le texte pour déplacer le curseur. */
    fun placerCurseur(position: Int): BancClavier {
        action { champ.setSelection(position) }
        attendre(300)
        return this
    }

    /** Laisse passer du temps (horloge simulée). */
    fun attendre(ms: Long): BancClavier {
        shadowOf(Looper.getMainLooper()).idleFor(Duration.ofMillis(ms))
        viderFilSuggestions()
        shadowOf(Looper.getMainLooper()).idle()
        return this
    }

    /** Calcule les suggestions en attente, sans avancer jusqu'à la touche suivante. */
    fun suggestionsAJour(): BancClavier = attendre(150)

    /** Un nouveau champ, avec éventuellement du texte déjà dedans ; le curseur est à la fin. */
    fun ouvrirChamp(contenu: String, typeChamp: Int = type): BancClavier {
        champ.inputType = typeChamp
        champ.setText(contenu)
        Selection.setSelection(champ.text, contenu.length)
        val infos = EditorInfo().apply { packageName = "fr.exemple" }
        ServiceBranche.connexion = champ.onCreateInputConnection(infos)
        ServiceBranche.infos = infos
        latinIME.mHandler.onStartInput(infos, false)
        latinIME.mHandler.onStartInputView(infos, false)
        attendre(300)
        journal.clear()
        return this
    }

    fun reglage(cle: String, valeur: Boolean): BancClavier {
        latinIME.prefs().edit { putBoolean(cle, valeur) }
        shadowOf(Looper.getMainLooper()).idle()
        return this
    }

    /** Pose un moteur neuf (qui n'a encore rien appris), ou le retire comme s'il était en cours de chargement. */
    fun moteur(present: Boolean): BancClavier {
        prive(CorrecteurReel::class.java, "saisie").set(null, if (present) Saisie(Correcteur(lexique(latinIME))) else null)
        return this
    }

    // --- Mécanique --------------------------------------------------------------------------------------

    private val facilitateur get() = prive(LatinIME::class.java, "mDictionaryFacilitator").get(latinIME) as DictionaryFacilitator
    private val attente get() =
        prive(DictionaryFacilitatorImpl::class.java, "wordsWaitingForHistory").get(facilitateur) as MutableMap<*, *>

    private class Position(val debut: Int, val fin: Int)

    private fun action(geste: () -> Unit) {
        check(actuel === this) { "Un autre banc a été créé depuis : celui-ci ne peut plus servir." }
        val avant = Position(champ.selectionStart, champ.selectionEnd)
        geste()
        // Le champ annonce au clavier où est le curseur, comme le fait Android après chaque modification.
        latinIME.onUpdateSelection(
            avant.debut, avant.fin, champ.selectionStart, champ.selectionEnd,
            BaseInputConnection.getComposingSpanStart(champ.text), BaseInputConnection.getComposingSpanEnd(champ.text),
        )
        journal += texte
        if (rapide) shadowOf(Looper.getMainLooper()).idle() else attendre(150)
    }

    private fun viderFilSuggestions() {
        val fil = prive(helium314.keyboard.latin.inputlogic.InputLogic::class.java, "mInputLogicHandler").get(latinIME.mInputLogic)
        val poignee = fil.javaClass.getDeclaredField("mNonUIThreadHandler").apply { isAccessible = true }.get(fil) as Handler
        val fini = CountDownLatch(1)
        poignee.post { fini.countDown() }
        check(fini.await(60, TimeUnit.SECONDS)) { "le fil des suggestions ne répond pas" }
    }

    private fun attendreDictionnaire() {
        val limite = System.nanoTime() + TimeUnit.SECONDS.toNanos(60)
        while (!facilitateur.hasAtLeastOneInitializedMainDictionary() || facilitateur.mainLocale.language != "fr") {
            check(System.nanoTime() < limite) { "dictionnaire français non chargé (${facilitateur.mainLocale})" }
            shadowOf(Looper.getMainLooper()).idle()
            Thread.sleep(20)
        }
        attendre(300)
    }

    companion object {
        /** Écran d'un Galaxy S24, en français. */
        const val TELEPHONE = "fr-rFR-w384dp-h832dp-xxhdpi"
        private val NATIF = File(System.getenv("CLAVIER_NATIF") ?: "../natif-hote/libjni_latinime.so")
        private var natifCharge = false
        private var actuel: BancClavier? = null
        private var lexique: Lexique? = null

        fun prive(classe: Class<*>, nom: String) = classe.getDeclaredField(nom).apply { isAccessible = true }

        /** Une copie par chargeur de classes : la JVM refuse de charger deux fois le même fichier. */
        @Suppress("UnsafeDynamicallyLoadedCode")
        fun chargerNatif() {
            if (natifCharge) return
            check(NATIF.isFile) {
                "Bibliothèque native absente (${NATIF.absolutePath}) : lancer trousseau/tester.sh, ou donner son chemin dans CLAVIER_NATIF"
            }
            val copie = File.createTempFile("jni_latinime", ".so").apply { deleteOnExit() }
            NATIF.copyTo(copie, overwrite = true)
            System.load(copie.absolutePath)
            natifCharge = true
        }

        fun lexique(contexte: android.content.Context): Lexique = lexique ?: Lexique().also { l ->
            contexte.assets.open("correcteur/lexique-fr.tsv").bufferedReader().useLines { lignes -> lignes.forEach(l::charger) }
            contexte.assets.open("correcteur/complements.tsv").use { l.charger(it.bufferedReader().readText()) }
            l.finaliser()
            lexique = l
        }
    }
}

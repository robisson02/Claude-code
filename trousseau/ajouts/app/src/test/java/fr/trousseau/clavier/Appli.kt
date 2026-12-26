// SPDX-License-Identifier: GPL-3.0-only
package fr.trousseau.clavier

import android.Manifest.permission.HIDE_OVERLAY_WINDOWS
import android.app.AlertDialog
import android.app.KeyguardManager
import android.content.ClipboardManager
import android.content.Context
import android.content.res.Configuration
import android.graphics.Insets
import android.os.Bundle
import android.os.Looper
import android.os.SystemClock
import android.os.UserManager
import android.provider.Settings
import android.view.MotionEvent
import android.view.View
import android.view.ViewGroup
import android.view.WindowInsets
import android.view.WindowManager.LayoutParams.FLAG_SECURE
import android.view.inputmethod.EditorInfo
import android.view.inputmethod.InputMethodInfo
import android.view.inputmethod.InputMethodManager
import androidx.activity.ComponentDialog
import androidx.compose.ui.node.RootForTest
import androidx.compose.ui.semantics.SemanticsActions
import androidx.compose.ui.semantics.SemanticsNode
import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.semantics.SemanticsPropertyKey
import androidx.compose.ui.semantics.getOrNull
import androidx.compose.ui.text.AnnotatedString
import androidx.core.content.edit
import androidx.lifecycle.ViewModelProvider
import fr.trousseau.coffre.Coffre
import fr.trousseau.coffre.Contenu
import fr.trousseau.coffre.EtatCle
import fr.trousseau.coffre.FausseFenetre
import fr.trousseau.coffre.FauxMagasin
import java.io.File
import java.time.Duration
import org.robolectric.Robolectric
import org.robolectric.RuntimeEnvironment
import org.robolectric.Shadows.shadowOf
import org.robolectric.android.controller.ActivityController
import org.robolectric.shadows.ShadowAlertDialog
import org.robolectric.shadows.ShadowChoreographer
import org.robolectric.shadows.ShadowDialog
import org.robolectric.util.ReflectionHelpers

/**
 * L'appli ouverte dans sa vraie activité, avec un vrai coffre, sur un téléphone simulé : ce qu'on y lit, ce qu'on y fait, et
 * ce qui lui arrive. L'empreinte vient de [FausseFenetre] : la classe d'essai doit la déclarer dans @Config(shadows).
 */
class Appli(fiches: List<Contenu> = emptyList(), clavier: EtatClavier = EtatClavier.PRET, avant: () -> Unit = {}) {
    val coffre: Coffre
    var pilote: ActivityController<AccueilActivity>
        private set
    val activite: AccueilActivity get() = pilote.get()
    val session get() = ViewModelProvider(activite)[Session::class.java]

    init {
        Thread.setDefaultUncaughtExceptionHandler { _, e -> throw e } // une panne dans Compose arrête l'essai là où elle arrive
        FausseFenetre.ouvertes.clear()
        coffre = telephone(fiches)
        clavier(clavier)
        avant()
        pilote = Robolectric.buildActivity(AccueilActivity::class.java).setup()
        coffreLu()
    }

    fun cle() = cle(coffre)
    fun id(nom: String) = coffre.fiches.first { it.nom == nom }.id
    fun ouvrir(nom: String) = coffre.ouvrir(cle(), id(nom))

    fun fermer() { Ecran.fermer(pilote); FauxMagasin.retirer(); Coffre.oublier() }

    // ----- lire -----

    private fun vues(v: View): List<View> = listOf(v) + if (v is ViewGroup) (0 until v.childCount).flatMap { vues(v.getChildAt(it)) } else emptyList()
    private fun noeuds(n: SemanticsNode): List<SemanticsNode> = listOf(n) + n.children.flatMap { noeuds(it) }
    private fun <T> SemanticsNode.lire(quoi: SemanticsPropertyKey<T>) = config.getOrNull(quoi)
    private val question get() = ShadowDialog.getShownDialogs().lastOrNull { it.isShowing } as? ComponentDialog
    /** Ce qui est à l'écran : la question du dessus d'abord. */
    fun noeuds(): List<SemanticsNode> = listOfNotNull(question?.window?.decorView, activite.window.decorView).onEach { Ecran.dessiner(it) }
        .flatMap { vues(it) }.filterIsInstance<RootForTest>().flatMap { noeuds(it.semanticsOwner.unmergedRootSemanticsNode) }
    private fun textes(n: SemanticsNode) = (n.lire(SemanticsProperties.Text).orEmpty().map { it.text } +
        n.lire(SemanticsProperties.EditableText)?.text.orEmpty()).filter { it.isNotEmpty() }.map { it.replace('\u00A0', ' ') }
    fun textes() = noeuds().flatMap { textes(it) }
    fun voit(texte: String) = texte in textes()
    private fun nomme(n: SemanticsNode, nom: String) = nom in textes(n) || nom in n.lire(SemanticsProperties.ContentDescription).orEmpty()
    fun la(repere: String) = noeuds().any { it.lire(SemanticsProperties.TestTag) == repere }
    private fun noeud(repere: String) = noeuds().firstOrNull { it.lire(SemanticsProperties.TestTag) == repere }
        ?: error("« $repere » n'est pas à l'écran. On y lit : ${textes()}")
    /** Ce que contient un champ, tel qu'il est dessiné. */
    fun champ(repere: String) = noeud(repere).lire(SemanticsProperties.EditableText)?.text.orEmpty()
    fun erreur(repere: String) = noeud(repere).lire(SemanticsProperties.Error)
    /** Le repère du champ où est le curseur. */
    val curseur get() = noeuds().firstOrNull { it.lire(SemanticsProperties.Focused) == true && it.config.contains(SemanticsActions.SetText) }
        ?.lire(SemanticsProperties.TestTag)
    /** L'appli a demandé un clavier à Android, et ne l'a pas renvoyé. */
    val clavierOuvert get() =
        ReflectionHelpers.callInstanceMethod<Int>(activite.window.insetsController!!, "getRequestedVisibleTypes") and WindowInsets.Type.ime() != 0
    /** Les noms de la liste, dans l'ordre. */
    fun liste() = textes().let { t -> coffre.fiches.map { it.nom }.toSet().let { noms -> t.filter { it in noms } } }
    val protege get() = activite.window.attributes.flags and FLAG_SECURE != 0
    val message get() = ShadowAlertDialog.getLatestAlertDialog()?.takeIf(AlertDialog::isShowing)?.let { shadowOf(it).message.toString() }

    // ----- faire -----

    /** Un bouton, par son repère ou par ce qu'on y lit. [fois] : sans laisser à l'écran le temps de changer. */
    fun toucher(nom: String, fois: Int = 1) {
        val n = noeuds().filter { it.config.contains(SemanticsActions.OnClick) }
            .filter { it.lire(SemanticsProperties.TestTag) == nom || noeuds(it).any { m -> nomme(m, nom) } }.minByOrNull { noeuds(it).size }
            ?: error("« $nom » n'est pas à l'écran. On y lit : ${textes()}")
        val action = n.config[SemanticsActions.OnClick].action!!
        repeat(fois) { action() }
        attendre()
    }
    fun ecrire(repere: String, texte: String) { noeud(repere).config[SemanticsActions.SetText].action!!(AnnotatedString(texte)); attendre() }
    /**
     * Comme un clavier, lettre par lettre dans le champ touché, une toutes les [ms] millisecondes pour une image toutes les 16.
     * [enCours] : le mot reste souligné jusqu'à la fin. [mesurer] : un service d'accessibilité fait remesurer l'écran entre deux images.
     */
    fun taper(texte: String, ms: Long, enCours: Boolean, mesurer: Boolean) {
        val connexion = activite.window.decorView.findFocus().onCreateInputConnection(EditorInfo())!!
        ShadowChoreographer.setPaused(true); ShadowChoreographer.setFrameDelay(Duration.ofMillis(16))
        try {
            for (i in texte.indices) {
                if (enCours) connexion.setComposingText(texte.take(i + 1), 1) else connexion.commitText(texte[i].toString(), 1)
                if (mesurer) vues(activite.window.decorView).filterIsInstance<RootForTest>().forEach { it.measureAndLayoutForTest() }
                shadowOf(Looper.getMainLooper()).idleFor(Duration.ofMillis(ms))
            }
            shadowOf(Looper.getMainLooper()).idleFor(Duration.ofMillis(200))
        } finally {
            ShadowChoreographer.setPaused(false); ShadowChoreographer.setFrameDelay(Duration.ofMillis(1))
        }
        attendre()
    }
    /** La touche « Suivant », « Rechercher » ou « OK » du clavier, dans ce champ. */
    fun valider(repere: String) { noeud(repere).config[SemanticsActions.OnImeAction].action!!(); attendre() }
    fun regler(valeur: Float) {
        noeuds().first { it.config.contains(SemanticsActions.SetProgress) }.config[SemanticsActions.SetProgress].action!!(valeur); attendre()
    }
    /** Un vrai doigt sur l'écran, là où il n'y a rien à ouvrir. */
    fun effleurer() {
        val t = SystemClock.uptimeMillis()
        for (geste in listOf(MotionEvent.ACTION_DOWN, MotionEvent.ACTION_UP)) activite.dispatchTouchEvent(MotionEvent.obtain(t, t, geste, 3f, 300f, 0))
    }
    /** Le geste de retour : il va à la fenêtre du dessus. */
    fun retour() { (question?.onBackPressedDispatcher ?: activite.onBackPressedDispatcher).onBackPressed(); attendre() }
    /** Le clavier s'ouvre ou se ferme : Android le dit à l'écran, qui lui laisse la place. */
    fun clavierDevant(ouvert: Boolean) {
        val ime = WindowInsets.Type.ime()
        activite.window.decorView.dispatchApplyWindowInsets(
            WindowInsets.Builder().setInsets(ime, Insets.of(0, 0, 0, if (ouvert) 800 else 0)).setVisible(ime, ouvert).build())
        attendre()
    }
    fun lireOk() { ShadowAlertDialog.getLatestAlertDialog().getButton(AlertDialog.BUTTON_POSITIVE).performClick(); attendre() }

    /** La fenêtre d'empreinte demandée. */
    fun fenetre(): FausseFenetre {
        attendre("la fenêtre d'empreinte") { FausseFenetre.ouvertes.isNotEmpty() }
        return FausseFenetre.ouvertes.last()
    }
    /** Le bon doigt sur la fenêtre demandée. Vérifie qu'il n'y en avait qu'une. */
    fun doigt() {
        fenetre(); attendre()
        FausseFenetre.ouvertes.single().bonDoigt()
        FausseFenetre.ouvertes.clear(); attendre()
    }

    // ----- ce qui arrive -----

    fun attendre() = Ecran.attendre()
    /** L'appli lit le coffre sur un autre fil. */
    private fun coffreLu() { Coffre.de(app).charger(); attendre() }
    fun passer(ms: Long) { shadowOf(Looper.getMainLooper()).idleFor(Duration.ofMillis(ms)); attendre() }
    fun attendre(quoi: String, condition: () -> Boolean) {
        val fin = System.currentTimeMillis() + 20_000
        while (!condition()) {
            check(System.currentTimeMillis() < fin) { "$quoi : toujours pas. On lit : ${textes()}" }
            shadowOf(Looper.getMainLooper()).idleFor(Duration.ofMillis(20)); Thread.sleep(5)
        }
    }
    /** Une autre appli passe devant, ou l'écran s'éteint. */
    fun quitter() { pilote.pause().stop(); attendre() }
    fun revenir() { pilote.restart().start().resume(); attendre() }
    /** Le téléphone tourne : l'écran est le même, plus large que haut. */
    fun tourner() {
        pilote.configurationChange(Configuration(activite.resources.configuration).apply {
            orientation = Configuration.ORIENTATION_LANDSCAPE; screenWidthDp = 780; screenHeightDp = 360
        })
        attendre()
    }
    /** Mode sombre, taille des caractères : Android refait l'écran. */
    fun refaire() { pilote.recreate(); attendre() }
    /** Android ferme l'appli pendant qu'une autre est devant, puis la rouvre pour lui [remettre] une réponse. Rend tout ce qu'il a gardé. */
    fun mourir(remettre: (AccueilActivity) -> Unit = {}): Bundle {
        val etat = Bundle()
        pilote.pause().stop().saveInstanceState(etat).destroy(); attendre()
        Coffre.oublier()
        pilote = Robolectric.buildActivity(AccueilActivity::class.java).create(etat).start().restoreInstanceState(etat)
        remettre(activite)
        pilote.postCreate(etat).resume().visible()
        coffreLu()
        return etat
    }

    companion object {
        val app get() = RuntimeEnvironment.getApplication()
        val dossier get() = File(app.noBackupFilesDir, "coffre")
        val presse: ClipboardManager get() = app.getSystemService(ClipboardManager::class.java)

        /** Un téléphone neuf, protégé par un code et déverrouillé, où l'appli est installée. Rend son coffre, qui contient [fiches]. */
        fun telephone(fiches: List<Contenu>): Coffre {
            FauxMagasin.installer()
            shadowOf(app.getSystemService(KeyguardManager::class.java)).setIsDeviceSecure(true)
            shadowOf(app.getSystemService(UserManager::class.java)).setUserUnlocked(true)
            shadowOf(app).grantPermissions(HIDE_OVERLAY_WINDOWS) // Android la donne à l'installation
            // cette fabrique garde l'application du premier essai, donc son dossier
            ReflectionHelpers.setStaticField(ViewModelProvider.AndroidViewModelFactory::class.java, "_instance", null)
            dossier.deleteRecursively()
            app.getSharedPreferences("trousseau", Context.MODE_PRIVATE).edit(commit = true) { clear() }
            Coffre.oublier()
            return Coffre.de(app).also { it.charger(); if (fiches.isNotEmpty()) it.importer(cle(it), fiches) }
        }

        /** La clé du coffre, comme après une empreinte acceptée. */
        fun cle(coffre: Coffre): ByteArray = (coffre.preparerCle(creer = true) as EtatCle.Prete).ouverture.let { it.finir(it.chiffreur) }

        fun copie(): String? = presse.primaryClip?.takeIf { it.itemCount > 0 }?.getItemAt(0)?.text?.toString()

        /** Ce que répond Android sur le clavier Trousseau, et l'annonce qu'il en fait. */
        fun clavier(etat: EtatClavier) {
            val moi = InputMethodInfo("fr.trousseau.clavier", "helium314.keyboard.latin.LatinIME", "Trousseau", null)
            val imm = shadowOf(app.getSystemService(InputMethodManager::class.java))
            imm.setInputMethodInfoList(listOf(moi))
            imm.setEnabledInputMethodInfoList(if (etat == EtatClavier.A_ACTIVER) emptyList() else listOf(moi))
            val choisi = if (etat == EtatClavier.PRET) moi.id else "autre/.Clavier"
            Settings.Secure.putString(app.contentResolver, Settings.Secure.DEFAULT_INPUT_METHOD, choisi)
            app.contentResolver.notifyChange(Settings.Secure.getUriFor(Settings.Secure.DEFAULT_INPUT_METHOD), null)
        }
    }
}

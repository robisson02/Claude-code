// SPDX-License-Identifier: GPL-3.0-only
package fr.trousseau.clavier

import android.accessibilityservice.AccessibilityServiceInfo
import android.content.ContentProvider
import android.content.ContentValues
import android.database.Cursor
import android.database.MatrixCursor
import android.net.Uri
import android.os.Bundle
import android.os.Looper
import android.os.ParcelFileDescriptor
import android.provider.DocumentsContract
import android.provider.OpenableColumns
import android.util.SparseArray
import android.view.View
import android.view.ViewGroup
import android.view.accessibility.AccessibilityEvent
import android.view.accessibility.AccessibilityManager
import android.view.accessibility.AccessibilityRecord
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.runtime.Composable
import androidx.compose.ui.node.RootForTest
import androidx.compose.ui.semantics.SemanticsActions
import androidx.compose.ui.semantics.SemanticsNode
import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.semantics.getOrNull
import androidx.compose.ui.text.AnnotatedString
import fr.trousseau.coffre.Categorie
import fr.trousseau.coffre.Coffre
import fr.trousseau.coffre.Contenu
import fr.trousseau.coffre.FauxMagasin
import fr.trousseau.coffre.Partie
import org.robolectric.Robolectric
import org.robolectric.RuntimeEnvironment
import org.robolectric.Shadows.shadowOf
import org.robolectric.android.controller.ActivityController
import org.robolectric.shadows.ShadowDialog
import org.robolectric.util.ReflectionHelpers
import java.io.File
import java.io.FileNotFoundException
import java.time.Duration

/** Retrouve son contenu après une rotation ou un redémarrage, comme une vraie activité. */
class ActiviteDEssai : ComponentActivity() {
    override fun onCreate(etat: Bundle?) {
        super.onCreate(etat)
        setContent { ThemeTrousseau { contenu() } }
    }

    companion object { var contenu: @Composable () -> Unit = {} }
}

/** Donne la vraie clé du coffre quand l'essai pose le doigt ; ne fait rien tout seul, comme la fenêtre d'Android. */
class GardienDEssai(private val coffre: Coffre) : Gardien {
    class Demande(val titre: String, val pour: String?, val oui: () -> Unit, val non: () -> Unit)
    val demandes = mutableListOf<Demande>()

    override fun demander(titre: String, sousTitre: String?, sinon: () -> Unit, faire: (cleDuCoffre: ByteArray) -> Unit) {
        demandes += Demande(titre, sousTitre, { val cle = Appli.cle(coffre); faire(cle); cle.fill(0) }, sinon)
    }
}

/** Des fiches inventées. */
object Fiches {
    val banque = Contenu(Categorie.MOT_DE_PASSE, "Banque des Exemples",
        mapOf(Partie.IDENTIFIANT to "marie.exemple", Partie.MOT_DE_PASSE to "Tulipe-42 zkQ!é"))
    val boutique = Contenu(Categorie.MOT_DE_PASSE, "Boutique Fictive", mapOf(Partie.IDENTIFIANT to "marie@exemple.fr", Partie.MOT_DE_PASSE to "Mimosa_2027"))
    val carte = Contenu(Categorie.CARTE, "Carte bleue", mapOf(Partie.NUMERO to "4242424242424242", Partie.EXPIRATION to "05/2031", Partie.CVC to "737"))
    val courriel = Contenu(Categorie.EMAIL, "Perso", mapOf(Partie.EMAIL to "marie@exemple.fr"))
    val toutes = listOf(banque, boutique, carte, courriel)
}

/** Un écran ouvert dans une activité, avec un coffre neuf : ce qu'on y lit, ce qu'on y touche, et ce qui lui arrive. */
class Banc(contenu: @Composable () -> Unit) {
    var pilote: ActivityController<ActiviteDEssai>
        private set
    val activite get() = pilote.get()

    private val erreurs = mutableListOf<Throwable>()
    private val avant = Thread.getDefaultUncaughtExceptionHandler()

    init {
        Thread.setDefaultUncaughtExceptionHandler { _, e -> erreurs += e } // l'appli, elle, se fermerait
        ActiviteDEssai.contenu = contenu
        pilote = Robolectric.buildActivity(ActiviteDEssai::class.java).setup()
        Ecran.attendre()
    }

    private fun vues(v: View): List<View> = listOf(v) + if (v is ViewGroup) (0 until v.childCount).flatMap { vues(v.getChildAt(it)) } else emptyList()
    private fun noeuds(n: SemanticsNode): List<SemanticsNode> = listOf(n) + n.children.flatMap { noeuds(it) }
    /** Tout ce qui est à l'écran, les petites fenêtres d'abord. */
    fun noeuds(): List<SemanticsNode> = (ShadowDialog.getShownDialogs().filter { it.isShowing }.mapNotNull { it.window?.decorView } + activite.window.decorView)
        .flatMap { vues(it) }.filterIsInstance<RootForTest>().flatMap { noeuds(it.semanticsOwner.unmergedRootSemanticsNode) }
    private fun textes(n: SemanticsNode) = (n.config.getOrNull(SemanticsProperties.Text).orEmpty().map { it.text } +
        n.config.getOrNull(SemanticsProperties.EditableText)?.text.orEmpty()).filter { it.isNotEmpty() }.map { it.replace('\u00A0', ' ') }
    fun textes(): List<String> = noeuds().flatMap { textes(it) }

    /** Par son repère, ou par son texte exact. */
    private fun bouton(nom: String): SemanticsNode = noeuds().filter { it.config.contains(SemanticsActions.OnClick) }.firstOrNull { n ->
        n.config.getOrNull(SemanticsProperties.TestTag) == nom || noeuds(n).any { nom in textes(it) || nom in it.config.getOrNull(SemanticsProperties.ContentDescription).orEmpty() }
    } ?: error("« $nom » n'est pas à l'écran. On y lit : ${textes()}")
    fun actif(nom: String) = !bouton(nom).config.contains(SemanticsProperties.Disabled)
    /** [fois] : plusieurs touchers avant que l'écran ait eu le temps de changer. */
    fun toucher(nom: String, fois: Int = 1) {
        check(actif(nom)) { "« $nom » est éteint" }
        val action = bouton(nom).config[SemanticsActions.OnClick].action!!
        repeat(fois) { action() }
        Ecran.attendre()
    }

    private fun champ(repere: String) = noeuds().first { it.config.getOrNull(SemanticsProperties.TestTag) == repere }
    fun contenu(repere: String) = champ(repere).config[SemanticsProperties.EditableText].text
    /** Le curseur y est, donc le clavier est ouvert. */
    fun ecrit(repere: String) = champ(repere).config[SemanticsProperties.Focused]
    fun poserLeCurseur(repere: String) { champ(repere).config[SemanticsActions.RequestFocus].action!!(); Ecran.attendre() }
    fun taper(repere: String, texte: String) {
        champ(repere).config[SemanticsActions.SetText].action!!(AnnotatedString(texte))
        Ecran.attendre()
        // Compose met en page en dessinant, ce que Robolectric ne fait pas de lui-même
        vues(activite.window.decorView).filterIsInstance<RootForTest>().forEach { it.measureAndLayoutForTest() }
    }

    fun attendre(quoi: String, condition: () -> Boolean) {
        val fin = System.currentTimeMillis() + 30_000
        while (!condition()) {
            check(System.currentTimeMillis() < fin) { "$quoi : toujours pas. On lit : ${textes()}" }
            shadowOf(Looper.getMainLooper()).idleFor(Duration.ofMillis(50))
            Thread.sleep(5)
        }
    }
    fun attendreTexte(texte: String) = attendre("« $texte »") { texte in textes() }

    fun retour() { activite.onBackPressedDispatcher.onBackPressed(); Ecran.attendre() }
    fun tourner() { pilote.recreate(); Ecran.attendre() }

    /** Android tue l'appli pendant qu'une autre est devant, puis la relance pour lui rendre [resultat]. Rend ce qu'il avait gardé d'elle. */
    fun mourirEtRevenir(resultat: (ActiviteDEssai) -> Unit): String {
        val etat = Bundle()
        pilote.pause().stop().saveInstanceState(etat).destroy()
        Ecran.attendre()
        val garde = toutLire(etat) // l'activité suivante le vide en le lisant
        pilote = Robolectric.buildActivity(ActiviteDEssai::class.java).create(etat).start().restoreInstanceState(etat)
        resultat(activite) // avant onResume, donc avant que Compose ait affiché quoi que ce soit
        pilote.postCreate(etat).resume().visible()
        Ecran.attendre()
        return garde
    }

    private fun toutLire(quoi: Any?): String = when (quoi) {
        is Bundle -> @Suppress("DEPRECATION") quoi.keySet().joinToString { "$it=${toutLire(quoi.get(it))}" }
        is Map<*, *> -> quoi.entries.joinToString { "${it.key}=${toutLire(it.value)}" }
        is Iterable<*> -> quoi.joinToString { toutLire(it) }
        is SparseArray<*> -> (0 until quoi.size()).joinToString { toutLire(quoi.valueAt(it)) }
        else -> quoi.toString()
    }

    private var ecoutes = 0
    /** Ce que TalkBack a lu de lui-même depuis le dernier appel : une zone nommée qui apparaît, ou une zone surveillée qui change. Voir [talkBack]. */
    fun annonces(): List<String> = shadowOf(app.getSystemService(AccessibilityManager::class.java)).sentAccessibilityEvents.drop(ecoutes).also { ecoutes += it.size }.mapNotNull { e ->
        val zone = AccessibilityEvent.CONTENT_CHANGE_TYPE_PANE_APPEARED or AccessibilityEvent.CONTENT_CHANGE_TYPE_PANE_TITLE
        when {
            e.eventType == AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED && e.contentChangeTypes and zone != 0 -> e.text.joinToString()
            e.eventType == AccessibilityEvent.TYPE_WINDOW_CONTENT_CHANGED -> {
                val source = (ReflectionHelpers.callInstanceMethod<Long>(AccessibilityRecord::class.java, e, "getSourceNodeId") shr 32).toInt()
                val noeud = vues(activite.window.decorView).first { it is RootForTest }.accessibilityNodeProvider.createAccessibilityNodeInfo(source)
                noeud?.takeIf { it.liveRegion != View.ACCESSIBILITY_LIVE_REGION_NONE }?.let { "${it.error ?: it.text}" }
            }
            else -> null
        }
    }

    fun fermer() {
        Ecran.fermer(pilote)
        Thread.setDefaultUncaughtExceptionHandler(avant)
        erreurs.firstOrNull()?.let { throw AssertionError("personne n'a rattrapé cette erreur", it) }
    }

    companion object {
        private val app get() = RuntimeEnvironment.getApplication()

        fun ranger() { FauxMagasin.retirer(); Coffre.oublier() }

        /** TalkBack est en marche ; à dire avant d'ouvrir l'écran. */
        fun talkBack() = with(shadowOf(app.getSystemService(AccessibilityManager::class.java))) {
            setEnabledAccessibilityServiceList(listOf(AccessibilityServiceInfo()))
            setEnabled(true)
        }
    }
}

/** Un endroit où ranger des fichiers, comme ceux que propose Android, et qui peut mal se conduire. */
class FauxRangement : ContentProvider() {
    /** SANS_COUPER : il écrit par-dessus sans raccourcir. HORS_LIGNE : il ne répond à rien. */
    enum class Conduite { NORMALE, NE_GARDE_RIEN, GARDE_LA_MOITIE, PLEIN, REFUSE, REND_NUL, EN_RETARD, LENT, SANS_WT, NE_REND_RIEN, SANS_COUPER, HORS_LIGNE }

    override fun openFile(adresse: Uri, mode: String): ParcelFileDescriptor? {
        val fichier = File(dossier, adresse.lastPathSegment!!)
        val ailleurs = File(dossier, "ailleurs")
        if (conduite == Conduite.HORS_LIGNE) throw FileNotFoundException("hors ligne")
        if (mode == "r") {
            if (!fichier.exists() || conduite == Conduite.NE_REND_RIEN) throw FileNotFoundException("absent")
            when (conduite) {
                Conduite.GARDE_LA_MOITIE -> if (ailleurs.exists()) fichier.writeBytes(ailleurs.readBytes().let { it.copyOf(it.size / 2) })
                Conduite.EN_RETARD -> if (++lectures == 4) ailleurs.copyTo(fichier, overwrite = true)
                Conduite.LENT -> Thread.sleep(6_000)
                else -> {}
            }
            return ParcelFileDescriptor.open(fichier, ParcelFileDescriptor.MODE_READ_ONLY)
        }
        modes += mode
        avantLEcriture()
        val ecriture = ParcelFileDescriptor.MODE_WRITE_ONLY or ParcelFileDescriptor.MODE_CREATE
        return when (conduite) {
            Conduite.REFUSE -> throw SecurityException("endroit protégé")
            Conduite.REND_NUL -> null
            Conduite.PLEIN -> ParcelFileDescriptor.open(File("/dev/full"), ParcelFileDescriptor.MODE_WRITE_ONLY)
            Conduite.NE_GARDE_RIEN, Conduite.GARDE_LA_MOITIE, Conduite.EN_RETARD -> ParcelFileDescriptor.open(ailleurs, ecriture)
            Conduite.SANS_WT -> if (mode != "w") throw IllegalArgumentException("mode inconnu : $mode") else ParcelFileDescriptor.open(fichier, ecriture)
            Conduite.SANS_COUPER -> ParcelFileDescriptor.open(fichier, ecriture)
            else -> ParcelFileDescriptor.open(fichier, ParcelFileDescriptor.parseMode(mode))
        }
    }

    override fun call(methode: String, argument: String?, extras: Bundle?): Bundle? {
        check(methode == "android:deleteDocument")
        val adresse = extras!!.getParcelable("uri", Uri::class.java)!!
        check(File(dossier, adresse.lastPathSegment!!).delete())
        return null
    }

    override fun onCreate() = true
    override fun query(u: Uri, p: Array<String>?, s: String?, a: Array<String>?, o: String?): Cursor? =
        if (conduite == Conduite.HORS_LIGNE) null else MatrixCursor(p).apply {
            addRow(p!!.map { if (it == OpenableColumns.SIZE) File(dossier, u.lastPathSegment!!).length() else noms[u.lastPathSegment] ?: u.lastPathSegment })
        }
    override fun getType(u: Uri): String? = null
    override fun insert(u: Uri, v: ContentValues?): Uri? = null
    override fun delete(u: Uri, s: String?, a: Array<String>?) = 0
    override fun update(u: Uri, v: ContentValues?, s: String?, a: Array<String>?) = 0

    companion object {
        const val GOOGLE_DRIVE = "com.google.android.apps.docs.storage"
        private lateinit var autorite: String
        lateinit var dossier: File
        var conduite = Conduite.NORMALE
        private var lectures = 0
        val modes = mutableListOf<String>()
        /** Les noms donnés depuis un autre appareil : le document, lui, garde son adresse. */
        val noms = mutableMapOf<String, String>()
        /** Ce qui arrive pendant que quelqu'un écrit ici. */
        var avantLEcriture: () -> Unit = {}

        fun installer(ou: File, autorite: String = "essai.rangement") {
            this.autorite = autorite
            Robolectric.setupContentProvider(FauxRangement::class.java, autorite)
            dossier = ou.apply { deleteRecursively(); mkdirs() }
            conduite = Conduite.NORMALE
            lectures = 0
            modes.clear(); noms.clear(); avantLEcriture = {}
        }

        /** Comme le fait la fenêtre d'Android : le fichier existe déjà, vide sauf si on en a choisi un ancien. */
        fun fichier(nom: String, octets: ByteArray = ByteArray(0)): Uri {
            File(dossier, nom).writeBytes(octets)
            return DocumentsContract.buildDocumentUri(autorite, nom)
        }
        fun lire(nom: String): ByteArray? = File(dossier, nom).takeIf { it.exists() }?.readBytes()
    }
}

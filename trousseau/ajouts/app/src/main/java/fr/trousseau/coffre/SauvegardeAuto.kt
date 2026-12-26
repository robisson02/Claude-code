// SPDX-License-Identifier: GPL-3.0-only
//
// La sauvegarde se tient à jour toute seule : après chaque changement du coffre, Trousseau réécrit le même fichier, là où la
// personne l'a rangé. C'est d'ordinaire Google Drive, qui l'envoie quand il a du réseau : Trousseau, lui, n'y a pas accès.
//   sauvegarde.json, à côté du coffre : l'adresse du fichier, sa serrure, sa clé, et comment s'est passée la dernière fois
// Règle d'or : ne jamais remplacer une bonne sauvegarde par moins bien. D'où [Panne], et la relecture après chaque écriture.

package fr.trousseau.coffre

import android.app.job.JobInfo
import android.app.job.JobParameters
import android.app.job.JobScheduler
import android.app.job.JobService
import android.content.ComponentName
import android.content.Context
import android.content.Intent.FLAG_GRANT_READ_URI_PERMISSION
import android.content.Intent.FLAG_GRANT_WRITE_URI_PERMISSION
import android.net.Uri
import android.os.CancellationSignal
import android.os.SystemClock
import android.provider.DocumentsContract
import android.provider.OpenableColumns
import java.io.ByteArrayOutputStream
import java.io.File
import java.io.IOException
import java.security.MessageDigest
import java.util.Base64
import kotlin.concurrent.thread
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json

/** Pourquoi le fichier ne suit plus le coffre. [definitive] : Trousseau n'y touche plus tant que la personne n'a rien fait. */
@Serializable
enum class Panne(val definitive: Boolean) {
    /** Le fichier ne répond pas, ou n'a pas gardé ce qu'on y a mis : pas de réseau, plus de place… On réessaie tout seul. */
    MUETTE(false),
    /** Android ne laisse plus Trousseau écrire ce fichier : Drive a été désinstallé, ou ses données effacées. */
    PERDUE(true),
    /** Le fichier contient maintenant une autre sauvegarde, celle d'un autre téléphone. */
    PRISE(true),
    /** La clé du coffre n'est plus celle qui est dans le fichier : les fiches d'aujourd'hui n'y seraient pas lisibles. */
    AUTRE_CLE(true),
    /** Des fiches ont été perdues sur ce téléphone, et le fichier les a encore. */
    GARDEE(true),
}

/**
 * La sauvegarde activée. [quand] : la dernière copie vérifiée, 0 si aucune. [depuis] : quand le fichier a cessé de suivre, 0 s'il
 * suit. [changement] : la question ou le mot de passe devait changer, et personne n'a encore lu comment cela a fini.
 */
class EtatSauvegarde(
    val adresse: Uri, val nom: String, val question: String, val quand: Long, val aJour: Boolean, val panne: Panne?, val depuis: Long,
    val changement: Boolean,
) {
    val dansGoogleDrive get() = adresse.authority.orEmpty().startsWith("com.google.android.apps.docs")
}

/** Une serrure neuve, prête pour un fichier. [pour] : la clé du coffre qu'elle contient. */
class Preparee internal constructor(internal val posee: SerrurePosee, internal val pour: String)

class SauvegardeAuto internal constructor(private val app: Context, private val coffre: Coffre) {
    @Serializable
    private data class Suivi(
        val adresse: String, val nom: String, val serrure: Serrure,
        /** La clé de la sauvegarde. Elle n'ouvre rien que coffre.json, juste à côté, ne montre déjà. */
        val cle: String,
        val pour: String,
        /** D'autres serrures que ce fichier peut avoir reçues de nous : des changements de mot de passe interrompus. */
        val aussi: List<String> = emptyList(),
        /** L'empreinte de ce que le fichier contient, vérifiée ; vide dès qu'on commence à le réécrire. */
        val contenu: String = "",
        val quand: Long = 0,
        /** La dernière fois qu'on est allé voir le fichier, et qu'il contenait bien cela. */
        val vu: Long = 0,
        val panne: Panne? = null, val depuis: Long = 0,
        val changement: Boolean = false,
    )

    private val resolveur = app.contentResolver
    private val dossier get() = File(app.noBackupFilesDir, "coffre")
    private val fichier get() = File(dossier, "sauvegarde.json")
    private val json = Json { ignoreUnknownKeys = true }
    private val _etat = MutableStateFlow<EtatSauvegarde?>(null)
    @Volatile private var suivi: Suivi? = null
    /** Un seul à la fois dans le fichier. Distinct du verrou de [noter] : Drive peut répondre lentement, l'écran n'attend pas. */
    private val ecriture = Any()
    /** Ce qui attend peut-être Drive en ce moment. */
    @Volatile private var enCours: CancellationSignal? = null

    /** Nul : aucune sauvegarde n'est activée. */
    val etat: StateFlow<EtatSauvegarde?> = _etat.asStateFlow()

    /** Avec le coffre, une fois le téléphone déverrouillé. Un fichier illisible vaut « aucune » : l'écran propose alors d'en activer une. */
    @Synchronized
    internal fun charger() {
        suivi = try { lireSIlExiste(fichier)?.let { json.decodeFromString<Suivi>(it.decodeToString()) } } catch (e: Exception) { null }
        dire(suivi, suivi?.contenu?.isNotEmpty() == true)
    }

    /** Après chaque changement du coffre, et à chaque lancement. Rapide ; le fichier lui-même attend [mettreAJour]. */
    @Synchronized
    internal fun verifier() {
        val fiches = (coffre.etat.value as? EtatCoffre.Lu)?.fiches ?: return
        val s = suivi ?: return
        val aJour = aJour(s, fiches)
        dire(s, aJour)
        if (s.panne == null && aJour != (s.depuis == 0L)) // un retard commence ici, même si Android ne laisse jamais Trousseau s'en occuper
            try { noter { it.copy(depuis = if (aJour) 0 else maintenant()) } } catch (e: IOException) { } // plus de place pour le noter
        if (enCours != null) return // ce qui écrit repassera par ici une fois fini ; planifier ou annuler maintenant l'arrêterait en route
        when {
            s.panne?.definitive == true || fiches.isEmpty() && s.panne == null -> annuler()
            !aJour || s.panne != null || !vuRecemment(s) -> planifier(DELAI_MS)
            else -> planifier(s.vu + SEMAINE_MS - maintenant() + DELAI_MS) // le clavier peut vivre des mois sans repasser par ici
        }
    }

    /** Un coffre vidé n'efface pas les dernières fiches de la sauvegarde : il n'y a rien à y gagner. */
    private fun aJour(s: Suivi, fiches: List<Fiche>) = fiches.isEmpty() || s.contenu == PageDeSauvegarde.empreinte(gabarit(), s.serrure, fiches)

    /** Un fichier supprimé dans Drive ne prévient personne : même si rien ne change dans le coffre, on va le revoir chaque semaine. */
    private fun vuRecemment(s: Suivi) = maintenant() - s.vu in 0..SEMAINE_MS

    /** Des fiches vont disparaître d'ici sans que la personne les ait supprimées : le fichier, qui les a encore, ne bouge plus. */
    internal fun garder() { if (suivi?.panne != Panne.PRISE) arreterSur(Panne.GARDEE) }

    /** Un changement de question ou de mot de passe commence ; puis la personne a lu comment il a fini. Hors du fil principal. */
    fun noterUnChangement(commence: Boolean) =
        try { noter { it.copy(changement = commence) } } catch (e: IOException) { } // plus de place : le changement non plus n'en aura pas

    // ----- le fichier -----

    /** Hors du fil principal ; peut attendre le réseau. Rend faux si ça n'a pas marché : un nouvel essai est alors prévu. Ne lève rien. */
    fun mettreAJour(): Boolean {
        interrompre()
        return essayer(CancellationSignal()).also { verifier() }
    }

    /** De même, quand c'est Android qui le lance. Après un échec, il recommence de lui-même, de plus en plus tard. */
    internal fun leMomentVenu(signal: CancellationSignal): Boolean = essayer(signal).also { if (it) verifier() }

    private fun essayer(signal: CancellationSignal): Boolean = synchronized(ecriture) {
        enCours = signal
        try {
            coffre.charger() // Android vient peut-être de relancer Trousseau rien que pour ceci
            reecrire(signal)
        } catch (e: Exception) { // un fournisseur de fichiers peut lever n'importe quoi, et le clavier vit dans ce processus
            try { echouer() } catch (e: IOException) { false } // plus de place pour le noter
        } finally {
            enCours = null
        }
    }

    private fun reecrire(signal: CancellationSignal): Boolean {
        val fiches = (coffre.etat.value as? EtatCoffre.Lu)?.fiches ?: return true
        val s = suivi ?: return true // lu après les fiches : [garder] passe avant qu'elles disparaissent
        if (s.panne?.definitive == true) return true
        if (fiches.isEmpty() || aJour(s, fiches) && s.panne == null && vuRecemment(s)) return reussir { it }
        val adresse = Uri.parse(s.adresse)
        if (empreinteDeLaCle() != s.pour) return arreterSur(Panne.AUTRE_CLE)
        if (!permis(adresse)) return arreterSur(Panne.PERDUE)
        val present = lireAuPlus(adresse, TAILLE_MAX, signal) ?: return echouer()
        if (aUneAutre(present, s.aussi + s.serrure.cles)) return arreterSur(Panne.PRISE)
        val cle = s.cle.octets()
        val quand = PageDeSauvegarde.dejaEcrit(present, gabarit(), s.serrure, cle, fiches) ?: maintenant().also { heure ->
            noter { it.copy(contenu = "") } // coupée en route, elle sera refaite même si le coffre redevient comme avant
            if (!ecrireEtRelire(adresse, page(s.serrure, cle, fiches, heure, present.size), signal)) return echouer()
        }
        val contenu = PageDeSauvegarde.empreinte(gabarit(), s.serrure, fiches)
        val nom = nomDe(adresse)
        return reussir { it.copy(contenu = contenu, quand = quand, vu = maintenant(), aussi = emptyList(), nom = nom ?: it.nom) }
    }

    enum class Rangement { FAIT, IMPOSSIBLE, DEJA_UNE_SAUVEGARDE }

    /**
     * Met la sauvegarde à [adresse] et l'y tient désormais à jour. Si ce n'est pas FAIT, tout reste comme avant. [remplacer] : la
     * personne a ouvert la sauvegarde qui est déjà là, ou elle change la sienne. Hors du fil principal ; peut attendre le réseau.
     */
    fun ranger(adresse: Uri, preparee: Preparee, remplacer: Boolean): Rangement {
        interrompre()
        val fait = synchronized(ecriture) {
            val signal = CancellationSignal().also { enCours = it }
            try { ranger(adresse, preparee, remplacer, signal) } finally { enCours = null }
        }
        verifier() // le coffre a pu changer pendant ce temps ; et si une autre serrure est restée dans le fichier, la bonne y reviendra
        return fait
    }

    private fun ranger(adresse: Uri, preparee: Preparee, remplacer: Boolean, signal: CancellationSignal): Rangement {
        val fiches = (coffre.etat.value as? EtatCoffre.Lu)?.fiches ?: return Rangement.IMPOSSIBLE
        val (serrure, cle) = preparee.posee.run { serrure to cle }
        val avant = suivi
        val ailleurs = avant?.adresse != adresse.toString()
        var octets = ByteArray(0)
        try {
            if (preparee.pour != empreinteDeLaCle()) {
                if (avant?.panne != Panne.GARDEE) arreterSur(Panne.AUTRE_CLE)
                return Rangement.IMPOSSIBLE
            }
            val lu = lireAuPlus(adresse, TAILLE_MAX, signal)
            // Tout juste créé, un fichier ne se lit pas toujours. Mais s'il a déjà une taille, c'est peut-être la seule copie de tout un coffre.
            if (lu == null && !remplacer && taille(adresse) > 0) return Rangement.IMPOSSIBLE
            val present = lu ?: ByteArray(0)
            val aNous = if (avant == null || avant.panne == Panne.GARDEE) emptyList() else avant.aussi + avant.serrure.cles
            if (!remplacer && aUneAutre(present, aNous + serrure.cles)) return Rangement.DEJA_UNE_SAUVEGARDE
            if (!remplacer && avant != null && fiches.isEmpty() && PageDeSauvegarde.lire(present)?.serrure?.cles in aNous) {
                // Un coffre vidé n'efface pas les dernières fiches de sa sauvegarde : elle est retrouvée telle quelle, ou rien ne change.
                if (serrure.cles != avant.serrure.cles) return Rangement.IMPOSSIBLE
                resolveur.takePersistableUriPermission(adresse, LIRE_ET_ECRIRE)
                remplacerPar(avant.copy(adresse = adresse.toString(), nom = nomDe(adresse) ?: avant.nom, contenu = "", vu = maintenant(), panne = null, depuis = 0))
                if (ailleurs) oublier(Uri.parse(avant.adresse))
                return Rangement.FAIT
            }
            resolveur.takePersistableUriPermission(adresse, LIRE_ET_ECRIRE)
            if (!ailleurs) noter { it.copy(aussi = it.aussi + serrure.cles, contenu = "") }
            val heure = maintenant()
            octets = page(serrure, cle, fiches, heure, present.size)
            if (ecrireEtRelire(adresse, octets, signal)) {
                val contenu = PageDeSauvegarde.empreinte(gabarit(), serrure, fiches)
                remplacerPar(Suivi(adresse.toString(), nomDe(adresse) ?: NOM, serrure, b64(cle), preparee.pour, contenu = contenu, quand = heure, vu = heure))
                if (ailleurs && avant != null) oublier(Uri.parse(avant.adresse))
                return Rangement.FAIT
            }
        } catch (e: Exception) { // idem
        }
        if (ailleurs) {
            effacerSiInutile(adresse, octets, CancellationSignal().also { enCours = it }) // l'autre a peut-être déjà servi
            oublier(adresse)
        }
        return Rangement.IMPOSSIBLE
    }

    /** La même question et le même mot de passe, à un autre endroit. Nul si aucune sauvegarde n'est activée. */
    fun telleQuelle(): Preparee? = suivi?.let { Preparee(SerrurePosee(it.serrure, it.cle.octets()), it.pour) }

    /** Le fichier reste où il est ; Trousseau ne le suit plus. Hors du fil principal. */
    fun arreter() {
        interrompre()
        synchronized(ecriture) { // jamais au milieu d'une écriture : ce qui reste doit pouvoir s'ouvrir
            annuler()
            val adresse = suivi?.adresse ?: return
            remplacerPar(null)
            oublier(Uri.parse(adresse))
        }
    }

    /** Ce qui attend le réseau lâche prise. */
    fun interrompre() { enCours?.cancel() }

    /** [cles] : celles de nos serrures. */
    private fun aUneAutre(present: ByteArray, cles: List<String>) = PageDeSauvegarde.lire(present)?.let { it.serrure.cles !in cles } == true

    /** Jamais plus courte que ce qu'elle remplace : Drive a parfois laissé la fin de l'ancien fichier derrière le nouveau. */
    private fun page(serrure: Serrure, cle: ByteArray, fiches: List<Fiche>, heure: Long, tailleAvant: Int): ByteArray {
        val octets = PageDeSauvegarde.ecrire(gabarit(), serrure, cle, fiches, heure)
        return octets + ByteArray((tailleAvant - octets.size).coerceAtLeast(0)) { ' '.code.toByte() }
    }

    /** Vrai seulement si le fichier relu est exactement celui qu'on a écrit. */
    private fun ecrireEtRelire(adresse: Uri, octets: ByteArray, signal: CancellationSignal): Boolean {
        val flux = MODES.firstNotNullOfOrNull { mode ->
            signal.throwIfCanceled()
            try { resolveur.openAssetFileDescriptor(adresse, mode, signal)?.createOutputStream() } catch (e: Exception) { null }
        } ?: return false
        try { flux.use { it.write(octets) } } catch (e: IOException) { return false }
        repeat(RELECTURES) {
            signal.throwIfCanceled()
            if (lireAuPlus(adresse, octets.size, signal).contentEquals(octets)) return true
            SystemClock.sleep(PAUSE_MS) // un service en ligne peut mettre un moment à rendre ce qu'on vient de lui confier
        }
        return false
    }

    /** Nul si le fichier ne se lit pas. S'il est plus long que [max], on s'arrête un peu après. */
    fun lireAuPlus(adresse: Uri, max: Int = TAILLE_MAX, signal: CancellationSignal? = null): ByteArray? = try {
        resolveur.openAssetFileDescriptor(adresse, "r", signal)?.createInputStream()?.use { flux ->
            val lu = ByteArrayOutputStream()
            val bloc = ByteArray(64 * 1024)
            while (lu.size() <= max) {
                val n = flux.read(bloc)
                if (n < 0) break
                lu.write(bloc, 0, n)
            }
            lu.toByteArray()
        }
    } catch (e: Exception) {
        null
    }

    /** Un fichier vide, ou qui n'a que le début de [octets], passerait pour une sauvegarde. Tout autre contenu est à quelqu'un. */
    fun effacerSiInutile(adresse: Uri, octets: ByteArray = ByteArray(0), signal: CancellationSignal? = null) {
        val reste = lireAuPlus(adresse, octets.size, signal) ?: return
        val debut = reste.size < octets.size && octets.copyOf(reste.size).contentEquals(reste)
        if (reste.isEmpty() || debut)
            try { DocumentsContract.deleteDocument(resolveur, adresse) } catch (e: Exception) { } // on ne peut pas partout
    }

    private fun nomDe(adresse: Uri) = demander(adresse, OpenableColumns.DISPLAY_NAME)
    /** 0 si le service ne la dit pas. */
    private fun taille(adresse: Uri) = demander(adresse, OpenableColumns.SIZE)?.toLongOrNull() ?: 0
    private fun demander(adresse: Uri, quoi: String): String? = try {
        resolveur.query(adresse, arrayOf(quoi), null, null, null)?.use { if (it.moveToFirst()) it.getString(0) else null }
    } catch (e: Exception) {
        null
    }

    private fun permis(adresse: Uri) =
        resolveur.persistedUriPermissions.any { it.uri == adresse && it.isReadPermission && it.isWritePermission }

    private fun oublier(adresse: Uri) =
        try { resolveur.releasePersistableUriPermission(adresse, LIRE_ET_ECRIRE) } catch (e: SecurityException) { } // déjà perdue

    private fun gabarit() = app.assets.open("sauvegarde.html").use { it.readBytes().decodeToString() }

    // ----- ce qu'on en retient -----

    /** Une panne définitive arrivée pendant l'écriture reste. */
    private fun reussir(quoi: (Suivi) -> Suivi): Boolean {
        noter { quoi(it).run { if (panne?.definitive == true) this else copy(panne = null, depuis = 0) } }
        return true
    }

    private fun echouer(): Boolean {
        noter { if (it.panne != null) it else it.copy(panne = Panne.MUETTE, depuis = if (it.depuis != 0L) it.depuis else maintenant()) }
        return false
    }

    private fun arreterSur(panne: Panne): Boolean {
        noter { it.copy(panne = panne, depuis = maintenant()) }
        return true
    }

    @Synchronized
    private fun noter(quoi: (Suivi) -> Suivi) {
        val avant = suivi ?: return
        val neuf = quoi(avant)
        if (neuf != avant) remplacerPar(neuf)
    }

    /** Lève une IOException si le téléphone n'a pas pu écrire : rien n'a alors changé. */
    @Synchronized
    private fun remplacerPar(neuf: Suivi?) {
        if (neuf == null) fichier.delete() else ecrireDUnBloc(fichier, json.encodeToString(neuf).toByteArray())
        suivi = neuf
        val fiches = coffre.fiches
        dire(neuf, neuf != null && aJour(neuf, fiches))
    }

    private fun dire(s: Suivi?, aJour: Boolean) {
        _etat.value = s?.let { EtatSauvegarde(Uri.parse(it.adresse), it.nom, it.serrure.question, it.quand, aJour, it.panne, it.depuis, it.changement) }
    }

    /** L'empreinte de cle.bin : elle change avec la clé du coffre. */
    internal fun empreinteDeLaCle() = b64(MessageDigest.getInstance("SHA-256").digest(lireSIlExiste(File(dossier, "cle.bin")) ?: ByteArray(0)))

    private val taches get() = app.getSystemService(JobScheduler::class.java)
    private fun annuler() = taches.cancel(TRAVAIL)
    private fun planifier(attente: Long) {
        taches.schedule(
            JobInfo.Builder(TRAVAIL, ComponentName(app, SauvegardeAutoService::class.java))
                .setMinimumLatency(attente)
                .setBackoffCriteria(REPRISE_MS, JobInfo.BACKOFF_POLICY_EXPONENTIAL)
                .build() // sans condition de réseau : Trousseau n'a pas le droit de le regarder, et Drive sait attendre
        )
    }

    private fun maintenant() = System.currentTimeMillis()
    private fun b64(o: ByteArray) = Base64.getEncoder().encodeToString(o)
    private fun String.octets() = Base64.getDecoder().decode(this)

    companion object {
        const val NOM = "Sauvegarde Trousseau.html"
        const val TAILLE_MAX = 5_000_000
        private const val LIRE_ET_ECRIRE = FLAG_GRANT_READ_URI_PERMISSION or FLAG_GRANT_WRITE_URI_PERMISSION
        private const val TRAVAIL = 1
        /** Plusieurs changements de suite ne font qu'une écriture. */
        private const val DELAI_MS = 10_000L
        private const val REPRISE_MS = 60_000L
        private const val SEMAINE_MS = 7 * 24 * 3600_000L
        /** « wt » et « rwt » vident d'abord le fichier ; Drive a déjà refusé le premier, d'autres ne connaissent que « w ». */
        private val MODES = listOf("wt", "rwt", "w")
        private const val RELECTURES = 10
        private const val PAUSE_MS = 500L
        private val SUR_LE_TELEPHONE = setOf(
            "com.android.externalstorage.documents", "com.android.providers.downloads.documents", "com.android.providers.media.documents",
        )

        /** Ce fichier serait perdu avec le téléphone. */
        fun surLeTelephone(adresse: Uri) = adresse.authority in SUR_LE_TELEPHONE
    }
}

/** Le moment venu, Android lance ceci, même si ni l'appli ni le clavier ne sont ouverts. */
class SauvegardeAutoService : JobService() {
    private var signal = CancellationSignal()

    override fun onStartJob(demande: JobParameters): Boolean {
        val signal = CancellationSignal().also { signal = it }
        thread(name = "sauvegarde") { jobFinished(demande, !Coffre.de(this).sauvegarde.leMomentVenu(signal)) }
        return true
    }

    override fun onStopJob(demande: JobParameters): Boolean {
        signal.cancel()
        return true // à reprendre plus tard
    }
}

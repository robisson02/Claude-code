// SPDX-License-Identifier: GPL-3.0-only
//
// Ce qu'une sauvegarde garde d'une étape à l'autre, rotation comprise. Tout reste dans la mémoire du processus : ni la réponse,
// ni le mot de passe, ni les fiches ne vont dans l'état que l'activité enregistre. Si Android ferme l'appli, on recommence.
// Pendant que la personne choisit un fichier, il n'y a plus ici que des octets chiffrés, et la clé de la sauvegarde.

package fr.trousseau.clavier

import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager.PERMISSION_GRANTED
import android.net.Uri
import android.os.Process
import android.os.SystemClock
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import fr.trousseau.coffre.AncienneSauvegarde
import fr.trousseau.coffre.Coffre
import fr.trousseau.coffre.Contenu
import fr.trousseau.coffre.EtatSauvegarde
import fr.trousseau.coffre.FichierInconnu
import fr.trousseau.coffre.MauvaisSecret
import fr.trousseau.coffre.PageDeSauvegarde
import fr.trousseau.coffre.Panne
import fr.trousseau.coffre.Preparee
import fr.trousseau.coffre.SauvegardeAuto
import fr.trousseau.coffre.SauvegardeAuto.Rangement
import java.io.IOException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

internal sealed interface Etape {
    /** Où en est la sauvegarde, et ce qu'on peut faire. */
    data object Choix : Etape
    /** La question, la réponse et le mot de passe. [changement] : ceux d'une sauvegarde qui reste dans son fichier. */
    class Fermer(val changement: Boolean) : Etape
    /** Tout est prêt, il reste à choisir l'endroit. */
    class Ranger(val preparee: Preparee) : Etape
    /** Le fichier choisi est une page de Trousseau, qui pose sa question. */
    class Repondre(val page: PageDeSauvegarde.Lue, val adresse: Uri) : Etape
    /** Une sauvegarde d'avant. [duCoffreWeb] : la phrase s'y appelait « code principal ». */
    class DonnerPhrase(val fichier: ByteArray, val duCoffreWeb: Boolean) : Etape
}

internal enum class Case { QUESTION, REPONSE, MOT_DE_PASSE }

/** Ce qui se dit dans une petite fenêtre. */
internal sealed interface Avis {
    /** [avant] : celle d'avant, si elle était dans un autre fichier. Il reste où il est. */
    class Activee(val avant: EtatSauvegarde? = null) : Avis
    data object Changee : Avis
    data object ChangementInterrompu : Avis
    data object Retrouvee : Avis
    data object NonEnregistree : Avis
    data object NonChangee : Avis
    data object SurLeTelephone : Avis
    /** En cherchant le fichier de la sauvegarde, la personne a choisi une copie qu'elle avait téléchargée. */
    data object CopieDuTelephone : Avis
    /** Celle d'un autre téléphone, d'ordinaire l'ancien : la restaurer d'abord, au lieu de l'écraser. */
    class DejaUneSauvegarde(val adresse: Uri) : Avis
    /** L'endroit est choisi, mais Android avait fermé l'appli entre-temps : il n'y a plus rien à écrire. */
    data object Interrompue : Avis
    data object PasUneSauvegarde : Avis
    data object FichierPasLu : Avis
    data object PlusDePlace : Avis
    /** [suite] : la sauvegarde peut continuer dans le fichier qu'on vient de lire. */
    class Restauree(val bilan: Coffre.Bilan, val suite: Suite?) : Avis
}

internal class Suite(val adresse: Uri, val preparee: Preparee)

/** Les fiches d'une sauvegarde, avec ce qui l'a ouverte : d'ici à l'empreinte, les champs ont le temps de s'effacer. [lue] : nulle pour une d'avant. */
internal class Ouverte(val contenus: List<Contenu>, val lue: Etape.Repondre?, val reponse: String, val motDePasse: String)

internal class SauvegardeEnCours(private val coffre: Coffre, contexte: Context) : ViewModel() {
    private val auto = coffre.sauvegarde
    private val permanent = contexte.applicationContext
    private val travail = Travail(viewModelScope)

    var etape by mutableStateOf<Etape>(Etape.Choix)
        private set
    private val textes = mutableStateMapOf<Case, String>()
    private val erreurs = mutableStateMapOf<Case, String>()
    /** Ce qui reste à faire quand l'empreinte n'a pas été donnée. */
    var rappel by mutableStateOf<String?>(null)
        private set
    var avis by mutableStateOf<Avis?>(null)
        private set
    /** Tant que l'empreinte n'est pas demandée. */
    var ouverte by mutableStateOf<Ouverte?>(null)
        private set
    val attente get() = travail.attente
    val occupe get() = attente != null || ouverte != null

    fun prendreLOuverte(): Ouverte? = ouverte.also { ouverte = null }

    fun avisLu() {
        avis = null
        if (auto.etat.value?.changement == true) viewModelScope.launch(Dispatchers.IO) { auto.noterUnChangement(false) }
    }

    /** L'appli a été fermée au milieu d'un changement : personne n'a encore lu qu'il n'a pas abouti. */
    fun signalerUnChangementInterrompu() {
        if (auto.etat.value?.changement == true && !occupe && avis == null) avis = Avis.ChangementInterrompu
    }

    fun texte(case: Case) = textes[case].orEmpty()
    fun erreur(case: Case) = erreurs[case]

    fun ecrire(case: Case, texte: String) {
        textes[case] = texte.replace('\n', ' ')
        erreurs -= case
        rappel = null
    }

    private fun oublierLesTextes() {
        textes.clear()
        erreurs.clear()
        rappel = null
    }

    private var oubli: Job? = null
    private var quitteeA = Long.MAX_VALUE

    /** L'appli n'est plus à l'écran. Ce qui est écrit, et lisible, ne l'attend que dix minutes, comme un formulaire. */
    fun quittee() {
        quitteeA = SystemClock.elapsedRealtime()
        oubli = viewModelScope.launch { delay(ABSENCE_MS); oublierLesTextes() }
    }

    fun revenue() {
        oubli?.cancel()
        if (SystemClock.elapsedRealtime() - quitteeA >= ABSENCE_MS) oublierLesTextes() // l'attente ci-dessus dort avec le téléphone
    }

    /** La personne revient au choix, ou quitte l'écran. */
    fun abandonner() {
        val changement = attente != null && (etape as? Etape.Fermer)?.changement == true
        if (attente != null) auto.interrompre() // sans réseau, Drive peut faire attendre des minutes
        travail.annuler()
        ouverte = null
        avis = if (changement) Avis.ChangementInterrompu else null // sinon, la personne croirait que le nouveau mot de passe sert déjà
        revenirAuChoix()
    }

    private fun revenirAuChoix() {
        oublierLesTextes()
        etape = Etape.Choix
    }

    // ----- activer, ou changer la question et le mot de passe -----

    fun commencer(changement: Boolean = false) {
        oublierLesTextes()
        auto.etat.value?.let { textes[Case.QUESTION] = it.question }
        etape = Etape.Fermer(changement)
    }

    fun toutEstBon(): Boolean {
        val question = texte(Case.QUESTION).trim()
        val reponse = PageDeSauvegarde.reponseNette(texte(Case.REPONSE))
        val motDePasse = PageDeSauvegarde.motDePasseNet(texte(Case.MOT_DE_PASSE))
        val longueur = texte(Case.MOT_DE_PASSE).trim().replace(ESPACES, " ").length // telle que la personne la compte
        erreurs.clear()
        if (question.length < QUESTION_MIN) erreurs[Case.QUESTION] = "Écrivez une question."
        if (reponse.length < PageDeSauvegarde.REPONSE_MIN) erreurs[Case.REPONSE] = "Écrivez au moins ${PageDeSauvegarde.REPONSE_MIN} lettres ou chiffres."
        else if (contient(question, reponse)) erreurs[Case.QUESTION] = "La question contient la réponse."
        if (longueur < PageDeSauvegarde.MOT_DE_PASSE_MIN)
            erreurs[Case.MOT_DE_PASSE] = "Écrivez au moins ${PageDeSauvegarde.MOT_DE_PASSE_MIN} caractères."
        else if (motDePasse.toSet().size < VARIETE_MIN || motDePasse.all { it.isDigit() })
            erreurs[Case.MOT_DE_PASSE] = "Ce mot de passe est trop facile à deviner."
        else if (reprend(motDePasse, reponse)) erreurs[Case.MOT_DE_PASSE] = "Ce mot de passe reprend la réponse. Choisissez-en un autre."
        return erreurs.isEmpty()
    }

    /** Par mots entiers : « Léa » n'est pas dans « Quelle année ». */
    private fun contient(question: String, reponse: String): Boolean {
        val mots = question.split(Regex("[^\\p{L}\\p{N}]+")).map(PageDeSauvegarde::reponseNette).filter { it.isNotEmpty() }
        return mots.indices.any { i -> reponse in mots.drop(i).runningReduce(String::plus) }
    }

    /** Qui devine la réponse n'aurait plus grand-chose à deviner. */
    private fun reprend(motDePasse: String, reponse: String): Boolean {
        val net = PageDeSauvegarde.reponseNette(motDePasse)
        return reponse.isNotEmpty() && net.replace(reponse, "").length < net.length / 2
    }

    /** [cle] : la clé du coffre, effacée dès le retour de cette fonction. */
    fun preparer(cle: ByteArray) {
        val changement = (etape as? Etape.Fermer ?: return).changement
        if (!toutEstBon()) return // pendant une longue absence, les champs se sont effacés sous la demande d'empreinte
        val copieDeLaCle = cle.clone()
        val (question, reponse, motDePasse) = listOf(texte(Case.QUESTION).trim(), texte(Case.REPONSE), texte(Case.MOT_DE_PASSE))
        travail.lancer("Préparation de la sauvegarde…") {
            val preparee = try {
                if (changement) withContext(Dispatchers.IO) { auto.noterUnChangement(true) } // d'abord : fermer l'appli arrête tout, sans un mot
                withContext(Dispatchers.Default) { coffre.preparerSauvegarde(copieDeLaCle, question, reponse, motDePasse) }
            } finally {
                copieDeLaCle.fill(0)
            }
            val adresse = auto.etat.value?.adresse
            if (!changement || adresse == null) {
                oublierLesTextes()
                etape = Etape.Ranger(preparee)
            } else when (withContext(Dispatchers.IO) { auto.ranger(adresse, preparee, remplacer = false) }) {
                Rangement.FAIT -> { revenirAuChoix(); avis = Avis.Changee }
                Rangement.DEJA_UNE_SAUVEGARDE -> avis = Avis.DejaUneSauvegarde(adresse) // un autre téléphone s'en sert, depuis peu
                Rangement.IMPOSSIBLE -> avis = Avis.NonChangee
            }
        }
    }

    /** La même question et le même mot de passe, dans un autre fichier. */
    fun changerDEndroit() { auto.telleQuelle()?.let { etape = Etape.Ranger(it) } }

    /** [adresse] nulle : la personne n'a rien choisi, il n'y a rien à dire. */
    fun rangerA(adresse: Uri?) {
        if (adresse == null) return
        val preparee = (etape as? Etape.Ranger)?.preparee
        val avant = auto.etat.value?.takeIf { it.adresse != adresse }
        travail.lancer("Enregistrement…") {
            avis = withContext(Dispatchers.IO) {
                when {
                    preparee == null -> Avis.Interrompue.also { auto.effacerSiInutile(adresse) }
                    SauvegardeAuto.surLeTelephone(adresse) -> Avis.SurLeTelephone.also { auto.effacerSiInutile(adresse) }
                    else -> when (auto.ranger(adresse, preparee, remplacer = false)) {
                        Rangement.FAIT -> Avis.Activee(avant)
                        Rangement.DEJA_UNE_SAUVEGARDE -> Avis.DejaUneSauvegarde(adresse)
                        Rangement.IMPOSSIBLE -> Avis.NonEnregistree
                    }
                }
            }
            if (avis is Avis.Activee) revenirAuChoix() // sinon tout reste prêt pour un autre endroit
        }
    }

    /** [adresse] : le fichier de la sauvegarde, que la personne est allée rechercher après une [Panne.PERDUE]. */
    fun retrouver(adresse: Uri) = travail.lancer("Mise à jour de la sauvegarde…") {
        avis = withContext(Dispatchers.IO) {
            if (SauvegardeAuto.surLeTelephone(adresse)) return@withContext Avis.CopieDuTelephone
            val octets = auto.lireAuPlus(adresse)
            val telle = auto.telleQuelle()
            when {
                octets == null -> Avis.FichierPasLu
                telle == null || PageDeSauvegarde.lire(octets) == null -> Avis.PasUneSauvegarde // jamais par-dessus autre chose
                else -> when (auto.ranger(adresse, telle, remplacer = false)) {
                    Rangement.FAIT -> Avis.Retrouvee
                    Rangement.DEJA_UNE_SAUVEGARDE -> Avis.DejaUneSauvegarde(adresse)
                    Rangement.IMPOSSIBLE -> Avis.NonChangee
                }
            }
        }
    }

    fun reessayer() = travail.lancer("Mise à jour de la sauvegarde…") {
        withContext(Dispatchers.IO) { auto.mettreAJour() }
        delay(700) // sans cela, un nouvel échec aurait l'air d'un bouton qui ne marche pas
    }

    fun arreter() = travail.lancer("Un instant…") { withContext(Dispatchers.IO) { auto.arreter() } }

    // ----- restaurer -----

    fun lire(adresse: Uri) = travail.lancer("Lecture du fichier…") {
        val octets = withContext(Dispatchers.IO) { auto.lireAuPlus(adresse) }
        if (octets == null) avis = Avis.FichierPasLu
        else {
            val reconnu = withContext(Dispatchers.Default) {
                if (octets.size > SauvegardeAuto.TAILLE_MAX) null
                else PageDeSauvegarde.lire(octets)?.let { Etape.Repondre(it, adresse) }
                    ?: if (AncienneSauvegarde.reconnait(octets)) Etape.DonnerPhrase(octets, AncienneSauvegarde.duCoffreWeb(octets)) else null
            }
            if (reconnu == null) avis = Avis.PasUneSauvegarde
            else {
                oublierLesTextes()
                etape = reconnu
            }
        }
    }

    fun ouvrir() {
        val celle = etape
        if (celle is Etape.Repondre && PageDeSauvegarde.reponseNette(texte(Case.REPONSE)).isEmpty()) erreurs[Case.REPONSE] = "Écrivez votre réponse."
        if (PageDeSauvegarde.motDePasseNet(texte(Case.MOT_DE_PASSE)).isEmpty())
            erreurs[Case.MOT_DE_PASSE] = if (celle is Etape.Repondre) "Écrivez le mot de passe de la sauvegarde." else "Écrivez la phrase de cette sauvegarde."
        if (erreurs.isNotEmpty()) return
        val (reponse, motDePasse) = texte(Case.REPONSE) to texte(Case.MOT_DE_PASSE)
        rappel = null
        travail.lancer("Ouverture de la sauvegarde…") {
            try {
                val contenus = withContext(Dispatchers.Default) {
                    when (celle) {
                        is Etape.Repondre -> celle.page.ouvrir(reponse, motDePasse)
                        is Etape.DonnerPhrase -> AncienneSauvegarde.dechiffrer(celle.fichier, motDePasse)
                        else -> emptyList()
                    }
                }
                // Les secrets perdus avec la clé ne s'abandonnent qu'ici : le fichier va les remplacer, et personne n'est parti.
                withContext(Dispatchers.IO) { coffre.abandonnerSecretsPerdus() }
                ouverte = Ouverte(contenus, celle as? Etape.Repondre, reponse, motDePasse)
            } catch (e: MauvaisSecret) {
                erreurs[Case.MOT_DE_PASSE] =
                    if (celle is Etape.Repondre) "La réponse ou le mot de passe n'est pas le bon." else "Cette phrase n'ouvre pas ce fichier."
            } catch (e: FichierInconnu) {
                revenirAuChoix()
                avis = Avis.PasUneSauvegarde
            } catch (e: IOException) {
                avis = Avis.PlusDePlace
            }
        }
    }

    /** Les fiches lues sont déjà oubliées ; le fichier et ce qui l'ouvre sont toujours là. */
    fun sansEmpreinte() { rappel = "Rien n'a encore été restauré. Touchez « Continuer », puis posez votre doigt." }

    /** [cle] : la clé du coffre, effacée dès le retour de cette fonction. */
    fun importer(cle: ByteArray, ouverte: Ouverte) {
        val copieDeLaCle = cle.clone()
        val lue = ouverte.lue
        travail.lancer("Ajout des fiches…") {
            try {
                val bilan = withContext(Dispatchers.IO) { coffre.importer(copieDeLaCle, ouverte.contenus) }
                val suite = if (lue == null || !peutContinuer(lue.adresse)) null else withContext(Dispatchers.Default) {
                    Suite(lue.adresse, coffre.preparerSauvegarde(copieDeLaCle, lue.page.question, ouverte.reponse, ouverte.motDePasse))
                }
                revenirAuChoix()
                avis = Avis.Restauree(bilan, suite)
            } catch (e: IOException) {
                avis = Avis.PlusDePlace
            } finally {
                copieDeLaCle.fill(0)
            }
        }
    }

    /** Pas si une autre sauvegarde se porte bien ici, ni si Trousseau ne peut pas réécrire ce fichier. */
    private fun peutContinuer(adresse: Uri): Boolean {
        val actuelle = auto.etat.value
        return (actuelle == null || actuelle.panne?.definitive == true) && !SauvegardeAuto.surLeTelephone(adresse) &&
            permanent.checkUriPermission(adresse, Process.myPid(), Process.myUid(), Intent.FLAG_GRANT_WRITE_URI_PERMISSION) == PERMISSION_GRANTED
    }

    fun continuer(suite: Suite) = travail.lancer("Enregistrement…") {
        avis = if (withContext(Dispatchers.IO) { auto.ranger(suite.adresse, suite.preparee, remplacer = true) } == Rangement.FAIT)
            Avis.Activee()
        else Avis.NonEnregistree.also { etape = Etape.Ranger(suite.preparee) }
    }

    private companion object {
        const val ABSENCE_MS = 10 * 60_000L
        const val QUESTION_MIN = 5
        /** « 111111111111 » a douze caractères. */
        const val VARIETE_MIN = 5
        val ESPACES = Regex("[\\s\\p{Z}]+")
    }
}

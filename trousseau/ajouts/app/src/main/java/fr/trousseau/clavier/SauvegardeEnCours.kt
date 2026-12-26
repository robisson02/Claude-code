// SPDX-License-Identifier: GPL-3.0-only
//
// Ce qu'une sauvegarde garde d'une étape à l'autre, rotation comprise. Tout reste dans la mémoire du processus : ni la
// phrase ni les fiches ne vont dans l'état que l'activité enregistre. Si Android ferme l'appli, on recommence.
// Pendant que la personne choisit un fichier, il n'y a plus ici que des octets chiffrés.

package fr.trousseau.clavier

import android.content.Context
import android.net.Uri
import android.os.SystemClock
import android.provider.DocumentsContract
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import fr.trousseau.coffre.Categorie
import fr.trousseau.coffre.Coffre
import fr.trousseau.coffre.Contenu
import fr.trousseau.coffre.Sauvegarde
import java.io.ByteArrayOutputStream
import java.io.IOException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

internal sealed interface Etape {
    /** Faire, ou restaurer. */
    data object Choix : Etape
    data object ChoisirPhrase : Etape
    /** [fichier] est encore chiffré. [ancien] : il vient du coffre web, où la phrase s'appelait « code principal ». */
    class DonnerPhrase(val fichier: ByteArray, val ancien: Boolean) : Etape
}

/** Ce que l'écran doit ouvrir, une seule fois, dès qu'il est au premier plan. */
internal sealed interface AOuvrir {
    data object ChoixDeLEndroit : AOuvrir
    class Empreinte(val contenus: List<Contenu>) : AOuvrir
}

/** Ce qui se dit dans une petite fenêtre. */
internal sealed interface Avis {
    /** [incompletes] : combien de fiches y sont sans leur secret, perdu avant. */
    class Enregistree(val incompletes: Int) : Avis
    data object NonEnregistree : Avis
    /** L'endroit est choisi, mais Android avait fermé l'appli entre-temps : il n'y a plus rien à écrire. */
    data object Interrompue : Avis
    data object PasUneSauvegarde : Avis
    data object FichierPasLu : Avis
    data object PlusDePlace : Avis
    class Restauree(val bilan: Coffre.Bilan) : Avis
}

internal class SauvegardeEnCours(private val coffre: Coffre, contexte: Context) : ViewModel() {
    /** [octets] chiffrés, prêts à écrire. [du] : l'instant où le coffre a été lu, pour voir ce qui change après. */
    private class Copie(val octets: ByteArray, val du: Long, val incompletes: Int)

    private val resolveur = contexte.applicationContext.contentResolver
    private val memo = Memo(contexte)
    private val travail = Travail(viewModelScope)
    private var copie: Copie? = null

    var etape by mutableStateOf<Etape>(Etape.Choix)
        private set
    var phrase by mutableStateOf("")
        private set
    var erreur by mutableStateOf<String?>(null)
        private set
    /** Ce qui reste à faire quand l'empreinte n'a pas été donnée. */
    var rappel by mutableStateOf<String?>(null)
        private set
    var avis by mutableStateOf<Avis?>(null)
        private set
    var aOuvrir by mutableStateOf<AOuvrir?>(null)
        private set
    var derniere by mutableLongStateOf(memo.derniereSauvegarde)
        private set
    val attente get() = travail.attente
    val occupe get() = attente != null || aOuvrir != null

    fun prendreAOuvrir(): AOuvrir? = aOuvrir.also { aOuvrir = null }

    fun avisLu() { avis = null }

    fun ecrire(texte: String) {
        phrase = texte.replace('\n', ' ')
        erreur = null
        rappel = null
    }

    private var oubli: Job? = null
    private var quitteeA = Long.MAX_VALUE

    /** L'appli n'est plus à l'écran. La phrase, lisible, ne l'attend que dix minutes, comme un formulaire ; le fichier chiffré reste. */
    fun quittee() {
        quitteeA = SystemClock.elapsedRealtime()
        oubli = viewModelScope.launch { delay(ABSENCE_MS); ecrire("") }
    }

    fun revenue() {
        oubli?.cancel()
        if (SystemClock.elapsedRealtime() - quitteeA >= ABSENCE_MS) ecrire("") // l'attente ci-dessus dort avec le téléphone
    }

    /** La personne revient au choix, ou quitte l'écran. */
    fun abandonner() {
        travail.annuler()
        aOuvrir = null
        avis = null
        revenirAuChoix()
    }

    private fun revenirAuChoix() {
        copie = null
        ecrire("")
        etape = Etape.Choix
    }

    // ----- faire -----

    fun commencer() { etape = Etape.ChoisirPhrase }

    fun phraseAssezLongue(): Boolean {
        if (phrase.trim().length < Sauvegarde.PHRASE_MIN) erreur = "Écrivez au moins ${Sauvegarde.PHRASE_MIN} caractères."
        return erreur == null
    }

    /** [cle] : la clé du coffre, effacée dès le retour de cette fonction. */
    fun preparer(cle: ByteArray) {
        val du = System.currentTimeMillis()
        val contenus = coffre.toutOuvrir(cle)
        val incompletes = contenus.count { it.categorie != Categorie.EMAIL && it.aSceller.isEmpty() }
        val phrase = phrase
        travail.lancer("Préparation de la sauvegarde…") {
            val octets = withContext(Dispatchers.Default) { Sauvegarde.chiffrer(contenus, phrase) }
            revenirAuChoix()
            copie = Copie(octets, du, incompletes)
            aOuvrir = AOuvrir.ChoixDeLEndroit
        }
    }

    /** [adresse] nulle : la personne n'a rien choisi, il n'y a rien à dire. */
    fun enregistrerDans(adresse: Uri?) {
        val choisie = copie
        if (adresse == null) {
            copie = null
            return
        }
        travail.lancer("Enregistrement…") {
            avis = when {
                choisie == null -> {
                    withContext(Dispatchers.IO) { effacerSiInutile(adresse, ByteArray(0)) }
                    Avis.Interrompue
                }
                poserEtRelire(adresse, choisie.octets) -> {
                    memo.derniereSauvegarde = choisie.du
                    derniere = choisie.du
                    copie = null
                    Avis.Enregistree(choisie.incompletes)
                }
                else -> Avis.NonEnregistree // la copie reste prête pour un autre endroit
            }
        }
    }

    // ----- restaurer -----

    fun lire(adresse: Uri) = travail.lancer("Lecture du fichier…") {
        val octets = withContext(Dispatchers.IO) { lireAuPlus(adresse, TAILLE_MAX) }
        if (octets == null) avis = Avis.FichierPasLu
        else {
            val reconnu = withContext(Dispatchers.Default) {
                if (octets.size > TAILLE_MAX || !Sauvegarde.reconnait(octets)) null
                else Etape.DonnerPhrase(octets, Sauvegarde.duCoffreWeb(octets))
            }
            if (reconnu == null) avis = Avis.PasUneSauvegarde else etape = reconnu
        }
    }

    fun dechiffrer(fichier: ByteArray) {
        if (phrase.isBlank()) {
            erreur = "Écrivez la phrase de cette sauvegarde."
            return
        }
        val phrase = phrase
        erreur = null
        rappel = null
        travail.lancer("Ouverture de la sauvegarde…") {
            try {
                val contenus = withContext(Dispatchers.Default) { Sauvegarde.dechiffrer(fichier, phrase) }
                // Les secrets perdus avec la clé ne s'abandonnent qu'ici : le fichier va les remplacer, et personne n'est parti.
                withContext(Dispatchers.IO) { coffre.abandonnerSecretsPerdus() }
                aOuvrir = AOuvrir.Empreinte(contenus)
            } catch (e: Sauvegarde.MauvaisePhrase) {
                erreur = "Cette phrase n'ouvre pas ce fichier."
            } catch (e: Sauvegarde.FichierInconnu) {
                revenirAuChoix()
                avis = Avis.PasUneSauvegarde
            } catch (e: IOException) {
                avis = Avis.PlusDePlace
            }
        }
    }

    /** Les fiches lues sont déjà oubliées ; le fichier et la phrase sont toujours là. */
    fun sansEmpreinte() { rappel = "Rien n'a encore été restauré. Touchez « Continuer », puis posez votre doigt." }

    /** [cle] : la clé du coffre, effacée dès le retour de cette fonction. */
    fun importer(cle: ByteArray, contenus: List<Contenu>) {
        val copieDeLaCle = cle.clone()
        travail.lancer("Ajout des fiches…") {
            try {
                val bilan = withContext(Dispatchers.IO) { coffre.importer(copieDeLaCle, contenus) }
                revenirAuChoix()
                avis = Avis.Restauree(bilan)
            } catch (e: IOException) {
                avis = Avis.PlusDePlace
            } finally {
                copieDeLaCle.fill(0)
            }
        }
    }

    // ----- le fichier -----

    /** Vrai seulement si le fichier relu est exactement celui qu'on a écrit. */
    private suspend fun poserEtRelire(adresse: Uri, octets: ByteArray): Boolean {
        if (withContext(Dispatchers.IO) { poser(adresse, octets) })
            repeat(RELECTURES) {
                if (withContext(Dispatchers.IO) { lireAuPlus(adresse, octets.size) }.contentEquals(octets)) return true
                delay(PAUSE_MS) // un service en ligne peut mettre un moment à rendre ce qu'on vient de lui confier
            }
        withContext(Dispatchers.IO) { effacerSiInutile(adresse, octets) }
        return false
    }

    private fun poser(adresse: Uri, octets: ByteArray): Boolean = try {
        // « wt » vide d'abord le fichier ; un fournisseur qui ne connaît pas ce mode connaît « w »
        val flux = try { resolveur.openOutputStream(adresse, "wt") } catch (e: Exception) { resolveur.openOutputStream(adresse, "w") }
        flux?.use { it.write(octets); it.flush() } != null
    } catch (e: Exception) { // plus de place, endroit protégé, fournisseur en panne…
        false
    }

    /** Nul si le fichier ne se lit pas. S'il est plus long que [max], on s'arrête un peu après. */
    private fun lireAuPlus(adresse: Uri, max: Int): ByteArray? = try {
        resolveur.openInputStream(adresse)?.use { flux ->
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
    private fun effacerSiInutile(adresse: Uri, octets: ByteArray) {
        val reste = lireAuPlus(adresse, octets.size) ?: return
        val debut = reste.size < octets.size && octets.copyOf(reste.size).contentEquals(reste)
        if (reste.isEmpty() || debut)
            try { DocumentsContract.deleteDocument(resolveur, adresse) } catch (e: Exception) { } // on ne peut pas partout
    }

    private companion object {
        const val TAILLE_MAX = 5_000_000
        const val RELECTURES = 10
        const val PAUSE_MS = 500L
        const val ABSENCE_MS = 10 * 60_000L
    }
}

// SPDX-License-Identifier: GPL-3.0-only
//
// Où en est la personne dans l'appli, et ce qu'elle a sous les yeux. Survit à une rotation, jamais au processus : les
// valeurs en clair et la clé du coffre ne sont que dans la mémoire, et n'y restent pas quand on s'en va.

package fr.trousseau.clavier

import android.app.Application
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import androidx.compose.foundation.text.input.TextFieldState
import androidx.compose.foundation.text.input.setTextAndPlaceCursorAtEnd
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import fr.trousseau.coffre.Categorie
import fr.trousseau.coffre.Coffre
import fr.trousseau.coffre.Contenu
import fr.trousseau.coffre.EtatCoffre
import fr.trousseau.coffre.Fiche
import fr.trousseau.coffre.Partie
import java.io.IOException
import java.security.GeneralSecurityException
import kotlinx.coroutines.launch

class Session(app: Application) : AndroidViewModel(app) {
    val coffre = Coffre.de(app)
    private val memo = Memo(app)
    private val fil = Handler(Looper.getMainLooper())

    // ----- les endroits -----

    private var pile by mutableStateOf(listOf<Lieu>(Lieu.Accueil))
    val lieu get() = pile.last()

    fun aller(vers: Lieu) {
        if (lieu != vers) pile = pile + vers
    }

    /** Un pas en arrière, si la personne est encore sur [de] : toucher deux fois « Retour » n'en fait qu'un. */
    fun quitter(de: Lieu) {
        if (lieu != de || de == Lieu.Accueil) return
        pile = pile.dropLast(1)
        if (de is Lieu.Lecture) refermer()
        if (de is Lieu.Formulaire) brouillon = null
    }

    // ----- la liste -----

    private var choisie by mutableStateOf<Categorie?>(null)
    /** Ce qui est écrit dans « Rechercher ». */
    val saisie = TextFieldState()
    var recherche
        get() = saisie.text.toString()
        set(texte) = saisie.setTextAndPlaceCursorAtEnd(texte)
    /** La fiche qui vient d'être enregistrée : la liste défile jusqu'à elle. */
    var aMontrer by mutableStateOf<String?>(null)
    var aideVue by mutableStateOf(memo.aideVue)
        private set
    val derniereSauvegarde get() = memo.derniereSauvegarde

    /** Tant que la personne n'a rien choisi : la première catégorie où il y a quelque chose. */
    fun categorie(fiches: List<Fiche>) =
        choisie ?: Categorie.entries.firstOrNull { c -> fiches.any { it.categorie == c } } ?: Categorie.MOT_DE_PASSE

    fun choisir(categorie: Categorie) { choisie = categorie }

    fun aideComprise() {
        memo.aideVue = true
        aideVue = true
    }

    // ----- une fiche ouverte -----

    class Ouverte(val id: String, val contenu: Contenu, val modifiee: Long)
    var ouverte by mutableStateOf<Ouverte?>(null)
        private set
    /** La clé du coffre, de l'ouverture à l'enregistrement : une seule empreinte pour lire puis modifier. */
    private var cle: ByteArray? = null

    fun ouvrir(fiche: Fiche, gardien: Gardien) {
        if (lieu != Lieu.Accueil) return
        when {
            fiche.aCompleter -> completer(fiche)
            fiche.categorie == Categorie.EMAIL -> montrer(fiche.id, SANS_CLE)
            else -> gardien.demander("Trousseau", fiche.nom) { if (lieu == Lieu.Accueil) montrer(fiche.id, it) }
        }
    }

    /** La fiche que rien ne peut plus ouvrir : il reste à la supprimer. */
    var abimee by mutableStateOf<Fiche?>(null)

    private fun montrer(id: String, cle: ByteArray) {
        val fiche = coffre.fiche(id) ?: return
        val contenu = try { coffre.ouvrir(cle, id) } catch (e: GeneralSecurityException) {
            abimee = fiche
            return
        }
        ouverte = Ouverte(id, contenu, fiche.modifiee)
        this.cle = cle.clone()
        choisie = fiche.categorie
        aller(Lieu.Lecture(id))
        touche()
    }

    /** Ce qui vient d'être copié : sa ligne le dit, jusqu'à ce que ce soit effacé. */
    var copiee by mutableStateOf<Partie?>(null)
        private set
    private val copieFinie = Runnable { copiee = null }

    fun copier(partie: Partie, valeur: String) {
        PressePapiers.copier(getApplication(), valeur, partie.secrete)
        copiee = partie
        fil.removeCallbacks(copieFinie)
        fil.postDelayed(copieFinie, PressePapiers.DUREE_MS)
    }

    /** Plus rien de lisible, plus de clé. Un formulaire commencé reste ouvert. */
    private fun refermer() {
        fil.removeCallbacks(oubli)
        cle?.fill(0)
        cle = null
        ouverte = null
        copiee = null
        pile = pile.filterNot { it is Lieu.Lecture }
    }

    fun supprimer(id: String) {
        try {
            coffre.supprimer(id)
        } catch (e: IOException) {
            echec = "Fiche non supprimée"
            return
        }
        revenirALaListe()
    }

    // ----- une fiche qu'on écrit -----

    var brouillon by mutableStateOf<Brouillon?>(null)
        private set
    /** Le téléphone n'a plus de place : ce qui n'a pas pu se faire. */
    var echec by mutableStateOf<String?>(null)

    private fun ecrire(neuf: Brouillon) {
        brouillon = neuf
        choisie = neuf.categorie
        aller(Lieu.Formulaire(neuf.categorie, neuf.id))
    }

    fun ajouter(categorie: Categorie) {
        if (lieu == Lieu.Accueil) ecrire(Brouillon(null, Contenu(categorie, "", emptyMap())))
    }

    private fun completer(fiche: Fiche) {
        val reste = coffre.ouvrir(SANS_CLE, fiche.id)
        ecrire(Brouillon(fiche.id, reste, aCompleter = true, finConnue = fiche.visible.takeIf { fiche.categorie == Categorie.CARTE }.orEmpty()))
    }

    fun modifier() {
        val fiche = ouverte ?: return
        if (lieu is Lieu.Lecture) ecrire(Brouillon(fiche.id, fiche.contenu))
    }

    fun enregistrer(gardien: Gardien) {
        val brouillon = brouillon ?: return
        val cle = cle ?: SANS_CLE.takeIf { brouillon.categorie == Categorie.EMAIL }
        if (cle == null) return gardien.demander("Trousseau", brouillon.nom) { ranger(brouillon, it) }
        try {
            ranger(brouillon, cle)
        } catch (e: IOException) {
            echec = "Fiche non enregistrée"
        }
    }

    private fun ranger(celui: Brouillon, cle: ByteArray) {
        if (brouillon !== celui) return // abandonné, ou déjà enregistré par un premier toucher
        aMontrer = coffre.enregistrer(cle, celui.id, celui.contenu).id
        recherche = ""
        revenirALaListe()
    }

    private fun revenirALaListe() {
        refermer()
        brouillon = null
        pile = listOf(Lieu.Accueil)
    }

    // ----- le temps qui passe -----

    private val oubli = Runnable { refermer() }
    private val abandon = Runnable {
        brouillon = null
        pile = pile.filterNot { it is Lieu.Formulaire }
    }
    private var quitteeA: Long? = null

    /** La personne est là : la fiche ouverte se refermera deux minutes après son dernier geste. */
    fun touche() {
        fil.removeCallbacks(oubli)
        if (ouverte != null) fil.postDelayed(oubli, FICHE_OUVERTE_MS)
    }

    /**
     * L'appli n'est plus à l'écran. La fenêtre d'empreinte peut en être la cause (le code du téléphone s'écrit parfois en
     * plein écran) : le formulaire qu'elle va permettre d'enregistrer reste donc en place.
     */
    fun quittee() {
        refermer()
        quitteeA = SystemClock.elapsedRealtime()
        fil.postDelayed(abandon, BROUILLON_MS)
    }

    fun revenue() {
        fil.removeCallbacks(abandon)
        // Pendant que le téléphone dort, l'attente ci-dessus dort aussi.
        if (quitteeA?.let { SystemClock.elapsedRealtime() - it >= BROUILLON_MS } == true) abandon.run()
        quitteeA = null
        coffre.chargerPlusTard()
    }

    init { // en dernier : tout ce qui précède doit exister
        viewModelScope.launch {
            coffre.etat.collect { etat ->
                val lue = ouverte ?: return@collect
                // changée ou effacée ailleurs : ce qui est à l'écran n'est plus vrai
                if (etat is EtatCoffre.Lu && etat.fiches.none { it.id == lue.id && it.modifiee == lue.modifiee }) refermer()
            }
        }
    }

    override fun onCleared() {
        refermer()
        fil.removeCallbacksAndMessages(null)
    }

    companion object {
        const val FICHE_OUVERTE_MS = 2 * 60_000L
        const val BROUILLON_MS = 10 * 60_000L
        private val SANS_CLE = ByteArray(0)
    }
}

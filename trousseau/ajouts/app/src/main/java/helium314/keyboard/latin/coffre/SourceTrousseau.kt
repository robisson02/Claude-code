// SPDX-License-Identifier: GPL-3.0-only

package helium314.keyboard.latin.coffre

import android.os.SystemClock
import android.view.inputmethod.EditorInfo
import fr.trousseau.coffre.Categorie
import fr.trousseau.coffre.Coffre
import fr.trousseau.coffre.EtatCoffre
import fr.trousseau.coffre.Fiche
import fr.trousseau.coffre.Partie
import fr.trousseau.coffre.pour
import helium314.keyboard.keyboard.internal.keyboard_parser.floris.KeyCode
import helium314.keyboard.latin.LatinIME
import helium314.keyboard.latin.coffre.TypeDeChamp.*
import helium314.keyboard.latin.inputlogic.InputLogic

/** Une ligne du panneau : seulement ce qui se voit sans empreinte. [lecture] est ce que dit TalkBack. */
data class LigneCoffre(val fiche: String, val nom: String, val detail: String, val lecture: String)

/** Le panneau : des lignes, ou à leur place [message] et peut-être le bouton qui ouvre l'appli. */
class Panneau(val lignes: List<LigneCoffre>, val message: String? = null, val bouton: Boolean = false)

/**
 * Un bouton de la bande. [cle] dit quoi écrire. [texte] et [lecture] disent ce que c'est, jamais une valeur secrète ;
 * seule exception, la date d'expiration d'une carte, que l'on peut avoir à lire.
 */
data class Puce(val genre: Genre, val cle: String, val texte: String, val lecture: String) {
    enum class Genre { PARTIE, ADRESSE, MOT_DE_PASSE, CARTE, FORME }
}

/** Ce que la bande montre du coffre à la place des mots. */
sealed interface ContenuBande {
    /** Panneau ouvert : les trois catégories, ou rien si le coffre ne s'ouvre pas dans ce champ ([choisie] nulle). */
    data class Pastilles(val choisie: Categorie?) : ContenuBande
    /** Le champ n'a pas pris la valeur telle quelle : ce qu'il faut savoir, et d'autres écritures à essayer. */
    data class APoursuivre(val message: String?, val formes: List<Puce>) : ContenuBande
    /** Les parties de la fiche ouverte, qu'une croix referme, puis les adresses. */
    data class FicheOuverte(val puces: List<Puce>) : ContenuBande
    /** Des fiches ou des adresses. */
    data class Propositions(val puces: List<Puce>) : ContenuBande
}

/**
 * Ce que le panneau et la bande montrent du [trousseau], et ce que fait un appui. Toujours sur le fil principal, et depuis
 * la mémoire : ni disque, ni chiffrement, ni tri, car la bande est redemandée à chaque touche.
 */
class SourceTrousseau(
    private val clavier: LatinIME,
    private val trousseau: Coffre,
    private val demanderEmpreinte: (jeton: Long) -> Unit,
) {
    /** Un champ, lu une seule fois : reconnaître son texte grisé demande une dizaine d'expressions régulières. */
    private class Champ(val infos: EditorInfo?, notreAppli: String) {
        val appli = infos?.packageName
        val type = TypeDeChamp.de(infos)
        /** Dans notre propre appli, seulement les adresses, et seulement dans un champ e-mail. */
        private val chezNous = appli == notreAppli
        val veutUneAdresse = infos != null && TypeDeChamp.attendUneAdresse(infos, type) && (!chezNous || type == EMAIL)
        /** Les fiches proposées avant toute frappe. */
        val propose = when (type) {
            MOT_DE_PASSE -> Categorie.MOT_DE_PASSE
            NUMERO_CARTE, EXPIRATION, CVC, TITULAIRE -> Categorie.CARTE
            else -> null
        }.takeUnless { chezNous }
        /** La pastille touchée. */
        var choisie: Categorie? = null
    }

    /** Les fiches de chaque catégorie dans l'ordre du panneau, tant que ni le coffre ni l'appli ne changent. */
    private class Tri(val toutes: List<Fiche>, val appli: String?) {
        private val listes = Categorie.entries.associateWith { c -> lazy { toutes.filter { it.categorie == c }.pour(appli) } }
        fun de(categorie: Categorie) = listes.getValue(categorie).value
    }

    private val coffre get() = clavier.mCoffre
    private var champLu = Champ(null, clavier.packageName)
    private val champ: Champ get() {
        val infos = clavier.currentInputEditorInfo
        if (champLu.infos !== infos) {
            champLu = Champ(infos, clavier.packageName)
            if (trousseau.etat.value !is EtatCoffre.Lu && permis()) trousseau.chargerPlusTard() // prêt quand il servira
        }
        return champLu
    }
    private var tri = Tri(emptyList(), null)

    /** La partie choisie avec la fiche, puis la dernière écrite : la suivante vient en tête, tous les boutons ne tiennent pas. */
    private var demandee: Partie? = null
    private var ecrite: Partie? = null

    /** Les derniers appuis sur la touche Coffre, sur une ligne du panneau, et sur une fiche, là ou dans la bande. */
    private var appuiCle = -DOUBLE_APPUI
    private var appuiLigne = -DOUBLE_APPUI
    private var appuiFiche = -DOUBLE_APPUI

    private fun vientDe(appui: Long) = SystemClock.uptimeMillis() - appui < DOUBLE_APPUI

    /**
     * Vrai si la touche [code] reçoit le second appui d'un double appui, qui ne doit rien faire : la touche Coffre refermerait
     * le panneau à peine ouvert ; après une ligne du panneau, une lettre s'ajouterait à ce qui vient d'être écrit.
     */
    fun doubleAppui(code: Int): Boolean =
        if (code == KeyCode.COFFRE) vientDe(appuiCle).also { appuiCle = SystemClock.uptimeMillis() } else vientDe(appuiLigne)

    /** Faux : téléphone verrouillé, fenêtre du système, empreinte en cours ailleurs. Interroge Android : à demander en dernier. */
    private fun permis() = coffre.propose()

    private fun fiches(categorie: Categorie): List<Fiche> {
        val toutes = trousseau.fiches
        val appli = champ.appli
        if (toutes !== tri.toutes || appli != tri.appli) tri = Tri(toutes, appli)
        return tri.de(categorie)
    }

    // ---- le panneau

    /** La pastille touchée, sinon la catégorie qu'attend le champ, ou à défaut la première qui a des fiches. */
    var categorie: Categorie
        get() = champ.choisie
            ?: (listOf(champ.type.categorie) + Categorie.entries).firstOrNull { fiches(it).isNotEmpty() }
            ?: champ.type.categorie
        set(valeur) { champ.choisie = valeur }

    fun panneau(): Panneau {
        if (!permis()) return Panneau(emptyList(), "Le coffre ne s'ouvre pas dans ce champ.")
        return when (trousseau.etat.value) {
            is EtatCoffre.PasLu -> { // l'affaire d'un instant : le panneau sera refait
                trousseau.chargerPlusTard()
                Panneau(emptyList())
            }
            is EtatCoffre.Illisible -> Panneau(emptyList(), "Le coffre ne se lit pas.", bouton = true)
            is EtatCoffre.Lu -> {
                val fiches = fiches(categorie)
                if (fiches.isNotEmpty()) Panneau(fiches.map(::ligne))
                else Panneau(emptyList(), when (categorie) {
                    Categorie.MOT_DE_PASSE -> "Aucun mot de passe enregistré."
                    Categorie.CARTE -> "Aucune carte enregistrée."
                    Categorie.EMAIL -> "Aucun e-mail enregistré."
                }, bouton = true)
            }
        }
    }

    private fun ligne(fiche: Fiche): LigneCoffre {
        val detail = if (fiche.categorie == Categorie.CARTE && fiche.visible.isNotEmpty()) "•••• ${fiche.visible}" else fiche.visible
        val empreinte = if (fiche.categorie == Categorie.EMAIL) "" else "empreinte demandée"
        return LigneCoffre(fiche.id, fiche.nom, detail,
            listOf(fiche.nom, aVoixHaute(fiche), empreinte).filter { it.isNotEmpty() }.joinToString(", "))
    }

    /** Une ligne du panneau, que les touches viennent de remplacer sous le doigt. */
    fun ligneChoisie(ligne: LigneCoffre) {
        appuiLigne = SystemClock.uptimeMillis()
        choisir(ligne.fiche)
    }

    /** Une fiche touchée, dans le panneau ou dans la bande : ce qu'attend le champ s'écrit, après l'empreinte si c'est un secret. */
    private fun choisir(id: String) {
        if (vientDe(appuiFiche)) return
        appuiFiche = SystemClock.uptimeMillis()
        val fiche = trousseau.fiche(id) ?: return
        val cible = coffre.champActuel() ?: return
        val partie = champ.type.partiePour(fiche.categorie)
        when {
            partie == Partie.EMAIL -> if (coffre.saisir(fiche.visible, partie)) trousseau.noterUsage(id, cible.paquet)
            coffre.remplissage.dejaOuverte(id) -> ecrire(partie)
            permis() -> {
                demandee = partie // si la saisie automatique échoue, ce bouton est tout de suite sous le doigt
                ecrite = null
                demanderEmpreinte(coffre.remplissage.demander(id, partie, cible))
            }
        }
    }

    private fun ecrire(partie: Partie) {
        val avant = ecrite
        ecrite = partie // avant d'écrire : la bande est refaite pendant l'écriture
        if (!coffre.remplissage.saisirPartie(partie)) ecrite = avant
    }

    /** La fiche ouverte vient d'être écrite une première fois, par la saisie automatique ou par un bouton. */
    fun ficheEcrite(id: String, appli: String) {
        if (ecrite == null) ecrite = demandee
        trousseau.noterUsage(id, appli)
        clavier.redessinerBande()
    }

    fun fermerFiche() {
        appuiFiche = SystemClock.uptimeMillis() // une proposition vient peut-être sous le doigt
        coffre.remplissage.oublier()
    }

    // ---- la bande

    /** Ce que la bande doit montrer, la première réponse possible ; null : les mots habituels. */
    fun bande(logique: InputLogic, panneauOuvert: Boolean): ContenuBande? {
        if (panneauOuvert) return ContenuBande.Pastilles(if (permis()) categorie else null)
        coffre.suite?.let { return ContenuBande.APoursuivre(it.message, it.formes.map(::forme)) }
        val ici = champ
        if (ici.type == CODE_UNIQUE) return null
        val adresses = if (ici.veutUneAdresse) adresses(logique) else emptyList()
        if (!logique.motEnCoursDeFrappe()) {
            val parties = parties(ici.type)
            if (parties.isNotEmpty()) return ContenuBande.FicheOuverte(parties + adresses)
            val propositions = ici.propose?.let { propositions(it, ici.type, logique) }.orEmpty()
            if (propositions.isNotEmpty()) return ContenuBande.Propositions(propositions)
        }
        return if (adresses.isEmpty()) null else ContenuBande.Propositions(adresses)
    }

    /** Les adresses qui commencent comme ce qui est tapé avant le curseur. */
    private fun adresses(logique: InputLogic): List<Puce> {
        val debut = avantLeCurseur(logique).takeLastWhile { !it.isWhitespace() && it !in SEPARATEURS_ADRESSES }
        val puces = fiches(Categorie.EMAIL)
            .filter { it.visible.length > debut.length && it.visible.startsWith(debut, ignoreCase = true) }
            .distinctBy { it.visible.lowercase() } // la même adresse sous deux noms
            .map { Puce(Puce.Genre.ADRESSE, it.id, it.visible, "Écrire l'adresse ${it.visible}") }
        return if (puces.isEmpty() || !permis()) emptyList() else puces
    }

    /** Les parties de la fiche ouverte, celle qu'attend le champ en tête. */
    private fun parties(type: TypeDeChamp): List<Puce> {
        val disponibles = coffre.remplissage.partiesDisponibles()
        if (disponibles.isEmpty()) return emptyList()
        val tete = when (type) {
            // une page web ne dit pas ce qu'elle attend : la suite de ce qui vient d'être écrit
            NOMBRE, TEXTE, TELEPHONE, CODE_UNIQUE, AUCUN -> ecrite?.let { Partie.entries.getOrNull(it.ordinal + 1) } ?: demandee
            else -> type.partiePour(if (Partie.NUMERO in disponibles) Categorie.CARTE else Categorie.MOT_DE_PASSE)
        }
        val debut = tete?.ordinal ?: 0
        return (Partie.entries.drop(debut) + Partie.entries.take(debut)).filter { it in disponibles }.map {
            val role = when (it) {
                Partie.IDENTIFIANT -> "Identifiant"
                Partie.MOT_DE_PASSE -> "Mot de passe"
                Partie.NUMERO -> "Numéro"
                Partie.EXPIRATION -> "Expiration"
                Partie.CVC -> "CVC"
                Partie.TITULAIRE -> "Titulaire"
                Partie.EMAIL -> "E-mail"
            }
            val date = if (it == Partie.EXPIRATION) coffre.remplissage.dateAMontrer() else null
            Puce(Puce.Genre.PARTIE, it.name, if (date != null) "Expire $date" else role, "Écrire : $role")
        }
    }

    /** Avant toute frappe, les premières fiches du panneau : un appui, une empreinte, c'est écrit. */
    private fun propositions(categorie: Categorie, type: TypeDeChamp, logique: InputLogic): List<Puce> {
        val fiches = fiches(categorie)
        if (fiches.isEmpty() || avantLeCurseur(logique).isNotEmpty() || logique.mConnection.hasTextAfterCursor() || !permis())
            return emptyList()
        val genre = if (categorie == Categorie.CARTE) Puce.Genre.CARTE else Puce.Genre.MOT_DE_PASSE
        val quoi = when (type.partiePour(categorie)) {
            Partie.NUMERO -> "le numéro"
            Partie.EXPIRATION -> "la date d'expiration"
            Partie.CVC -> "le CVC"
            Partie.TITULAIRE -> "le nom du titulaire"
            else -> "le mot de passe"
        }
        val noms = fiches.groupingBy { it.nom }.eachCount()
        return fiches.take(PROPOSITIONS).map {
            val de = if (it.nom.firstOrNull()?.lowercaseChar() in VOYELLES) "d'" else "de "
            if (noms.getValue(it.nom) == 1 || it.visible.isEmpty()) Puce(genre, it.id, it.nom, "Écrire $quoi $de${it.nom}")
            else Puce(genre, it.id, "${it.nom}, ${it.visible}", "Écrire $quoi $de${it.nom}, ${aVoixHaute(it)}") // deux du même nom
        }
    }

    /** Une autre écriture de la date d'expiration, pour un champ qui n'a pas pris la première. */
    private fun forme(forme: String): Puce {
        val quoi = when {
            forme.length > 4 -> "le mois et l'année"
            forme.length == 4 -> "l'année en quatre chiffres"
            coffre.remplissage.dateAMontrer()?.startsWith(forme) == true -> "le mois"
            else -> "l'année en deux chiffres"
        }
        return Puce(Puce.Genre.FORME, forme, forme, "Écrire $quoi")
    }

    fun puceChoisie(puce: Puce) {
        when (puce.genre) {
            Puce.Genre.PARTIE -> ecrire(Partie.valueOf(puce.cle))
            Puce.Genre.FORME -> coffre.saisirForme(puce.cle)
            else -> choisir(puce.cle)
        }
    }

    private fun avantLeCurseur(logique: InputLogic) = logique.mConnection.getTextBeforeCursor(128, 0)?.toString().orEmpty()

    /** Ce qui se voit d'une fiche ; les quatre chiffres d'une carte se disent un par un. */
    private fun aVoixHaute(fiche: Fiche) =
        if (fiche.categorie != Categorie.CARTE || fiche.visible.isEmpty()) fiche.visible
        else "se termine par ${fiche.visible.toList().joinToString(" ")}"

    private companion object {
        const val PROPOSITIONS = 5
        const val DOUBLE_APPUI = 400L
        const val SEPARATEURS_ADRESSES = ",;<>()\""
        val VOYELLES = "aàâäeéèêëiîïoôöuùûü".toSet()
    }
}

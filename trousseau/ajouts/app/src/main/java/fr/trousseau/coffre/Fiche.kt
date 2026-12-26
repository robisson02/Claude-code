// SPDX-License-Identifier: GPL-3.0-only
//
// Ce que contient le coffre : des fiches (mot de passe, carte ou e-mail), chacune avec son nom.

package fr.trousseau.coffre

import java.text.Collator
import java.util.Locale
import kotlinx.serialization.Serializable

/**
 * Une information d'une fiche. [secrete] : le clavier l'écrit sans jamais l'apprendre ni la corriger.
 * Les noms sont écrits dans les fichiers (coffre, sauvegardes) : ne pas les changer.
 */
@Serializable
enum class Partie(val secrete: Boolean) {
    IDENTIFIANT(false), MOT_DE_PASSE(true), NUMERO(true), EXPIRATION(true), CVC(true), TITULAIRE(false), EMAIL(false)
}

/** Noms écrits dans les fichiers, eux aussi. */
@Serializable
enum class Categorie { MOT_DE_PASSE, CARTE, EMAIL }

/**
 * Une fiche telle qu'elle est rangée : ce qui se voit sans empreinte, et le reste, toujours scellé.
 * [visible] : identifiant, quatre derniers chiffres de la carte, ou adresse e-mail.
 */
data class Fiche(
    val id: String,
    val categorie: Categorie,
    val nom: String,
    val visible: String,
    /** Le mot de passe ou la carte, chiffré (voir Enveloppe) ; null pour un e-mail, qui n'a rien de secret, ou si [aCompleter]. */
    val scelle: ByteArray?,
    val modifiee: Long,
    /** Dernière saisie par le clavier, et les applis où elle a eu lieu, la plus récente d'abord. */
    val utilisee: Long = 0,
    val applis: List<String> = emptyList(),
) {
    /** Son secret a été perdu avec la clé du téléphone : il reste le nom et ce qui se voyait, le reste est à saisir de nouveau. */
    val aCompleter get() = scelle == null && categorie != Categorie.EMAIL

    override fun equals(other: Any?) = other is Fiche && id == other.id && categorie == other.categorie && nom == other.nom &&
        visible == other.visible && scelle.contentEquals(other.scelle) && modifiee == other.modifiee &&
        utilisee == other.utilisee && applis == other.applis
    override fun hashCode() = id.hashCode()
    override fun toString() = "Fiche($id)" // ni nom ni identifiant dans un journal
}

/** Une fiche en clair. N'existe que le temps d'un écran, d'une saisie ou d'une sauvegarde. */
class Contenu(val categorie: Categorie, val nom: String, val parties: Map<Partie, String>) {
    val visible get() = when (categorie) {
        Categorie.MOT_DE_PASSE -> parties[Partie.IDENTIFIANT].orEmpty()
        Categorie.CARTE -> Carte.fin(parties[Partie.NUMERO].orEmpty())
        Categorie.EMAIL -> parties[Partie.EMAIL].orEmpty()
    }

    /** Ce qui doit être chiffré : tout, sauf ce que [visible] montre déjà en entier. */
    internal val aSceller get() = when (categorie) {
        Categorie.MOT_DE_PASSE -> parties - Partie.IDENTIFIANT
        Categorie.CARTE -> parties
        Categorie.EMAIL -> emptyMap()
    }

    /** Sur une ligne, sans espaces autour, numéros sans séparateurs, date en MM/AAAA, rien de vide. Le mot de passe, lui, reste tel quel. */
    fun propre() = Contenu(categorie, uneLigne(nom), parties.mapValues { (partie, valeur) ->
        when (partie) {
            Partie.MOT_DE_PASSE -> valeur
            Partie.NUMERO, Partie.CVC -> Carte.chiffres(valeur)
            Partie.EXPIRATION -> Carte.expiration(valeur) ?: uneLigne(valeur)
            else -> uneLigne(valeur)
        }
    }.filterValues { it.isNotEmpty() })

    override fun equals(other: Any?) =
        other is Contenu && categorie == other.categorie && nom == other.nom && parties == other.parties
    override fun hashCode() = 31 * nom.hashCode() + parties.hashCode()
    override fun toString() = "Contenu($categorie)" // jamais de valeur dans un journal

    private companion object {
        const val LIGNE_MAX = 1_000
        /** Ce qui retourne le sens du texte, et les moitiés d'emoji. */
        val aRetirer = Regex("[\\u061C\\u200E\\u200F\\u202A-\\u202E\\u2066-\\u2069\\p{Cs}]")
        val coupures = Regex("[\\p{Cc}\\u2028\\u2029]")

        /** Une sauvegarde peut venir de n'importe où : ni texte à l'envers, ni saut de ligne, ni longueur qui figerait la liste. */
        fun uneLigne(s: String) = s.take(LIGNE_MAX).replace(aRetirer, "").replace(coupures, " ").trim()
    }
}

private val ordreDesNoms: Collator get() = Collator.getInstance(Locale.FRENCH).apply { strength = Collator.PRIMARY }

/** Pour l'appli : par ordre alphabétique, sans tenir compte des accents ni des majuscules. */
fun List<Fiche>.parNom(): List<Fiche> = ordreDesNoms.let { ordre -> sortedWith { a, b -> ordre.compare(a.nom, b.nom) } }

/** Combien de fiches récentes viennent avant les autres, qui sont par ordre alphabétique. */
const val RECENTES = 3

/**
 * Pour le clavier, les fiches d'une catégorie : d'abord les plus récentes (déjà écrites dans cette [appli], puis les
 * dernières utilisées ou ajoutées), ensuite toutes les autres de A à Z. Celles à compléter n'ont rien à écrire.
 */
fun List<Fiche>.pour(appli: String?): List<Fiche> {
    val parNom = filterNot { it.aCompleter }.parNom()
    val recentes = parNom.sortedWith(compareByDescending<Fiche> { appli in it.applis }.thenByDescending { maxOf(it.utilisee, it.modifiee) })
        .take(RECENTES)
    return recentes + (parNom - recentes.toSet())
}

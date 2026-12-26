// SPDX-License-Identifier: GPL-3.0-only

package fr.trousseau.clavier

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import fr.trousseau.coffre.Carte
import fr.trousseau.coffre.Categorie
import fr.trousseau.coffre.Contenu
import fr.trousseau.coffre.Generateur
import fr.trousseau.coffre.Partie

/** Les lignes d'une fiche, dans l'ordre de l'écran. [partie] nulle : le nom de la fiche. */
enum class Ligne(val partie: Partie?, val repere: String, val titre: String, val copier: String = "") {
    NOM(null, "nom", "Nom"),
    IDENTIFIANT(Partie.IDENTIFIANT, "identifiant", "Identifiant ou e-mail", "Copier l'identifiant"),
    MOT_DE_PASSE(Partie.MOT_DE_PASSE, "motdepasse", "Mot de passe", "Copier le mot de passe"),
    NUMERO(Partie.NUMERO, "numero", "Numéro", "Copier le numéro"),
    EXPIRATION(Partie.EXPIRATION, "expiration", "Expiration", "Copier la date"),
    CODE(Partie.CVC, "cvc", "Code au dos", "Copier le code"),
    TITULAIRE(Partie.TITULAIRE, "titulaire", "Titulaire", "Copier le titulaire"),
    ADRESSE(Partie.EMAIL, "adresse", "Adresse e-mail", "Copier l'adresse");

    companion object {
        fun de(categorie: Categorie) = when (categorie) {
            Categorie.MOT_DE_PASSE -> listOf(NOM, IDENTIFIANT, MOT_DE_PASSE)
            Categorie.CARTE -> listOf(NOM, NUMERO, EXPIRATION, CODE, TITULAIRE)
            Categorie.EMAIL -> listOf(NOM, ADRESSE)
        }
    }
}

/**
 * Une fiche en train d'être écrite. [id] nul : elle est neuve. [depart] : ce qu'elle contenait.
 * [finConnue] : les derniers chiffres d'une carte dont le numéro est à écrire de nouveau.
 * Reste dans la mémoire du processus, jamais dans l'état que l'activité enregistre.
 */
class Brouillon(val id: String?, depart: Contenu, val aCompleter: Boolean = false, val finConnue: String = "") {
    val categorie = depart.categorie
    val lignes = Ligne.de(categorie)
    private val valeurs = mutableStateMapOf<Ligne, String>()
    /** Les lignes trouvées fausses par [verifier] : leur message disparaît dès qu'elles sont justes. */
    private var enErreur by mutableStateOf(emptySet<Ligne>())

    /** Un mot de passe tiré au hasard, dont la personne règle la longueur. Nul dès qu'elle le retouche elle-même. */
    class Tirage(val longueur: Int, val symboles: Boolean)
    var tirage by mutableStateOf<Tirage?>(null)
        private set

    /** Où est le curseur : d'abord dans la première ligne à remplir. Il y revient si l'écran est refait (mode sombre, taille des caractères). */
    var ligneActive: Ligne? = null

    init {
        val propre = depart.propre()
        for (ligne in lignes) {
            val valeur = if (ligne == Ligne.NOM) propre.nom else propre.parties[ligne.partie] ?: continue
            valeurs[ligne] = if (ligne == Ligne.EXPIRATION) Carte.expiration(valeur)?.let(::dateCourte) ?: Carte.chiffres(valeur) else valeur
        }
        ligneActive = premierManque
    }
    private val initial = contenu
    val modifie get() = contenu != initial

    fun valeur(ligne: Ligne) = valeurs[ligne].orEmpty()

    fun ecrire(ligne: Ligne, texte: String) {
        if (ligne == Ligne.MOT_DE_PASSE) tirage = null
        valeurs[ligne] = texte
    }

    fun proposer(longueur: Int = Generateur.LONGUEUR_HABITUELLE, symboles: Boolean = true) {
        valeurs[Ligne.MOT_DE_PASSE] = Generateur.motDePasse(longueur, symboles)
        tirage = Tirage(longueur, symboles)
        ligneActive = null
    }

    val nom get() = valeur(Ligne.NOM).trim()
    val contenu get() = Contenu(categorie, nom, lignes.mapNotNull { l -> l.partie?.let { it to valeur(l) } }.toMap()).propre()

    private fun manque(ligne: Ligne): String? = when (ligne) {
        Ligne.NOM -> "Donnez un nom à cette fiche.".takeIf { nom.isEmpty() }
        Ligne.MOT_DE_PASSE -> "Écrivez le mot de passe.".takeIf { valeur(ligne).isBlank() }
        Ligne.NUMERO -> "Écrivez le numéro de la carte.".takeIf { valeur(ligne).isEmpty() }
        Ligne.ADRESSE -> "Écrivez l'adresse.".takeIf { valeur(ligne).isBlank() }
        Ligne.EXPIRATION -> "Écrivez la date comme sur la carte : 05/31."
            .takeIf { valeur(ligne).isNotEmpty() && Carte.expiration(valeur(ligne)) == null }
        else -> null
    }

    /** La première ligne à remplir, s'il en manque une. */
    val premierManque get() = lignes.firstOrNull { manque(it) != null }

    fun verifier(): Boolean {
        enErreur = lignes.filterTo(HashSet()) { manque(it) != null }
        return enErreur.isEmpty()
    }

    fun erreur(ligne: Ligne) = if (ligne in enErreur) manque(ligne) else null

    /** La ligne qui semble contenir une faute de frappe, sans qu'on puisse en être sûr. Une fois confirmée, on n'en parle plus. */
    val doute: Ligne? get() = when (categorie) {
        Categorie.MOT_DE_PASSE -> null
        Categorie.CARTE -> Ligne.NUMERO.takeIf { !Carte.plausible(valeur(it)) }
        Categorie.EMAIL -> Ligne.ADRESSE.takeIf { !ADRESSE_HABITUELLE.matches(valeur(it).trim()) }
    }?.takeIf { contenu.parties[it.partie] != initial.parties[it.partie] }
}

private val ADRESSE_HABITUELLE = Regex("[^\\s@]+@[^\\s@.]+(\\.[^\\s@.]+)+")

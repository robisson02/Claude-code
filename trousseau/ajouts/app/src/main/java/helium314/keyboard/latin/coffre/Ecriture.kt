// SPDX-License-Identifier: GPL-3.0-only
package helium314.keyboard.latin.coffre

import fr.trousseau.coffre.Partie

/** Le champ où l'on écrit ; le clavier le fournit, les tests le simulent. */
interface ChampOuvert {
    /** La sélection, ou le curseur, va de [debut] à [fin]. */
    class Contenu(val texte: String, val debut: Int, val fin: Int)

    /** Interroge l'appli ; null si elle ne dit pas ce que contient le champ. */
    fun lire(): Contenu?
    /** Efface des deux côtés de la sélection ; un nombre trop grand est ramené à la longueur du texte. */
    fun effacer(avant: Int, apres: Int): Boolean
    /** D'un seul bloc, jamais suivi de « Suivant » ou de « OK ». [seul] : le champ ne contient alors rien d'autre. */
    fun ecrire(texte: String, seul: Boolean): Boolean
    /** Faux dès que la page passe à un autre champ, que la personne tape, ou que l'on n'a plus le droit d'écrire. */
    fun encoreLeMeme(): Boolean
    /** Faux si la connexion est morte : Android en donne parfois une telle un instant, et ce qu'on y écrit est perdu sans erreur. */
    fun repond(): Boolean
    fun plusTard(delai: Long, action: () -> Unit)
}

/** La date d'une carte, « 05/2031 », et ses autres écritures. */
class Echeance private constructor(private val mois: String, private val annee: String) {
    enum class Avis { PRISE, MOIS_SEUL, ANNEE_LONGUE, AUTRE_FORME }

    private val an = annee.takeLast(2)

    /** Dans l'ordre des essais : la première convient à neuf champs sur dix. */
    val formes = listOf("$mois/$an", mois + an, "$mois/$annee")

    /** Aucune ne va : la personne choisit d'après ce que montre la page. */
    val autresFormes get() = Suite("Vérifiez la date : ce champ attend une autre forme.", listOf("$mois/$annee", mois, an, annee), this)

    /** Pour le champ qui suit celui du mois. */
    val anneeSeule get() = Suite(null, listOf(annee, an), this)

    /** Ce que le champ a fait de [forme], d'après le texte [lu] ensuite. */
    fun avis(lu: String, forme: String): Avis {
        val chiffres = lu.filter { it in '0'..'9' }
        return when {
            estMasque(lu) -> if (lu.length == forme.length) Avis.PRISE else Avis.AUTRE_FORME
            chiffres == mois && lu.trim().length <= 2 -> Avis.MOIS_SEUL
            lu.count { it == '/' } > 1 -> Avis.AUTRE_FORME // « 05//31 » : le champ met lui-même la barre
            // « 05/31yy », « 05/31__ », « 05/31  » : il reste des cases à remplir.
            chiffres == mois + an && (lu.endsWith(' ') || lu.any { it == '_' || it.isLetter() }) -> Avis.ANNEE_LONGUE
            chiffres == mois + an || chiffres == mois + annee || chiffres == forme -> Avis.PRISE
            else -> Avis.AUTRE_FORME
        }
    }

    companion object {
        fun de(valeur: CharSequence): Echeance? = valeur.toString().takeIf { Regex("\\d\\d/\\d{4}").matches(it) }
            ?.let { Echeance(it.take(2), it.takeLast(4)) }
    }
}

/** Un champ masqué se relit en points dans certains navigateurs. */
private fun estMasque(lu: String) = lu.isNotEmpty() && lu.all { it == '•' }

/**
 * Écrit une valeur dans un champ : effacer ce qu'elle remplace, écrire d'un bloc, relire, et pour une date essayer une
 * autre forme. Règle mesurée sur 169 champs de pages web et 7 formulaires de paiement.
 */
class Ecriture(
    private val champ: ChampOuvert,
    private val partie: Partie,
    /** Essayées dans l'ordre, tant que le champ n'en prend aucune. */
    private val formes: List<String>,
    private val echeance: Echeance?,
    /** Reçoit ce qu'il faut proposer dans ce champ, puis dans le suivant. Pas appelé si la page change de champ avant. */
    private val fini: (ici: Suite?, ensuite: Suite?) -> Unit,
) {
    private var reecrite = false

    /** [contenu] : ce que le champ contient ; null si l'appli ne le dit pas, et alors rien n'est effacé ni relu. */
    fun commencer(contenu: ChampOuvert.Contenu?, remplacement: Remplacement): Boolean {
        if (contenu == null) return ecrire(0, seul = false)
        val (avant, apres) = remplacement.aEffacer(contenu.texte, contenu.debut, contenu.fin, formes[0])
        val seul = avant == contenu.debut && apres == contenu.texte.length - contenu.fin
        if (avant + apres == 0) return ecrire(0, seul)
        return effacerPuis(avant, apres) { ecrire(0, seul) }
    }

    /** Des formulaires web perdent des chiffres si l'on écrit aussitôt après avoir effacé. */
    private fun effacerPuis(avant: Int, apres: Int, action: () -> Unit): Boolean {
        if (!champ.effacer(avant, apres)) return false
        quandIlRepond(PAUSE_APRES_EFFACEMENT, Remplissage.ESSAIS_MAX, action)
        return true
    }

    private fun quandIlRepond(delai: Long, essais: Int, action: () -> Unit): Unit = champ.plusTard(delai) {
        if (!champ.encoreLeMeme()) return@plusTard
        if (champ.repond()) action()
        else if (essais > 1) quandIlRepond(Remplissage.DELAI_STABLE, essais - 1, action)
    }

    private fun ecrire(essai: Int, seul: Boolean): Boolean {
        if (!champ.ecrire(formes[essai], seul)) return false
        // Dans un message, on écrit une seule fois : un nouvel essai mettrait la valeur en double.
        if (seul && (echeance != null || partie == Partie.MOT_DE_PASSE))
            champ.plusTard(PAUSE_AVANT_RELECTURE) { if (champ.encoreLeMeme()) relire(essai) }
        else fini(null, null)
        return true
    }

    private fun relire(essai: Int) {
        val lu = champ.lire()?.texte ?: return fini(null, null) // l'appli ne dit plus rien : ne rien affirmer
        if (lu.isEmpty() && !reecrite) { // perdue en route, ou refusée en bloc
            reecrite = true
            return remplacer(lu, essai, essai)
        }
        if (echeance == null) return fini(siCoupe(lu), null)
        val suivant = when (echeance.avis(lu, formes[essai])) {
            Echeance.Avis.PRISE -> return fini(null, null)
            Echeance.Avis.MOIS_SEUL -> return fini(null, echeance.anneeSeule)
            Echeance.Avis.ANNEE_LONGUE -> formes.lastIndex
            Echeance.Avis.AUTRE_FORME -> essai + 1
        }
        if (suivant !in essai + 1..formes.lastIndex) return fini(echeance.autresFormes, null)
        remplacer(lu, essai, suivant)
    }

    private fun remplacer(lu: String, essai: Int, suivant: Int) {
        // Une appli qui cache son texte le dit vide : la valeur, si elle y est, est effacée quand même.
        effacerPuis(maxOf(lu.length, formes[essai].length), lu.length) {
            val reste = champ.lire()?.texte
            // Un champ qui ne s'efface pas garderait les deux formes à la suite.
            if (reste == null || lu.isNotEmpty() && reste.startsWith(lu)) fini(echeance?.autresFormes, null)
            else ecrire(suivant, seul = true)
        }
    }

    /** Certaines pages coupent un mot de passe trop long sans rien dire : la personne ne pourrait plus se connecter. */
    private fun siCoupe(lu: String): Suite? {
        val valeur = formes[0]
        val coupe = if (estMasque(lu)) lu.length < valeur.codePointCount(0, valeur.length)
            else lu.isNotEmpty() && lu.length < valeur.length && valeur.startsWith(lu)
        return if (coupe) Suite("Ce champ n'accepte que ${lu.length} caractères : le mot de passe est incomplet.") else null
    }

    private companion object {
        const val PAUSE_APRES_EFFACEMENT = 50L
        const val PAUSE_AVANT_RELECTURE = 150L
    }
}

// SPDX-License-Identifier: GPL-3.0-only
package helium314.keyboard.latin.coffre

import fr.trousseau.coffre.Partie
import java.security.SecureRandom

/** Le premier sert à écrire au bon moment, le second à tout oublier une minute après l'empreinte. */
enum class Minuteur { SAISIE, OUBLI }

/** Ce dont le remplissage a besoin ; le clavier le fournit, les tests le simulent. */
interface Hote {
    /** Millisecondes depuis le démarrage, veille comprise (SystemClock.elapsedRealtime). */
    fun maintenant(): Long
    /** Exécute [action] dans [delai] ms, à la place de celle déjà prévue pour ce [minuteur]. */
    fun programmer(minuteur: Minuteur, delai: Long, action: () -> Unit)
    fun annuler(minuteur: Minuteur)
    fun champActuel(): ChampCible?
    fun clavierVisible(): Boolean
    /** requestShowSelf(0) */
    fun afficherClavier()
    /** Vrai si l'appli répond encore par la connexion actuelle. */
    fun connexionVivante(): Boolean
    /** [ecrite] est appelé quand la valeur est dans le champ, une fois ou plus. */
    fun saisir(valeur: CharSequence, partie: Partie, ecrite: () -> Unit = {}): Boolean
    /** Les boutons de la barre sont à refaire. */
    fun partiesChangees()
    /** Plus rien de la fiche ouverte ne doit rester, à l'écran ou en attente. */
    fun sessionFinie()
    /** Pour montrer d'abord, la fois suivante, la fiche qui a servi dans cette appli. */
    val ficheEcrite: (fiche: String, appli: String) -> Unit
}

/**
 * Remplissage en attente : du choix d'une fiche dans le panneau jusqu'à la valeur écrite dans le champ.
 * Tout se passe sur le fil principal, rien n'est écrit sur le disque.
 */
class Remplissage(private val hote: Hote) {
    sealed interface Etat {
        data object Repos : Etat

        /** L'empreinte est demandée, rien n'est encore déchiffré. */
        class Empreinte(val jeton: Long, val cible: ChampCible, val fiche: String, val partie: Partie, val fin: Long) : Etat

        /** On attend le retour du champ, pour y écrire [valeur] ou, après une annulation, pour rouvrir le clavier. */
        class Retour(val cible: ChampCible, val valeur: CharSequence?, val partie: Partie, val fin: Long) : Etat {
            var clavierDemande = false
            var essais = 0
        }
    }

    /** Après l'empreinte, les parties de la même fiche restent disponibles un moment, dans la même appli seulement. */
    private class Session(val fiche: String, val appli: ChampCible, val parties: Map<Partie, CharSequence>, val fin: Long) {
        var ecrite = false
    }

    var etat: Etat = Etat.Repos
        private set
    private var session: Session? = null

    /** Renvoie le jeton à passer à l'activité d'empreinte. Une nouvelle demande remplace la précédente. */
    fun demander(fiche: String, partie: Partie, cible: ChampCible): Long {
        oublier()
        val jeton = SecureRandom().nextLong()
        etat = Etat.Empreinte(jeton, cible, fiche, partie, hote.maintenant() + ATTENTE_EMPREINTE)
        return jeton
    }

    /** Faux dans les autres fenêtres pendant l'empreinte : le code du téléphone s'y tape peut-être avec ce clavier. */
    fun proposeDans(champ: ChampCible): Boolean {
        val demande = etat as? Etat.Empreinte ?: return true
        return hote.maintenant() >= demande.fin || champ.memeAppli(demande.cible)
    }

    /** Pour l'activité : la demande à satisfaire, ou null si elle n'existe plus (l'activité doit alors se fermer). */
    fun demandeEnCours(jeton: Long): Etat.Empreinte? =
        (etat as? Etat.Empreinte)?.takeIf { it.jeton == jeton && hote.maintenant() < it.fin }

    /** Empreinte acceptée et fiche déchiffrée. À appeler avant finish() dans l'activité. */
    fun reussi(jeton: Long, parties: Map<Partie, CharSequence>) {
        val demande = demandeEnCours(jeton) ?: return
        val maintenant = hote.maintenant()
        session = Session(demande.fiche, demande.cible, parties, maintenant + DUREE_SESSION)
        etat = Etat.Retour(demande.cible, parties[demande.partie], demande.partie, maintenant + SAISIE_AUTOMATIQUE)
        hote.programmer(Minuteur.OUBLI, DUREE_SESSION) { oublier() }
        hote.partiesChangees()
        examiner(DELAI_FERMETURE) // si aucun démarrage n'est signalé au retour
    }

    /** Annulation, échec définitif ou erreur : rien n'est écrit, mais le clavier revient. */
    fun abandonne(jeton: Long) {
        val demande = (etat as? Etat.Empreinte)?.takeIf { it.jeton == jeton } ?: return
        oublier()
        etat = Etat.Retour(demande.cible, null, demande.partie, hote.maintenant() + RETOUR_CLAVIER)
        examiner(DELAI_FERMETURE)
    }

    /** À appeler à la fin de onStartInput et à la fin de onStartInputView. */
    fun champDemarre() = examiner()

    /** Téléphone verrouillé, écran éteint, clavier détruit, bouton Fermer… */
    fun oublier() {
        hote.annuler(Minuteur.SAISIE)
        hote.annuler(Minuteur.OUBLI)
        etat = Etat.Repos
        if (session == null) return
        session = null
        hote.sessionFinie()
    }

    /** Cette fiche vient d'être corrigée ou supprimée dans l'appli : les boutons écriraient ce qu'elle contenait avant. */
    fun fermer(fiche: String) {
        if (session?.fiche == fiche) oublier()
    }

    /** Vrai si cette fiche a été ouverte il y a moins d'une minute : pas besoin d'une nouvelle empreinte. */
    fun dejaOuverte(fiche: String) = sessionIci()?.fiche == fiche

    /** Les parties à proposer dans la barre pour le champ actuel. */
    fun partiesDisponibles(): Set<Partie> = sessionIci()?.parties?.filterValues { it.isNotEmpty() }?.keys.orEmpty()

    /**
     * La date de la carte ouverte, « 05/31 », pour l'écrire sur son bouton : les listes déroulantes d'une page n'ouvrent
     * jamais le clavier, il faut pouvoir la lire. La seule valeur du coffre que la bande montre.
     */
    fun dateAMontrer(): String? = sessionIci()?.parties?.get(Partie.EXPIRATION)?.toString()
        ?.takeIf { it.length == 7 }?.let { it.take(3) + it.takeLast(2) }

    /** Appui sur un bouton de la barre : la personne voit le champ, l'appli suffit donc à autoriser la saisie. */
    fun saisirPartie(partie: Partie): Boolean {
        val valeur = sessionIci()?.parties?.get(partie) ?: return false
        if (etat is Etat.Retour) { // un appui remplace la saisie automatique
            hote.annuler(Minuteur.SAISIE)
            etat = Etat.Repos
        }
        return ecrire(valeur, partie)
    }

    private fun ecrire(valeur: CharSequence, partie: Partie): Boolean {
        val s = session ?: return false
        return hote.saisir(valeur, partie) {
            if (!s.ecrite) hote.ficheEcrite(s.fiche, s.appli.paquet)
            s.ecrite = true
        }
    }

    private fun sessionIci(): Session? {
        val s = session ?: return null
        if (hote.maintenant() >= s.fin) return null // le minuteur s'arrête pendant la veille, pas l'horloge
        val champ = hote.champActuel() ?: return null
        return s.takeIf { champ.editable && champ.memeAppli(it.appli) }
    }

    private fun examiner(delai: Long = DELAI_STABLE) {
        val retour = etat as? Etat.Retour ?: return
        hote.annuler(Minuteur.SAISIE)
        if (hote.maintenant() >= retour.fin) {
            etat = Etat.Repos // la barre propose encore la valeur
            return
        }
        // Notre fenêtre, celle du système, une autre appli, un autre champ, ou une page web qui n'a pas encore
        // retrouvé le sien (certains navigateurs ne le retrouvent qu'au toucher) : on n'écrit pas, on attend.
        if (hote.champActuel() != retour.cible) return
        // Plusieurs démarrages peuvent se suivre : on attend que le dernier se stabilise.
        hote.programmer(Minuteur.SAISIE, delai) { terminer(retour) }
    }

    private fun terminer(retour: Etat.Retour) {
        if (etat !== retour || hote.maintenant() >= retour.fin || hote.champActuel() != retour.cible) return
        if (!hote.clavierVisible() && !retour.clavierDemande) {
            // Chrome, Android 11 à 13 et certaines fenêtres ne ramènent pas le clavier.
            // Son arrivée rappelle champDemarre(), et la valeur est écrite clavier ouvert.
            retour.clavierDemande = true
            hote.programmer(Minuteur.SAISIE, ATTENTE_CLAVIER) { terminer(retour) }
            hote.afficherClavier()
            return
        }
        if (retour.valeur.isNullOrEmpty()) {
            etat = Etat.Repos
            return
        }
        val debut = hote.maintenant()
        if (!hote.connexionVivante()) {
            // La connexion n'est pas prête, ou l'appli ne donne jamais son texte : il reste le bouton dans la barre.
            val lente = hote.maintenant() - debut > REPONSE_LENTE
            if (!lente && ++retour.essais < ESSAIS_MAX) hote.programmer(Minuteur.SAISIE, DELAI_STABLE) { terminer(retour) }
            else etat = Etat.Repos
            return
        }
        etat = Etat.Repos // avant d'écrire : jamais deux fois
        ecrire(retour.valeur, retour.partie)
    }

    companion object {
        /** Le code du téléphone peut remplacer l'empreinte : il faut le temps de le taper. */
        const val ATTENTE_EMPREINTE = 90_000L
        const val SAISIE_AUTOMATIQUE = 15_000L
        const val DUREE_SESSION = 60_000L
        const val RETOUR_CLAVIER = 3_000L
        const val DELAI_STABLE = 100L
        /** Notre activité se referme encore quand elle donne le résultat. */
        const val DELAI_FERMETURE = 700L
        const val ATTENTE_CLAVIER = 700L
        const val ESSAIS_MAX = 3
        /** Une appli qui ne répond pas bloque le clavier deux secondes à chaque essai : on n'insiste pas. */
        const val REPONSE_LENTE = 1_000L
    }
}

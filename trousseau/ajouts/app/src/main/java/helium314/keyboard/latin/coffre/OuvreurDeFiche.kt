// SPDX-License-Identifier: GPL-3.0-only

package helium314.keyboard.latin.coffre

import android.content.Context
import android.os.Handler
import android.os.Looper
import fr.trousseau.coffre.Demande
import fr.trousseau.coffre.EmpreinteActivity
import fr.trousseau.coffre.EtatCle
import fr.trousseau.coffre.Partie
import java.util.concurrent.Executors

/**
 * Du jeton de [Remplissage.demander] à la fiche ouverte : c'est le « demanderEmpreinte » de SourceTrousseau.
 * Tout se passe sur le fil principal, sauf [preparer].
 */
class OuvreurDeFiche(
    private val clavier: Context,
    private val remplissage: Remplissage,
    /** { cleCoffre.preparer(coffreVide = false) } : le clavier ne crée jamais le coffre. */
    private val preparer: () -> EtatCle,
    /** Nom d'une fiche, visible sans empreinte. */
    private val nom: (fiche: String) -> String?,
    /** Déchiffre une fiche avec la clé du coffre, sans garder celle-ci ; lève une erreur si la fiche est abîmée. */
    private val ouvrir: (fiche: String, cleDuCoffre: ByteArray) -> Map<Partie, CharSequence>,
) {
    private val fil = Handler(Looper.getMainLooper())
    private val travail = Executors.newSingleThreadExecutor()

    fun demander(jeton: Long) = travail.execute {
        val etat = try { preparer() } catch (e: Exception) { EtatCle.Panne(e) }
        fil.post { lancer(jeton, etat) }
    }

    private fun lancer(jeton: Long, etat: EtatCle) {
        val fiche = remplissage.demandeEnCours(jeton)?.fiche ?: return // écran éteint ou autre fiche touchée entre-temps
        EmpreinteActivity.lancer(clavier, Demande("Trousseau", nom(fiche), etat,
            faire = { cle ->
                // Écran éteint pendant la demande : rien n'est déchiffré.
                if (remplissage.demandeEnCours(jeton) != null) remplissage.reussi(jeton, ouvrir(fiche, cle))
            },
            sinon = { remplissage.abandonne(jeton) },
        ))
    }

    /** À appeler quand le clavier est détruit. */
    fun arreter() = travail.shutdown()
}

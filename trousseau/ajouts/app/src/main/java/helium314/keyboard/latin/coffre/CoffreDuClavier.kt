// SPDX-License-Identifier: GPL-3.0-only

package helium314.keyboard.latin.coffre

import fr.trousseau.coffre.Coffre
import fr.trousseau.coffre.Fiche
import helium314.keyboard.latin.LatinIME
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.cancel
import kotlinx.coroutines.flow.drop
import kotlinx.coroutines.launch

/** Relie le panneau et la bande au coffre. Créé avec le clavier, après CoffreClavier.demarrer(). */
class CoffreDuClavier(clavier: LatinIME) {
    private val coffre = Coffre.de(clavier)
    /** La dernière fiche ouverte, telle qu'elle était à ce moment-là. */
    private var ouverte: Fiche? = null
    private val ouvreur = OuvreurDeFiche(clavier, clavier.mCoffre.remplissage,
        preparer = { coffre.preparerCle(creer = false) }, // le clavier ne crée jamais la clé
        nom = { fiche -> coffre.fiche(fiche)?.nom },
        ouvrir = { fiche, cle ->
            ouverte = coffre.fiche(fiche)
            coffre.ouvrir(cle, fiche).parties
        })
    private val ecoute = CoroutineScope(Dispatchers.Main.immediate)

    /** Pour LatinIME.mSourceCoffre. */
    val source = SourceTrousseau(clavier, coffre, ouvreur::demander)

    init {
        clavier.mCoffre.ficheEcrite = source::ficheEcrite
        ecoute.launch {
            coffre.etat.drop(1).collect { // enfin lu, ou changé dans l'appli
                ouverte?.let { if (coffre.fiche(it.id)?.modifiee != it.modifiee) clavier.mCoffre.remplissage.fermer(it.id) }
                clavier.coffreChange()
            }
        }
    }

    fun arreter() {
        ecoute.cancel()
        ouvreur.arreter()
    }
}

// SPDX-License-Identifier: GPL-3.0-only

package fr.trousseau.clavier

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.launch

/**
 * Un travail à la fois. Il se lance sur le fil principal ; ce qui est long s'y fait dans un withContext.
 * [attente] : ce que l'écran dit pendant ce temps. Tant qu'il n'est pas nul, les boutons sont éteints.
 */
internal class Travail(private val portee: CoroutineScope) {
    var attente by mutableStateOf<String?>(null)
        private set
    private var tour = 0
    private var tache: Job? = null

    fun lancer(texte: String, quoi: suspend () -> Unit) {
        if (attente != null) return
        attente = texte
        val moi = ++tour
        tache = portee.launch { try { quoi() } finally { if (moi == tour) attente = null } }
    }

    /** Ce qui est déjà parti sur un autre fil ira au bout, sans plus rien changer à l'écran. */
    fun annuler() {
        tour++
        tache?.cancel()
        attente = null
    }
}

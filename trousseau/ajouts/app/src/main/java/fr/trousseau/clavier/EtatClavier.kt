// SPDX-License-Identifier: GPL-3.0-only
package fr.trousseau.clavier

import android.content.Context
import android.content.Intent
import android.database.ContentObserver
import android.os.Handler
import android.os.Looper
import android.provider.Settings
import android.view.inputmethod.InputMethodManager
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.platform.LocalContext
import androidx.lifecycle.compose.LifecycleResumeEffect
import helium314.keyboard.latin.utils.UncachedInputMethodManagerUtils

/** Où en est le téléphone : le clavier Trousseau est-il autorisé dans Android, puis choisi ? */
enum class EtatClavier { A_ACTIVER, A_CHOISIR, PRET }

fun etatClavier(contexte: Context): EtatClavier {
    val imm = contexte.getSystemService(InputMethodManager::class.java)
    return when {
        !UncachedInputMethodManagerUtils.isThisImeEnabled(contexte, imm) -> EtatClavier.A_ACTIVER
        !UncachedInputMethodManagerUtils.isThisImeCurrent(contexte, imm) -> EtatClavier.A_CHOISIR
        else -> EtatClavier.PRET
    }
}

/** L'état, tenu à jour : au retour des réglages d'Android, et dès que le clavier courant change. */
@Composable
fun suivreEtatClavier(): EtatClavier {
    val contexte = LocalContext.current
    var etat by remember { mutableStateOf(etatClavier(contexte)) }
    LifecycleResumeEffect(contexte) {
        etat = etatClavier(contexte)
        onPauseOrDispose { }
    }
    // Le sélecteur de clavier est une fenêtre du système : l'activité n'est pas mise en pause, onResume ne suffit pas.
    DisposableEffect(contexte) {
        val observateur = object : ContentObserver(Handler(Looper.getMainLooper())) {
            override fun onChange(selfChange: Boolean) { etat = etatClavier(contexte) }
        }
        val adresse = Settings.Secure.getUriFor(Settings.Secure.DEFAULT_INPUT_METHOD)
        contexte.contentResolver.registerContentObserver(adresse, false, observateur)
        onDispose { contexte.contentResolver.unregisterContentObserver(observateur) }
    }
    return etat
}

/** Étape 1 : la liste des claviers d'Android, où l'on autorise Trousseau. */
fun ouvrirListeDesClaviers(contexte: Context) =
    contexte.startActivity(Intent(Settings.ACTION_INPUT_METHOD_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))

/** Étape 2 : la petite fenêtre d'Android qui choisit le clavier courant. */
fun ouvrirChoixDuClavier(contexte: Context) =
    contexte.getSystemService(InputMethodManager::class.java).showInputMethodPicker()

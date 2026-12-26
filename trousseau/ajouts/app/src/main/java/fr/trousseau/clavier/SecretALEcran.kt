// SPDX-License-Identifier: GPL-3.0-only

package fr.trousseau.clavier

import android.os.Build.VERSION.SDK_INT
import android.os.Build.VERSION_CODES.S
import android.view.WindowManager.LayoutParams.FLAG_SECURE
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.ui.platform.LocalContext
import helium314.keyboard.latin.utils.getActivity

/**
 * À poser dans un écran qui montre un secret : tant qu'il est là, ni capture, ni aperçu dans les applis récentes, ni
 * fenêtre d'une autre appli par-dessus.
 */
@Composable
fun SecretALEcran() {
    val fenetre = LocalContext.current.getActivity()?.window ?: return
    DisposableEffect(fenetre) {
        fenetre.addFlags(FLAG_SECURE)
        if (SDK_INT >= S) fenetre.setHideOverlayWindows(true)
        onDispose {
            fenetre.clearFlags(FLAG_SECURE)
            if (SDK_INT >= S) fenetre.setHideOverlayWindows(false)
        }
    }
}

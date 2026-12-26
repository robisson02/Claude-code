// SPDX-License-Identifier: GPL-3.0-only

package fr.trousseau.clavier

import android.content.ClipData
import android.content.ClipDescription
import android.content.ClipboardManager
import android.content.Context
import android.os.Handler
import android.os.Looper
import android.os.PersistableBundle
import android.os.SystemClock

/**
 * Ce qu'on copie d'une fiche. Un secret est marqué comme tel : ni Android ni notre clavier ne le montrent ou ne le gardent.
 * Il est effacé au bout d'une minute, sauf si autre chose a été copié entre-temps. Fil principal.
 */
object PressePapiers {
    const val DUREE_MS = 60_000L
    private const val ETIQUETTE = "Trousseau"
    private val fil = Handler(Looper.getMainLooper())
    /** Quand effacer, sur l'horloge qui compte aussi le temps de veille ; 0 : rien à effacer. */
    private var echeance = 0L

    fun copier(contexte: Context, valeur: String, secrete: Boolean) {
        val app = contexte.applicationContext
        val copie = ClipData.newPlainText(ETIQUETTE, valeur)
        if (secrete) copie.description.extras = PersistableBundle().apply { putBoolean(ClipDescription.EXTRA_IS_SENSITIVE, true) }
        app.getSystemService(ClipboardManager::class.java).setPrimaryClip(copie)
        fil.removeCallbacksAndMessages(null)
        echeance = if (secrete) SystemClock.elapsedRealtime() + DUREE_MS else 0
        if (secrete) fil.postDelayed({ effacerSiPerime(app) }, DUREE_MS)
    }

    /**
     * Android ne laisse lire le presse-papiers qu'au clavier choisi et à l'appli qui est devant. Si nous ne sommes ni l'un
     * ni l'autre, on n'efface pas à l'aveugle ce que la personne a pu copier depuis : à rappeler quand l'appli revient.
     */
    fun effacerSiPerime(contexte: Context) {
        if (echeance == 0L || SystemClock.elapsedRealtime() < echeance) return
        val presse = contexte.getSystemService(ClipboardManager::class.java)
        val copie = presse.primaryClipDescription ?: return
        if (copie.label == ETIQUETTE) presse.clearPrimaryClip()
        echeance = 0
    }
}

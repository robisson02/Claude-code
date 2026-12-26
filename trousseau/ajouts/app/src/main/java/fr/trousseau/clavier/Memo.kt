// SPDX-License-Identifier: GPL-3.0-only

package fr.trousseau.clavier

import android.content.Context
import androidx.core.content.edit

/** Ce qu'il faut retenir d'une fois sur l'autre, sans rapport avec le contenu du coffre. */
class Memo(contexte: Context) {
    private val prefs = contexte.applicationContext.getSharedPreferences("trousseau", Context.MODE_PRIVATE)

    /** « Pour remplir un champ… » a été lu. */
    var aideVue: Boolean
        get() = prefs.getBoolean("aide_vue", false)
        set(valeur) = prefs.edit { putBoolean("aide_vue", valeur) }
}

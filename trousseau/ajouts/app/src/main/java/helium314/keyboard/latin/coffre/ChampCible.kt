// SPDX-License-Identifier: GPL-3.0-only
package helium314.keyboard.latin.coffre

import android.os.Build
import android.text.InputType
import android.view.autofill.AutofillId
import android.view.inputmethod.EditorInfo

/**
 * Ce qui permet de reconnaître un champ quand on y revient après l'empreinte.
 *
 * [paquet] et [uid] disent dans quelle appli on écrit : le système vérifie que le nom du paquet appartient bien à
 * l'appli reliée au clavier, et l'uid sépare un profil professionnel ou un dossier sécurisé.
 * Le reste ne sert qu'à distinguer deux champs de la même appli.
 */
data class ChampCible(
    val paquet: String,
    val uid: Int,
    /** Classe et variation de inputType, sans les options : 0 si la fenêtre n'a pas de champ de texte. */
    val genre: Int,
    val fieldId: Int = 0,
    val autofillId: AutofillId? = null,
    /** Action de la touche Entrée (suivant, valider…). */
    val action: Int = 0,
) {
    /** Faux pour TYPE_NULL : fenêtre sans champ, ou page web qui n'a pas encore retrouvé le sien. */
    val editable get() = genre and InputType.TYPE_MASK_CLASS != 0

    /**
     * Vrai si le champ est, ou peut être, celui d'une page web : au retour, certains navigateurs ne le retrouvent
     * qu'au toucher. Un champ web de nombre ou de téléphone ne porte pas de marque « web ».
     */
    val page get() = when (genre and InputType.TYPE_MASK_CLASS) {
        InputType.TYPE_CLASS_TEXT -> when (genre and InputType.TYPE_MASK_VARIATION) {
            InputType.TYPE_TEXT_VARIATION_WEB_EDIT_TEXT, InputType.TYPE_TEXT_VARIATION_WEB_PASSWORD,
            InputType.TYPE_TEXT_VARIATION_WEB_EMAIL_ADDRESS -> true
            else -> false
        }
        else -> editable
    }

    fun memeAppli(autre: ChampCible) = paquet == autre.paquet && uid == autre.uid

    companion object {
        @JvmStatic
        fun depuis(info: EditorInfo?, uid: Int?): ChampCible? {
            if (info == null) return null
            return ChampCible(
                paquet = info.packageName ?: return null,
                uid = uid ?: return null,
                genre = info.inputType and (InputType.TYPE_MASK_CLASS or InputType.TYPE_MASK_VARIATION),
                fieldId = info.fieldId,
                autofillId = if (Build.VERSION.SDK_INT >= 36) info.autofillId else null, // public depuis Android 16 seulement
                action = info.imeOptions and EditorInfo.IME_MASK_ACTION,
            )
        }
    }
}

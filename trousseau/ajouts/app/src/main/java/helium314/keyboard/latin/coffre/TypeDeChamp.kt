// SPDX-License-Identifier: GPL-3.0-only
package helium314.keyboard.latin.coffre

import android.text.InputType
import android.view.inputmethod.EditorInfo
import fr.trousseau.coffre.Categorie
import fr.trousseau.coffre.Partie
import helium314.keyboard.latin.utils.InputTypeUtils
import java.text.Normalizer

/**
 * Ce qu'un champ semble attendre. Sert seulement à choisir ce qui est proposé en premier, jamais à autoriser une saisie.
 * Une page web ne donne que inputType : un numéro de carte y ressemble à un numéro de téléphone (NOMBRE).
 * Une appli Android donne souvent aussi le texte grisé du champ (hintText).
 */
enum class TypeDeChamp {
    MOT_DE_PASSE, EMAIL, IDENTIFIANT, NUMERO_CARTE, EXPIRATION, CVC, TITULAIRE, CODE_UNIQUE, TELEPHONE, NOMBRE, TEXTE, AUCUN;

    /** La catégorie que le panneau montre d'abord. */
    val categorie: Categorie get() = when (this) {
        EMAIL -> Categorie.EMAIL
        NUMERO_CARTE, EXPIRATION, CVC, TITULAIRE, TELEPHONE, NOMBRE -> Categorie.CARTE
        else -> Categorie.MOT_DE_PASSE
    }

    /** La partie écrite quand on touche une fiche dans le panneau ; les autres restent proposées en boutons. */
    fun partiePour(categorie: Categorie): Partie = when (categorie) {
        Categorie.EMAIL -> Partie.EMAIL
        // Ailleurs, le mot de passe se lirait à l'écran : il faut le demander par son bouton.
        Categorie.MOT_DE_PASSE -> if (this == MOT_DE_PASSE) Partie.MOT_DE_PASSE else Partie.IDENTIFIANT
        Categorie.CARTE -> when (this) {
            CVC, MOT_DE_PASSE -> Partie.CVC
            EXPIRATION -> Partie.EXPIRATION
            // Les formulaires de paiement prennent le numéro dans un champ de chiffres ; en texte, c'est surtout le nom.
            TITULAIRE, TEXTE -> Partie.TITULAIRE
            else -> Partie.NUMERO
        }
    }

    companion object {
        /** Une page web qui attend un identifiant ou un e-mail n'a ni majuscule automatique ni plusieurs lignes. */
        private const val TEXTE_ORDINAIRE = InputType.TYPE_TEXT_FLAG_CAP_CHARACTERS or InputType.TYPE_TEXT_FLAG_CAP_WORDS or
            InputType.TYPE_TEXT_FLAG_CAP_SENTENCES or InputType.TYPE_TEXT_FLAG_MULTI_LINE

        // L'ordre compte : « code de sécurité de la carte » est un CVC, « code reçu par SMS » n'est pas un téléphone.
        private val INDICES = listOf(
            CVC to "cvc2?|cvv2?|csc|cryptogramme|code de securite|security code",
            EXPIRATION to "expir\\w*|exp|mm (aa|yy|aaaa|yyyy|jj)|fin de validite|valid (thru|until)",
            CODE_UNIQUE to "otp|sms|one time|usage unique|code (de verification|de confirmation|de validation|recu)|verification code",
            TITULAIRE to "titulaire(?! d[ue] compte)|card ?holder|name on card|nom sur la carte",
            NUMERO_CARTE to "card (number|no|num)|cardnumber|cc (number|num)|(numero|no|n) de (la )?carte|carte bancaire",
            MOT_DE_PASSE to "mot de passe|mdp|password|passwd|pwd|passphrase|code (secret|confidentiel|personnel|d acces)",
            EMAIL to "(e ?)?mails?|courriel|adresse de messagerie",
            IDENTIFIANT to "identifiant|login|user ?name|user ?id|utilisateur|pseudo|" +
                "(numero|n) (de |d )?(client|abonne|adherent|fiscal|securite sociale)",
            TELEPHONE to "telephone|phone|mobile|portable|tel",
        ).map { (type, mots) -> type to Regex("\\b($mots)\\b") }

        @JvmStatic
        fun de(info: EditorInfo?): TypeDeChamp {
            val inputType = info?.inputType ?: return AUCUN
            val classe = inputType and InputType.TYPE_MASK_CLASS
            if (classe == InputType.TYPE_NULL) return AUCUN
            val texte = classe == InputType.TYPE_CLASS_TEXT
            // une recherche ou un message : le texte grisé n'y dit rien, et le type « mot de passe visible » y évite les corrections
            val libre = recherche(info) || texte && inputType and InputType.TYPE_TEXT_FLAG_MULTI_LINE != 0
            val indices = if (libre) "" else simplifier(listOfNotNull(info.hintText, info.label, info.fieldName).joinToString(" "))
            val trouve = INDICES.firstOrNull { (_, mots) -> mots.containsMatchIn(indices) }?.first
            return when {
                texte && InputTypeUtils.isEmailVariation(inputType and InputType.TYPE_MASK_VARIATION) -> EMAIL
                InputTypeUtils.isPasswordInputType(inputType) || InputTypeUtils.isVisiblePasswordInputType(inputType) && !libre ->
                    trouve?.takeIf { it == CVC || it == CODE_UNIQUE } ?: MOT_DE_PASSE
                trouve != null -> trouve
                texte -> TEXTE
                else -> NOMBRE // nombre, téléphone ou date : une page web utilise les trois pour une carte
            }
        }

        /**
         * Vrai si une adresse e-mail s'écrit souvent ici : champ e-mail ou identifiant, ou champ d'une page web qui a l'allure
         * d'un identifiant (la plupart des pages de connexion). [type] est celui de ce même champ.
         * La classe se vérifie d'abord : la variation 0x20 veut dire « e-mail » dans un texte, mais « heure » dans une date.
         */
        fun attendUneAdresse(info: EditorInfo, type: TypeDeChamp): Boolean = when {
            info.inputType and InputType.TYPE_MASK_CLASS != InputType.TYPE_CLASS_TEXT || recherche(info) -> false
            type == TEXTE -> info.inputType and InputType.TYPE_MASK_VARIATION == InputType.TYPE_TEXT_VARIATION_WEB_EDIT_TEXT &&
                info.inputType and TEXTE_ORDINAIRE == 0
            else -> type == EMAIL || type == IDENTIFIANT
        }

        private fun recherche(info: EditorInfo) =
            info.imeOptions and EditorInfo.IME_MASK_ACTION == EditorInfo.IME_ACTION_SEARCH

        /** « Numéro_deCarte (MM/AA) » devient « numero de carte mm aa ». */
        private fun simplifier(s: String) = Normalizer.normalize(s, Normalizer.Form.NFD)
            .replace(Regex("\\p{Mn}+"), "")
            .replace(Regex("(?<=[a-z])(?=[A-Z])"), " ")
            .replace(Regex("[^\\p{L}\\p{N}]+"), " ")
            .lowercase().trim()
    }
}

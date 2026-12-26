// SPDX-License-Identifier: GPL-3.0-only
package helium314.keyboard.latin.coffre

/**
 * Les valeurs ordinaires (identifiant, e-mail, nom) que le coffre vient d'écrire dans ce champ : ce qui est tapé ensuite
 * ne doit ni les corriger, ni les rouvrir, ni en faire apprendre un mot. Pour un secret, c'est tout le champ qui est traité
 * comme un mot de passe, voir [SecretsRecents] ; ne sont ici que ceux d'un seul mot, et ceux que la personne a collés.
 */
class ValeursEcrites {
    /** Les suggestions sont calculées sur un autre fil : la liste est remplacée, jamais modifiée. */
    @Volatile private var valeurs = emptyList<String>()

    /** Combien de caractères lire avant ou après le curseur pour les retrouver ; 0 si rien n'a été écrit ici. */
    val portee get() = valeurs.maxOfOrNull { it.length } ?: 0

    fun noter(valeur: String) {
        if (valeur.length >= LONGUEUR_MIN) valeurs = (valeurs - valeur + valeur).takeLast(NOMBRE_MAX)
    }

    fun oublier() { valeurs = emptyList() }

    /** [texte], qui précède le curseur, sans rien de ce qui va jusqu'à la dernière valeur : une virgule la remplace. */
    fun apres(texte: CharSequence?): CharSequence? {
        if (texte == null || valeurs.isEmpty()) return texte
        val fin = valeurs.maxOf { valeur ->
            debuts(valeur).firstNotNullOfOrNull { d -> texte.lastIndexOf(d, ignoreCase = true).takeIf { it >= 0 }?.plus(d.length) } ?: 0
        }
        return if (fin == 0) texte else ",${texte.substring(fin)}"
    }

    /** Vrai si le curseur, entre [avant] et [apres], est dans une valeur ou la touche. */
    fun touche(avant: CharSequence?, apres: CharSequence?): Boolean {
        val texte = "${avant ?: ""}${apres ?: ""}"
        val curseur = avant?.length ?: 0
        return valeurs.any { valeur ->
            debuts(valeur).any { d -> (curseur - d.length..curseur).any { texte.regionMatches(it, d, 0, d.length, ignoreCase = true) } }
        }
    }

    /** La valeur, puis ce qu'il en reste quand la personne en efface la fin. */
    private fun debuts(valeur: String) =
        (valeur.length downTo maxOf(LONGUEUR_MIN, valeur.length / 2)).asSequence().map(valeur::take)

    private companion object {
        const val LONGUEUR_MIN = 3
        const val NOMBRE_MAX = 4
    }
}

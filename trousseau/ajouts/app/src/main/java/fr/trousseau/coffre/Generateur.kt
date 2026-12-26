// SPDX-License-Identifier: GPL-3.0-only

package fr.trousseau.coffre

import java.security.SecureRandom

/** Mots de passe tirés au hasard. Sans les caractères qu'on confond en les recopiant (0 O o, 1 l I). */
object Generateur {
    const val LONGUEUR_MIN = 8
    const val LONGUEUR_HABITUELLE = 16
    const val LONGUEUR_MAX = 64

    private const val MINUSCULES = "abcdefghijkmnpqrstuvwxyz"
    private const val MAJUSCULES = "ABCDEFGHJKLMNPQRSTUVWXYZ"
    private const val CHIFFRES = "23456789"
    private const val SYMBOLES = "!#$%&*+-=?@_"
    private val hasard = SecureRandom()

    /** Exactement [longueur] caractères, avec au moins un de chaque sorte : c'est ce que demandent la plupart des sites. */
    fun motDePasse(longueur: Int, symboles: Boolean = true): String {
        val sortes = listOfNotNull(MINUSCULES, MAJUSCULES, CHIFFRES, SYMBOLES.takeIf { symboles })
        val tous = sortes.joinToString("")
        val n = longueur.coerceIn(LONGUEUR_MIN, LONGUEUR_MAX)
        val tirage = (sortes + List(n - sortes.size) { tous }).map { it[hasard.nextInt(it.length)] }
        return tirage.shuffled(hasard).joinToString("")
    }
}

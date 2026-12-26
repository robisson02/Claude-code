// SPDX-License-Identifier: GPL-3.0-only

package fr.trousseau.coffre

/** Numéros et dates de carte bancaire : mise en forme et contrôles. */
object Carte {
    fun chiffres(s: CharSequence): String = s.filter { it in '0'..'9' }.toString()

    fun fin(numero: String): String = chiffres(numero).takeLast(4)

    /** Par quatre, comme sur la carte ; 4-6-5 pour American Express. */
    fun grouper(numero: String): String {
        val c = chiffres(numero)
        if (!amex(c)) return c.chunked(4).joinToString(" ")
        return listOf(c.take(4), c.drop(4).take(6), c.drop(10)).filter { it.isNotEmpty() }.joinToString(" ")
    }

    fun amex(numero: String) = numero.startsWith("34") || numero.startsWith("37")

    /** Contrôle de Luhn, commun aux cartes bancaires : faux s'il y a une faute de frappe ou des chiffres qui manquent. */
    fun plausible(numero: String): Boolean {
        val c = chiffres(numero)
        if (c.length !in 12..19) return false
        val somme = c.reversed().foldIndexed(0) { i, total, chiffre ->
            val n = (chiffre - '0') * if (i % 2 == 1) 2 else 1
            total + n / 10 + n % 10
        }
        return somme % 10 == 0
    }

    /** « 0531 », « 5/31 », « 05 / 2031 » deviennent « 05/2031 » ; null si ce n'est pas une date de carte. */
    fun expiration(saisie: String): String? {
        val morceaux = saisie.split(Regex("[^0-9]+")).filter { it.isNotEmpty() }
        val (mois, annee) = when (morceaux.size) {
            1 -> morceaux[0].takeIf { it.length == 4 || it.length == 6 }?.let { it.take(2) to it.drop(2) } ?: return null
            2 -> morceaux[0] to morceaux[1]
            else -> return null
        }
        val m = mois.takeIf { it.length <= 2 }?.toInt()?.takeIf { it in 1..12 } ?: return null
        val a = when (annee.length) { 2 -> "20$annee"; 4 -> annee.takeIf { it.startsWith("20") } ?: return null; else -> return null }
        return "%02d/%s".format(java.util.Locale.ROOT, m, a)
    }
}

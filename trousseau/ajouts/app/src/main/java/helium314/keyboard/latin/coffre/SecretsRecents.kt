// SPDX-License-Identifier: GPL-3.0-only
package helium314.keyboard.latin.coffre

import android.view.inputmethod.InputConnection
import java.security.MessageDigest
import java.security.SecureRandom

/**
 * Reconnaît les mots de passe que le coffre a écrits, ou copiés, dans des champs de texte ordinaires, pour que le clavier traite
 * ces champs comme des champs de mot de passe : pas de composition, pas de correction, pas d'apprentissage.
 * Ne garde en mémoire que la longueur et une empreinte salée ; tout disparaît avec le processus.
 */
class SecretsRecents {
    /** [mot] : des lettres seulement, comme « soleil ». */
    private class Connu(val longueur: Int, val empreinte: ByteArray, val mot: Boolean)

    private val sel = ByteArray(16).also { SecureRandom().nextBytes(it) }
    private val hachage = MessageDigest.getInstance("SHA-256")
    private val connus = ArrayDeque<Connu>()
    /** Les chiffres d'une carte ou d'un code : le champ reste ordinaire, seule leur copie compte. */
    private val nombres = ArrayDeque<Connu>()

    val connaitUnSecret get() = connus.isNotEmpty()

    /** Faux pour un nombre seul, qui n'est jamais composé ni appris par le clavier (voir NgramContextUtils). */
    fun noter(secret: CharSequence): Boolean {
        val nombre = secret.none(Char::isLetter)
        if (nombre) ajouter(nombres, secret.filter(Char::isDigit)) else ajouter(connus, secret)
        return !nombre && secret.length >= LONGUEUR_MIN
    }

    private fun ajouter(liste: ArrayDeque<Connu>, secret: CharSequence) {
        if (secret.length < LONGUEUR_MIN) return
        val nouveau = Connu(secret.length, empreinte(secret, 0, secret.length), secret.all(Char::isLetter))
        liste.removeAll { it.longueur == nouveau.longueur && it.empreinte.contentEquals(nouveau.empreinte) }
        liste.addLast(nouveau)
        if (liste.size > NOMBRE_MAX) liste.removeFirst()
    }

    /** Vrai si [copie] contient un de ces mots de passe, ou est un de ces nombres, que la page a pu grouper par quatre. */
    fun copieDans(copie: CharSequence): Boolean {
        if (presentDans(copie)) return true
        if (nombres.isEmpty() || copie.any(Char::isLetter)) return false
        val chiffres = copie.filter(Char::isDigit)
        val e = empreinte(chiffres, 0, chiffres.length)
        return nombres.any { it.empreinte.contentEquals(e) }
    }

    /** Vrai si le texte autour du curseur contient un de ces mots de passe, ou si l'appli refuse de donner son texte. */
    fun presentDans(ic: InputConnection?): Boolean {
        if (connus.isEmpty() || ic == null) return false
        val avant = ic.getTextBeforeCursor(AVANT, 0) ?: return true
        val choisi = ic.getSelectedText(0) ?: ""
        val apres = ic.getTextAfterCursor(APRES, 0) ?: return true
        return presentDans("$avant$choisi$apres")
    }

    /** Un simple mot n'est reconnu que seul : sinon, plus rien ne serait corrigé dans un message qui le contient. */
    fun presentDans(texte: CharSequence): Boolean = connus.groupBy { it.longueur }.any { (longueur, memeLongueur) ->
        (0..texte.length - longueur).any { debut ->
            val e = empreinte(texte, debut, debut + longueur)
            memeLongueur.any { it.empreinte.contentEquals(e) && (!it.mot || texte.length == longueur) }
        }
    }

    private fun empreinte(texte: CharSequence, debut: Int, fin: Int): ByteArray {
        hachage.reset()
        hachage.update(sel)
        for (i in debut until fin) {
            hachage.update((texte[i].code shr 8).toByte())
            hachage.update(texte[i].code.toByte())
        }
        return hachage.digest()
    }

    companion object {
        const val LONGUEUR_MIN = 4
        private const val NOMBRE_MAX = 16
        private const val AVANT = 256
        private const val APRES = 64
    }
}

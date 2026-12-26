// SPDX-License-Identifier: GPL-3.0-only
//
// Chiffrement des fiches en mémoire, sans rien d'Android : testé sur l'ordinateur.
// La « clé du coffre » (32 octets) n'est jamais écrite en clair : CleCoffre la garde emballée.

package fr.trousseau.coffre

import java.security.GeneralSecurityException
import java.security.SecureRandom
import javax.crypto.Cipher
import javax.crypto.spec.GCMParameterSpec
import javax.crypto.spec.SecretKeySpec

object Enveloppe {
    const val TAILLE_CLE = 32
    private const val VERSION: Byte = 1
    private const val TAILLE_IV = 12
    private const val BITS_CONTROLE = 128
    private val hasard = SecureRandom()

    fun nouvelleCle(): ByteArray = ByteArray(TAILLE_CLE).also(hasard::nextBytes)

    /** [fiche] : identifiant de la fiche. Il est vérifié à l'ouverture : on ne peut pas échanger deux fiches. */
    fun sceller(cle: ByteArray, fiche: String, clair: ByteArray): ByteArray {
        val iv = ByteArray(TAILLE_IV).also(hasard::nextBytes) // neuf à chaque enregistrement, jamais réutilisé
        return byteArrayOf(VERSION) + iv + moteur(Cipher.ENCRYPT_MODE, cle, iv, fiche).doFinal(clair)
    }

    /** Lève une GeneralSecurityException (AEADBadTagException) si la fiche est abîmée ou si ce n'est pas la bonne clé. */
    fun ouvrir(cle: ByteArray, fiche: String, scelle: ByteArray): ByteArray {
        if (scelle.size < 1 + TAILLE_IV + BITS_CONTROLE / 8 || scelle[0] != VERSION)
            throw GeneralSecurityException("Fiche illisible")
        val iv = scelle.copyOfRange(1, 1 + TAILLE_IV)
        return moteur(Cipher.DECRYPT_MODE, cle, iv, fiche).doFinal(scelle, 1 + TAILLE_IV, scelle.size - 1 - TAILLE_IV)
    }

    private fun moteur(mode: Int, cle: ByteArray, iv: ByteArray, fiche: String): Cipher =
        Cipher.getInstance("AES/GCM/NoPadding").apply {
            init(mode, SecretKeySpec(cle, "AES"), GCMParameterSpec(BITS_CONTROLE, iv))
            updateAAD("trousseau|$VERSION|$fiche".toByteArray())
        }
}

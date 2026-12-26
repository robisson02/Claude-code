// SPDX-License-Identifier: GPL-3.0-only
//
// Les sauvegardes d'avant (versions 1 à 14) et celles de l'ancien coffre web (docs/coffre) : un fichier chiffré par une seule
// phrase. On n'en fait plus, voir PageDeSauvegarde ; celles qui existent doivent toujours se restaurer.

package fr.trousseau.coffre

import java.security.GeneralSecurityException
import java.text.Normalizer
import java.util.Base64
import javax.crypto.AEADBadTagException
import javax.crypto.Cipher
import javax.crypto.SecretKeyFactory
import javax.crypto.spec.GCMParameterSpec
import javax.crypto.spec.PBEKeySpec
import javax.crypto.spec.SecretKeySpec
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json

object AncienneSauvegarde {
    private val TOURS_ADMIS = 100_000..10_000_000

    /** [format] : absent des fichiers du coffre web. */
    @Serializable
    private class Boite(val v: Int, val kdf: String, val iter: Int, val salt: String, val iv: String, val ct: String, val format: String? = null)

    @Serializable private class FicheEcrite(val categorie: Categorie, val nom: String, val parties: Map<Partie, String>)
    @Serializable private class ContenuTrousseau(val fiches: List<FicheEcrite>)
    @Serializable private class LigneWeb(val title: String, val pw: String)
    @Serializable private class ContenuWeb(val items: List<LigneWeb>)

    private const val FORMAT = "trousseau"
    private const val DERIVATION = "PBKDF2-SHA256"
    private val json = Json { ignoreUnknownKeys = true }

    /** Pour refuser un mauvais fichier avant de demander la phrase. */
    fun reconnait(octets: ByteArray) = try { boite(octets); true } catch (e: FichierInconnu) { false }

    /** Un fichier que [reconnait] a accepté vient-il du coffre web ? Sa phrase s'y appelait « code principal ». */
    fun duCoffreWeb(octets: ByteArray) = boite(octets).format == null

    /** Une à deux secondes de calcul : jamais sur le fil principal. Lève [FichierInconnu] ou [MauvaisSecret]. */
    fun dechiffrer(octets: ByteArray, phrase: String): List<Contenu> {
        val boite = boite(octets)
        val phrases = if (boite.format == FORMAT) listOf(sansPiege(phrase)) else variantes(phrase)
        val clair = phrases.firstNotNullOfOrNull { ouvrir(boite, it) } ?: throw MauvaisSecret()
        return try {
            if (boite.format == FORMAT) json.decodeFromString<ContenuTrousseau>(clair).fiches.map { relue(it.categorie, it.nom, it.parties) }
            else json.decodeFromString<ContenuWeb>(clair).items.map { relue(Categorie.MOT_DE_PASSE, it.title, mapOf(Partie.MOT_DE_PASSE to it.pw)) }
        } catch (e: IllegalArgumentException) { // SerializationException en est une ; elle cite le texte, donc les secrets
            throw FichierInconnu()
        }
    }

    private fun relue(categorie: Categorie, nom: String, parties: Map<Partie, String>) =
        Contenu(categorie, nom, parties).propre().let { if (it.nom.isEmpty()) Contenu(categorie, "Sans titre", it.parties) else it }

    /** null si ce n'est pas la bonne phrase. */
    private fun ouvrir(boite: Boite, phrase: String): String? = try {
        moteur(phrase, deb64(boite.salt), boite.iter, deb64(boite.iv)).doFinal(deb64(boite.ct)).puisEffacer { it.decodeToString() }
    } catch (e: AEADBadTagException) {
        null
    } catch (e: GeneralSecurityException) {
        throw FichierInconnu()
    }

    private fun boite(octets: ByteArray): Boite = try {
        json.decodeFromString<Boite>(octets.decodeToString()).also {
            require(it.v == 1 && it.kdf == DERIVATION && it.iter in TOURS_ADMIS && (it.format == null || it.format == FORMAT))
            require(deb64(it.salt).size >= 8 && deb64(it.iv).size == 12 && deb64(it.ct).size >= 16)
        }
    } catch (e: IllegalArgumentException) {
        throw FichierInconnu()
    }

    /** Ce qui ne se voit pas en recopiant la phrase d'un papier ne compte pas : « é » en deux morceaux, espaces, forme de l'apostrophe. */
    private fun sansPiege(phrase: String) =
        Normalizer.normalize(phrase, Normalizer.Form.NFKC).replace('’', '\'').replace(Regex("[\\s\\p{Z}]+"), " ").trim()

    /** Le coffre web prenait le code tel qu'il arrivait du clavier : on essaie les façons de taper le même. */
    private fun variantes(code: String) = listOf(code, code.trim())
        .flatMap { listOf(it, Normalizer.normalize(it, Normalizer.Form.NFC), Normalizer.normalize(it, Normalizer.Form.NFD)) }.distinct()

    private fun moteur(phrase: String, sel: ByteArray, tours: Int, iv: ByteArray): Cipher {
        val brute = PBEKeySpec(phrase.toCharArray(), sel, tours, 256)
        val cle = SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256").generateSecret(brute).encoded.puisEffacer { SecretKeySpec(it, "AES") }
        brute.clearPassword()
        return Cipher.getInstance("AES/GCM/NoPadding").apply { init(Cipher.DECRYPT_MODE, cle, GCMParameterSpec(128, iv)) }
    }

    private fun deb64(s: String) = Base64.getDecoder().decode(s)
}

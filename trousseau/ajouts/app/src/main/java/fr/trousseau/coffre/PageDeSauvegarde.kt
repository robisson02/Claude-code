// SPDX-License-Identifier: GPL-3.0-only
//
// La sauvegarde du coffre : une page web qui contient les fiches chiffrées et de quoi les lire sur un ordinateur, avec la
// réponse à une question ET un mot de passe (assets/sauvegarde.html fait l'exact contraire de ce fichier).
//
//   réponse + mot de passe --PBKDF2--> ouvrent « cles »    : la clé du coffre, puis celle de la sauvegarde (32 octets chacune)
//   clé de la sauvegarde             ouvre  « contenu » : la liste des fiches, leurs secrets toujours scellés
//   clé du coffre                    ouvre  chaque secret (voir Enveloppe)
//
// Avec la clé de la sauvegarde seule, Trousseau refait donc « contenu » à chaque changement : sans redemander ni empreinte
// ni mot de passe, et sans jamais avoir un secret en clair. Chaque boîte (« cles », « contenu ») : IV (12) + AES-256-GCM.

package fr.trousseau.coffre

import java.security.GeneralSecurityException
import java.security.MessageDigest
import java.security.SecureRandom
import java.text.Normalizer
import java.util.Base64
import javax.crypto.AEADBadTagException
import javax.crypto.Cipher
import javax.crypto.SecretKeyFactory
import javax.crypto.spec.GCMParameterSpec
import javax.crypto.spec.PBEKeySpec
import javax.crypto.spec.SecretKeySpec
import kotlinx.serialization.EncodeDefault
import kotlinx.serialization.ExperimentalSerializationApi
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json

/** Ce qui ferme une sauvegarde. Tout se lit dans le fichier, la question comprise ; rien ne s'ouvre sans la réponse et le mot de passe. */
@OptIn(ExperimentalSerializationApi::class)
@Serializable
class Serrure internal constructor(
    val question: String, internal val iter: Int, internal val salt: String, internal val cles: String,
    @EncodeDefault internal val kdf: String = "PBKDF2-SHA256",
    @EncodeDefault internal val format: String = "trousseau-page", @EncodeDefault internal val v: Int = 1,
)

/** Une serrure qu'on vient de poser, et la clé de la sauvegarde (à effacer après usage). */
class SerrurePosee internal constructor(val serrure: Serrure, val cle: ByteArray)

/** Le fichier est bon, mais pas ce qui l'ouvre (ou il a été abîmé : le chiffrement ne permet pas de distinguer). */
class MauvaisSecret : Exception()

/** Ce n'est pas une sauvegarde de Trousseau ni du coffre web. */
class FichierInconnu : Exception()

object PageDeSauvegarde {
    const val MOT_DE_PASSE_MIN = 12
    const val REPONSE_MIN = 3
    /** Une demi-seconde sur un ordinateur, quelques secondes sur un téléphone : quelqu'un qui devinerait paie ce calcul à chaque essai. */
    private const val TOURS = 2_000_000
    private val TOURS_ADMIS = 100_000..20_000_000

    @Serializable private class Fiches(val quand: Long, val fiches: List<FicheRangee>)
    @Serializable private class Contenue(val contenu: String)
    private val json = Json { ignoreUnknownKeys = true }
    private val hasard = SecureRandom()

    // ----- fermer -----

    /** Quelques secondes de calcul : jamais sur le fil principal. [tours] : moins dans les essais. */
    fun poser(question: String, reponse: String, motDePasse: String, cleDuCoffre: ByteArray, tours: Int = TOURS): SerrurePosee {
        require(reponseNette(reponse).isNotEmpty() && motDePasseNet(motDePasse).isNotEmpty()) { "une serrure que tout le monde ouvrirait" }
        val cle = Enveloppe.nouvelleCle()
        val nue = Serrure(question, tours, b64(ByteArray(16).also(hasard::nextBytes)), "")
        val cles = (cleDuCoffre + cle).puisEffacer { sceller(derivee(nue, reponse, motDePasse), it, nue.lien) }
        return SerrurePosee(Serrure(question, nue.iter, nue.salt, cles), cle)
    }

    /** Le fichier entier. [gabarit] : assets/sauvegarde.html. [cle] : celle que [poser] a rendue avec cette [serrure]. */
    fun ecrire(gabarit: String, serrure: Serrure, cle: ByteArray, fiches: List<Fiche>, quand: Long): ByteArray {
        val contenu = sceller(SecretKeySpec(cle, "AES"), enClair(fiches, quand).toByteArray(), serrure.lienDuContenu)
        val donnees = json.encodeToString(serrure).dropLast(1) + ",\"contenu\":\"$contenu\"}"
        return gabarit.replace(PLACE, donnees.replace("<", "\\u003c")).toByteArray() // une question avec « </script> » n'en sort pas
    }

    /** Quand et où une fiche sert n'est pas à sauver : le fichier ne change qu'avec les fiches. */
    private fun enClair(fiches: List<Fiche>, quand: Long) =
        json.encodeToString(Fiches(quand, fiches.map { it.copy(utilisee = 0, applis = emptyList()).rangee() }))

    /** La même tant que le fichier, heure mise à part, serait le même. */
    fun empreinte(gabarit: String, serrure: Serrure, fiches: List<Fiche>): String =
        b64(MessageDigest.getInstance("SHA-256").digest((gabarit + serrure.cles + enClair(fiches, 0)).toByteArray()))

    /** Si [octets] est déjà le fichier qu'on écrirait, l'heure à laquelle il l'a été ; nul sinon. */
    fun dejaEcrit(octets: ByteArray, gabarit: String, serrure: Serrure, cle: ByteArray, fiches: List<Fiche>): Long? {
        val texte = octets.decodeToString()
        val page = lire(octets)?.takeIf { it.serrure.cles == serrure.cles } ?: return null
        val clair = desceller(SecretKeySpec(cle, "AES"), page.contenu, serrure.lienDuContenu)?.decodeToString() ?: return null
        val quand = try { json.decodeFromString<Fiches>(clair).quand } catch (e: IllegalArgumentException) { return null }
        val memePage = texte.replaceRange(donnees(texte)!!, PLACE).trimEnd() == gabarit.trimEnd()
        return quand.takeIf { memePage && clair == enClair(fiches, quand) }
    }

    // ----- ouvrir -----

    class Lue internal constructor(val serrure: Serrure, internal val contenu: String) {
        val question get() = serrure.question

        /** Quelques secondes de calcul. Lève [MauvaisSecret] ou [FichierInconnu]. */
        fun ouvrir(reponse: String, motDePasse: String): List<Contenu> {
            val cles = desceller(derivee(serrure, reponse, motDePasse), serrure.cles, serrure.lien) ?: throw MauvaisSecret()
            return cles.puisEffacer {
                if (it.size != 2 * Enveloppe.TAILLE_CLE) throw FichierInconnu()
                val clair = desceller(SecretKeySpec(it, Enveloppe.TAILLE_CLE, Enveloppe.TAILLE_CLE, "AES"), contenu, serrure.lienDuContenu)
                    ?: throw FichierInconnu()
                val fiches = try { json.decodeFromString<Fiches>(clair.decodeToString()).fiches.map(FicheRangee::fiche) }
                    catch (e: IllegalArgumentException) { throw FichierInconnu() }
                it.copyOf(Enveloppe.TAILLE_CLE).puisEffacer { cle -> fiches.map { fiche -> fiche.ouvrirAuMieux(cle) } }
            }
        }
    }

    /** null si ce n'est pas une page de Trousseau, ou si elle est abîmée. */
    fun lire(octets: ByteArray): Lue? {
        val texte = octets.decodeToString()
        return try {
            val donnees = texte.substring(donnees(texte) ?: return null)
            val serrure = json.decodeFromString<Serrure>(donnees)
            val contenu = json.decodeFromString<Contenue>(donnees).contenu
            val modele = Serrure("", TOURS, "", "")
            require(serrure.format == modele.format && serrure.v == modele.v && serrure.kdf == modele.kdf && serrure.iter in TOURS_ADMIS)
            require(deb64(serrure.salt).size >= 16 && deb64(serrure.cles).size > 28 && deb64(contenu).size > 28)
            Lue(serrure, contenu)
        } catch (e: IllegalArgumentException) {
            null
        }
    }

    /** Où sont les données dans la page. */
    private fun donnees(texte: String): IntRange? {
        val debut = texte.indexOf(REPERE).also { if (it < 0) return null } + REPERE.length
        val fin = texte.indexOf("</script", debut)
        return if (fin < 0) null else debut until fin
    }

    // ----- ce qui ne compte pas dans ce qu'on tape -----

    /** « Mamie Cœur » et « mamie coeur ! » sont la même réponse : il n'en reste que les lettres et les chiffres. */
    fun reponseNette(texte: String) = simple(texte).replace(NI_LETTRE_NI_CHIFFRE, "")

    /** Ses signes comptent aussi, mais pas ses espaces. */
    fun motDePasseNet(texte: String) = simple(texte).replace(ESPACES, "").replace('’', '\'')

    /** Ni accents, ni majuscules, ni rien d'invisible : un papier les perd, et « É » ou « œ » n'ont pas de touche sur un ordinateur. */
    private fun simple(texte: String): String {
        val minuscules = buildString { Normalizer.normalize(texte, Normalizer.Form.NFKD).codePoints().map(Character::toLowerCase).forEach { appendCodePoint(it) } }
        return SIGNES.fold(minuscules.replace(ACCENTS_ET_INVISIBLES, "")) { t, (signe, lettres) -> t.replace(signe, lettres) }
    }
    private val SIGNES = listOf("œ" to "oe", "æ" to "ae", "ø" to "o", "ł" to "l", "đ" to "d", "ı" to "i", "ß" to "ss", "°" to "o")
    private val ACCENTS_ET_INVISIBLES = Regex("[\\p{M}\\p{Cf}]+")
    private val NI_LETTRE_NI_CHIFFRE = Regex("[^\\p{L}\\p{N}]+")
    private val ESPACES = Regex("[\\t\\n\\u000B\\f\\r\\p{Z}]+")

    // ----- le chiffrement -----

    /** Ce que chaque boîte vérifie en s'ouvrant : ni la question, ni les réglages, ni un contenu d'une autre serrure ne se glissent ici. */
    private val Serrure.lien get() = listOf(format, v, "cles", kdf, iter, salt, question).joinToString("|")
    private val Serrure.lienDuContenu get() = listOf(format, v, "contenu", cles).joinToString("|")

    private fun derivee(s: Serrure, reponse: String, motDePasse: String): SecretKeySpec {
        // une réponse nette n'a pas de saut de ligne : on sait toujours où elle finit
        val brute = PBEKeySpec((reponseNette(reponse) + "\n" + motDePasseNet(motDePasse)).toCharArray(), deb64(s.salt), s.iter, 256)
        try { return SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256").generateSecret(brute).encoded.puisEffacer { SecretKeySpec(it, "AES") } }
        finally { brute.clearPassword() }
    }

    private fun sceller(cle: SecretKeySpec, clair: ByteArray, lien: String): String {
        val iv = ByteArray(12).also(hasard::nextBytes)
        return b64(iv + moteur(Cipher.ENCRYPT_MODE, cle, iv, lien).doFinal(clair))
    }

    /** null si ce n'est pas la bonne clé, ou si la boîte a été abîmée : rien ne permet de distinguer. */
    private fun desceller(cle: SecretKeySpec, boite: String, lien: String): ByteArray? {
        val octets = deb64(boite)
        return try { moteur(Cipher.DECRYPT_MODE, cle, octets.copyOf(12), lien).doFinal(octets, 12, octets.size - 12) }
        catch (e: AEADBadTagException) { null }
        catch (e: GeneralSecurityException) { throw FichierInconnu() }
    }

    private fun moteur(mode: Int, cle: SecretKeySpec, iv: ByteArray, lien: String) =
        Cipher.getInstance("AES/GCM/NoPadding").apply { init(mode, cle, GCMParameterSpec(128, iv)); updateAAD(lien.toByteArray()) }

    private fun b64(o: ByteArray) = Base64.getEncoder().encodeToString(o)
    private fun deb64(s: String) = Base64.getDecoder().decode(s)

    private const val PLACE = "@DONNEES@"
    private const val REPERE = "<script type=\"application/json\" id=\"donnees\">"
}

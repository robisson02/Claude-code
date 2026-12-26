// SPDX-License-Identifier: GPL-3.0-only
//
// La clé matérielle (AndroidKeyStore) et la « clé du coffre » qu'elle emballe.
//   - la clé matérielle ne sort jamais du téléphone et demande l'empreinte (ou le code) à CHAQUE utilisation ;
//   - elle ne sert qu'à emballer puis déballer les 32 octets de la clé du coffre : une empreinte = une ouverture ;
//   - cle.bin = version (1) + IV (12) + clé du coffre emballée (32 + 16).
// Règle d'or : tant qu'une fiche est scellée, ne JAMAIS supprimer ni recréer la clé. C'est la seule façon de perdre
// le coffre par programme (generateKey() remplace sans prévenir une clé qui porte le même nom).
// Donc : coffreVide = true seulement si les fiches ont été lues et qu'aucune n'est scellée ; dans le doute, false.

package fr.trousseau.coffre

import android.app.KeyguardManager
import android.content.Context
import android.os.Build
import android.os.UserManager
import android.provider.Settings
import android.security.KeyStoreException
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyPermanentlyInvalidatedException
import android.security.keystore.KeyProperties
import java.io.File
import java.io.IOException
import java.security.GeneralSecurityException
import java.security.InvalidAlgorithmParameterException
import java.security.KeyStore
import javax.crypto.AEADBadTagException
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

/** Une opération prête à être autorisée par UNE empreinte ; [finir] rend la clé du coffre. */
class Ouverture internal constructor(val chiffreur: Cipher, private val suite: (Cipher) -> ByteArray) {
    /** À appeler dans onAuthenticationSucceeded, tout de suite : l'autorisation tombe avec la fenêtre du système. */
    fun finir(autorise: Cipher): ByteArray = suite(autorise)
}

/** [message] : ce que lit la personne quand le coffre ne peut pas s'ouvrir. */
sealed class EtatCle(val message: String) {
    class Prete(val ouverture: Ouverture) : EtatCle("")
    /** Le téléphone n'a ni code, ni schéma, ni mot de passe. */
    data object SansVerrouillage : EtatCle("Ajoutez d'abord un code de verrouillage au téléphone : il protège la clé du coffre.")
    /** Téléphone redémarré et pas encore déverrouillé. */
    data object PasEncoreDeverrouille : EtatCle("Déverrouillez d'abord le téléphone.")
    /** La clé matérielle n'existe plus ou est morte : ce coffre ne s'ouvrira plus ici. Ne rien effacer. */
    data object ClePerdue : EtatCle("Ce téléphone ne peut plus ouvrir le coffre. Ouvrez Trousseau pour savoir quoi faire.")
    /** Panne peut-être passagère. Ne rien effacer. */
    class Panne(val cause: Throwable) : EtatCle("Le coffre n'a pas répondu. Réessayez ; si cela continue, redémarrez le téléphone.")
}

class CleCoffre(contexte: Context) {
    private val app = contexte.applicationContext
    // noBackupFilesDir : jamais sauvegardé ni transféré ; stockage chiffré par le code du téléphone.
    private val fichier get() = File(app.noBackupFilesDir, "coffre/cle.bin")
    /** Le numéro du démarrage où la puce a dit pour la première fois ne plus savoir lire la clé (voir [cassee]). */
    private val doute get() = File(app.noBackupFilesDir, "coffre/cle.doute")
    /** Un cle.bin que la clé matérielle n'a pas reconnu, avec la bonne empreinte, ou d'avant elle : il ne s'ouvrira jamais. */
    @Volatile private var refuse: ByteArray? = null
    /** Une enveloppe vide scellée par la clé que la dernière empreinte a libérée (voir [verifier]). */
    @Volatile private var temoin: ByteArray? = null

    /**
     * À appeler hors du fil principal (le composant de sécurité peut prendre quelques dizaines de millisecondes).
     * [coffreVide] : aucune fiche chiffrée n'existe. Alors seulement, une clé absente ou morte est remplacée ;
     * sinon la réponse est ClePerdue et rien n'est touché. Une panne peut-être passagère ne remplace jamais rien.
     */
    @Synchronized // « Enregistrer » touché deux fois ne crée pas deux clés matérielles
    fun preparer(coffreVide: Boolean): EtatCle {
        if (!app.getSystemService(UserManager::class.java).isUserUnlocked) return EtatCle.PasEncoreDeverrouille
        return try {
            val octets = lireSIlExiste(fichier)
            preparerOuverture(octets) ?: if (coffreVide) preparerCreation(octets) else EtatCle.ClePerdue
        } catch (e: Exception) { // IOException, InvalidKeyException, UnrecoverableKeyException, ProviderException…
            EtatCle.Panne(e)
        }
    }

    /** null : la clé du coffre ne sortira plus jamais de ce cle.bin. */
    private fun preparerOuverture(octets: ByteArray?): EtatCle? {
        if (octets == null || octets.isEmpty()) return null
        check(octets[0] == VERSION) { "cle.bin plus récent que l'appli" }
        if (octets.size < TAILLE_FICHIER || octets.contentEquals(refuse)) return null
        val c = chiffreur(GCMParameterSpec(128, octets, 1, 12)) ?: return null
        return prete(c, octets) { autorise ->
            try { autorise.doFinal(octets, 13, TAILLE_FICHIER - 13) } catch (e: AEADBadTagException) { refuse = octets; throw e }
        }
    }

    /** Rien n'est scellé, et [ancien], le cle.bin actuel, n'ouvre plus rien : la clé matérielle peut être créée, ou remplacée si elle est morte. */
    private fun preparerCreation(ancien: ByteArray?): EtatCle {
        if (!app.getSystemService(KeyguardManager::class.java).isDeviceSecure) return EtatCle.SansVerrouillage
        // La clé laissée par un essai annulé ressert : elle est peut-être celle d'une fenêtre encore ouverte.
        // Celle qu'on crée n'ouvrira jamais [ancien] : si la personne renonce à cette fenêtre, la suivante ne doit pas l'essayer.
        val c = try { chiffreur(null) ?: creer().let { refuse = ancien; chiffreur(it, null) } } catch (e: InvalidAlgorithmParameterException) {
            return EtatCle.SansVerrouillage // « Secure lock screen must be enabled… »
        }
        return prete(c, ancien) { autorise ->
            val iv = autorise.iv // à lire avant doFinal
            Enveloppe.nouvelleCle().also { ecrireDUnBloc(fichier, byteArrayOf(VERSION) + iv + autorise.doFinal(it)) }
        }
    }

    /** [lu] : cle.bin au moment de la demande. S'il a changé pendant que la fenêtre était ouverte, cette clé n'est pas la bonne. */
    private fun prete(chiffreur: Cipher, lu: ByteArray?, liberer: (Cipher) -> ByteArray) = EtatCle.Prete(Ouverture(chiffreur) { autorise ->
        check(lireSIlExiste(fichier).contentEquals(lu)) { "cle.bin a changé" }
        liberer(autorise).also { temoin = Enveloppe.sceller(it, TEMOIN, byteArrayOf()) }
    })

    /**
     * Lève une GeneralSecurityException si [cle] n'est plus la clé du coffre : effacée par l'écran qui la gardait, ou d'avant
     * une remise à neuf. Ce qu'elle scellerait serait perdu. Sans empreinte depuis le lancement, personne n'a de clé.
     */
    fun verifier(cle: ByteArray) { temoin?.let { Enveloppe.ouvrir(cle, TEMOIN, it) } }

    /** Prêt à être autorisé, pour ouvrir avec [iv] ou pour emballer. null si la clé matérielle n'existe plus ou est morte. */
    private fun chiffreur(iv: GCMParameterSpec?): Cipher? = try {
        (magasin().getKey(ALIAS, null) as SecretKey?)?.let { chiffreur(it, iv) }
    } catch (e: KeyPermanentlyInvalidatedException) {
        null
    } catch (e: Exception) {
        if (cassee(e)) null else throw e
    }

    private fun chiffreur(cle: SecretKey, iv: GCMParameterSpec?) = Cipher.getInstance(TRANSFORMATION).apply {
        if (iv == null) init(Cipher.ENCRYPT_MODE, cle) else init(Cipher.DECRYPT_MODE, cle, iv) // sans IV : le matériel le choisit
        doute.delete()
    }

    /**
     * La puce ne sait plus lire la clé, et c'est encore vrai après un redémarrage : elle ne reviendra pas. Des mises à jour de
     * Samsung l'ont fait (« Invalid key blob », KeePassDX nº 1670). Sans cela, la personne lirait « Réessayez » pour toujours.
     */
    private fun cassee(e: Exception): Boolean {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) return false
        val erreur = generateSequence<Throwable>(e) { it.cause }.filterIsInstance<KeyStoreException>().firstOrNull() ?: return false
        if (erreur.numericErrorCode != KeyStoreException.ERROR_KEY_CORRUPTED && CLE_ILLISIBLE !in erreur.toString()) return false
        val demarrage = Settings.Global.getInt(app.contentResolver, Settings.Global.BOOT_COUNT, 0)
        return try {
            val premier = lireSIlExiste(doute) ?: "$demarrage".toByteArray().also { ecrireDUnBloc(doute, it) }
            premier.decodeToString() != "$demarrage"
        } catch (e: IOException) {
            false
        }
    }

    private fun creer(): SecretKey =
        KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, MAGASIN).apply {
            init(
                KeyGenParameterSpec.Builder(ALIAS, KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT)
                    .setKeySize(256)
                    .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                    .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                    .setRandomizedEncryptionRequired(true)
                    .setUserAuthenticationRequired(true)
                    // 0 = une authentification par utilisation ; empreinte forte OU code du téléphone
                    .setUserAuthenticationParameters(0, KeyProperties.AUTH_BIOMETRIC_STRONG or KeyProperties.AUTH_DEVICE_CREDENTIAL)
                    .setInvalidatedByBiometricEnrollment(false)
                    // volontairement absents : setIsStrongBoxBacked, setUnlockedDeviceRequired, setAttestationChallenge
                    .build()
            )
        }.generateKey()

    private fun magasin(): KeyStore = KeyStore.getInstance(MAGASIN).apply { load(null) }

    private companion object {
        const val ALIAS = "trousseau.coffre.v1"
        const val MAGASIN = "AndroidKeyStore"
        const val TRANSFORMATION = "AES/GCM/NoPadding"
        const val VERSION: Byte = 1
        const val TAILLE_FICHIER = 1 + 12 + Enveloppe.TAILLE_CLE + 16
        const val TEMOIN = "cle.bin"
        /** INVALID_KEY_BLOB : ce code de la puce n'est donné par aucune fonction publique, seulement par le texte de l'erreur. */
        const val CLE_ILLISIBLE = "internal Keystore code: -33"
    }
}

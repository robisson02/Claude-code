// SPDX-License-Identifier: GPL-3.0-only
package fr.trousseau.coffre

import android.app.Application
import android.app.KeyguardManager
import android.os.UserManager
import java.io.File
import java.security.Provider
import java.security.SecureRandom
import java.security.Security
import java.security.spec.KeySpec
import java.text.Normalizer
import java.util.Base64
import javax.crypto.Cipher
import javax.crypto.SecretKey
import javax.crypto.SecretKeyFactory
import javax.crypto.SecretKeyFactorySpi
import javax.crypto.spec.GCMParameterSpec
import javax.crypto.spec.PBEKeySpec
import javax.crypto.spec.SecretKeySpec
import kotlinx.serialization.json.JsonPrimitive
import org.junit.After
import org.junit.Before
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config

/** Un vrai coffre sur un vrai disque, avec un faux AndroidKeyStore. Toutes les valeurs sont inventées. */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [36])
abstract class BancCoffre {
    protected val app: Application get() = RuntimeEnvironment.getApplication()
    protected val dossier get() = File(app.noBackupFilesDir, "coffre")
    protected val fichier get() = File(dossier, "coffre.json")
    protected val fichierCle get() = File(dossier, "cle.bin")
    protected val coffre get() = Coffre.de(app)

    protected val banque = Contenu(Categorie.MOT_DE_PASSE, "Banque des Exemples",
        mapOf(Partie.IDENTIFIANT to "marie.exemple", Partie.MOT_DE_PASSE to " Tulipe-42 zkQ!é "))
    protected val carte = Contenu(Categorie.CARTE, "Carte bleue", mapOf(Partie.NUMERO to "4242 4242 4242 4242",
        Partie.EXPIRATION to "5/31", Partie.CVC to "737", Partie.TITULAIRE to "MARIE EXEMPLE"))
    protected val courriel = Contenu(Categorie.EMAIL, "Perso", mapOf(Partie.EMAIL to "marie@exemple.fr"))

    @Before fun ouvrirLeBanc() {
        FauxMagasin.installer()
        shadowOf(app.getSystemService(KeyguardManager::class.java)).setIsDeviceSecure(true)
        shadowOf(app.getSystemService(UserManager::class.java)).setUserUnlocked(true)
        Coffre.oublier()
    }
    @After fun fermerLeBanc() { FauxMagasin.retirer(); Coffre.oublier() }

    /** Ce que fait une empreinte acceptée. */
    protected fun cle(creer: Boolean = true) =
        (coffre.preparerCle(creer) as EtatCle.Prete).ouverture.let { it.finir(it.chiffreur) }

    /** Le processus est tué, puis relancé. */
    protected fun relancer(): EtatCoffre { Coffre.oublier(); return coffre.charger() }

    protected fun mdp(nom: String, valeur: String, identifiant: String = "") =
        Contenu(Categorie.MOT_DE_PASSE, nom, mapOf(Partie.IDENTIFIANT to identifiant, Partie.MOT_DE_PASSE to valeur))

    protected fun attendre(condition: () -> Boolean) {
        repeat(1000) { if (condition()) return; Thread.sleep(10) }
        throw AssertionError("toujours pas")
    }
}

/** Toutes les fiches en clair, une fiche abîmée réduite à ce qui se voit. */
fun Coffre.toutOuvrir(cle: ByteArray): List<Contenu> = fiches.map { it.ouvrirAuMieux(cle) }

/** Comme si [jours] étaient passés depuis ce que Trousseau a noté de la sauvegarde. Il faut ensuite relire le coffre. */
fun vieillirLaSauvegarde(dossier: File, jours: Long) = File(dossier, "sauvegarde.json").run {
    writeText(readText().replace(Regex("\"(quand|vu|depuis)\":(\\d+)")) { "\"${it.groupValues[1]}\":${it.groupValues[2].toLong() - jours * 24 * 3600_000}" })
}

/** Une sauvegarde comme en faisaient les versions 1 à 14. L'appli ne sait plus que les lire. */
object AncienFichier {
    fun chiffrer(contenus: List<Contenu>, phrase: String, tours: Int = 600_000): ByteArray {
        val hasard = SecureRandom()
        val sel = ByteArray(16).also(hasard::nextBytes)
        val iv = ByteArray(12).also(hasard::nextBytes)
        val clair = contenus.joinToString(",", "{\"fiches\":[", "]}") { c ->
            val parties = c.parties.entries.joinToString(",") { "\"${it.key}\":${JsonPrimitive(it.value)}" }
            """{"categorie":"${c.categorie}","nom":${JsonPrimitive(c.nom)},"parties":{$parties}}"""
        }
        val nette = Normalizer.normalize(phrase, Normalizer.Form.NFKC).replace('’', '\'').replace(Regex("[\\s\\p{Z}]+"), " ").trim()
        val cle = SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256").generateSecret(PBEKeySpec(nette.toCharArray(), sel, tours, 256)).encoded
        val ct = Cipher.getInstance("AES/GCM/NoPadding").run { init(Cipher.ENCRYPT_MODE, SecretKeySpec(cle, "AES"), GCMParameterSpec(128, iv)); doFinal(clair.toByteArray()) }
        fun b(o: ByteArray) = Base64.getEncoder().encodeToString(o)
        return """{"v":1,"kdf":"PBKDF2-SHA256","iter":$tours,"salt":"${b(sel)}","iv":"${b(iv)}","ct":"${b(ct)}","format":"trousseau"}""".toByteArray()
    }
}

/** Dix fois moins de tours pour les sauvegardes faites par l'appli : un essai d'écran en ouvre et en ferme plusieurs. */
object DerivationPressee {
    private const val NOM = "essai-pressé"
    fun installer() { retirer(); Security.insertProviderAt(Fournisseur(), 1) }
    fun retirer() = Security.removeProvider(NOM)

    private class Fournisseur : Provider(NOM, 1.0, "essai") {
        init { put("SecretKeyFactory.PBKDF2WithHmacSHA256", Fabrique::class.java.name) }
    }
    class Fabrique : SecretKeyFactorySpi() {
        private val vraie = SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256", "SunJCE")
        override fun engineGenerateSecret(s: KeySpec): SecretKey = vraie.generateSecret(with(s as PBEKeySpec) {
            PBEKeySpec(password, salt, if (iterationCount == 2_000_000) 200_000 else iterationCount, keyLength)
        })
        override fun engineGetKeySpec(k: SecretKey, c: Class<*>) = throw UnsupportedOperationException()
        override fun engineTranslateKey(k: SecretKey) = throw UnsupportedOperationException()
    }
}

/** La page de sauvegarde d'un autre téléphone, avec sa propre clé. */
object UnePage {
    const val QUESTION = "Quel était le surnom de ma grand-mère ?"
    const val REPONSE = "Mamie Cœur-d'Été"
    const val MOT_DE_PASSE = "quatre mots jamais réunis"
    val gabarit by lazy { File("src/main/assets/sauvegarde.html").readText() }

    fun faire(contenus: List<Contenu>, motDePasse: String = MOT_DE_PASSE): ByteArray {
        val cle = Enveloppe.nouvelleCle()
        val posee = PageDeSauvegarde.poser(QUESTION, REPONSE, motDePasse, cle, 100_000)
        val fiches = contenus.mapIndexed { i, c -> Fiche("fiche-$i", c.categorie, c.nom, c.visible, c.sceller(cle, "fiche-$i"), modifiee = 1) }
        return PageDeSauvegarde.ecrire(gabarit, posee.serrure, posee.cle, fiches, 1_798_300_800_000)
    }

    /** Ce qu'on lirait sur un ordinateur. */
    fun ouvrir(octets: ByteArray?, reponse: String = REPONSE, motDePasse: String = MOT_DE_PASSE): List<Contenu> =
        requireNotNull(PageDeSauvegarde.lire(requireNotNull(octets) { "pas de fichier" })) { "ce n'est pas une sauvegarde" }.ouvrir(reponse, motDePasse)
}

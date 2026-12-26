// SPDX-License-Identifier: GPL-3.0-only
package fr.trousseau.coffre

import android.app.Activity
import android.app.AlertDialog
import android.app.KeyguardManager
import android.content.Intent
import android.hardware.biometrics.BiometricManager.Authenticators
import android.hardware.biometrics.BiometricPrompt
import android.os.CancellationSignal
import android.os.Looper
import android.os.UserManager
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyPermanentlyInvalidatedException
import android.security.keystore.KeyProperties
import android.security.keystore.UserNotAuthenticatedException
import java.io.File
import java.io.IOException
import java.io.InputStream
import java.io.OutputStream
import java.security.GeneralSecurityException
import java.security.Key
import java.security.KeyStoreSpi
import java.security.Provider
import java.security.SecureRandom
import java.security.Security
import java.security.UnrecoverableKeyException
import java.security.cert.Certificate
import java.security.spec.AlgorithmParameterSpec
import java.time.Duration
import java.util.Collections
import java.util.Date
import java.util.concurrent.Executor
import javax.crypto.Cipher
import javax.crypto.IllegalBlockSizeException
import javax.crypto.KeyGeneratorSpi
import javax.crypto.SecretKey
import javax.crypto.spec.SecretKeySpec
import kotlin.concurrent.thread
import org.junit.After
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertSame
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Robolectric
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config
import org.robolectric.annotation.Implementation
import org.robolectric.annotation.Implements
import org.robolectric.annotation.RealObject
import org.robolectric.shadow.api.Shadow
import org.robolectric.shadows.ShadowAlertDialog

/** Fausse fenêtre du système : garde ce que le code lui demande, et laisse le test répondre. */
@Implements(BiometricPrompt::class)
class FausseFenetre {
    @RealObject lateinit var vraie: BiometricPrompt
    lateinit var signal: CancellationSignal
    lateinit var rappel: BiometricPrompt.AuthenticationCallback
    lateinit var chiffreur: Cipher

    @Implementation
    fun authenticate(crypto: BiometricPrompt.CryptoObject, annulation: CancellationSignal, fil: Executor, r: BiometricPrompt.AuthenticationCallback) {
        chiffreur = crypto.cipher!!; signal = annulation; rappel = r; ouvertes += this
    }

    fun bonDoigt() = rappel.onAuthenticationSucceeded(Shadow.newInstanceOf(BiometricPrompt.AuthenticationResult::class.java))

    companion object { val ouvertes = mutableListOf<FausseFenetre>() }
}

/** Faux AndroidKeyStore en mémoire : mêmes noms et mêmes appels que le vrai, mais il ne demande pas d'empreinte. */
class FauxMagasin : KeyStoreSpi() {
    override fun engineGetKey(alias: String, motDePasse: CharArray?): Key? { panne?.let { throw it }; return cles[alias] }
    override fun engineDeleteEntry(alias: String) { cles.remove(alias) }
    override fun engineLoad(flux: InputStream?, motDePasse: CharArray?) {}
    override fun engineContainsAlias(alias: String) = alias in cles
    override fun engineIsKeyEntry(alias: String) = alias in cles
    override fun engineIsCertificateEntry(alias: String) = false
    override fun engineAliases() = Collections.enumeration(cles.keys)
    override fun engineSize() = cles.size
    override fun engineGetCertificate(alias: String): Certificate? = null
    override fun engineGetCertificateChain(alias: String): Array<Certificate>? = null
    override fun engineGetCertificateAlias(c: Certificate): String? = null
    override fun engineGetCreationDate(alias: String): Date? = null
    override fun engineSetKeyEntry(a: String, k: Key, m: CharArray?, c: Array<Certificate>?) = throw UnsupportedOperationException()
    override fun engineSetKeyEntry(a: String, k: ByteArray, c: Array<Certificate>?) = throw UnsupportedOperationException()
    override fun engineSetCertificateEntry(a: String, c: Certificate) = throw UnsupportedOperationException()
    override fun engineStore(flux: OutputStream?, motDePasse: CharArray?) = throw UnsupportedOperationException()

    companion object {
        val cles = mutableMapOf<String, SecretKey>()
        var panne: Exception? = null
        var reglages: KeyGenParameterSpec? = null
        var creations = 0
        fun installer() { retirer(); cles.clear(); panne = null; reglages = null; creations = 0; Security.addProvider(FauxFournisseur()) }
        fun retirer() = Security.removeProvider("AndroidKeyStore")
    }
}

class FauxGenerateur : KeyGeneratorSpi() {
    override fun engineInit(hasard: SecureRandom?) = throw UnsupportedOperationException()
    override fun engineInit(taille: Int, hasard: SecureRandom?) = throw UnsupportedOperationException()
    override fun engineInit(reglages: AlgorithmParameterSpec, hasard: SecureRandom?) { FauxMagasin.reglages = reglages as KeyGenParameterSpec }
    override fun engineGenerateKey(): SecretKey {
        Thread.sleep(20) // le vrai composant de sécurité prend son temps
        return SecretKeySpec(ByteArray(32).also(SecureRandom()::nextBytes), "AES")
            .also { FauxMagasin.creations++; FauxMagasin.cles[FauxMagasin.reglages!!.keystoreAlias] = it }
    }
}

/** Une clé matérielle qui existe toujours, mais dont Android refuse de se servir. */
fun cleQuiRefuse(raison: Exception) = object : SecretKey {
    override fun getAlgorithm() = "AES"
    override fun getFormat() = "RAW"
    override fun getEncoded(): ByteArray = throw raison
}

/** L'erreur du composant de sécurité, telle qu'Android la range dans la cause des siennes. Ce constructeur n'est pas public. */
fun erreurDeLaPuce(code: Int): Exception =
    android.security.KeyStoreException::class.java.getConstructor(Int::class.java, String::class.java).newInstance(code, "essai")

class FauxFournisseur : Provider("AndroidKeyStore", 1.0, "essai") {
    init {
        put("KeyStore.AndroidKeyStore", FauxMagasin::class.java.name)
        put("KeyGenerator.AES", FauxGenerateur::class.java.name)
    }
}

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [36], shadows = [FausseFenetre::class])
class EmpreinteTest {
    private val app get() = RuntimeEnvironment.getApplication()
    private val faits = mutableListOf<ByteArray>()
    private var renonce = 0

    private fun tourner(ms: Long = 0) = shadowOf(Looper.getMainLooper()).idleFor(Duration.ofMillis(ms))
    private fun ouverture(cle: ByteArray = ByteArray(32) { 9 }) = Ouverture(Cipher.getInstance("AES/GCM/NoPadding")) { cle }
    private fun demande(etat: EtatCle = EtatCle.Prete(ouverture()), nom: String? = "Banque", faire: (ByteArray) -> Unit = { faits += it.copyOf() }) =
        Demande("Trousseau", nom, etat, faire) { renonce++ }
    private fun ecran() = Robolectric.buildActivity(Activity::class.java).setup().get()
    private fun fenetre() = FausseFenetre.ouvertes.single()
    private fun message() = ShadowAlertDialog.getLatestAlertDialog()?.takeIf(AlertDialog::isShowing)
        ?.let { shadowOf(it).message.toString() }
    private fun toucherOk() { ShadowAlertDialog.getLatestAlertDialog().getButton(AlertDialog.BUTTON_POSITIVE).performClick(); tourner() }

    @Before fun preparer() {
        FausseFenetre.ouvertes.clear(); ShadowAlertDialog.reset()
        FauxMagasin.installer()
        shadowOf(app.getSystemService(KeyguardManager::class.java)).setIsDeviceSecure(true)
    }

    @After fun ranger() { FauxMagasin.retirer() }

    // ----- la fenêtre d'empreinte -----

    @Test fun fenetreDemandeeAvecLesBonsReglages() {
        val o = ouverture()
        InviteEmpreinte(ecran()).montrer(demande(EtatCle.Prete(o)))
        val f = fenetre()
        assertSame(o.chiffreur, f.chiffreur)
        assertEquals(Authenticators.BIOMETRIC_STRONG or Authenticators.DEVICE_CREDENTIAL, f.vraie.allowedAuthenticators)
        assertFalse(f.vraie.isConfirmationRequired)
        assertEquals("Trousseau", f.vraie.title); assertEquals("Banque", f.vraie.subtitle)
        f.rappel.onAuthenticationFailed() // mauvais doigt : la fenêtre reste ouverte
        assertEquals(0, faits.size)
        f.bonDoigt()
        f.rappel.onAuthenticationError(BiometricPrompt.BIOMETRIC_ERROR_CANCELED, "trop tard")
        assertEquals(1, faits.size); assertEquals(0, renonce); assertNull(message())
    }

    @Test fun cleEffaceeAussitotApresUsage() {
        val cle = ByteArray(32) { 9 }; var fini = 0
        InviteEmpreinte(ecran()) { fini++ }.montrer(demande(EtatCle.Prete(ouverture(cle))) {
            faits += it.copyOf(); assertEquals("fini après coup", 0, fini)
        })
        fenetre().bonDoigt()
        assertArrayEquals(ByteArray(32) { 9 }, faits.single())
        assertArrayEquals(ByteArray(32), cle); assertEquals(1, fini)
        val prevu = shadowOf(Looper.getMainLooper()).lastScheduledTaskTime // le garde-fou de 80 s n'y est plus
        assertTrue("la demande reste en mémoire jusqu'à $prevu", prevu < Duration.ofSeconds(60))
    }

    @Test fun uneDemandePeutEnOuvrirUneAutre() {
        val invite = InviteEmpreinte(ecran())
        invite.montrer(demande { invite.montrer(demande()) })
        val premiere = fenetre(); premiere.bonDoigt()
        val seconde = FausseFenetre.ouvertes.last()
        assertFalse(seconde.signal.isCanceled); assertEquals(0, renonce)
        seconde.bonDoigt(); assertEquals(1, faits.size); assertEquals(0, renonce)
    }

    /** Android 15 et 16, Vérification d'identité : le bouton « Annuler » répond sur un fil Binder avec un texte nul. */
    @Test fun annulerHorsDuFilPrincipalAvecTexteNul() {
        var fil: Thread? = null; var panne: Throwable? = null
        InviteEmpreinte(ecran()).montrer(Demande("Trousseau", null, EtatCle.Prete(ouverture()), { faits += it }) { renonce++; fil = Thread.currentThread() })
        tourner(2_000)
        thread { try { fenetre().rappel.onAuthenticationError(BiometricPrompt.BIOMETRIC_ERROR_USER_CANCELED, null) } catch (e: Throwable) { panne = e } }.join()
        tourner()
        assertNull(panne); assertEquals(1, renonce); assertSame(Looper.getMainLooper().thread, fil); assertNull(message())
    }

    @Test fun reponseTardiveDUneAncienneFenetreIgnoree() {
        var a = 0; var b = 0; var utilisee = 0
        val invite = InviteEmpreinte(ecran())
        val ancienne = Ouverture(Cipher.getInstance("AES/GCM/NoPadding")) { utilisee++; ByteArray(32) { 9 } }
        invite.montrer(Demande("Trousseau", "A", EtatCle.Prete(ancienne), { faits += it }) { a++ })
        invite.montrer(Demande("Trousseau", "B", EtatCle.Prete(ouverture()), { faits += it }) { b++ })
        val (premiere, seconde) = FausseFenetre.ouvertes
        assertTrue(premiere.signal.isCanceled); assertEquals(1, a)
        premiere.rappel.onAuthenticationError(BiometricPrompt.BIOMETRIC_ERROR_CANCELED, "annulé")
        premiere.bonDoigt()
        assertEquals("la nouvelle demande attend toujours", 0, b); assertEquals(0, faits.size); assertFalse(seconde.signal.isCanceled)
        assertEquals("la clé n'est même pas sortie", 0, utilisee)
        tourner(81_000) // le système n'a jamais répondu
        assertTrue(seconde.signal.isCanceled); assertEquals(1, b); assertEquals(1, a)
    }

    @Test fun messagesSelonLErreur() {
        fun lu(code: Int, texte: String?, attente: Long = 2_000): String? {
            FausseFenetre.ouvertes.clear(); renonce = 0
            InviteEmpreinte(ecran()).montrer(demande())
            tourner(attente); fenetre().rappel.onAuthenticationError(code, texte)
            val m = message()
            assertEquals("la suite attend que le message soit lu", if (m == null) 1 else 0, renonce)
            if (m != null) { tourner(200_000); assertEquals("le message attend d'être lu", m, message()); toucherOk() }
            assertEquals(1, renonce); assertNull(message())
            return m
        }
        assertNull(lu(BiometricPrompt.BIOMETRIC_ERROR_USER_CANCELED, "x"))
        assertNull(lu(BiometricPrompt.BIOMETRIC_ERROR_TIMEOUT, "x"))
        assertTrue(lu(BiometricPrompt.BIOMETRIC_ERROR_LOCKOUT, "x")!!.contains("30 secondes"))
        assertTrue(lu(BiometricPrompt.BIOMETRIC_ERROR_LOCKOUT_PERMANENT, "x")!!.contains("avec votre code"))
        assertEquals("texte du système", lu(BiometricPrompt.BIOMETRIC_ERROR_VENDOR, "texte du système"))
        assertEquals(InviteEmpreinte.PANNE, lu(BiometricPrompt.BIOMETRIC_ERROR_VENDOR, null))
        assertEquals(0, faits.size)
    }

    /** Trop vite pour une main : Android l'a refermée. On la rouvre une fois sans rien dire ; ensuite, on explique. */
    @Test fun fenetreRefermeeParLeSysteme() {
        val o = ouverture(); val invite = InviteEmpreinte(ecran())
        invite.montrer(demande(EtatCle.Prete(o)))
        val premiere = fenetre()
        tourner(100); premiere.rappel.onAuthenticationError(BiometricPrompt.BIOMETRIC_ERROR_USER_CANCELED, "x")
        assertNull(message()); assertEquals(0, renonce)
        premiere.bonDoigt(); assertEquals("trop tard pour la première", 0, faits.size)
        tourner(500)
        val seconde = FausseFenetre.ouvertes.last()
        assertEquals(2, FausseFenetre.ouvertes.size); assertSame(o.chiffreur, seconde.chiffreur)
        premiere.rappel.onAuthenticationError(BiometricPrompt.BIOMETRIC_ERROR_CANCELED, "x")
        assertEquals(0, renonce); assertFalse(seconde.signal.isCanceled)
        tourner(100); seconde.rappel.onAuthenticationError(BiometricPrompt.BIOMETRIC_ERROR_USER_CANCELED, "x")
        assertEquals(InviteEmpreinte.REFERMEE, message()); assertEquals(0, renonce)
        tourner(5_000); assertEquals("pas de troisième", 2, FausseFenetre.ouvertes.size)
        toucherOk(); assertEquals(1, renonce)

        FausseFenetre.ouvertes.clear(); invite.montrer(demande())
        tourner(100); fenetre().rappel.onAuthenticationError(BiometricPrompt.BIOMETRIC_ERROR_CANCELED, "x")
        tourner(500); FausseFenetre.ouvertes.last().bonDoigt()
        assertEquals("la seconde fenêtre marche comme la première", 1, faits.size); assertEquals(1, renonce)

        FausseFenetre.ouvertes.clear(); invite.montrer(demande())
        tourner(100); fenetre().rappel.onAuthenticationError(BiometricPrompt.BIOMETRIC_ERROR_CANCELED, "x")
        invite.annuler(); tourner(500) // écran quitté entre les deux
        assertEquals(1, FausseFenetre.ouvertes.size); assertEquals(2, renonce)
    }

    @Test fun pannesPendantLOuverture() {
        fun lu(finir: () -> ByteArray = { ByteArray(32) { 9 } }, faire: (ByteArray) -> Unit = {}): String? {
            FausseFenetre.ouvertes.clear(); renonce = 0; val cles = mutableListOf<ByteArray>()
            val o = Ouverture(Cipher.getInstance("AES/GCM/NoPadding")) { finir().also(cles::add) }
            InviteEmpreinte(ecran()).montrer(demande(EtatCle.Prete(o), faire = faire))
            fenetre().bonDoigt()
            assertTrue("clé effacée même en cas d'erreur", cles.all { c -> c.all { it == 0.toByte() } })
            val m = message(); assertEquals(0, renonce); toucherOk(); assertEquals(1, renonce)
            return m
        }
        assertEquals(InviteEmpreinte.PANNE, lu({ throw IllegalBlockSizeException() }))
        assertEquals(InviteEmpreinte.PLUS_DE_PLACE, lu({ throw IOException() }))
        assertEquals(InviteEmpreinte.PLUS_DE_PLACE, lu { throw IOException() })
        assertEquals(InviteEmpreinte.FICHE_ABIMEE, lu { cle -> Enveloppe.ouvrir(cle, "fiche-1", ByteArray(60)) })
        assertEquals(InviteEmpreinte.FICHE_ABIMEE, lu { error("contenu illisible") })
    }

    /** La fiche est supprimée dans l'appli pendant que le clavier attend le doigt. */
    @Test fun ficheSupprimeeEntreTemps() {
        shadowOf(app.getSystemService(UserManager::class.java)).setUserUnlocked(true); Coffre.oublier()
        val coffre = Coffre.de(app)
        val id = coffre.enregistrer(coffre.preparerCle(creer = true).cle(), null,
            Contenu(Categorie.MOT_DE_PASSE, "Banque", mapOf(Partie.MOT_DE_PASSE to "Tulipe-42"))).id
        InviteEmpreinte(ecran()).montrer(demande(coffre.preparerCle(creer = false)) { coffre.ouvrir(it, id); faits += it })
        coffre.supprimer(id)
        fenetre().bonDoigt()
        assertEquals(InviteEmpreinte.FICHE_ABIMEE, message()); assertEquals(0, faits.size)
        toucherOk(); assertEquals(1, renonce)
    }

    @Test fun ecranFermePendantQueLaCleSePrepare() {
        val c = Robolectric.buildActivity(Activity::class.java).setup(); c.pause().stop().destroy()
        InviteEmpreinte(c.get()).montrer(demande())
        assertEquals(0, FausseFenetre.ouvertes.size); assertEquals(1, renonce)
    }

    @Test fun coffreIndisponibleExpliqueSansFenetre() {
        for (etat in listOf(EtatCle.ClePerdue, EtatCle.SansVerrouillage, EtatCle.PasEncoreDeverrouille, EtatCle.Panne(IOException()))) {
            renonce = 0
            val invite = InviteEmpreinte(ecran()); invite.montrer(demande(etat))
            assertEquals(etat.message, message()); assertTrue(etat.message.isNotBlank())
            tourner(200_000); assertNotNull("le message attend d'être lu", message())
            invite.annuler(); assertNull(message()); assertEquals(1, renonce)
        }
        assertEquals(0, FausseFenetre.ouvertes.size)
    }

    // ----- l'activité transparente -----

    private fun activite() = Robolectric.buildActivity(EmpreinteActivity::class.java).setup().windowFocusChanged(true)

    @Test fun activiteDeBoutEnBout() {
        EmpreinteActivity.lancer(app, demande())
        val intention = shadowOf(app).nextStartedActivity
        assertEquals(EmpreinteActivity::class.java.name, intention.component!!.className)
        assertNull("rien dans l'Intent", intention.extras)
        assertEquals(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TASK or Intent.FLAG_ACTIVITY_NO_ANIMATION, intention.flags)
        val c = Robolectric.buildActivity(EmpreinteActivity::class.java).create()
        c.start().postCreate(null).resume()
        assertEquals("pas avant d'être affichée : Android refermerait la fenêtre", 0, FausseFenetre.ouvertes.size)
        c.visible().windowFocusChanged(true); assertEquals(1, FausseFenetre.ouvertes.size)
        c.windowFocusChanged(false); c.pause().resume(); c.windowFocusChanged(true); tourner(2_000)
        assertEquals("une seule fenêtre", 1, FausseFenetre.ouvertes.size)
        tourner(9_000); assertEquals(0, renonce) // la garde de 8 s ne coupe pas une fenêtre ouverte
        assertFalse(c.get().isFinishing)
        fenetre().bonDoigt()
        assertEquals(1, faits.size); assertTrue(c.get().isFinishing)
        c.pause().stop().destroy(); assertEquals(1, faits.size); assertEquals(0, renonce)
    }

    @Test fun activiteDontLAffichageNEstPasAnnonce() {
        EmpreinteActivity.lancer(app, demande())
        val c = Robolectric.buildActivity(EmpreinteActivity::class.java).create().start().postCreate(null).resume()
        tourner(500); c.pause(); tourner(2_000); assertEquals("en pause", 0, FausseFenetre.ouvertes.size)
        c.resume(); tourner(1_100); assertEquals(1, FausseFenetre.ouvertes.size)
        fenetre().bonDoigt(); assertEquals(1, faits.size); assertTrue(c.get().isFinishing)
    }

    @Test fun activiteQuiNeSOuvrePas() {
        EmpreinteActivity.lancer(app, demande())
        tourner(8_100) // lancement refusé en silence par Android
        assertEquals(1, renonce)
        assertTrue(Robolectric.buildActivity(EmpreinteActivity::class.java).create().get().isFinishing) // demande déjà close
        // créée mais jamais au premier plan : on rend la main, et elle se ferme sans rien montrer si elle finit par venir
        EmpreinteActivity.lancer(app, demande())
        val c = Robolectric.buildActivity(EmpreinteActivity::class.java).create()
        tourner(8_100); assertEquals(2, renonce)
        c.start().resume(); assertEquals(0, FausseFenetre.ouvertes.size); assertTrue(c.get().isFinishing); assertEquals(2, renonce)
    }

    /** Touché deux fois : la seconde demande arrive avant qu'Android n'ait créé le premier écran. */
    @Test fun deuxTouchersRapides() {
        for (dAbordDetruit in listOf(true, false)) { // Android fait l'un ou l'autre
            FausseFenetre.ouvertes.clear(); faits.clear(); renonce = 0
            EmpreinteActivity.lancer(app, demande(nom = "A")); tourner(150)
            EmpreinteActivity.lancer(app, demande(nom = "B"))
            val premier = Robolectric.buildActivity(EmpreinteActivity::class.java).create().start().postCreate(null).resume()
            if (dAbordDetruit) premier.pause().stop().destroy()
            val second = activite()
            if (!dAbordDetruit) premier.pause().stop().destroy()
            assertEquals("B", fenetre().vraie.subtitle); assertFalse(fenetre().signal.isCanceled)
            fenetre().bonDoigt()
            assertEquals(1, faits.size); assertEquals("A seulement", 1, renonce); assertTrue(second.get().isFinishing)
            second.pause().stop().destroy()
        }
    }

    @Test fun activiteDetruite() {
        EmpreinteActivity.lancer(app, demande())
        Robolectric.buildActivity(EmpreinteActivity::class.java).create().destroy() // avant d'avoir pu montrer la fenêtre
        tourner(8_100); assertEquals(1, renonce)
        EmpreinteActivity.lancer(app, demande())
        activite().pause().stop().destroy() // fenêtre ouverte
        assertTrue(fenetre().signal.isCanceled); assertEquals(2, renonce)
        fenetre().bonDoigt(); assertEquals("trop tard", 0, faits.size)
        EmpreinteActivity.lancer(app, demande(EtatCle.ClePerdue))
        val c = activite() // message ouvert
        assertNotNull(message()); c.pause().stop().destroy(); tourner()
        assertNull(message()); assertEquals(3, renonce)
    }

    @Test fun activiteFermeeApresLectureDuMessage() {
        EmpreinteActivity.lancer(app, demande(EtatCle.ClePerdue))
        val a = activite().get()
        assertFalse(a.isFinishing); assertEquals(0, renonce)
        toucherOk(); assertTrue(a.isFinishing); assertEquals(1, renonce)
    }

    // ----- la clé du coffre -----

    private val fichier get() = File(app.noBackupFilesDir, "coffre/cle.bin")
    private fun EtatCle.cle() = (this as EtatCle.Prete).ouverture.let { it.finir(it.chiffreur) }

    @Test fun cleCreeeAvecLesBonsReglagesPuisRetrouvee() {
        val premiere = CleCoffre(app).preparer(coffreVide = true).cle()
        with(FauxMagasin.reglages!!) {
            assertEquals("trousseau.coffre.v1", keystoreAlias); assertEquals(256, keySize)
            assertArrayEquals(arrayOf(KeyProperties.BLOCK_MODE_GCM), blockModes)
            assertTrue(isUserAuthenticationRequired); assertEquals(0, userAuthenticationValidityDurationSeconds)
            assertEquals(KeyProperties.AUTH_BIOMETRIC_STRONG or KeyProperties.AUTH_DEVICE_CREDENTIAL, userAuthenticationType)
            assertFalse(isInvalidatedByBiometricEnrollment); assertFalse(isStrongBoxBacked); assertFalse(isUnlockedDeviceRequired)
        }
        assertEquals(32, premiere.size); assertEquals(61L, fichier.length())
        assertFalse("la clé du coffre n'est pas écrite en clair", String(fichier.readBytes(), Charsets.ISO_8859_1).contains(String(premiere, Charsets.ISO_8859_1)))
        val materielle = FauxMagasin.cles.values.single()
        assertArrayEquals(premiere, CleCoffre(app).preparer(coffreVide = false).cle())
        assertArrayEquals("coffre vide mais déjà créé : même clé", premiere, CleCoffre(app).preparer(coffreVide = true).cle())
        assertSame("jamais recréée", materielle, FauxMagasin.cles.values.single())
    }

    @Test fun premierEssaiAnnulePuisReussi() {
        assertTrue(CleCoffre(app).preparer(coffreVide = true) is EtatCle.Prete) // fenêtre annulée : finir n'est pas appelé
        assertFalse(fichier.exists())
        val cle = CleCoffre(app).preparer(coffreVide = true).cle()
        assertArrayEquals(cle, CleCoffre(app).preparer(coffreVide = false).cle())
    }

    @Test fun clePerdueRienNEstEfface() {
        CleCoffre(app).preparer(coffreVide = true).cle()
        val avant = fichier.readBytes(); val materielle = FauxMagasin.cles.toMap()
        FauxMagasin.cles.clear() // verrouillage de l'écran retiré
        assertEquals(EtatCle.ClePerdue, CleCoffre(app).preparer(coffreVide = false))
        FauxMagasin.cles["trousseau.coffre.v1"] = cleQuiRefuse(KeyPermanentlyInvalidatedException())
        assertEquals(EtatCle.ClePerdue, CleCoffre(app).preparer(coffreVide = false))
        FauxMagasin.cles.putAll(materielle)
        assertArrayEquals(avant, fichier.readBytes())
        assertTrue("fichier disparu : perdu, et non recréé", fichier.delete())
        assertEquals(EtatCle.ClePerdue, CleCoffre(app).preparer(coffreVide = false))
        assertEquals(materielle, FauxMagasin.cles)
    }

    @Test fun clePerdueMaisCoffreVideOnRepartDeZero() {
        var ancienne = CleCoffre(app).preparer(coffreVide = true).cle()
        for (raison in listOf(null, KeyPermanentlyInvalidatedException())) {
            if (raison == null) FauxMagasin.cles.clear() else FauxMagasin.cles["trousseau.coffre.v1"] = cleQuiRefuse(raison)
            val neuve = CleCoffre(app).preparer(coffreVide = true).cle()
            assertFalse(ancienne.contentEquals(neuve))
            assertArrayEquals(neuve, CleCoffre(app).preparer(coffreVide = false).cle())
            ancienne = neuve
        }
        FauxMagasin.cles.clear(); shadowOf(app.getSystemService(KeyguardManager::class.java)).setIsDeviceSecure(false)
        assertEquals("dire de remettre un code", EtatCle.SansVerrouillage, CleCoffre(app).preparer(coffreVide = true))
    }

    /** « Enregistrer » touché deux fois sur un coffre neuf. */
    @Test fun deuxCreationsEnMemeTemps() {
        val (a, b) = List(2) { (CleCoffre(app).preparer(coffreVide = true) as EtatCle.Prete).ouverture }
        val cle = a.finir(a.chiffreur)
        assertThrows("cle.bin n'est jamais écrasé", IllegalStateException::class.java) { b.finir(b.chiffreur) }
        assertArrayEquals(cle, CleCoffre(app).preparer(coffreVide = false).cle())
    }

    @Test fun pannePassagereNEstPasUnePerte() {
        CleCoffre(app).preparer(coffreVide = true).cle()
        val materielle = FauxMagasin.cles.toMap()
        FauxMagasin.cles["trousseau.coffre.v1"] = cleQuiRefuse(UserNotAuthenticatedException())
        assertTrue(CleCoffre(app).preparer(coffreVide = false) is EtatCle.Panne)
        FauxMagasin.cles.putAll(materielle)
        FauxMagasin.panne = UnrecoverableKeyException("blob")
        assertTrue(CleCoffre(app).preparer(coffreVide = false) is EtatCle.Panne)
        FauxMagasin.panne = null
        assertTrue(CleCoffre(app).preparer(coffreVide = false) is EtatCle.Prete)
        assertEquals("rien n'est recréé", materielle, FauxMagasin.cles)
    }

    @Test fun telephoneSansCodeOuPasEncoreDeverrouille() {
        shadowOf(app.getSystemService(KeyguardManager::class.java)).setIsDeviceSecure(false)
        assertEquals(EtatCle.SansVerrouillage, CleCoffre(app).preparer(coffreVide = true))
        assertTrue(FauxMagasin.cles.isEmpty())
        shadowOf(app.getSystemService(UserManager::class.java)).setUserUnlocked(false)
        assertEquals(EtatCle.PasEncoreDeverrouille, CleCoffre(app).preparer(coffreVide = false))
    }

    // ----- le chiffrement des fiches -----

    @Test fun enveloppe() {
        val cle = Enveloppe.nouvelleCle(); val clair = "motdepasse=exemple-1".toByteArray()
        val a = Enveloppe.sceller(cle, "fiche-1", clair); val b = Enveloppe.sceller(cle, "fiche-1", clair)
        assertFalse(a.contentEquals(b))
        assertArrayEquals(clair, Enveloppe.ouvrir(cle, "fiche-1", a))
        fun refuse(bloc: () -> Unit) = assertThrows(GeneralSecurityException::class.java) { bloc() }
        refuse { Enveloppe.ouvrir(cle, "fiche-2", a) }
        refuse { Enveloppe.ouvrir(Enveloppe.nouvelleCle(), "fiche-1", a) }
        refuse { Enveloppe.ouvrir(cle, "fiche-1", a.copyOf(a.size - 1)) }
        refuse { Enveloppe.ouvrir(cle, "fiche-1", a.copyOf().also { it[20] = (it[20] + 1).toByte() }) }
        refuse { Enveloppe.ouvrir(cle, "fiche-1", ByteArray(3)) }
    }
}

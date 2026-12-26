// SPDX-License-Identifier: GPL-3.0-only
package fr.trousseau.coffre

import android.app.KeyguardManager
import android.os.UserManager
import android.provider.Settings
import android.security.keystore.KeyPermanentlyInvalidatedException
import java.io.IOException
import java.nio.file.Files
import java.security.GeneralSecurityException
import java.security.InvalidKeyException
import java.security.ProviderException
import java.security.UnrecoverableKeyException
import javax.crypto.Cipher
import kotlin.concurrent.thread
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Test
import org.robolectric.Shadows.shadowOf

/** La règle d'or : tant qu'une fiche est scellée, rien ne touche à la clé matérielle ni à cle.bin. Et on n'est jamais coincé. */
class CleTest : BancCoffre() {
    private val alias = "trousseau.coffre.v1"
    private var demarrages = 1

    private fun redemarrer() {
        Settings.Global.putInt(app.contentResolver, Settings.Global.BOOT_COUNT, ++demarrages)
        relancer()
    }
    private fun refuser(raison: Exception) { FauxMagasin.cles[alias] = cleQuiRefuse(raison) }
    private fun puce(code: Int) = InvalidKeyException("Keystore operation failed", erreurDeLaPuce(code))
    private fun EtatCle.finir() = (this as EtatCle.Prete).ouverture.let { it.finir(it.chiffreur) }

    /** Ce qui peut arriver à la clé, et ce que le coffre doit en dire. */
    private class Accident(val nom: String, val etat: String, val arrive: () -> Unit)
    private val accidents = listOf(
        Accident("rien", "Prete") {},
        Accident("clé matérielle absente", "ClePerdue") { FauxMagasin.cles.clear() },
        Accident("clé matérielle morte", "ClePerdue") { refuser(KeyPermanentlyInvalidatedException()) },
        Accident("magasin en panne", "Panne") { FauxMagasin.panne = UnrecoverableKeyException("essai").apply { initCause(erreurDeLaPuce(4)) } },
        Accident("puce occupée", "Panne") { refuser(puce(-49)) },
        Accident("cle.bin absent", "ClePerdue") { assertTrue(fichierCle.delete()) },
        Accident("cle.bin vide", "ClePerdue") { fichierCle.writeBytes(ByteArray(0)) },
        Accident("cle.bin coupé", "ClePerdue") { fichierCle.writeBytes(fichierCle.readBytes().copyOf(20)) },
        Accident("cle.bin plus récent que l'appli", "Panne") { fichierCle.writeBytes(fichierCle.readBytes().also { it[0] = 2 }) },
        Accident("cle.bin impossible à ouvrir", "Panne") {
            fichierCle.delete(); Files.createSymbolicLink(fichierCle.toPath(), fichierCle.toPath().fileName)
        },
        Accident("pas encore déverrouillé", "PasEncoreDeverrouille") {
            shadowOf(app.getSystemService(UserManager::class.java)).setUserUnlocked(false)
        },
        Accident("verrouillage retiré, clé matérielle effacée", "ClePerdue") {
            shadowOf(app.getSystemService(KeyguardManager::class.java)).setIsDeviceSecure(false); FauxMagasin.cles.clear()
        },
    )

    private fun etat(creer: Boolean) = coffre.preparerCle(creer).javaClass.simpleName
    private fun disque() = dossier.listFiles()!!.filter { it.name != "cle.doute" }.sortedBy { it.name }
        .associate { it.name to try { it.readBytes().toList() } catch (e: IOException) { null } }

    @Test fun `fiche scellee - quoi qu'il arrive a la cle, rien n'est touche`() {
        for (accident in accidents) {
            val nom = accident.nom
            ouvrirLeBanc(); dossier.deleteRecursively()
            coffre.enregistrer(cle(), null, banque)
            accident.arrive()
            val materielle = FauxMagasin.cles.toMap(); val avant = disque(); FauxMagasin.creations = 0
            for (creer in listOf(true, false, true)) assertEquals(nom, accident.etat, etat(creer))
            Coffre.oublier()
            val apres = etat(creer = true)
            assertEquals(nom, accident.etat, apres)
            assertEquals("$nom : clé matérielle remplacée", materielle, FauxMagasin.cles); assertEquals(0, FauxMagasin.creations)
            assertEquals("$nom : fichiers changés", avant, disque())
        }
    }

    /** Le coffre ne se lit pas : il contient peut-être des fiches scellées, que cette clé ouvrira quand il se lira de nouveau. */
    @Test fun `coffre illisible - aucune cle n'est creee`() {
        val id = coffre.enregistrer(cle(), null, banque).id
        val materielle = FauxMagasin.cles.toMap(); val bon = fichier.readBytes(); FauxMagasin.creations = 0
        fichier.writeText("abîmé"); refuser(KeyPermanentlyInvalidatedException()); Coffre.oublier()
        assertEquals("ClePerdue", etat(creer = true)); assertEquals(0, FauxMagasin.creations)
        fichier.writeBytes(bon); FauxMagasin.cles.putAll(materielle); relancer()
        assertEquals(banque.propre(), coffre.ouvrir(cle(creer = false), id))
    }

    @Test fun `aucune fiche scellee - une cle morte est remplacee, une panne ne change rien`() {
        for (accident in accidents) {
            val nom = accident.nom
            ouvrirLeBanc(); dossier.deleteRecursively()
            val cle = cle()
            coffre.enregistrer(null, null, courriel)
            accident.arrive()
            val materielle = FauxMagasin.cles.toMap(); val avant = disque()
            assertEquals("$nom, depuis le clavier", accident.etat, etat(creer = false))
            assertEquals(avant, disque())
            if (accident.etat == "ClePerdue") {
                if (nom.startsWith("verrouillage")) { assertEquals(nom, "SansVerrouillage", etat(creer = true)); continue }
                val neuve = coffre.preparerCle(creer = true).finir()
                assertFalse(nom, cle.contentEquals(neuve))
                val id = coffre.enregistrer(neuve, null, banque).id
                relancer()
                assertEquals(nom, banque.propre(), coffre.ouvrir(cle(creer = false), id))
            } else {
                assertEquals(nom, accident.etat, etat(creer = true))
                assertEquals(nom, materielle, FauxMagasin.cles); assertEquals(nom, avant, disque())
            }
        }
    }

    @Test fun `la cle meurt entre la demande et l'empreinte`() {
        val premiere = (coffre.preparerCle(creer = true) as EtatCle.Prete).ouverture
        val morte = Cipher.getInstance("AES/GCM/NoPadding") // ce que devient l'opération : toute utilisation est refusée
        assertThrows(Exception::class.java) { premiere.finir(morte) }
        assertFalse("rien n'est écrit", fichierCle.exists())

        val id = coffre.enregistrer(cle(), null, banque).id
        val ouverture = (coffre.preparerCle(creer = false) as EtatCle.Prete).ouverture
        val avant = disque()
        assertThrows(Exception::class.java) { ouverture.finir(morte) }
        assertEquals(avant, disque())
        assertEquals("ce n'était que cette opération", banque.propre(), coffre.ouvrir(cle(creer = false), id))
    }

    @Test fun `enregistrer touche deux fois ne cree qu'une cle`() {
        repeat(5) {
            ouvrirLeBanc(); dossier.deleteRecursively(); coffre.charger()
            val ouvertures = java.util.Collections.synchronizedList(mutableListOf<Ouverture>())
            List(3) { thread { ouvertures += (coffre.preparerCle(creer = true) as EtatCle.Prete).ouverture } }.forEach(Thread::join)
            assertEquals(1, FauxMagasin.creations)
            val cle = ouvertures.random().let { it.finir(it.chiffreur) }
            assertArrayEquals(cle, cle(creer = false))
        }
    }

    @Test fun `une panne passagere ne remplace pas la cle d'une fenetre ouverte`() {
        val ouverte = (coffre.preparerCle(creer = true) as EtatCle.Prete).ouverture
        FauxMagasin.panne = UnrecoverableKeyException("essai").apply { initCause(erreurDeLaPuce(-49)) }
        coffre.preparerCle(creer = true) // « Enregistrer » touché une seconde fois, au mauvais moment
        FauxMagasin.panne = null
        val id = coffre.enregistrer(ouverte.finir(ouverte.chiffreur), null, banque).id
        relancer()
        assertEquals("la première fiche s'ouvre", banque.propre(), coffre.ouvrir(cle(creer = false), id))
    }

    @Test fun `cle du coffre abimee, une issue des le deuxieme essai`() {
        val id = coffre.enregistrer(cle(), null, banque).id
        val materielle = FauxMagasin.cles.toMap()
        fichierCle.writeBytes(fichierCle.readBytes().also { it[30] = (it[30] + 1).toByte() })
        assertThrows(GeneralSecurityException::class.java) { cle(creer = false) }
        assertEquals("rien ne l'ouvrira plus : le dire", EtatCle.ClePerdue, coffre.preparerCle(creer = true))
        assertEquals(materielle, FauxMagasin.cles); assertFalse(coffre.fiche(id)!!.aCompleter)
        coffre.abandonnerSecretsPerdus()
        coffre.importer(cle(), listOf(banque))
        relancer()
        assertEquals(banque.propre(), coffre.ouvrir(cle(creer = false), id))
    }

    @Test fun `cle morte remplacee, renoncer a l'empreinte ne fait pas echouer la suivante`() {
        coffre.enregistrer(cle(), null, banque)
        refuser(KeyPermanentlyInvalidatedException())
        coffre.abandonnerSecretsPerdus()
        coffre.preparerCle(creer = true) // la fenêtre s'ouvre, la personne renonce
        coffre.importer(cle(), listOf(banque))
        relancer()
        assertEquals(banque.propre(), coffre.ouvrir(cle(creer = false), coffre.fiches.single().id))
    }

    /** « Invalid key blob », après des mises à jour de Samsung : KeePassDX nº 1670. Aucun essai de plus n'y changera rien. */
    @Test fun `cle cassee par une mise a jour du telephone, une issue apres un redemarrage`() {
        redemarrer()
        val id = coffre.enregistrer(cle(), null, banque).id
        val bonne = FauxMagasin.cles.toMap()
        refuser(puce(-33))
        repeat(3) { assertEquals("peut-être passager", "Panne", etat(creer = true)); relancer() }
        FauxMagasin.cles.putAll(bonne); redemarrer()
        assertEquals("c'était passager", "Prete", etat(creer = false))
        refuser(puce(-33)); redemarrer()
        assertEquals("la première alerte est oubliée", "Panne", etat(creer = false))
        redemarrer()
        assertEquals("ClePerdue", etat(creer = true))
        assertFalse("la personne n'a encore rien décidé", coffre.fiches.single().aCompleter)
        coffre.abandonnerSecretsPerdus()
        coffre.importer(cle(), listOf(banque))
        redemarrer()
        assertEquals(banque.propre(), coffre.ouvrir(cle(creer = false), id))
    }

    @Test fun `une puce occupee ou un magasin en panne ne font jamais croire a une cle perdue`() {
        coffre.enregistrer(cle(), null, banque)
        // -31 et -41 : trop d'opérations, plus de mémoire. Android ne les dit pas passagères, mais elles peuvent l'être.
        for (raison in listOf(-48, -49, -26, 4, -31, -41, -38, -1000).map(::puce) + InvalidKeyException("essai") + ProviderException("essai")) {
            refuser(raison)
            repeat(3) { redemarrer(); assertEquals("$raison", "Panne", etat(creer = true)) }
        }
    }

    @Test fun `une cle effacee ou d'un autre coffre ne scelle rien`() {
        val cle = cle()
        val effacee = ByteArray(32)
        val ancienne = Enveloppe.nouvelleCle()
        for (avant in 0..1) {
            for (fausse in listOf(effacee, ancienne)) {
                assertThrows(GeneralSecurityException::class.java) { coffre.enregistrer(fausse, null, carte) }
                assertThrows(GeneralSecurityException::class.java) { coffre.importer(fausse, listOf(carte)) }
                assertThrows(GeneralSecurityException::class.java) { coffre.preparerSauvegarde(fausse, "Quel chat ?", "Moustache", "quatre mots jamais réunis") }
            }
            assertEquals(avant, coffre.fiches.size)
            coffre.enregistrer(cle, null, banque)
        }
        coffre.enregistrer(effacee, null, courriel) // rien à sceller
    }

    @Test fun `la cle effacee pendant l'enregistrement ne perd aucune fiche`() {
        val cle = cle()
        var refus = 0
        repeat(300) {
            val copie = cle.clone()
            val effaceur = thread { Thread.sleep(0, it * 3_000); copie.fill(0) } // l'écran se ferme, la clé est effacée
            try { coffre.enregistrer(copie, null, mdp("Site $it", "secret-$it")) } catch (e: GeneralSecurityException) { refus++ }
            effaceur.join()
        }
        assertEquals(300 - refus, coffre.fiches.size)
        for (f in coffre.fiches) assertEquals(f.nom.replace("Site ", "secret-"), coffre.ouvrir(cle, f.id).parties[Partie.MOT_DE_PASSE])
    }

    @Test fun `cle perdue puis coffre refait, l'ancienne cle ne sert plus`() {
        val ancienne = cle()
        coffre.enregistrer(ancienne, null, banque)
        val fenetre = (coffre.preparerCle(creer = false) as EtatCle.Prete).ouverture
        FauxMagasin.cles.clear()
        coffre.abandonnerSecretsPerdus()
        val neuve = cle()
        assertNotEquals(ancienne.toList(), neuve.toList())
        assertThrows("gardée par un écran resté ouvert", GeneralSecurityException::class.java) { coffre.enregistrer(ancienne, null, carte) }
        assertThrows("rendue par une fenêtre restée ouverte", IllegalStateException::class.java) { fenetre.finir(fenetre.chiffreur) }
        val id = coffre.enregistrer(neuve, null, carte).id
        relancer()
        assertEquals(carte.propre(), coffre.ouvrir(cle(creer = false), id))
    }
}

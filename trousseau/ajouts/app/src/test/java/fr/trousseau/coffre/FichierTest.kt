// SPDX-License-Identifier: GPL-3.0-only
package fr.trousseau.coffre

import java.io.File
import java.io.IOException
import java.nio.file.Files
import java.nio.file.Paths
import java.security.GeneralSecurityException
import java.util.concurrent.atomic.AtomicBoolean
import kotlin.concurrent.thread
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertSame
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Test

/** Coupures, disque plein, fichiers abîmés, écritures simultanées : on retrouve l'ancien coffre ou le nouveau, rien d'autre. */
class FichierTest : BancCoffre() {
    private val File.neuf get() = File("$path.neuf")

    /** Un fichier qui existe, mais que le système refuse d'ouvrir : ici, un lien qui se désigne lui-même. */
    private fun bloquer(f: File, pendant: () -> Unit) {
        val cote = File(dossier, "cote")
        Files.move(f.toPath(), cote.toPath())
        Files.createSymbolicLink(f.toPath(), f.toPath().fileName)
        try { pendant() } finally { Files.delete(f.toPath()); Files.move(cote.toPath(), f.toPath()) }
    }

    @Test fun `coupure a n'importe quel moment d'un enregistrement`() {
        val cle = cle()
        coffre.enregistrer(cle, null, banque)
        val avant = fichier.readBytes()
        coffre.enregistrer(cle, null, carte)
        val apres = fichier.readBytes()
        for (n in 0..apres.size) { // le nouveau fichier en partie écrit, puis entier mais pas encore à sa place
            fichier.writeBytes(avant); fichier.neuf.writeBytes(apres.copyOf(n))
            relancer()
            assertEquals("$n octets écrits", listOf(banque.propre()), coffre.toutOuvrir(cle))
        }
        coffre.enregistrer(cle, null, courriel)
        relancer()
        assertEquals("le reste d'une coupure ne gêne pas la suite", listOf(banque.propre(), courriel.propre()), coffre.toutOuvrir(cle))
    }

    @Test fun `photos du dossier prises pendant les ecritures, toutes s'ouvrent`() {
        val cle = cle()
        val photos = mutableListOf<ByteArray>()
        val fini = AtomicBoolean()
        val photographe = thread { while (!fini.get()) if (fichier.exists()) photos += fichier.readBytes() }
        repeat(150) { coffre.enregistrer(cle, null, mdp("Site $it", "secret-$it")) }
        fini.set(true); photographe.join()
        var derniere = 0
        for (p in photos.distinctBy { it.size }) {
            fichier.writeBytes(p)
            assertTrue(relancer() is EtatCoffre.Lu)
            assertTrue(coffre.fiches.size >= derniere); derniere = coffre.fiches.size
            assertEquals(List(derniere) { "secret-$it" }, coffre.toutOuvrir(cle).map { it.parties[Partie.MOT_DE_PASSE] })
        }
        assertTrue("${photos.size} photos", derniere > 0)
    }

    @Test fun `fichier coupe a n'importe quelle longueur, jamais pris pour un coffre vide`() {
        val cle = cle()
        coffre.enregistrer(cle, null, banque)
        val entier = fichier.readBytes()
        for (n in entier.indices) {
            val coupe = entier.copyOf(n)
            fichier.writeBytes(coupe)
            assertSame("$n octets", EtatCoffre.Illisible, relancer())
            assertThrows(IOException::class.java) { coffre.enregistrer(cle, null, carte) }
            assertThrows(IOException::class.java) { coffre.importer(cle, listOf(carte)) }
            assertArrayEquals(coupe, fichier.readBytes())
        }
    }

    @Test fun `un bit change n'importe ou, aucun secret ne disparait sans rien dire`() {
        val cle = cle()
        val attendues = listOf(banque, carte, courriel).associate { coffre.enregistrer(cle, null, it).nom to it.propre() }
        val entier = fichier.readBytes()
        for (i in entier.indices) for (bit in listOf(1, 32)) {
            fichier.writeBytes(entier.copyOf().also { it[i] = (it[i].toInt() xor bit).toByte() })
            if (relancer() == EtatCoffre.Illisible) continue
            assertEquals(3, coffre.fiches.size)
            assertTrue("octet $i : une fiche a perdu son secret", coffre.fiches.none { it.aCompleter })
            val intactes = coffre.fiches.count { f ->
                try { coffre.ouvrir(cle, f.id) == attendues[f.nom] } catch (e: GeneralSecurityException) { false }
            }
            assertTrue("octet $i : $intactes fiches intactes sur 3", intactes >= 2)
        }
    }

    /** Trop de fichiers ouverts, droits perdus, disque malade : « ne s'ouvre pas » n'est pas « n'existe pas ». */
    @Test fun `un fichier qui ne s'ouvre pas n'est jamais pris pour absent`() {
        val cle = cle()
        val id = coffre.enregistrer(cle, null, banque).id
        bloquer(fichier) {
            assertSame(EtatCoffre.Illisible, relancer())
            assertThrows(IOException::class.java) { coffre.enregistrer(null, null, courriel) }
        }
        relancer()
        bloquer(fichierCle) {
            assertTrue(coffre.preparerCle(creer = true) is EtatCle.Panne)
            coffre.abandonnerSecretsPerdus()
            assertFalse("une panne n'est pas une perte", coffre.fiches.single().aCompleter)
        }
        relancer()
        assertEquals(banque.propre(), coffre.ouvrir(cle(creer = false), id))
    }

    @Test fun `disque plein, le coffre reste comme avant puis tout remarche`() {
        fun plein(f: File) { f.neuf.delete(); Files.createSymbolicLink(f.neuf.toPath(), Paths.get("/dev/full")) }
        dossier.mkdirs()
        plein(fichierCle)
        val essai = (coffre.preparerCle(creer = true) as EtatCle.Prete).ouverture
        assertThrows(IOException::class.java) { essai.finir(essai.chiffreur) }
        assertFalse(fichierCle.exists())
        fichierCle.neuf.delete()

        val cle = cle()
        coffre.enregistrer(cle, null, banque)
        val avant = fichier.readBytes()
        for (essaye in listOf({ coffre.enregistrer(cle, null, carte) }, { coffre.importer(cle, listOf(carte)) }, { coffre.supprimer(coffre.fiches[0].id) })) {
            plein(fichier)
            assertThrows(IOException::class.java) { essaye() }
            assertArrayEquals(avant, fichier.readBytes())
            assertEquals(listOf("Banque des Exemples"), coffre.fiches.map { it.nom })
        }
        fichier.neuf.delete()
        coffre.enregistrer(cle, null, carte)
        relancer()
        assertEquals(listOf(banque.propre(), carte.propre()), coffre.toutOuvrir(cle(creer = false)))
    }

    @Test fun `la cle du coffre n'est rendue que si elle est sur le disque`() {
        val essai = (coffre.preparerCle(creer = true) as EtatCle.Prete).ouverture
        File(fichierCle, "x").mkdirs() // un dossier à sa place : rien ne peut y être écrit
        assertThrows(IOException::class.java) { essai.finir(essai.chiffreur) }
    }

    @Test fun `mise en place refusee, le coffre reste comme avant`() {
        val cle = cle()
        coffre.enregistrer(cle, null, banque)
        fichier.delete(); File(fichier, "x").mkdirs()
        assertThrows(IOException::class.java) { coffre.enregistrer(cle, null, carte) }
        assertEquals(listOf("Banque des Exemples"), coffre.fiches.map { it.nom })
    }

    @Test fun `le clavier et l'appli ecrivent en meme temps, rien ne se perd`() {
        val cle = cle()
        val ids = List(20) { coffre.enregistrer(cle, null, mdp("Site $it", "secret-$it")).id }
        listOf(
            thread { repeat(200) { coffre.noterUsage(ids[it % 20], "fr.exemple.a${it % 7}") } },
            thread { repeat(50) { coffre.enregistrer(cle, null, mdp("Neuf $it", "neuf-$it")) } },
            thread { repeat(50) { coffre.enregistrer(cle, ids[it % 10], mdp("Change $it", "change-$it")) } },
            thread { repeat(50) { coffre.preparerCle(creer = it % 2 == 0); coffre.charger() } },
        ).forEach(Thread::join)
        coffre.noterUsage(ids[0], "fin")
        attendre { coffre.fiche(ids[0])!!.applis.first() == "fin" }
        val enMemoire = coffre.fiches
        relancer()
        assertEquals("le disque dit la même chose que la mémoire", enMemoire, coffre.fiches)
        assertTrue(ids.all { id -> coffre.fiche(id)!!.applis.isNotEmpty() })
        val valeurs = coffre.toutOuvrir(cle).map { it.parties[Partie.MOT_DE_PASSE] }.toSet()
        assertEquals(List(10) { "secret-${it + 10}" } + List(50) { "neuf-$it" } + List(10) { "change-${it + 40}" }, valeurs.sortedBy { v ->
            listOf("secret", "neuf", "change").indexOf(v!!.substringBefore('-')) * 1000 + v.substringAfter('-').toInt()
        })
    }

    @Test fun `un coffre plus recent que l'appli n'est abime par aucune porte`() {
        val cle = cle()
        val id = coffre.enregistrer(cle, null, banque).id
        val materielle = FauxMagasin.cles.toMap(); val emballee = fichierCle.readBytes()
        val ici = fichier.readText()
        for (recent in listOf(ici.replace("\"v\":1", "\"v\":2"), ici.replaceFirst("{", "{\"dossiers\":[],"), ici.replace("MOT_DE_PASSE", "WIFI"))) {
            fichier.writeText(recent)
            assertSame(EtatCoffre.Illisible, relancer())
            assertThrows(IOException::class.java) { coffre.enregistrer(cle, null, carte) }
            assertThrows(IOException::class.java) { coffre.enregistrer(null, id, courriel) }
            assertThrows(IOException::class.java) { coffre.importer(cle, listOf(carte)) }
            assertThrows(IOException::class.java) { coffre.supprimer(id) }
            assertThrows(IOException::class.java) { coffre.abandonnerSecretsPerdus() }
            coffre.noterUsage(id, "fr.exemple"); Thread.sleep(50)
            assertTrue(coffre.preparerCle(creer = true) is EtatCle.Prete)
            assertEquals(recent, fichier.readText())
        }
        assertEquals(materielle, FauxMagasin.cles); assertArrayEquals(emballee, fichierCle.readBytes())
    }

    @Test fun `un fichier redevenu lisible n'est pas mis de cote`() {
        coffre.enregistrer(cle(), null, banque)
        bloquer(fichier) { assertSame(EtatCoffre.Illisible, relancer()) }
        coffre.mettreDeCoteFichierIllisible() // choisi par la personne, mais la panne est passée
        assertEquals(listOf("Banque des Exemples"), coffre.fiches.map { it.nom })
        assertTrue(fichier.exists())
    }

    @Test fun `une panne de lecture s'oublie d'elle-meme quand on revient`() {
        coffre.enregistrer(null, null, courriel)
        bloquer(fichier) { assertSame(EtatCoffre.Illisible, relancer()) }
        coffre.chargerPlusTard()
        attendre { coffre.fiches.isNotEmpty() }
    }

    @Test fun `mettre de cote deux fois garde les deux fichiers`() {
        for (abime in listOf("premier", "second")) {
            fichier.apply { parentFile!!.mkdirs() }.writeText(abime)
            assertSame(EtatCoffre.Illisible, relancer())
            coffre.mettreDeCoteFichierIllisible()
            assertNotNull(coffre.enregistrer(null, null, courriel))
        }
        assertEquals(setOf("premier", "second"), dossier.listFiles()!!.filter { "illisible" in it.name }.map { it.readText() }.toSet())
    }
}

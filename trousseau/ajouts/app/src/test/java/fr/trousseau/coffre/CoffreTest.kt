// SPDX-License-Identifier: GPL-3.0-only
package fr.trousseau.coffre

import android.os.UserManager
import java.io.File
import java.io.IOException
import java.security.GeneralSecurityException
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertSame
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Test
import org.robolectric.Shadows.shadowOf

/** Ce que le coffre promet aux écrans et au clavier. */
class CoffreTest : BancCoffre() {
    @Test fun `trois fiches ecrites puis relues par un autre processus`() {
        val cle = cle()
        val ids = listOf(banque, carte, courriel).map { coffre.enregistrer(cle, null, it).id }
        relancer()
        assertEquals(3, coffre.fiches.size)
        val relue = cle(creer = false)
        assertEquals(" Tulipe-42 zkQ!é ", coffre.ouvrir(relue, ids[0]).parties[Partie.MOT_DE_PASSE])
        assertEquals("marie.exemple", coffre.ouvrir(relue, ids[0]).parties[Partie.IDENTIFIANT])
        assertEquals(mapOf(Partie.NUMERO to "4242424242424242", Partie.EXPIRATION to "05/2031", Partie.CVC to "737",
            Partie.TITULAIRE to "MARIE EXEMPLE"), coffre.ouvrir(relue, ids[1]).parties)
        assertEquals("marie@exemple.fr", coffre.ouvrir(relue, ids[2]).parties[Partie.EMAIL])
    }

    @Test fun `le fichier ne montre que ce qui se voit sans empreinte`() {
        val cle = cle()
        listOf(banque, carte, courriel).forEach { coffre.enregistrer(cle, null, it) }
        val octets = dossier.walk().filter { it.isFile }.joinToString("\n") { it.readBytes().toString(Charsets.ISO_8859_1) }
        for (secret in listOf("Tulipe", "42424242", "4242 4242", "05/2031", "MARIE EXEMPLE")) assertFalse(secret, secret in octets)
        for (visible in listOf("Banque des Exemples", "marie.exemple", "4242", "marie@exemple.fr")) assertTrue(visible, visible in octets)
        assertFalse("rien dans la sauvegarde de HeliBoard", app.filesDir.walk().any { "coffre" in it.name })
    }

    @Test fun `modifier garde l'identite de la fiche et son usage`() {
        val cle = cle()
        val id = coffre.enregistrer(cle, null, banque).id
        coffre.noterUsage(id, "fr.banque.exemple")
        attendre { coffre.fiche(id)!!.applis.isNotEmpty() }
        coffre.enregistrer(cle, id, Contenu(Categorie.MOT_DE_PASSE, "Banque", banque.parties + (Partie.MOT_DE_PASSE to "Neuf-2027-xyz")))
        relancer()
        val fiche = coffre.fiches.single()
        assertEquals(listOf(id, "Banque", listOf("fr.banque.exemple")), listOf(fiche.id, fiche.nom, fiche.applis))
        assertEquals("Neuf-2027-xyz", coffre.ouvrir(cle(false), id).parties[Partie.MOT_DE_PASSE])
        coffre.supprimer(id)
        relancer()
        assertTrue(coffre.fiches.isEmpty())
    }

    @Test fun `un e-mail s'enregistre sans cle, un mot de passe jamais`() {
        coffre.enregistrer(null, null, courriel)
        assertThrows(IllegalArgumentException::class.java) { coffre.enregistrer(null, null, banque) }
        assertEquals(listOf("Perso"), coffre.fiches.map { it.nom })
        assertTrue("aucune clé créée", FauxMagasin.cles.isEmpty())
    }

    @Test fun `le clavier ne cree jamais la cle`() {
        coffre.enregistrer(null, null, courriel)
        assertEquals(EtatCle.ClePerdue, coffre.preparerCle(creer = false))
        assertTrue(FauxMagasin.cles.isEmpty())
    }

    @Test fun `cle perdue, rien n'est efface avant que la personne le demande`() {
        val cle = cle()
        val id = coffre.enregistrer(cle, null, banque).id
        coffre.enregistrer(null, null, courriel)
        FauxMagasin.cles.clear() // verrouillage de l'écran retiré
        relancer()
        assertEquals(EtatCle.ClePerdue, coffre.preparerCle(creer = true))
        assertEquals(2, coffre.fiches.size)
        coffre.abandonnerSecretsPerdus()
        assertEquals("noms et identifiants restent", listOf("Banque des Exemples marie.exemple true", "Perso marie@exemple.fr false"),
            coffre.fiches.map { "${it.nom} ${it.visible} ${it.aCompleter}" })
        val neuve = cle()
        assertNotEquals(cle.toList(), neuve.toList())
        assertEquals(mapOf(Partie.IDENTIFIANT to "marie.exemple"), coffre.ouvrir(neuve, id).parties)
        val bilan = coffre.importer(neuve, listOf(banque, carte, courriel))
        assertEquals(listOf(2, 1), listOf(bilan.ajoutees, bilan.dejaLa))
        assertEquals("la fiche à compléter a retrouvé son secret, sans doublon", listOf("Banque des Exemples", "Perso", "Carte bleue"), coffre.fiches.map { it.nom })
        assertEquals(" Tulipe-42 zkQ!é ", coffre.ouvrir(neuve, id).parties[Partie.MOT_DE_PASSE])
    }

    @Test fun `une sauvegarde plus ancienne ne remplace rien`() {
        val cle = cle()
        val id = coffre.enregistrer(cle, null, banque).id
        val ancienne = Contenu(Categorie.MOT_DE_PASSE, banque.nom, banque.parties + (Partie.MOT_DE_PASSE to "L'ancien-2024"))
        repeat(2) { coffre.importer(cle, listOf(ancienne, banque)) } // deux fois : toujours une seule copie
        assertEquals(listOf("Banque des Exemples", "Banque des Exemples (sauvegarde)"), coffre.fiches.map { it.nom })
        assertEquals(" Tulipe-42 zkQ!é ", coffre.ouvrir(cle, id).parties[Partie.MOT_DE_PASSE])
        assertEquals("L'ancien-2024", coffre.ouvrir(cle, coffre.fiches[1].id).parties[Partie.MOT_DE_PASSE])
    }

    @Test fun `tant que la cle marche, aucun secret n'est abandonne`() {
        coffre.enregistrer(cle(), null, banque)
        coffre.abandonnerSecretsPerdus()
        assertFalse(coffre.fiches.single().aCompleter)
    }

    @Test fun `mettre de cote un coffre qui se lit ne fait rien`() {
        coffre.enregistrer(cle(), null, banque)
        coffre.mettreDeCoteFichierIllisible() // le clavier l'a relu pendant que la question était à l'écran
        assertEquals(listOf("Banque des Exemples"), coffre.fiches.map { it.nom })
        assertTrue(fichier.exists())
    }

    @Test fun `fichier illisible, on n'ecrit jamais par-dessus`() {
        coffre.enregistrer(cle(), null, banque)
        val abime = fichier.readText().dropLast(20)
        fichier.writeText(abime)
        Coffre.oublier()
        assertSame(EtatCoffre.Illisible, coffre.charger())
        assertThrows(IOException::class.java) { coffre.enregistrer(null, null, courriel) }
        assertEquals("la clé n'est ni remplacée ni créée", 1, FauxMagasin.cles.size)
        assertTrue(coffre.preparerCle(creer = true) is EtatCle.Prete)
        assertEquals(abime, fichier.readText())
        coffre.mettreDeCoteFichierIllisible()
        coffre.enregistrer(null, null, courriel)
        assertEquals(abime, File(dossier, "coffre-illisible-1.json").readText())
    }

    @Test fun `un coffre d'une version plus recente est laisse intact`() {
        dossier.mkdirs()
        fichier.writeText("""{"v":2,"fiches":[]}""")
        assertSame(EtatCoffre.Illisible, coffre.charger())
    }

    @Test fun `ecriture impossible, le coffre reste comme avant`() {
        val cle = cle()
        coffre.enregistrer(cle, null, banque)
        val avant = fichier.readText()
        File(fichier.path + ".neuf").mkdirs() // le nouveau fichier ne peut pas être créé
        assertThrows(IOException::class.java) { coffre.enregistrer(cle, null, carte) }
        assertEquals(avant, fichier.readText())
        assertEquals(1, coffre.fiches.size)
    }

    @Test fun `avant le premier deverrouillage, rien n'est lu ni ecrit`() {
        shadowOf(app.getSystemService(UserManager::class.java)).setUserUnlocked(false)
        assertSame(EtatCoffre.PasLu, coffre.charger())
        assertEquals(EtatCle.PasEncoreDeverrouille, coffre.preparerCle(creer = true))
        assertThrows(IOException::class.java) { coffre.enregistrer(null, null, courriel) }
        shadowOf(app.getSystemService(UserManager::class.java)).setUserUnlocked(true)
        assertTrue(coffre.charger() is EtatCoffre.Lu)
    }

    @Test fun `une fiche deplacee sous un autre identifiant ne s'ouvre pas`() {
        val cle = cle()
        val a = coffre.enregistrer(cle, null, banque)
        val b = coffre.enregistrer(cle, null, carte)
        fichier.writeText(fichier.readText().replace(a.id, "x").replace(b.id, a.id).replace("\"x\"", "\"${b.id}\""))
        relancer()
        assertThrows(GeneralSecurityException::class.java) { coffre.ouvrir(cle, a.id) }
    }

    @Test fun `importer n'ajoute que ce qui manque`() {
        val cle = cle()
        coffre.enregistrer(cle, null, banque)
        coffre.enregistrer(null, null, courriel)
        val bilan = coffre.importer(cle, listOf(banque, carte, courriel, carte))
        assertEquals(listOf(1, 3), listOf(bilan.ajoutees, bilan.dejaLa))
        assertEquals(setOf(banque.propre(), carte.propre(), courriel.propre()), coffre.toutOuvrir(cle).toSet())
    }

    @Test fun `ordre pour le clavier - trois recentes, puis de A a Z`() {
        fun fiche(nom: String, modifiee: Long, utilisee: Long = 0, vararg applis: String) =
            Fiche(nom, Categorie.MOT_DE_PASSE, nom, "", ByteArray(1), modifiee, utilisee, applis.toList())
        val fiches = listOf(
            fiche("Zoo", 1), fiche("école", 1), fiche("Banque", 1, 5, "a.b"), fiche("Neuve", 9), fiche("Ancien", 1, 3, "c.d"),
            fiche("Mairie", 1), fiche("Perdue", 20).copy(scelle = null),
        )
        fun ordre(appli: String?) = fiches.pour(appli).map { it.nom }
        assertEquals(listOf("Ancien", "Neuve", "Banque", "école", "Mairie", "Zoo"), ordre("c.d")) // l'appli d'abord, puis le plus récent
        assertEquals(listOf("Neuve", "Banque", "Ancien", "école", "Mairie", "Zoo"), ordre(null))
        assertEquals(listOf("Ancien", "Banque", "école", "Mairie", "Neuve", "Perdue", "Zoo"), fiches.parNom().map { it.nom })
    }

    @Test fun `un e-mail n'a rien de scelle et reste propose au clavier`() {
        val email = Fiche("1", Categorie.EMAIL, "Personnel", "marie@exemple.fr", null, 1)
        assertEquals(listOf(email), listOf(email).pour("a.b"))
    }

    @Test fun `rien de prive dans un journal`() {
        val fiche = coffre.enregistrer(cle(), null, banque)
        assertEquals("Fiche(${fiche.id})", "$fiche")
        assertEquals("Contenu(MOT_DE_PASSE)", "$banque")
    }
}

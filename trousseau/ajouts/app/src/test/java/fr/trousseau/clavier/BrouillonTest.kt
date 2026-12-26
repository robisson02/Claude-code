// SPDX-License-Identifier: GPL-3.0-only
package fr.trousseau.clavier

import fr.trousseau.coffre.Categorie
import fr.trousseau.coffre.Contenu
import fr.trousseau.coffre.Fiche
import fr.trousseau.coffre.Partie
import org.junit.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertNotEquals
import kotlin.test.assertNull
import kotlin.test.assertTrue

/** Ce qui décide du formulaire, sans l'écran : ce qui manque, ce qui a changé, ce qui sera enregistré. */
class BrouillonTest {
    private fun neuf(categorie: Categorie, vararg valeurs: Pair<Ligne, String>) =
        Brouillon(null, Contenu(categorie, "", emptyMap())).apply { for ((ligne, texte) in valeurs) ecrire(ligne, texte) }
    private val carte = Contenu(Categorie.CARTE, "Carte bleue", mapOf(Partie.NUMERO to "4242424242424242", Partie.EXPIRATION to "05/2031", Partie.CVC to "737"))

    @Test fun ceQuiManque() {
        val b = neuf(Categorie.CARTE, Ligne.EXPIRATION to "13")
        assertEquals(Ligne.NOM, b.premierManque); assertNull(b.erreur(Ligne.NOM), "rien n'est reproché avant « Enregistrer »")
        assertFalse(b.verifier())
        assertEquals("Donnez un nom à cette fiche.", b.erreur(Ligne.NOM)); assertEquals("Écrivez le numéro de la carte.", b.erreur(Ligne.NUMERO))
        assertEquals("Écrivez la date comme sur la carte : 05/31.", b.erreur(Ligne.EXPIRATION)); assertNull(b.erreur(Ligne.CODE))
        // le message s'en va, et revient, à mesure qu'on corrige
        b.ecrire(Ligne.NOM, "C"); assertNull(b.erreur(Ligne.NOM)); b.ecrire(Ligne.NOM, "  "); assertEquals("Donnez un nom à cette fiche.", b.erreur(Ligne.NOM))
        b.ecrire(Ligne.NOM, "Carte"); b.ecrire(Ligne.NUMERO, "4"); b.ecrire(Ligne.EXPIRATION, "")
        assertTrue(b.verifier()); assertNull(b.premierManque)
        // une ligne qui était juste n'est pas reprise pendant qu'on l'écrit
        b.ecrire(Ligne.EXPIRATION, "0"); assertNull(b.erreur(Ligne.EXPIRATION)); assertFalse(b.verifier())
        assertEquals("Écrivez le mot de passe.", neuf(Categorie.MOT_DE_PASSE, Ligne.NOM to "Banque").apply { verifier() }.erreur(Ligne.MOT_DE_PASSE))
        assertEquals("Écrivez l'adresse.", neuf(Categorie.EMAIL, Ligne.NOM to "Perso", Ligne.ADRESSE to " ").apply { verifier() }.erreur(Ligne.ADRESSE))
    }

    @Test fun doutes() {
        fun numero(n: String) = neuf(Categorie.CARTE, Ligne.NUMERO to n).doute
        assertNull(numero("4242424242424242")); assertEquals(Ligne.NUMERO, numero("4242424242424241")); assertEquals(Ligne.NUMERO, numero("4242"))
        for (bonne in listOf("marie@exemple.fr", " marie.d'exemple+essai@sous.exemple.co.uk ")) assertNull(neuf(Categorie.EMAIL, Ligne.ADRESSE to bonne).doute, bonne)
        for (douteuse in listOf("marie", "marie@exemple", "marie@", "@exemple.fr", "marie exemple@exemple.fr", "marie@exemple..fr", "marie@exemple.fr."))
            assertEquals(Ligne.ADRESSE, neuf(Categorie.EMAIL, Ligne.ADRESSE to douteuse).doute, douteuse)
        assertNull(neuf(Categorie.MOT_DE_PASSE, Ligne.MOT_DE_PASSE to "x").doute)
        // un numéro déjà confirmé n'est plus discuté tant qu'on n'y touche pas
        val ancienne = Brouillon("1", Contenu(Categorie.CARTE, "Vieille", mapOf(Partie.NUMERO to "1234")))
        ancienne.ecrire(Ligne.NOM, "Ancienne"); assertNull(ancienne.doute); ancienne.ecrire(Ligne.NUMERO, "12345"); assertEquals(Ligne.NUMERO, ancienne.doute)
    }

    @Test fun ceQuiAChange() {
        val b = Brouillon("1", carte)
        assertEquals("0531", b.valeur(Ligne.EXPIRATION)); assertFalse(b.modifie); assertEquals(carte, b.contenu)
        b.ecrire(Ligne.NOM, "Carte bleue "); assertFalse(b.modifie, "une espace au bout n'est pas une modification")
        b.ecrire(Ligne.CODE, "738"); assertTrue(b.modifie); b.ecrire(Ligne.CODE, "737"); assertFalse(b.modifie)
        // une date que nous ne savons pas lire, venue d'une ancienne sauvegarde
        val bizarre = Brouillon("1", Contenu(Categorie.CARTE, "C", mapOf(Partie.NUMERO to "4242424242424242", Partie.EXPIRATION to "mai 2031")))
        assertFalse(bizarre.modifie); assertFalse(bizarre.verifier()); assertEquals(Ligne.EXPIRATION, bizarre.premierManque)
        assertFalse(neuf(Categorie.EMAIL).modifie); assertTrue(neuf(Categorie.EMAIL, Ligne.ADRESSE to "m").modifie)
    }

    @Test fun ceQuiSeraEnregistre() {
        val b = neuf(Categorie.MOT_DE_PASSE, Ligne.NOM to " Banque ", Ligne.IDENTIFIANT to " marie.exemple ", Ligne.MOT_DE_PASSE to " tulipe 42 ")
        assertEquals(Contenu(Categorie.MOT_DE_PASSE, "Banque", mapOf(Partie.IDENTIFIANT to "marie.exemple", Partie.MOT_DE_PASSE to " tulipe 42 ")), b.contenu)
        val c = neuf(Categorie.CARTE, Ligne.NOM to "Carte", Ligne.NUMERO to "4242424242424242", Ligne.EXPIRATION to "0531")
        assertEquals(mapOf(Partie.NUMERO to "4242424242424242", Partie.EXPIRATION to "05/2031"), c.contenu.parties)
    }

    @Test fun motDePassePropose() {
        val b = neuf(Categorie.MOT_DE_PASSE); assertNull(b.tirage)
        b.proposer(); val premier = b.valeur(Ligne.MOT_DE_PASSE)
        assertEquals(16, premier.length); assertEquals(16, b.tirage!!.longueur); assertTrue(b.tirage!!.symboles)
        b.proposer(16, true); assertNotEquals(premier, b.valeur(Ligne.MOT_DE_PASSE))
        b.proposer(40, false); assertEquals(40, b.valeur(Ligne.MOT_DE_PASSE).length); assertTrue(b.valeur(Ligne.MOT_DE_PASSE).all { it.isLetterOrDigit() })
        b.ecrire(Ligne.NOM, "Banque"); assertEquals(40, b.tirage!!.longueur)
        b.ecrire(Ligne.MOT_DE_PASSE, "tulipe"); assertNull(b.tirage, "retouché à la main : la réglette ne doit plus l'écraser")
    }

    @Test fun rienDansUnJournal() {
        val b = Brouillon("1", carte)
        for (objet in listOf(b, b.contenu, Session.Ouverte("1", carte, 0))) assertFalse("42424242" in "$objet" || "bleue" in "$objet", "$objet")
    }

    @Test fun recherche() {
        fun fiche(nom: String, visible: String, categorie: Categorie = Categorie.MOT_DE_PASSE) = Fiche(nom, categorie, nom, visible, null, 0)
        val fiches = listOf(fiche("Énergie d'Essai", "client 00412"), fiche("Banque des Exemples", "marie.exemple"), fiche("Cœur de Ville", ""),
            fiche("Carte bleue", "4242", Categorie.CARTE), fiche("Perso", "Marie@exemple.fr", Categorie.EMAIL))
        fun trouve(texte: String) = fiches.chercher(texte).map { it.nom }
        assertEquals(listOf("Énergie d'Essai"), trouve("energie")); assertEquals(listOf("Énergie d'Essai"), trouve("ÉNERGIE")); assertEquals(listOf("Énergie d'Essai"), trouve("d’essai"))
        assertEquals(listOf("Banque des Exemples", "Perso"), trouve("marie")); assertEquals(listOf("Perso"), trouve("exemple.fr"))
        assertEquals(listOf("Banque des Exemples"), trouve(" exemples  BANQUE ")); assertEquals(listOf("Cœur de Ville"), trouve("coeur"))
        assertEquals(listOf("Carte bleue"), trouve("4242")); assertEquals(emptyList(), trouve("zèbre"))
    }
}

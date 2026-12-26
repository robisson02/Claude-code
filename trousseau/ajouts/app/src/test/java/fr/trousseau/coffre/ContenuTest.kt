// SPDX-License-Identifier: GPL-3.0-only
package fr.trousseau.coffre

import java.security.SecureRandom
import java.text.Normalizer
import java.util.Base64
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Test

/** Cartes, générateur et sauvegarde : rien d'Android. Numéros d'essai publiés par Stripe, tout le reste est inventé. */
class ContenuTest {
    @Test fun `numeros de carte`() {
        assertEquals("4242 4242 4242 4242", Carte.grouper("4242424242424242"))
        assertEquals("3782 822463 10005", Carte.grouper("378282246310005"))
        assertEquals("3782 8", Carte.grouper("37828"))
        assertEquals("4242 42", Carte.grouper("424242"))
        for (bon in listOf("4242 4242 4242 4242", "4000056655665556", "378282246310005", "5555555555554444")) assertTrue(bon, Carte.plausible(bon))
        for (faux in listOf("4242424242424241", "4242", "", "2442424242424242")) assertFalse(faux, Carte.plausible(faux))
        assertEquals("4242", Carte.fin("4242 4242 4242 4242"))
    }

    @Test fun `dates d'expiration`() {
        for (s in listOf("05/31", "5/31", "0531", "05/2031", "052031", "05 / 31", "05-31", " 05.31 ", "5 2031")) assertEquals(s, "05/2031", Carte.expiration(s))
        for (s in listOf("", "13/31", "00/31", "531", "05/1", "05/311", "05/31/12", "mai 31", "05/1931", "31")) assertEquals(s, null, Carte.expiration(s))
    }

    @Test fun generateur() {
        repeat(300) {
            val n = 8 + it % 57
            val mdp = Generateur.motDePasse(n)
            assertEquals(n, mdp.length)
            assertTrue(mdp, mdp.any(Char::isLowerCase) && mdp.any(Char::isUpperCase) && mdp.any(Char::isDigit) && mdp.any { c -> !c.isLetterOrDigit() })
            assertFalse(mdp, mdp.any { c -> c in "0Oo1lI" })
            assertTrue(Generateur.motDePasse(n, symboles = false).all(Char::isLetterOrDigit))
        }
        assertEquals(8, Generateur.motDePasse(3).length)
        assertEquals(1000, List(1000) { Generateur.motDePasse(16) }.toSet().size)
    }

    private val phrase = "quatre mots jamais réunis"
    private val fiches = listOf(
        Contenu(Categorie.MOT_DE_PASSE, "Banque « des » Exemples", mapOf(Partie.IDENTIFIANT to "marie", Partie.MOT_DE_PASSE to "é\"\\ €😀 ")),
        Contenu(Categorie.CARTE, "Carte bleue", mapOf(Partie.NUMERO to "4242424242424242", Partie.EXPIRATION to "05/2031", Partie.CVC to "737")),
        Contenu(Categorie.EMAIL, "Perso", mapOf(Partie.EMAIL to "marie@exemple.fr")),
    )

    @Test fun `sauvegarde, aller et retour`() {
        val octets = AncienFichier.chiffrer(fiches, phrase)
        assertTrue(AncienneSauvegarde.reconnait(octets))
        val texte = octets.decodeToString()
        assertTrue(texte, "\"format\":\"trousseau\"" in texte && "\"iter\":600000" in texte)
        assertFalse("Banque" in texte || "marie" in texte)
        assertEquals(fiches, AncienneSauvegarde.dechiffrer(octets, phrase))
        assertEquals("é en deux morceaux", fiches, AncienneSauvegarde.dechiffrer(octets, Normalizer.normalize(phrase, Normalizer.Form.NFD)))
        assertThrows(MauvaisSecret::class.java) { AncienneSauvegarde.dechiffrer(octets, "$phrase.") }
    }

    /** Fait par le code de docs/coffre/index.html (WebCrypto), avec le code « Clé d'été 2026 ! ». */
    private val duCoffreWeb = """{"v":1,"kdf":"PBKDF2-SHA256","iter":600000,"salt":"RKhWOirc5TeLIkfl4EoVhw==","iv":"4LZkD05dhqMRnj79","ct":"gsDifmUz9HuIeeCskj4Yu0kei1lavqHkei4kmXnSCxDUZGJuUHLYWAQQSakSJk0WGJ8ORLwljE5XF9l0WfprZDTq5pUMbCNItCfOKnK2I6Ad/rDKMPy8RI9c2cwmg2RPYzicLA53tD1M6tOxXOVi32tt4sEJOdcPhc5pxvyXFWFYIDddRxIX0VQQwZTeZA=="}"""

    @Test fun `deux sauvegardes de la meme phrase n'ont ni le meme sel ni le meme tirage`() {
        val (une, autre) = List(2) { Json.parseToJsonElement(String(AncienFichier.chiffrer(emptyList(), "une phrase assez longue"))).jsonObject }
        for (champ in listOf("salt", "iv")) assertNotEquals(champ, une[champ], autre[champ])
    }

    @Test fun `les fichiers du coffre web se lisent aussi`() {
        val lues = AncienneSauvegarde.dechiffrer(duCoffreWeb.toByteArray(), "Clé d'été 2026 !")
        assertEquals(listOf(
            Contenu(Categorie.MOT_DE_PASSE, "Boutique Fictive", mapOf(Partie.MOT_DE_PASSE to "Az9!é€ x")),
            Contenu(Categorie.MOT_DE_PASSE, "Sans titre", mapOf(Partie.MOT_DE_PASSE to "autre-Mot_42")),
        ), lues)
        assertThrows(MauvaisSecret::class.java) { AncienneSauvegarde.dechiffrer(duCoffreWeb.toByteArray(), "Cle d'ete 2026 !") }
    }

    @Test fun `un autre fichier est refuse avant de demander la phrase`() {
        val bon = AncienFichier.chiffrer(emptyList(), phrase).decodeToString()
        val mauvais = listOf("", "[]", "{}", "bonjour", "null", bon.replace("\"v\":1", "\"v\":2"), bon.replace("600000", "10"),
            bon.replace("600000", "999999999"), bon.replace("trousseau", "autre"), bon.replace("SHA256", "SHA1"),
            bon.replace(Regex("\"iv\":\"[^\"]+\""), "\"iv\":\"***\""), bon.dropLast(3))
        for (m in mauvais) assertFalse(m, AncienneSauvegarde.reconnait(m.toByteArray()))
        val hasard = ByteArray(5000).also { SecureRandom().nextBytes(it) }
        assertFalse(AncienneSauvegarde.reconnait(hasard))
        assertTrue(AncienneSauvegarde.reconnait(bon.toByteArray()))
        assertTrue(Base64.getEncoder().encodeToString(hasard).isNotEmpty())
    }
}

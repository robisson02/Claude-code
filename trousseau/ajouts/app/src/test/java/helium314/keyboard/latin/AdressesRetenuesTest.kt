// SPDX-License-Identifier: GPL-3.0-only
package helium314.keyboard.latin

import android.text.InputType
import android.view.inputmethod.EditorInfo
import fr.correcteurreel.ProfilUtilisateur
import fr.trousseau.coffre.Partie
import helium314.keyboard.latin.settings.Settings
import org.junit.After
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertNotEquals
import kotlin.test.assertTrue

/** Un site ou un e-mail tapé en entier revient, les fois suivantes, dès ses trois premières lettres. */
@RunWith(RobolectricTestRunner::class)
@Config(shadows = [ServiceBranche::class, AttenteSansLimite::class], qualifiers = BancClavier.TELEPHONE)
class AdressesRetenuesTest {
    private val texte = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_FLAG_AUTO_CORRECT
    private val banc = BancClavier(type = texte)
    private val clavier = banc.latinIME
    private val profil get() = banc.saisie!!.correcteur.profil

    @After fun reglagesDOrigine() {
        banc.reglage(Settings.PREF_ALWAYS_INCOGNITO_MODE, false).reglage(Settings.PREF_KEY_USE_PERSONALIZED_DICTS, true)
    }

    /** Le clavier quitte le champ précédent, sauf si la page passe elle-même au suivant ([redemarre]). */
    private fun ouvrir(type: Int = texte, paquet: String = "fr.exemple", options: Int = 0, redemarre: Boolean = false): BancClavier {
        if (!redemarre) {
            clavier.onFinishInputView(true)
            clavier.onFinishInput()
        }
        banc.ouvrirChamp("", type)
        ServiceBranche.infos.packageName = paquet
        ServiceBranche.infos.imeOptions = options
        clavier.onStartInput(ServiceBranche.infos, redemarre)
        clavier.onStartInputView(ServiceBranche.infos, redemarre)
        return banc.attendre(300)
    }

    /** Ce qui est retenu après avoir quitté le champ. */
    private fun retenues(): List<String> {
        ouvrir()
        return profil.adresses.toList().also { profil.adresses.clear() }
    }

    @Test fun `revient des la troisieme lettre, une seule fois, et ne s'ecrit jamais d'elle-meme`() {
        val email = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_EMAIL_ADDRESS
        val adresses = mapOf("marie.zubrec@exemple.fr" to "mar", "www.banque-des-exemples.fr" to "ban", "exemple-de-site.com" to "exe")
        for (adresse in adresses.keys) ouvrir().taper("$adresse ")
        for ((adresse, debut) in adresses) for (type in listOf(texte, texte or InputType.TYPE_TEXT_FLAG_CAP_SENTENCES, email)) {
            ouvrir(type).taper(debut.take(2))
            assertFalse(adresse in banc.suggestions, "« ${debut.take(2)} » : ${banc.suggestions}")
            banc.taper(debut.drop(2))
            assertEquals(1, banc.suggestions.count { it == adresse }, "« $debut » : ${banc.suggestions}")
            assertTrue(banc.suggestions.indexOf(adresse) < 2, "la bande montre trois mots : ${banc.suggestions}")
            assertNotEquals(adresse, banc.correctionPrevue)
            banc.taper(" ")
            assertFalse("." in banc.texte, banc.texte)

            ouvrir(type).taper(debut).choisir(adresse)
            assertEquals(adresse, banc.texte)
        }
        ouvrir().taper("mardi")
        assertFalse(banc.suggestions.any { '@' in it }, "${banc.suggestions}")
        ouvrir().taper("va sur ban").choisir("www.banque-des-exemples.fr").taper(", merci ")
        assertEquals("va sur www.banque-des-exemples.fr, merci ", banc.texte)
    }

    @Test fun `retenue seulement si elle est entiere et laissee telle quelle`() {
        ouvrir().taper("ecris a Marie@exemple.fr, puis va sur impots.gouv.fr. Merci ")
        assertEquals(listOf("marie@exemple.fr", "impots.gouv.fr"), retenues())
        ouvrir().taper("marie@exemple.fr") // le champ suivant, sans rien taper de plus
        assertEquals(listOf("marie@exemple.fr"), retenues())
        ouvrir().taper("marie@exemple.fr")
        ouvrir(InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_WEB_PASSWORD, redemarre = true).taper("abc")
        assertEquals(listOf("marie@exemple.fr"), retenues())
        ouvrir().taper("marie@exemple").toucheTexte(".com")
        assertEquals(listOf("marie@exemple.com"), retenues())

        ouvrir().taper("marie@exemple.fr").effacer(16).taper("bonjour ")
        assertEquals(emptyList(), retenues())
        ouvrir().taper("marie@exemple et facture.pdf, jean_dupont, c'est fini.je pars, 3.50 euros ")
        assertEquals(emptyList(), retenues())
        banc.ouvrirChamp("marie@exemple.fr", texte).taper(" ") // collée, ou déjà là
        assertEquals(emptyList(), retenues())
    }

    @Test fun `jamais dans un champ prive, dans notre appli, ni une valeur du coffre`() {
        ouvrir(InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_VISIBLE_PASSWORD).taper("marie@exemple.fr ")
        assertEquals(emptyList(), retenues())
        ouvrir(options = EditorInfo.IME_FLAG_NO_PERSONALIZED_LEARNING).taper("marie@exemple.fr ")
        assertEquals(emptyList(), retenues())
        ouvrir(paquet = clavier.packageName).taper("marie@exemple.fr ")
        assertEquals(emptyList(), retenues())
        banc.reglage(Settings.PREF_ALWAYS_INCOGNITO_MODE, true)
        ouvrir().taper("marie@exemple.fr ")
        assertEquals(emptyList(), retenues())
        banc.reglage(Settings.PREF_ALWAYS_INCOGNITO_MODE, false)

        ouvrir()
        assertTrue(clavier.mCoffre.saisir("marie@exemple.fr", Partie.EMAIL))
        banc.attendre(1_000).taper(" merci ")
        assertEquals("marie@exemple.fr merci ", banc.texte)
        assertEquals(emptyList(), retenues())
        ouvrir(paquet = "fr.exemple.autre").taper("marie@exemple.fr ")
        assertEquals(listOf("marie@exemple.fr"), retenues(), "tapée ailleurs, elle est retenue")
    }

    @Test fun `gardee avec les mots appris, cent au plus, et oubliee comme eux`() {
        ouvrir().taper("marie@exemple.fr exemple.com ")
        val relu = ProfilUtilisateur.importer(profil.exporter(), profil.lexique)
        assertEquals(listOf("marie@exemple.fr", "exemple.com"), relu.adresses.toList())
        for (i in 1..100) relu.retenirAdresse("exemple$i.fr")
        relu.retenirAdresse("exemple1.fr")
        assertEquals(100, relu.adresses.size)
        assertEquals("exemple1.fr", relu.adresseCommencantPar("exemple"))

        clavier.removeSuggestion("marie@exemple.fr") // l'appui long dans la bande
        ouvrir().taper("mar")
        assertFalse("marie@exemple.fr" in banc.suggestions)
        ouvrir().taper("exe")
        assertTrue("exemple.com" in banc.suggestions)
        banc.reglage(Settings.PREF_KEY_USE_PERSONALIZED_DICTS, false)
        ouvrir().taper("exe")
        assertFalse("exemple.com" in banc.suggestions)
        assertEquals(0, profil.adresses.size + profil.usages.size)
    }
}

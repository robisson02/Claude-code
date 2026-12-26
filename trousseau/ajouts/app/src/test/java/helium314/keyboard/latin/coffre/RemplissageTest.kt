// SPDX-License-Identifier: GPL-3.0-only
package helium314.keyboard.latin.coffre

import android.text.InputType
import fr.trousseau.coffre.Partie
import helium314.keyboard.latin.coffre.Remplissage.Etat
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertIs
import kotlin.test.assertNull
import kotlin.test.assertTrue

/** Rejoue les suites d'appels du système, telles que le code d'Android et de Chromium les décrit. */
class RemplissageTest {
    private val motDePasse = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_PASSWORD
    private val motDePasseWeb = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_WEB_PASSWORD
    private val banque = ChampCible("fr.banque.exemple", 10_200, motDePasse, fieldId = 7)
    private val chrome = ChampCible("com.android.chrome", 10_150, motDePasseWeb, action = 2)
    private val sansChamp = 0
    private val nous = ChampCible("fr.trousseau", 10_300, sansChamp)
    private val systeme = ChampCible("com.android.systemui", 10_050, motDePasse)
    private val secret = "Tr0mbone.des/Alpes"

    /** Temps simulé : une seule action prévue à la fois par minuteur, comme dans CoffreClavier. */
    private class FauxHote : Hote {
        var heure = 1_000L
        var champ: ChampCible? = null
        var visible = false
        var vivante = true
        var refuseClavier = false
        val saisies = mutableListOf<Pair<Partie, String>>()
        var demandesClavier = 0
        var apresAffichage: () -> Unit = {}
        var changements = 0
        private val prevues = mutableMapOf<Minuteur, Pair<Long, () -> Unit>>()

        override fun maintenant() = heure
        override fun programmer(minuteur: Minuteur, delai: Long, action: () -> Unit) { prevues[minuteur] = heure + delai to action }
        override fun annuler(minuteur: Minuteur) { prevues.remove(minuteur) }
        override fun partiesChangees() { changements++ }
        override fun champActuel() = champ
        override fun clavierVisible() = visible
        override fun afficherClavier() {
            demandesClavier++
            if (!refuseClavier) { visible = true; apresAffichage() }
        }
        /** Une appli qui ne répond pas bloque le clavier deux secondes à chaque question. */
        var lenteur = 0L
        var questions = 0
        override fun connexionVivante() = vivante.also { questions++; heure += lenteur }
        var ecrit = true
        override fun saisir(valeur: CharSequence, partie: Partie, ecrite: () -> Unit): Boolean {
            saisies += partie to valeur.toString()
            if (ecrit) ecrite()
            return true
        }
        val usages = mutableListOf<Pair<String, String>>()
        override val ficheEcrite = { fiche: String, appli: String -> usages += fiche to appli }
        override fun sessionFinie() { changements++ }

        fun avancer(ms: Long) {
            val fin = heure + ms
            while (true) {
                val (minuteur, prevue) = prevues.minByOrNull { it.value.first } ?: break
                if (prevue.first > fin) break
                prevues.remove(minuteur)
                heure = prevue.first
                prevue.second()
            }
            heure = fin
        }
    }

    private val hote = FauxHote()
    private val r = Remplissage(hote)
    private val fiche = mapOf(Partie.IDENTIFIANT to "marie.exemple", Partie.MOT_DE_PASSE to secret)

    private fun demarre(champ: ChampCible, visible: Boolean = hote.visible) {
        hote.champ = champ
        hote.visible = visible
        r.champDemarre()
    }

    private fun demander(cible: ChampCible, partie: Partie = Partie.MOT_DE_PASSE): Long {
        hote.champ = cible
        hote.visible = true
        return r.demander("fiche-1", partie, cible)
    }

    @Test fun `android 14, le clavier revient seul`() {
        val jeton = demander(banque)
        demarre(nous, visible = false)
        demarre(systeme)
        hote.avancer(3_000)
        r.reussi(jeton, fiche)
        demarre(nous)
        demarre(banque) // onStartInput
        hote.avancer(20)
        demarre(banque, visible = true) // onStartInputView
        assertTrue(hote.saisies.isEmpty())
        hote.avancer(100)
        assertEquals(listOf(Partie.MOT_DE_PASSE to secret), hote.saisies)
        assertEquals(0, hote.demandesClavier)
        assertIs<Etat.Repos>(r.etat)
    }

    @Test fun `le clavier ne revient pas seul, on le demande puis on ecrit`() {
        val jeton = demander(banque)
        demarre(nous, visible = false)
        r.reussi(jeton, fiche)
        hote.apresAffichage = { r.champDemarre() }
        demarre(banque)
        hote.avancer(100)
        assertEquals(1, hote.demandesClavier)
        assertTrue(hote.saisies.isEmpty())
        hote.avancer(100)
        assertEquals(1, hote.saisies.size)
    }

    @Test fun `le clavier est refuse, on ecrit quand meme une seule fois`() {
        hote.refuseClavier = true
        val jeton = demander(banque)
        demarre(nous, visible = false)
        r.reussi(jeton, fiche)
        demarre(banque)
        hote.avancer(5_000)
        assertEquals(1, hote.demandesClavier)
        assertEquals(1, hote.saisies.size)
    }

    @Test fun `chrome recent, d'abord sans champ puis le vrai champ`() {
        val jeton = demander(chrome)
        demarre(nous, visible = false)
        r.reussi(jeton, fiche)
        demarre(chrome.copy(genre = sansChamp, action = 0))
        hote.avancer(300)
        hote.apresAffichage = { r.champDemarre() }
        demarre(chrome)
        hote.avancer(1_500)
        assertEquals(1, hote.saisies.size)
    }

    @Test fun `ancien chromium, le champ ne revient qu'au toucher`() {
        val jeton = demander(chrome)
        demarre(nous, visible = false)
        r.reussi(jeton, fiche)
        demarre(chrome.copy(genre = sansChamp, action = 0))
        hote.avancer(4_000)
        assertEquals(0, hote.demandesClavier) // jamais tant que le champ est inconnu
        assertTrue(hote.saisies.isEmpty())
        demarre(chrome)
        demarre(chrome, visible = true)
        hote.avancer(100)
        assertEquals(1, hote.saisies.size)
    }

    @Test fun `le message du retour ne concerne que les champs qui peuvent etre dans une page`() {
        assertTrue(chrome.page)
        assertTrue(chrome.copy(genre = InputType.TYPE_CLASS_PHONE).page)
        assertFalse(banque.page)
        assertFalse(nous.page)
    }

    @Test fun `resultat arrive apres le retour du champ`() {
        val jeton = demander(banque)
        demarre(nous, visible = false)
        demarre(banque, visible = true)
        hote.avancer(500)
        assertTrue(hote.saisies.isEmpty())
        r.reussi(jeton, fiche)
        hote.avancer(700)
        assertEquals(1, hote.saisies.size)
    }

    @Test fun `aucun demarrage signale, rien pendant la fermeture puis une saisie`() {
        val jeton = demander(banque)
        r.reussi(jeton, fiche) // le clavier croit être toujours dans le champ
        hote.avancer(600)
        assertTrue(hote.saisies.isEmpty())
        hote.avancer(200)
        assertEquals(1, hote.saisies.size)
    }

    @Test fun `demarrages en rafale, une seule saisie`() {
        val jeton = demander(banque)
        r.reussi(jeton, fiche)
        repeat(5) { demarre(banque, visible = true); hote.avancer(60) }
        assertTrue(hote.saisies.isEmpty())
        hote.avancer(5_000)
        assertEquals(1, hote.saisies.size)
        repeat(3) { demarre(banque); hote.avancer(1_000) }
        assertEquals(1, hote.saisies.size)
    }

    @Test fun `code du telephone tape avec notre clavier dans la fenetre du systeme`() {
        val jeton = demander(banque)
        demarre(nous, visible = false)
        demarre(systeme, visible = true)
        hote.avancer(20_000)
        r.reussi(jeton, fiche)
        demarre(systeme, visible = true) // le champ du code est vidé, donc relancé
        hote.avancer(500)
        assertTrue(hote.saisies.isEmpty())
        demarre(nous, visible = false)
        demarre(banque, visible = true)
        hote.avancer(100)
        assertEquals(1, hote.saisies.size)
    }

    @Test fun `jamais dans une autre appli, ni dans un autre profil, ni dans un autre champ`() {
        val autres = listOf(
            banque.copy(paquet = "fr.messagerie.exemple", uid = 10_201),
            banque.copy(uid = 1_010_200), // même appli, profil professionnel ou dossier sécurisé
            banque.copy(genre = InputType.TYPE_CLASS_TEXT),
            banque.copy(fieldId = 8),
        )
        for (autre in autres) {
            val jeton = demander(banque)
            r.reussi(jeton, fiche)
            demarre(autre, visible = true)
            hote.avancer(60_000)
            assertTrue(hote.saisies.isEmpty(), "écrit dans $autre")
            r.oublier()
        }
    }

    @Test fun `passage par une autre appli puis retour`() {
        val jeton = demander(banque)
        r.reussi(jeton, fiche)
        demarre(banque, visible = true)
        hote.avancer(50)
        demarre(banque.copy(paquet = "fr.messagerie.exemple"), visible = true)
        hote.avancer(5_000)
        assertTrue(hote.saisies.isEmpty())
        demarre(banque, visible = true)
        hote.avancer(100)
        assertEquals(1, hote.saisies.size)
    }

    @Test fun `trop tard pour ecrire tout seul, le bouton reste une minute dans la meme appli`() {
        val jeton = demander(banque)
        demarre(nous, visible = false)
        r.reussi(jeton, fiche)
        hote.avancer(16_000)
        demarre(banque, visible = true)
        hote.avancer(1_000)
        assertTrue(hote.saisies.isEmpty())
        assertEquals(setOf(Partie.IDENTIFIANT, Partie.MOT_DE_PASSE), r.partiesDisponibles())
        assertTrue(r.dejaOuverte("fiche-1"))
        assertFalse(r.dejaOuverte("fiche-2"))
        demarre(banque.copy(paquet = "fr.messagerie.exemple"))
        assertTrue(r.partiesDisponibles().isEmpty())
        assertFalse(r.saisirPartie(Partie.MOT_DE_PASSE))
        demarre(banque.copy(fieldId = 9)) // un autre champ de la même appli : la personne le voit et appuie
        assertTrue(r.saisirPartie(Partie.MOT_DE_PASSE))
        hote.avancer(43_000)
        assertTrue(r.partiesDisponibles().isEmpty())
        assertFalse(r.saisirPartie(Partie.MOT_DE_PASSE))
        assertEquals(1, hote.saisies.size)
    }

    @Test fun `annulation, rien n'est ecrit mais le clavier revient`() {
        val jeton = demander(chrome)
        demarre(nous, visible = false)
        hote.avancer(2_000)
        r.abandonne(jeton)
        demarre(chrome.copy(genre = sansChamp, action = 0))
        hote.avancer(200)
        demarre(chrome)
        hote.avancer(2_000)
        assertEquals(1, hote.demandesClavier)
        assertTrue(hote.saisies.isEmpty())
        assertTrue(r.partiesDisponibles().isEmpty())
        assertIs<Etat.Repos>(r.etat)
    }

    @Test fun `au bout d'une minute tout est efface, meme si personne ne regarde`() {
        val jeton = demander(banque)
        r.reussi(jeton, fiche)
        demarre(banque, visible = true)
        hote.avancer(100)
        val session = Remplissage::class.java.getDeclaredField("session").apply { isAccessible = true }
        assertTrue(session.get(r) != null)
        val avant = hote.changements
        hote.avancer(60_000)
        assertNull(session.get(r))
        assertEquals(avant + 1, hote.changements) // la barre retire ses boutons
    }

    @Test fun `pendant l'empreinte, le coffre n'est propose que dans l'appli de depart`() {
        assertTrue(r.proposeDans(systeme))
        val jeton = demander(banque)
        assertFalse(r.proposeDans(systeme))
        assertFalse(r.proposeDans(chrome))
        assertTrue(r.proposeDans(banque)) // revenu sans résultat : on peut redemander
        r.abandonne(jeton)
        assertTrue(r.proposeDans(chrome))
        demander(banque)
        hote.avancer(91_000)
        assertTrue(r.proposeDans(chrome))
    }

    @Test fun `verrouillage pendant l'attente`() {
        val jeton = demander(banque)
        r.reussi(jeton, fiche)
        demarre(banque, visible = true)
        r.oublier()
        hote.avancer(5_000)
        assertTrue(hote.saisies.isEmpty())
        assertTrue(r.partiesDisponibles().isEmpty())
    }

    @Test fun `jeton inconnu, perime ou remplace`() {
        assertNull(r.demandeEnCours(42L)) // activité recréée après la mort du processus
        r.reussi(42L, fiche)
        assertIs<Etat.Repos>(r.etat)
        val ancien = demander(banque)
        val nouveau = demander(banque)
        assertNull(r.demandeEnCours(ancien))
        r.reussi(ancien, fiche)
        r.abandonne(ancien)
        assertEquals("fiche-1", r.demandeEnCours(nouveau)?.fiche)
        hote.avancer(91_000)
        assertNull(r.demandeEnCours(nouveau))
        r.reussi(nouveau, fiche)
        hote.avancer(5_000)
        assertTrue(hote.saisies.isEmpty())
        assertTrue(r.partiesDisponibles().isEmpty())
    }

    @Test fun `connexion morte, quelques essais puis le bouton`() {
        hote.vivante = false
        val jeton = demander(banque)
        r.reussi(jeton, fiche)
        demarre(banque, visible = true)
        hote.avancer(5_000)
        assertTrue(hote.saisies.isEmpty())
        assertIs<Etat.Repos>(r.etat)
        assertTrue(r.saisirPartie(Partie.MOT_DE_PASSE))
    }

    @Test fun `connexion prete au deuxieme essai`() {
        hote.vivante = false
        val jeton = demander(banque)
        r.reussi(jeton, fiche)
        demarre(banque, visible = true)
        hote.avancer(150)
        hote.vivante = true
        hote.avancer(100)
        assertEquals(1, hote.saisies.size)
    }

    @Test fun `une appli qui ne repond plus ne bloque le clavier qu'une fois`() {
        hote.vivante = false
        hote.lenteur = 2_000
        val jeton = demander(banque)
        r.reussi(jeton, fiche)
        demarre(banque, visible = true)
        hote.avancer(5_000)
        assertIs<Etat.Repos>(r.etat)
        assertEquals(1, hote.questions)
        assertTrue(r.partiesDisponibles().isNotEmpty(), "il reste les boutons")
    }

    @Test fun `la fiche qui a servi est notee une fois par ouverture, quand elle est vraiment ecrite`() {
        val jeton = demander(banque)
        r.reussi(jeton, fiche)
        hote.ecrit = false
        demarre(banque, visible = true)
        hote.avancer(100)
        assertEquals(1, hote.saisies.size)
        assertEquals(emptyList(), hote.usages)
        hote.ecrit = true
        r.saisirPartie(Partie.MOT_DE_PASSE)
        r.saisirPartie(Partie.IDENTIFIANT)
        assertEquals(listOf("fiche-1" to "fr.banque.exemple"), hote.usages)
        r.reussi(demander(banque), fiche)
        r.saisirPartie(Partie.MOT_DE_PASSE)
        assertEquals(2, hote.usages.size)
    }

    @Test fun `un appui pendant une ecriture ne l'arrete pas a moitie`() {
        val jeton = demander(banque)
        r.reussi(jeton, fiche)
        demarre(banque, visible = true)
        hote.avancer(100)
        var ecrite = false
        hote.programmer(Minuteur.SAISIE, 50) { ecrite = true } // le champ est vidé, la valeur va être écrite
        r.saisirPartie(Partie.MOT_DE_PASSE)
        hote.avancer(50)
        assertTrue(ecrite)
    }

    @Test fun `un appui sur le bouton remplace la saisie automatique`() {
        val jeton = demander(banque)
        r.reussi(jeton, fiche)
        demarre(banque, visible = true)
        assertTrue(r.saisirPartie(Partie.IDENTIFIANT))
        hote.avancer(5_000)
        assertEquals(listOf(Partie.IDENTIFIANT to "marie.exemple"), hote.saisies)
    }
}

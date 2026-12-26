// SPDX-License-Identifier: GPL-3.0-only
package fr.trousseau.clavier

import android.app.Activity
import android.content.Intent
import android.content.Intent.FLAG_GRANT_READ_URI_PERMISSION
import android.content.Intent.FLAG_GRANT_WRITE_URI_PERMISSION
import android.net.Uri
import android.os.Looper
import android.provider.DocumentsContract
import android.text.InputType
import android.view.WindowManager.LayoutParams.FLAG_SECURE
import android.view.inputmethod.EditorInfo
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import fr.trousseau.clavier.FauxRangement.Conduite
import fr.trousseau.coffre.AncienFichier
import fr.trousseau.coffre.AncienneSauvegarde
import fr.trousseau.coffre.Categorie
import fr.trousseau.coffre.Coffre
import fr.trousseau.coffre.Contenu
import fr.trousseau.coffre.DerivationPressee
import fr.trousseau.coffre.EtatSauvegarde
import fr.trousseau.coffre.FauxMagasin
import fr.trousseau.coffre.MauvaisSecret
import fr.trousseau.coffre.Panne
import fr.trousseau.coffre.Partie
import fr.trousseau.coffre.UnePage
import fr.trousseau.coffre.toutOuvrir
import fr.trousseau.coffre.vieillirLaSauvegarde
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import java.io.File
import java.time.Duration
import java.time.LocalDateTime
import java.time.ZoneId
import java.util.concurrent.CountDownLatch
import kotlin.test.AfterTest
import kotlin.test.BeforeTest
import kotlin.test.Test
import kotlin.test.assertContentEquals
import kotlin.test.assertEquals
import kotlin.test.assertFailsWith
import kotlin.test.assertFalse
import kotlin.test.assertNotNull
import kotlin.test.assertNull
import kotlin.test.assertTrue

/** Activer, suivre et restaurer une sauvegarde, de bout en bout : vrai coffre, vrai chiffrement, faux rangement de fichiers. */
@RunWith(RobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = [36], qualifiers = "fr-w360dp-h780dp-xhdpi")
class EcranSauvegardeTest {
    private val app get() = RuntimeEnvironment.getApplication()
    private lateinit var coffre: Coffre
    private lateinit var gardien: GardienDEssai
    private lateinit var banc: Banc
    private var ouverte by mutableStateOf(true)
    private var retours = 0
    private val etat get() = coffre.sauvegarde.etat.value

    @BeforeTest fun preparer() { FauxRangement.installer(File(app.cacheDir, "rangement")); DerivationPressee.installer() }
    @AfterTest fun ranger() { banc.fermer(); Banc.ranger(); DerivationPressee.retirer() }

    private fun ouvrir(fiches: List<Contenu> = Fiches.toutes, avant: () -> Unit = {}) {
        coffre = Appli.telephone(fiches)
        avant()
        gardien = GardienDEssai(coffre)
        banc = Banc { if (ouverte) EcranSauvegarde(coffre, gardien) { retours++ } }
    }

    private fun bonDoigt() { gardien.demandes.last().oui(); Ecran.attendre() }
    private fun lit(debut: String) = banc.textes().any { it.startsWith(debut) }

    /** La fenêtre de fichiers d'Android est devant : notre activité s'arrête, puis revient avec le fichier choisi. */
    private fun choisir(adresse: Uri?) {
        val demande = shadowOf(banc.activite).nextStartedActivityForResult.intent
        banc.pilote.pause().stop()
        shadowOf(banc.activite).receiveResult(demande, if (adresse != null) Activity.RESULT_OK else Activity.RESULT_CANCELED, adresse?.let { Intent().setData(it) })
        banc.pilote.restart().start().resume()
        Ecran.attendre()
    }
    private fun fenetreDeFichiers() = shadowOf(banc.activite).peekNextStartedActivityForResult()

    /** Une autre appli passe devant pendant ce temps. */
    private fun partirPuisRevenir(minutes: Long) {
        banc.pilote.pause().stop()
        shadowOf(Looper.getMainLooper()).idleFor(Duration.ofMinutes(minutes))
        banc.pilote.restart().start().resume(); Ecran.attendre()
    }
    private fun ecrits() = listOf("reponse", "mot_de_passe").map { banc.contenu(it) }

    private fun remplir(question: String = QUESTION, reponse: String = REPONSE, motDePasse: String = MDP) {
        banc.taper("question", question); banc.taper("reponse", reponse); banc.taper("mot_de_passe", motDePasse)
    }
    private fun repondre(reponse: String = REPONSE, motDePasse: String = MDP) {
        banc.taper("reponse", reponse); banc.taper("mot_de_passe", motDePasse); banc.toucher("continuer")
    }
    private fun jusquAuChoixDeLEndroit() {
        banc.toucher("activer"); remplir(); banc.toucher("continuer")
        bonDoigt()
        banc.attendreTexte("Dans Google Drive")
        banc.toucher("endroit")
        assertNotNull(fenetreDeFichiers())
    }
    private fun activer(nom: String = NOM): Uri {
        jusquAuChoixDeLEndroit()
        return FauxRangement.fichier(nom).also { choisir(it); banc.attendreTexte("Sauvegarde activée."); banc.toucher("OK") }
    }
    private fun jusquALaQuestion(page: ByteArray = DAILLEURS) {
        banc.toucher("restaurer")
        choisir(FauxRangement.fichier("ma sauvegarde.html", page))
        banc.attendreTexte(QUESTION)
    }
    private fun restaurer() {
        jusquALaQuestion(); repondre()
        banc.attendre("l'empreinte demandée") { gardien.demandes.isNotEmpty() }
    }
    private fun ouvrirTout() = coffre.toutOuvrir(Appli.cle(coffre)).toSet()
    private fun surLOrdinateur(nom: String = NOM, motDePasse: String = MDP) = UnePage.ouvrir(FauxRangement.lire(nom), REPONSE, motDePasse).toSet()

    // ----- activer -----

    @Test fun `activer la sauvegarde`() {
        ouvrir()
        assertTrue(lit("Le coffre n'existe que sur ce téléphone."))
        banc.toucher("activer"); remplir(); banc.toucher("continuer")
        assertEquals(listOf("Trousseau" to "Préparer la sauvegarde"), gardien.demandes.map { it.titre to it.pour })
        bonDoigt()
        banc.attendreTexte("Dans Google Drive")
        assertTrue(lit("Tout est prêt.")); assertNull(fenetreDeFichiers(), "la personne lit d'abord quoi y faire")
        banc.toucher("endroit")
        with(fenetreDeFichiers().intent) {
            assertEquals(Intent.ACTION_CREATE_DOCUMENT, action); assertEquals("text/html", type)
            assertEquals("Sauvegarde Trousseau.html", getStringExtra(Intent.EXTRA_TITLE))
            assertEquals("com.google.android.apps.docs.storage", getParcelableExtra(DocumentsContract.EXTRA_INITIAL_URI, Uri::class.java)?.authority)
        }
        assertNull(etat, "rien n'est encore écrit")
        choisir(FauxRangement.fichier(NOM))
        banc.attendreTexte("Sauvegarde activée.")
        assertTrue("Gardez la réponse et le mot de passe sur un papier, chez vous. Puis essayez la sauvegarde : sur un ordinateur, ouvrez « $NOM » là où vous l'avez rangé."
            in banc.textes(), "${banc.textes()}")
        assertEquals(Fiches.toutes.toSet(), surLOrdinateur())
        banc.toucher("OK")
        assertTrue("À jour" in banc.textes()); assertTrue(lit("Dernier changement copié le ")); assertTrue("En cas de perte du téléphone" in banc.textes())
        assertEquals(0, retours)
        // une fiche ajoutée ensuite se voit aussitôt
        coffre.enregistrer(null, null, Contenu(Categorie.EMAIL, "Travail", mapOf(Partie.EMAIL to "m.exemple@exemple.fr")))
        banc.attendreTexte("Mise à jour en attente")
    }

    @Test fun `dans Google Drive, elle dit ou l'ouvrir`() {
        ouvrir()
        val quand = LocalDateTime.of(2026, 9, 1, 8, 5).atZone(ZoneId.systemDefault()).toInstant().toEpochMilli()
        fun etat(panne: Panne? = null, aJour: Boolean = true, depuis: Long = 0) =
            EtatSauvegarde(Uri.parse("content://com.google.android.apps.docs.storage/document/x"), NOM, QUESTION, quand, aJour, panne, depuis, changement = false)
        assertTrue(etat().dansGoogleDrive)
        val heure = 3600_000L
        val dit = listOf(
            etat() to ("À jour" to false), etat(aJour = false) to ("Mise à jour en attente" to false),
            // une panne passagère n'inquiète pas avant un jour entier
            etat(Panne.MUETTE, false, quand) to ("Mise à jour en attente" to false),
            etat(Panne.MUETTE, false, quand - 30 * heure) to ("Pas à jour depuis le 31 août 2026" to true),
            // ni un retard, si c'est Android qui n'a pas laissé Trousseau écrire
            etat(aJour = false, depuis = quand) to ("Mise à jour en attente" to false), etat(aJour = false, depuis = quand - 30 * heure) to ("Pas à jour depuis le 31 août 2026" to true),
            // le fichier a disparu depuis la dernière fois, sans que rien ne change dans le coffre
            etat(Panne.MUETTE, true, quand) to ("Mise à jour en attente" to false),
            etat(Panne.PERDUE) to ("Arrêtée" to true), etat(Panne.PRISE) to ("Arrêtée" to true), etat(Panne.GARDEE) to ("Arrêtée" to true), etat(Panne.AUTRE_CLE) to ("Arrêtée" to true),
        )
        for ((e, attendu) in dit) assertEquals(attendu, e.enBref(quand + heure) to e.alerte(quand + heure), "${e.panne}")
    }

    @Test fun `coffre vide, restaurer d'abord`() {
        ouvrir(emptyList())
        assertEquals(listOf("Restaurer une sauvegarde", "Activer la sauvegarde"), banc.textes().filter { it.endsWith("la sauvegarde") || it.endsWith("une sauvegarde") })
        assertTrue(lit("Votre sauvegarde est dans Google Drive ? Restaurez-la")); assertTrue(lit("Si Drive n'est pas affiché, touchez ☰"))
        banc.toucher("activer"); assertTrue(banc.ecrit("question"))
    }

    @Test fun `rien a toucher avant que le coffre soit lu`() {
        ouvrir()
        ouverte = false; Ecran.attendre()
        Coffre.oublier(); coffre = Coffre.de(app)
        ouverte = true; Ecran.attendre()
        assertEquals(listOf("Sauvegarde"), banc.textes())
        coffre.charger(); Ecran.attendre()
        assertTrue(banc.actif("activer") && banc.actif("restaurer"))
    }

    @Test fun `ce qui se devine trop facilement`() {
        ouvrir()
        banc.toucher("activer"); banc.toucher("continuer")
        assertEquals(listOf("Écrivez une question.", "Écrivez au moins 3 lettres ou chiffres.", "Écrivez au moins 12 caractères."),
            banc.textes().filter { it.startsWith("Écrivez") })
        assertTrue(banc.ecrit("question"), "le curseur va à la première erreur")
        fun refuse(message: String, question: String = QUESTION, reponse: String = REPONSE, motDePasse: String = MDP) {
            remplir(question, reponse, motDePasse)
            assertFalse(message in banc.textes(), "elle s'efface dès qu'on corrige")
            banc.toucher("continuer")
            assertTrue(message in banc.textes(), "$question / $reponse / $motDePasse : ${banc.textes()}")
        }
        refuse("Écrivez une question.", question = "Eh ?")
        refuse("Écrivez au moins 3 lettres ou chiffres.", reponse = "a b !")
        refuse("La question contient la réponse.", question = "Mon chat s'appelle Zoé, non ?", reponse = "zoe")
        refuse("La question contient la réponse.", question = "Jean-Pierre ou un autre ?", reponse = "Jean Pierre")
        for (court in listOf("  onze lettre   ", "a    b    c    d    e")) refuse("Écrivez au moins 12 caractères.", motDePasse = court)
        for (facile in listOf("111111111111", "abababababab", "2612 1998 0102")) refuse("Ce mot de passe est trop facile à deviner.", motDePasse = facile)
        for (repris in listOf("Mamie Cœur d'Été", "mamie coeur dete 1")) refuse("Ce mot de passe reprend la réponse. Choisissez-en un autre.", motDePasse = repris)
        assertTrue(gardien.demandes.isEmpty())
        // « Léa » n'est pas dans « Quelle année » : seuls les mots entiers comptent
        remplir("Quelle année, avec qui ?", "Léa", "un deux cinq"); banc.toucher("continuer")
        assertEquals(1, gardien.demandes.size, "douze caractères tels que la personne les compte, espaces compris : ${banc.textes()}")
    }

    @Test fun `renoncer ne dit rien et ne laisse rien`() {
        ouvrir()
        // au doigt : tout reste écrit
        banc.toucher("activer"); remplir(); banc.toucher("continuer")
        gardien.demandes.last().non(); Ecran.attendre()
        assertEquals(listOf(QUESTION, REPONSE, MDP), listOf("question", "reponse", "mot_de_passe").map { banc.contenu(it) }); assertTrue(banc.actif("continuer"))
        // à la fenêtre de fichiers : tout reste prêt
        banc.toucher("continuer"); bonDoigt()
        banc.attendreTexte("Dans Google Drive"); banc.toucher("endroit")
        choisir(null)
        assertTrue(banc.actif("endroit")); assertNull(etat)
        banc.retour()
        assertTrue(banc.actif("activer")); assertFalse(banc.textes().any { "enregistrée" in it })
        // rien n'est resté en mémoire
        banc.toucher("activer")
        assertEquals(listOf("", "", ""), listOf("question", "reponse", "mot_de_passe").map { banc.contenu(it) })
    }

    /** Chaque façon de mal écrire : le même message, aucun reste, et un autre endroit sans rien redonner. */
    @Test fun `un endroit qui n'enregistre pas`() {
        ouvrir()
        jusquAuChoixDeLEndroit()
        for (conduite in listOf(Conduite.NE_GARDE_RIEN, Conduite.GARDE_LA_MOITIE, Conduite.PLEIN, Conduite.REFUSE, Conduite.REND_NUL)) {
            FauxRangement.conduite = conduite
            File(FauxRangement.dossier, "ailleurs").delete()
            choisir(FauxRangement.fichier(NOM))
            banc.attendreTexte("Elle n'a pas pu être enregistrée à cet endroit. Vérifiez que le téléphone a du réseau, ou choisissez un autre endroit.")
            assertNull(etat, "$conduite")
            assertNull(FauxRangement.lire(NOM), "$conduite : il reste un fichier qui passerait pour une sauvegarde")
            banc.toucher("Choisir un endroit")
        }
        FauxRangement.conduite = Conduite.EN_RETARD // celui-là rend le fichier un peu plus tard
        choisir(FauxRangement.fichier(NOM))
        banc.attendreTexte("Sauvegarde activée.")
        assertEquals(4, surLOrdinateur().size)
        assertEquals(1, gardien.demandes.size)
    }

    @Test fun `sur le telephone, elle ne servirait a rien`() {
        ouvrir()
        jusquAuChoixDeLEndroit()
        choisir(Uri.parse("content://com.android.providers.downloads.documents/document/12"))
        banc.attendreTexte("Ce fichier serait perdu avec le téléphone. Choisissez Drive.")
        assertNull(etat)
        banc.toucher("Choisir un endroit")
        choisir(FauxRangement.fichier(NOM))
        banc.attendreTexte("Sauvegarde activée.")
    }

    /** Le fichier de quelqu'un, où nous n'avons rien pu écrire, reste comme il était. */
    @Test fun `le fichier d'un autre n'est jamais efface`() {
        ouvrir()
        jusquAuChoixDeLEndroit()
        FauxRangement.conduite = Conduite.REFUSE
        choisir(FauxRangement.fichier("photo.jpg", "une image".toByteArray()))
        banc.attendreTexte("Sauvegarde non enregistrée.")
        assertContentEquals("une image".toByteArray(), FauxRangement.lire("photo.jpg"))
    }

    /** La personne a changé de téléphone, et choisit le fichier de l'ancien : ses fiches n'existent plus que là. */
    @Test fun `la sauvegarde de l'ancien telephone est deja la`() {
        ouvrir(listOf(Fiches.courriel))
        jusquAuChoixDeLEndroit()
        choisir(FauxRangement.fichier(NOM, DAILLEURS))
        banc.attendreTexte("Une sauvegarde est déjà là.")
        assertContentEquals(DAILLEURS, FauxRangement.lire(NOM)); assertNull(etat)
        banc.toucher("La restaurer")
        banc.attendreTexte(QUESTION); repondre()
        banc.attendre("l'empreinte") { gardien.demandes.size == 2 }; bonDoigt()
        banc.attendreTexte("Sauvegarde restaurée.")
        assertTrue(lit("3 fiches ajoutées, 1 déjà présente. Trousseau peut maintenant tenir ce fichier à jour"))
        assertContentEquals(DAILLEURS, FauxRangement.lire(NOM), "pas avant d'avoir dit oui")
        banc.toucher("Continuer")
        banc.attendreTexte("Sauvegarde activée.")
        assertEquals(Fiches.toutes.toSet(), surLOrdinateur())
        assertFalse(DAILLEURS.contentEquals(FauxRangement.lire(NOM)))
    }

    // ----- la suivre -----

    @Test fun `changer la question et le mot de passe`() {
        ouvrir()
        activer()
        banc.toucher("changer")
        assertEquals(listOf(QUESTION, "", ""), listOf("question", "reponse", "mot_de_passe").map { banc.contenu(it) }); assertTrue(banc.ecrit("reponse"))
        // sans réseau : rien n'a changé, et tout reste écrit pour réessayer
        FauxRangement.conduite = Conduite.HORS_LIGNE
        remplir(motDePasse = AUTRE_MDP); banc.toucher("continuer"); bonDoigt()
        banc.attendreTexte("Rien n'a changé."); banc.toucher("OK")
        assertEquals(AUTRE_MDP, banc.contenu("mot_de_passe")); assertEquals(4, surLOrdinateur().size)
        FauxRangement.conduite = Conduite.NORMALE
        banc.toucher("continuer"); bonDoigt()
        banc.attendreTexte("Sauvegarde changée."); banc.toucher("OK")
        assertNull(fenetreDeFichiers(), "toujours le même fichier")
        assertTrue("À jour" in banc.textes())
        assertEquals(Fiches.toutes.toSet(), surLOrdinateur(motDePasse = AUTRE_MDP)); assertFailsWith<MauvaisSecret> { surLOrdinateur() }
    }

    /** Le nouveau mot de passe est déjà dans le fichier, ou pas : la personne ne doit pas jeter l'ancien. */
    @Test fun `quitter la page pendant un changement`() {
        ouvrir()
        activer()
        banc.toucher("changer"); banc.retour()
        assertFalse("Changement interrompu." in banc.textes(), "rien n'avait commencé")
        val arrive = CountDownLatch(1); val repart = CountDownLatch(1)
        FauxRangement.avantLEcriture = { FauxRangement.avantLEcriture = {}; arrive.countDown(); repart.await() }
        banc.toucher("changer"); remplir(motDePasse = AUTRE_MDP); banc.toucher("continuer"); bonDoigt()
        banc.attendre("l'écriture") { arrive.count == 0L }
        banc.retour()
        assertTrue("Changement interrompu." in banc.textes(), "${banc.textes()}")
        banc.toucher("OK"); assertTrue(banc.actif("changer"))
        repart.countDown()
        assertTrue(coffre.sauvegarde.mettreAJour())
        assertEquals(4, surLOrdinateur().size, "l'ancien mot de passe l'ouvre encore")
    }

    /** Balayée de l'écran, l'appli n'a rien pu dire. La personne, elle, croit que le nouveau mot de passe sert déjà. */
    @Test fun `fermer l'appli pendant un changement`() {
        ouvrir()
        activer()
        val arrive = CountDownLatch(1); val repart = CountDownLatch(1)
        FauxRangement.avantLEcriture = { FauxRangement.avantLEcriture = {}; arrive.countDown(); repart.await() }
        banc.toucher("changer"); remplir(motDePasse = AUTRE_MDP); banc.toucher("continuer"); bonDoigt()
        banc.attendre("l'écriture") { arrive.count == 0L }
        assertFalse("Changement interrompu." in banc.textes(), "il est encore en route")
        banc.mourirEtRevenir { }; repart.countDown()
        banc.attendreTexte("Changement interrompu.")
        banc.mourirEtRevenir { }
        banc.attendreTexte("Changement interrompu.") // tant que personne ne l'a lu
        banc.toucher("OK"); banc.attendre("c'est noté") { etat?.changement == false }
        assertTrue(coffre.sauvegarde.mettreAJour()); assertEquals(4, surLOrdinateur().size, "l'ancien mot de passe l'ouvre encore")
        banc.mourirEtRevenir { }
        assertFalse("Changement interrompu." in banc.textes()); assertTrue("À jour" in banc.textes())
        // mené à bien, ou annoncé comme raté, il n'y a rien à redire ensuite
        FauxRangement.conduite = Conduite.HORS_LIGNE
        banc.toucher("changer"); remplir(motDePasse = AUTRE_MDP); banc.toucher("continuer"); bonDoigt()
        banc.attendreTexte("Rien n'a changé."); banc.tourner(); assertFalse("Changement interrompu." in banc.textes())
        banc.toucher("OK"); banc.attendre("c'est noté") { etat?.changement == false }
        FauxRangement.conduite = Conduite.NORMALE
        banc.toucher("continuer"); bonDoigt(); banc.attendreTexte("Sauvegarde changée."); assertEquals(false, etat?.changement)
    }

    /** Un coffre vidé garde ses dernières fiches dans la sauvegarde. */
    @Test fun `un coffre vide ne refait pas sa sauvegarde`() {
        ouvrir()
        val adresse = activer()
        app.contentResolver.releasePersistableUriPermission(adresse, FLAG_GRANT_READ_URI_PERMISSION or FLAG_GRANT_WRITE_URI_PERMISSION)
        coffre.supprimer(coffre.fiches.first().id); assertTrue(coffre.sauvegarde.mettreAJour())
        for (f in coffre.fiches) coffre.supprimer(f.id)
        Ecran.attendre()
        banc.toucher("retrouver"); choisir(adresse)
        banc.attendreTexte("Sauvegarde retrouvée."); banc.toucher("OK")
        assertEquals(Fiches.toutes.toSet(), surLOrdinateur())
        assertTrue("À jour" in banc.textes()); assertFalse("Changer la question ou le mot de passe" in banc.textes(), "${banc.textes()}")
        coffre.enregistrer(null, null, Fiches.courriel); banc.attendreTexte("Changer la question ou le mot de passe")
    }

    /** Un autre téléphone écrit dans ce fichier depuis peu : le changer effacerait ses fiches. */
    @Test fun `changer le mot de passe d'un fichier pris par un autre telephone`() {
        ouvrir()
        activer()
        FauxRangement.fichier(NOM, DAILLEURS)
        banc.toucher("changer"); remplir(motDePasse = AUTRE_MDP); banc.toucher("continuer"); bonDoigt()
        banc.attendreTexte("Une sauvegarde est déjà là.")
        assertContentEquals(DAILLEURS, FauxRangement.lire(NOM))
    }

    /** Il y a deux jours, Android a endormi Trousseau avant qu'il ait pu écrire. */
    @Test fun `le telephone n'a pas laisse Trousseau travailler`() {
        ouvrir {
            val preparee = coffre.preparerSauvegarde(Appli.cle(coffre), QUESTION, REPONSE, MDP)
            coffre.sauvegarde.ranger(FauxRangement.fichier(NOM), preparee, false)
            coffre.supprimer(coffre.fiches.first().id); coffre.sauvegarde.verifier()
            vieillirLaSauvegarde(Appli.dossier, 2)
            Coffre.oublier(); coffre = Coffre.de(app).also { it.charger() }
        }
        assertTrue(lit("Pas à jour depuis le ")); assertTrue("Le téléphone n'a pas encore laissé Trousseau s'en occuper. Touchez « Réessayer »." in banc.textes())
        assertFalse("En cas de perte du téléphone" in banc.textes())
        banc.toucher("reessayer")
        banc.attendreTexte("À jour"); assertEquals(3, surLOrdinateur().size)
    }

    @Test fun `le fichier ne repond pas`() {
        ouvrir()
        activer()
        FauxRangement.conduite = Conduite.HORS_LIGNE
        coffre.supprimer(coffre.fiches.first().id)
        assertFalse(coffre.sauvegarde.mettreAJour()); Ecran.attendre()
        assertTrue("Le fichier ne répond pas, souvent faute de réseau. Trousseau réessaie tout seul." in banc.textes())
        banc.toucher("reessayer")
        banc.attendre("la fin de l'essai") { banc.actif("reessayer") }
        FauxRangement.conduite = Conduite.NORMALE
        banc.toucher("reessayer")
        banc.attendreTexte("À jour")
        assertEquals(3, surLOrdinateur().size)
    }

    @Test fun `retrouver le fichier`() {
        ouvrir()
        val adresse = activer()
        app.contentResolver.releasePersistableUriPermission(adresse, FLAG_GRANT_READ_URI_PERMISSION or FLAG_GRANT_WRITE_URI_PERMISSION)
        coffre.supprimer(coffre.fiches.first().id); assertTrue(coffre.sauvegarde.mettreAJour()); Ecran.attendre()
        assertTrue("Arrêtée" in banc.textes()); assertTrue(lit("Android ne laisse plus Trousseau écrire dans ce fichier."))
        assertFalse("En cas de perte du téléphone" in banc.textes())
        assertTrue(lit("Si Drive n'est pas affiché, touchez ☰"))
        banc.toucher("retrouver")
        assertEquals(Intent.ACTION_OPEN_DOCUMENT, fenetreDeFichiers().intent.action)
        // ni la copie téléchargée pour l'essayer
        choisir(Uri.parse("content://com.android.providers.downloads.documents/document/12"))
        banc.attendreTexte("Pas cette copie."); assertEquals(adresse, etat?.adresse)
        banc.toucher("Choisir un autre fichier")
        // ni par-dessus une photo, ni par-dessus la sauvegarde d'un autre
        choisir(FauxRangement.fichier("photo.jpg", "une image".toByteArray()))
        banc.attendreTexte("Fichier non reconnu."); assertContentEquals("une image".toByteArray(), FauxRangement.lire("photo.jpg"))
        banc.toucher("Choisir un autre fichier")
        choisir(FauxRangement.fichier("autre.html", DAILLEURS))
        banc.attendreTexte("Une sauvegarde est déjà là."); assertContentEquals(DAILLEURS, FauxRangement.lire("autre.html"))
        banc.toucher("Annuler"); banc.toucher("retrouver")
        choisir(adresse)
        banc.attendreTexte("Sauvegarde retrouvée."); banc.toucher("OK")
        assertTrue("À jour" in banc.textes()); assertEquals(3, surLOrdinateur().size)
    }

    @Test fun `un autre endroit, sans rien redonner`() {
        ouvrir()
        val adresse = activer()
        app.contentResolver.releasePersistableUriPermission(adresse, FLAG_GRANT_READ_URI_PERMISSION or FLAG_GRANT_WRITE_URI_PERMISSION)
        coffre.supprimer(coffre.fiches.first().id); coffre.sauvegarde.mettreAJour(); Ecran.attendre()
        banc.toucher("endroit"); banc.toucher("endroit")
        choisir(FauxRangement.fichier("autre.html"))
        banc.attendreTexte("Sauvegarde activée.")
        assertTrue(banc.textes().any { it.endsWith("S'il y a deux fichiers de ce nom, ouvrez le plus récent.") }, "${banc.textes()}")
        assertEquals(1, gardien.demandes.size, "ni empreinte, ni question"); assertEquals(3, surLOrdinateur("autre.html").size)
    }

    @Test fun `arreter la sauvegarde`() {
        ouvrir()
        activer()
        banc.toucher("arreter"); banc.toucher("Annuler"); assertNotNull(etat)
        banc.toucher("arreter"); banc.toucher("confirmer")
        banc.attendre("l'arrêt") { etat == null }; Ecran.attendre()
        assertTrue(lit("Le coffre n'existe que sur ce téléphone.")); assertEquals(4, surLOrdinateur().size)
        // en activer une autre, dans le même fichier : on ne sait plus que c'était le nôtre
        jusquAuChoixDeLEndroit(); choisir(Uri.parse("content://essai.rangement/$NOM"))
        banc.attendreTexte("Une sauvegarde est déjà là.")
    }

    /** Sans réseau, Drive peut faire attendre des minutes. */
    @Test fun `partir sans attendre Drive`() {
        ouvrir()
        jusquAuChoixDeLEndroit()
        val repart = CountDownLatch(1)
        FauxRangement.avantLEcriture = { FauxRangement.avantLEcriture = {}; repart.await() }
        choisir(FauxRangement.fichier(NOM))
        assertTrue("Enregistrement…" in banc.textes()); assertFalse(banc.actif("endroit"))
        banc.retour()
        assertTrue(banc.actif("activer"))
        repart.countDown()
        activer("autre.html") // attend que l'autre ait lâché prise
        assertEquals("autre.html", etat?.nom); assertEquals(4, surLOrdinateur("autre.html").size)
        assertNull(FauxRangement.lire(NOM).takeIf { it != null && it.isEmpty() }, "un fichier vide passerait pour une sauvegarde")
    }

    // ----- rotation, redémarrage, mémoire -----

    @Test fun `tourner le telephone a chaque etape`() {
        ouvrir()
        banc.toucher("activer"); remplir()
        banc.tourner()
        assertEquals(listOf(QUESTION, REPONSE, MDP), listOf("question", "reponse", "mot_de_passe").map { banc.contenu(it) })
        banc.toucher("continuer")
        gardien.demandes.last().oui() // et tout de suite, pendant le calcul :
        banc.tourner()
        banc.attendreTexte("Dans Google Drive")
        banc.tourner()
        banc.toucher("endroit")
        val demande = shadowOf(banc.activite).nextStartedActivityForResult
        assertNull(fenetreDeFichiers(), "une seule fenêtre de fichiers")
        banc.tourner() // la fenêtre de fichiers est devant
        assertNull(fenetreDeFichiers())
        banc.activite.activityResultRegistry.dispatchResult(demande.requestCode, Activity.RESULT_OK, Intent().setData(FauxRangement.fichier(NOM)))
        banc.attendreTexte("Sauvegarde activée.")
        banc.tourner()
        assertTrue("Sauvegarde activée." in banc.textes())
        banc.toucher("OK")
        assertEquals(1, gardien.demandes.size)
        assertEquals(4, surLOrdinateur().size)
    }

    /** Rien de lisible dans ce qu'Android garde pour nous, et le fichier vide ne passe pas pour une sauvegarde. */
    @Test fun `l'appli fermee par Android pendant le choix de l'endroit`() {
        ouvrir()
        jusquAuChoixDeLEndroit()
        val demande = shadowOf(banc.activite).nextStartedActivityForResult
        val garde = banc.mourirEtRevenir {
            it.activityResultRegistry.dispatchResult(demande.requestCode, Activity.RESULT_OK, Intent().setData(FauxRangement.fichier(NOM)))
        }
        rienDeSecret(garde)
        banc.attendreTexte("Sauvegarde non enregistrée.")
        assertTrue(banc.textes().any { "Recommencez" in it })
        assertNull(FauxRangement.lire(NOM)); assertNull(etat)
        banc.toucher("OK")
        activer()
    }

    @Test fun `l'appli fermee par Android pendant qu'on ecrit`() {
        ouvrir()
        banc.toucher("activer"); remplir()
        rienDeSecret(banc.mourirEtRevenir { })
        assertTrue(banc.actif("activer"), "on recommence au choix")
    }

    @Test fun `l'appli fermee par Android pendant le choix du fichier a restaurer`() {
        ouvrir(emptyList())
        banc.toucher("restaurer")
        val demande = shadowOf(banc.activite).nextStartedActivityForResult
        banc.mourirEtRevenir {
            it.activityResultRegistry.dispatchResult(demande.requestCode, Activity.RESULT_OK, Intent().setData(FauxRangement.fichier("s.html", DAILLEURS)))
        }
        banc.attendreTexte(QUESTION)
    }

    /** Le fichier choisi doit alors reprendre la sauvegarde, et non s'ouvrir pour être restauré. */
    @Test fun `l'appli fermee par Android pendant qu'on retrouve le fichier`() {
        ouvrir()
        val adresse = activer()
        app.contentResolver.releasePersistableUriPermission(adresse, FLAG_GRANT_READ_URI_PERMISSION or FLAG_GRANT_WRITE_URI_PERMISSION)
        coffre.supprimer(coffre.fiches.first().id); coffre.sauvegarde.mettreAJour(); Ecran.attendre()
        banc.toucher("retrouver")
        val demande = shadowOf(banc.activite).nextStartedActivityForResult
        banc.mourirEtRevenir { it.activityResultRegistry.dispatchResult(demande.requestCode, Activity.RESULT_OK, Intent().setData(adresse)) }
        banc.attendreTexte("Sauvegarde retrouvée.")
    }

    private fun rienDeSecret(garde: String) {
        assertTrue("LAUNCHED_KEYS" in garde, "l'essai regarde bien tout l'état enregistré : $garde")
        for (secret in listOf(QUESTION, REPONSE, MDP, "Tulipe", "42424242", "Banque", "marie")) assertFalse(secret in garde, "$secret : $garde")
        assertFalse(Regex("""(?<![\w-])4242(?![\w-])""") in garde, "4242, et pas dans un numéro tiré au sort par Android : $garde")
    }

    @Test fun `ce qui est ecrit n'attend pas plus de dix minutes hors de l'appli`() {
        ouvrir()
        jusquALaQuestion()
        banc.taper("reponse", REPONSE); banc.taper("mot_de_passe", MDP)
        partirPuisRevenir(9)
        assertEquals(listOf(REPONSE, MDP), ecrits())
        banc.tourner() // le mode sombre arrive avec le soir : Android refait l'écran, la personne n'est pas partie
        shadowOf(Looper.getMainLooper()).idleFor(Duration.ofMinutes(11)); Ecran.attendre()
        assertEquals(listOf(REPONSE, MDP), ecrits())
        partirPuisRevenir(11)
        assertEquals(listOf("", ""), ecrits())
        repondre() // le fichier, lui, est toujours là
        banc.attendre("l'empreinte demandée") { gardien.demandes.isNotEmpty() }
    }

    /** Refermée avec des champs vides, la sauvegarde ne s'ouvrirait plus pour la personne, mais pour tous les autres. */
    @Test fun `partir pendant l'ouverture, et revenir bien plus tard`() {
        ouvrir(emptyList())
        jusquALaQuestion(); repondre()
        partirPuisRevenir(11)
        banc.attendre("l'empreinte demandée") { gardien.demandes.isNotEmpty() }
        assertEquals(listOf("", ""), ecrits())
        bonDoigt()
        banc.attendreTexte("Sauvegarde restaurée."); assertEquals(Fiches.toutes.toSet(), ouvrirTout())
        banc.toucher("Continuer"); banc.attendreTexte("Sauvegarde activée.")
        assertEquals(Fiches.toutes.toSet(), surLOrdinateur("ma sauvegarde.html"))
    }

    @Test fun `l'empreinte donnee bien plus tard`() {
        ouvrir()
        banc.toucher("activer"); remplir(); banc.toucher("continuer")
        partirPuisRevenir(11)
        bonDoigt()
        assertTrue("Écrivez une question." in banc.textes(), "${banc.textes()}"); assertTrue(banc.actif("continuer")); assertNull(etat)
        remplir(); banc.toucher("continuer"); bonDoigt()
        banc.attendreTexte("Dans Google Drive")
    }

    @Test fun `quitter l'ecran oublie tout`() {
        ouvrir()
        banc.toucher("activer"); remplir()
        ouverte = false; Ecran.attendre(); ouverte = true; Ecran.attendre()
        assertTrue(banc.actif("activer"))
        banc.toucher("activer")
        assertEquals(listOf("", "", ""), listOf("question", "reponse", "mot_de_passe").map { banc.contenu(it) })
    }

    @Test fun `le retour ramene au choix, puis quitte l'ecran`() {
        ouvrir()
        for (reculer in listOf({ banc.retour() }, { banc.toucher("Retour") })) {
            banc.toucher("activer"); remplir()
            reculer()
            assertTrue(banc.actif("activer")); assertEquals(0, retours)
        }
        banc.toucher("Retour")
        assertEquals(1, retours)
    }

    @Test fun `ni capture ni apercu quand un secret est a l'ecran`() {
        fun protege() = banc.activite.window.attributes.flags and FLAG_SECURE != 0
        ouvrir()
        assertFalse(protege())
        banc.toucher("activer"); assertTrue(protege())
        banc.tourner(); assertTrue(protege())
        banc.retour(); assertFalse(protege())
        jusquALaQuestion(); assertTrue(protege())
        ouverte = false; Ecran.attendre(); assertFalse(protege())
    }

    /** Le clavier ne retient ni ne corrige ce qu'on tape dans un champ de mot de passe ; ici, il reste lisible. */
    @Test fun `ni la reponse ni le mot de passe ne sont appris ou corriges`() {
        ouvrir()
        banc.toucher("activer"); banc.taper("question", QUESTION)
        fun champ(): EditorInfo = EditorInfo().also { assertNotNull(banc.activite.window.decorView.findFocus().onCreateInputConnection(it)) }
        fun type(infos: EditorInfo) = infos.inputType and (InputType.TYPE_MASK_CLASS or InputType.TYPE_MASK_VARIATION)
        val secret = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_PASSWORD
        assertEquals(InputType.TYPE_CLASS_TEXT, type(champ()), "la question, elle, est une phrase ordinaire")
        for ((repere, fin) in listOf("reponse" to EditorInfo.IME_ACTION_NEXT, "mot_de_passe" to EditorInfo.IME_ACTION_DONE)) {
            banc.poserLeCurseur(repere)
            val infos = champ()
            assertEquals(secret, type(infos), repere); assertEquals(0, infos.inputType and InputType.TYPE_TEXT_FLAG_AUTO_CORRECT, repere)
            assertEquals(fin, infos.imeOptions and EditorInfo.IME_MASK_ACTION, repere)
        }
        banc.taper("mot_de_passe", MDP)
        assertTrue(MDP in banc.textes(), "il se lit, sans points")
    }

    /** Ce qui est à l'écran est toujours ce qui sert : rien ne s'y ajoute pendant le calcul. */
    @Test fun `on n'ecrit pas pendant le calcul`() {
        ouvrir(emptyList())
        jusquALaQuestion()
        assertTrue(banc.ecrit("reponse"))
        repeat(2) { // deux fois la même erreur : le clavier revient aussi la seconde fois
            if (it == 0) { banc.taper("reponse", REPONSE); banc.taper("mot_de_passe", "ce n'est pas le bon") }
            banc.toucher("continuer")
            if (!banc.actif("continuer")) assertFalse(banc.ecrit("mot_de_passe"))
            banc.attendreTexte("La réponse ou le mot de passe n'est pas le bon."); Ecran.attendre()
            assertTrue(banc.ecrit("mot_de_passe"))
        }
        repondre()
        banc.attendre("l'empreinte demandée") { gardien.demandes.isNotEmpty() }; Ecran.attendre()
        assertFalse(banc.ecrit("mot_de_passe")); assertFalse(banc.actif("continuer"))
    }

    @Test fun `TalkBack dit l'etape, l'erreur et l'attente`() {
        Banc.talkBack()
        ouvrir()
        assertEquals(listOf("Sauvegarde"), banc.annonces())
        banc.toucher("activer")
        assertEquals(listOf("Activer la sauvegarde"), banc.annonces())
        remplir(motDePasse = "trop court"); banc.toucher("continuer")
        assertEquals(listOf("Écrivez au moins 12 caractères."), banc.annonces().distinct())
        banc.taper("mot_de_passe", MDP); banc.toucher("continuer"); bonDoigt()
        banc.attendreTexte("Dans Google Drive")
        assertEquals(listOf("Préparation de la sauvegarde…", "Dans Google Drive"), banc.annonces())
    }

    @Test fun `toucher deux fois n'ouvre qu'une fenetre`() {
        ouvrir()
        banc.toucher("restaurer", fois = 2)
        assertFalse(banc.actif("restaurer"))
        val demande = shadowOf(banc.activite).nextStartedActivityForResult.intent
        assertNull(fenetreDeFichiers())
        shadowOf(banc.activite).receiveResult(demande, Activity.RESULT_CANCELED, null); Ecran.attendre()
        assertTrue(banc.actif("restaurer"))
        banc.toucher("activer"); remplir()
        banc.toucher("continuer", fois = 2)
        assertEquals(1, gardien.demandes.size); assertFalse(banc.actif("continuer"))
        gardien.demandes.single().oui()
        banc.attendreTexte("Dans Google Drive")
        banc.toucher("endroit", fois = 2)
        assertNotNull(shadowOf(banc.activite).nextStartedActivityForResult); assertNull(fenetreDeFichiers())
    }

    // ----- restaurer -----

    @Test fun `restaurer sur un telephone neuf`() {
        ouvrir(emptyList())
        banc.toucher("restaurer")
        with(fenetreDeFichiers().intent) { assertEquals(Intent.ACTION_OPEN_DOCUMENT, action); assertEquals("*/*", type) }
        choisir(FauxRangement.fichier("ma sauvegarde.html", DAILLEURS))
        banc.attendreTexte(QUESTION)
        // rien d'écrit, un mauvais mot de passe, une mauvaise réponse, puis les bons, sans choisir le fichier de nouveau
        banc.toucher("continuer")
        assertTrue("Écrivez votre réponse." in banc.textes() && "Écrivez le mot de passe de la sauvegarde." in banc.textes())
        for ((r, m) in listOf(REPONSE to "ce n'est pas le bon", "Tata Hiver" to MDP)) {
            repondre(r, m)
            banc.attendreTexte("La réponse ou le mot de passe n'est pas le bon.")
            assertEquals(r to m, banc.contenu("reponse") to banc.contenu("mot_de_passe")); assertTrue(gardien.demandes.isEmpty())
        }
        banc.taper("reponse", "mamie coeur d'ete")
        repondre("mamie coeur d'ete", " $MDP ")
        banc.attendre("l'empreinte demandée") { gardien.demandes.isNotEmpty() }
        assertEquals("Restaurer une sauvegarde", gardien.demandes.single().pour)
        assertTrue(coffre.fiches.isEmpty(), "rien avant l'empreinte")
        bonDoigt()
        banc.attendreTexte("Sauvegarde restaurée.")
        assertTrue(lit("4 fiches ajoutées. Trousseau peut maintenant tenir ce fichier à jour, avec la même question et le même mot de passe."))
        assertEquals(Fiches.toutes.toSet(), ouvrirTout())
        // la suite, dans le même fichier
        banc.toucher("Continuer"); banc.attendreTexte("Sauvegarde activée."); banc.toucher("OK")
        assertEquals("ma sauvegarde.html", etat?.nom); assertEquals(Fiches.toutes.toSet(), surLOrdinateur("ma sauvegarde.html"))
        assertEquals(1, gardien.demandes.size); assertEquals(0, retours)
    }

    @Test fun `restaurer sans continuer dans ce fichier`() {
        ouvrir(listOf(Fiches.banque, Fiches.courriel, Fiches.carte))
        restaurer(); bonDoigt()
        banc.attendre("le bilan") { lit("1 fiche ajoutée, 3 déjà présentes. ") }
        banc.toucher("Non")
        assertNull(etat); assertContentEquals(DAILLEURS, FauxRangement.lire("ma sauvegarde.html")); assertEquals(4, coffre.fiches.size)
    }

    /** Elle se porte bien ailleurs : rien à proposer, et le fichier restauré ne bouge pas. */
    @Test fun `restaurer un autre fichier que le sien`() {
        ouvrir()
        activer()
        jusquALaQuestion(); repondre()
        banc.attendre("l'empreinte demandée") { gardien.demandes.size == 2 }; bonDoigt()
        banc.attendreTexte("Toutes les fiches étaient déjà là.")
        banc.toucher("OK")
        assertEquals(1, retours); assertEquals(NOM, etat?.nom); assertContentEquals(DAILLEURS, FauxRangement.lire("ma sauvegarde.html"))
    }

    @Test fun `les nombres en francais`() {
        ouvrir(emptyList())
        fun dit(ajoutees: Int, dejaLa: Int) = Coffre.Bilan(ajoutees, dejaLa).enPhrase()
        assertEquals("1 fiche ajoutée.", dit(1, 0)); assertEquals("9 fiches ajoutées.", dit(9, 0))
        assertEquals("1 fiche ajoutée, 1 déjà présente.", dit(1, 1)); assertEquals("9 fiches ajoutées, 3 déjà présentes.", dit(9, 3))
        assertEquals("La fiche était déjà là.", dit(0, 1)); assertEquals("Toutes les fiches étaient déjà là.", dit(0, 12))
        assertEquals("Cette sauvegarde est vide.", dit(0, 0))
    }

    @Test fun `un fichier qui n'est pas le notre`() {
        ouvrir(emptyList())
        banc.toucher("restaurer")
        val pasLeNotre = mapOf(
            "vide" to ByteArray(0),
            "du texte" to "une liste de courses".toByteArray(),
            "un autre json" to """{"v":1,"nom":"autre chose"}""".toByteArray(),
            "une autre page" to UnePage.gabarit.toByteArray(),
            "coupé" to DAILLEURS.copyOf(DAILLEURS.size / 2),
            "ancien, coupé" to DAVANT.copyOf(DAVANT.size / 2),
            "énorme" to DAILLEURS + ByteArray(6_000_000) { ' '.code.toByte() },
        )
        for ((quoi, octets) in pasLeNotre) {
            choisir(FauxRangement.fichier("autre", octets))
            banc.attendreTexte("Ce fichier n'est pas une sauvegarde de Trousseau, ou il est abîmé.")
            assertNotNull(FauxRangement.lire("autre"), "$quoi : on ne touche jamais au fichier choisi")
            banc.toucher("Choisir un autre fichier")
        }
        FauxRangement.conduite = Conduite.NE_REND_RIEN
        choisir(FauxRangement.fichier("autre", DAILLEURS))
        banc.attendreTexte("Ce fichier n'a pas pu être lu. S'il est en ligne, vérifiez que le téléphone a du réseau.")
        FauxRangement.conduite = Conduite.NORMALE
        banc.toucher("Choisir un autre fichier")
        choisir(FauxRangement.fichier("autre", DAILLEURS))
        banc.attendreTexte(QUESTION)
    }

    /** Les fichiers des versions 1 à 14 s'ouvrent toujours. */
    @Test fun `une sauvegarde d'avant`() {
        ouvrir(emptyList())
        banc.toucher("restaurer"); choisir(FauxRangement.fichier("trousseau-2026-12-26.json", DAVANT))
        banc.attendreTexte("Celle que vous avez notée en faisant la sauvegarde.")
        banc.toucher("continuer"); assertTrue("Écrivez la phrase de cette sauvegarde." in banc.textes())
        banc.taper("mot_de_passe", "ce n'est pas la bonne"); banc.toucher("continuer")
        banc.attendreTexte("Cette phrase n'ouvre pas ce fichier.")
        banc.taper("mot_de_passe", " $PHRASE "); banc.toucher("continuer")
        banc.attendre("l'empreinte demandée") { gardien.demandes.isNotEmpty() }; bonDoigt()
        banc.attendreTexte("4 fiches ajoutées.")
        assertEquals(Fiches.toutes.toSet(), ouvrirTout())
        banc.toucher("OK"); assertEquals(1, retours)
    }

    @Test fun `l'export de l'ancien coffre web`() {
        ouvrir(emptyList())
        banc.toucher("restaurer"); choisir(FauxRangement.fichier("coffre.json", DU_COFFRE_WEB))
        banc.attendreTexte("Le code principal de l'ancien coffre.")
        banc.taper("mot_de_passe", "Clé d'été 2026 !"); banc.toucher("continuer")
        banc.attendre("l'empreinte demandée") { gardien.demandes.isNotEmpty() }; bonDoigt()
        banc.attendreTexte("2 fiches ajoutées.")
        assertEquals(setOf("Boutique Fictive", "Sans titre"), coffre.fiches.map { it.nom }.toSet())
    }

    @Test fun `plus de place pour les fiches restaurees`() {
        ouvrir(emptyList())
        val obstacle = File(app.noBackupFilesDir, "coffre/coffre.json.neuf").apply { mkdirs() } // l'écriture échoue
        restaurer(); bonDoigt()
        banc.attendreTexte("Sauvegarde non restaurée.")
        assertTrue("Le téléphone n'a plus de place pour enregistrer le coffre." in banc.textes())
        assertTrue(coffre.fiches.isEmpty())
        banc.toucher("OK")
        obstacle.delete() // de la place a été faite : rien n'est redemandé que l'empreinte
        banc.toucher("continuer")
        banc.attendre("l'empreinte redemandée") { gardien.demandes.size == 2 }
        bonDoigt()
        banc.attendre("le bilan") { lit("4 fiches ajoutées.") }
    }

    // ----- clé perdue -----

    private fun perdreLaCle() = FauxMagasin.cles.clear()
    private fun secretsPerdus() = coffre.fiches.count { it.aCompleter }

    @Test fun `restaurer apres avoir perdu la cle`() {
        ouvrir()
        perdreLaCle()
        jusquALaQuestion()
        // tant que le fichier ne s'est pas ouvert, rien n'est abandonné
        repondre(motDePasse = "ce n'est pas le bon")
        banc.attendreTexte("La réponse ou le mot de passe n'est pas le bon.")
        assertEquals(0, secretsPerdus())
        repondre()
        banc.attendre("l'empreinte demandée") { gardien.demandes.isNotEmpty() }
        // la personne renonce à l'empreinte : on lui dit ce qui reste à faire, et tout peut reprendre
        gardien.demandes.last().non(); Ecran.attendre()
        assertTrue("Rien n'a encore été restauré. Touchez « Continuer », puis posez votre doigt." in banc.textes())
        assertEquals(3, secretsPerdus()); assertEquals(4, coffre.fiches.size); assertEquals(MDP, banc.contenu("mot_de_passe"))
        banc.toucher("continuer")
        banc.attendre("l'empreinte redemandée") { gardien.demandes.size == 2 }
        bonDoigt()
        banc.attendre("le bilan") { lit("3 fiches ajoutées, 1 déjà présente.") }
        assertEquals(0, secretsPerdus()); assertEquals(Fiches.toutes.toSet(), ouvrirTout())
    }

    /** Le seul endroit où sont encore les secrets : Trousseau n'y touche plus, puis reprend une fois tout restauré. */
    @Test fun `la sauvegarde sauve un coffre dont la cle est perdue`() {
        ouvrir()
        val adresse = activer()
        val page = FauxRangement.lire(NOM)
        perdreLaCle(); coffre.abandonnerSecretsPerdus(); Ecran.attendre()
        assertTrue("Arrêtée" in banc.textes()); assertTrue(lit("Des fiches ont été perdues sur ce téléphone")); assertContentEquals(page, FauxRangement.lire(NOM))
        banc.toucher("restaurer_celle_ci")
        banc.attendreTexte(QUESTION); assertNull(fenetreDeFichiers(), "le fichier est connu")
        repondre()
        banc.attendre("l'empreinte") { gardien.demandes.size == 2 }; bonDoigt()
        banc.attendre("le bilan") { lit("3 fiches ajoutées, 1 déjà présente. Trousseau peut maintenant") }
        banc.toucher("Continuer"); banc.attendreTexte("Sauvegarde activée."); banc.toucher("OK")
        assertEquals(adresse, etat?.adresse); assertTrue("À jour" in banc.textes())
        assertEquals(Fiches.toutes.toSet(), surLOrdinateur()); assertEquals(Fiches.toutes.toSet(), ouvrirTout())
    }

    /** L'ancien fichier peut être le seul à avoir encore certaines fiches : on ne propose jamais de le supprimer. */
    @Test fun `une nouvelle sauvegarde a cote d'une autre`() {
        ouvrir()
        activer()
        perdreLaCle(); coffre.abandonnerSecretsPerdus(); Ecran.attendre()
        jusquAuChoixDeLEndroit(); choisir(FauxRangement.fichier("b.html")); banc.attendreTexte("Sauvegarde activée.")
        assertTrue(banc.textes().any { it.endsWith("et gardez l'autre : il a encore les fiches perdues sur ce téléphone.") }, "${banc.textes()}")
        banc.toucher("OK")
        FauxRangement.fichier("b.html", DAILLEURS); coffre.supprimer(coffre.fiches.first().id); assertTrue(coffre.sauvegarde.mettreAJour()); Ecran.attendre()
        assertTrue("Arrêtée" in banc.textes())
        jusquAuChoixDeLEndroit(); choisir(FauxRangement.fichier("c.html")); banc.attendreTexte("Sauvegarde activée.")
        assertTrue(banc.textes().any { it.endsWith("est la sauvegarde de l'autre téléphone : gardez les deux.") }, "${banc.textes()}")
        assertContentEquals(DAILLEURS, FauxRangement.lire("b.html"))
    }

    @Test fun `partir avant la fin n'abandonne aucun secret`() {
        ouvrir()
        perdreLaCle()
        jusquALaQuestion()
        banc.taper("reponse", REPONSE); banc.taper("mot_de_passe", MDP)
        banc.retour()
        assertEquals(0, secretsPerdus())
        // et pendant que le fichier s'ouvre
        banc.toucher("restaurer"); choisir(FauxRangement.fichier("s.json", DAVANT))
        banc.attendreTexte("Phrase de la sauvegarde")
        banc.taper("mot_de_passe", PHRASE)
        banc.toucher("continuer")
        assertFalse(banc.actif("continuer"), "le calcul est déjà fini : l'essai ne prouve rien")
        banc.retour()
        repeat(2) { AncienneSauvegarde.dechiffrer(DAVANT, PHRASE) } // le même calcul, commencé après : l'autre est fini
        Ecran.attendre()
        assertEquals(0, secretsPerdus()); assertTrue(gardien.demandes.isEmpty())
    }

    private companion object {
        const val NOM = "Sauvegarde Trousseau.html"
        const val QUESTION = UnePage.QUESTION
        const val REPONSE = UnePage.REPONSE
        const val MDP = UnePage.MOT_DE_PASSE
        const val AUTRE_MDP = "encore quatre autres mots"
        const val PHRASE = "quatre mots pour ouvrir"
        val DAILLEURS by lazy { UnePage.faire(Fiches.toutes) }
        val DAVANT by lazy { AncienFichier.chiffrer(Fiches.toutes, PHRASE) }
        /** Fait par la vraie page de l'ancien coffre, avec des valeurs inventées (voir ContenuTest). */
        val DU_COFFRE_WEB = """{"v":1,"kdf":"PBKDF2-SHA256","iter":600000,"salt":"RKhWOirc5TeLIkfl4EoVhw==","iv":"4LZkD05dhqMRnj79","ct":"gsDifmUz9HuIeeCskj4Yu0kei1lavqHkei4kmXnSCxDUZGJuUHLYWAQQSakSJk0WGJ8ORLwljE5XF9l0WfprZDTq5pUMbCNItCfOKnK2I6Ad/rDKMPy8RI9c2cwmg2RPYzicLA53tD1M6tOxXOVi32tt4sEJOdcPhc5pxvyXFWFYIDddRxIX0VQQwZTeZA=="}""".toByteArray()
    }
}

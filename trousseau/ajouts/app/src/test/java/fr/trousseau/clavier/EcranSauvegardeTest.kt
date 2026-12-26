// SPDX-License-Identifier: GPL-3.0-only
package fr.trousseau.clavier

import android.app.Activity
import android.content.Intent
import android.net.Uri
import android.os.Looper
import android.text.InputType
import android.view.WindowManager.LayoutParams.FLAG_SECURE
import android.view.inputmethod.EditorInfo
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import fr.trousseau.clavier.FauxRangement.Conduite
import fr.trousseau.coffre.Categorie
import fr.trousseau.coffre.Coffre
import fr.trousseau.coffre.Contenu
import fr.trousseau.coffre.EtatCle
import fr.trousseau.coffre.FauxMagasin
import fr.trousseau.coffre.Partie
import fr.trousseau.coffre.Sauvegarde
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import java.io.File
import java.time.Duration
import java.time.LocalDate
import kotlin.test.AfterTest
import kotlin.test.BeforeTest
import kotlin.test.Test
import kotlin.test.assertContentEquals
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertNotNull
import kotlin.test.assertNull
import kotlin.test.assertTrue

/** Faire et restaurer une sauvegarde, de bout en bout : vrai coffre, vrai chiffrement, faux rangement de fichiers. */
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
    private val nom = "trousseau-${LocalDate.now()}.json"

    @BeforeTest fun preparer() = FauxRangement.installer(File(app.cacheDir, "rangement"))
    @AfterTest fun ranger() { banc.fermer(); Banc.ranger() }

    private fun ouvrir(fiches: List<Contenu> = Fiches.toutes) {
        coffre = Appli.telephone(fiches)
        gardien = GardienDEssai(coffre)
        banc = Banc { if (ouverte) EcranSauvegarde(coffre, gardien) { retours++ } }
    }

    private fun bonDoigt() { gardien.demandes.last().oui(); Ecran.attendre() }

    /** La fenêtre de fichiers d'Android est devant : notre activité s'arrête, puis revient avec le fichier choisi. */
    private fun choisir(adresse: Uri?) {
        val demande = shadowOf(banc.activite).nextStartedActivityForResult.intent
        banc.pilote.pause().stop()
        shadowOf(banc.activite).receiveResult(demande, if (adresse != null) Activity.RESULT_OK else Activity.RESULT_CANCELED, adresse?.let { Intent().setData(it) })
        banc.pilote.restart().start().resume()
        Ecran.attendre()
    }
    private fun fenetreDeFichiers() = shadowOf(banc.activite).peekNextStartedActivityForResult()

    private fun jusquAuChoixDeLEndroit(phrase: String = PHRASE) {
        banc.toucher("sauvegarder")
        banc.taper("phrase", phrase)
        banc.toucher("continuer")
        bonDoigt()
        banc.attendre("la fenêtre de fichiers") { fenetreDeFichiers() != null }
    }
    private fun jusquALaPhrase(fichier: ByteArray = DU_COFFRE) {
        banc.toucher("restaurer")
        choisir(FauxRangement.fichier("ma sauvegarde.json", fichier))
        banc.attendre("la phrase demandée") { "Phrase de la sauvegarde" in banc.textes() }
    }
    private fun restaurer(phrase: String = PHRASE) {
        jusquALaPhrase()
        banc.taper("phrase", phrase)
        banc.toucher("continuer")
        banc.attendre("l'empreinte demandée") { gardien.demandes.isNotEmpty() }
    }
    private fun ouvrirTout() = coffre.toutOuvrir(Appli.cle(coffre)).toSet()

    // ----- faire -----

    @Test fun `faire une sauvegarde`() {
        ouvrir()
        assertTrue("Jamais faite" in banc.textes())
        val avant = System.currentTimeMillis()
        jusquAuChoixDeLEndroit()
        assertEquals(listOf("Trousseau" to "Faire une sauvegarde"), gardien.demandes.map { it.titre to it.pour })
        with(fenetreDeFichiers().intent) {
            assertEquals(Intent.ACTION_CREATE_DOCUMENT, action); assertEquals("application/json", type)
            assertEquals(nom, getStringExtra(Intent.EXTRA_TITLE))
        }
        assertEquals(0, Memo(app).derniereSauvegarde, "rien n'est encore écrit")
        choisir(FauxRangement.fichier(nom))
        banc.attendreTexte("Sauvegarde enregistrée.")
        assertTrue("Vérifiez que vous avez noté la phrase." in banc.textes())
        assertEquals(Fiches.toutes.toSet(), Sauvegarde.dechiffrer(FauxRangement.lire(nom)!!, PHRASE).toSet())
        assertTrue(Memo(app).derniereSauvegarde in avant..System.currentTimeMillis())
        banc.toucher("OK")
        assertTrue(banc.textes().any { it.startsWith("Faite le ") && "changé" !in it }, banc.textes().toString())
        assertEquals(0, retours)
        // une fiche ajoutée ensuite se voit aussitôt
        coffre.enregistrer(null, null, Contenu(Categorie.EMAIL, "Travail", mapOf(Partie.EMAIL to "m.exemple@exemple.fr")))
        Ecran.attendre()
        assertTrue(banc.textes().any { it.endsWith(", des fiches ont changé depuis") }, banc.textes().toString())
    }

    /** Après une clé perdue, une sauvegarde sans les secrets ne doit pas passer pour complète. */
    @Test fun `des fiches encore a completer`() {
        ouvrir()
        FauxMagasin.cles.clear(); coffre.abandonnerSecretsPerdus()
        jusquAuChoixDeLEndroit()
        choisir(FauxRangement.fichier(nom))
        banc.attendreTexte("Vérifiez que vous avez noté la phrase. 3 fiches y sont incomplètes : il leur manque leur mot de passe ou leur numéro de carte.")
    }

    @Test fun `coffre vide, rien a sauvegarder`() {
        ouvrir(emptyList())
        assertEquals(listOf("Restaurer une sauvegarde"), banc.textes().filter { "une sauvegarde" in it && "coffre" !in it })
        assertFalse("Jamais faite" in banc.textes())
    }

    @Test fun `rien a toucher avant que le coffre soit lu`() {
        ouvrir()
        ouverte = false; Ecran.attendre()
        Coffre.oublier(); coffre = Coffre.de(app)
        ouverte = true; Ecran.attendre()
        assertEquals(listOf("Sauvegarde"), banc.textes())
        coffre.charger(); Ecran.attendre()
        assertTrue(banc.actif("sauvegarder") && banc.actif("restaurer"))
    }

    @Test fun `la phrase doit etre assez longue, sans compter les espaces autour`() {
        ouvrir()
        banc.toucher("sauvegarder")
        assertTrue("12 caractères au moins. Notez-la : sans elle, la sauvegarde ne s'ouvre pas." in banc.textes())
        banc.taper("phrase", "  onze lettre   ")
        banc.toucher("continuer")
        assertTrue("Écrivez au moins 12 caractères." in banc.textes()); assertTrue(gardien.demandes.isEmpty())
        banc.taper("phrase", "douze lettre")
        assertFalse("Écrivez au moins 12 caractères." in banc.textes())
        banc.toucher("continuer")
        assertEquals(1, gardien.demandes.size)
    }

    @Test fun `les espaces autour et les retours a la ligne ne comptent pas`() {
        ouvrir()
        jusquAuChoixDeLEndroit("  quatre mots\npour ouvrir ")
        choisir(FauxRangement.fichier(nom))
        banc.attendreTexte("Sauvegarde enregistrée.")
        assertEquals(4, Sauvegarde.dechiffrer(FauxRangement.lire(nom)!!, "quatre mots pour ouvrir").size)
    }

    @Test fun `renoncer ne dit rien et ne laisse rien`() {
        ouvrir()
        // au doigt : la phrase reste écrite
        banc.toucher("sauvegarder"); banc.taper("phrase", PHRASE); banc.toucher("continuer")
        gardien.demandes.last().non(); Ecran.attendre()
        assertEquals(PHRASE, banc.contenu("phrase")); assertTrue(banc.actif("continuer"))
        // à la fenêtre de fichiers : retour au choix
        banc.toucher("continuer"); bonDoigt()
        banc.attendre("la fenêtre de fichiers") { fenetreDeFichiers() != null }
        choisir(null)
        assertTrue(banc.actif("sauvegarder")); assertEquals(0, Memo(app).derniereSauvegarde)
        assertFalse(banc.textes().any { "enregistrée" in it })
        // la phrase n'est pas restée en mémoire
        banc.toucher("sauvegarder")
        assertEquals("", banc.contenu("phrase"))
    }

    /** Chaque façon de mal écrire : le même message, aucun reste, et un autre endroit sans redonner ni phrase ni empreinte. */
    @Test fun `un endroit qui n'enregistre pas`() {
        ouvrir()
        jusquAuChoixDeLEndroit()
        for (conduite in listOf(Conduite.NE_GARDE_RIEN, Conduite.GARDE_LA_MOITIE, Conduite.PLEIN, Conduite.REFUSE, Conduite.REND_NUL)) {
            FauxRangement.conduite = conduite
            File(FauxRangement.dossier, "ailleurs").delete()
            choisir(FauxRangement.fichier(nom))
            banc.attendreTexte("La sauvegarde n'a pas pu être enregistrée à cet endroit. Choisissez-en un autre.")
            assertEquals(0, Memo(app).derniereSauvegarde, "$conduite")
            assertNull(FauxRangement.lire(nom), "$conduite : il reste un fichier qui passerait pour une sauvegarde")
            banc.toucher("Choisir un endroit")
        }
        FauxRangement.conduite = Conduite.NORMALE
        choisir(FauxRangement.fichier(nom))
        banc.attendreTexte("Sauvegarde enregistrée.")
        assertEquals(4, Sauvegarde.dechiffrer(FauxRangement.lire(nom)!!, PHRASE).size)
        assertEquals(1, gardien.demandes.size)
    }

    @Test fun `un fichier qu'on ne peut pas relire n'est pas annonce`() {
        ouvrir()
        jusquAuChoixDeLEndroit()
        FauxRangement.conduite = Conduite.NE_REND_RIEN
        choisir(FauxRangement.fichier(nom))
        banc.attendreTexte("Sauvegarde non enregistrée.")
        assertEquals(0, Memo(app).derniereSauvegarde)
        banc.toucher("Annuler")
        assertTrue(banc.actif("sauvegarder"))
    }

    @Test fun `un service en ligne qui rend le fichier un peu plus tard`() {
        ouvrir()
        jusquAuChoixDeLEndroit()
        FauxRangement.conduite = Conduite.EN_RETARD
        choisir(FauxRangement.fichier(nom))
        banc.attendreTexte("Sauvegarde enregistrée.")
    }

    @Test fun `un ancien fichier plus long est remplace en entier`() {
        ouvrir()
        jusquAuChoixDeLEndroit()
        choisir(FauxRangement.fichier(nom, ByteArray(100_000) { 'x'.code.toByte() }))
        banc.attendreTexte("Sauvegarde enregistrée.")
        assertEquals(4, Sauvegarde.dechiffrer(FauxRangement.lire(nom)!!, PHRASE).size)
    }

    @Test fun `un rangement qui ne connait que w`() {
        ouvrir()
        jusquAuChoixDeLEndroit()
        FauxRangement.conduite = Conduite.SANS_WT
        choisir(FauxRangement.fichier(nom))
        banc.attendreTexte("Sauvegarde enregistrée.")
        assertEquals(listOf("wt", "w"), FauxRangement.modes)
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

    // ----- rotation, redémarrage, mémoire -----

    @Test fun `tourner le telephone a chaque etape`() {
        ouvrir()
        banc.toucher("sauvegarder"); banc.taper("phrase", PHRASE)
        banc.tourner()
        assertEquals(PHRASE, banc.contenu("phrase"))
        banc.toucher("continuer")
        gardien.demandes.last().oui() // et tout de suite, pendant le calcul :
        banc.tourner()
        banc.attendre("la fenêtre de fichiers") { fenetreDeFichiers() != null }
        val demande = shadowOf(banc.activite).nextStartedActivityForResult
        assertNull(fenetreDeFichiers(), "une seule fenêtre de fichiers")
        banc.tourner() // la fenêtre de fichiers est devant
        assertNull(fenetreDeFichiers())
        banc.activite.activityResultRegistry.dispatchResult(demande.requestCode, Activity.RESULT_OK, Intent().setData(FauxRangement.fichier(nom)))
        banc.attendreTexte("Sauvegarde enregistrée.")
        banc.tourner()
        assertTrue("Sauvegarde enregistrée." in banc.textes())
        banc.toucher("OK")
        assertEquals(1, gardien.demandes.size)
        assertEquals(4, Sauvegarde.dechiffrer(FauxRangement.lire(nom)!!, PHRASE).size)
    }

    /** Rien de lisible dans ce qu'Android garde pour nous, et le fichier vide ne passe pas pour une sauvegarde. */
    @Test fun `l'appli fermee par Android pendant le choix de l'endroit`() {
        ouvrir()
        jusquAuChoixDeLEndroit()
        val demande = shadowOf(banc.activite).nextStartedActivityForResult
        val etat = banc.mourirEtRevenir {
            it.activityResultRegistry.dispatchResult(demande.requestCode, Activity.RESULT_OK, Intent().setData(FauxRangement.fichier(nom)))
        }
        rienDeSecret(etat)
        banc.attendreTexte("Sauvegarde non enregistrée.")
        assertTrue(banc.textes().any { "Recommencez" in it })
        assertNull(FauxRangement.lire(nom)); assertEquals(0, Memo(app).derniereSauvegarde)
        banc.toucher("OK")
        jusquAuChoixDeLEndroit()
        choisir(FauxRangement.fichier(nom))
        banc.attendreTexte("Sauvegarde enregistrée.")
    }

    @Test fun `l'appli fermee par Android pendant qu'on tape la phrase`() {
        ouvrir()
        banc.toucher("sauvegarder"); banc.taper("phrase", PHRASE)
        rienDeSecret(banc.mourirEtRevenir { })
        assertTrue(banc.actif("sauvegarder"), "on recommence au choix")
    }

    @Test fun `l'appli fermee par Android pendant le choix du fichier a restaurer`() {
        ouvrir(emptyList())
        banc.toucher("restaurer")
        val demande = shadowOf(banc.activite).nextStartedActivityForResult
        banc.mourirEtRevenir {
            it.activityResultRegistry.dispatchResult(demande.requestCode, Activity.RESULT_OK, Intent().setData(FauxRangement.fichier("s.json", DU_COFFRE)))
        }
        banc.attendre("la phrase demandée") { "Phrase de la sauvegarde" in banc.textes() }
    }

    private fun rienDeSecret(etat: String) {
        assertTrue("LAUNCHED_KEYS" in etat, "l'essai regarde bien tout l'état enregistré : $etat")
        for (secret in listOf(PHRASE, "Tulipe", "42424242", "Banque", "marie")) assertFalse(secret in etat, "$secret : $etat")
        assertFalse(Regex("""(?<![\w-])4242(?![\w-])""") in etat, "4242, et pas dans un numéro tiré au sort par Android : $etat")
    }

    @Test fun `la phrase n'attend pas plus de dix minutes hors de l'appli`() {
        ouvrir()
        jusquALaPhrase()
        banc.taper("phrase", PHRASE)
        fun partirPuisRevenir(minutes: Long) {
            banc.pilote.pause().stop()
            shadowOf(Looper.getMainLooper()).idleFor(Duration.ofMinutes(minutes))
            banc.pilote.restart().start().resume(); Ecran.attendre()
        }
        partirPuisRevenir(9)
        assertEquals(PHRASE, banc.contenu("phrase"))
        banc.tourner() // le mode sombre arrive avec le soir : Android refait l'écran, la personne n'est pas partie
        shadowOf(Looper.getMainLooper()).idleFor(Duration.ofMinutes(11)); Ecran.attendre()
        assertEquals(PHRASE, banc.contenu("phrase"))
        partirPuisRevenir(11)
        assertEquals("", banc.contenu("phrase"))
        banc.taper("phrase", PHRASE); banc.toucher("continuer") // le fichier, lui, est toujours là
        banc.attendre("l'empreinte demandée") { gardien.demandes.isNotEmpty() }
    }

    @Test fun `quitter l'ecran oublie la phrase`() {
        ouvrir()
        banc.toucher("sauvegarder"); banc.taper("phrase", PHRASE)
        ouverte = false; Ecran.attendre(); ouverte = true; Ecran.attendre()
        assertTrue(banc.actif("sauvegarder"))
        banc.toucher("sauvegarder")
        assertEquals("", banc.contenu("phrase"))
    }

    @Test fun `le retour ramene au choix, puis quitte l'ecran`() {
        ouvrir()
        for (reculer in listOf({ banc.retour() }, { banc.toucher("Retour") })) {
            banc.toucher("sauvegarder"); banc.taper("phrase", PHRASE)
            reculer()
            assertTrue(banc.actif("sauvegarder")); assertEquals(0, retours)
        }
        banc.toucher("Retour")
        assertEquals(1, retours)
    }

    @Test fun `ni capture ni apercu quand la phrase est a l'ecran`() {
        fun protege() = banc.activite.window.attributes.flags and FLAG_SECURE != 0
        ouvrir()
        assertFalse(protege())
        banc.toucher("sauvegarder"); assertTrue(protege())
        banc.tourner(); assertTrue(protege())
        banc.retour(); assertFalse(protege())
        jusquALaPhrase(); assertTrue(protege())
        ouverte = false; Ecran.attendre(); assertFalse(protege())
    }

    /** Le clavier ne retient ni ne corrige ce qu'on tape dans un champ de mot de passe ; ici, il reste lisible. */
    @Test fun `la phrase n'est ni apprise ni corrigee`() {
        ouvrir()
        banc.toucher("sauvegarder")
        val infos = EditorInfo()
        assertNotNull(banc.activite.window.decorView.findFocus().onCreateInputConnection(infos))
        assertEquals(InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_PASSWORD, infos.inputType and (InputType.TYPE_MASK_CLASS or InputType.TYPE_MASK_VARIATION))
        assertEquals(0, infos.inputType and InputType.TYPE_TEXT_FLAG_AUTO_CORRECT)
        assertEquals(EditorInfo.IME_ACTION_DONE, infos.imeOptions and EditorInfo.IME_MASK_ACTION)
        banc.taper("phrase", PHRASE)
        assertTrue(PHRASE in banc.textes(), "la phrase se lit, sans points")
    }

    /** Ce qui est à l'écran est toujours la phrase qui sert : rien ne s'y ajoute pendant le calcul. */
    @Test fun `on n'ecrit pas pendant le calcul`() {
        ouvrir(emptyList())
        jusquALaPhrase()
        assertTrue(banc.ecrit("phrase"))
        repeat(2) { // deux fois la même erreur : le clavier revient aussi la seconde fois
            if (it == 0) banc.taper("phrase", "ce n'est pas la bonne")
            banc.toucher("continuer")
            if (!banc.actif("continuer")) assertFalse(banc.ecrit("phrase"))
            banc.attendreTexte("Cette phrase n'ouvre pas ce fichier."); Ecran.attendre()
            assertTrue(banc.ecrit("phrase"))
        }
        banc.taper("phrase", PHRASE); banc.toucher("continuer")
        banc.attendre("l'empreinte demandée") { gardien.demandes.isNotEmpty() }; Ecran.attendre()
        assertFalse(banc.ecrit("phrase")); assertFalse(banc.actif("continuer"))
    }

    @Test fun `TalkBack dit l'etape, l'erreur et l'attente`() {
        Banc.talkBack()
        ouvrir()
        assertEquals(listOf("Sauvegarde"), banc.annonces())
        banc.toucher("sauvegarder")
        assertEquals(listOf("Faire une sauvegarde"), banc.annonces())
        banc.taper("phrase", "trop court"); banc.toucher("continuer")
        assertEquals(listOf("Écrivez au moins 12 caractères."), banc.annonces().distinct())
        banc.taper("phrase", PHRASE); banc.toucher("continuer"); bonDoigt()
        banc.attendre("la fenêtre de fichiers") { fenetreDeFichiers() != null }
        assertEquals(listOf("Préparation de la sauvegarde…", "Sauvegarde"), banc.annonces())
    }

    @Test fun `toucher deux fois n'ouvre qu'une fenetre`() {
        ouvrir()
        banc.toucher("restaurer", fois = 2)
        assertFalse(banc.actif("restaurer"))
        val demande = shadowOf(banc.activite).nextStartedActivityForResult.intent
        assertNull(fenetreDeFichiers())
        shadowOf(banc.activite).receiveResult(demande, Activity.RESULT_CANCELED, null); Ecran.attendre()
        assertTrue(banc.actif("restaurer"))
        banc.toucher("sauvegarder"); banc.taper("phrase", PHRASE)
        banc.toucher("continuer", fois = 2)
        assertEquals(1, gardien.demandes.size); assertFalse(banc.actif("continuer"))
        gardien.demandes.single().oui()
        Ecran.attendre()
        if (fenetreDeFichiers() == null) assertFalse(banc.actif("continuer"), "éteint pendant le calcul")
    }

    // ----- restaurer -----

    @Test fun `restaurer sur un telephone neuf`() {
        ouvrir(emptyList())
        banc.toucher("restaurer")
        with(fenetreDeFichiers().intent) {
            assertEquals(Intent.ACTION_OPEN_DOCUMENT, action); assertEquals("*/*", type)
        }
        choisir(FauxRangement.fichier("ma sauvegarde.json", DU_COFFRE))
        banc.attendreTexte("Celle que vous avez notée en faisant la sauvegarde.")
        // une phrase vide, une mauvaise, puis la bonne, sans choisir le fichier de nouveau
        banc.toucher("continuer")
        assertTrue("Écrivez la phrase de cette sauvegarde." in banc.textes())
        banc.taper("phrase", "ce n'est pas la bonne")
        banc.toucher("continuer")
        banc.attendreTexte("Cette phrase n'ouvre pas ce fichier.")
        assertEquals("ce n'est pas la bonne", banc.contenu("phrase")); assertTrue(gardien.demandes.isEmpty())
        banc.taper("phrase", " $PHRASE ")
        assertFalse("Cette phrase n'ouvre pas ce fichier." in banc.textes())
        banc.toucher("continuer")
        banc.attendre("l'empreinte demandée") { gardien.demandes.isNotEmpty() }
        assertEquals("Restaurer une sauvegarde", gardien.demandes.single().pour)
        assertTrue(coffre.fiches.isEmpty(), "rien avant l'empreinte")
        bonDoigt()
        banc.attendreTexte("4 fiches ajoutées.")
        assertEquals(Fiches.toutes.toSet(), ouvrirTout())
        assertEquals(0, retours)
        banc.toucher("OK")
        assertEquals(1, retours)
    }

    @Test fun `restaurer quand des fiches sont deja la`() {
        ouvrir(listOf(Fiches.banque, Fiches.courriel, Fiches.carte))
        restaurer(); bonDoigt()
        banc.attendreTexte("1 fiche ajoutée, 3 déjà présentes.")
        assertEquals(4, coffre.fiches.size)
    }

    @Test fun `restaurer deux fois le meme fichier`() {
        ouvrir()
        restaurer(); bonDoigt()
        banc.attendreTexte("Toutes les fiches étaient déjà là.")
        assertEquals(4, coffre.fiches.size)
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
            "coupé" to DU_COFFRE.copyOf(DU_COFFRE.size / 2),
            "énorme" to DU_COFFRE + ByteArray(6_000_000) { ' '.code.toByte() },
        )
        for ((quoi, octets) in pasLeNotre) {
            choisir(FauxRangement.fichier("autre", octets))
            banc.attendreTexte("Ce fichier n'est pas une sauvegarde de Trousseau.")
            assertNotNull(FauxRangement.lire("autre"), "$quoi : on ne touche jamais au fichier choisi")
            banc.toucher("Choisir un autre fichier")
        }
        FauxRangement.conduite = Conduite.NE_REND_RIEN
        choisir(FauxRangement.fichier("autre", DU_COFFRE))
        banc.attendreTexte("Ce fichier n'a pas pu être lu. S'il est en ligne, enregistrez-le d'abord sur ce téléphone.")
        FauxRangement.conduite = Conduite.NORMALE
        banc.toucher("Choisir un autre fichier")
        choisir(FauxRangement.fichier("autre", DU_COFFRE))
        banc.attendre("la phrase demandée") { "Phrase de la sauvegarde" in banc.textes() }
    }

    @Test fun `l'export de l'ancien coffre web`() {
        ouvrir(emptyList())
        jusquALaPhrase(DU_COFFRE_WEB)
        assertTrue("Le code principal de l'ancien coffre." in banc.textes())
        banc.taper("phrase", "Clé d'été 2026 !")
        banc.toucher("continuer")
        banc.attendre("l'empreinte demandée") { gardien.demandes.isNotEmpty() }
        bonDoigt()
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
        obstacle.delete() // de la place a été faite : ni le fichier ni la phrase ne sont redemandés
        banc.toucher("continuer")
        banc.attendre("l'empreinte redemandée") { gardien.demandes.size == 2 }
        bonDoigt()
        banc.attendreTexte("4 fiches ajoutées.")
    }

    // ----- clé perdue -----

    private fun perdreLaCle() = FauxMagasin.cles.clear()
    private fun secretsPerdus() = coffre.fiches.count { it.aCompleter }

    @Test fun `restaurer apres avoir perdu la cle`() {
        ouvrir()
        perdreLaCle()
        jusquALaPhrase()
        // tant que le fichier ne s'est pas ouvert, rien n'est abandonné
        banc.taper("phrase", "ce n'est pas la bonne"); banc.toucher("continuer")
        banc.attendreTexte("Cette phrase n'ouvre pas ce fichier.")
        assertEquals(0, secretsPerdus())
        banc.taper("phrase", PHRASE); banc.toucher("continuer")
        banc.attendre("l'empreinte demandée") { gardien.demandes.isNotEmpty() }
        // la personne renonce à l'empreinte : on lui dit ce qui reste à faire, et tout peut reprendre
        gardien.demandes.last().non(); Ecran.attendre()
        assertTrue("Rien n'a encore été restauré. Touchez « Continuer », puis posez votre doigt." in banc.textes())
        assertEquals(3, secretsPerdus()); assertEquals(4, coffre.fiches.size); assertEquals(PHRASE, banc.contenu("phrase"))
        banc.toucher("continuer")
        banc.attendre("l'empreinte redemandée") { gardien.demandes.size == 2 }
        bonDoigt()
        banc.attendreTexte("3 fiches ajoutées, 1 déjà présente.")
        assertEquals(0, secretsPerdus()); assertEquals(Fiches.toutes.toSet(), ouvrirTout())
    }

    @Test fun `partir avant la fin n'abandonne aucun secret`() {
        ouvrir()
        perdreLaCle()
        jusquALaPhrase()
        banc.taper("phrase", PHRASE)
        banc.retour()
        assertEquals(0, secretsPerdus())
        // et pendant que le fichier s'ouvre
        jusquALaPhrase()
        banc.taper("phrase", PHRASE)
        banc.toucher("continuer")
        assertFalse(banc.actif("continuer"), "le calcul est déjà fini : l'essai ne prouve rien")
        banc.retour()
        repeat(2) { Sauvegarde.dechiffrer(DU_COFFRE, PHRASE) } // le même calcul, commencé après : l'autre est fini
        Ecran.attendre()
        assertEquals(0, secretsPerdus()); assertTrue(gardien.demandes.isEmpty())
    }

    private companion object {
        const val PHRASE = "quatre mots pour ouvrir"
        val DU_COFFRE by lazy { Sauvegarde.chiffrer(Fiches.toutes, PHRASE) }
        /** Fait par la vraie page de l'ancien coffre, avec des valeurs inventées (voir ContenuTest). */
        val DU_COFFRE_WEB = """{"v":1,"kdf":"PBKDF2-SHA256","iter":600000,"salt":"RKhWOirc5TeLIkfl4EoVhw==","iv":"4LZkD05dhqMRnj79","ct":"gsDifmUz9HuIeeCskj4Yu0kei1lavqHkei4kmXnSCxDUZGJuUHLYWAQQSakSJk0WGJ8ORLwljE5XF9l0WfprZDTq5pUMbCNItCfOKnK2I6Ad/rDKMPy8RI9c2cwmg2RPYzicLA53tD1M6tOxXOVi32tt4sEJOdcPhc5pxvyXFWFYIDddRxIX0VQQwZTeZA=="}""".toByteArray()
    }
}

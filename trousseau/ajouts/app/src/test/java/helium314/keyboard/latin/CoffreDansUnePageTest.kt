// SPDX-License-Identifier: GPL-3.0-only
package helium314.keyboard.latin

import android.app.KeyguardManager
import android.content.Intent
import android.os.Handler
import android.os.Looper
import android.text.InputFilter
import android.text.InputType
import android.view.KeyEvent
import android.view.inputmethod.EditorInfo
import android.view.inputmethod.ExtractedText
import android.view.inputmethod.ExtractedTextRequest
import android.view.inputmethod.InputConnection
import android.view.inputmethod.InputConnectionWrapper
import android.widget.EditText
import fr.trousseau.coffre.Partie
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config
import org.robolectric.shadows.ShadowSystemClock
import java.time.Duration
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertNotNull
import kotlin.test.assertNull
import kotlin.test.assertTrue

/** Le coffre écrit, avec le vrai clavier, dans des champs qui se comportent comme ceux des pages web et des applis. */
@RunWith(RobolectricTestRunner::class)
@Config(shadows = [ServiceBranche::class, AttenteSansLimite::class], qualifiers = BancClavier.TELEPHONE)
class CoffreDansUnePageTest {
    private val banc = BancClavier(moteur = false, rapide = true)
    private val clavier = banc.latinIME
    private val coffre = clavier.mCoffre
    private val texte get() = banc.texte

    private val telephone = InputType.TYPE_CLASS_PHONE
    private val nombre = InputType.TYPE_CLASS_NUMBER
    private val texteSimple = InputType.TYPE_CLASS_TEXT
    private val message = texteSimple or InputType.TYPE_TEXT_FLAG_MULTI_LINE or InputType.TYPE_TEXT_FLAG_CAP_SENTENCES
    private val motDePasse = texteSimple or InputType.TYPE_TEXT_VARIATION_WEB_PASSWORD

    private val secret = "Kravolin.zubrec/Tamosk9"
    private val carte = mapOf(Partie.NUMERO to "4242424242424242", Partie.EXPIRATION to "05/2031", Partie.CVC to "123",
        Partie.TITULAIRE to "MARIE EXEMPLE")
    private val compte = mapOf(Partie.IDENTIFIANT to "marie.exemple", Partie.MOT_DE_PASSE to secret)

    /** Ce qu'une page ou une appli fait de son champ, et ce qu'elle en dit au clavier. */
    private inner class Page(vraie: InputConnection) : InputConnectionWrapper(vraie, false) {
        /** Le contenu voulu par la page, après chaque écriture ou effacement. */
        var script: (String) -> String = { it }
        /** Ce que l'appli répond quand le clavier lui demande son texte. */
        var dit: (String) -> String? = { it }
        /** Android l'a remplacée : ce qu'on y écrit est perdu, sans erreur. */
        var morte = false
        var attente = 0L
        var questions = 0
        val ecrits = mutableListOf<String>()

        private fun <T> reponse(r: T): T {
            questions++
            ShadowSystemClock.advanceBy(Duration.ofMillis(attente))
            return r
        }
        private fun appliquer() {
            val voulu = script(texte)
            if (voulu == texte) return
            val filtres = banc.champ.text.filters
            banc.champ.text.filters = arrayOf() // la page écrit ce qu'elle veut
            banc.champ.text.replace(0, banc.champ.length(), voulu)
            banc.champ.text.filters = filtres
            banc.champ.setSelection(banc.champ.length())
        }
        /** Le clavier envoie la touche elle-même quand l'appli ne montre pas son texte. */
        override fun sendKeyEvent(touche: KeyEvent): Boolean {
            if (morte) return true
            if (touche.action == KeyEvent.ACTION_DOWN && touche.keyCode == KeyEvent.KEYCODE_DEL && banc.champ.length() > 0)
                banc.champ.text.delete(banc.champ.length() - 1, banc.champ.length())
            return true
        }
        override fun commitText(text: CharSequence, position: Int): Boolean {
            ecrits += text.toString()
            return morte || super.commitText(text, position).also { appliquer() }
        }
        override fun deleteSurroundingText(avant: Int, apres: Int) =
            morte || super.deleteSurroundingText(avant, apres).also { appliquer() }
        private fun montre(partie: String) = if (morte) null else dit(partie)
        override fun getTextBeforeCursor(n: Int, flags: Int) = reponse(montre(texte.take(banc.champ.selectionStart))?.takeLast(n))
        override fun getTextAfterCursor(n: Int, flags: Int) = reponse(montre(texte.drop(banc.champ.selectionEnd))?.take(n))
        override fun getSelectedText(flags: Int) = reponse(if (morte) null else super.getSelectedText(flags))
        override fun getExtractedText(demande: ExtractedTextRequest?, flags: Int): ExtractedText? = reponse(montre(texte)?.let {
            ExtractedText().apply {
                text = it
                selectionStart = if (it.isEmpty()) 0 else banc.champ.selectionStart
                selectionEnd = if (it.isEmpty()) 0 else banc.champ.selectionEnd
            }
        })
    }

    private lateinit var page: Page

    /** Un nouveau champ, annoncé au clavier comme le fait Android. */
    private fun ouvrir(type: Int, contenu: String = "", vararg filtres: InputFilter): Page {
        banc.champ.filters = filtres
        banc.champ.inputType = type
        banc.champ.setText(contenu)
        banc.champ.setSelection(banc.champ.length())
        val infos = EditorInfo()
        page = Page(banc.champ.onCreateInputConnection(infos)!!)
        demarrer(infos, page)
        return page
    }

    private fun demarrer(infos: EditorInfo, connexion: InputConnection, paquet: String = "fr.exemple", attente: Long = 300) {
        infos.packageName = paquet
        ServiceBranche.infos = infos
        ServiceBranche.connexion = connexion
        clavier.onStartInput(infos, true)
        clavier.onStartInputView(infos, true)
        banc.attendre(attente)
    }

    /** La page passe au champ suivant ; le texte de celui-ci est rendu. */
    private fun champSuivant(type: Int = telephone, contenu: String = "", attente: Long = 300): EditText {
        val champ = EditText(banc.champ.context).apply { inputType = type; setText(contenu); setSelection(contenu.length) }
        val infos = EditorInfo()
        val connexion = champ.onCreateInputConnection(infos)!!
        demarrer(infos, connexion, attente = attente)
        return champ
    }

    /** Une fiche ouverte par l'empreinte, sans rien écrire encore. */
    private fun ouvrirFiche(parties: Map<Partie, String>) {
        val remplissage = coffre.remplissage
        remplissage.reussi(remplissage.demander("fiche-1", Partie.EMAIL, assertNotNull(coffre.champActuel())), parties)
        banc.attendre(1_000)
        assertEquals(parties.keys, remplissage.partiesDisponibles())
    }

    private fun appuyer(partie: Partie, puis: Long = 1_000): Boolean =
        coffre.remplissage.saisirPartie(partie).also { banc.attendre(puis) }

    private fun choisir(forme: String): Boolean = coffre.saisirForme(forme).also { banc.attendre(1_000) }

    // ------------------------------------------------------------------ la date

    @Test fun `la date dans des champs de toutes sortes`() {
        val chiffres = InputFilter { source, _, _, _, _, _ -> if (source.all(Char::isDigit)) null else "" } // refuse tout le bloc
        fun champ(nom: String, attendu: String, type: Int = telephone, vararg filtres: InputFilter, script: (String) -> String = { it }) {
            for (avant in listOf("", "12/29", "1229")) {
                val p = ouvrir(type, avant, *filtres)
                p.script = script
                if (coffre.remplissage.partiesDisponibles().isEmpty()) ouvrirFiche(carte)
                assertTrue(appuyer(Partie.EXPIRATION))
                assertEquals(attendu, texte, "$nom, avec « $avant »")
                assertNull(coffre.suite, nom)
                assertTrue(coffre.remplissage.partiesDisponibles().isNotEmpty(), "les boutons restent")
            }
        }
        champ("ordinaire", "05/31")
        champ("nombre", "0531", nombre)
        champ("cinq caractères", "05/31", telephone, InputFilter.LengthFilter(5))
        champ("quatre caractères", "0531", telephone, InputFilter.LengthFilter(4))
        champ("refuse la barre", "0531", telephone, chiffres)
        champ("met sa barre", "05/31") { it.filter(Char::isDigit).chunked(2).joinToString("/") }
        champ("met des espaces", "05 / 31") { it.filter(Char::isDigit).chunked(2).joinToString(" / ") }
        coffre.remplissage.oublier()
        champ("met une barre de plus", "05/31") { it.replace(Regex("^(\\d\\d)(.+)"), "$1/$2").take(8).replace("///", "//") }
        champ("attend quatre chiffres", "05/2031") { t ->
            if (t.isEmpty()) "" else t.filter(Char::isDigit).let { d -> if (d.length == 4) "${d.take(2)}/${d.drop(2)}__" else "${d.take(2)}/${d.drop(2)}" }
        }
        champ("texte", "05/31", texteSimple)
    }

    @Test fun `aucune forme ne va, la personne choisit, puis tout redevient normal`() {
        ouvrir(telephone).script = { if (it == "31") "31" else "" }
        ouvrirFiche(carte)
        assertTrue(appuyer(Partie.EXPIRATION))
        assertEquals(listOf("05/31", "05/31", "0531", "05/2031"), page.ecrits) // la première deux fois : elle s'est peut-être perdue
        val suite = assertNotNull(coffre.suite)
        assertEquals("Vérifiez la date : ce champ attend une autre forme.", suite.message)
        assertEquals(listOf("05/2031", "05", "31", "2031"), suite.formes)
        assertTrue(choisir("05")) // refusé aussi : les autres restent proposés
        assertEquals(suite.formes, coffre.suite?.formes)
        assertFalse(choisir("06/2031"), "seulement ce qui est proposé")
        assertTrue(choisir("31"))
        assertEquals("31", texte)
        assertNull(coffre.suite)
    }

    @Test fun `la suite disparait a la touche suivante et dans un autre champ`() {
        ouvrir(telephone).script = { "" }
        ouvrirFiche(carte)
        appuyer(Partie.EXPIRATION)
        assertNotNull(coffre.suite)
        banc.touche('7')
        assertNull(coffre.suite)
        appuyer(Partie.EXPIRATION)
        assertNotNull(coffre.suite)
        banc.effacer()
        assertNull(coffre.suite)
        appuyer(Partie.EXPIRATION)
        champSuivant()
        assertNull(coffre.suite)
        assertFalse(coffre.saisirForme("05"), "un bouton qui n'est plus là")
    }

    @Test fun `la suite disparait avec la fiche`() {
        for (fin in listOf<() -> Unit>(
            { coffre.remplissage.oublier() }, // la croix de la barre
            { clavier.sendBroadcast(Intent(Intent.ACTION_SCREEN_OFF)); banc.attendre(10) },
            { banc.attendre(60_000) },
        )) {
            ouvrir(telephone).script = { "" }
            ouvrirFiche(carte)
            appuyer(Partie.EXPIRATION)
            assertNotNull(coffre.suite)
            fin()
            assertNull(coffre.suite)
            assertFalse(coffre.saisirForme("05"))
            assertEquals(emptySet(), coffre.remplissage.partiesDisponibles())
        }
    }

    @Test fun `le mois puis l'annee`() {
        ouvrir(telephone, "", InputFilter.LengthFilter(2))
        ouvrirFiche(carte)
        appuyer(Partie.EXPIRATION)
        assertEquals("05", texte)
        assertNull(coffre.suite, "le mois est déjà là")
        banc.touche('\n') // « Suivant »
        ouvrir(telephone, "", InputFilter.LengthFilter(2))
        assertEquals(listOf("2031", "31"), coffre.suite?.formes)
        assertNull(coffre.suite?.message)
        clavier.onStartInput(ServiceBranche.infos, true) // la page l'annonce encore une fois
        assertEquals(listOf("2031", "31"), coffre.suite?.formes)
        banc.attendre(300)
        assertTrue(choisir("2031"))
        assertEquals("31", texte, "deux chiffres seulement")
        assertNull(coffre.suite)
        champSuivant()
        assertNull(coffre.suite)
    }

    @Test fun `l'annee n'est proposee que dans le champ suivant de la meme appli`() {
        fun mois() {
            coffre.remplissage.oublier()
            ouvrir(telephone, "", InputFilter.LengthFilter(2)); ouvrirFiche(carte); appuyer(Partie.EXPIRATION)
        }
        mois()
        champSuivant()
        assertNotNull(coffre.suite)
        banc.attendre(2_000)
        champSuivant()
        assertNull(coffre.suite, "celui d'après")
        mois()
        demarrer(EditorInfo().apply { inputType = telephone }, page, "fr.exemple.autre")
        assertNull(coffre.suite)
        mois()
        champSuivant()
        appuyer(Partie.CVC)
        assertNull(coffre.suite, "une autre partie a été choisie")
        mois()
        coffre.remplissage.oublier()
        champSuivant()
        assertNull(coffre.suite)
    }

    @Test fun `un second appui sur la date propose les autres formes`() {
        ouvrir(telephone)
        ouvrirFiche(carte)
        appuyer(Partie.EXPIRATION)
        assertEquals("05/31", texte)
        assertNull(coffre.suite)
        appuyer(Partie.EXPIRATION) // la page a dit « date invalide »
        assertEquals(listOf("05/31"), page.ecrits)
        assertEquals(listOf("05/2031", "05", "31", "2031"), coffre.suite?.formes)
        choisir("05/2031")
        assertEquals("05/2031", texte)
        // La page a vidé le champ elle-même : la date est écrite de nouveau.
        banc.champ.text.clear()
        appuyer(Partie.EXPIRATION)
        assertEquals("05/31", texte)
    }

    // ------------------------------------------------------------------ la page passe au champ suivant

    @Test fun `la page passe seule au champ suivant, rien n'y est ecrit`() {
        for ((partie, longueur) in listOf(Partie.NUMERO to 16, Partie.EXPIRATION to 2, Partie.EXPIRATION to 5)) for (ancien in listOf("", "12")) {
            var suivant: EditText? = null
            ouvrir(telephone, "", InputFilter.LengthFilter(longueur))
            ouvrirFiche(carte)
            page.script = { t -> t.also { if (t.length >= longueur) Handler(Looper.getMainLooper()).post { suivant = champSuivant(contenu = ancien) } } }
            appuyer(partie, puis = 5_000)
            assertEquals(carte.getValue(Partie.NUMERO).takeIf { partie == Partie.NUMERO } ?: "05/31".take(longueur), texte)
            assertEquals(ancien, assertNotNull(suivant).text.toString())
            assertNull(coffre.suite)
        }
    }

    @Test fun `la page change de champ entre l'effacement et l'ecriture`() {
        ouvrir(telephone, "12/29")
        ouvrirFiche(carte)
        assertTrue(coffre.remplissage.saisirPartie(Partie.EXPIRATION))
        assertEquals("", texte)
        val suivant = champSuivant()
        banc.attendre(20_000)
        assertEquals("", texte)
        assertEquals("", suivant.text.toString())
        assertEquals(emptyList(), page.ecrits.filter { it.isNotEmpty() })
    }

    // ------------------------------------------------------------------ les appuis

    @Test fun `double appui, une seule ecriture, meme si un autre bouton a pris la place`() {
        ouvrir(telephone)
        ouvrirFiche(carte)
        assertTrue(appuyer(Partie.NUMERO, puis = 200))
        assertFalse(appuyer(Partie.EXPIRATION, puis = 100), "le second appui d'un double appui")
        assertEquals("4242424242424242", texte)
        champSuivant(attente = 50) // la page est passée au champ suivant entre les deux appuis
        assertFalse(coffre.remplissage.saisirPartie(Partie.CVC))
        ouvrir(telephone, "12/29")
        banc.attendre(1_000)
        assertTrue(appuyer(Partie.EXPIRATION, puis = 0)) // le champ est vidé, la date pas encore écrite
        assertFalse(appuyer(Partie.EXPIRATION, puis = 200))
        assertEquals("05/31", texte)
        assertEquals(listOf("05/31"), page.ecrits)
    }

    @Test fun `une demi-seconde plus tard, dans le champ suivant, un autre bouton ecrit`() {
        ouvrir(telephone)
        ouvrirFiche(carte)
        assertTrue(appuyer(Partie.NUMERO, puis = 100))
        champSuivant()
        banc.attendre(400)
        assertTrue(appuyer(Partie.CVC), "ce n'est plus un double appui")
    }

    @Test fun `une adresse touchee deux fois n'est ecrite qu'une fois`() {
        for (type in listOf(texteSimple, message, texteSimple or InputType.TYPE_TEXT_VARIATION_WEB_EMAIL_ADDRESS)) {
            ouvrir(type, "jean@exemple.fr mar")
            assertTrue(coffre.saisir("marie@exemple.fr", Partie.EMAIL))
            coffre.saisir("marie@exemple.fr", Partie.EMAIL)
            banc.attendre(1_000)
            coffre.saisir("marie@exemple.fr", Partie.EMAIL)
            banc.attendre(1_000)
            assertEquals("jean@exemple.fr marie@exemple.fr", texte)
        }
    }

    @Test fun `la personne tape pendant que la date est essayee, on s'arrete`() {
        ouvrir(telephone)
        ouvrirFiche(carte)
        page.script = { it.replace("/", "//") } // aucune forme ne convient
        assertTrue(coffre.remplissage.saisirPartie(Partie.EXPIRATION))
        banc.touche('7')
        val laisse = texte
        banc.attendre(5_000)
        assertEquals(laisse, texte)
        assertEquals(1, page.ecrits.count { it.length > 1 })
    }

    // ------------------------------------------------------------------ ce que l'appli dit de son texte

    @Test fun `l'appli cache son texte, la valeur n'est jamais en double`() {
        val reponses = mapOf<String, (String) -> String?>("rien" to { null }, "vide" to { "" })
        for ((nom, reponse) in reponses) for (partie in listOf(Partie.MOT_DE_PASSE, Partie.IDENTIFIANT)) {
            ouvrir(if (partie == Partie.MOT_DE_PASSE) motDePasse else texteSimple).dit = reponse
            ouvrirFiche(compte)
            appuyer(partie)
            assertEquals(compte[partie], texte, nom)
            appuyer(partie)
            appuyer(partie)
            assertEquals(compte[partie], texte, "$nom, trois appuis")
            assertNull(coffre.suite)
            banc.effacer(30) // la personne efface tout et recommence
            assertEquals("", texte)
            appuyer(partie)
            assertEquals(compte[partie], texte, "$nom, après avoir effacé")
        }
        for ((nom, reponse) in reponses) {
            ouvrir(motDePasse).dit = reponse
            ouvrirFiche(compte)
            appuyer(Partie.IDENTIFIANT) // par erreur
            appuyer(Partie.MOT_DE_PASSE)
            assertEquals(secret, texte, nom)
        }
        ouvrir(telephone).dit = { null }
        ouvrirFiche(carte)
        repeat(3) { appuyer(Partie.EXPIRATION) }
        assertEquals("05/31", texte)
        assertNull(coffre.suite)
        ouvrir(telephone).dit = { "" } // le clavier croit que rien n'est accepté : les essais se remplacent
        appuyer(Partie.EXPIRATION)
        assertEquals("05/2031", texte)
        assertTrue(choisir("05"))
        assertEquals("05", texte.takeLast(2))
        assertTrue(texte.length <= 4, texte)
    }

    @Test fun `la date dans un message, le reste du message ne bouge jamais`() {
        ouvrir(message, "Ma carte expire le ")
        ouvrirFiche(carte)
        repeat(3) { appuyer(Partie.EXPIRATION) }
        assertEquals("Ma carte expire le 05/31", texte)
        assertNull(coffre.suite)
        ouvrir(telephone, "", InputFilter.LengthFilter(2))
        appuyer(Partie.EXPIRATION)
        ouvrir(message, "Ma carte expire en ") // au lieu du champ de l'année
        assertTrue(choisir("2031"))
        assertEquals("Ma carte expire en 2031", texte)
    }

    @Test fun `des points ou un texte sans la fin, rien n'est affirme`() {
        for ((nom, dit) in mapOf<String, (String) -> String?>("points" to { "•".repeat(it.length) }, "sans la fin" to { it.take(10) })) {
            ouvrir(motDePasse, "ancien").dit = dit
            ouvrirFiche(compte)
            appuyer(Partie.MOT_DE_PASSE)
            assertEquals(secret, texte.takeLast(secret.length), nom)
            assertNull(coffre.suite, nom)
            assertEquals(listOf(secret), page.ecrits)
        }
    }

    @Test fun `mot de passe coupe par le champ`() {
        for (dit in listOf<(String) -> String?>({ it }, { "•".repeat(it.length) })) {
            ouvrir(motDePasse, "ancien", InputFilter.LengthFilter(20)).dit = dit
            ouvrirFiche(compte)
            appuyer(Partie.MOT_DE_PASSE)
            assertEquals(secret.take(20), texte)
            assertEquals("Ce champ n'accepte que 20 caractères : le mot de passe est incomplet.", coffre.suite?.message)
            assertEquals(emptyList(), coffre.suite?.formes)
            assertFalse(coffre.saisirForme("05"))
            banc.touche('a')
            assertNull(coffre.suite)
        }
    }

    @Test fun `une appli qui met deux secondes a repondre ne bloque le clavier que le temps d'une question`() {
        for (reponse in listOf<(String) -> String?>({ null }, { it })) for (partie in listOf(Partie.IDENTIFIANT, Partie.MOT_DE_PASSE)) {
            ouvrir(texteSimple, "ancien")
            ouvrirFiche(compte)
            page.dit = reponse
            page.attente = 2_000
            page.questions = 0
            appuyer(partie)
            assertEquals(1, page.questions)
            assertTrue(texte.endsWith(compte.getValue(partie)), texte)
            assertEquals(1, page.ecrits.size)
        }
        ouvrir(telephone, "12/29")
        ouvrirFiche(carte)
        page.attente = 2_000
        page.questions = 0
        appuyer(Partie.EXPIRATION)
        assertEquals("05/31", texte)
        assertEquals(1, page.questions)
    }

    @Test fun `une appli normale n'est pas interrogee plus que necessaire`() {
        ouvrir(motDePasse, "ancien")
        ouvrirFiche(compte)
        page.questions = 0
        appuyer(Partie.MOT_DE_PASSE)
        // Le contenu, puis texte et curseur après l'effacement et après l'écriture, vivante avant d'écrire, puis la relecture.
        assertEquals(7, page.questions)
    }

    // ------------------------------------------------------------------ une connexion morte, ou une valeur perdue

    @Test fun `connexion morte un instant, la valeur arrive une fois, a la place de l'ancienne`() {
        for ((partie, attendu) in listOf(Partie.MOT_DE_PASSE to secret, Partie.EXPIRATION to "05/31")) for (avantEffacement in listOf(true, false)) {
            ouvrir(if (partie == Partie.EXPIRATION) telephone else motDePasse, "ancien")
            ouvrirFiche(compte + carte)
            page.morte = avantEffacement
            assertTrue(coffre.remplissage.saisirPartie(partie))
            page.morte = true
            banc.attendre(80)
            assertEquals(emptyList(), page.ecrits)
            page.morte = false
            banc.attendre(1_000)
            assertEquals(attendu, texte)
            assertEquals(listOf(attendu), page.ecrits)
            assertNull(coffre.suite)
        }
    }

    @Test fun `connexion morte un instant, une autre forme de la date attend aussi`() {
        ouvrir(telephone, "", InputFilter.LengthFilter(2))
        page.script = { if (it == "05") "0" else it } // une page qui ne prend rien de la date
        ouvrirFiche(carte)
        appuyer(Partie.EXPIRATION)
        assertNotNull(coffre.suite)
        page.script = { it }
        page.ecrits.clear()
        page.morte = true
        assertTrue(coffre.saisirForme("31"))
        banc.attendre(80)
        assertEquals(emptyList(), page.ecrits)
        page.morte = false
        banc.attendre(1_000)
        assertEquals("31", texte)
        assertEquals(listOf("31"), page.ecrits)
    }

    @Test fun `connexion morte pour de bon, rien n'est note et un nouvel appui ecrit`() {
        val usages = mutableListOf<String>()
        coffre.ficheEcrite = { fiche, _ -> usages += fiche }
        ouvrir(motDePasse, "ancien")
        ouvrirFiche(compte)
        assertTrue(coffre.remplissage.saisirPartie(Partie.MOT_DE_PASSE))
        page.morte = true
        banc.attendre(5_000)
        assertEquals(emptyList(), page.ecrits)
        assertEquals(emptyList(), usages)
        page.morte = false
        assertTrue(appuyer(Partie.MOT_DE_PASSE))
        assertEquals(secret, texte)
        assertEquals(listOf("fiche-1"), usages)
    }

    @Test fun `retour de l'empreinte sur Android 17, le champ demarre deux fois et la premiere connexion est morte`() {
        ouvrir(motDePasse, "ancien")
        val remplissage = coffre.remplissage
        val jeton = remplissage.demander("fiche-1", Partie.MOT_DE_PASSE, assertNotNull(coffre.champActuel()))
        remplissage.reussi(jeton, compte)
        val infos = ServiceBranche.infos
        val morte = Page(banc.champ.onCreateInputConnection(EditorInfo())!!).apply { morte = true }
        ServiceBranche.connexion = morte
        clavier.onStartInput(infos, false)
        clavier.onStartInputView(infos, false)
        banc.attendre(82)
        ServiceBranche.connexion = page
        clavier.onStartInput(infos, false)
        clavier.onStartInputView(infos, false)
        banc.attendre(2_000)
        assertEquals(secret, texte)
        assertEquals(emptyList(), morte.ecrits)
        assertEquals(listOf(secret), page.ecrits)
    }

    @Test fun `une page qui vide le champ une fois recoit la valeur de nouveau, sinon le bouton marche encore`() {
        for ((partie, attendu) in listOf(Partie.MOT_DE_PASSE to secret, Partie.EXPIRATION to "05/31", Partie.NUMERO to "4242424242424242")) {
            ouvrir(if (partie == Partie.MOT_DE_PASSE) motDePasse else telephone)
            ouvrirFiche(compte + carte)
            var perdues = 1
            page.script = { if (it.isNotEmpty() && perdues-- > 0) "" else it }
            appuyer(partie)
            if (partie == Partie.NUMERO) { // pas relu : la personne voit le champ vide et appuie encore
                assertEquals("", texte)
                assertTrue(appuyer(partie))
            }
            assertEquals(attendu, texte)
            assertEquals(listOf(attendu, attendu), page.ecrits)
            assertNull(coffre.suite)
        }
    }

    // ------------------------------------------------------------------ ce qui arrête une écriture

    @Test fun `ecran eteint, telephone verrouille, autre appli, clavier arrete ou trop tard pendant une ecriture`() {
        val garde = shadowOf(clavier.getSystemService(KeyguardManager::class.java))
        val arrets = mapOf<String, () -> Unit>(
            "écran éteint" to { clavier.sendBroadcast(Intent(Intent.ACTION_SCREEN_OFF)) },
            "verrouillé" to { garde.setKeyguardLocked(true) },
            "autre appli" to { ServiceBranche.infos = EditorInfo().apply { inputType = telephone; packageName = "fr.exemple.autre" } },
            "sans champ" to { ServiceBranche.infos = EditorInfo().apply { packageName = "fr.exemple" } },
            "clavier arrêté" to { coffre.arreter(); coffre.demarrer() },
            "trop tard" to { ShadowSystemClock.advanceBy(Duration.ofSeconds(15)) }, // le téléphone s'est figé
        )
        for ((nom, arret) in arrets) for (essais in 0..1) {
            ouvrir(telephone, if (essais == 0) "12/29" else "")
            ouvrirFiche(carte)
            page.script = { if (it.isEmpty()) "" else "?" } // il faudrait essayer toutes les formes
            assertTrue(coffre.remplissage.saisirPartie(Partie.EXPIRATION))
            assertEquals(essais, page.ecrits.size)
            arret()
            banc.attendre(20_000)
            assertEquals(essais, page.ecrits.size, nom)
            assertNull(coffre.suite, nom)
            garde.setKeyguardLocked(false)
            coffre.remplissage.oublier()
        }
    }

    @Test fun `la fiche ecrite est signalee une seule fois, et pas pour une adresse sans empreinte`() {
        val usages = mutableListOf<Pair<String, String>>()
        coffre.ficheEcrite = { fiche, appli -> usages += fiche to appli }
        ouvrir(telephone, "12/29")
        ouvrirFiche(carte)
        coffre.saisir("marie@exemple.fr", Partie.EMAIL)
        banc.attendre(1_000)
        assertEquals(emptyList(), usages)
        coffre.remplissage.saisirPartie(Partie.EXPIRATION)
        assertEquals(emptyList(), usages, "le champ est seulement vidé")
        banc.attendre(1_000)
        appuyer(Partie.CVC)
        assertEquals(listOf("fiche-1" to "fr.exemple"), usages)
    }

    // ------------------------------------------------------------------ la valeur arrive exactement

    @Test fun `espaces, accents, emoji, dollar et barre oblique inverse arrivent tels quels`() {
        val valeurs = listOf("a b  c", " bord ", "Élodie Çà-Œuvre", "mot😀de👩‍👩‍👧passe", "\$1\\n\\\\\$0%s", "ÉTÉ d'hiver.", "http://a.b/ c", "x\tz", "« ? ! »")
        for (type in listOf(texteSimple, message, motDePasse, texteSimple or InputType.TYPE_TEXT_VARIATION_WEB_EDIT_TEXT))
            for (valeur in valeurs) for (partie in listOf(Partie.MOT_DE_PASSE, Partie.TITULAIRE)) {
                coffre.remplissage.oublier()
                ouvrir(type)
                ouvrirFiche(mapOf(partie to valeur))
                appuyer(partie)
                assertEquals(valeur, texte)
                assertEquals("", banc.enCours)
            }
    }
}

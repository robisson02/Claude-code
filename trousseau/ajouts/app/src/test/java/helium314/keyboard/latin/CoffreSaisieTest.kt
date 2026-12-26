// SPDX-License-Identifier: GPL-3.0-only
package helium314.keyboard.latin

import android.app.KeyguardManager
import android.content.Intent
import android.inputmethodservice.InputMethodService
import android.os.Binder
import android.os.Looper
import android.os.UserManager
import android.text.InputFilter
import android.text.InputType
import android.text.Selection
import android.view.ContextThemeWrapper
import android.view.inputmethod.BaseInputConnection
import android.view.inputmethod.EditorInfo
import android.view.inputmethod.InputBinding
import android.view.inputmethod.InputConnection
import android.widget.EditText
import fr.correcteurreel.ProfilUtilisateur
import fr.correcteurreel.Saisie
import fr.trousseau.coffre.Partie
import helium314.keyboard.ShadowInputMethodManager2
import helium314.keyboard.ShadowLocaleManagerCompat
import helium314.keyboard.event.Event
import helium314.keyboard.keyboard.internal.keyboard_parser.floris.KeyCode
import helium314.keyboard.latin.coffre.CoffreClavier
import helium314.keyboard.latin.common.Constants
import helium314.keyboard.latin.common.LocaleUtils.constructLocale
import helium314.keyboard.latin.correcteur.CorrecteurReel
import helium314.keyboard.latin.inputlogic.InputLogic
import helium314.keyboard.latin.settings.Settings
import helium314.keyboard.latin.utils.Log
import helium314.keyboard.latin.utils.SubtypeSettings
import helium314.keyboard.latin.utils.prefs
import org.junit.runner.RunWith
import org.robolectric.Robolectric
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config
import org.robolectric.annotation.Implementation
import org.robolectric.annotation.Implements
import org.robolectric.shadows.ShadowLog
import java.time.Duration
import kotlin.test.BeforeTest
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertNotNull
import kotlin.test.assertTrue

/** Le clavier entier, avec le moteur français et un vrai champ de texte d'Android (son vrai InputConnection). */
@RunWith(RobolectricTestRunner::class)
// Le paquet inventé isole cette classe : InputLogicTest remplace Handler, ce qui casse les objets créés ici.
@Config(instrumentedPackages = ["bac.a.sable.coffre"], shadows = [
    ShadowLocaleManagerCompat::class,
    ShadowInputMethodManager2::class,
    ShadowKeyboardSwitcher::class,
    ServiceDeSaisie::class,
    HistoriqueEspion::class,
])
class CoffreSaisieTest {
    private val clavier = Robolectric.setupService(LatinIME::class.java)
    private val remplissage get() = clavier.mCoffre.remplissage
    private val connexion get() = clavier.mInputLogic.mConnection
    private val compositeur get() = lire<WordComposer>(clavier.mInputLogic, InputLogic::class.java, "mWordComposer")
    private val dernierMot get() = lire<LastComposedWord>(clavier.mInputLogic, InputLogic::class.java, "mLastComposedWord")
    private val moteur get() = lire<Saisie?>(null, CorrecteurReel::class.java, "saisie")

    private lateinit var champ: EditText
    private val texte get() = champ.text.toString()
    private var positions = IntArray(4)

    private val texteSimple = InputType.TYPE_CLASS_TEXT
    private val message = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_FLAG_MULTI_LINE
    private val motDePasse = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_PASSWORD
    private val email = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_EMAIL_ADDRESS

    /** Mots inconnus du dictionnaire : chacun serait gardé en quarantaine s'il était appris. */
    private val secret = "Kravolin.zubrec/Tamosk9"
    private val morceaux = listOf("kravolin", "zubrec", "tamosk")

    @Suppress("UNCHECKED_CAST")
    private fun <T> lire(objet: Any?, classe: Class<*>, nom: String): T =
        classe.getDeclaredField(nom).apply { isAccessible = true }.get(objet) as T

    @BeforeTest
    fun preparer() {
        ShadowLog.stream = null
        ServiceDeSaisie.raz()
        HistoriqueEspion.mots.clear()
        // Le moteur se charge en arrière-plan : l'attendre d'abord, sinon la fin d'un test ferme ses fichiers.
        val limite = System.nanoTime() + 120_000_000_000
        while (moteur == null && !echecDuMoteur() && System.nanoTime() < limite) Thread.sleep(50)
        val correcteur = assertNotNull(moteur, Log.getLog().filter { it.tag == "CorrecteurReel" }.joinToString("\n")).correcteur
        correcteur.profil = ProfilUtilisateur(correcteur.lexique)
        val francais = SubtypeSettings.getResourceSubtypesForLocale("fr".constructLocale()).first()
        SubtypeSettings.addEnabledSubtype(clavier.prefs(), francais)
        SubtypeSettings.setSelectedSubtype(clavier.prefs(), francais)
        demarrer(creer(texteSimple))
        assertTrue(CorrecteurReel.actif(Settings.getValues()), "sans le moteur, ces tests ne prouveraient rien")
        cacher()
    }

    private fun echecDuMoteur() = Log.getLog().any { "impossible de charger le correcteur" in it.message }

    // ------------------------------------------------------------------ ce que fait le système

    private fun avancer(ms: Long) = shadowOf(Looper.getMainLooper()).idleFor(Duration.ofMillis(ms))

    private fun creer(inputType: Int, contenu: String = "", reglage: EditText.() -> Unit = {}) =
        EditText(ContextThemeWrapper(RuntimeEnvironment.getApplication(), android.R.style.Theme_Material_Light)).apply {
            id = 77
            this.inputType = inputType
            reglage()
            setText(contenu)
            setSelection(text.length)
        }

    private fun demarrer(c: EditText, visible: Boolean = true, reprise: Boolean = false, paquet: String = "fr.exemple.appli") {
        champ = c
        val info = EditorInfo()
        ServiceDeSaisie.ic = c.onCreateInputConnection(info)
        info.packageName = paquet // ce qu'ajoute InputMethodManager.createInputConnection
        info.fieldId = c.id
        info.autofillId = c.autofillId
        ServiceDeSaisie.info = info
        positions = positionsActuelles()
        clavier.onStartInput(info, reprise)
        if (visible) montrer(reprise)
    }

    private fun montrer(reprise: Boolean = false) {
        ServiceDeSaisie.visible = true
        clavier.onStartInputView(ServiceDeSaisie.info, reprise)
    }

    private fun cacher() {
        clavier.onFinishInputView(false)
        ServiceDeSaisie.visible = false
        clavier.onWindowHidden()
    }

    /** Une fenêtre sans champ de texte : la nôtre, ou une page web qui n'a pas retrouvé son champ. */
    private fun demarrerSansChamp(paquet: String) {
        ServiceDeSaisie.ic = null
        ServiceDeSaisie.info = EditorInfo().apply { packageName = paquet }
        clavier.onStartInput(ServiceDeSaisie.info, false)
    }

    private fun positionsActuelles() = intArrayOf(
        Selection.getSelectionStart(champ.text), Selection.getSelectionEnd(champ.text),
        BaseInputConnection.getComposingSpanStart(champ.text), BaseInputConnection.getComposingSpanEnd(champ.text),
    )

    private fun signalerSelection() {
        val p = positionsActuelles()
        if (p.contentEquals(positions)) return
        clavier.onUpdateSelection(positions[0], positions[1], p[0], p[1], p[2], p[3])
        positions = p
    }

    private fun toucher(position: Int) {
        champ.setSelection(position)
        signalerSelection()
        avancer(1_000)
    }

    private fun taper(t: String) = t.codePoints().toArray().forEach {
        clavier.onEvent(Event.createEventForCodePointFromUnknownSource(it))
        signalerSelection()
        avancer(300)
    }

    private fun effacer() {
        clavier.onEvent(Event.createSoftwareKeypressEvent(Event.NOT_A_CODE_POINT, KeyCode.DELETE, 0,
            Constants.NOT_A_COORDINATE, Constants.NOT_A_COORDINATE, false))
        signalerSelection()
        avancer(300)
    }

    private fun coffre(valeur: String, partie: Partie = Partie.MOT_DE_PASSE) {
        assertTrue(clavier.mCoffre.saisir(valeur, partie))
        signalerSelection()
        avancer(60) // un ancien contenu est effacé un instant avant l'écriture
        signalerSelection()
        avancer(1_000)
    }

    /** Le clavier croit la même chose que le champ. */
    private fun verifierCaches() {
        val s = Selection.getSelectionStart(champ.text)
        assertEquals(s, connexion.expectedSelectionStart, "début de sélection")
        assertEquals(Selection.getSelectionEnd(champ.text), connexion.expectedSelectionEnd, "fin de sélection")
        assertEquals(texte.substring(0, s).takeLast(100), connexion.getTextBeforeCursor(100, 0).toString())
    }

    private fun profil() = moteur!!.correcteur.profil.exporter().toString().lowercase()
    private fun journaux() = (ShadowLog.getLogs().map { "${it.msg} ${it.throwable}" } + Log.getLog().map { it.toString() })
        .joinToString("\n").lowercase()

    private fun traces(cherches: List<String> = morceaux): List<String> = cherches.flatMap { m ->
        listOfNotNull(
            "historique:$m".takeIf { HistoriqueEspion.mots.any { mot -> m in mot.lowercase() } },
            "profil:$m".takeIf { m in profil() },
            "journal:$m".takeIf { m in journaux() },
        )
    }

    /** Ce qu'une personne peut faire ensuite dans le champ, et qui fait relire le mot par le clavier. */
    private fun continuerDansLeChamp() {
        cacher(); demarrer(champ); avancer(1_000)      // ferme puis rouvre le clavier
        toucher(4); toucher(texte.length)              // déplace le curseur dans le secret et revient
        taper(" ")
        taper("bonjour ")                              // mot suivant : le secret est son mot précédent
        toucher(3)
        taper("x"); effacer()
        toucher(texte.length)
        taper("merci ")
        cacher()
        CorrecteurReel.sauvegarder()
    }

    // ------------------------------------------------------------------ le moteur français

    @Test fun `le moteur corrige et apprend pendant la frappe`() {
        demarrer(creer(texteSimple))
        taper("bonjuor ") // pas de suggestions sans vue de clavier, donc pas de correction automatique dans ce banc
        println("CONSTAT moteur : bonjuor donne [$texte]")
        taper("ils mange ")
        println("CONSTAT moteur : puis [$texte]")
        taper("Kravolin zubrec ")
        println("CONSTAT moteur : puis [$texte], historique ${HistoriqueEspion.mots}, profil ${profil()}")
        assertTrue(texte.endsWith("ils mangent Kravolin zubrec "), texte)
        assertEquals(listOf("historique:kravolin", "profil:kravolin", "historique:zubrec", "profil:zubrec"),
            traces().filterNot { it.startsWith("journal") })
    }

    // ------------------------------------------------------------------ la saisie elle-même

    @Test fun `mot de passe, l'ancien contenu est efface puis remplace`() {
        demarrer(creer(motDePasse, "ancien secret"))
        toucher(3)
        assertTrue(clavier.mCoffre.saisir(secret, Partie.MOT_DE_PASSE))
        assertEquals("", texte)
        signalerSelection()
        avancer(60)
        assertEquals(secret, texte)
        signalerSelection()
        avancer(1_000)
        verifierCaches()
        assertFalse(compositeur.isComposingWord)
        assertFalse(dernierMot.canRevertCommit())
    }

    @Test fun `on quitte le champ entre l'effacement et l'ecriture, rien n'est ecrit`() {
        val c = creer(motDePasse, "ancien secret")
        demarrer(c)
        assertTrue(clavier.mCoffre.saisir(secret, Partie.MOT_DE_PASSE))
        demarrer(creer(motDePasse), paquet = "fr.exemple.autre")
        avancer(1_000)
        assertEquals("", texte)
        demarrer(c)
        champ.setText("ancien secret"); champ.setSelection(6)
        assertTrue(clavier.mCoffre.saisir(secret, Partie.MOT_DE_PASSE))
        remplissage.oublier() // écran éteint
        avancer(1_000)
        assertEquals("", texte)
    }

    @Test fun `message de plusieurs lignes, rien n'est efface`() {
        demarrer(creer(message, "Bonjour,\nmon identifiant : \nMerci"))
        toucher("Bonjour,\nmon identifiant : ".length)
        coffre("marie.exemple", Partie.IDENTIFIANT)
        assertEquals("Bonjour,\nmon identifiant : marie.exemple\nMerci", texte)
        verifierCaches()
    }

    @Test fun `texte ordinaire, le retour arriere n'enleve qu'un caractere`() {
        demarrer(creer(texteSimple))
        coffre(secret)
        assertEquals(secret, texte)
        verifierCaches()
        assertFalse(compositeur.isComposingWord)
        assertFalse(dernierMot.canRevertCommit())
        effacer()
        assertEquals(secret.dropLast(1), texte)
        verifierCaches()
        assertEquals(emptyList(), traces())
    }

    @Test fun `le mot en cours est termine tel quel, sans correction ni apprentissage`() {
        demarrer(creer(message))
        taper("bonjuor")
        assertTrue(compositeur.isComposingWord)
        coffre("marie.exemple", Partie.IDENTIFIANT)
        assertEquals("bonjuormarie.exemple", texte)
        assertEquals(-1, BaseInputConnection.getComposingSpanStart(champ.text))
        assertEquals(emptyList(), HistoriqueEspion.mots)
        assertFalse("bonjuor" in profil())
        verifierCaches()
    }

    @Test fun `le debut deja tape de l'identifiant est remplace`() {
        for ((type, debut) in listOf(texteSimple to "", message to "id : ")) {
            demarrer(creer(type, debut))
            taper("Mar")
            assertTrue(compositeur.isComposingWord)
            coffre("marie.exemple", Partie.IDENTIFIANT)
            assertEquals("${debut}marie.exemple", texte)
            assertFalse(compositeur.isComposingWord) // le clavier ne rouvre pas « exemple » pour le corriger
            verifierCaches()
            taper(" ")
            assertEquals("${debut}marie.exemple ", texte)
        }
    }

    @Test fun `la selection est remplacee`() {
        demarrer(creer(message, "avant milieu apres"))
        champ.setSelection(6, 12); signalerSelection(); avancer(500)
        coffre("valeur", Partie.IDENTIFIANT)
        assertEquals("avant valeur apres", texte)
        verifierCaches()
    }

    @Test fun `puce e-mail, seul le morceau touche est remplace`() {
        demarrer(creer(email, "jean@exemple.fr, mari"))
        coffre("marie@exemple.fr", Partie.EMAIL)
        assertEquals("jean@exemple.fr, marie@exemple.fr", texte)
        verifierCaches()
        demarrer(creer(email, "jean@exem; paul@exemple.fr"))
        toucher(7)
        coffre("marie@exemple.fr", Partie.EMAIL)
        assertEquals("marie@exemple.fr; paul@exemple.fr", texte)
        verifierCaches()
    }

    @Test fun `champs de chiffres`() {
        demarrer(creer(InputType.TYPE_CLASS_NUMBER, "12"))
        coffre("4970000000000000", Partie.NUMERO)
        assertEquals("4970000000000000", texte)
        verifierCaches()
        demarrer(creer(InputType.TYPE_CLASS_NUMBER))
        coffre("12/27", Partie.EXPIRATION)
        assertEquals("1227", texte) // le champ retire lui-même la barre
        verifierCaches()
        demarrer(creer(InputType.TYPE_CLASS_PHONE))
        coffre("12/27", Partie.EXPIRATION)
        assertEquals("12/27", texte)
        verifierCaches()
        demarrer(creer(InputType.TYPE_CLASS_NUMBER) { filters = arrayOf(InputFilter.LengthFilter(4)) })
        coffre("4970000000000000", Partie.NUMERO)
        assertEquals("4970", texte)
        verifierCaches()
    }

    @Test fun `un nombre dans un champ de texte n'est ni compose ni appris`() {
        demarrer(creer(texteSimple))
        coffre("4970000000000000", Partie.NUMERO)
        cacher(); demarrer(champ); avancer(1_000)
        assertFalse(compositeur.isComposingWord)
        toucher(5)
        assertFalse(compositeur.isComposingWord)
        toucher(texte.length)
        taper(" bonjour ")
        assertEquals("4970000000000000 bonjour ", texte)
        println("CONSTAT nombre puis mot, traces : ${traces(listOf("4970000000000000"))}")
        println("CONSTAT profil : ${profil()}")
        assertEquals(emptyList(), traces(listOf("4970000000000000")))
    }

    // ------------------------------------------------------------------ le clavier était caché

    @Test fun `saisie clavier cache par-dessus une selection, puis un seul caractere efface`() {
        val c = creer(texteSimple, "ancienne valeur") { }
        c.setSelection(0, c.text.length) // selectAllOnFocus
        demarrer(c, visible = false)
        ServiceDeSaisie.visible = false
        coffre("marie", Partie.IDENTIFIANT)
        assertEquals("marie", texte)
        montrer() // avec l'EditorInfo d'avant la saisie
        avancer(1_000)
        verifierCaches()
        effacer()
        assertEquals("mari", texte)
    }

    // ------------------------------------------------------------------ ce qui pourrait garder le secret

    @Test fun `avec la regle, aucune trace du mot de passe dans un champ de texte ordinaire`() {
        demarrer(creer(texteSimple))
        coffre(secret)
        continuerDansLeChamp()
        println("CONSTAT avec regle, champ : [$texte], historique ${HistoriqueEspion.mots}, profil ${profil()}")
        assertTrue(texte.startsWith(secret), texte)
        assertEquals(emptyList(), traces())
    }

    /** Les mêmes gestes sans la règle, pour savoir si elle sert vraiment. */
    private fun temoin(nom: String, valeur: String, m: List<String>, ecrire: (String) -> Unit): List<String> {
        HistoriqueEspion.mots.clear()
        moteur!!.correcteur.profil = ProfilUtilisateur(moteur!!.correcteur.lexique)
        demarrer(creer(texteSimple))
        ecrire(valeur)
        signalerSelection(); avancer(1_000)
        val juste = traces(m)
        continuerDansLeChamp()
        println("CONSTAT $nom : champ [$texte], intact ${texte.startsWith(valeur)}, traces aussitôt $juste, ensuite ${traces(m)}, " +
            "historique ${HistoriqueEspion.mots}, profil ${profil()}")
        return traces(m)
    }

    @Test fun `sans la regle, le clavier garde des morceaux du mot de passe`() {
        val sansRegle = { v: String -> clavier.mInputLogic.saisirValeurCoffre(v, clavier.mHandler); Unit }
        val a = temoin("sans regle, ponctuation", "Bravunel.dozirak/Lumefon9", listOf("bravunel", "dozirak", "lumefon"), sansRegle)
        val b = temoin("sans regle, un seul mot", "Pervuzol", listOf("pervuzol"), sansRegle)
        val c = temoin("sans regle, phrase", "ils mange a paris vozimel", listOf("vozimel"), sansRegle)
        assertTrue((a + b + c).isNotEmpty(), "la règle ne servirait à rien")
    }

    @Test fun `chemin du presse-papiers, a ne pas prendre`() {
        temoin("onTextInput", "Dravinok", listOf("dravinok")) { clavier.onTextInput(it) }
    }

    @Test fun `phrase secrete en francais, la grammaire n'y touche pas`() {
        val phrase = "ils mange a paris zorvek"
        demarrer(creer(texteSimple))
        coffre(phrase)
        continuerDansLeChamp()
        println("CONSTAT phrase avec regle : [$texte]")
        assertTrue(texte.startsWith(phrase), texte)
        assertEquals(emptyList(), traces(listOf("zorvek")))
    }

    @Test fun `autre champ de meme type dans la meme page, puis retour au secret`() {
        val a = creer(texteSimple)
        val b = creer(texteSimple) { id = 78 }
        demarrer(a)
        coffre(secret)
        assertTrue(Settings.getValues().mInputAttributes.mIsPasswordField)
        demarrer(b, reprise = true); avancer(1_000)
        assertFalse(Settings.getValues().mInputAttributes.mIsPasswordField, "la page garde ses corrections ailleurs")
        taper("bonjour ")
        demarrer(a, reprise = true); avancer(1_000)
        assertTrue(Settings.getValues().mInputAttributes.mIsPasswordField)
        continuerDansLeChamp()
        assertEquals(emptyList(), traces())
    }

    @Test fun `tant que les boutons sont la, le mot sous le curseur n'est pas rouvert`() {
        val c = creer(texteSimple)
        demarrer(c)
        val jeton = remplissage.demander("fiche-1", Partie.IDENTIFIANT, clavier.mCoffre.champActuel()!!)
        cacher()
        remplissage.reussi(jeton, fiche)
        demarrer(c); avancer(1_000)
        assertEquals("marie.exemple", texte)
        cacher(); demarrer(c); avancer(1_000)
        assertFalse(compositeur.isComposingWord, "clavier rouvert sur l'identifiant")
        toucher(8)
        assertFalse(compositeur.isComposingWord, "curseur déplacé dans l'identifiant")
        toucher(texte.length)
        taper(" bonjuor")
        assertTrue(compositeur.isComposingWord, "la frappe reste normale")
        taper(" ")
        avancer(60_000)
        toucher(8)
        assertFalse(compositeur.isComposingWord, "une minute après, l'identifiant ne se rouvre toujours pas")
        toucher(texte.length - 3)
        assertTrue(compositeur.isComposingWord, "un mot tapé se rouvre comme avant")
        toucher(texte.length)
        taper("ils mange ")
        println("CONSTAT identifiant dans un champ ordinaire, ensuite : [$texte], historique ${HistoriqueEspion.mots}, profil ${profil()}")
        assertTrue(texte.startsWith("marie.exemple "), texte)
    }

    @Test fun `l'e-mail et l'identifiant ne rendent pas le champ sensible`() {
        demarrer(creer(texteSimple))
        coffre("marie.exemple", Partie.IDENTIFIANT)
        assertFalse(Settings.getValues().mInputAttributes.mIsPasswordField)
    }

    // ------------------------------------------------------------------ du panneau au champ

    private val fiche = mapOf(Partie.IDENTIFIANT to "marie.exemple", Partie.MOT_DE_PASSE to secret)

    @Test fun `aller-retour complet, le clavier ne revient pas seul`() {
        val c = creer(motDePasse)
        demarrer(c); avancer(500)
        val jeton = remplissage.demander("fiche-1", Partie.MOT_DE_PASSE, clavier.mCoffre.champActuel()!!)
        cacher()
        clavier.onFinishInput()
        demarrerSansChamp("fr.trousseau")
        avancer(3_000)
        assertNotNull(CoffreClavier.enService?.remplissage?.demandeEnCours(jeton)) // comme le fait l'activité
        remplissage.reussi(jeton, fiche)
        avancer(500)
        demarrer(c, visible = false)
        avancer(150)
        assertEquals("", texte)
        assertEquals(1, ServiceDeSaisie.demandesAffichage)
        montrer()
        avancer(150)
        assertEquals(secret, texte)
        verifierCaches()
        avancer(20_000)
        assertEquals(secret, texte)
        assertEquals(setOf(Partie.IDENTIFIANT, Partie.MOT_DE_PASSE), remplissage.partiesDisponibles())
        avancer(41_000)
        assertEquals(emptySet(), remplissage.partiesDisponibles())
        assertEquals(emptyList(), traces())
    }

    @Test fun `retour dans une autre appli, rien n'est ecrit`() {
        val c = creer(motDePasse)
        demarrer(c)
        val jeton = remplissage.demander("fiche-1", Partie.MOT_DE_PASSE, clavier.mCoffre.champActuel()!!)
        cacher()
        remplissage.reussi(jeton, fiche)
        val autre = creer(motDePasse)
        demarrer(autre, paquet = "fr.exemple.autre")
        avancer(20_000)
        assertEquals("", texte)
        assertEquals("", c.text.toString())
    }

    @Test fun `ecran eteint, tout est oublie`() {
        demarrer(creer(motDePasse))
        remplissage.reussi(remplissage.demander("fiche-1", Partie.MOT_DE_PASSE, clavier.mCoffre.champActuel()!!), fiche)
        assertEquals(2, remplissage.partiesDisponibles().size)
        clavier.sendBroadcast(Intent(Intent.ACTION_SCREEN_OFF))
        avancer(10_000)
        assertEquals(emptySet(), remplissage.partiesDisponibles())
        assertEquals("", texte)
    }

    @Test fun `service arrete, tout est oublie`() {
        demarrer(creer(motDePasse))
        remplissage.reussi(remplissage.demander("fiche-1", Partie.MOT_DE_PASSE, clavier.mCoffre.champActuel()!!), fiche)
        clavier.mCoffre.arreter()
        assertEquals(null, CoffreClavier.enService)
        avancer(10_000)
        assertEquals(emptySet(), remplissage.partiesDisponibles())
        assertEquals("", texte)
        clavier.mCoffre.demarrer() // pour la fin du test, qui détruit le service
    }

    @Test fun `code du telephone tape avec ce clavier, le coffre reste cache`() {
        val c = creer(motDePasse)
        demarrer(c)
        assertTrue(clavier.mCoffre.propose())
        val jeton = remplissage.demander("fiche-1", Partie.MOT_DE_PASSE, clavier.mCoffre.champActuel()!!)
        cacher()
        demarrerSansChamp("fr.trousseau")
        assertFalse(clavier.mCoffre.propose())
        demarrer(creer(motDePasse), paquet = "com.samsung.exemple.code") // fenêtre du système au nom inconnu
        assertFalse(clavier.mCoffre.propose())
        remplissage.reussi(jeton, fiche)
        avancer(1_000)
        assertEquals("", texte)
        demarrer(c); avancer(150)
        assertEquals(secret, texte)
        assertTrue(clavier.mCoffre.propose())
    }

    @Test fun `telephone verrouille ou pas encore deverrouille, rien n'est ecrit`() {
        demarrer(creer(motDePasse))
        val ici = clavier.mCoffre.champActuel()
        assertTrue(CoffreClavier.autorise(clavier, ici))
        val garde = shadowOf(clavier.getSystemService(KeyguardManager::class.java))
        garde.setKeyguardLocked(true)
        assertFalse(CoffreClavier.autorise(clavier, ici))
        assertFalse(clavier.mCoffre.saisir(secret, Partie.MOT_DE_PASSE))
        garde.setKeyguardLocked(false)
        shadowOf(clavier.getSystemService(UserManager::class.java)).setUserUnlocked(false)
        assertFalse(CoffreClavier.autorise(clavier, ici))
        shadowOf(clavier.getSystemService(UserManager::class.java)).setUserUnlocked(true)
        assertFalse(CoffreClavier.autorise(clavier, ici!!.copy(paquet = "com.android.systemui")))
        assertEquals("", texte)
    }
}

@Implements(InputMethodService::class)
class ServiceDeSaisie {
    companion object {
        var info: EditorInfo? = null
        var ic: InputConnection? = null
        var visible = true
        var demandesAffichage = 0
        fun raz() { info = EditorInfo(); ic = null; visible = true; demandesAffichage = 0 }
    }

    @Implementation fun getCurrentInputEditorInfo() = info
    @Implementation fun getCurrentInputConnection() = ic
    @Implementation fun getCurrentInputBinding() = InputBinding(null, Binder(), 10_200, 1)
    @Implementation fun isInputViewShown() = visible
    @Implementation fun requestShowSelf(flags: Int) { demandesAffichage++ }
}

@Implements(DictionaryFacilitatorImpl::class)
class HistoriqueEspion {
    companion object {
        val mots = mutableListOf<String>()
        /** Les mots qui précédaient chacun, retenus avec lui. */
        val precedents = mutableListOf<String>()
        fun vider() { mots.clear(); precedents.clear() }
    }

    @Implementation
    fun addToUserHistory(suggestion: String, wasAutoCapitalized: Boolean, ngramContext: NgramContext,
                         timeStampInSeconds: Long, blockPotentiallyOffensive: Boolean) {
        mots += suggestion
        for (n in 1..ngramContext.prevWordCount) ngramContext.getNthPrevWord(n)?.let { precedents += it.toString() }
    }
}

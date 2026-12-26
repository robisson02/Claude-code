// SPDX-License-Identifier: GPL-3.0-only
package helium314.keyboard.rendu

import android.app.KeyguardManager
import android.text.InputType
import android.util.Size
import android.view.inputmethod.EditorInfo
import android.view.inputmethod.InlineSuggestion
import android.view.inputmethod.InlineSuggestionInfo
import android.view.inputmethod.InlineSuggestionsResponse
import android.widget.EditText
import android.widget.ImageButton
import android.widget.inline.InlinePresentationSpec
import androidx.core.view.allViews
import fr.trousseau.coffre.Coffre
import fr.trousseau.coffre.EtatCoffre
import helium314.keyboard.keyboard.internal.keyboard_parser.floris.KeyCode
import helium314.keyboard.latin.R
import helium314.keyboard.latin.coffre.Suite
import helium314.keyboard.latin.utils.ToolbarKey
import org.junit.Test
import org.robolectric.Shadows.shadowOf
import org.robolectric.shadows.ShadowLooper
import org.robolectric.util.ReflectionHelpers
import org.robolectric.util.ReflectionHelpers.ClassParameter
import java.util.concurrent.TimeUnit
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertNotEquals
import kotlin.test.assertNotSame
import kotlin.test.assertSame
import kotlin.test.assertTrue

/** Ce que la bande de suggestions montre du coffre, et ce que fait un appui. */
class CoffreBandeTest : BancCoffre() {
    private val fermer get() = org.robolectric.RuntimeEnvironment.getApplication().getString(R.string.coffre_fermer)
    private val jour = listOf(Mode.JOUR)
    /** Ce qui déplie la barre d'outils. */
    private val ClavierOuvert.fleche get() = barre.findViewById<ImageButton>(R.id.suggestions_strip_toolbar_key)

    @Test
    fun `un appui et un doigt remplissent le mot de passe`() = capture("bande-seule-fiche", cadre = Cadre.CLAVIER) {
        remplirLeCoffre(banque)
        val c = clavier(Champ.MOT_DE_PASSE)
        assertEquals(listOf("Banque des Exemples"), c.boutons)
        assertEquals(listOf("Écrire le mot de passe de Banque des Exemples"), c.lectures)
        photo()
        toucher("Banque des Exemples")
        poserLeDoigt()
        assertEquals("Kravolin.zubrec/9", c.texte)
        assertEquals(listOf("Mot de passe", "Identifiant"), c.boutons)
        assertEquals(listOf("Écrire : Mot de passe", "Écrire : Identifiant"), c.lectures)
        photo("ecrit")
        toucher(fermer)
        assertEquals(emptyList(), c.boutons, "le champ est rempli : plus rien à proposer")
    }

    @Test
    fun `les propositions s'effacent devant la frappe et reviennent dans le champ vide`() = capture("bande-propositions", cadre = Cadre.CLAVIER) {
        val noms = listOf("Assurance", "Bibliothèque municipale", "Courses en ligne", "École", "Impôts", "Mairie", "Train")
        remplirLeCoffre(*noms.map { motDePasse(it, "marie") }.toTypedArray())
        val c = clavier(Champ.MOT_DE_PASSE_WEB)
        val cinq = listOf("Train", "Mairie", "Impôts", "Assurance", "Bibliothèque municipale")
        assertEquals(cinq, c.boutons)
        assertTrue("Écrire le mot de passe d'Impôts" in c.lectures && "Écrire le mot de passe d'Assurance" in c.lectures)
        val source = c.ime.mSourceCoffre
        val gardes = listOf("champLu", "tri").map { it to ReflectionHelpers.getField<Any>(source, it) }
        c.taper("k")
        assertEquals(emptyList(), c.boutons)
        c.taper("v").appuyer(KeyCode.DELETE)
        assertEquals(emptyList(), c.boutons)
        c.appuyer(KeyCode.DELETE)
        assertEquals("", c.texte)
        assertEquals(cinq, c.boutons)
        for ((nom, garde) in gardes) assertSame(garde, ReflectionHelpers.getField(source, nom), "$nom : rien n'est relu ni trié à chaque touche")
        val champ = c.cible as EditText
        champ.setText("rempli par l'appli"); champ.setSelection(18)
        patienter()
        assertEquals(emptyList(), c.boutons)
        champ.setSelection(0)
        patienter()
        assertEquals(emptyList(), c.boutons, "il y a encore du texte après le curseur")
        champ.setSelection(18)
        champ.setText("")
        patienter()
        assertEquals(cinq, c.boutons)
    }

    @Test
    fun `deux fiches du meme nom et un nom tres long`() = capture("bande-noms-longs", cadre = Cadre.CLAVIER) {
        remplirLeCoffre(motDePasse("Portail des familles de la communauté de communes", "marie"),
            motDePasse("Messagerie", "marie@exemple.fr"), motDePasse("Messagerie", "contact@atelier-exemple.fr"))
        val c = clavier(Champ.MOT_DE_PASSE)
        assertEquals(listOf("Messagerie, contact@atelier-exemple.fr", "Messagerie, marie@exemple.fr",
            "Portail des familles de la communauté de communes"), c.boutons)
    }

    @Test
    fun `une carte, champ apres champ`() = capture("bande-carte", cadre = Cadre.CLAVIER) {
        remplirLeCoffre(carteBleue, carteVoyage, banque)
        val numero = champ("Numéro de carte", CHIFFRES)
        val date = champ("MM/AA", CHIFFRES)
        val cvc = champ("CVC", CHIFFRES)
        val nom = champ("Titulaire de la carte", TEXTE)
        val c = clavierSur(numero, date, cvc, nom)
        assertEquals(listOf("Carte de voyage", "Carte bleue"), c.boutons)
        assertEquals("Écrire le numéro de Carte bleue", c.lectures[1])
        photo()
        toucher("Carte bleue")
        poserLeDoigt()
        assertEquals("4242424242424242", numero.text.toString())
        assertEquals(listOf("Numéro", "Expire 05/31", "CVC", "Titulaire"), c.boutons)
        photo("numero")
        allerAu(date, c)
        assertEquals(listOf("Expire 05/31", "CVC", "Titulaire", "Numéro"), c.boutons)
        photo("date")
        allerAu(cvc, c)
        assertEquals("CVC", c.boutons.first())
        toucher("CVC")
        assertEquals("123", cvc.text.toString())
        allerAu(nom, c)
        assertEquals("Titulaire", c.boutons.first())
        toucher("Titulaire")
        assertEquals("MARIE EXEMPLE", nom.text.toString())
        assertTrue(c.lectures.none { "4242" in it || "123" in it })
    }

    @Test
    fun `une adresse e-mail`() = capture("bande-adresses", cadre = Cadre.CLAVIER) {
        remplirLeCoffre(email("Achats", "Marie@exemple.fr"), travail, personnel, banque)
        val c = clavier(Champ.EMAIL)
        assertEquals(listOf("marie@exemple.fr", "m.exemple@atelier-exemple.fr"), c.boutons)
        assertEquals("Écrire l'adresse marie@exemple.fr", c.lectures.first())
        photo()
        c.taper("m")
        assertEquals(2, c.boutons.size)
        c.taper(".")
        assertEquals(listOf("m.exemple@atelier-exemple.fr"), c.boutons)
        photo("tapee")
        toucher("m.exemple@atelier-exemple.fr")
        assertEquals("m.exemple@atelier-exemple.fr", c.texte.trim())
        attendre("l'usage noté") { coffre.fiches.any { it.utilisee > 0 } }
        repeat(40) { c.appuyer(KeyCode.DELETE) }
        assertEquals("", c.texte)
        assertEquals("m.exemple@atelier-exemple.fr", c.boutons.first(), "la dernière utilisée vient en tête")
        c.taper("xyz")
        assertEquals(emptyList(), c.boutons)
    }

    @Test
    fun `une fiche ouverte reste sous la main, puis viennent les adresses`() = capture("bande-fiche-ouverte", cadre = Cadre.CLAVIER) {
        remplirLeCoffre(travail, personnel, banque)
        val identifiant = champ("Identifiant", TEXTE)
        val email = champ("E-mail", ADRESSE)
        val message = champ("Message", TEXTE or InputType.TYPE_TEXT_FLAG_MULTI_LINE or InputType.TYPE_TEXT_FLAG_CAP_SENTENCES)
        val secret = champ("Mot de passe", SECRET)
        val c = clavierSur(identifiant, email, message, secret)
        assertEquals(listOf("marie@exemple.fr", "m.exemple@atelier-exemple.fr"), c.boutons)
        toucher("Coffre")
        toucher("Banque des Exemples")
        poserLeDoigt()
        assertEquals("marie.exemple", identifiant.text.toString())
        assertEquals(listOf("Identifiant", "Mot de passe"), c.boutons, "aucune adresse ne commence comme ce qui est écrit")
        photo("identifiant")

        allerAu(email, c)
        assertEquals(listOf("Identifiant", "Mot de passe", "marie@exemple.fr", "m.exemple@atelier-exemple.fr"), c.boutons)
        photo("email")
        toucherLeBouton("marie@exemple.fr", c)
        assertEquals("marie@exemple.fr", email.text.toString().trim())

        c.ime.mCoffre.ficheEcrite(coffre.fiches.first { it.nom == "Banque des Exemples" }.id, "exemple.application")
        attendre("l'usage noté") { coffre.fiches.any { "exemple.application" in it.applis && it.nom == "Banque des Exemples" } }
        allerAu(message, c)
        assertEquals(listOf("Mot de passe", "Identifiant"), c.boutons, "la suite de ce qui vient d'être écrit")
        c.taper("bonj")
        assertEquals(emptyList(), c.boutons)
        assertTrue(c.mots.any { it.startsWith("bonj", ignoreCase = true) }, "les mots reviennent : ${c.mots}")
        c.taper("our ")
        assertEquals(listOf("Mot de passe", "Identifiant"), c.boutons)

        allerAu(secret, c)
        toucher("Mot de passe")
        assertEquals("Kravolin.zubrec/9", secret.text.toString())
        toucher(fermer)
        assertEquals(emptyList(), c.boutons)
    }

    @Test
    fun `au bout d'une minute la bande se vide sans gener la frappe`() = capture("bande-minute", modes = jour, cadre = Cadre.CLAVIER) {
        remplirLeCoffre(banque)
        val c = clavier(Champ.LIGNE)
        fun ouvrir() { toucher("Coffre"); toucher("Banque des Exemples"); poserLeDoigt() }
        ouvrir()
        assertEquals(2, c.boutons.size)
        ShadowLooper.idleMainLooper(61, TimeUnit.SECONDS)
        assertEquals(emptyList(), c.boutons)
        repeat(20) { c.appuyer(KeyCode.DELETE) }

        ouvrir()
        c.taper(" bonj")
        val mots = c.mots
        assertTrue(mots.isNotEmpty())
        ShadowLooper.idleMainLooper(61, TimeUnit.SECONDS)
        assertEquals(mots, c.mots, "les mots en cours de frappe restent là")
    }

    @Test
    fun `ce que le champ n'a pas pris`() = capture("bande-suite", cadre = Cadre.CLAVIER) {
        remplirLeCoffre(carteBleue)
        val c = clavierSur(champ("MM/AA", CHIFFRES))
        toucher("Carte bleue")
        poserLeDoigt()
        c.ime.mCoffre.suite = Suite("Ce champ n'accepte que 20 caractères : le mot de passe est incomplet.")
        patienter()
        assertEquals(emptyList(), c.boutons)
        assertEquals(1, c.mots.size)
        photo("message")
        c.ime.mCoffre.suite = Suite("Vérifiez la date : ce champ attend une autre forme.", listOf("05/2031", "05", "31", "2031"))
        patienter()
        assertEquals(listOf("05/2031", "05", "31", "2031"), c.boutons)
        assertEquals(listOf("Écrire le mois et l'année", "Écrire le mois", "Écrire l'année en deux chiffres",
            "Écrire l'année en quatre chiffres"), c.lectures)
        photo("formes")
        c.ime.mCoffre.suite = Suite(null, listOf("2031", "31"))
        patienter()
        assertEquals(listOf("2031", "31"), c.boutons)
        c.ime.mCoffre.suite = null
        patienter()
        assertEquals("Expire 05/31", c.boutons.first(), "la fiche est encore ouverte")
    }

    @Test
    fun `les champs ordinaires ne changent pas`() = capture("bande-ordinaire", modes = jour, cadre = Cadre.CLAVIER) {
        remplirLeCoffre(banque, carteBleue, personnel)
        val message = champ("Message", TEXTE or InputType.TYPE_TEXT_FLAG_MULTI_LINE or InputType.TYPE_TEXT_FLAG_CAP_SENTENCES)
        val c = clavierSur(message)
        val autres = listOf(
            champ("Rechercher un e-mail", TEXTE, EditorInfo.IME_ACTION_SEARCH),
            champ("Notes", TEXTE),
            champ("Prénom", TEXTE or InputType.TYPE_TEXT_FLAG_CAP_WORDS),
            champ("Adresse du site", TEXTE or InputType.TYPE_TEXT_VARIATION_URI),
            champ("Quantité", CHIFFRES),
            champ("Téléphone", InputType.TYPE_CLASS_PHONE),
            champ("Code reçu par SMS", CHIFFRES),
            champ("Code de vérification", SECRET),
        )
        assertEquals(emptyList(), c.boutons)
        for (autre in autres) {
            allerAu(autre, c)
            assertEquals(emptyList(), c.boutons, "${autre.hint}")
        }
        // un code à usage unique : rien, même quand une fiche est ouverte
        allerAu(champ("Mot de passe", SECRET), c)
        toucher("Banque des Exemples")
        poserLeDoigt()
        assertEquals(2, c.boutons.size)
        allerAu(autres.last(), c)
        assertEquals(emptyList(), c.boutons)
    }

    @Test
    fun `rien quand le telephone est verrouille ni dans les fenetres du systeme`() = capture("bande-verrou", modes = jour, cadre = Cadre.CLAVIER) {
        remplirLeCoffre(banque, personnel)
        val secret = champ("Mot de passe", SECRET)
        val c = clavierSur(secret)
        assertEquals(1, c.boutons.size)
        val garde = shadowOf(app.getSystemService(KeyguardManager::class.java))
        garde.setKeyguardLocked(true)
        for (champ in listOf(champ("Mot de passe", SECRET), champ("E-mail", ADRESSE))) {
            allerAu(champ, c)
            assertEquals(emptyList(), c.boutons)
        }
        garde.setKeyguardLocked(false)
        for (champ in listOf(champ("Mot de passe du Wi-Fi", SECRET), champ("E-mail", ADRESSE))) {
            allerAu(champ, c, "com.android.systemui")
            assertEquals(emptyList(), c.boutons)
        }
        allerAu(secret, c)
        assertEquals(1, c.boutons.size)
    }

    @Test
    fun `la bande suit le coffre`() = capture("bande-suit", modes = jour, cadre = Cadre.CLAVIER) {
        remplirLeCoffre()
        val c = clavier(Champ.MOT_DE_PASSE)
        assertEquals(emptyList(), c.boutons)
        ajouter(banque)
        patienter()
        assertEquals(listOf("Banque des Exemples"), c.boutons)
        ajouter(boutique)
        patienter()
        assertEquals(listOf("Boutique en ligne", "Banque des Exemples"), c.boutons)
        coffre.fiches.forEach { coffre.supprimer(it.id) }
        patienter()
        assertEquals(emptyList(), c.boutons)
    }

    @Test
    fun `corrigee ou supprimee dans l'appli, la fiche ouverte n'ecrit plus l'ancien mot de passe`() = capture("bande-corrigee", modes = jour, cadre = Cadre.CLAVIER) {
        remplirLeCoffre(banque, boutique)
        val champ = champ("Mot de passe", SECRET)
        val c = clavierSur(champ)
        fun vider() { champ.setText(""); allerAu(champ, c) }
        toucherLeBouton("Banque des Exemples", c)
        poserLeDoigt()
        attendre("l'usage noté") { coffre.fiches.any { it.utilisee > 0 } }
        patienter()
        assertEquals(listOf("Mot de passe", "Identifiant"), c.boutons, "noter l'usage ne la referme pas")
        corriger(boutique, motDePasse("Boutique en ligne", "marie@exemple.fr", "Autre-valeur-5"))
        patienter()
        assertEquals(listOf("Mot de passe", "Identifiant"), c.boutons, "corriger une autre fiche non plus")

        corriger(banque, motDePasse("Banque des Exemples", "marie.exemple", "Corrige-22-neuf"))
        patienter()
        vider()
        assertEquals(setOf("Banque des Exemples", "Boutique en ligne"), c.boutons.toSet())
        toucherLeBouton("Banque des Exemples", c)
        poserLeDoigt()
        assertEquals("Corrige-22-neuf", champ.text.toString())

        coffre.supprimer(coffre.fiches.single { it.nom == "Banque des Exemples" }.id)
        patienter()
        vider()
        assertEquals(listOf("Boutique en ligne"), c.boutons)
    }

    @Test
    fun `le coffre se lit a la premiere occasion`() = capture("bande-tard", modes = jour, cadre = Cadre.CLAVIER) {
        remplirLeCoffre(banque)
        Coffre.oublier() // un clavier qui démarre avant que quoi que ce soit ait été lu
        val c = clavier(Champ.MOT_DE_PASSE)
        attendre("le coffre lu") { Coffre.de(app).etat.value is EtatCoffre.Lu }
        patienter()
        assertEquals(listOf("Banque des Exemples"), c.boutons)
    }

    @Test
    fun `avec les suggestions d'un autre gestionnaire, les notres d'abord`() = capture("bande-autres", cadre = Cadre.CLAVIER) {
        remplirLeCoffre(banque, personnel)
        val c = clavier(Champ.MOT_DE_PASSE)
        assertTrue(c.ime.onInlineSuggestionsResponse(suggestions(2)))
        patienter()
        assertEquals(listOf("Banque des Exemples"), c.boutons)
        photo()
        val fermerTout = c.barre.allViews.first { it.tag == ToolbarKey.CLOSE_HISTORY }
        c.appuyer(KeyCode.SHIFT)
        assertTrue(fermerTout.isShown, "la touche majuscule n'efface pas leurs suggestions")
        fermerTout.performClick()
        patienter()
        assertFalse(fermerTout.isShown)
        assertEquals(listOf("Banque des Exemples"), c.boutons, "sa croix n'enlève que les leurs")
        toucher("Coffre")
        assertEquals(false, c.ime.onInlineSuggestionsResponse(suggestions(2)), "le panneau garde sa bande")
        patienter()
        assertEquals(listOf("Mots de passe", "Cartes", "E-mails"), c.boutons)
        toucher("Coffre")
        assertEquals(listOf("Banque des Exemples"), c.boutons)
        toucher("Banque des Exemples")
        poserLeDoigt()
        assertEquals(false, c.ime.onInlineSuggestionsResponse(suggestions(1)), "les boutons de la fiche ouverte restent")
        allerAu(champ("Message", TEXTE), c)
        toucher(fermer)
        assertTrue(c.ime.onInlineSuggestionsResponse(suggestions(1)), "les siennes seules, là où nous n'avons rien")
        assertEquals(emptyList(), c.boutons)
    }

    /** Ce qu'Android transmet au clavier ; le dessin de ces suggestions vient d'un autre processus. */
    private fun suggestions(combien: Int): InlineSuggestionsResponse {
        val taille = InlinePresentationSpec.Builder(Size(0, 0), Size(1000, 1000)).build()
        val infos = InlineSuggestionInfo::class.java.declaredMethods.first { it.name == "newInlineSuggestionInfo" && it.parameterCount == 5 }
            .invoke(null, taille, InlineSuggestionInfo.SOURCE_AUTOFILL, null, InlineSuggestionInfo.TYPE_SUGGESTION, false) as InlineSuggestionInfo
        val une = { ReflectionHelpers.callStaticMethod<InlineSuggestion>(InlineSuggestion::class.java, "newInlineSuggestion",
            ClassParameter.from(InlineSuggestionInfo::class.java, infos)) }
        return ReflectionHelpers.callStaticMethod(InlineSuggestionsResponse::class.java, "newInlineSuggestionsResponse",
            ClassParameter.from(List::class.java, List(combien) { une() }))
    }

    @Test
    fun `aussitot apres un bouton de la bande`() = capture("bande-vite", modes = jour, cadre = Cadre.CLAVIER) {
        remplirLeCoffre(personnel, mediatheque, boutique, banque)
        val email = champ("E-mail", ADRESSE)
        val secret = champ("Mot de passe", SECRET)
        val confirmation = champ("Confirmez le mot de passe", SECRET)
        val c = clavierSur(email, secret, confirmation)
        toucherPuis("marie@exemple.fr") { c.taper("s") }
        assertEquals("marie@exemple.frs", email.text.toString(), "une touche rapide n'est pas perdue")

        allerAu(secret, c)
        toucher("Banque des Exemples")
        poserLeDoigt()
        allerAu(confirmation, c)
        toucherDeuxFois(fermer)
        assertEquals("Banque des Exemples", c.boutons.first())
        assertEquals(null, shadowOf(app).nextStartedActivity, "la fiche venue sous le doigt ne s'ouvre pas")
    }

    @Test
    fun `la barre d'outils passe devant et se retire`() = capture("bande-outils", modes = jour, cadre = Cadre.CLAVIER) {
        remplirLeCoffre(banque)
        val c = clavier(Champ.MOT_DE_PASSE)
        fun fleche() { c.fleche.performClick(); patienter() }
        fleche()
        assertEquals(emptyList(), c.boutons)
        fleche()
        assertEquals(listOf("Banque des Exemples"), c.boutons)
        fleche()
        toucher("Coffre")
        assertEquals(listOf("Mots de passe", "Cartes", "E-mails"), c.boutons)
        toucher("Coffre")
        assertEquals(listOf("Banque des Exemples"), c.boutons)
    }

    @Test
    fun `dans notre appli, seulement les adresses`() = capture("bande-chez-nous", cadre = Cadre.CLAVIER) {
        remplirLeCoffre(banque, personnel)
        val c = clavier(Champ.MOT_DE_PASSE)
        assertTrue("Coffre" in textes())
        allerAu(champ("Mot de passe", SECRET), c, app.packageName)
        assertEquals(emptyList(), c.boutons)
        assertTrue("Coffre" !in textes(), "la touche du coffre n'y est pas")
        c.code(KeyCode.COFFRE)
        assertEquals(emptyList(), c.boutons, "aucune autre touche ne l'ouvre")
        assertTrue(c.touches.isShown)
        allerAu(champ("Identifiant", TEXTE), c, app.packageName)
        assertEquals(emptyList(), c.boutons)
        allerAu(champ("Adresse e-mail", ADRESSE), c, app.packageName)
        assertEquals(listOf("marie@exemple.fr"), c.boutons)
        assertTrue("Coffre" !in textes())
        assertNotSame(ReflectionHelpers.getField(c.barre, "incognitoIcon"), c.fleche.drawable, "pas de masque d'espion chez nous")
        photo()
        allerAu(champ("Adresse e-mail", ADRESSE), c)
        assertTrue("Coffre" in textes())
        assertNotEquals(emptyList(), c.boutons)
    }
}

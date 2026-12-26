// SPDX-License-Identifier: GPL-3.0-only
package helium314.keyboard.rendu

import android.app.KeyguardManager
import android.content.Intent
import android.graphics.Rect
import android.text.InputType
import android.view.View
import android.widget.Button
import android.widget.TextView
import androidx.core.view.allViews
import androidx.core.view.children
import androidx.recyclerview.widget.RecyclerView
import fr.trousseau.clavier.AccueilActivity
import fr.trousseau.coffre.Coffre
import helium314.keyboard.keyboard.internal.keyboard_parser.floris.KeyCode
import helium314.keyboard.latin.R
import helium314.keyboard.latin.coffre.CoffreView
import helium314.keyboard.latin.coffre.Suite
import org.junit.Test
import org.robolectric.RuntimeEnvironment
import org.robolectric.Shadows.shadowOf
import java.io.File
import kotlin.test.assertEquals
import kotlin.test.assertTrue

/** Le panneau du coffre, à la place des touches. */
class CoffrePanneauTest : BancCoffre() {
    private val jour = listOf(Mode.JOUR)
    private val pastilles = listOf("Mots de passe", "Cartes", "E-mails")

    private val ClavierOuvert.panneau get() = ime.window.window!!.decorView.findViewById<CoffreView>(R.id.coffre_view)
    /** Ce qu'on y lit, de haut en bas. */
    private val ClavierOuvert.lignes get() = panneau.allViews.filter { it is TextView && it.isShown && it.text.isNotEmpty() }
        .map { (it as TextView).text.toString() }.toList()
    private val ClavierOuvert.lecturesDesFiches get() =
        panneau.findViewById<RecyclerView>(R.id.coffre_liste).children.map { it.contentDescription.toString() }.toList()
    private val ClavierOuvert.choisie get() = lectures.single { it.endsWith("sélectionné") }.substringBefore(",")

    private fun Scene.quelquesFiches() = remplirLeCoffre(mediatheque, boutique, banque, carteVoyage, carteBleue, travail, personnel)

    @Test
    fun `les trois categories`() = capture("panneau") {
        quelquesFiches()
        val c = clavier(Champ.MOT_DE_PASSE)
        toucher("Coffre")
        assertEquals(pastilles, c.boutons)
        assertEquals(listOf("Mots de passe, sélectionné", "Cartes", "E-mails"), c.lectures)
        assertEquals(listOf("Banque des Exemples", "marie.exemple", "Boutique en ligne", "marie@exemple.fr", "Médiathèque"), c.lignes)
        photo()
        toucher("Cartes")
        assertEquals("Cartes", c.choisie)
        assertEquals(listOf("Carte bleue", "•••• 4242", "Carte de voyage", "•••• 4444"), c.lignes)
        assertEquals(listOf("Carte bleue, se termine par 4 2 4 2, empreinte demandée", "Carte de voyage, se termine par 4 4 4 4, empreinte demandée"), c.lecturesDesFiches)
        photo("cartes")
        toucher("E-mails")
        assertEquals("Personnel, marie@exemple.fr", c.lecturesDesFiches.first())
        assertEquals("E-mails", c.choisie)
        assertEquals(listOf("Personnel", "marie@exemple.fr", "Travail", "m.exemple@atelier-exemple.fr"), c.lignes)
        photo("e-mails")
        toucher("Coffre")
        assertTrue(c.touches.isShown)
        assertEquals("Banque des Exemples", c.boutons.first(), "les propositions reviennent")
    }

    @Test
    fun `la categorie vient du champ`() = capture("panneau-champ", modes = jour) {
        quelquesFiches()
        val texte = champ("Message", TEXTE or InputType.TYPE_TEXT_FLAG_MULTI_LINE)
        val c = clavierSur(texte)
        val attendues = listOf(
            texte to "Mots de passe", champ("E-mail", ADRESSE) to "E-mails", champ("Numéro de carte", CHIFFRES) to "Cartes",
            champ("MM/AA", TEXTE) to "Cartes", champ("Titulaire", TEXTE) to "Cartes", champ("Quantité", CHIFFRES) to "Cartes",
            champ("", InputType.TYPE_CLASS_PHONE) to "Cartes", champ("Identifiant", TEXTE) to "Mots de passe",
        )
        for ((champ, attendue) in attendues) {
            allerAu(champ, c)
            toucher("Coffre")
            assertEquals(attendue, c.choisie, "${champ.hint}")
        }
        toucher("Cartes")
        allerAu(champ("E-mail", ADRESSE), c)
        assertTrue(c.touches.isShown, "un autre champ referme le panneau")
        toucher("Coffre")
        assertEquals("E-mails", c.choisie, "la pastille touchée ne vaut que pour son champ")
    }

    @Test
    fun `les recentes puis de A a Z`() = capture("panneau-beaucoup") {
        val noms = listOf("Assurance habitation", "Bibliothèque municipale", "Billets de train", "Compte des impôts", "École de musique",
            "Électricité", "Forfait mobile", "Mairie", "Messagerie", "Mutuelle", "Pharmacie du marché", "Piscine", "Vide-grenier")
        remplirLeCoffre(*noms.map { motDePasse(it, "marie.exemple") }.toTypedArray())
        coffre.noterUsage(coffre.fiches.first { it.nom == "Électricité" }.id, "exemple.application")
        attendre("l'usage noté") { coffre.fiches.any { it.utilisee > 0 } }
        val c = clavier(Champ.MOT_DE_PASSE)
        toucher("Coffre")
        val visibles = c.lignes.filter { it != "marie.exemple" }
        assertEquals(listOf("Récents", "Électricité", "Vide-grenier", "Piscine"), visibles.take(4))
        photo()
        c.panneau.findViewById<RecyclerView>(R.id.coffre_liste).scrollToPosition(4)
        patienter()
        assertTrue("De A à Z" in c.lignes)
        photo("suite")
        c.panneau.findViewById<RecyclerView>(R.id.coffre_liste).scrollToPosition(14)
        photo("fin")
    }

    @Test
    fun `des noms tres longs`() = capture("panneau-noms-longs") {
        remplirLeCoffre(
            motDePasse("Portail des familles de la communauté de communes du Val des Exemples et de ses environs", "marie"),
            motDePasse("Boutique", "une.adresse.vraiment.tres.longue@atelier-des-exemples-de-la-place.fr"),
            carte("Carte de l'association des commerçants du centre", "4242424242424242"))
        clavier(Champ.MOT_DE_PASSE)
        toucher("Coffre")
    }

    @Test
    fun `rien dans une categorie`() = capture("panneau-vide") {
        remplirLeCoffre()
        val c = clavier(Champ.MOT_DE_PASSE)
        toucher("Coffre")
        for ((pastille, message) in pastilles.zip(listOf("Aucun mot de passe enregistré.", "Aucune carte enregistrée.", "Aucun e-mail enregistré."))) {
            toucher(pastille)
            assertEquals(pastille, c.choisie)
            assertEquals(listOf(message, "Ouvrir Trousseau"), c.lignes)
            photo(pastille.lowercase().replace(' ', '-'))
        }
        toucher("Ouvrir Trousseau")
        val demande = shadowOf(app).nextStartedActivity
        assertEquals(AccueilActivity::class.java.name, demande.component!!.className)
        assertEquals(Intent.ACTION_MAIN, demande.action)
        assertTrue(demande.extras == null)
        photosPrises += ""
    }

    @Test
    fun `la premiere categorie qui n'est pas vide`() = capture("panneau-autre", modes = jour) {
        remplirLeCoffre(personnel)
        val c = clavier(Champ.MOT_DE_PASSE)
        toucher("Coffre")
        assertEquals("E-mails", c.choisie)
        toucher("Mots de passe")
        assertEquals("Mots de passe", c.choisie)
        assertEquals("Aucun mot de passe enregistré.", c.lignes.first())
        toucher("E-mails")
        toucher("Personnel")
        assertTrue(c.touches.isShown)
        assertEquals("marie@exemple.fr", c.texte.trim(), "une adresse s'écrit sans empreinte")
    }

    @Test
    fun `une fiche, un doigt`() = capture("panneau-ecrit", modes = jour) {
        quelquesFiches()
        val c = clavier(Champ.LIGNE)
        toucher("Coffre")
        toucher("Banque des Exemples")
        assertTrue(c.touches.isShown)
        poserLeDoigt()
        assertEquals("marie.exemple", c.texte)
        assertEquals(setOf("Identifiant", "Mot de passe"), c.boutons.toSet())

        // la même fiche, dans la minute : elle est déjà ouverte
        val secret = champ("Mot de passe", SECRET)
        allerAu(secret, c)
        toucher("Coffre")
        toucher("Banque des Exemples")
        assertEquals(null, shadowOf(app).nextStartedActivity)
        assertEquals("Kravolin.zubrec/9", secret.text.toString())
        // une autre redemande le doigt
        toucher("Coffre")
        toucher("Boutique en ligne")
        poserLeDoigt()
        assertEquals("Tamosk-41-violet", secret.text.toString())
    }

    @Test
    fun `le mot de passe ne s'ecrit pas de lui-meme dans un champ qui se lit`() = capture("panneau-numero", modes = jour) {
        remplirLeCoffre(motDePasse("Impôts", "0412778800155", "Kravolin.zubrec/9"), carteBleue)
        val numero = champ("", InputType.TYPE_CLASS_PHONE) // la page des impôts, vue du clavier
        val c = clavierSur(numero)
        toucher("Coffre")
        toucher("Mots de passe")
        toucher("Impôts")
        poserLeDoigt()
        assertEquals("0412778800155", numero.text.toString())
        assertEquals(setOf("Identifiant", "Mot de passe"), c.boutons.toSet())
    }

    @Test
    fun `un double appui compte pour un seul`() = capture("panneau-double-appui", modes = jour) {
        quelquesFiches()
        val email = champ("E-mail", ADRESSE)
        val c = clavierSur(email)
        toucherDeuxFois("Coffre")
        assertEquals(pastilles, c.boutons, "le panneau reste ouvert")
        toucherDeuxFois("Travail")
        assertTrue(c.touches.isShown)
        assertEquals("m.exemple@atelier-exemple.fr", email.text.toString().trim(), "aucune lettre tapée derrière le panneau")
        c.taper("a")
        assertTrue(email.text.endsWith("a"), "les touches répondent de nouveau")

        val secret = champ("Mot de passe", SECRET)
        allerAu(secret, c)
        toucherDeuxFois("Banque des Exemples")
        poserLeDoigt()
        assertEquals("Kravolin.zubrec/9", secret.text.toString())
        assertEquals(null, shadowOf(app).nextStartedActivity, "une seule empreinte demandée")
    }

    @Test
    fun `tourner le telephone garde le panneau`() = capture("panneau-tourne", modes = jour, cadre = Cadre.CLAVIER) {
        quelquesFiches()
        val c = clavier(Champ.MOT_DE_PASSE)
        toucher("Coffre")
        toucher("Cartes")
        RuntimeEnvironment.setQualifiers("+w780dp-h360dp-land")
        c.ime.onConfigurationChanged(app.resources.configuration)
        patienter()
        assertEquals(pastilles, c.boutons)
        assertEquals("Cartes", c.choisie)
        assertEquals("Carte bleue", c.lignes.first())
        photo()
        toucher("Coffre")
        assertTrue(c.touches.isShown)
        assertEquals("Banque des Exemples", c.boutons.first())
    }

    @Test
    fun `la ou le coffre ne s'ouvre pas`() = capture("panneau-refus") {
        quelquesFiches()
        val c = clavier(Champ.TEXTE)
        val garde = shadowOf(app.getSystemService(KeyguardManager::class.java))
        garde.setKeyguardLocked(true)
        toucher("Coffre")
        assertEquals(listOf("Le coffre ne s'ouvre pas dans ce champ."), c.lignes)
        assertEquals(emptyList(), c.boutons)
        photo()
        c.code(KeyCode.ALPHA)
        garde.setKeyguardLocked(false)
    }

    @Test
    fun `un coffre illisible`() = capture("panneau-illisible") {
        quelquesFiches()
        File(app.noBackupFilesDir, "coffre/coffre.json").writeText("{")
        Coffre.oublier()
        Coffre.de(app).charger()
        val c = clavier(Champ.TEXTE)
        toucher("Coffre")
        assertEquals(listOf("Le coffre ne se lit pas.", "Ouvrir Trousseau"), c.lignes)
    }

    @Test
    fun `le panneau suit le coffre`() = capture("panneau-suit", modes = jour) {
        remplirLeCoffre()
        val c = clavier(Champ.MOT_DE_PASSE)
        toucher("Coffre")
        assertEquals("Aucun mot de passe enregistré.", c.lignes.first())
        ajouter(banque)
        patienter()
        assertEquals(listOf("Banque des Exemples", "marie.exemple"), c.lignes)
        ajouter(boutique)
        patienter()
        assertEquals("Boutique en ligne", c.lignes.first())
        assertEquals(pastilles, c.boutons)
    }

    @Test
    fun `un coffre pas encore lu`() = capture("panneau-tard", modes = jour) {
        remplirLeCoffre(banque)
        Coffre.oublier()
        val c = clavier(Champ.TEXTE)
        toucher("Coffre")
        attendre("les fiches") { "Banque des Exemples" in c.lignes }
    }

    // ---- écrans et caractères

    private fun Scene.toutesLesCategories(touche: Int? = null): ClavierOuvert {
        quelquesFiches()
        val c = clavier(Champ.MOT_DE_PASSE)
        if (touche != null) c.code(touche)
        photo("bande")
        toucher("Coffre")
        assertTrue(c.barre.allViews.any { it.contentDescription == "Coffre" && it.isShown }, "la touche qui referme se voit")
        if (touche != KeyCode.TOGGLE_FLOATING_WINDOW) for (bouton in c.barre.allViews.filter { it is Button && it.isShown }) {
            val vu = Rect().also { bouton.getGlobalVisibleRect(it) }
            assertEquals(bouton.width, vu.width(), "la pastille ${(bouton as Button).text} se voit en entier")
        }
        assertEquals(View.CONTENT_SENSITIVITY_SENSITIVE, c.panneau.contentSensitivity)
        return c
    }

    @Test
    fun `petit ecran`() = capture("petit") {
        RuntimeEnvironment.setQualifiers("+w320dp-h569dp-xhdpi")
        toutesLesCategories()
        photo("panneau")
        toucher("E-mails")
        photo("e-mails")
    }

    @Test
    fun `grands caracteres`() = grands(1.5f)

    @Test
    fun `tres grands caracteres`() = grands(2f)

    private fun grands(echelle: Float) = capture("grand-$echelle") {
        RuntimeEnvironment.setFontScale(echelle)
        val c = toutesLesCategories()
        photo("panneau")
        coffre.fiches.forEach { coffre.supprimer(it.id) }
        patienter()
        photo("vide")
        c.code(KeyCode.ALPHA)
        c.ime.mCoffre.suite = Suite("Ce champ n'accepte que 20 caractères : le mot de passe est incomplet.")
        patienter()
    }

    @Test
    fun `petit ecran et grands caracteres`() = capture("petit-grand") {
        RuntimeEnvironment.setQualifiers("+w320dp-h569dp-xhdpi")
        RuntimeEnvironment.setFontScale(1.5f)
        toutesLesCategories()
        photo("panneau")
        toucher("E-mails")
        photo("e-mails")
    }

    @Test
    fun paysage() = capture("paysage") {
        RuntimeEnvironment.setQualifiers("+w780dp-h360dp-land")
        val c = toutesLesCategories()
        photo("panneau")
        coffre.fiches.forEach { coffre.supprimer(it.id) }
        patienter()
        assertEquals("Aucun mot de passe enregistré.", c.lignes.first())
        photo("vide")
    }

    @Test
    fun `une main`() = capture("une-main") { toutesLesCategories(KeyCode.TOGGLE_ONE_HANDED_MODE) }

    @Test
    fun flottant() = capture("flottant") { toutesLesCategories(KeyCode.TOGGLE_FLOATING_WINDOW) }
}

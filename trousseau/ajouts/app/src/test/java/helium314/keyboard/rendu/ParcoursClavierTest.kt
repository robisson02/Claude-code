// SPDX-License-Identifier: GPL-3.0-only
package helium314.keyboard.rendu

import android.hardware.biometrics.BiometricPrompt
import fr.trousseau.coffre.EmpreinteActivity
import fr.trousseau.coffre.FausseFenetre
import org.robolectric.Robolectric
import org.robolectric.Shadows.shadowOf
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertTrue

/** Remplir une page entière, avec ses détours. */
class ParcoursClavierTest : BancCoffre() {
    private val jour = listOf(Mode.JOUR)
    private val fermer = "Refermer la fiche du coffre"

    @Test fun `en deux pages, l'identifiant puis le mot de passe`() = capture("parcours-deux-pages", jour, Cadre.CLAVIER) {
        remplirLeCoffre(boutique, banque, personnel)
        val identifiant = champ("Identifiant", TEXTE)
        val secret = champ("Mot de passe", SECRET)
        val c = clavierSur(identifiant, secret)
        toucher("Coffre"); toucher("Banque des Exemples"); poserLeDoigt()
        assertEquals("marie.exemple", identifiant.text.toString())
        allerAu(secret, c)
        assertEquals("Mot de passe", c.boutons.first())
        toucher("Mot de passe")
        assertEquals("Kravolin.zubrec/9", secret.text.toString())
        assertEquals(null, shadowOf(app).nextStartedActivity, "une seule empreinte")
    }

    @Test fun `nouveau mot de passe et sa confirmation`() = capture("parcours-confirmation", jour, Cadre.CLAVIER) {
        remplirLeCoffre(boutique, banque)
        val nouveau = champ("Nouveau mot de passe", SECRET)
        val encore = champ("Confirmez le mot de passe", SECRET)
        val c = clavierSur(nouveau, encore)
        toucher("Banque des Exemples"); poserLeDoigt()
        allerAu(encore, c)
        toucher("Mot de passe")
        assertEquals("Kravolin.zubrec/9", nouveau.text.toString()); assertEquals("Kravolin.zubrec/9", encore.text.toString())
    }

    @Test fun `un champ deja rempli est remplace, et la mauvaise fiche aussi`() = capture("parcours-remplace", jour, Cadre.CLAVIER) {
        remplirLeCoffre(boutique, banque)
        val secret = champ("Mot de passe", SECRET).apply { setText("ancien"); setSelection(6) }
        val c = clavierSur(secret)
        assertEquals(emptyList(), c.boutons)
        toucher("Coffre"); toucher("Boutique en ligne"); poserLeDoigt()
        assertEquals("Tamosk-41-violet", secret.text.toString())
        toucher("Coffre"); toucher("Banque des Exemples"); poserLeDoigt()
        assertEquals("Kravolin.zubrec/9", secret.text.toString())
        toucher(fermer)
        toucher("Coffre"); toucher("Boutique en ligne"); poserLeDoigt()
        assertEquals("Tamosk-41-violet", secret.text.toString())
    }

    @Test fun `renoncer a l'empreinte, puis recommencer`() = capture("parcours-renoncer", jour, Cadre.CLAVIER) {
        remplirLeCoffre(boutique, banque)
        val secret = champ("Mot de passe", SECRET)
        val c = clavierSur(secret)
        toucher("Banque des Exemples")
        attendre("la demande") { shadowOf(app).peekNextStartedActivity() != null }
        shadowOf(app).nextStartedActivity
        val fenetre = Robolectric.buildActivity(EmpreinteActivity::class.java).setup().windowFocusChanged(true)
        patienter(1_000)
        FausseFenetre.ouvertes.removeLast().rappel.onAuthenticationError(BiometricPrompt.BIOMETRIC_ERROR_USER_CANCELED, null)
        patienter()
        assertTrue(fenetre.get().isFinishing)
        fenetre.pause().stop().destroy(); patienter(4_000)
        assertEquals("", secret.text.toString()); assertEquals(listOf("Banque des Exemples", "Boutique en ligne"), c.boutons)
        toucherLeBouton("Boutique en ligne", c); poserLeDoigt()
        assertEquals("Tamosk-41-violet", secret.text.toString())
    }

    @Test fun `mois et annee dans deux champs`() = capture("parcours-date", jour, Cadre.CLAVIER) {
        remplirLeCoffre(carteBleue)
        val numero = champ("Numéro de carte", CHIFFRES)
        val mois = champ("MM", CHIFFRES).apply { filters = arrayOf(android.text.InputFilter.LengthFilter(2)) }
        val annee = champ("AA", CHIFFRES).apply { filters = arrayOf(android.text.InputFilter.LengthFilter(2)) }
        val cvc = champ("Cryptogramme", CHIFFRES)
        val c = clavierSur(numero, mois, annee, cvc)
        toucher("Carte bleue"); poserLeDoigt()
        for ((champ, attendu) in listOf(mois to "05", annee to "31")) {
            allerAu(champ, c)
            if (c.boutons.first().startsWith("Expire")) toucher(c.boutons.first())
            patienter(2_000)
            if (champ.text.toString() != attendu) toucherLeBouton(attendu, c)
            assertEquals(attendu, champ.text.toString())
        }
        allerAu(cvc, c)
        toucherLeBouton("CVC", c); assertEquals("123", cvc.text.toString())
    }
}

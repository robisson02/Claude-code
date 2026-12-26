// SPDX-License-Identifier: GPL-3.0-only
package helium314.keyboard.latin.coffre

import android.text.InputType.*
import android.view.inputmethod.EditorInfo
import fr.trousseau.coffre.Categorie
import fr.trousseau.coffre.Partie
import helium314.keyboard.latin.coffre.TypeDeChamp.*
import kotlin.test.Test
import kotlin.test.assertEquals

class TypeDeChampTest {
    private fun type(inputType: Int, indice: String? = null, action: Int = EditorInfo.IME_ACTION_NEXT) =
        TypeDeChamp.de(EditorInfo().apply { this.inputType = inputType; hintText = indice; imeOptions = action })

    private val texte = TYPE_CLASS_TEXT
    private val nombre = TYPE_CLASS_NUMBER

    @Test fun `page web, seul inputType est connu`() {
        assertEquals(AUCUN, TypeDeChamp.de(null))
        assertEquals(AUCUN, type(TYPE_NULL))
        assertEquals(TEXTE, type(texte or TYPE_TEXT_VARIATION_WEB_EDIT_TEXT))
        assertEquals(EMAIL, type(texte or TYPE_TEXT_VARIATION_WEB_EMAIL_ADDRESS))
        assertEquals(MOT_DE_PASSE, type(texte or TYPE_TEXT_VARIATION_WEB_PASSWORD))
        assertEquals(MOT_DE_PASSE, type(texte or TYPE_TEXT_VARIATION_VISIBLE_PASSWORD))
        assertEquals(MOT_DE_PASSE, type(nombre or TYPE_NUMBER_VARIATION_PASSWORD))
        assertEquals(NOMBRE, type(TYPE_CLASS_PHONE)) // type=tel : téléphone ou carte, impossible à dire
        assertEquals(NOMBRE, type(nombre))
    }

    @Test fun `appli, le texte grise precise`() {
        assertEquals(CVC, type(nombre, "CVC"))
        assertEquals(CVC, type(nombre or TYPE_NUMBER_VARIATION_PASSWORD, "Cryptogramme visuel"))
        assertEquals(CVC, type(nombre, "Code de sécurité de la carte"))
        assertEquals(EXPIRATION, type(TYPE_CLASS_DATETIME, "MM/AA"))
        assertEquals(EXPIRATION, type(nombre, "Date d’expiration"))
        assertEquals(EXPIRATION, type(nombre, "Expiry date (MM/YY)"))
        assertEquals(NUMERO_CARTE, type(nombre, "Numéro de carte"))
        assertEquals(NUMERO_CARTE, type(nombre, "Card number"))
        assertEquals(NUMERO_CARTE, type(nombre, "cardNumber"))
        assertEquals(TITULAIRE, type(texte, "Titulaire de la carte"))
        assertEquals(TITULAIRE, type(texte, "Name on card"))
        assertEquals(CODE_UNIQUE, type(nombre, "Code reçu par SMS"))
        assertEquals(CODE_UNIQUE, type(nombre or TYPE_NUMBER_VARIATION_PASSWORD, "Code de vérification"))
        assertEquals(MOT_DE_PASSE, type(texte, "Mot de passe")) // champ Compose sans type de clavier
        assertEquals(MOT_DE_PASSE, type(nombre, "Code confidentiel"))
        assertEquals(EMAIL, type(texte, "Adresse e-mail ou identifiant"))
        assertEquals(EMAIL, type(texte, "Votre mail"))
        assertEquals(EMAIL, type(texte, "Adresse de messagerie, téléphone ou identifiant"))
        assertEquals(IDENTIFIANT, type(texte, "Identifiant client"))
        for (numero in listOf("N° client", "Numéro d'abonné", "Numéro fiscal", "Numéro de sécurité sociale"))
            assertEquals(IDENTIFIANT, type(nombre, numero), numero)
        assertEquals(IDENTIFIANT, type(texte, "Username"))
        assertEquals(TELEPHONE, type(TYPE_CLASS_PHONE, "Numéro de téléphone"))
        assertEquals(TEXTE, type(texte, "Prénom"))
        assertEquals(TEXTE, type(texte, "Téléviseur, hôtel, exploits")) // des bouts de mots ne comptent pas
        assertEquals(TEXTE, type(texte, "Rechercher un e-mail", EditorInfo.IME_ACTION_SEARCH))
        assertEquals(TEXTE, type(texte or TYPE_TEXT_FLAG_MULTI_LINE, "Votre mot de passe a expiré ? Écrivez-nous"))
        assertEquals(TEXTE, type(texte, "Titulaire du compte")) // un IBAN, pas une carte
    }

    /** Des applis déclarent « mot de passe visible » une recherche ou un message, seulement pour y éviter les corrections. */
    @Test fun `un mot de passe visible n'en est pas toujours un`() {
        val visible = texte or TYPE_TEXT_VARIATION_VISIBLE_PASSWORD
        assertEquals(TEXTE, type(visible, action = EditorInfo.IME_ACTION_SEARCH))
        assertEquals(TEXTE, type(visible or TYPE_TEXT_FLAG_MULTI_LINE))
        assertEquals(MOT_DE_PASSE, type(visible))
        assertEquals(MOT_DE_PASSE, type(texte or TYPE_TEXT_VARIATION_PASSWORD, action = EditorInfo.IME_ACTION_SEARCH))
    }

    @Test fun `la categorie que le panneau montre d'abord`() {
        val attendues = mapOf(
            Categorie.EMAIL to listOf(EMAIL),
            Categorie.CARTE to listOf(NUMERO_CARTE, EXPIRATION, CVC, TITULAIRE, TELEPHONE, NOMBRE),
            Categorie.MOT_DE_PASSE to listOf(MOT_DE_PASSE, IDENTIFIANT, CODE_UNIQUE, TEXTE, AUCUN))
        for ((categorie, types) in attendues) types.forEach { assertEquals(categorie, it.categorie, "$it") }
        assertEquals(TypeDeChamp.entries.size, attendues.values.sumOf { it.size })
    }

    private fun adresse(inputType: Int, indice: String? = null, action: Int = EditorInfo.IME_ACTION_NEXT): Boolean {
        val info = EditorInfo().apply { this.inputType = inputType; hintText = indice; imeOptions = action }
        return TypeDeChamp.attendUneAdresse(info, TypeDeChamp.de(info))
    }

    @Test fun `ou proposer les adresses`() {
        val web = texte or TYPE_TEXT_VARIATION_WEB_EDIT_TEXT
        assertEquals(true, adresse(texte or TYPE_TEXT_VARIATION_EMAIL_ADDRESS))
        assertEquals(true, adresse(texte or TYPE_TEXT_VARIATION_WEB_EMAIL_ADDRESS))
        assertEquals(true, adresse(texte, "Identifiant"))
        assertEquals(true, adresse(texte, "Adresse e-mail"))
        assertEquals(true, adresse(web)) // la plupart des pages de connexion
        assertEquals(false, adresse(web or TYPE_TEXT_FLAG_CAP_SENTENCES))
        assertEquals(false, adresse(web or TYPE_TEXT_FLAG_MULTI_LINE))
        assertEquals(false, adresse(texte))
        assertEquals(false, adresse(texte or TYPE_TEXT_VARIATION_PASSWORD))
        assertEquals(false, adresse(texte or TYPE_TEXT_VARIATION_EMAIL_ADDRESS, action = EditorInfo.IME_ACTION_SEARCH))
        assertEquals(false, adresse(texte, "Code reçu par e-mail"))
        assertEquals(false, adresse(nombre, "Numéro fiscal"))
        assertEquals(false, adresse(TYPE_CLASS_DATETIME or TYPE_DATETIME_VARIATION_TIME)) // le même nombre que « e-mail »
    }

    @Test fun `partie ecrite en touchant une fiche`() {
        assertEquals(Partie.IDENTIFIANT, TEXTE.partiePour(Categorie.MOT_DE_PASSE))
        assertEquals(Partie.IDENTIFIANT, EMAIL.partiePour(Categorie.MOT_DE_PASSE))
        assertEquals(Partie.IDENTIFIANT, NOMBRE.partiePour(Categorie.MOT_DE_PASSE)) // un numéro fiscal, d'abonné…
        assertEquals(Partie.MOT_DE_PASSE, MOT_DE_PASSE.partiePour(Categorie.MOT_DE_PASSE))
        assertEquals(listOf(MOT_DE_PASSE), TypeDeChamp.entries.filter { it.partiePour(Categorie.MOT_DE_PASSE) == Partie.MOT_DE_PASSE })
        assertEquals(Partie.NUMERO, NOMBRE.partiePour(Categorie.CARTE))
        assertEquals(Partie.TITULAIRE, TEXTE.partiePour(Categorie.CARTE))
        assertEquals(Partie.CVC, MOT_DE_PASSE.partiePour(Categorie.CARTE))
        assertEquals(Partie.EXPIRATION, EXPIRATION.partiePour(Categorie.CARTE))
        assertEquals(Partie.EMAIL, TEXTE.partiePour(Categorie.EMAIL))
    }
}

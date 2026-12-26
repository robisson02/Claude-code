// SPDX-License-Identifier: GPL-3.0-only
package fr.trousseau.clavier

import android.app.AlertDialog
import android.app.KeyguardManager
import androidx.lifecycle.ViewModelProvider
import fr.trousseau.coffre.Categorie
import fr.trousseau.coffre.Coffre
import fr.trousseau.coffre.Demande
import fr.trousseau.coffre.EtatCle
import fr.trousseau.coffre.EtatCoffre
import fr.trousseau.coffre.FausseFenetre
import fr.trousseau.coffre.FauxMagasin
import fr.trousseau.coffre.Fiche
import fr.trousseau.coffre.InviteEmpreinte
import fr.trousseau.coffre.Sauvegarde
import helium314.keyboard.settings.SettingsActivity
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import org.robolectric.shadows.ShadowAlertDialog
import java.io.File
import java.time.LocalDate
import java.time.ZoneId
import kotlin.test.AfterTest
import kotlin.test.Test
import kotlin.test.assertContentEquals
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertNull
import kotlin.test.assertTrue

/** Réglages, clé perdue, fichier illisible, et le téléphone sans verrouillage. */
@RunWith(RobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = [36], qualifiers = "fr-w360dp-h780dp-xhdpi", shadows = [FausseFenetre::class])
class EcransDuCoffreTest {
    private val app get() = RuntimeEnvironment.getApplication()
    private val fichier get() = File(app.noBackupFilesDir, "coffre/coffre.json")
    private lateinit var coffre: Coffre
    private lateinit var banc: Banc
    private var finis = 0
    private var restaurations = 0

    @AfterTest fun ranger() { banc.fermer(); Banc.ranger() }

    // ----- clé perdue -----

    private fun clePerdue(perdue: Boolean = true) {
        coffre = Appli.telephone(Fiches.toutes)
        if (perdue) FauxMagasin.cles.clear()
        banc = Banc { EcranClePerdue(coffre, { restaurations++ }) { finis++ } }
    }

    @Test fun `cle perdue, saisir de nouveau`() {
        clePerdue()
        assertTrue(banc.textes().any { it.startsWith("Ce téléphone ne peut plus ouvrir le coffre.") })
        banc.toucher("restaurer")
        assertEquals(1, restaurations)
        banc.toucher("ressaisir")
        assertTrue("Continuer sans sauvegarde ?" in banc.textes())
        banc.toucher("Annuler")
        assertEquals(0, coffre.fiches.count { it.aCompleter }); assertEquals(0, finis)
        banc.toucher("ressaisir")
        banc.tourner() // la question est toujours là
        banc.toucher("confirmer", fois = 2)
        banc.attendre("l'accueil") { finis == 1 }
        assertEquals(listOf("Banque des Exemples", "Boutique Fictive", "Carte bleue"), coffre.fiches.filter { it.aCompleter }.map { it.nom }.sorted())
        assertEquals(listOf("marie.exemple", "marie@exemple.fr", "4242", "marie@exemple.fr"), coffre.fiches.map { it.visible })
        assertTrue(coffre.preparerCle(creer = true) is EtatCle.Prete)
    }

    /** Au retour d'une restauration réussie : rien à lire, tout de suite l'accueil. */
    @Test fun `cle retrouvee, l'ecran s'efface`() {
        clePerdue(perdue = false)
        banc.attendre("l'accueil") { finis == 1 }
        assertFalse(banc.textes().any { "ne peut plus" in it })
        assertEquals(0, coffre.fiches.count { it.aCompleter })
    }

    @Test fun `cle perdue, plus de place`() {
        clePerdue()
        File(fichier.path + ".neuf").mkdirs() // l'écriture échoue, comme sur un téléphone plein
        banc.toucher("ressaisir"); banc.toucher("confirmer")
        banc.attendreTexte("Le téléphone n'a plus de place pour enregistrer le coffre.")
        banc.toucher("OK")
        assertEquals(0, finis); assertEquals(0, coffre.fiches.count { it.aCompleter }); assertTrue(banc.actif("ressaisir"))
    }

    // ----- fichier illisible -----

    private fun abimer() {
        coffre = Appli.telephone(Fiches.toutes)
        fichier.writeText("{\"v\":1,\"fich")
        Coffre.oublier()
        coffre = Coffre.de(app)
        assertEquals(EtatCoffre.Illisible, coffre.charger())
    }

    @Test fun `fichier illisible, reessayer`() {
        val bon = Appli.telephone(Fiches.toutes).let { fichier.readBytes() }
        abimer()
        banc = Banc { FichierIllisible(coffre) }
        banc.toucher("reessayer")
        banc.attendre("un nouvel échec") { banc.actif("reessayer") }
        assertEquals(EtatCoffre.Illisible, coffre.etat.value)
        fichier.writeBytes(bon)
        banc.toucher("reessayer")
        banc.attendre("le coffre") { coffre.fiches.size == 4 }
    }

    @Test fun `fichier illisible, repartir de zero`() {
        abimer()
        val abime = fichier.readBytes()
        // l'écran de la sauvegarde commence par là aussi : restaurer dans un coffre illisible ne marcherait pas
        banc = Banc { EcranSauvegarde(coffre, GardienDEssai(coffre)) {} }
        banc.toucher("repartir")
        assertTrue("Vos fiches ne seront plus visibles. Vous pourrez ensuite restaurer une sauvegarde." in banc.textes())
        banc.toucher("Annuler")
        assertEquals(EtatCoffre.Illisible, coffre.etat.value)
        banc.toucher("repartir"); banc.toucher("confirmer", fois = 2)
        banc.attendre("un coffre vide") { coffre.etat.value is EtatCoffre.Lu }
        assertContentEquals(abime, fichier.parentFile!!.listFiles()!!.single { "illisible" in it.name }.readBytes(), "rien n'est effacé")
        banc.attendreTexte("Restaurer une sauvegarde")
    }

    // ----- téléphone sans verrouillage, avec la vraie fenêtre d'empreinte -----

    @Test fun `restaurer sur un telephone sans verrouillage`() {
        coffre = Appli.telephone(emptyList())
        shadowOf(app.getSystemService(KeyguardManager::class.java)).setIsDeviceSecure(false)
        val gardien = object : Gardien {
            override fun demander(titre: String, sousTitre: String?, sinon: () -> Unit, faire: (cleDuCoffre: ByteArray) -> Unit) =
                InviteEmpreinte(banc.activite).montrer(Demande(titre, sousTitre, coffre.preparerCle(creer = true), faire, sinon))
        }
        banc = Banc { EcranSauvegarde(coffre, gardien) {} }
        val en = ViewModelProvider(banc.activite)[SauvegardeEnCours::class.java]
        FauxRangement.installer(File(app.cacheDir, "rangement"))
        en.lire(FauxRangement.fichier("s.json", Sauvegarde.chiffrer(Fiches.toutes, "quatre mots pour ouvrir")))
        banc.attendre("la phrase demandée") { "Phrase de la sauvegarde" in banc.textes() }
        banc.taper("phrase", "quatre mots pour ouvrir")
        banc.toucher("continuer")
        banc.attendre("l'explication") { ShadowAlertDialog.getLatestAlertDialog()?.isShowing == true }
        assertEquals(EtatCle.SansVerrouillage.message, shadowOf(ShadowAlertDialog.getLatestAlertDialog()).message.toString())
        ShadowAlertDialog.getLatestAlertDialog().getButton(AlertDialog.BUTTON_POSITIVE).performClick()
        banc.attendreTexte("Rien n'a encore été restauré. Touchez « Continuer », puis posez votre doigt.")
        assertTrue(coffre.fiches.isEmpty())

        // la personne ajoute un code, revient, et finit
        shadowOf(app.getSystemService(KeyguardManager::class.java)).setIsDeviceSecure(true)
        FausseFenetre.ouvertes.clear()
        banc.toucher("continuer")
        banc.attendre("la fenêtre d'empreinte") { FausseFenetre.ouvertes.isNotEmpty() }
        FausseFenetre.ouvertes.single().bonDoigt()
        banc.attendreTexte("4 fiches ajoutées.")
        assertEquals(Fiches.toutes.toSet(), coffre.toutOuvrir(Appli.cle(coffre)).toSet())
    }

    // ----- réglages -----

    @Test fun reglages() {
        coffre = Appli.telephone(Fiches.toutes)
        val lieux = mutableListOf<Lieu>()
        banc = Banc { Reglages({ lieux += it }) { finis++ } }
        for (texte in listOf("Touches, thème, correction", "Jamais faite", "Version 1.0",
            "Gardez toujours un code sur l'écran de verrouillage : le retirer efface la clé du coffre.")) assertTrue(texte in banc.textes(), texte)
        banc.toucher("sauvegarde"); banc.toucher("licences"); banc.toucher("Retour")
        assertEquals(listOf(Lieu.Sauvegarde, Lieu.Licences), lieux); assertEquals(1, finis)
        banc.toucher("reglages_clavier")
        assertEquals(SettingsActivity::class.java.name, shadowOf(banc.activite).nextStartedActivity.component!!.className)
        assertNull(shadowOf(banc.activite).nextStartedActivity)
    }

    @Test fun `la date de la derniere sauvegarde`() {
        coffre = Appli.telephone(emptyList()); banc = Banc { }
        fun le(jour: LocalDate) = jour.atTime(18, 30).atZone(ZoneId.systemDefault()).toInstant().toEpochMilli()
        fun fiche(modifiee: Long) = Fiche("a", Categorie.EMAIL, "Perso", "marie@exemple.fr", null, modifiee)
        val premier = le(LocalDate.of(2026, 12, 1))
        assertEquals("Jamais faite", etatDeLaSauvegarde(0, listOf(fiche(premier))))
        assertEquals("Faite le 1er décembre 2026", etatDeLaSauvegarde(premier, listOf(fiche(premier - 1), fiche(premier))))
        assertEquals("Faite le 1er décembre 2026, des fiches ont changé depuis", etatDeLaSauvegarde(premier, listOf(fiche(premier + 1))))
        assertEquals("Faite le 11 août 2027", etatDeLaSauvegarde(le(LocalDate.of(2027, 8, 11)), emptyList()))
    }

    @Test fun `la licence dit ou trouver le code`() {
        coffre = Appli.telephone(emptyList()); banc = Banc { Licences { finis++ } }
        assertTrue(banc.textes().any { it.endsWith("dossier trousseau.") })
    }
}

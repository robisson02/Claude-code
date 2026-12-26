// SPDX-License-Identifier: GPL-3.0-only
package fr.trousseau.clavier

import android.app.KeyguardManager
import android.content.ClipData
import android.content.ClipDescription
import android.hardware.biometrics.BiometricPrompt
import android.os.Bundle
import android.os.Handler
import android.os.Parcel
import android.view.View
import android.view.ViewGroup
import fr.trousseau.coffre.Categorie
import fr.trousseau.coffre.Coffre
import fr.trousseau.coffre.Contenu
import fr.trousseau.coffre.FausseFenetre
import fr.trousseau.coffre.FauxMagasin
import fr.trousseau.coffre.InviteEmpreinte
import fr.trousseau.coffre.Partie
import helium314.keyboard.latin.App
import java.io.File
import java.time.Duration
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import org.robolectric.shadows.ShadowSystemClock
import org.robolectric.util.ReflectionHelpers
import kotlin.test.AfterTest
import kotlin.test.Test
import kotlin.test.assertContentEquals
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertNotNull
import kotlin.test.assertNull
import kotlin.test.assertSame
import kotlin.test.assertTrue

/** Les écrans du coffre, de l'icône à la fiche enregistrée, dans la vraie activité et avec le vrai coffre. Fiches inventées. */
@RunWith(RobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = [36], qualifiers = "fr-w360dp-h780dp-xhdpi", shadows = [FausseFenetre::class])
class EcransTest {
    private lateinit var appli: Appli

    private val banque = Contenu(Categorie.MOT_DE_PASSE, "Banque des Exemples",
        mapOf(Partie.IDENTIFIANT to "marie.exemple", Partie.MOT_DE_PASSE to "Tulipe-42 zkQ!é"))
    private val boutique = Contenu(Categorie.MOT_DE_PASSE, "Boutique Fictive", mapOf(Partie.MOT_DE_PASSE to "Mimosa_2027"))
    private val carte = Contenu(Categorie.CARTE, "Carte bleue",
        mapOf(Partie.NUMERO to "4242424242424242", Partie.EXPIRATION to "05/2031", Partie.CVC to "737"))
    private val perso = Contenu(Categorie.EMAIL, "Perso", mapOf(Partie.EMAIL to "marie@exemple.fr"))
    private val toutes = listOf(perso, carte, boutique, banque)

    private fun ouvrir(fiches: List<Contenu> = emptyList(), clavier: EtatClavier = EtatClavier.PRET, avant: () -> Unit = {}) {
        appli = Appli(fiches, clavier, avant)
    }

    @AfterTest fun fermer() = appli.fermer()

    // ----- l'accueil -----

    @Test fun coffreVide() {
        ouvrir()
        assertTrue(appli.voit("Enregistrez vos mots de passe, vos cartes et vos e-mails. Le clavier les écrira pour vous."))
        assertFalse(appli.la("ajouter")); assertFalse(appli.la("pastille_CARTE")); assertFalse(appli.voit("Sauvegarde")); assertFalse(appli.la("rechercher"))
        for ((repere, titre) in listOf("ajouter_mot_de_passe" to "Nouveau mot de passe", "ajouter_carte" to "Nouvelle carte", "ajouter_email" to "Nouvel e-mail")) {
            appli.toucher(repere); assertTrue(appli.voit(titre)); assertEquals("nom", appli.curseur)
            appli.retour(); assertTrue(appli.la(repere), "rien d'écrit : on revient sans question")
        }
        appli.toucher("Restaurer une sauvegarde"); assertTrue(appli.voit("Sauvegarde")); appli.retour(); assertTrue(appli.la("ajouter_carte"))
    }

    @Test fun liste() {
        ouvrir(toutes)
        assertEquals(listOf("Banque des Exemples", "Boutique Fictive"), appli.liste())
        assertTrue(appli.voit("marie.exemple")); assertTrue(appli.voit("Ajouter un mot de passe")); assertFalse(appli.la("rechercher"))
        appli.toucher("pastille_CARTE"); assertEquals(listOf("Carte bleue"), appli.liste()); assertTrue(appli.voit("•••• 4242")); assertTrue(appli.voit("Ajouter une carte"))
        appli.toucher("pastille_EMAIL"); assertEquals(listOf("Perso"), appli.liste()); assertTrue(appli.voit("marie@exemple.fr")); assertTrue(appli.voit("Ajouter un e-mail"))
        assertTrue(appli.voit("Sauvegarde")); assertTrue(appli.voit("Pas encore activée"))
        appli.toucher("sauvegarde"); appli.retour(); appli.toucher("Réglages"); assertTrue(appli.voit("Réglages")); appli.retour()
        assertEquals(listOf("Perso"), appli.liste(), "la catégorie choisie reste choisie")
        assertFalse(appli.protege)
    }

    @Test fun categoriesVides() {
        ouvrir(listOf(perso))
        assertEquals(listOf("Perso"), appli.liste(), "on arrive là où il y a quelque chose")
        appli.toucher("pastille_MOT_DE_PASSE"); assertTrue(appli.voit("Aucun mot de passe pour l'instant."))
        appli.toucher("pastille_CARTE"); assertTrue(appli.voit("Aucune carte pour l'instant."))
        appli.coffre.supprimer(appli.id("Perso")); appli.attendre(); assertTrue(appli.la("ajouter_email"), "plus aucune fiche : l'accueil du début")
    }

    private fun beaucoup(n: Int) = (1..n).map { Contenu(if (it % 3 == 0) Categorie.EMAIL else Categorie.MOT_DE_PASSE, "Site n° %03d".format(it),
        if (it % 3 == 0) mapOf(Partie.EMAIL to "adresse$it@exemple.fr") else mapOf(Partie.IDENTIFIANT to "client$it", Partie.MOT_DE_PASSE to "x$it")) }

    @Test fun recherche() {
        ouvrir(beaucoup(7) + Contenu(Categorie.MOT_DE_PASSE, "Énergie d'Essai", mapOf(Partie.MOT_DE_PASSE to "x")))
        assertFalse(appli.la("rechercher"), "8 fiches se voient d'un coup d'œil")
        appli.coffre.enregistrer(null, null, perso); appli.attendre(); assertTrue(appli.la("rechercher"))
        appli.ecrire("rechercher", "ENERGIE"); assertEquals(listOf("Énergie d'Essai"), appli.liste())
        assertFalse(appli.la("pastille_CARTE")); assertFalse(appli.la("ajouter")); assertFalse(appli.voit("Sauvegarde"))
        appli.ecrire("rechercher", "exemple.fr"); assertEquals(listOf("Perso", "Site n° 003", "Site n° 006"), appli.liste())
        appli.toucher("Perso"); assertTrue(appli.la("copier_EMAIL")); appli.retour()
        assertEquals("exemple.fr", appli.champ("rechercher"), "on retrouve sa recherche"); assertEquals(3, appli.liste().size)
        appli.ecrire("rechercher", "Énergie\u00a0d'Essai\n"); assertEquals(listOf("Énergie d'Essai"), appli.liste(), "un nom collé, retour à la ligne compris")
        appli.ecrire("rechercher", "zèbre"); assertTrue(appli.voit("Aucune fiche trouvée."))
        appli.retour(); assertEquals("", appli.champ("rechercher")); assertTrue(appli.la("pastille_CARTE")); assertFalse(appli.activite.isFinishing)
        appli.ecrire("rechercher", "énergie"); appli.toucher("Effacer la recherche"); assertEquals("", appli.champ("rechercher"))
        appli.toucher("rechercher"); assertTrue(appli.clavierOuvert); appli.valider("rechercher"); assertFalse(appli.clavierOuvert, "la loupe montre toute la liste")
    }

    /** Sur un téléphone lent, plusieurs lettres arrivent entre deux images : toutes doivent rester, et dans l'ordre. */
    @Test fun `taper vite dans la recherche ne perd aucune lettre`() {
        ouvrir(beaucoup(9)); appli.toucher("rechercher")
        for (ms in listOf(0L, 5L, 40L)) for (enCours in listOf(false, true)) for (mesurer in listOf(false, true)) {
            appli.taper("site 003", ms, enCours, mesurer); val cas = "$ms ms, mot en cours : $enCours, écran remesuré : $mesurer"
            assertEquals("site 003", appli.champ("rechercher"), cas); assertEquals(listOf("Site n° 003"), appli.liste(), cas)
            appli.toucher("Effacer la recherche"); assertEquals("", appli.champ("rechercher"), cas)
        }
    }

    /** Android donne « Retour » au dernier arrivé : l'écran, qui l'attend dès la première lettre, passerait devant le clavier. */
    @Test fun `retour ferme le clavier avant d'effacer la recherche`() {
        ouvrir(beaucoup(9)); val retours = appli.activite.onBackPressedDispatcher
        appli.clavierDevant(true); appli.ecrire("rechercher", "site n° 00")
        assertFalse(retours.hasEnabledCallbacks(), "clavier ouvert : ce « Retour » est pour lui")
        appli.clavierDevant(false); assertTrue(retours.hasEnabledCallbacks())
        appli.retour(); assertEquals("", appli.champ("rechercher")); assertFalse(appli.activite.isFinishing)
    }

    @Test fun troisCentsFiches() {
        ouvrir(beaucoup(300))
        assertEquals("Site n° 001", appli.liste().first()); assertTrue(appli.liste().size in 5..20, "seules les lignes à l'écran existent")
        // la dernière de la liste : elle doit être visible au retour, sous les pastilles
        appli.toucher("ajouter"); appli.ecrire("nom", "Zone d'essai"); appli.ecrire("motdepasse", "tulipe"); appli.toucher("enregistrer"); appli.doigt()
        assertTrue("Zone d'essai" in appli.liste()); assertFalse("Site n° 001" in appli.liste()); assertTrue(appli.la("pastille_CARTE"))
        // en ouvrir une, revenir : la liste n'a pas bougé
        val avant = appli.liste(); appli.toucher(avant[2]); appli.doigt(); appli.retour(); assertEquals(avant, appli.liste())
        appli.toucher("pastille_EMAIL"); assertEquals("Site n° 003", appli.liste().first(), "une autre catégorie se lit depuis son début")
    }

    @Test fun aide() {
        val phrase = "Pour remplir un champ, touchez la clé au-dessus du clavier, puis la fiche."
        ouvrir(); assertFalse(appli.voit(phrase))
        appli.toucher("ajouter_email"); appli.ecrire("nom", "Perso"); appli.ecrire("adresse", "marie@exemple.fr"); appli.toucher("enregistrer")
        assertTrue(appli.voit(phrase)); appli.toucher("Compris"); assertFalse(appli.voit(phrase))
        appli.mourir(); assertFalse(appli.voit(phrase)); assertTrue(appli.voit("Perso"))
    }

    @Test fun fichierIllisible() {
        ouvrir(avant = { Appli.dossier.mkdirs(); File(Appli.dossier, "coffre.json").writeText("abîmé"); Coffre.oublier() })
        assertFalse(appli.la("ajouter_email"), "surtout pas l'air d'un coffre vide"); assertFalse(appli.la("ajouter")); assertTrue(appli.la("reglages"))
    }

    // ----- lire une fiche -----

    @Test fun lireUnMotDePasse() {
        ouvrir(toutes)
        appli.toucher("Banque des Exemples"); assertFalse(appli.voit("Tulipe-42 zkQ!é")); assertFalse(appli.protege)
        appli.doigt()
        assertTrue(appli.voit("Tulipe-42 zkQ!é").not(), "TalkBack ne le lit pas"); assertTrue(appli.la("copier_MOT_DE_PASSE")); assertTrue(appli.voit("marie.exemple"))
        assertTrue(appli.protege); assertTrue(appli.voit("Banque des Exemples"))
        appli.retour(); assertFalse(appli.protege); assertEquals(2, appli.liste().size); assertFalse(appli.la("copier_MOT_DE_PASSE"))
        // sans identifiant, pas de ligne vide
        appli.toucher("Boutique Fictive"); appli.doigt(); assertFalse(appli.la("copier_IDENTIFIANT")); assertTrue(appli.la("copier_MOT_DE_PASSE"))
    }

    @Test fun lireUneCarteEtUnEmail() {
        ouvrir(toutes)
        appli.toucher("pastille_CARTE"); appli.toucher("Carte bleue"); appli.doigt()
        appli.toucher("copier_NUMERO"); assertEquals("4242424242424242", Appli.copie()); appli.toucher("copier_EXPIRATION"); assertEquals("05/31", Appli.copie())
        assertFalse(appli.la("copier_TITULAIRE")); assertTrue(appli.protege); appli.retour()
        appli.toucher("pastille_EMAIL"); appli.toucher("Perso")
        assertTrue(FausseFenetre.ouvertes.isEmpty(), "pas d'empreinte pour un e-mail"); assertTrue(appli.la("copier_EMAIL")); assertFalse(appli.protege)
    }

    @Test fun toucheDeuxFois() {
        ouvrir(toutes)
        appli.toucher("Banque des Exemples", fois = 3); appli.doigt() // vérifie qu'il n'y a qu'une fenêtre
        assertTrue(appli.la("copier_MOT_DE_PASSE")); appli.passer(1_000); assertTrue(FausseFenetre.ouvertes.isEmpty())
        appli.toucher("Retour", fois = 2); assertEquals(2, appli.liste().size); assertFalse(appli.activite.isFinishing)
    }

    @Test fun renoncer() {
        ouvrir(toutes)
        appli.toucher("Banque des Exemples"); val fenetre = appli.fenetre(); appli.passer(2_000)
        fenetre.rappel.onAuthenticationError(BiometricPrompt.BIOMETRIC_ERROR_USER_CANCELED, "x"); appli.attendre()
        assertNull(appli.message); assertEquals(2, appli.liste().size); FausseFenetre.ouvertes.clear()
        appli.toucher("Boutique Fictive"); appli.doigt(); assertTrue(appli.la("copier_MOT_DE_PASSE"), "la demande suivante marche")
    }

    @Test fun laFicheSeReferme() {
        ouvrir(toutes)
        fun lire() { appli.toucher("Banque des Exemples"); appli.doigt(); assertTrue(appli.la("copier_MOT_DE_PASSE")) }
        fun fermee() = !appli.la("copier_MOT_DE_PASSE") && appli.liste().size == 2 && !appli.protege
        // quitter l'appli, ou éteindre l'écran : la liste est déjà en place quand on revient, la fiche ne reparaît pas une image
        lire(); appli.quitter(); assertTrue(fermee()); appli.revenir(); assertTrue(fermee())
        // rotation, mode sombre : elle reste ouverte
        lire(); appli.refaire(); assertTrue(appli.la("copier_MOT_DE_PASSE")); assertTrue(appli.protege)
        // deux minutes sans rien toucher
        appli.passer(100_000); assertFalse(fermee()); appli.effleurer(); appli.passer(100_000); assertFalse(fermee()); appli.passer(25_000); assertTrue(fermee())
        // le téléphone tue l'appli
        lire(); appli.mourir(); assertTrue(fermee())
    }

    @Test fun changeePendantLaLecture() {
        ouvrir(toutes)
        appli.toucher("Banque des Exemples"); appli.doigt()
        appli.coffre.noterUsage(appli.id("Banque des Exemples"), "fr.exemple"); appli.attendre("l'usage") { appli.coffre.fiche(appli.id("Banque des Exemples"))!!.utilisee > 0 }
        appli.attendre(); assertTrue(appli.la("copier_MOT_DE_PASSE"), "le clavier vient de s'en servir : rien n'a changé")
        appli.coffre.enregistrer(appli.cle(), appli.id("Banque des Exemples"), Contenu(Categorie.MOT_DE_PASSE, "Banque des Exemples", mapOf(Partie.MOT_DE_PASSE to "neuf")))
        appli.attendre(); assertFalse(appli.la("copier_MOT_DE_PASSE"), "ce qui s'affichait n'est plus vrai"); assertFalse(appli.protege)
        appli.toucher("Boutique Fictive"); appli.doigt(); appli.coffre.supprimer(appli.id("Boutique Fictive")); appli.attendre()
        assertFalse(appli.la("copier_MOT_DE_PASSE")); assertEquals(listOf("Banque des Exemples"), appli.liste())
        // effacée pendant que la fenêtre d'empreinte est ouverte
        appli.toucher("Banque des Exemples"); appli.fenetre(); appli.coffre.supprimer(appli.id("Banque des Exemples")); appli.doigt()
        assertFalse(appli.la("copier_MOT_DE_PASSE")); assertFalse(appli.protege); assertTrue(appli.la("ajouter"))
    }

    @Test fun ficheAbimee() {
        ouvrir(toutes, avant = {
            val fichier = File(Appli.dossier, "coffre.json"); val texte = fichier.readText()
            fichier.writeText(texte.replace(Regex("\"scelle\":\"(.{20}).{4}"), "\"scelle\":\"$1AAAA")); Coffre.oublier()
        })
        appli.toucher("Banque des Exemples"); appli.doigt()
        assertTrue(appli.voit("Fiche abîmée")); assertNull(appli.message); assertFalse(appli.protege)
        appli.toucher("Garder"); assertEquals(2, appli.liste().size)
        appli.toucher("Banque des Exemples"); appli.doigt(); appli.toucher("confirmer")
        assertEquals(listOf("Boutique Fictive"), appli.liste()); assertFalse(appli.voit("Fiche abîmée"))
    }

    @Test fun supprimer() {
        ouvrir(toutes)
        appli.toucher("Banque des Exemples"); appli.doigt(); appli.toucher("supprimer")
        assertTrue(appli.voit("Supprimer « Banque des Exemples » ?"))
        assertTrue(appli.voit("Cette fiche sera effacée de ce téléphone. Elle ne pourra pas être récupérée, sauf depuis une sauvegarde."))
        appli.toucher("Garder"); assertTrue(appli.la("copier_MOT_DE_PASSE")); assertEquals(4, appli.coffre.fiches.size)
        appli.toucher("supprimer"); appli.toucher("confirmer"); assertEquals(listOf("Boutique Fictive"), appli.liste()); assertEquals(3, appli.coffre.fiches.size); assertFalse(appli.protege)
        // plus de place : la fiche est toujours là, et on le dit
        plusDePlace(); appli.toucher("Boutique Fictive"); appli.doigt(); appli.toucher("supprimer"); appli.toucher("confirmer")
        assertTrue(appli.voit("Fiche non supprimée")); assertTrue(appli.voit(InviteEmpreinte.PLUS_DE_PLACE)); appli.toucher("compris")
        assertEquals(3, appli.coffre.fiches.size); assertTrue(appli.la("copier_MOT_DE_PASSE"))
    }

    // ----- copier -----

    @Test fun copierUnSecret() {
        ouvrir(toutes)
        appli.toucher("Banque des Exemples"); appli.doigt(); appli.toucher("copier_MOT_DE_PASSE")
        val copie = Appli.presse.primaryClip!!
        assertEquals("Tulipe-42 zkQ!é", Appli.copie()); assertEquals("Trousseau", copie.description.label)
        assertTrue(copie.description.extras.getBoolean(ClipDescription.EXTRA_IS_SENSITIVE)); assertTrue(appli.voit("Copié, effacé dans une minute"))
        // on part le coller ailleurs
        appli.quitter(); appli.passer(50_000); assertEquals("Tulipe-42 zkQ!é", Appli.copie()); appli.passer(12_000); assertNull(Appli.copie())
    }

    @Test fun copierPuisCopierAutreChose() {
        ouvrir(toutes)
        appli.toucher("Banque des Exemples"); appli.doigt(); appli.toucher("copier_MOT_DE_PASSE"); appli.passer(30_000)
        // l'identifiant n'a rien de secret : il reste, et l'effacement prévu pour le mot de passe ne le touche pas
        appli.toucher("copier_IDENTIFIANT"); assertTrue(appli.voit("Copié")); assertFalse(appli.voit("Copié, effacé dans une minute"))
        assertNull(Appli.presse.primaryClip!!.description.extras); appli.passer(50_000); assertEquals("marie.exemple", Appli.copie())
        appli.passer(12_000); assertFalse(appli.voit("Copié"))
        // la personne copie autre chose, dans une autre appli
        appli.effleurer(); appli.toucher("copier_MOT_DE_PASSE"); Appli.presse.setPrimaryClip(ClipData.newPlainText("texte", "bonjour"))
        appli.passer(70_000); assertEquals("bonjour", Appli.copie())
        // deux copies à trente secondes d'écart : la minute repart
        appli.effleurer(); appli.toucher("copier_MOT_DE_PASSE"); appli.passer(30_000); appli.toucher("copier_MOT_DE_PASSE"); appli.passer(40_000)
        assertEquals("Tulipe-42 zkQ!é", Appli.copie()); appli.passer(25_000); assertNull(Appli.copie())
    }

    /** Android tue l'appli juste après la copie, puis quelque chose la [relance] : la minute recommence, et le secret part. */
    private fun copierPuisMourir(relance: () -> Unit) {
        ouvrir(toutes)
        appli.toucher("Banque des Exemples"); appli.doigt(); appli.toucher("copier_MOT_DE_PASSE")
        ReflectionHelpers.getStaticField<Handler>(PressePapiers::class.java, "fil").removeCallbacksAndMessages(null)
        ReflectionHelpers.setStaticField(PressePapiers::class.java, "echeance", 0L)
        relance()
        appli.passer(50_000); assertEquals("Tulipe-42 zkQ!é", Appli.copie()); appli.passer(12_000); assertNull(Appli.copie())
    }
    @Test fun copierPuisMourirPuisRouvrir() = copierPuisMourir { appli.mourir(); appli.activite.onWindowFocusChanged(true) }
    @Test fun copierPuisMourirPuisEcrire() = copierPuisMourir { appli.quitter(); (Appli.app as App).onCreate() } // le clavier revient tout seul

    // ----- écrire une fiche -----

    @Test fun nouveauMotDePasse() {
        ouvrir(listOf(carte))
        appli.toucher("pastille_MOT_DE_PASSE"); appli.toucher("ajouter")
        assertTrue(appli.protege); assertEquals("nom", appli.curseur); assertTrue(appli.voit("Par exemple : Banque"))
        appli.toucher("enregistrer")
        assertEquals("Donnez un nom à cette fiche.", appli.erreur("nom")); assertEquals("Écrivez le mot de passe.", appli.erreur("motdepasse")); assertNull(appli.erreur("identifiant"))
        appli.ecrire("nom", "Banque des Exemples"); assertNull(appli.erreur("nom")); appli.toucher("enregistrer"); assertEquals("motdepasse", appli.curseur)
        appli.ecrire("identifiant", "marie.exemple"); appli.ecrire("motdepasse", "Tulipe-42 zkQ!é"); appli.toucher("enregistrer", fois = 3)
        appli.doigt(); appli.passer(1_000)
        assertEquals(listOf("Banque des Exemples"), appli.liste()); assertEquals(2, appli.coffre.fiches.size); assertFalse(appli.protege)
        assertEquals(banque, appli.ouvrir("Banque des Exemples")); assertTrue(FausseFenetre.ouvertes.isEmpty())
    }

    @Test fun nouvelleCarte() {
        ouvrir()
        appli.toucher("ajouter_carte"); assertTrue(appli.protege)
        appli.ecrire("nom", "Carte bleue"); appli.ecrire("numero", "4242 4242 4242 4242"); assertEquals("4242 4242 4242 4242", appli.champ("numero"))
        assertTrue(appli.voit("3 chiffres au dos de la carte")); appli.ecrire("expiration", "13"); assertEquals("01/3", appli.champ("expiration"))
        appli.toucher("enregistrer"); assertEquals("Écrivez la date comme sur la carte : 05/31.", appli.erreur("expiration")); assertEquals("expiration", appli.curseur)
        appli.ecrire("expiration", "5/31"); assertEquals("05/31", appli.champ("expiration")); assertNull(appli.erreur("expiration")); appli.ecrire("cvc", "737")
        appli.toucher("enregistrer"); appli.doigt()
        assertEquals(carte, appli.ouvrir("Carte bleue")); assertTrue(appli.voit("•••• 4242")); assertTrue(appli.voit("Ajouter une carte"))
    }

    @Test fun suivant() {
        ouvrir()
        appli.toucher("ajouter_carte"); assertTrue(appli.clavierOuvert)
        val chemin = generateSequence(appli.curseur) { ici -> appli.valider(ici); appli.curseur.takeIf { it != ici } }.toList()
        assertEquals(listOf("nom", "numero", "expiration", "cvc", "titulaire"), chemin); assertFalse(appli.clavierOuvert, "le dernier ferme le clavier")
    }

    @Test fun numeroDouteux() {
        ouvrir()
        appli.toucher("ajouter_carte"); appli.ecrire("nom", "Carte bleue"); appli.ecrire("numero", "3782 822463 10006"); assertEquals("3782 822463 10006", appli.champ("numero"))
        assertTrue(appli.voit("4 chiffres devant")); appli.toucher("enregistrer")
        assertTrue(appli.voit("Vérifiez le numéro")); assertTrue(appli.voit("Il semble contenir une faute de frappe."))
        appli.toucher("Corriger"); assertEquals("numero", appli.curseur); assertTrue(FausseFenetre.ouvertes.isEmpty())
        appli.toucher("enregistrer"); appli.toucher("confirmer"); appli.doigt(); assertEquals("378282246310006", appli.ouvrir("Carte bleue").parties[Partie.NUMERO])
    }

    @Test fun nouvelEmail() {
        ouvrir(listOf(banque))
        appli.toucher("pastille_EMAIL"); appli.toucher("ajouter"); assertFalse(appli.protege, "rien de secret : la personne peut nous envoyer une capture")
        appli.ecrire("nom", "Perso"); appli.ecrire("adresse", "marie"); appli.toucher("enregistrer"); assertTrue(appli.voit("Vérifiez l'adresse"))
        appli.retour(); assertEquals("adresse", appli.curseur); appli.ecrire("adresse", "marie@exemple.fr"); appli.toucher("enregistrer", fois = 2)
        assertEquals(listOf("Perso"), appli.liste()); assertEquals(2, appli.coffre.fiches.size); assertTrue(FausseFenetre.ouvertes.isEmpty())
        // plus de place : le formulaire reste, avec ce qui était écrit
        plusDePlace(); appli.toucher("ajouter"); appli.ecrire("nom", "Travail"); appli.ecrire("adresse", "travail@exemple.fr"); appli.toucher("enregistrer")
        assertTrue(appli.voit("Fiche non enregistrée")); assertTrue(appli.voit(InviteEmpreinte.PLUS_DE_PLACE)); appli.toucher("compris")
        assertEquals("travail@exemple.fr", appli.champ("adresse")); assertEquals(2, appli.coffre.fiches.size)
    }

    @Test fun plusDePlacePourUnMotDePasse() {
        ouvrir(listOf(banque)); plusDePlace()
        appli.toucher("ajouter"); appli.ecrire("nom", "Boutique Fictive"); appli.ecrire("motdepasse", "Mimosa_2027"); appli.toucher("enregistrer"); appli.doigt()
        assertEquals(InviteEmpreinte.PLUS_DE_PLACE, appli.message); appli.lireOk()
        assertEquals("Mimosa_2027", appli.champ("motdepasse")); deLaPlace(); appli.toucher("enregistrer"); appli.doigt(); assertEquals(boutique, appli.ouvrir("Boutique Fictive"))
    }

    private val encombre get() = File(Appli.dossier, "coffre.json.neuf")
    /** Un dossier à la place du fichier provisoire : l'écriture échoue, comme sur un téléphone plein. */
    private fun plusDePlace() { assertTrue(File(encombre, "plein").mkdirs()) }
    private fun deLaPlace() { assertTrue(encombre.deleteRecursively()) }

    @Test fun uneSeuleEmpreintePourLireEtModifier() {
        ouvrir(toutes)
        appli.toucher("Banque des Exemples"); appli.doigt()
        val cle = cleGardee(); assertNotNull(cle); assertTrue(cle.any { it != 0.toByte() })
        appli.toucher("modifier"); assertTrue(appli.voit("Modifier")); assertNull(appli.curseur, "rien à remplir : pas de clavier devant la fiche"); assertTrue(appli.protege)
        assertEquals("Tulipe-42 zkQ!é", appli.champ("motdepasse")); appli.ecrire("motdepasse", "Jonquille 9"); appli.toucher("enregistrer", fois = 2)
        assertTrue(FausseFenetre.ouvertes.isEmpty()); assertContentEquals(ByteArray(32), cle, "la clé est effacée"); assertNull(cleGardee())
        assertEquals(listOf("Banque des Exemples", "Boutique Fictive"), appli.liste()); assertFalse(appli.protege); assertEquals(4, appli.coffre.fiches.size)
        assertEquals(mapOf(Partie.IDENTIFIANT to "marie.exemple", Partie.MOT_DE_PASSE to "Jonquille 9"), appli.ouvrir("Banque des Exemples").parties)
    }

    /** La copie de la clé que garde la session. */
    private fun cleGardee(): ByteArray? {
        return Session::class.java.getDeclaredField("cle").apply { isAccessible = true }.get(appli.session) as ByteArray?
    }

    @Test fun modifierPuisRevenirSansEnregistrer() {
        ouvrir(toutes)
        appli.toucher("Banque des Exemples"); appli.doigt(); appli.toucher("modifier")
        appli.retour(); assertTrue(appli.la("copier_MOT_DE_PASSE"), "rien n'a changé : pas de question"); appli.toucher("modifier")
        appli.ecrire("nom", "Autre nom"); appli.toucher("Retour")
        assertTrue(appli.voit("Abandonner les modifications ?")); assertTrue(appli.voit("Ce que vous avez écrit sera perdu."))
        appli.toucher("Continuer"); assertEquals("Autre nom", appli.champ("nom")); appli.retour(); appli.toucher("confirmer")
        assertTrue(appli.la("copier_MOT_DE_PASSE")); assertTrue(appli.voit("Banque des Exemples")); appli.retour(); assertEquals(2, appli.liste().size)
        assertTrue(FausseFenetre.ouvertes.isEmpty())
    }

    /** La clé est partie entre-temps : on redemande l'empreinte, et le formulaire n'a rien perdu. */
    @Test fun quitterPendantUneModification() {
        ouvrir(toutes)
        appli.toucher("Banque des Exemples"); appli.doigt(); val cle = cleGardee()!!; appli.toucher("modifier"); appli.ecrire("motdepasse", "Jonquille 9")
        appli.quitter(); assertContentEquals(ByteArray(32), cle); appli.revenir()
        assertEquals("Jonquille 9", appli.champ("motdepasse")); appli.toucher("enregistrer"); appli.doigt()
        assertEquals("Jonquille 9", appli.ouvrir("Banque des Exemples").parties[Partie.MOT_DE_PASSE]); assertEquals(4, appli.coffre.fiches.size)
        // la fiche lue sous le formulaire ne revient pas toute seule
        appli.toucher("Banque des Exemples"); appli.doigt(); appli.toucher("modifier"); appli.quitter(); appli.revenir(); appli.retour(); assertEquals(2, appli.liste().size)
        // deux minutes sans rien toucher : pareil
        appli.toucher("Boutique Fictive"); appli.doigt(); appli.toucher("modifier"); appli.ecrire("identifiant", "marie"); appli.passer(130_000)
        assertNull(cleGardee()); assertEquals("marie", appli.champ("identifiant")); appli.toucher("enregistrer"); appli.doigt(); assertEquals("marie", appli.coffre.fiche(appli.id("Boutique Fictive"))!!.visible)
    }

    /** Sur certains Samsung, le code du téléphone s'écrit en plein écran : notre activité est arrêtée pendant la demande. */
    @Test fun codeDuTelephoneEnPleinEcran() {
        ouvrir(toutes)
        appli.toucher("ajouter"); appli.ecrire("nom", "Nouveau"); appli.ecrire("motdepasse", "tulipe"); appli.toucher("enregistrer")
        val fenetre = appli.fenetre(); appli.quitter(); assertFalse(fenetre.signal.isCanceled); fenetre.bonDoigt(); appli.revenir(); FausseFenetre.ouvertes.clear()
        assertTrue("Nouveau" in appli.liste()); assertEquals("tulipe", appli.ouvrir("Nouveau").parties[Partie.MOT_DE_PASSE])
        // pour lire : la fiche s'ouvre avant que notre écran ne soit revenu
        appli.toucher("Banque des Exemples"); val autre = appli.fenetre(); appli.quitter(); autre.bonDoigt(); appli.revenir(); FausseFenetre.ouvertes.clear()
        assertTrue(appli.la("copier_MOT_DE_PASSE")); appli.passer(130_000); assertFalse(appli.la("copier_MOT_DE_PASSE"))
        // et si la personne ne revient pas, elle se referme quand même
        appli.toucher("Banque des Exemples"); val derniere = appli.fenetre(); appli.quitter(); derniere.bonDoigt(); appli.passer(130_000); assertNull(cleGardee()); appli.revenir()
        assertFalse(appli.la("copier_MOT_DE_PASSE"))
    }

    @Test fun formulaireLaisseEnPlan() {
        ouvrir()
        fun commencer() { appli.toucher("ajouter_mot_de_passe"); appli.ecrire("nom", "Banque"); appli.ecrire("motdepasse", "tulipe") }
        commencer(); appli.quitter(); appli.passer(9 * 60_000); appli.revenir(); assertEquals("tulipe", appli.champ("motdepasse"))
        appli.refaire(); assertEquals("tulipe", appli.champ("motdepasse"), "le mode sombre ne compte pas pour un départ")
        appli.quitter(); appli.passer(11 * 60_000); appli.revenir(); assertTrue(appli.la("ajouter_mot_de_passe")); assertFalse(appli.protege)
        // le téléphone dort : ses minuteurs aussi
        commencer(); appli.quitter(); ShadowSystemClock.simulateDeepSleep(Duration.ofMinutes(11)); appli.revenir(); assertTrue(appli.la("ajouter_mot_de_passe"))
        // l'appli est relancée depuis son icône pendant qu'un formulaire est ouvert
        commencer(); appli.pilote.pause().newIntent(appli.activite.intent).resume(); appli.attendre(); assertEquals("tulipe", appli.champ("motdepasse"))
    }

    @Test fun modeSombrePendantLaSaisie() {
        ouvrir()
        appli.toucher("ajouter_carte"); appli.ecrire("nom", "Carte bleue"); appli.ecrire("numero", "4242"); appli.toucher("enregistrer")
        appli.toucher("Corriger"); assertEquals("numero", appli.curseur)
        appli.refaire(); assertEquals("numero", appli.curseur); assertEquals("4242", appli.champ("numero")); assertTrue(appli.protege)
        appli.retour(); appli.refaire(); assertTrue(appli.voit("Abandonner les modifications ?"), "la question reste posée"); appli.toucher("confirmer"); assertTrue(appli.la("ajouter_carte"))
    }

    /** Rien de lisible dans ce qu'Android garde quand il ferme l'appli, et rien qui empêche de repartir. */
    @Test fun rienDansLEtatEnregistre() {
        fun octets(etat: Bundle) = Parcel.obtain().let { p -> etat.writeToParcel(p, 0); p.marshall().also { _ -> p.recycle() } }
        fun ByteArray.contient(texte: String) = listOf(Charsets.UTF_8, Charsets.UTF_16LE).any { jeu -> String(this, Charsets.ISO_8859_1).contains(String(texte.toByteArray(jeu), Charsets.ISO_8859_1)) }
        ouvrir(toutes)
        appli.toucher("ajouter"); appli.ecrire("nom", "Zone d'essai"); appli.ecrire("identifiant", "camille.essai"); appli.ecrire("motdepasse", "Pivoine-7")
        val formulaire = octets(appli.mourir()); assertEquals(2, appli.liste().size)
        for (texte in listOf("Pivoine-7", "camille.essai", "Zone d'essai")) assertFalse(formulaire.contient(texte), texte)
        appli.toucher("Banque des Exemples"); appli.doigt(); val lecture = octets(appli.mourir()); assertEquals(2, appli.liste().size)
        for (texte in listOf("Tulipe-42", "marie.exemple", "Banque des Exemples")) assertFalse(lecture.contient(texte), texte)
        assertTrue(lecture.contient("androidx"), "l'essai regarde au bon endroit")
    }

    @Test fun motDePassePropose() {
        ouvrir()
        appli.toucher("ajouter_mot_de_passe"); appli.ecrire("nom", "Banque"); appli.toucher("proposer")
        val premier = appli.champ("motdepasse"); assertEquals(16, premier.length); assertTrue(appli.voit("16 caractères")); assertNull(appli.curseur); assertFalse(appli.la("proposer"))
        appli.toucher("Un autre"); val deuxieme = appli.champ("motdepasse"); assertTrue(deuxieme.length == 16 && deuxieme != premier)
        appli.regler(24f); assertEquals(24, appli.champ("motdepasse").length); assertTrue(appli.voit("24 caractères"))
        appli.toucher("Symboles"); assertTrue(appli.champ("motdepasse").let { it.length == 24 && it.all(Char::isLetterOrDigit) })
        appli.refaire(); assertTrue(appli.voit("24 caractères")); assertNull(appli.curseur, "le clavier ne revient pas tout seul")
        val choisi = appli.champ("motdepasse"); appli.toucher("enregistrer"); appli.doigt(); assertEquals(choisi, appli.ouvrir("Banque").parties[Partie.MOT_DE_PASSE])
        appli.toucher("Banque"); appli.doigt(); appli.toucher("modifier"); assertTrue(appli.la("proposer")); appli.toucher("proposer"); appli.ecrire("motdepasse", "tulipe"); assertTrue(appli.la("proposer"))
    }

    @Test fun lEcranChangePendantLEmpreinte() {
        ouvrir(toutes)
        val ecran = appli.activite
        appli.toucher("Banque des Exemples"); var fenetre = appli.fenetre()
        appli.tourner(); assertSame(ecran, appli.activite); assertFalse(fenetre.signal.isCanceled, "tourner le téléphone ne ferme pas la fenêtre")
        appli.doigt(); assertTrue(appli.la("copier_MOT_DE_PASSE")); appli.retour()
        // le mode sombre arrive avec le soir : l'écran est refait, la demande est à refaire, rien n'est perdu ni enregistré deux fois
        appli.toucher("ajouter"); appli.ecrire("nom", "Nouveau"); appli.ecrire("motdepasse", "tulipe"); appli.toucher("enregistrer")
        fenetre = appli.fenetre(); appli.refaire(); assertTrue(fenetre.signal.isCanceled); fenetre.bonDoigt(); FausseFenetre.ouvertes.clear(); appli.attendre()
        assertEquals("tulipe", appli.champ("motdepasse")); assertEquals(4, appli.coffre.fiches.size)
        appli.toucher("enregistrer"); appli.doigt(); assertEquals(5, appli.coffre.fiches.size); assertTrue("Nouveau" in appli.liste())
    }

    // ----- la clé du téléphone -----

    @Test fun clePerduePuisACompleter() {
        ouvrir(toutes)
        appli.toucher("ajouter"); appli.ecrire("nom", "Nouveau"); appli.ecrire("motdepasse", "tulipe")
        FauxMagasin.cles.clear(); appli.toucher("enregistrer"); appli.attendre("l'écran de la clé perdue") { appli.voit("Coffre") }
        assertTrue(FausseFenetre.ouvertes.isEmpty()); assertNull(appli.message); assertFalse(appli.protege)
        appli.retour(); assertEquals("tulipe", appli.champ("motdepasse"), "ce qui était écrit attend toujours")
        appli.coffre.abandonnerSecretsPerdus(); appli.toucher("enregistrer"); appli.doigt(); assertTrue("Nouveau" in appli.liste())
        // une fiche à compléter : le formulaire, déjà rempli de ce qui reste
        assertEquals(2, appli.textes().count { it == "À compléter" }); assertFalse(appli.voit("marie.exemple"))
        appli.toucher("Banque des Exemples"); assertTrue(FausseFenetre.ouvertes.isEmpty()); assertTrue(appli.voit("Modifier"))
        assertEquals("marie.exemple", appli.champ("identifiant")); assertEquals("motdepasse", appli.curseur); appli.retour()
        appli.toucher("Banque des Exemples"); appli.ecrire("motdepasse", "Tulipe-42 zkQ!é"); appli.toucher("enregistrer"); appli.doigt()
        assertEquals(banque, appli.ouvrir("Banque des Exemples")); assertEquals(1, appli.textes().count { it == "À compléter" })
        appli.toucher("pastille_CARTE"); appli.toucher("Carte bleue"); assertEquals("numero", appli.curseur); assertTrue(appli.voit("Il se termine par 4242"))
        appli.toucher("supprimer"); appli.toucher("confirmer"); assertTrue(appli.voit("Aucune carte pour l'instant."))
    }

    @Test fun sansCodeDeVerrouillage() {
        ouvrir(avant = { shadowOf(Appli.app.getSystemService(KeyguardManager::class.java)).setIsDeviceSecure(false) })
        appli.toucher("ajouter_mot_de_passe"); appli.ecrire("nom", "Banque"); appli.ecrire("motdepasse", "tulipe"); appli.toucher("enregistrer")
        appli.attendre("l'explication") { appli.message != null }; assertTrue("code de verrouillage" in appli.message!!); appli.lireOk()
        assertEquals("tulipe", appli.champ("motdepasse")); appli.toucher("enregistrer"); appli.attendre("l'explication") { appli.message != null }
    }

    // ----- Android autour -----

    @Test fun horsDuRemplissageAutomatique() {
        ouvrir(toutes); appli.toucher("ajouter")
        fun vues(v: View): List<View> = listOf(v) + if (v is ViewGroup) (0 until v.childCount).flatMap { vues(v.getChildAt(it)) } else emptyList()
        assertTrue(vues(appli.activite.window.decorView).none { it.isImportantForAutofill })
    }
}

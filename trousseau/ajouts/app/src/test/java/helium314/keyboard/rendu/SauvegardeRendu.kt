// SPDX-License-Identifier: GPL-3.0-only
package helium314.keyboard.rendu

import android.app.Activity
import android.content.Intent
import android.content.Intent.FLAG_GRANT_READ_URI_PERMISSION
import android.content.Intent.FLAG_GRANT_WRITE_URI_PERMISSION
import android.net.Uri
import androidx.activity.ComponentActivity
import androidx.compose.ui.platform.ViewRootForTest
import androidx.compose.ui.semantics.AccessibilityAction
import androidx.compose.ui.semantics.SemanticsActions
import androidx.compose.ui.semantics.SemanticsNode
import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.semantics.SemanticsPropertyKey
import androidx.compose.ui.semantics.getAllSemanticsNodes
import androidx.compose.ui.semantics.getOrNull
import androidx.compose.ui.text.AnnotatedString
import androidx.core.view.allViews
import fr.trousseau.clavier.Appli
import fr.trousseau.clavier.Banc
import fr.trousseau.clavier.EcranClePerdue
import fr.trousseau.clavier.EcranSauvegarde
import fr.trousseau.clavier.FauxRangement
import fr.trousseau.clavier.FauxRangement.Conduite
import fr.trousseau.clavier.FichierIllisible
import fr.trousseau.clavier.Fiches
import fr.trousseau.clavier.GardienDEssai
import fr.trousseau.clavier.Licences
import fr.trousseau.clavier.Page
import fr.trousseau.clavier.Reglages
import fr.trousseau.clavier.ThemeTrousseau
import fr.trousseau.coffre.AncienFichier
import fr.trousseau.coffre.Coffre
import fr.trousseau.coffre.Contenu
import fr.trousseau.coffre.DerivationPressee
import fr.trousseau.coffre.FauxMagasin
import fr.trousseau.coffre.UnePage
import fr.trousseau.coffre.vieillirLaSauvegarde
import org.junit.After
import org.junit.Before
import org.junit.Test
import org.robolectric.RuntimeEnvironment
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config
import org.robolectric.shadows.ShadowChoreographer
import java.io.File
import java.time.Duration

/** Réglages, sauvegarde, clé perdue et fichier illisible, à chaque étape. Valeurs inventées. */
class SauvegardeRendu : Rendu() {
    private lateinit var activite: ComponentActivity
    private lateinit var gardien: GardienDEssai
    private lateinit var coffre: Coffre

    @Before fun preparer() {
        DerivationPressee.installer()
        // Une image toutes les 16 ms, comme sur un téléphone. Sinon une animation se joue d'un coup, sans que la page soit
        // reposée entre deux images : le défilement vers le champ, clavier ouvert, va jusqu'en bas et le cache.
        ShadowChoreographer.setPaused(true)
        ShadowChoreographer.setFrameDelay(Duration.ofMillis(16))
    }
    @After fun ranger() { Banc.ranger(); DerivationPressee.retirer() }

    private fun Scene.telephone(fiches: List<Contenu> = Fiches.toutes) {
        FauxRangement.installer(File(RuntimeEnvironment.getApplication().cacheDir, "rangement"), FauxRangement.GOOGLE_DRIVE)
        coffre = Appli.telephone(fiches)
        gardien = GardienDEssai(coffre)
    }
    private fun Scene.sauvegarde(fiches: List<Contenu> = Fiches.toutes) {
        telephone(fiches)
        activite = compose { ThemeTrousseau(nuit) { EcranSauvegarde(coffre, gardien) {} } }
    }

    private fun Scene.choisir(adresse: Uri?) {
        val demande = shadowOf(activite).nextStartedActivityForResult.intent
        shadowOf(activite).receiveResult(demande, if (adresse != null) Activity.RESULT_OK else Activity.RESULT_CANCELED, adresse?.let { Intent().setData(it) })
        patienter()
    }
    private fun fenetreDeFichiers() = shadowOf(activite).peekNextStartedActivityForResult() != null
    private fun Scene.attendreTexte(debut: String) = attendre("« $debut »") { patienter(50); textes().any { it.replace('\u00A0', ' ').startsWith(debut) } }

    private fun noeuds() = Photographe.fenetres().flatMap { it.allViews }.filterIsInstance<ViewRootForTest>().flatMap { it.semanticsOwner.getAllSemanticsNodes(mergingEnabled = false) }
    private fun <T : Function<Boolean>> SemanticsNode.action(cle: SemanticsPropertyKey<AccessibilityAction<T>>): T? = config.getOrNull(cle)?.action
    private fun voit(repere: String) = noeuds().find { it.config.getOrNull(SemanticsProperties.TestTag) == repere }
    private fun la(repere: String) = checkNotNull(voit(repere)) { "« $repere » n'est pas à l'écran" }

    /**
     * Sans ouvrir le clavier, qui resterait dessiné par-dessus la suite. De plus, Robolectric donne à son service le thème de
     * l'application : une fois créé, les petites fenêtres n'assombrissent plus ce qu'il y a derrière.
     */
    private fun Scene.ecrire(repere: String, texte: String) {
        la(repere).action(SemanticsActions.SetText)!!(AnnotatedString(texte))
        patienter(100)
    }
    /** Par son repère : son texte peut être aussi celui d'un titre. */
    private fun Scene.appuyer(repere: String) {
        la(repere).let { n -> n.action(SemanticsActions.OnClick) ?: n.children.firstNotNullOf { it.action(SemanticsActions.OnClick) } }()
        patienter()
    }
    private fun Scene.enBas() {
        noeuds().firstNotNullOfOrNull { it.action(SemanticsActions.ScrollBy) }?.invoke(0f, 100_000f)
        patienter()
    }

    private fun Scene.remplir(question: String = UnePage.QUESTION, reponse: String = UnePage.REPONSE, motDePasse: String = UnePage.MOT_DE_PASSE) {
        ecrire("question", question); ecrire("reponse", reponse); ecrire("mot_de_passe", motDePasse)
    }
    private fun Scene.jusquAuChoixDeLEndroit() {
        appuyer("activer"); remplir(); appuyer("continuer")
        gardien.demandes.last().oui()
        attendreTexte("Dans Google Drive")
        appuyer("endroit")
    }
    private fun Scene.activer(nom: String = NOM): Uri {
        jusquAuChoixDeLEndroit()
        return FauxRangement.fichier(nom).also { choisir(it); attendreTexte("Sauvegarde activée.") }
    }
    private fun Scene.jusquALaQuestion(fichier: ByteArray = DAILLEURS) {
        appuyer("restaurer")
        choisir(FauxRangement.fichier("ailleurs.html", fichier))
        attendre("la question") { patienter(50); voit("continuer") != null }
    }
    private fun Scene.repondre(motDePasse: String = UnePage.MOT_DE_PASSE) {
        ecrire("reponse", UnePage.REPONSE); ecrire("mot_de_passe", motDePasse); appuyer("continuer")
    }
    private fun Scene.changerLeCoffre() { coffre.supprimer(coffre.fiches.first().id); coffre.sauvegarde.mettreAJour(); patienter() }
    private fun Scene.perdreLeDroit(adresse: Uri) {
        app.contentResolver.releasePersistableUriPermission(adresse, FLAG_GRANT_READ_URI_PERMISSION or FLAG_GRANT_WRITE_URI_PERMISSION)
        changerLeCoffre()
    }
    /** Deux jours plus tôt, le coffre a changé et le fichier n'a pas suivi. */
    private fun Scene.enRetard(conduite: Conduite) {
        telephone()
        coffre.sauvegarde.ranger(FauxRangement.fichier(NOM), coffre.preparerSauvegarde(Appli.cle(coffre), UnePage.QUESTION, UnePage.REPONSE, UnePage.MOT_DE_PASSE), false)
        FauxRangement.conduite = conduite
        coffre.supprimer(coffre.fiches.first().id)
        if (conduite != Conduite.NORMALE) coffre.sauvegarde.mettreAJour()
        attendre("le retard noté") { patienter(50); (coffre.sauvegarde.etat.value?.depuis ?: 0L) > 0 }
        vieillirLaSauvegarde(Appli.dossier, 2)
        Coffre.oublier(); coffre = Coffre.de(app).also { it.charger() }; gardien = GardienDEssai(coffre)
    }

    // ----- activer -----

    @Test fun choix() = capture("sauvegarde-1-choix") { sauvegarde() }
    @Test fun choixCoffreVide() = capture("sauvegarde-1-choix-coffre-vide") { sauvegarde(emptyList()) }

    @Test fun question() = capture("sauvegarde-2-question") {
        sauvegarde()
        appuyer("activer")
        val clavier = ouvrirClavier()
        photo("vide")
        clavier.taper("Mon premier chat ?")
        ecrire("reponse", "zo"); ecrire("mot_de_passe", "trop court")
        appuyer("continuer")
        photo("trop-court")
        remplir()
        photo("ecrite")
        check(clavier.motsAppris.none { it in UnePage.REPONSE || it in UnePage.MOT_DE_PASSE }) { "le clavier a appris ${clavier.motsAppris}" }
    }
    @Test fun questionSansClavier() = capture("sauvegarde-2-question-sans-clavier") {
        sauvegarde()
        appuyer("activer"); remplir()
        photo()
        enBas()
        photo("bas")
    }

    @Test fun activee() = capture("sauvegarde-3-activee") {
        sauvegarde()
        jusquAuChoixDeLEndroit()
        photo("endroit")
        choisir(FauxRangement.fichier(NOM))
        attendreTexte("Sauvegarde activée.")
        photo()
        appuyer("compris")
        photo("puis")
    }
    @Test fun nonEnregistree() = capture("sauvegarde-3-non-enregistree") {
        sauvegarde()
        jusquAuChoixDeLEndroit()
        FauxRangement.conduite = Conduite.REFUSE
        choisir(FauxRangement.fichier(NOM))
        attendreTexte("Sauvegarde non enregistrée.")
        photo()
        toucher("Choisir un endroit")
        choisir(Uri.parse("content://com.android.providers.downloads.documents/document/12"))
        attendreTexte("Pas sur ce téléphone.")
        photo("sur-le-telephone")
        FauxRangement.conduite = Conduite.NORMALE
        toucher("Choisir un endroit")
        choisir(FauxRangement.fichier(NOM, DAILLEURS))
        attendreTexte("Une sauvegarde est déjà là.")
        photo("deja-la")
    }
    @Test fun enregistrementLent() = capture("sauvegarde-3-lente") {
        sauvegarde()
        jusquAuChoixDeLEndroit()
        FauxRangement.conduite = Conduite.LENT
        choisir(FauxRangement.fichier(NOM))
        photo()
        attendreTexte("Sauvegarde activée.")
    }

    // ----- la suivre -----

    @Test fun enAttente() = capture("sauvegarde-4-en-attente") {
        sauvegarde(); activer(); appuyer("compris")
        coffre.supprimer(coffre.fiches.first().id)
        attendreTexte("Mise à jour en attente")
        photo()
        FauxRangement.conduite = Conduite.HORS_LIGNE
        coffre.sauvegarde.mettreAJour(); patienter()
        photo("sans-reseau")
    }
    @Test fun perdue() = capture("sauvegarde-4-perdue") {
        sauvegarde()
        val adresse = activer()
        appuyer("compris")
        perdreLeDroit(adresse)
        photo()
        appuyer("arreter")
        photo("arreter")
        toucher("Annuler")
        appuyer("retrouver"); choisir(Uri.parse("content://com.android.providers.downloads.documents/document/12"))
        attendreTexte("Pas cette copie.")
        photo("copie-du-telephone")
        toucher("Annuler")
        appuyer("endroit"); appuyer("endroit"); choisir(FauxRangement.fichier("b.html"))
        attendreTexte("Sauvegarde activée.")
        photo("puis-ailleurs")
    }
    @Test fun enRetard() = capture("sauvegarde-4-en-retard") {
        enRetard(Conduite.NORMALE)
        activite = compose { ThemeTrousseau(nuit) { EcranSauvegarde(coffre, gardien) {} } }
    }
    @Test fun sansReponseDepuisLongtemps() = capture("sauvegarde-4-sans-reponse") {
        enRetard(Conduite.HORS_LIGNE)
        activite = compose { ThemeTrousseau(nuit) { EcranSauvegarde(coffre, gardien) {} } }
    }
    @Test fun prise() = capture("sauvegarde-4-prise") {
        sauvegarde(); activer(); appuyer("compris")
        FauxRangement.fichier(NOM, DAILLEURS)
        changerLeCoffre()
    }
    @Test fun gardee() = capture("sauvegarde-4-gardee") {
        sauvegarde(); activer(); appuyer("compris")
        FauxMagasin.cles.clear(); coffre.abandonnerSecretsPerdus()
        patienter()
        photo()
        jusquAuChoixDeLEndroit(); choisir(FauxRangement.fichier("b.html"))
        attendreTexte("Sauvegarde activée.")
        photo("puis-une-nouvelle")
    }
    @Test fun changer() = capture("sauvegarde-5-changer") {
        sauvegarde(); activer(); appuyer("compris"); appuyer("changer")
        photo()
        ecrire("reponse", UnePage.REPONSE); ecrire("mot_de_passe", "encore quatre autres mots"); appuyer("continuer")
        gardien.demandes.last().oui()
        attendreTexte("Sauvegarde changée.")
        photo("changee")
        appuyer("compris"); appuyer("changer"); remplir()
        FauxRangement.conduite = Conduite.LENT
        appuyer("continuer"); gardien.demandes.last().oui()
        activite.onBackPressedDispatcher.onBackPressed(); patienter()
        photo("interrompue")
    }

    // ----- restaurer -----

    @Test fun restaurer() = capture("restaurer-1-question") {
        sauvegarde(emptyList())
        jusquALaQuestion()
        val clavier = ouvrirClavier(attendreDictionnaires = false)
        photo()
        clavier.taper("Mamie Coeur d'été")
        ecrire("mot_de_passe", "un autre mot de passe"); appuyer("continuer")
        attendreTexte("La réponse ou le mot de passe")
        photo("mauvaise")
    }
    @Test fun restaurerAttente() = capture("restaurer-2-attente") {
        sauvegarde(emptyList())
        jusquALaQuestion(DAILLEURS.decodeToString().replace("\"iter\":100000", "\"iter\":9000000").toByteArray()) // bien plus long
        repondre()
        photo()
        attendreTexte("La réponse ou le mot de passe")
    }
    @Test fun restaurerSansEmpreinte() = capture("restaurer-3-sans-empreinte") {
        sauvegarde(emptyList())
        jusquALaQuestion(); repondre()
        attendre("l'empreinte") { patienter(50); gardien.demandes.isNotEmpty() }
        gardien.demandes.last().non()
        photo()
        appuyer("continuer")
        attendre("l'empreinte") { patienter(50); gardien.demandes.size == 2 }
        gardien.demandes.last().oui()
        attendreTexte("Sauvegarde restaurée.")
        photo("restauree")
    }
    @Test fun mauvaisFichier() = capture("restaurer-1-mauvais-fichier") {
        sauvegarde(emptyList())
        appuyer("restaurer")
        choisir(FauxRangement.fichier("photo.jpg", "une image".toByteArray()))
        attendreTexte("Fichier non reconnu.")
        photo()
        toucher("Choisir un autre fichier")
        FauxRangement.conduite = Conduite.NE_REND_RIEN
        choisir(FauxRangement.fichier("photo.jpg"))
        attendreTexte("Fichier illisible.")
        photo("illisible")
    }
    @Test fun ancienneSauvegarde() = capture("restaurer-1-ancienne") {
        sauvegarde(emptyList())
        jusquALaQuestion(DAVANT)
        photo()
        appuyer("continuer")
        photo("vide")
    }
    @Test fun ancienCoffre() = capture("restaurer-1-ancien-coffre") {
        sauvegarde(emptyList())
        jusquALaQuestion(DAVANT.decodeToString().replace(Regex(",\"format\":\"[a-z]+\""), "").toByteArray())
    }

    // ----- clé perdue, fichier illisible -----

    @Test fun clePerdue() = capture("cle-perdue") {
        telephone()
        FauxMagasin.cles.clear()
        compose { ThemeTrousseau(nuit) { EcranClePerdue(coffre, {}) {} } }
        attendre("le texte") { patienter(50); textes().size > 3 }
        photo()
        toucher("Les saisir de nouveau")
        photo("confirmer")
    }

    @Test fun illisible() = capture("fichier-illisible") {
        telephone(emptyList())
        compose { ThemeTrousseau(nuit) { Page("Trousseau", defile = true) { FichierIllisible(coffre) } } }
        photo()
        toucher("Repartir d'un coffre vide")
        photo("confirmer")
    }

    // ----- réglages, licences -----

    @Test fun reglages() = capture("reglages") {
        telephone()
        compose { ThemeTrousseau(nuit) { Reglages({}) {} } }
    }
    @Test fun reglagesSauvegardeArretee() = capture("reglages-sauvegarde-arretee") {
        sauvegarde(); activer()
        FauxRangement.fichier(NOM, DAILLEURS)
        changerLeCoffre()
        compose { ThemeTrousseau(nuit) { Reglages({}) {} } }
    }

    @Test fun licences() = capture("licences") {
        compose { ThemeTrousseau(nuit) { Licences {} } }
        photo()
        toucher("Lire la licence")
        photo("texte")
    }

    // ----- petits écrans, grands caractères, téléphone couché -----

    @Test @Config(qualifiers = "+w320dp-h568dp", fontScale = 2f) fun petitEcranTresGrandsCaracteres() = partout("petit")
    @Test @Config(fontScale = 1.5f) fun grandsCaracteres() = partout("grand")
    @Test @Config(qualifiers = "+w780dp-h360dp-land") fun couche() = partout("couche")

    private fun partout(ou: String) {
        capture("$ou-1-choix") {
            sauvegarde()
            photo()
            enBas()
            photo("bas")
        }
        capture("$ou-2-question") {
            sauvegarde()
            appuyer("activer")
            photo("sans-clavier")
            enBas()
            photo("sans-clavier-bas")
            ouvrirClavier(attendreDictionnaires = false).taper("Mon premier chat")
            photo()
            ecrire("reponse", "zoe"); ecrire("mot_de_passe", "trop court"); appuyer("continuer")
            photo("trop-court")
        }
        capture("$ou-3-endroit") {
            sauvegarde()
            jusquAuChoixDeLEndroit()
            photo()
            enBas()
            photo("bas")
            choisir(FauxRangement.fichier(NOM))
            attendreTexte("Sauvegarde activée.")
            photo("puis-activee")
            appuyer("compris")
            photo("puis-a-jour")
            enBas()
            photo("puis-a-jour-bas")
        }
        capture("$ou-4-restaurer") {
            sauvegarde(emptyList())
            jusquALaQuestion()
            photo()
            repondre()
            attendre("l'empreinte") { patienter(50); gardien.demandes.isNotEmpty() }
            gardien.demandes.last().non()
            photo("sans-empreinte")
            appuyer("continuer")
            attendre("l'empreinte") { patienter(50); gardien.demandes.size == 2 }
            gardien.demandes.last().oui()
            attendreTexte("Sauvegarde restaurée.")
            photo("restauree")
        }
        capture("$ou-5-cle-perdue") {
            telephone()
            FauxMagasin.cles.clear()
            compose { ThemeTrousseau(nuit) { EcranClePerdue(coffre, {}) {} } }
            attendre("le texte") { patienter(50); textes().size > 3 }
            photo()
            enBas()
            photo("bas")
            toucher("Les saisir de nouveau")
            photo("confirmer")
        }
        capture("$ou-6-illisible") {
            telephone(emptyList())
            compose { ThemeTrousseau(nuit) { Page("Trousseau", defile = true) { FichierIllisible(coffre) } } }
        }
        capture("$ou-7-reglages") {
            telephone()
            compose { ThemeTrousseau(nuit) { Reglages({}) {} } }
        }
        capture("$ou-8-licences") { compose { ThemeTrousseau(nuit) { Licences {} } } }
    }

    private companion object {
        const val NOM = "Sauvegarde Trousseau.html"
        val DAILLEURS by lazy { UnePage.faire(Fiches.toutes) }
        val DAVANT by lazy { AncienFichier.chiffrer(Fiches.toutes, "quatre mots pour ouvrir") }
    }
}

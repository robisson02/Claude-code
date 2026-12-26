// SPDX-License-Identifier: GPL-3.0-only
package helium314.keyboard.rendu

import android.app.Activity
import android.content.Intent
import android.net.Uri
import androidx.activity.ComponentActivity
import androidx.compose.ui.platform.ViewRootForTest
import androidx.compose.ui.semantics.AccessibilityAction
import androidx.compose.ui.semantics.SemanticsActions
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
import fr.trousseau.clavier.Memo
import fr.trousseau.clavier.Page
import fr.trousseau.clavier.Reglages
import fr.trousseau.clavier.ThemeTrousseau
import fr.trousseau.coffre.Contenu
import fr.trousseau.coffre.FauxMagasin
import fr.trousseau.coffre.Sauvegarde
import org.junit.After
import org.junit.Before
import org.junit.Test
import org.robolectric.RuntimeEnvironment
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config
import org.robolectric.shadows.ShadowChoreographer
import java.io.File
import java.time.Duration
import java.time.LocalDate
import java.time.ZoneId

/** Réglages, sauvegarde, clé perdue et fichier illisible, à chaque étape. Valeurs inventées. */
class SauvegardeRendu : Rendu() {
    private lateinit var activite: ComponentActivity
    private lateinit var gardien: GardienDEssai

    @Before fun preparer() {
        FauxRangement.installer(File(RuntimeEnvironment.getApplication().cacheDir, "rangement"))
        // Une image toutes les 16 ms, comme sur un téléphone. Sinon une animation se joue d'un coup, sans que la page soit
        // reposée entre deux images : le défilement vers le champ, clavier ouvert, va jusqu'en bas et le cache.
        ShadowChoreographer.setPaused(true)
        ShadowChoreographer.setFrameDelay(Duration.ofMillis(16))
    }
    @After fun ranger() = Banc.ranger()

    private fun Scene.sauvegarde(fiches: List<Contenu> = Fiches.toutes, faiteLe: LocalDate? = null) {
        FauxRangement.conduite = Conduite.NORMALE
        val coffre = Appli.telephone(fiches)
        gardien = GardienDEssai(coffre)
        if (faiteLe != null) Memo(app).derniereSauvegarde = faiteLe.atTime(9, 0).atZone(ZoneId.systemDefault()).toInstant().toEpochMilli()
        activite = compose { ThemeTrousseau(nuit) { EcranSauvegarde(coffre, gardien) {} } }
    }

    private fun Scene.choisir(adresse: Uri?) {
        val demande = shadowOf(activite).nextStartedActivityForResult.intent
        shadowOf(activite).receiveResult(demande, if (adresse != null) Activity.RESULT_OK else Activity.RESULT_CANCELED, adresse?.let { Intent().setData(it) })
        patienter()
    }

    private fun <T : Function<Boolean>> action(cle: SemanticsPropertyKey<AccessibilityAction<T>>): T =
        Photographe.fenetres().flatMap { it.allViews }.filterIsInstance<ViewRootForTest>()
            .flatMap { it.semanticsOwner.getAllSemanticsNodes(mergingEnabled = false) }.firstNotNullOf { it.config.getOrNull(cle)?.action }

    /**
     * Sans ouvrir le clavier, qui resterait dessiné par-dessus la suite. De plus, Robolectric donne à son service le thème de
     * l'application : une fois créé, les petites fenêtres n'assombrissent plus ce qu'il y a derrière.
     */
    private fun Scene.ecrire(texte: String) {
        action(SemanticsActions.SetText)(AnnotatedString(texte))
        patienter()
    }

    private fun Scene.toutEnBas() {
        action(SemanticsActions.ScrollBy)(0f, 100_000f)
        patienter()
    }

    private fun Scene.jusquAuChoixDeLEndroit() {
        toutEnBas()
        toucher("Faire une sauvegarde")
        ecrire(PHRASE)
        toutEnBas()
        toucher("Continuer")
        gardien.demandes.last().oui()
        attendre("la fenêtre de fichiers") { patienter(50); shadowOf(activite).peekNextStartedActivityForResult() != null }
        patienter()
    }

    private fun Scene.jusquALaPhrase(fichier: ByteArray = DU_COFFRE) {
        toucher("Restaurer une sauvegarde")
        choisir(FauxRangement.fichier("s.json", fichier))
        attendre("la phrase demandée") { patienter(50); "Phrase de la sauvegarde" in textes() }
    }

    // ----- faire -----

    @Test fun choix() = capture("sauvegarde-1-choix") { sauvegarde() }
    @Test fun choixDejaFaite() = capture("sauvegarde-1-choix-deja-faite") { sauvegarde(faiteLe = LocalDate.of(2026, 9, 1)) }
    @Test fun choixCoffreVide() = capture("sauvegarde-1-choix-coffre-vide") { sauvegarde(emptyList()) }

    @Test fun phrase() = capture("sauvegarde-2-phrase") {
        sauvegarde()
        toucher("Faire une sauvegarde")
        val clavier = ouvrirClavier()
        photo("vide")
        clavier.taper("quatre mots")
        toucher("Continuer")
        photo("trop-courte")
        clavier.taper(" pour ouvrir ma sauvegarde un jour")
        photo("ecrite")
        check(clavier.motsAppris.isEmpty()) { "le clavier a appris ${clavier.motsAppris}" }
        toucher("Continuer")
        photo()
    }

    @Test fun enregistree() = capture("sauvegarde-3-enregistree") {
        sauvegarde()
        jusquAuChoixDeLEndroit()
        photo("pendant-le-choix")
        choisir(FauxRangement.fichier("t.json"))
        attendre("le message") { patienter(50); "Sauvegarde enregistrée." in textes() }
    }

    @Test fun nonEnregistree() = capture("sauvegarde-3-non-enregistree") {
        sauvegarde()
        jusquAuChoixDeLEndroit()
        FauxRangement.conduite = Conduite.REFUSE
        choisir(FauxRangement.fichier("t.json"))
        attendre("le message") { patienter(50); "Annuler" in textes() }
    }

    @Test fun enregistrementLent() = capture("sauvegarde-3-lente") {
        sauvegarde()
        jusquAuChoixDeLEndroit()
        FauxRangement.conduite = Conduite.LENT
        choisir(FauxRangement.fichier("t.json"))
        photo()
        attendre("la fin") { patienter(50); "Sauvegarde enregistrée." in textes() }
    }

    // ----- restaurer -----

    @Test fun restaurer() = capture("restaurer-1-phrase") {
        sauvegarde(emptyList())
        jusquALaPhrase()
        val clavier = ouvrirClavier(attendreDictionnaires = false)
        photo()
        clavier.taper("une autre phrase")
        toucher("Continuer")
        attendre("la mauvaise phrase") { patienter(50); textes().any { "n'ouvre pas" in it.replace('\u00A0', ' ') } }
        photo("mauvaise")
    }

    @Test fun restaurerAttente() = capture("restaurer-2-attente") {
        sauvegarde(emptyList())
        jusquALaPhrase(DU_COFFRE.decodeToString().replace("600000", "9000000").toByteArray()) // quinze fois plus long
        ouvrirClavier(attendreDictionnaires = false).taper(PHRASE)
        toucher("Continuer")
        photo()
        attendre("la fin") { patienter(50); textes().any { "n'ouvre pas" in it } }
    }

    @Test fun restaurerSansEmpreinte() = capture("restaurer-3-sans-empreinte") {
        sauvegarde(emptyList())
        jusquALaPhrase()
        ecrire(PHRASE)
        toucher("Continuer")
        attendre("l'empreinte") { patienter(50); gardien.demandes.isNotEmpty() }
        gardien.demandes.last().non()
        photo()
        toucher("Continuer")
        attendre("l'empreinte") { patienter(50); gardien.demandes.size == 2 }
        gardien.demandes.last().oui()
        attendre("le résultat") { patienter(50); "Sauvegarde restaurée." in textes() }
        photo("restauree")
    }

    @Test fun mauvaisFichier() = capture("restaurer-1-mauvais-fichier") {
        sauvegarde(emptyList())
        toucher("Restaurer une sauvegarde")
        choisir(FauxRangement.fichier("photo.jpg", "une image".toByteArray()))
        attendre("le message") { patienter(50); "Annuler" in textes() }
        photo()
        toucher("Choisir un autre fichier")
        FauxRangement.conduite = Conduite.NE_REND_RIEN
        choisir(FauxRangement.fichier("photo.jpg"))
        attendre("le message") { patienter(50); "Annuler" in textes() }
        photo("illisible")
    }

    @Test fun ancienCoffre() = capture("restaurer-1-ancien-coffre") {
        sauvegarde(emptyList())
        jusquALaPhrase(DU_COFFRE.decodeToString().replace(Regex(",\"format\":\"[a-z]+\""), "").toByteArray())
    }

    // ----- clé perdue, fichier illisible -----

    @Test fun clePerdue() = capture("cle-perdue") {
        val coffre = Appli.telephone(Fiches.toutes)
        FauxMagasin.cles.clear()
        compose { ThemeTrousseau(nuit) { EcranClePerdue(coffre, {}) {} } }
        attendre("le texte") { patienter(50); textes().size > 3 }
        photo()
        toucher("Les saisir de nouveau")
        photo("confirmer")
    }

    @Test fun illisible() = capture("fichier-illisible") {
        val coffre = Appli.telephone(emptyList())
        compose { ThemeTrousseau(nuit) { Page("Trousseau", defile = true) { FichierIllisible(coffre) } } }
        photo()
        toucher("Repartir d'un coffre vide")
        photo("confirmer")
    }

    // ----- réglages, licences -----

    @Test fun reglages() = capture("reglages") {
        Appli.telephone(Fiches.toutes)
        compose { ThemeTrousseau(nuit) { Reglages({}) {} } }
    }

    @Test fun reglagesDejaFaite() = capture("reglages-deja-faite") {
        Appli.telephone(Fiches.toutes)
        Memo(app).derniereSauvegarde = LocalDate.of(2026, 9, 1).atTime(9, 0).atZone(ZoneId.systemDefault()).toInstant().toEpochMilli()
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
            sauvegarde(faiteLe = LocalDate.of(2026, 9, 1))
            photo()
            toutEnBas()
            photo("bas")
        }
        capture("$ou-2-phrase") {
            sauvegarde()
            toutEnBas()
            toucher("Faire une sauvegarde")
            photo("sans-clavier")
            ouvrirClavier(attendreDictionnaires = false).taper("quatre mots")
            photo()
            toutEnBas()
            toucher("Continuer")
            photo("trop-courte")
        }
        capture("$ou-3-non-enregistree") {
            sauvegarde()
            jusquAuChoixDeLEndroit()
            FauxRangement.conduite = Conduite.REFUSE
            choisir(FauxRangement.fichier("t.json"))
            attendre("le message") { patienter(50); "Annuler" in textes() }
            photo()
            FauxRangement.conduite = Conduite.NORMALE
            toucher("Choisir un endroit")
            choisir(FauxRangement.fichier("t.json"))
            attendre("le message") { patienter(50); "Sauvegarde enregistrée." in textes() }
            photo("puis-enregistree")
        }
        capture("$ou-4-sans-empreinte") {
            sauvegarde(emptyList())
            toutEnBas()
            jusquALaPhrase()
            ouvrirClavier(attendreDictionnaires = false).taper(PHRASE)
            toutEnBas()
            toucher("Continuer")
            attendre("l'empreinte") { patienter(50); gardien.demandes.isNotEmpty() }
            gardien.demandes.last().non()
            photo()
        }
        capture("$ou-5-cle-perdue") {
            val coffre = Appli.telephone(Fiches.toutes)
            FauxMagasin.cles.clear()
            compose { ThemeTrousseau(nuit) { EcranClePerdue(coffre, {}) {} } }
            attendre("le texte") { patienter(50); textes().size > 3 }
            photo()
            toutEnBas()
            photo("bas")
            toucher("Les saisir de nouveau")
            photo("confirmer")
        }
        capture("$ou-6-illisible") {
            val coffre = Appli.telephone(emptyList())
            compose { ThemeTrousseau(nuit) { Page("Trousseau", defile = true) { FichierIllisible(coffre) } } }
        }
        capture("$ou-7-reglages") {
            Appli.telephone(Fiches.toutes)
            Memo(app).derniereSauvegarde = LocalDate.of(2026, 9, 1).atTime(9, 0).atZone(ZoneId.systemDefault()).toInstant().toEpochMilli()
            compose { ThemeTrousseau(nuit) { Reglages({}) {} } }
        }
        capture("$ou-8-licences") { compose { ThemeTrousseau(nuit) { Licences {} } } }
    }

    private companion object {
        const val PHRASE = "quatre mots pour ouvrir"
        val DU_COFFRE by lazy { Sauvegarde.chiffrer(Fiches.toutes, PHRASE) }
    }
}

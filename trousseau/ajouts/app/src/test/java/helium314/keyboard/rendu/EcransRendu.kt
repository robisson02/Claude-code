// SPDX-License-Identifier: GPL-3.0-only
package helium314.keyboard.rendu

import android.os.SystemClock
import android.view.MotionEvent
import androidx.lifecycle.ViewModelProvider
import fr.trousseau.clavier.AccueilActivity
import fr.trousseau.clavier.Appli
import fr.trousseau.clavier.EcranAccueil
import fr.trousseau.clavier.EtatClavier
import fr.trousseau.clavier.FauxRangement
import fr.trousseau.clavier.Gardien
import fr.trousseau.clavier.Ligne
import fr.trousseau.clavier.Memo
import fr.trousseau.clavier.Session
import fr.trousseau.clavier.ThemeTrousseau
import fr.trousseau.coffre.Categorie
import fr.trousseau.coffre.Categorie.CARTE
import fr.trousseau.coffre.Categorie.EMAIL
import fr.trousseau.coffre.Categorie.MOT_DE_PASSE
import fr.trousseau.coffre.Coffre
import fr.trousseau.coffre.Contenu
import fr.trousseau.coffre.FauxMagasin
import fr.trousseau.coffre.Partie
import fr.trousseau.coffre.UnePage
import helium314.keyboard.keyboard.internal.keyboard_parser.floris.KeyCode
import org.junit.Before
import org.junit.Test
import org.robolectric.annotation.Config
import org.robolectric.shadow.api.Shadow
import org.robolectric.shadows.ShadowChoreographer
import org.robolectric.shadows.ShadowLooper
import org.robolectric.shadows.ShadowViewRootImpl
import org.robolectric.util.ReflectionHelpers
import java.io.File
import java.util.concurrent.TimeUnit
import kotlin.test.assertEquals

/** Les écrans du coffre et leurs états, jour et nuit : liste, lecture, formulaire. Fiches inventées. */
class EcransRendu : Rendu() {
    /** Une image à la fois, remise en page comprise. Sinon un défilement animé enchaîne les siennes sans se voir avancer, et va trop loin. */
    @Before fun horloge() = ShadowChoreographer.setPaused(true)

    private fun motDePasse(nom: String, identifiant: String, valeur: String = "Tulipe-42 zkQ!é") =
        Contenu(MOT_DE_PASSE, nom, mapOf(Partie.IDENTIFIANT to identifiant, Partie.MOT_DE_PASSE to valeur).filterValues { it.isNotEmpty() })
    private fun email(nom: String, adresse: String) = Contenu(EMAIL, nom, mapOf(Partie.EMAIL to adresse))
    private val carte = Contenu(CARTE, "Carte bleue",
        mapOf(Partie.NUMERO to "4242424242424242", Partie.EXPIRATION to "05/2031", Partie.CVC to "737", Partie.TITULAIRE to "Marie Exemple"))
    private val banque = motDePasse("Banque des Exemples", "marie.exemple")
    private val perso = email("Perso", "marie@exemple.fr")
    private val quelques = listOf(
        banque, motDePasse("Boutique Fictive", "marie@exemple.fr"), motDePasse("Énergie d'Essai", "00412 7788"), motDePasse("Wi-Fi de la maison", ""),
        carte, Contenu(CARTE, "Carte des vacances", mapOf(Partie.NUMERO to "378282246310005")), perso, email("Travail", "marie.exemple@atelier-fictif.example"))
    private val neuf = quelques + motDePasse("Mutuelle Inventée", "1 85 04 75")

    /** L'appli ouverte sur un coffre qui contient [fiches], comme par son icône. */
    private fun Scene.appli(fiches: List<Contenu> = quelques, aideVue: Boolean = true, avant: (Coffre) -> Unit = {}): Session {
        val coffre = Appli.telephone(fiches)
        Memo(app).aideVue = aideVue
        avant(coffre)
        return ViewModelProvider(activite(AccueilActivity::class.java))[Session::class.java]
    }

    /** Toute demande d'empreinte est acceptée aussitôt. */
    private fun doigt(coffre: Coffre) = object : Gardien {
        override fun demander(titre: String, sousTitre: String?, sinon: () -> Unit, faire: (cleDuCoffre: ByteArray) -> Unit) = faire(Appli.cle(coffre))
    }

    private fun Scene.lire(contenu: Contenu, fiches: List<Contenu> = quelques): Session {
        val session = appli(if (contenu in fiches) fiches else fiches + contenu)
        session.ouvrir(session.coffre.fiches.first { it.nom == contenu.nom }, doigt(session.coffre))
        patienter()
        return session
    }

    private fun Scene.ecrire(categorie: Categorie, fiches: List<Contenu> = quelques): Session {
        val session = appli(fiches)
        session.ajouter(categorie)
        patienter()
        return session
    }

    // ----- l'accueil -----

    @Test fun accueilVide() = capture("accueil-vide") { appli(emptyList()) }

    @Test fun activer() {
        for ((nom, etat) in listOf("accueil-activer" to EtatClavier.A_ACTIVER, "accueil-choisir" to EtatClavier.A_CHOISIR)) capture(nom) {
            val session = Session(app.also { Appli.telephone(if (etat == EtatClavier.A_ACTIVER) emptyList() else quelques) })
            compose { ThemeTrousseau(nuit) { EcranAccueil(session, doigt(session.coffre), etat) } }
        }
    }

    @Test fun liste() = capture("accueil-liste") {
        appli()
        toucher("Cartes"); photo("cartes")
        toucher("E-mails"); photo("emails")
        toucher("Mots de passe")
    }

    @Test fun uneSeuleFiche() = capture("accueil-aide") {
        appli(listOf(banque), aideVue = false)
        photo()
        toucher("Compris"); toucher("Cartes"); photo("puis-categorie-vide")
    }

    @Test fun recherche() = capture("accueil-recherche") {
        val session = appli(neuf)
        photo()
        toucher("Rechercher"); ouvrirClavier().taper("mari"); photo("clavier")
        assertEquals("mari", session.recherche)
    }

    @Test fun rechercheSansResultat() = capture("accueil-recherche-rien") { appli(neuf).recherche = "zèbre" }

    @Test fun aCompleter() = capture("accueil-a-completer") {
        appli { FauxMagasin.cles.clear(); it.abandonnerSecretsPerdus() }
        photo()
        toucher("Banque des Exemples"); photo("formulaire")
        toucher("Retour"); toucher("Cartes"); toucher("Carte bleue"); photo("carte")
    }

    @Test fun sauvegardeArretee() = capture("accueil-sauvegarde-arretee") {
        FauxRangement.installer(File(app.cacheDir, "rangement"))
        appli(neuf, aideVue = false) {
            val preparee = it.preparerSauvegarde(Appli.cle(it), UnePage.QUESTION, UnePage.REPONSE, UnePage.MOT_DE_PASSE)
            it.sauvegarde.ranger(FauxRangement.fichier("s.html"), preparee, false)
            FauxRangement.fichier("s.html", UnePage.faire(listOf(perso))) // un autre téléphone est passé par là
            it.enregistrer(null, null, email("Ajouté depuis", "marie@exemple.fr")); it.sauvegarde.mettreAJour()
        }
    }

    @Test fun troisCents() = capture("accueil-300", listOf(Mode.JOUR)) {
        val session = appli((1..300).map { motDePasse("Site inventé n° %03d".format(it), "marie$it") })
        session.aMontrer = session.coffre.fiches.first { "150" in it.nom }.id
    }

    @Test fun nomsLongs() = capture("accueil-noms-longs", listOf(Mode.JOUR)) {
        appli(listOf(
            motDePasse("Caisse régionale d'assurance des exemples et des essais de la vallée fictive", "marie.exemple.de.la.vallee.fictive@tres-long-domaine-inventé.example"),
            motDePasse("Anticonstitutionnellement-anticonstitutionnellement.example", "marie"), banque))
    }

    // ----- lire -----

    @Test fun lireMotDePasse() = capture("lecture-mot-de-passe") {
        lire(banque)
        photo()
        toucher("Copier le mot de passe"); photo("copie")
        toucher("Supprimer"); photo("supprimer")
    }

    @Test fun lireCarte() = capture("lecture-carte") { lire(carte) }
    @Test fun lireEmail() = capture("lecture-email") { lire(perso) }

    @Test fun lireLong() = capture("lecture-longue", listOf(Mode.JOUR)) {
        lire(motDePasse("Caisse régionale d'assurance des exemples et des essais", "marie.exemple.de.la.vallee.fictive@tres-long-domaine.example",
            "Zq7!mB2&hT9_rL4-kW6?xN8*vP3%cD5=fG1+jS0@yQzXbHmKrTnLwVpFdGcJsYtR"))
    }

    // ----- écrire -----

    @Test fun nouveauMotDePasse() = capture("formulaire-mot-de-passe") {
        ecrire(MOT_DE_PASSE)
        ouvrirClavier(); photo()
        toucher("Enregistrer"); photo("erreurs")
    }

    @Test fun propose() = capture("formulaire-propose") {
        ecrire(MOT_DE_PASSE)
        toucher("Proposer un mot de passe")
    }

    @Test fun nouvelleCarte() = capture("formulaire-carte") {
        ecrire(CARTE)
        photo()
        toucher("Numéro"); ouvrirClavier(); photo("clavier")
    }

    @Test fun numeroDouteux() = capture("formulaire-carte-verifier") {
        val session = ecrire(CARTE)
        session.brouillon!!.apply { ecrire(Ligne.NOM, "Carte bleue"); ecrire(Ligne.NUMERO, "4242424242424241") }
        toucher("Enregistrer")
    }

    @Test fun nouvelEmail() = capture("formulaire-email") { ecrire(EMAIL) }

    @Test fun modifier() = capture("formulaire-modifier") {
        lire(carte)
        toucher("Modifier"); photo()
        toucher("4242 4242 4242 4242"); ouvrirClavier().appuyer(KeyCode.DELETE); photo("clavier")
    }

    @Test fun abandonner() = capture("formulaire-abandonner") {
        ecrire(EMAIL).brouillon!!.ecrire(Ligne.NOM, "Perso")
        toucher("Retour")
    }

    @Test fun plusDePlace() = capture("formulaire-plus-de-place") {
        val session = ecrire(EMAIL)
        session.brouillon!!.apply { ecrire(Ligne.NOM, "Travail"); ecrire(Ligne.ADRESSE, "travail@exemple.fr") }
        File(Appli.dossier, "coffre.json.neuf/plein").mkdirs()
        toucher("Enregistrer")
    }

    /** Un champ d'une carte, écrit avec le vrai clavier : ses chiffres n'arrivent pas comme ses lettres. */
    private fun champ(ligne: Ligne, frappe: ClavierOuvert.(valeur: () -> String) -> Unit) = capture("formulaire-carte-${ligne.repere}") {
        val brouillon = ecrire(CARTE).brouillon!!
        toucher(ligne.titre)
        ouvrirClavier().run {
            // Sans le focus de la fenêtre, Android jette les touches que HeliBoard envoie pour écrire un chiffre.
            Shadow.extract<ShadowViewRootImpl>(ReflectionHelpers.callInstanceMethod(cible, "getViewRootImpl")).callWindowFocusChanged(true)
            frappe { brouillon.valeur(ligne) }
        }
    }

    @Test fun numeroEcrit() = champ(Ligne.NUMERO) { valeur ->
        taper("4242424242424242"); assertEquals("4242424242424242", valeur())
        connexion.setSelection(6, 6) // le doigt au milieu du numéro
        appuyer(KeyCode.DELETE); assertEquals("424244242424242", valeur())
        taper("7"); assertEquals("4242474242424242", valeur())
        connexion.setSelection(0, 16); connexion.commitText("3782 822463 10005", 1) // un collage
        assertEquals("378282246310005", valeur())
    }

    @Test fun dateEcrite() = champ(Ligne.EXPIRATION) { valeur ->
        taper("5/31"); assertEquals("0531", valeur())
        repeat(3) { appuyer(KeyCode.DELETE) }; assertEquals("0", valeur())
        taper("531"); assertEquals("0531", valeur())
        appuyer('\n'.code) // « Suivant » : le champ d'après
    }

    @Test fun codeEcrit() = champ(Ligne.CODE) { valeur -> taper("73713"); assertEquals("7371", valeur()) }
    @Test fun titulaireEcrit() = champ(Ligne.TITULAIRE) { valeur -> taper("marie exemple"); assertEquals("Marie Exemple", valeur()) }

    // ----- très grands caractères, petit écran, téléphone couché -----

    @Test @Config(fontScale = 1.5f) fun caracteres150() = parcours("grand-150")
    @Test @Config(fontScale = 2f) fun caracteres200() = parcours("grand-200")
    @Test @Config(qualifiers = "fr-rFR-w320dp-h568dp-notnight-320dpi") fun petitEcran() = parcours("petit")
    @Test @Config(qualifiers = "fr-rFR-w780dp-h360dp-land-notnight-480dpi") fun couche() = parcours("couche")

    /** Les écrans les plus chargés, en haut puis en bas, et le formulaire avec le clavier ouvert. */
    private fun parcours(nom: String) {
        fun Scene.hautEtBas(suffixe: String) { photo(suffixe); glisser(); photo("$suffixe-bas") }
        capture(nom, listOf(Mode.JOUR)) {
            val session = Session(app.also { Appli.telephone(emptyList()) })
            compose { ThemeTrousseau(nuit) { EcranAccueil(session, doigt(session.coffre), EtatClavier.A_ACTIVER) } }
            hautEtBas("activer")
        }
        capture(nom, listOf(Mode.JOUR)) {
            appli(neuf, aideVue = false); photo("aide")
            toucher("Compris"); hautEtBas("liste")
        }
        capture(nom, listOf(Mode.JOUR)) {
            lire(carte); hautEtBas("lecture")
            toucher("Supprimer"); photo("supprimer")
        }
        capture(nom, listOf(Mode.JOUR)) {
            ecrire(CARTE).brouillon!!.apply { ecrire(Ligne.NOM, "Carte bleue"); ecrire(Ligne.NUMERO, "4242424242424241") }
            glisser(); toucher("Enregistrer"); photo("verifier")
        }
        capture(nom, listOf(Mode.JOUR)) {
            ecrire(MOT_DE_PASSE).brouillon!!.ecrire(Ligne.NOM, "Banque"); glisser()
            toucher("Proposer un mot de passe"); hautEtBas("propose")
        }
        // Le clavier en dernier : Robolectric laisse ensuite son thème à l'appli, et les questions perdent leur voile.
        capture(nom, listOf(Mode.JOUR)) { appli(neuf); toucher("Rechercher"); ouvrirClavier().taper("mari"); photo("recherche") }
        capture(nom, listOf(Mode.JOUR)) {
            ecrire(MOT_DE_PASSE); toucher("Mot de passe"); ouvrirClavier(); hautEtBas("formulaire")
            toucher("Enregistrer"); photo("erreurs")
        }
    }

    /** Fait défiler l'écran de l'appli jusqu'en bas, d'un doigt posé dans sa moitié haute : le clavier peut occuper l'autre. */
    private fun Scene.glisser() {
        val racine = Photographe.fenetres().first()
        val debut = SystemClock.uptimeMillis()
        fun doigt(action: Int, pas: Int) =
            racine.dispatchTouchEvent(MotionEvent.obtain(debut, SystemClock.uptimeMillis(), action, racine.width / 2f, racine.height * (.3f - .1f * pas), 0))
        doigt(MotionEvent.ACTION_DOWN, 0)
        for (pas in 1..20) { ShadowLooper.idleMainLooper(16, TimeUnit.MILLISECONDS); doigt(MotionEvent.ACTION_MOVE, pas) }
        doigt(MotionEvent.ACTION_UP, 20)
        patienter(1_500)
    }
}

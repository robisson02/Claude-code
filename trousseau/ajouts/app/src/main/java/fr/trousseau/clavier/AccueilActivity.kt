// SPDX-License-Identifier: GPL-3.0-only
//
// La seule activité des écrans de Trousseau, ouverte depuis l'icône. Elle montre l'endroit où en est la Session et demande
// l'empreinte quand un écran en a besoin.

package fr.trousseau.clavier

import android.os.Bundle
import android.view.View
import androidx.activity.ComponentActivity
import androidx.activity.compose.BackHandler
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.viewModels
import androidx.compose.runtime.Composable
import androidx.compose.runtime.saveable.rememberSaveableStateHolder
import fr.trousseau.coffre.Demande
import fr.trousseau.coffre.EtatCle
import fr.trousseau.coffre.InviteEmpreinte
import java.util.concurrent.Executors

class AccueilActivity : ComponentActivity(), Gardien {
    private val session by viewModels<Session>()
    private val fond = Executors.newSingleThreadExecutor()
    private var demandeEnCours = false
    private val invite = InviteEmpreinte(this) { demandeEnCours = false }

    override fun onCreate(etat: Bundle?) {
        enableEdgeToEdge()
        super.onCreate(etat)
        // Samsung Pass et Google proposeraient sinon de garder une copie de chaque fiche.
        window.decorView.importantForAutofill = View.IMPORTANT_FOR_AUTOFILL_NO_EXCLUDE_DESCENDANTS
        if (etat?.getBoolean(SAUVEGARDE) == true) session.aller(Lieu.Sauvegarde)
        setContent { ThemeTrousseau { Endroit(session, this) } }
    }

    override fun demander(titre: String, sousTitre: String?, sinon: () -> Unit, faire: (cleDuCoffre: ByteArray) -> Unit) {
        if (demandeEnCours) return sinon() // un bouton touché deux fois
        demandeEnCours = true
        fond.execute {
            val etat = session.coffre.preparerCle(creer = true)
            runOnUiThread {
                if (etat == EtatCle.ClePerdue) {
                    demandeEnCours = false
                    session.aller(Lieu.ClePerdue)
                    sinon()
                } else invite.montrer(Demande(titre, sousTitre, etat, faire, sinon))
            }
        }
    }

    override fun onUserInteraction() {
        super.onUserInteraction()
        session.touche()
    }

    override fun onStart() {
        super.onStart()
        session.revenue()
    }

    override fun onStop() {
        if (!isChangingConfigurations) session.quittee()
        super.onStop()
    }

    /** Android peut fermer l'appli pendant le choix d'un fichier : seule la page « Sauvegarde » sait recevoir la réponse. */
    override fun onSaveInstanceState(etat: Bundle) {
        super.onSaveInstanceState(etat)
        etat.putBoolean(SAUVEGARDE, session.lieu == Lieu.Sauvegarde)
    }

    override fun onWindowFocusChanged(devant: Boolean) {
        super.onWindowFocusChanged(devant)
        if (devant) PressePapiers.effacerSiPerime(this)
    }

    override fun onDestroy() {
        invite.annuler() // pas avant : la page du code du téléphone peut arrêter cet écran pendant la demande
        fond.shutdown()
        super.onDestroy()
    }

    private companion object { const val SAUVEGARDE = "sauvegarde" }
}

@Composable
private fun Endroit(session: Session, gardien: Gardien) {
    val lieu = session.lieu
    val retour = { session.quitter(lieu) }
    val memoire = rememberSaveableStateHolder()
    BackHandler(lieu != Lieu.Accueil, retour)
    when (lieu) {
        Lieu.Accueil -> memoire.SaveableStateProvider("accueil") { EcranAccueil(session, gardien) } // où en était la liste
        is Lieu.Lecture -> session.ouverte?.let { EcranLecture(it, session, retour) }
        is Lieu.Formulaire -> session.brouillon?.let { EcranFormulaire(it, session, gardien, retour) }
        Lieu.Reglages -> Reglages(session::aller, retour)
        Lieu.Sauvegarde -> EcranSauvegarde(session.coffre, gardien, retour)
        Lieu.Licences -> Licences(retour)
        Lieu.ClePerdue -> EcranClePerdue(session.coffre, { session.aller(Lieu.Sauvegarde) }, retour)
    }
    session.echec?.let { Message(it, InviteEmpreinte.PLUS_DE_PLACE) { session.echec = null } }
    session.abimee?.let { fiche ->
        Confirmation(
            "Fiche abîmée", "« ${fiche.nom} » ne peut plus être ouverte. Supprimez-la, puis restaurez une sauvegarde ou écrivez-la de nouveau.",
            "Supprimer", "Garder", fermer = { session.abimee = null },
        ) { session.supprimer(fiche.id) }
    }
}

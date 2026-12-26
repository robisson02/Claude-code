// SPDX-License-Identifier: GPL-3.0-only
package helium314.keyboard.rendu

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import fr.trousseau.clavier.Attente
import fr.trousseau.clavier.BoutonDiscret
import fr.trousseau.clavier.BoutonIcone
import fr.trousseau.clavier.BoutonOr
import fr.trousseau.clavier.BoutonPrincipal
import fr.trousseau.clavier.BoutonSecondaire
import fr.trousseau.clavier.Champ
import fr.trousseau.clavier.Confirmation
import fr.trousseau.clavier.Encart
import fr.trousseau.clavier.Marge
import fr.trousseau.clavier.Page
import fr.trousseau.clavier.Pastilles
import fr.trousseau.clavier.Rangee
import fr.trousseau.clavier.Separateur
import fr.trousseau.clavier.ThemeTrousseau
import fr.trousseau.clavier.chiffresAlignes
import fr.trousseau.coffre.Categorie
import helium314.keyboard.latin.R
import org.junit.Test

/** Les briques des écrans, réunies pour être regardées. Valeurs inventées. */
class ComposantsRendu : Rendu() {
    private val categories = listOf(Categorie.MOT_DE_PASSE to "Mots de passe", Categorie.CARTE to "Cartes", Categorie.EMAIL to "E-mails")

    @Test
    fun liste() = capture("briques-liste") {
        compose {
            ThemeTrousseau(nuit) {
                Page("Trousseau", actions = { BoutonIcone(R.drawable.trousseau_reglages, "Réglages") {} },
                    bas = { BoutonPrincipal("Ajouter un mot de passe") {} }) {
                    Pastilles(categories, Categorie.MOT_DE_PASSE, Modifier.padding(vertical = 12.dp)) {}
                    Column(Modifier.verticalScroll(rememberScrollState())) {
                        for ((nom, detail) in listOf("Banque des Exemples" to "marie.exemple", "Boutique Fictive" to "marie@exemple.fr",
                            "Énergie d'Essai" to "client 00412", "Impôts (exemple)" to "", "Un site au nom vraiment très long pour voir ce qui se passe ici" to "une.adresse.tres.longue.pour.voir@exemple-de-domaine.fr")) {
                            Rangee(nom, detail = detail) {}
                            Separateur()
                        }
                        Rangee("Sauvegarde", detail = "Pas encore activée", icone = R.drawable.trousseau_sauvegarder) {}
                    }
                }
            }
        }
    }

    @Test
    fun formulaire() = capture("briques-formulaire") {
        compose {
            ThemeTrousseau(nuit) {
                Page("Nouvelle carte", retour = {}, bas = { BoutonPrincipal("Enregistrer") {} }) {
                    Column(Modifier.verticalScroll(rememberScrollState()).padding(horizontal = Marge, vertical = 16.dp), Arrangement.spacedBy(10.dp)) {
                        Champ("Nom", "Carte bleue", {})
                        Champ("Numéro", "4242 4242 4242 4241", {}, clavier = KeyboardOptions(keyboardType = KeyboardType.Number),
                            style = MaterialTheme.typography.bodyLarge.chiffresAlignes, erreur = "Vérifiez ce numéro : il semble contenir une faute.")
                        Champ("Expiration", "", {}, aide = "Comme sur la carte : 05/31")
                        Champ("Mot de passe", "Il1O0o-Tulipe", {}, style = MaterialTheme.typography.bodyLarge.copy(fontFamily = FontFamily.Monospace))
                        BoutonSecondaire("Proposer un mot de passe", icone = R.drawable.trousseau_reprendre) {}
                        BoutonDiscret("Supprimer", danger = true) {}
                    }
                }
            }
        }
    }

    @Test
    fun encart() = capture("briques-encart") {
        compose {
            ThemeTrousseau(nuit) {
                Page("Trousseau", actions = { BoutonIcone(R.drawable.trousseau_reglages, "Réglages") {} }) {
                    Column(Modifier.padding(Marge), Arrangement.spacedBy(16.dp)) {
                        Encart("Activer le clavier") {
                            Text("Dans la liste d'Android, allumez Trousseau, puis revenez ici.", style = MaterialTheme.typography.bodyMedium)
                            BoutonOr("Ouvrir la liste des claviers") {}
                        }
                        Attente("Ouverture de la sauvegarde…")
                    }
                    Confirmation("Supprimer « Boutique Fictive » ?", "Cette fiche sera effacée de ce téléphone.", "Supprimer", "Garder", fermer = {}) {}
                }
            }
        }
    }
}

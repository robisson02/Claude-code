// SPDX-License-Identifier: GPL-3.0-only

package fr.trousseau.clavier

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import fr.trousseau.coffre.Coffre
import fr.trousseau.coffre.EtatCle
import fr.trousseau.coffre.InviteEmpreinte
import java.io.IOException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.withContext

/** La clé matérielle a disparu : les secrets ne s'ouvriront plus ici. [fini] : retour à l'accueil. */
@Composable
fun EcranClePerdue(coffre: Coffre, restaurer: () -> Unit, fini: () -> Unit) {
    val portee = rememberCoroutineScope()
    val travail = remember { Travail(portee) }
    var perdue by remember { mutableStateOf(false) }
    var sansSauvegarde by rememberSaveable { mutableStateOf(false) }
    var plusDePlace by remember { mutableStateOf(false) }
    // Au retour d'une restauration, il n'y a plus de clé perdue ni rien à choisir.
    LaunchedEffect(Unit) {
        perdue = withContext(Dispatchers.IO) { coffre.preparerCle(creer = true) } == EtatCle.ClePerdue
        if (!perdue) fini()
    }
    Page("Coffre", fini, defile = true) {
        if (perdue) Column(Modifier.padding(horizontal = Marge, vertical = 20.dp), Arrangement.spacedBy(12.dp)) {
            Paragraphe(
                "Ce téléphone ne peut plus ouvrir le coffre. C'est ce qui arrive quand le verrouillage de l'écran a été retiré, " +
                    "même un court instant."
            )
            Paragraphe(
                "Vos noms, identifiants et e-mails sont toujours là. Les mots de passe et les cartes doivent être restaurés " +
                    "depuis votre sauvegarde, ou saisis de nouveau.",
                Modifier.padding(bottom = 8.dp),
            )
            val libre = travail.attente == null
            BoutonPrincipal("Restaurer une sauvegarde", Modifier.repere("restaurer"), actif = libre, action = restaurer)
            BoutonSecondaire("Les saisir de nouveau", Modifier.fillMaxWidth().repere("ressaisir"), actif = libre) { sansSauvegarde = true }
            travail.attente?.let { Attente(it) }
        }
    }
    if (sansSauvegarde) Confirmation(
        "Continuer sans sauvegarde ?",
        "Les anciens mots de passe et les cartes ne pourront plus être ouverts. Chaque fiche restera dans la liste, à compléter.",
        "Continuer", "Annuler", fermer = { sansSauvegarde = false },
    ) {
        travail.lancer("Un instant…") {
            try {
                withContext(Dispatchers.IO) { coffre.abandonnerSecretsPerdus() }
                fini()
            } catch (e: IOException) {
                plusDePlace = true
            }
        }
    }
    if (plusDePlace) Message("Coffre", InviteEmpreinte.PLUS_DE_PLACE) { plusDePlace = false }
}

/**
 * Le fichier du coffre existe mais ne se lit pas (EtatCoffre.Illisible). Montré à la place de la liste, dans une Page qui
 * défile : il ne défile pas lui-même.
 */
@Composable
fun FichierIllisible(coffre: Coffre) {
    val portee = rememberCoroutineScope()
    val travail = remember { Travail(portee) }
    val libre = travail.attente == null
    var repartir by rememberSaveable { mutableStateOf(false) }
    Column(Modifier.padding(horizontal = Marge, vertical = 20.dp), Arrangement.spacedBy(12.dp)) {
        Paragraphe(
            "Le coffre ne se lit pas. Rien n'a été effacé. Réessayez ; si cela continue, redémarrez le téléphone.",
            Modifier.padding(bottom = 8.dp),
        )
        BoutonPrincipal("Réessayer", Modifier.repere("reessayer"), actif = libre) {
            travail.lancer("Lecture du coffre…") {
                withContext(Dispatchers.IO) { coffre.charger() }
                delay(700) // sans cela, un nouvel échec aurait l'air d'un bouton qui ne marche pas
            }
        }
        BoutonSecondaire("Repartir d'un coffre vide", Modifier.fillMaxWidth().repere("repartir"), actif = libre) { repartir = true }
        travail.attente?.let { Attente(it) }
    }
    if (repartir) Confirmation(
        "Repartir d'un coffre vide ?", "Vos fiches ne seront plus visibles. Vous pourrez ensuite restaurer une sauvegarde.",
        "Continuer", "Annuler", fermer = { repartir = false },
    ) {
        travail.lancer("Un instant…") {
            // un échec laisse tout en place, et le texte dit déjà quoi faire
            withContext(Dispatchers.IO) { try { coffre.mettreDeCoteFichierIllisible() } catch (e: IOException) { } }
        }
    }
}

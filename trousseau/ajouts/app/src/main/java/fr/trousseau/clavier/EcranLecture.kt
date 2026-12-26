// SPDX-License-Identifier: GPL-3.0-only

package fr.trousseau.clavier

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.unit.dp
import fr.trousseau.coffre.Carte
import fr.trousseau.coffre.Categorie
import fr.trousseau.coffre.Partie
import helium314.keyboard.latin.R

/** Une fiche ouverte : tout se lit, tout se copie. */
@Composable
fun EcranLecture(ouverte: Session.Ouverte, session: Session, retour: () -> Unit) {
    val contenu = ouverte.contenu
    if (contenu.categorie != Categorie.EMAIL) SecretALEcran()
    Page(contenu.nom, retour, defile = true) {
        for ((rang, ligne) in Ligne.de(contenu.categorie).filter { it.partie in contenu.parties }.withIndex()) {
            val partie = ligne.partie!!
            val valeur = contenu.parties.getValue(partie).let { if (partie == Partie.EXPIRATION) Carte.expiration(it)?.avecBarre() ?: it else it }
            if (rang > 0) Separateur()
            Valeur(ligne, valeur, session.copiee == partie) { session.copier(partie, valeur) }
        }
        Column(Modifier.padding(horizontal = Marge, vertical = 24.dp), Arrangement.spacedBy(8.dp)) {
            BoutonSecondaire("Modifier", Modifier.fillMaxWidth().repere("modifier"), R.drawable.trousseau_modifier, action = session::modifier)
            Supprimer(contenu.nom) { session.supprimer(ouverte.id) }
        }
    }
}

/** « 05/2031 » : « 05/31 », comme sur la carte. */
private fun String.avecBarre() = take(3) + takeLast(2)

private val CARACTERE = Regex("\\X")

@Composable
private fun Valeur(ligne: Ligne, valeur: String, copiee: Boolean, copier: () -> Unit) {
    val secrete = ligne.partie!!.secrete
    val titre = if (ligne == Ligne.IDENTIFIANT) "Identifiant" else ligne.titre
    Row(
        Modifier.fillMaxWidth().heightIn(min = 72.dp).padding(start = Marge, top = 12.dp, end = 8.dp, bottom = 12.dp),
        Arrangement.spacedBy(8.dp), Alignment.CenterVertically,
    ) {
        Column(Modifier.weight(1f)) {
            Text(
                if (!copiee) titre else if (secrete) "Copié, effacé dans une minute" else "Copié",
                Modifier.semantics { liveRegion = LiveRegionMode.Polite },
                style = MaterialTheme.typography.labelMedium,
                color = if (copiee) MaterialTheme.colorScheme.secondary else MaterialTheme.colorScheme.onSurfaceVariant,
            )
            Text(
                when (ligne) {
                    Ligne.NUMERO -> Carte.grouper(valeur)
                    Ligne.MOT_DE_PASSE -> valeur.replace(CARACTERE, "$0\u200B") // il passe à la ligne n'importe où, pas aux symboles
                    else -> valeur
                },
                // TalkBack ne lit pas un secret à voix haute : la personne n'est peut-être pas seule.
                if (secrete) Modifier.clearAndSetSemantics { contentDescription = "$titre affiché à l'écran" } else Modifier,
                style = ligne.style,
            )
        }
        BoutonIcone(if (copiee) R.drawable.trousseau_fait else R.drawable.trousseau_copier, ligne.copier, Modifier.repere("copier_${ligne.partie}"), copier)
    }
}

/** Un mot de passe se lit lettre à lettre ; les chiffres d'une carte s'alignent. */
internal val Ligne.style: TextStyle
    @Composable get() = MaterialTheme.typography.bodyLarge.let {
        when (partie) {
            Partie.MOT_DE_PASSE -> it.copy(fontFamily = FontFamily.Monospace)
            Partie.NUMERO, Partie.EXPIRATION, Partie.CVC -> it.chiffresAlignes
            else -> it
        }
    }

/** Le bouton et sa question. */
@Composable
internal fun Supprimer(nom: String, faire: () -> Unit) {
    var question by rememberSaveable { mutableStateOf(false) }
    BoutonDiscret("Supprimer", Modifier.fillMaxWidth().repere("supprimer"), danger = true) { question = true }
    if (question) Confirmation(
        "Supprimer « $nom » ?",
        "Cette fiche sera effacée de ce téléphone. Elle ne pourra pas être récupérée, sauf depuis une sauvegarde.",
        "Supprimer", "Garder", fermer = { question = false }, faire = faire,
    )
}

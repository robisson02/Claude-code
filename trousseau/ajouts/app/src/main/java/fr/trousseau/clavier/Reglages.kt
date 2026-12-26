// SPDX-License-Identifier: GPL-3.0-only

package fr.trousseau.clavier

import android.content.Intent
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import fr.trousseau.coffre.Coffre
import helium314.keyboard.latin.BuildConfig
import helium314.keyboard.latin.R
import helium314.keyboard.settings.SettingsActivity

@Composable
fun Reglages(aller: (Lieu) -> Unit, retour: () -> Unit) = Page("Réglages", retour, defile = true) {
    val contexte = LocalContext.current
    Rangee(
        stringResource(R.string.trousseau_reglages_clavier), Modifier.repere("reglages_clavier"),
        detail = "Touches, thème, correction", icone = R.drawable.trousseau_clavier, lignesDuDetail = Int.MAX_VALUE,
    ) { contexte.startActivity(Intent(contexte, SettingsActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP)) }
    Separateur()
    RangeeDeSauvegarde(Coffre.de(contexte)) { aller(Lieu.Sauvegarde) }
    Separateur()
    Rangee(stringResource(R.string.trousseau_licences), Modifier.repere("licences"), icone = R.drawable.trousseau_info) { aller(Lieu.Licences) }
    Separateur()
    Column(Modifier.padding(horizontal = Marge, vertical = 24.dp), Arrangement.spacedBy(12.dp)) {
        for (texte in listOf(
            "Gardez toujours un code sur l'écran de verrouillage : le retirer efface la clé du coffre.",
            "Version ${BuildConfig.VERSION_NAME}",
        )) Paragraphe(texte, style = MaterialTheme.typography.bodySmall, couleur = MaterialTheme.colorScheme.onSurfaceVariant)
    }
}

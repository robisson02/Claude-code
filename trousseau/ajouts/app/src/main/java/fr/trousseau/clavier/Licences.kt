// SPDX-License-Identifier: GPL-3.0-only
//
// Ce que les licences des morceaux réunis dans Trousseau demandent de montrer. Tout est dans l'APK : rien à télécharger.

package fr.trousseau.clavier

import android.content.Context
import androidx.activity.compose.BackHandler
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import helium314.keyboard.latin.R

/** Un morceau d'autrui : ce que c'est, qui l'a fait, sous quelle licence, et le texte à montrer (assets/licences). */
private class Morceau(val quoi: String, val qui: String, val fichier: String)

private val MORCEAUX = listOf(
    Morceau("Trousseau", "Application libre, sous licence GPL 3.0, sans aucune garantie. Elle modifie HeliBoard (décembre 2026). " +
        "Vous pouvez la copier et la modifier aux mêmes conditions. Code source : github.com/robisson02/Claude-code, dossier trousseau.", "gpl-3.0.txt"),
    Morceau("HeliBoard, OpenBoard", "Le clavier dont Trousseau est issu. © leurs contributeurs. GPL 3.0. github.com/HeliBorg/HeliBoard", "gpl-3.0.txt"),
    Morceau("Clavier libre d'Android (AOSP) et ses dictionnaires, bibliothèques AndroidX et Kotlin, Reorderable, ColorPicker",
        "© The Android Open Source Project, JetBrains, Calvin Liang, skydoves. Licence Apache 2.0.", "apache-2.0.txt"),
    Morceau("Dictionnaire français du correcteur", "Dérivé de Lexique 3.83 (Boris New, Christophe Pallier et al., lexique.org), modifié. Licence CC BY-SA 4.0.", "cc-by-sa-4.0.txt"),
    Morceau("Police Young Serif", "© 2023 The Young Serif Project Authors. Licence SIL Open Font 1.1.", "ofl-young-serif.txt"),
    Morceau("Police Plus Jakarta Sans", "© 2020 The Plus Jakarta Sans Project Authors. Licence SIL Open Font 1.1.", "ofl-plus-jakarta-sans.txt"),
    Morceau("Icônes Lucide", "© Lucide Icons and Contributors. Licence ISC.", "lucide.txt"),
    Morceau("Reconnaissance des emojis, saisie bengalie Khipro", "© Mathias Bynens, © 2024 rank_coder. Licence MIT.", "mit.txt"),
)

/** Le texte est découpé à la largeur d'un terminal : on recolle les lignes pleines, l'écran les coupe à sa propre largeur. */
fun texteDeLicence(contexte: Context, fichier: String): String =
    contexte.assets.open("licences/$fichier").bufferedReader().use { it.readText() }.replace(Regex("(?<=[^\\n]{50}[^\\s=>-]) *\n *(?=[^\\s=-])"), " ")

@Composable
fun Licences(retour: () -> Unit) {
    val contexte = LocalContext.current
    var ouvert by rememberSaveable { mutableStateOf<String?>(null) }
    val reculer = { if (ouvert != null) ouvert = null else retour() }
    BackHandler(onBack = reculer)
    Page(stringResource(R.string.trousseau_licences), reculer) {
        val marges = PaddingValues(horizontal = Marge, vertical = 16.dp)
        val fichier = ouvert
        if (fichier == null)
            LazyColumn(contentPadding = marges, verticalArrangement = Arrangement.spacedBy(16.dp)) {
                items(MORCEAUX) { m ->
                    Column {
                        Paragraphe(m.quoi, style = MaterialTheme.typography.titleMedium)
                        Paragraphe(m.qui, couleur = MaterialTheme.colorScheme.onSurfaceVariant)
                        TextButton({ ouvert = m.fichier }, contentPadding = PaddingValues(0.dp)) { Text(stringResource(R.string.trousseau_lire_licence)) }
                    }
                }
            }
        else {
            // la GPL fait 674 lignes (35 ko) : découpée en paragraphes, une liste paresseuse la fait défiler sans à-coup
            val paragraphes = remember(fichier) { texteDeLicence(contexte, fichier).split(Regex("\n\\s*\n")) }
            LazyColumn(contentPadding = marges, verticalArrangement = Arrangement.spacedBy(10.dp)) {
                items(paragraphes) { Text(it.trim('\n'), style = MaterialTheme.typography.bodySmall) }
            }
        }
    }
}

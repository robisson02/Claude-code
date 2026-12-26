// SPDX-License-Identifier: GPL-3.0-only
//
// Thème des écrans de Trousseau, repris du site La Place des Artisans. Les réglages de HeliBoard l'utilisent aussi
// (helium314.keyboard.latin.utils.Theme y renvoie).

package fr.trousseau.clavier

import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Shapes
import androidx.compose.material3.Typography
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.ExperimentalTextApi
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.Font
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontVariation
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.LineBreak
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import helium314.keyboard.latin.R

/** Couleurs du site. Contrastes mesurés (WCAG) : voir les commentaires, 4,5 est le minimum pour du texte courant. */
object Teintes {
    val Papier = Color(0xFFFFFEFA)
    val Creme = Color(0xFFF8F4E8)
    val Creme2 = Color(0xFFF2EDDF)
    val OrClair = Color(0xFFF4ECDC)
    val Or = Color(0xFFC5A572)        // sur nuit : 6,8 ; sur papier : 2,3 → décor seulement, jamais de texte
    val Or2 = Color(0xFFE8DAC0)
    val Ocre = Color(0xFF94763F)      // sur papier : 4,2 → traits, icônes et grands titres
    val OcreTexte = Color(0xFF7A5F2E) // sur papier : 5,9 ; sur crème : 5,5
    val Nuit = Color(0xFF092727)
    val Nuit2 = Color(0xFF103534)     // papier dessus : 13,2
    val Nuit3 = Color(0xFF1F4A47)
    val Encre = Color(0xFF1D2725)     // sur papier : 15,2
    val Encre2 = Color(0xFF46504D)
    val Gris = Color(0xFF6B675E)      // sur papier : 5,6 ; sur crème 2 : 4,8
    val Ligne = Color(0xFFECE6D7)
    val Ligne2 = Color(0xFFE1D9C6)
    val Alerte = Color(0xFFA4402E)    // sur papier : 6,2
    val AlerteNuit = Color(0xFFF2B8AC) // sur nuit : 9,2 (l'alerte du site n'y fait que 2,5)
}

private val CouleursJour = lightColorScheme(
    primary = Teintes.Nuit2, onPrimary = Teintes.Papier,
    primaryContainer = Teintes.OrClair, onPrimaryContainer = Teintes.Nuit2,
    secondary = Teintes.OcreTexte, onSecondary = Teintes.Papier,
    secondaryContainer = Teintes.OrClair, onSecondaryContainer = Teintes.OcreTexte,
    tertiary = Teintes.Nuit3, onTertiary = Teintes.Papier,
    tertiaryContainer = Teintes.Creme2, onTertiaryContainer = Teintes.Nuit3,
    background = Teintes.Papier, onBackground = Teintes.Encre,
    surface = Teintes.Papier, onSurface = Teintes.Encre,
    surfaceVariant = Teintes.Creme2, onSurfaceVariant = Teintes.Encre2,
    surfaceTint = Color.Transparent,
    surfaceContainerLowest = Teintes.Papier, surfaceContainerLow = Teintes.Papier, surfaceContainer = Teintes.Creme,
    surfaceContainerHigh = Teintes.Creme, surfaceContainerHighest = Teintes.Creme2,
    outline = Teintes.Ligne2, outlineVariant = Teintes.Ligne,
    error = Teintes.Alerte, onError = Teintes.Papier,
    errorContainer = Color(0xFFF7E3DE), onErrorContainer = Color(0xFF7A2C1F),
    inverseSurface = Teintes.Nuit2, inverseOnSurface = Teintes.Papier, inversePrimary = Teintes.Or,
)

private val CouleursNuit = darkColorScheme(
    primary = Teintes.Or, onPrimary = Teintes.Nuit,
    primaryContainer = Teintes.Nuit3, onPrimaryContainer = Teintes.Or2,
    secondary = Teintes.Or2, onSecondary = Teintes.Nuit,
    secondaryContainer = Teintes.Nuit3, onSecondaryContainer = Teintes.Or2,
    tertiary = Teintes.Or2, onTertiary = Teintes.Nuit,
    background = Teintes.Nuit, onBackground = Teintes.Papier,
    surface = Teintes.Nuit, onSurface = Teintes.Papier,
    surfaceVariant = Teintes.Nuit3, onSurfaceVariant = Teintes.Ligne2,
    surfaceTint = Color.Transparent,
    surfaceContainerLowest = Teintes.Nuit, surfaceContainerLow = Teintes.Nuit2, surfaceContainer = Teintes.Nuit2,
    surfaceContainerHigh = Teintes.Nuit3, surfaceContainerHighest = Teintes.Nuit3,
    outline = Color(0xFF3A625F), outlineVariant = Teintes.Nuit3,
    error = Teintes.AlerteNuit, onError = Teintes.Nuit,
    errorContainer = Color(0xFF5B251B), onErrorContainer = Teintes.AlerteNuit,
    inverseSurface = Teintes.Papier, inverseOnSurface = Teintes.Encre, inversePrimary = Teintes.Nuit2,
)

/** Rayon unique du site. */
val Rayon = RoundedCornerShape(12.dp)

private val YoungSerif = FontFamily(Font(R.font.young_serif, FontWeight.Normal))

/** Une seule police variable (axe wght de 200 à 800) : chaque graisse demandée est une position sur cet axe. */
@OptIn(ExperimentalTextApi::class)
private fun jakarta(graisse: FontWeight) = Font(
    R.font.plus_jakarta_sans, graisse,
    variationSettings = FontVariation.Settings(FontVariation.weight(graisse.weight)),
)
private val PlusJakartaSans = FontFamily(
    jakarta(FontWeight.Normal), jakarta(FontWeight.Medium), jakarta(FontWeight.SemiBold), jakarta(FontWeight.Bold),
)

private fun titre(taille: Int, interligne: Int) =
    TextStyle(fontFamily = YoungSerif, fontWeight = FontWeight.Normal, fontSize = taille.sp, lineHeight = interligne.sp).equilibre
private fun texte(taille: Int, interligne: Int, graisse: FontWeight = FontWeight.Normal) =
    TextStyle(fontFamily = PlusJakartaSans, fontWeight = graisse, fontSize = taille.sp, lineHeight = interligne.sp)

/** Des lignes de même longueur, jamais un mot seul sur la dernière : pour nos titres, nos boutons et nos phrases. */
val TextStyle.equilibre get() = copy(lineBreak = LineBreak.Heading)

private val Caracteres = Typography(
    displayLarge = titre(44, 52), displayMedium = titre(38, 46), displaySmall = titre(32, 40),
    headlineLarge = titre(30, 38), headlineMedium = titre(26, 34), headlineSmall = titre(22, 30),
    titleLarge = titre(20, 28),
    titleMedium = texte(16, 24, FontWeight.SemiBold), titleSmall = texte(14, 20, FontWeight.SemiBold),
    bodyLarge = texte(16, 24), bodyMedium = texte(15, 22), bodySmall = texte(13, 18),
    labelLarge = texte(15, 20, FontWeight.SemiBold).equilibre, labelMedium = texte(13, 18, FontWeight.SemiBold),
    labelSmall = texte(12, 16, FontWeight.Medium),
)

/** Numéros de carte, dates, codes : chiffres de même largeur (les deux polices ont des chiffres inégaux par défaut). */
val TextStyle.chiffresAlignes get() = copy(fontFeatureSettings = "tnum")

@Composable
fun ThemeTrousseau(sombre: Boolean = isSystemInDarkTheme(), contenu: @Composable () -> Unit) {
    MaterialTheme(
        colorScheme = if (sombre) CouleursNuit else CouleursJour,
        typography = Caracteres,
        shapes = Shapes(Rayon, Rayon, Rayon, Rayon, Rayon),
        content = contenu,
    )
}

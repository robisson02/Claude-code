// SPDX-License-Identifier: GPL-3.0-only
//
// Les briques communes des écrans de Trousseau : même en-tête, mêmes boutons, mêmes lignes et mêmes champs partout.
// Le dessin vient du site La Place des Artisans : titres en Young Serif, filet doré, vert nuit, peu de traits.

package fr.trousseau.clavier

import android.content.Context
import androidx.annotation.DrawableRes
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.BringIntoViewSpec
import androidx.compose.foundation.gestures.LocalBringIntoViewSpec
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.text.input.TextFieldLineLimits
import androidx.compose.foundation.text.input.TextFieldState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LocalContentColor
import androidx.compose.material3.LocalTextStyle
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.ClipEntry
import androidx.compose.ui.platform.Clipboard
import androidx.compose.ui.platform.LocalClipboard
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalWindowInfo
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.error
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.paneTitle
import androidx.compose.ui.semantics.password
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.testTagsAsResourceId
import androidx.compose.ui.text.TextRange
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.TextFieldValue
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import helium314.keyboard.latin.R

/** Marge de gauche et de droite de tous les écrans. */
val Marge = 20.dp

/**
 * Le cadre d'un écran. [retour] : la flèche ; nul sur l'accueil, dont le titre est plus grand.
 * [contenu] remplit la hauteur et défile lui-même (LazyColumn, ou Column avec verticalScroll), sauf si [defile].
 * [bas] : le bouton principal, toujours visible, clavier ouvert compris. Avec [defile], sur un écran trop bas (téléphone
 * couché, très grands caractères), tout défile ensemble : il ne resterait sinon rien pour le contenu.
 */
@OptIn(ExperimentalFoundationApi::class)
@Composable
fun Page(
    titre: String,
    retour: (() -> Unit)? = null,
    actions: (@Composable RowScope.() -> Unit)? = null,
    bas: (@Composable ColumnScope.() -> Unit)? = null,
    defile: Boolean = false,
    contenu: @Composable ColumnScope.() -> Unit,
) {
    val basse = with(LocalDensity.current) { LocalWindowInfo.current.containerSize.height.toDp() < 400.dp + 200.dp * fontScale }
    val defilement = rememberScrollState()
    val marge = with(LocalDensity.current) { (12.dp * fontScale).toPx() }
    fun Modifier.defilerSi(oui: Boolean) = if (oui) verticalScroll(defilement) else this
    Surface(
        Modifier.fillMaxSize().semantics { testTagsAsResourceId = true; paneTitle = titre },
        color = MaterialTheme.colorScheme.background,
    ) {
        CompositionLocalProvider(LocalBringIntoViewSpec provides remember(marge) { AvecMarge(marge) }) {
            Column(Modifier.safeDrawingPadding().defilerSi(defile && basse)) {
                Row(
                    Modifier.fillMaxWidth().heightIn(min = 64.dp)
                        .padding(start = if (retour == null) Marge else 6.dp, end = if (actions == null) Marge else 8.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    if (retour != null) BoutonIcone(R.drawable.trousseau_retour, stringResource(R.string.trousseau_retour), action = retour)
                    Text(
                        titre.insecable(), Modifier.weight(1f).padding(vertical = 8.dp).semantics { heading() },
                        style = if (retour == null) MaterialTheme.typography.headlineLarge else MaterialTheme.typography.headlineSmall,
                        maxLines = 3, overflow = TextOverflow.Ellipsis,
                    )
                    actions?.invoke(this)
                }
                HorizontalDivider(Modifier.padding(horizontal = Marge), color = Teintes.Or)
                Column((if (defile && basse) Modifier else Modifier.weight(1f)).fillMaxWidth().defilerSi(defile && !basse), content = contenu)
                if (bas != null)
                    Column(Modifier.padding(horizontal = Marge, vertical = 12.dp), verticalArrangement = Arrangement.spacedBy(8.dp), content = bas)
            }
        }
    }
}

/** Le champ qu'on remplit s'arrête un peu avant le bord : son nom, posé sur le cadre, y serait coupé. */
@OptIn(ExperimentalFoundationApi::class)
private class AvecMarge(private val marge: Float) : BringIntoViewSpec {
    override fun calculateScrollDistance(offset: Float, size: Float, containerSize: Float) =
        super.calculateScrollDistance(offset - marge, size + 2 * marge, containerSize)
}

/** Les espaces que le français ne coupe pas en fin de ligne : devant « ? ! : ; » et à l'intérieur des guillemets. */
fun String.insecable() = replace(ESPACE_FINE, "\u00A0")
private val ESPACE_FINE = Regex(" (?=[?!:;»])|(?<=«) ")

/** Un texte à lire, d'une phrase ou plus. */
@Composable
fun Paragraphe(
    texte: String, modifier: Modifier = Modifier,
    style: TextStyle = MaterialTheme.typography.bodyMedium, couleur: Color = LocalContentColor.current,
) = Text(texte.insecable(), modifier, style = style.equilibre, color = couleur)

/** Pour les essais sur un téléphone simulé : l'élément se retrouve par ce nom, quel que soit son texte. */
fun Modifier.repere(nom: String) = testTag(nom)

/** Le bouton qui fait avancer : un seul par écran. */
@Composable
fun BoutonPrincipal(texte: String, modifier: Modifier = Modifier, actif: Boolean = true, action: () -> Unit) =
    Button(action, modifier.fillMaxWidth().heightIn(min = 52.dp), enabled = actif, shape = Rayon) { Text(texte, textAlign = TextAlign.Center) }

@Composable
fun BoutonSecondaire(
    texte: String, modifier: Modifier = Modifier, @DrawableRes icone: Int? = null, actif: Boolean = true, action: () -> Unit,
) = OutlinedButton(
    action, modifier.heightIn(min = 48.dp), enabled = actif, shape = Rayon,
    border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline), contentPadding = ButtonDefaults.ContentPadding,
) {
    if (icone != null) {
        Icon(painterResource(icone), null, Modifier.size(20.dp), tint = MaterialTheme.colorScheme.secondary)
        Spacer(Modifier.width(10.dp))
    }
    Text(texte, textAlign = TextAlign.Center)
}

/** Une action moins fréquente, sans cadre. [danger] : elle efface quelque chose. [bord] : où se range un texte de deux lignes. */
@Composable
fun BoutonDiscret(
    texte: String, modifier: Modifier = Modifier, danger: Boolean = false, bord: TextAlign = TextAlign.Center, action: () -> Unit,
) =
    TextButton(
        action, modifier.heightIn(min = 48.dp), shape = Rayon,
        colors = ButtonDefaults.textButtonColors(
            contentColor = if (danger) MaterialTheme.colorScheme.error else MaterialTheme.colorScheme.secondary
        ),
    ) { Text(texte, textAlign = bord) }

/** [nom] : ce que lit TalkBack, l'icône n'a pas de texte. */
@Composable
fun BoutonIcone(@DrawableRes icone: Int, nom: String, modifier: Modifier = Modifier, action: () -> Unit) =
    IconButton(action, modifier.size(48.dp)) { Icon(painterResource(icone), nom, Modifier.size(24.dp)) }

/** Un message important, sur fond vert nuit ; ses boutons sont des [BoutonOr]. */
@Composable
fun Encart(titre: String, modifier: Modifier = Modifier, contenu: @Composable ColumnScope.() -> Unit) =
    Surface(modifier.fillMaxWidth(), Rayon, Teintes.Nuit2, Teintes.Creme, border = BorderStroke(1.dp, Teintes.Nuit3)) {
        Column(Modifier.padding(18.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            Text(titre.insecable(), Modifier.semantics { heading() }, style = MaterialTheme.typography.titleLarge)
            contenu()
        }
    }

@Composable
fun BoutonOr(texte: String, modifier: Modifier = Modifier, action: () -> Unit) =
    Button(
        action, modifier.padding(top = 4.dp).fillMaxWidth().heightIn(min = 52.dp), shape = Rayon,
        colors = ButtonDefaults.buttonColors(containerColor = Teintes.Or, contentColor = Teintes.Nuit),
    ) { Text(texte, textAlign = TextAlign.Center) }

/** Celui de Material, dont le bouton éteint se confondait avec sa piste (1,2 pour 1 de jour, 1,5 de nuit). */
@Composable
fun Interrupteur(checked: Boolean, onCheckedChange: ((Boolean) -> Unit)?) = Switch(
    checked, onCheckedChange, colors = SwitchDefaults.colors(
        uncheckedThumbColor = MaterialTheme.colorScheme.onSurfaceVariant, uncheckedBorderColor = MaterialTheme.colorScheme.onSurfaceVariant,
    ),
)

/** Un choix parmi quelques-uns, toujours tous visibles : les catégories du coffre. */
@Composable
fun <T> Pastilles(choix: List<Pair<T, String>>, choisie: T, modifier: Modifier = Modifier, choisir: (T) -> Unit) =
    Row(
        modifier.horizontalScroll(rememberScrollState()).padding(horizontal = Marge).selectableGroup(),
        horizontalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        for ((valeur, texte) in choix) {
            val oui = valeur == choisie
            Surface(
                // 48 dp à toucher, 40 à voir
                Modifier.repere("pastille_$valeur").selectable(oui, role = Role.Tab) { choisir(valeur) }.padding(vertical = 4.dp),
                CircleShape,
                color = if (oui) Teintes.Nuit2 else MaterialTheme.colorScheme.background,
                contentColor = if (oui) Teintes.Creme else MaterialTheme.colorScheme.onSurfaceVariant,
                border = BorderStroke(1.dp, if (oui) Teintes.Or else MaterialTheme.colorScheme.outline),
            ) {
                Row(Modifier.heightIn(min = 40.dp).padding(horizontal = 15.dp), verticalAlignment = Alignment.CenterVertically) {
                    Text(texte, style = MaterialTheme.typography.labelLarge, maxLines = 1)
                }
            }
        }
    }

@Composable
fun Separateur() = HorizontalDivider(Modifier.padding(horizontal = Marge), color = MaterialTheme.colorScheme.outlineVariant)

/**
 * Une ligne de liste ou de menu. [detail] : ce qui se voit sans empreinte. [fin] : à la place de la flèche.
 * [alerte] : il y manque quelque chose. [lecture] : ce que dit TalkBack, si ce n'est pas simplement le titre puis le détail.
 */
@Composable
fun Rangee(
    titre: String,
    modifier: Modifier = Modifier,
    detail: String = "",
    alerte: String = "",
    @DrawableRes icone: Int? = null,
    lecture: String? = null,
    styleDuDetail: TextStyle = MaterialTheme.typography.bodyMedium,
    lignesDuDetail: Int = 1,
    fin: @Composable RowScope.() -> Unit = {
        Icon(painterResource(R.drawable.trousseau_suite), null, Modifier.size(20.dp), tint = MaterialTheme.colorScheme.onSurfaceVariant)
    },
    action: () -> Unit,
) = Row(
    modifier.fillMaxWidth().clickable(role = Role.Button, onClick = action)
        .then(if (lecture != null) Modifier.semantics(mergeDescendants = true) { contentDescription = lecture } else Modifier)
        .heightIn(min = 60.dp).padding(horizontal = Marge, vertical = 10.dp),
    verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(14.dp),
) {
    if (icone != null) Icon(painterResource(icone), null, Modifier.size(22.dp), tint = MaterialTheme.colorScheme.secondary)
    Column(Modifier.weight(1f)) {
        Text(titre, style = MaterialTheme.typography.titleMedium.equilibre, maxLines = 2, overflow = TextOverflow.Ellipsis)
        if (alerte.isNotEmpty()) Text(alerte, style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.error)
        if (detail.isNotEmpty())
            Text(
                detail, style = styleDuDetail, color = MaterialTheme.colorScheme.onSurfaceVariant,
                maxLines = lignesDuDetail, overflow = TextOverflow.MiddleEllipsis, // garde le début et le domaine d'une adresse
            )
    }
    fin()
}

/**
 * Un champ de formulaire. [erreur] remplace [aide] et le signale à TalkBack. [filtre] : ce que le champ garde d'une frappe.
 * Pour un secret : KeyboardType.Password avec VisualTransformation.None, ou un clavier de chiffres. Le clavier ne
 * l'apprend et ne le corrige alors jamais. [secret] : TalkBack ne le lit pas à voix haute, et « Copier » le protège.
 * Dans une liste (LazyColumn) : [ChampDeListe].
 */
@Composable
fun Champ(
    nom: String,
    valeur: String,
    changer: (String) -> Unit,
    modifier: Modifier = Modifier,
    clavier: KeyboardOptions = KeyboardOptions.Default,
    actions: KeyboardActions = KeyboardActions.Default,
    aide: String? = null,
    erreur: String? = null,
    apparence: VisualTransformation = VisualTransformation.None,
    style: TextStyle = MaterialTheme.typography.bodyLarge,
    uneLigne: Boolean = true,
    filtre: Filtre = if (uneLigne) SansRetourALaLigne else ToutGarder,
    secret: Boolean = clavier.keyboardType == KeyboardType.Password,
    fin: (@Composable () -> Unit)? = null,
) {
    var etat by remember { mutableStateOf(TextFieldValue(valeur, TextRange(valeur.length))) }
    // Seulement quand l'appelant change le texte lui-même : le reprendre à chaque lettre ferait perdre au clavier le mot en cours.
    remember(valeur) { if (etat.text != valeur) etat = TextFieldValue(valeur, TextRange(valeur.length)) }
    val pressePapiers = LocalClipboard.current
    val contexte = LocalContext.current
    CompositionLocalProvider(LocalClipboard provides if (secret) remember(pressePapiers) { CopieDUnSecret(contexte, pressePapiers) } else pressePapiers) {
        OutlinedTextField(
            etat,
            { neuf ->
                val garde = filtre(etat, neuf)
                val change = garde.text != etat.text
                etat = garde
                if (change) changer(garde.text)
            },
            modifier.fillMaxWidth().semantics {
                if (secret) password()
                if (erreur != null) error(erreur)
            },
            label = { Text(nom) }, textStyle = style, singleLine = uneLigne, shape = Rayon, trailingIcon = fin,
            isError = erreur != null, supportingText = (erreur ?: aide)?.let { { Paragraphe(it, style = LocalTextStyle.current) } },
            visualTransformation = apparence, keyboardOptions = clavier, keyboardActions = actions,
            colors = couleursDuChamp(),
        )
    }
}

/**
 * Le même champ, pour une liste. Une liste se remesure parfois entre deux images (TalkBack, retour en haut) et rendrait alors à
 * [Champ] le texte d'avant : la lettre suivante effacerait la dernière. Ici le texte vit dans [texte], hors de l'écran.
 */
@Composable
fun ChampDeListe(
    nom: String, texte: TextFieldState, modifier: Modifier = Modifier,
    clavier: KeyboardOptions = KeyboardOptions.Default, valider: () -> Unit, fin: @Composable () -> Unit,
) = OutlinedTextField(
    texte, modifier.fillMaxWidth(), label = { Text(nom) }, lineLimits = TextFieldLineLimits.SingleLine, shape = Rayon,
    textStyle = MaterialTheme.typography.bodyLarge, trailingIcon = fin, keyboardOptions = clavier, onKeyboardAction = { valider() },
    colors = couleursDuChamp(),
)

@Composable
private fun couleursDuChamp() = OutlinedTextFieldDefaults.colors(
    unfocusedBorderColor = MaterialTheme.colorScheme.outline,
    focusedBorderColor = Teintes.Or, focusedLabelColor = MaterialTheme.colorScheme.secondary,
    cursorColor = MaterialTheme.colorScheme.secondary,
)

/** Le menu « Copier » d'un champ secret fait la même chose que le bouton de copie d'une fiche. */
private class CopieDUnSecret(private val contexte: Context, private val vrai: Clipboard) : Clipboard by vrai {
    override suspend fun setClipEntry(clipEntry: ClipEntry?) =
        PressePapiers.copier(contexte, clipEntry?.clipData?.getItemAt(0)?.text?.toString().orEmpty(), secrete = true)
}

/** Une question avant d'effacer ou d'abandonner quelque chose. [refuser] : la réponse [non], ou le geste de retour. */
@Composable
fun Confirmation(
    titre: String, texte: String, oui: String, non: String, danger: Boolean = true,
    fermer: () -> Unit, refuser: () -> Unit = fermer, faire: () -> Unit,
) = Fenetre(titre, texte, refuser) {
    // Les deux ici : avec de grands caractères, Material fait se chevaucher un bouton de deux lignes et le suivant.
    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp, Alignment.End)) {
        BoutonDiscret(non, bord = TextAlign.End, action = refuser)
        BoutonDiscret(oui, Modifier.repere("confirmer"), danger, TextAlign.End) { fermer(); faire() }
    }
}

/** Une information à lire, avec un seul bouton. */
@Composable
fun Message(titre: String, texte: String, fermer: () -> Unit) = Fenetre(titre, texte, fermer) {
    BoutonDiscret(stringResource(android.R.string.ok), Modifier.repere("compris"), action = fermer)
}

@Composable
private fun Fenetre(titre: String, texte: String, fermer: () -> Unit, boutons: @Composable () -> Unit) {
    val ecran = with(LocalDensity.current) { LocalWindowInfo.current.containerSize.width.toDp() }
    AlertDialog(
        onDismissRequest = fermer, confirmButton = boutons, shape = Rayon,
        modifier = Modifier.widthIn(max = ecran - Marge * 2).semantics { testTagsAsResourceId = true },
        // un nom de fiche sans fin ne pousse pas les boutons hors de l'écran
        title = { Text(titre.insecable(), style = MaterialTheme.typography.headlineSmall, maxLines = 4, overflow = TextOverflow.Ellipsis) },
        text = { Paragraphe(texte, Modifier.verticalScroll(rememberScrollState())) },
    )
}

/**
 * Pendant une à deux secondes de calcul : le chiffrement d'une sauvegarde. Un texte suffit, TalkBack le lit aussitôt : c'est
 * l'effet de paneTitle, une liveRegion ne se lit que si elle était déjà là avant de changer.
 */
@Composable
fun Attente(texte: String, modifier: Modifier = Modifier) =
    Paragraphe(
        texte, modifier.padding(vertical = 12.dp).semantics { paneTitle = texte },
        couleur = MaterialTheme.colorScheme.onSurfaceVariant,
    )

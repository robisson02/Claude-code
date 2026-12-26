// SPDX-License-Identifier: GPL-3.0-only
//
// L'accueil : activer le clavier tant que ce n'est pas fait, puis les fiches du coffre.

package fr.trousseau.clavier

import androidx.activity.compose.BackHandler
import androidx.annotation.DrawableRes
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.isImeVisible
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.snapshotFlow
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalSoftwareKeyboardController
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.paneTitle
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import fr.trousseau.coffre.Categorie
import fr.trousseau.coffre.EtatCoffre
import fr.trousseau.coffre.Fiche
import fr.trousseau.coffre.parNom
import helium314.keyboard.latin.R
import java.text.Normalizer
import java.util.Locale
import kotlinx.coroutines.flow.drop
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.launch

/** Ce que l'accueil dit de chaque catégorie. */
private class Textes(val titre: String, val ajouter: String, val repere: String, val vide: String, @param:DrawableRes val icone: Int)

private val TEXTES = mapOf(
    Categorie.MOT_DE_PASSE to Textes(
        "Mots de passe", "Ajouter un mot de passe", "ajouter_mot_de_passe", "Aucun mot de passe pour l'instant.", R.drawable.trousseau_cle),
    Categorie.CARTE to Textes("Cartes", "Ajouter une carte", "ajouter_carte", "Aucune carte pour l'instant.", R.drawable.trousseau_carte),
    Categorie.EMAIL to Textes("E-mails", "Ajouter un e-mail", "ajouter_email", "Aucun e-mail pour l'instant.", R.drawable.trousseau_courrier),
)
private const val PASTILLES = "pastilles"

/** Au-delà, on ne voit plus tout d'un coup d'œil. */
private const val FICHES_SANS_RECHERCHE = 8

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun EcranAccueil(session: Session, gardien: Gardien, clavier: EtatClavier = suivreEtatClavier()) {
    val etat by session.coffre.etat.collectAsState()
    val fiches = (etat as? EtatCoffre.Lu)?.fiches.orEmpty()
    val nombreuses = fiches.size > FICHES_SANS_RECHERCHE
    val recherche = session.recherche.takeIf { nombreuses }.orEmpty()
    val cherche = recherche.isNotBlank()
    val categorie = session.categorie(fiches)
    val montrees = remember(fiches, categorie, recherche) {
        if (cherche) fiches.chercher(recherche) else fiches.filter { it.categorie == categorie }.parNom()
    }
    val activer = clavier != EtatClavier.PRET && !cherche
    val sauvegarde by session.coffre.sauvegarde.etat.collectAsState()
    val prevenir = fiches.isNotEmpty() && !cherche && sauvegarde?.appelle() == true
    val aider = fiches.isNotEmpty() && !activer && !cherche && !session.aideVue
    val rangDesPastilles = listOf(activer, prevenir, aider, nombreuses).count { it }

    val contexte = LocalContext.current
    val portee = rememberCoroutineScope()
    val liste = rememberLazyListState()
    BackHandler(recherche.isNotEmpty() && !WindowInsets.isImeVisible) { session.recherche = "" } // « Retour » ferme d'abord le clavier
    LaunchedEffect(Unit) { snapshotFlow { session.recherche }.drop(1).collect { liste.requestScrollToItem(0) } }
    LaunchedEffect(session.aMontrer) {
        val rang = montrees.indexOfFirst { it.id == session.aMontrer }
        if (rang >= 0) {
            val page = snapshotFlow { liste.layoutInfo }.first { it.visibleItemsInfo.isNotEmpty() }
            val ligne = page.visibleItemsInfo.find { it.key == session.aMontrer }
            if (liste.canScrollBackward || ligne == null || ligne.offset + ligne.size > page.viewportEndOffset)
                liste.scrollToItem(rangDesPastilles + 1 + rang, -(page.visibleItemsInfo.find { it.key == PASTILLES }?.size ?: 0))
        }
        session.aMontrer = null
    }

    Page(
        "Trousseau",
        actions = { BoutonIcone(R.drawable.trousseau_reglages, "Réglages", Modifier.repere("reglages")) { session.aller(Lieu.Reglages) } },
        bas = if (fiches.isEmpty() || cherche) null else {
            { BoutonPrincipal(TEXTES.getValue(categorie).ajouter, Modifier.repere("ajouter")) { session.ajouter(categorie) } }
        },
    ) {
        LazyColumn(Modifier.fillMaxSize(), liste, contentPadding = PaddingValues(bottom = 16.dp)) {
            if (activer) item {
                ActiverLeClavier(clavier, Modifier.padding(start = Marge, top = 20.dp, end = Marge, bottom = 4.dp),
                    { ouvrirListeDesClaviers(contexte) }, { ouvrirChoixDuClavier(contexte) })
            }
            if (etat == EtatCoffre.Illisible) item { FichierIllisible(session.coffre) }
            if (etat == EtatCoffre.PasLu || etat == EtatCoffre.Illisible) return@LazyColumn
            if (fiches.isEmpty()) {
                item { CoffreVide(session) }
                return@LazyColumn
            }
            if (prevenir) item { // sous vingt fiches, personne ne le verrait
                Column {
                    RangeeDeSauvegarde(session.coffre) { session.aller(Lieu.Sauvegarde) }
                    Separateur()
                }
            }
            if (aider) item { Aide(session::aideComprise) }
            if (nombreuses) item("rechercher") {
                val touches = LocalSoftwareKeyboardController.current
                ChampDeListe(
                    "Rechercher", session.saisie,
                    Modifier.padding(start = Marge, top = 12.dp, end = Marge).repere("rechercher"),
                    clavier = KeyboardOptions(autoCorrectEnabled = false, imeAction = ImeAction.Search),
                    valider = { touches?.hide() }, // la liste suit déjà la frappe : la loupe du clavier le ferme, pour la voir en entier
                ) {
                    if (recherche.isEmpty()) Icon(painterResource(R.drawable.trousseau_chercher), null, Modifier.size(22.dp))
                    else BoutonIcone(R.drawable.trousseau_fermer, "Effacer la recherche") { session.recherche = "" }
                }
            }
            if (!cherche) stickyHeader(PASTILLES) {
                Surface(color = MaterialTheme.colorScheme.background) {
                    Pastilles(TEXTES.map { (c, t) -> c to t.titre }, categorie, Modifier.fillMaxWidth().padding(vertical = 8.dp)) {
                        session.choisir(it)
                        if (liste.firstVisibleItemIndex > rangDesPastilles) portee.launch { liste.scrollToItem(rangDesPastilles) }
                    }
                }
            }
            if (montrees.isEmpty()) item {
                val rien = if (cherche) "Aucune fiche trouvée." else TEXTES.getValue(categorie).vide
                Paragraphe(
                    rien, Modifier.padding(horizontal = Marge, vertical = 20.dp).semantics { paneTitle = rien }, // TalkBack le dit aussitôt
                    couleur = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
            itemsIndexed(montrees, { _, fiche -> fiche.id }) { rang, fiche ->
                Column {
                    if (rang > 0) Separateur()
                    LigneDeFiche(fiche, TEXTES.getValue(fiche.categorie).icone.takeIf { cherche }) { session.ouvrir(fiche, gardien) }
                }
            }
            if (!cherche && !prevenir) item {
                Column(Modifier.padding(top = 24.dp)) {
                    Separateur()
                    RangeeDeSauvegarde(session.coffre) { session.aller(Lieu.Sauvegarde) }
                }
            }
        }
    }
}

/** Les deux gestes qu'Android demande avant qu'un clavier serve, l'un après l'autre : un seul bouton à l'écran. */
@Composable
private fun ActiverLeClavier(etat: EtatClavier, modifier: Modifier, ouvrirListe: () -> Unit, choisir: () -> Unit) =
    Encart(stringResource(R.string.trousseau_activer_titre), modifier) {
        val autorise = etat != EtatClavier.A_ACTIVER
        if (autorise) Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            Icon(painterResource(R.drawable.trousseau_fait), null, Modifier.size(20.dp), tint = Teintes.Or)
            Text(stringResource(R.string.trousseau_etape1_faite), style = MaterialTheme.typography.labelLarge)
        }
        Paragraphe(stringResource(if (autorise) R.string.trousseau_etape2_texte else R.string.trousseau_etape1_texte))
        if (!autorise) Paragraphe(stringResource(R.string.trousseau_etape1_avertissement))
        BoutonOr(
            stringResource(if (autorise) R.string.trousseau_etape2_bouton else R.string.trousseau_etape1_bouton),
            action = if (autorise) choisir else ouvrirListe,
        )
    }

@Composable
private fun CoffreVide(session: Session) = Column {
    Paragraphe(
        "Enregistrez vos mots de passe, vos cartes et vos e-mails. Le clavier les écrira pour vous.",
        Modifier.padding(start = Marge, top = 20.dp, end = Marge, bottom = 12.dp),
    )
    for ((categorie, t) in TEXTES) {
        Rangee(t.ajouter, Modifier.repere(t.repere), icone = t.icone, fin = {
            Icon(painterResource(R.drawable.trousseau_plus), null, Modifier.size(20.dp), tint = MaterialTheme.colorScheme.onSurfaceVariant)
        }) { session.ajouter(categorie) }
        Separateur()
    }
    BoutonDiscret(
        "Restaurer une sauvegarde", Modifier.padding(start = Marge - 12.dp, top = 16.dp).repere("sauvegarde"), bord = TextAlign.Start,
    ) { session.aller(Lieu.Sauvegarde) }
}

/** Montrée une seule fois, à la première fiche. */
@Composable
private fun Aide(compris: () -> Unit) =
    Surface(
        Modifier.padding(start = Marge, top = 20.dp, end = Marge, bottom = 4.dp).fillMaxWidth(), Rayon,
        color = MaterialTheme.colorScheme.surfaceContainer, border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline),
    ) {
        Column(Modifier.padding(start = 16.dp, top = 16.dp, end = 16.dp, bottom = 4.dp)) {
            Paragraphe("Pour remplir un champ, touchez la clé au-dessus du clavier, puis la fiche.")
            BoutonDiscret("Compris", Modifier.align(Alignment.End), action = compris)
        }
    }

@Composable
private fun LigneDeFiche(fiche: Fiche, icone: Int?, ouvrir: () -> Unit) {
    val carte = fiche.categorie == Categorie.CARTE && fiche.visible.isNotEmpty()
    Rangee(
        fiche.nom,
        detail = if (fiche.aCompleter) "" else if (carte) "•••• ${fiche.visible}" else fiche.visible,
        alerte = if (fiche.aCompleter) "À compléter" else "",
        icone = icone,
        lecture = if (carte && !fiche.aCompleter) "${fiche.nom}, se termine par ${fiche.visible.toList().joinToString(" ")}" else null,
        styleDuDetail = MaterialTheme.typography.bodyMedium.let { if (carte) it.chiffresAlignes else it },
        action = ouvrir,
    )
}

/** Dans les noms et ce qui se voit, sans tenir compte des accents ni des majuscules. Tous les mots tapés doivent y être. */
fun List<Fiche>.chercher(texte: String): List<Fiche> {
    val mots = texte.sansAccents().split(BLANCS).filter { it.isNotEmpty() }
    return filter { fiche -> "${fiche.nom} ${fiche.visible}".sansAccents().let { ou -> mots.all { it in ou } } }.parNom()
}

/** Un nom collé peut venir avec un retour à la ligne ou une espace insécable. */
private val BLANCS = Regex("[\\s\\p{Z}]+")
private val ACCENTS = Regex("\\p{Mn}+")
private fun String.sansAccents() = Normalizer.normalize(this, Normalizer.Form.NFD).replace(ACCENTS, "")
    .lowercase(Locale.FRENCH).replace("œ", "oe").replace("æ", "ae").replace('’', '\'')

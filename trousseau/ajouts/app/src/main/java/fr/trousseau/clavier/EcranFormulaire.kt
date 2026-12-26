// SPDX-License-Identifier: GPL-3.0-only

package fr.trousseau.clavier

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.selection.toggleable
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Slider
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.focus.onFocusChanged
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.unit.dp
import fr.trousseau.coffre.Carte
import fr.trousseau.coffre.Categorie
import fr.trousseau.coffre.Generateur
import helium314.keyboard.latin.R
import kotlin.math.roundToInt

/** Une fiche neuve, ou une fiche qu'on modifie. */
@Composable
fun EcranFormulaire(brouillon: Brouillon, session: Session, gardien: Gardien, retour: () -> Unit) {
    if (brouillon.categorie != Categorie.EMAIL) SecretALEcran()
    val curseurs = remember { Ligne.entries.associateWith { FocusRequester() } }
    val focus = LocalFocusManager.current
    var abandonner by rememberSaveable { mutableStateOf(false) }
    var douter by rememberSaveable { mutableStateOf(false) }

    fun aller(ligne: Ligne?) = curseurs[ligne]?.requestFocus()
    fun partir() = if (brouillon.modifie) abandonner = true else retour()
    fun enregistrer() {
        if (!brouillon.verifier()) aller(brouillon.premierManque)
        else if (brouillon.doute != null) douter = true
        else session.enregistrer(gardien)
    }
    BackHandler(onBack = ::partir)
    LaunchedEffect(Unit) { aller(brouillon.ligneActive) }

    Page(
        if (brouillon.id != null) "Modifier" else when (brouillon.categorie) {
            Categorie.MOT_DE_PASSE -> "Nouveau mot de passe"
            Categorie.CARTE -> "Nouvelle carte"
            Categorie.EMAIL -> "Nouvel e-mail"
        },
        ::partir, defile = true,
        bas = { BoutonPrincipal("Enregistrer", Modifier.repere("enregistrer"), action = ::enregistrer) },
    ) {
        Column(Modifier.padding(horizontal = Marge, vertical = 16.dp), Arrangement.spacedBy(8.dp)) {
            for (ligne in brouillon.lignes) Champ(
                ligne.titre, brouillon.valeur(ligne),
                { brouillon.ecrire(ligne, it); session.touche() },
                Modifier.focusRequester(curseurs.getValue(ligne)).repere(ligne.repere)
                    .onFocusChanged { if (it.isFocused) brouillon.ligneActive = ligne },
                clavier = ligne.clavier.copy(imeAction = if (ligne == brouillon.lignes.last()) ImeAction.Done else ImeAction.Next),
                actions = KeyboardActions(onNext = { aller(brouillon.lignes[brouillon.lignes.indexOf(ligne) + 1]) }),
                aide = brouillon.aide(ligne), erreur = brouillon.erreur(ligne),
                apparence = ligne.apparence, style = ligne.style, filtre = ligne.filtre, secret = ligne.partie?.secrete == true,
                fin = if (ligne == Ligne.NUMERO) { { Icon(painterResource(R.drawable.trousseau_carte), null, Modifier.size(22.dp)) } } else null,
            )
            if (brouillon.categorie == Categorie.MOT_DE_PASSE) {
                val tirage = brouillon.tirage
                if (tirage == null) BoutonSecondaire("Proposer un mot de passe", Modifier.fillMaxWidth().repere("proposer"), R.drawable.trousseau_autre) {
                    focus.clearFocus()
                    brouillon.proposer()
                } else Reglage(tirage, brouillon::proposer)
            }
            if (brouillon.aCompleter) Supprimer(brouillon.nom) { session.supprimer(brouillon.id!!) }
        }
    }

    if (abandonner) Confirmation(
        "Abandonner les modifications ?", "Ce que vous avez écrit sera perdu.", "Abandonner", "Continuer",
        fermer = { abandonner = false }, faire = retour,
    )
    if (douter) Confirmation(
        if (brouillon.categorie == Categorie.CARTE) "Vérifiez le numéro" else "Vérifiez l'adresse",
        if (brouillon.categorie == Categorie.CARTE) "Il semble contenir une faute de frappe." else "Elle semble contenir une faute de frappe.",
        "Enregistrer quand même", "Corriger", danger = false,
        fermer = { douter = false }, refuser = { douter = false; aller(brouillon.doute) },
    ) { session.enregistrer(gardien) }
}

private val Ligne.clavier get() = when (this) {
    Ligne.NOM -> KeyboardOptions(KeyboardCapitalization.Sentences, autoCorrectEnabled = false)
    Ligne.TITULAIRE -> KeyboardOptions(KeyboardCapitalization.Words, autoCorrectEnabled = false)
    Ligne.IDENTIFIANT, Ligne.ADRESSE -> KeyboardOptions(autoCorrectEnabled = false, keyboardType = KeyboardType.Email)
    Ligne.MOT_DE_PASSE -> KeyboardOptions(autoCorrectEnabled = false, keyboardType = KeyboardType.Password)
    Ligne.NUMERO, Ligne.EXPIRATION, Ligne.CODE -> KeyboardOptions(autoCorrectEnabled = false, keyboardType = KeyboardType.Number)
}

private val Ligne.filtre get() = when (this) {
    Ligne.NUMERO -> NumeroDeCarte
    Ligne.EXPIRATION -> DateDeCarte
    Ligne.CODE -> CodeDeCarte
    else -> SansRetourALaLigne
}

private val Ligne.apparence get() = when (this) {
    Ligne.NUMERO -> NumeroGroupe
    Ligne.EXPIRATION -> DateAvecBarre
    else -> VisualTransformation.None
}

private fun Brouillon.aide(ligne: Ligne): String? = when (ligne) {
    Ligne.NOM -> when (categorie) {
        Categorie.MOT_DE_PASSE -> "Par exemple : Banque"
        Categorie.CARTE -> "Par exemple : Carte bleue"
        Categorie.EMAIL -> "Par exemple : Perso"
    }.takeIf { id == null }
    Ligne.NUMERO -> "Il se termine par $finConnue".takeIf { finConnue.isNotEmpty() }
    Ligne.EXPIRATION -> "Comme sur la carte : 05/31"
    Ligne.CODE -> if (Carte.amex(valeur(Ligne.NUMERO))) "4 chiffres devant" else "3 chiffres au dos de la carte"
    Ligne.TITULAIRE -> "Facultatif"
    else -> null
}

/** Sous un mot de passe tiré au hasard : chaque geste en tire un autre. */
@Composable
private fun Reglage(tirage: Brouillon.Tirage, proposer: (longueur: Int, symboles: Boolean) -> Unit) = Column {
    val longueur = "${tirage.longueur} caractères"
    Row(Modifier.fillMaxWidth(), Arrangement.SpaceBetween, Alignment.CenterVertically) {
        Text(longueur, style = MaterialTheme.typography.labelLarge)
        BoutonDiscret("Un autre", Modifier.offset(12.dp)) { proposer(tirage.longueur, tirage.symboles) }
    }
    Slider(
        tirage.longueur.toFloat(),
        { if (it.roundToInt() != tirage.longueur) proposer(it.roundToInt(), tirage.symboles) },
        Modifier.semantics { contentDescription = "Longueur"; stateDescription = longueur },
        valueRange = Generateur.LONGUEUR_MIN.toFloat()..Generateur.LONGUEUR_MAX.toFloat(),
    )
    Row(
        Modifier.fillMaxWidth().toggleable(tirage.symboles, role = Role.Switch) { proposer(tirage.longueur, it) }.heightIn(min = 48.dp),
        Arrangement.SpaceBetween, Alignment.CenterVertically,
    ) {
        Text("Symboles", style = MaterialTheme.typography.bodyLarge)
        Switch(tirage.symboles, null)
    }
}

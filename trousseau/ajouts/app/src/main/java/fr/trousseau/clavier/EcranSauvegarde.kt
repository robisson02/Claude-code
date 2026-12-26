// SPDX-License-Identifier: GPL-3.0-only

package fr.trousseau.clavier

import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusProperties
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.LifecycleStartEffect
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.viewmodel.compose.viewModel
import androidx.lifecycle.withResumed
import fr.trousseau.coffre.Coffre
import fr.trousseau.coffre.EtatCoffre
import fr.trousseau.coffre.Fiche
import fr.trousseau.coffre.InviteEmpreinte
import fr.trousseau.coffre.Sauvegarde
import helium314.keyboard.latin.utils.getActivity
import java.text.SimpleDateFormat
import java.time.LocalDate
import java.util.Date
import java.util.Locale

/** Ce que dit la ligne « Sauvegarde » de l'accueil et des réglages. */
fun etatDeLaSauvegarde(derniere: Long, fiches: List<Fiche>): String {
    if (derniere == 0L) return "Jamais faite"
    val jour = SimpleDateFormat("d MMMM yyyy", Locale.FRENCH).format(Date(derniere)).replace(Regex("^1 "), "1er ")
    return if (fiches.any { it.modifiee > derniere }) "Faite le $jour, des fiches ont changé depuis" else "Faite le $jour"
}

/** « 9 fiches ajoutées, 3 déjà présentes. » */
internal fun Coffre.Bilan.enPhrase(): String {
    val ajout = if (ajoutees == 1) "1 fiche ajoutée" else "$ajoutees fiches ajoutées"
    return when {
        ajoutees == 0 && dejaLa == 0 -> "Cette sauvegarde est vide."
        ajoutees == 0 && dejaLa == 1 -> "La fiche était déjà là."
        ajoutees == 0 -> "Toutes les fiches étaient déjà là."
        dejaLa == 0 -> "$ajout."
        dejaLa == 1 -> "$ajout, 1 déjà présente."
        else -> "$ajout, $dejaLa déjà présentes."
    }
}

@Composable
fun EcranSauvegarde(coffre: Coffre, gardien: Gardien, retour: () -> Unit) {
    val contexte = LocalContext.current
    val cycle = LocalLifecycleOwner.current
    val etat by coffre.etat.collectAsState()
    val en = viewModel { SauvegardeEnCours(coffre, contexte) }

    // Une fenêtre du système (empreinte, choix d'un fichier) est devant : un second toucher n'en ouvre pas une autre.
    var ailleurs by remember { mutableStateOf(false) }
    val occupe = ailleurs || en.occupe
    val endroit = rememberLauncherForActivityResult(ActivityResultContracts.CreateDocument("application/json")) {
        ailleurs = false
        en.enregistrerDans(it)
    }
    val fichier = rememberLauncherForActivityResult(ActivityResultContracts.OpenDocument()) {
        ailleurs = false
        if (it != null) en.lire(it)
    }
    fun ouvrir(quoi: () -> Unit) {
        if (ailleurs || en.occupe) return
        ailleurs = true
        quoi()
    }
    fun choisirLEndroit() = ouvrir { endroit.launch("trousseau-${LocalDate.now()}.json") }
    fun choisirLeFichier() = ouvrir { fichier.launch(arrayOf("*/*")) }
    fun demanderLEmpreinte(pour: String, sinon: () -> Unit = {}, faire: (ByteArray) -> Unit) = ouvrir {
        gardien.demander("Trousseau", pour, sinon = { ailleurs = false; sinon() }) { cle -> ailleurs = false; faire(cle) }
    }

    LaunchedEffect(en.aOuvrir) {
        if (en.aOuvrir != null) cycle.withResumed {
            when (val quoi = en.prendreAOuvrir()) {
                AOuvrir.ChoixDeLEndroit -> choisirLEndroit()
                is AOuvrir.Empreinte -> demanderLEmpreinte("Restaurer une sauvegarde", en::sansEmpreinte) { en.importer(it, quoi.contenus) }
                null -> {}
            }
        }
    }
    LifecycleStartEffect(en) {
        en.revenue()
        onStopOrDispose { en.quittee() }
    }
    DisposableEffect(Unit) {
        onDispose { if (contexte.getActivity()?.isChangingConfigurations != true) en.abandonner() }
    }
    BackHandler(en.etape != Etape.Choix) { en.abandonner() }

    val etape = en.etape
    when {
        etat == EtatCoffre.PasLu -> Page("Sauvegarde", retour) {} // un instant, au lancement : aucun bouton ne change sous le doigt
        etat == EtatCoffre.Illisible -> Page("Sauvegarde", retour, defile = true) { FichierIllisible(coffre) }
        etape == Etape.ChoisirPhrase -> PageDeLaPhrase(
            "Faire une sauvegarde", en, occupe,
            "${Sauvegarde.PHRASE_MIN} caractères au moins. Notez-la : sans elle, la sauvegarde ne s'ouvre pas.",
        ) { if (en.phraseAssezLongue()) demanderLEmpreinte("Faire une sauvegarde", faire = en::preparer) }
        etape is Etape.DonnerPhrase -> PageDeLaPhrase(
            "Restaurer une sauvegarde", en, occupe,
            if (etape.ancien) "Le code principal de l'ancien coffre." else "Celle que vous avez notée en faisant la sauvegarde.",
        ) { en.dechiffrer(etape.fichier) }
        else -> FaireOuRestaurer((etat as? EtatCoffre.Lu)?.fiches.orEmpty(), en, occupe, retour, ::choisirLeFichier)
    }

    when (val avis = en.avis) {
        null -> {}
        is Avis.Enregistree -> Message("Sauvegarde enregistrée.", "Vérifiez que vous avez noté la phrase." + when (avis.incompletes) {
            0 -> ""
            1 -> " Une fiche y est incomplète : il lui manque son mot de passe ou son numéro de carte."
            else -> " ${avis.incompletes} fiches y sont incomplètes : il leur manque leur mot de passe ou leur numéro de carte."
        }, en::avisLu)
        Avis.NonEnregistree -> Confirmation(
            "Sauvegarde non enregistrée.", "La sauvegarde n'a pas pu être enregistrée à cet endroit. Choisissez-en un autre.",
            "Choisir un endroit", "Annuler", danger = false, fermer = en::avisLu, faire = ::choisirLEndroit,
        )
        Avis.Interrompue -> Message(
            "Sauvegarde non enregistrée.", "Le téléphone a fermé Trousseau pendant que vous choisissiez l'endroit. Recommencez la sauvegarde.", en::avisLu,
        )
        Avis.PasUneSauvegarde -> Confirmation(
            "Fichier non reconnu.", "Ce fichier n'est pas une sauvegarde de Trousseau.",
            "Choisir un autre fichier", "Annuler", danger = false, fermer = en::avisLu, faire = ::choisirLeFichier,
        )
        Avis.FichierPasLu -> Confirmation(
            "Fichier illisible.", "Ce fichier n'a pas pu être lu. S'il est en ligne, enregistrez-le d'abord sur ce téléphone.",
            "Choisir un autre fichier", "Annuler", danger = false, fermer = en::avisLu, faire = ::choisirLeFichier,
        )
        Avis.PlusDePlace -> Message("Sauvegarde non restaurée.", InviteEmpreinte.PLUS_DE_PLACE, en::avisLu)
        is Avis.Restauree -> Message("Sauvegarde restaurée.", avis.bilan.enPhrase()) { en.avisLu(); retour() }
    }
}

@Composable
private fun FaireOuRestaurer(fiches: List<Fiche>, en: SauvegardeEnCours, occupe: Boolean, retour: () -> Unit, restaurer: () -> Unit) =
    Page("Sauvegarde", retour, defile = true) {
        Column(Modifier.padding(horizontal = Marge, vertical = 20.dp), Arrangement.spacedBy(12.dp)) {
            Paragraphe(
                "Le coffre n'existe que sur ce téléphone. Une sauvegarde est un fichier protégé par une phrase : gardez-la " +
                    "ailleurs pour retrouver vos fiches si vous perdez ou changez de téléphone.",
                Modifier.padding(bottom = 8.dp),
            )
            if (fiches.isNotEmpty()) {
                Column(Modifier.padding(bottom = 8.dp)) {
                    Paragraphe("Dernière sauvegarde", style = MaterialTheme.typography.labelMedium, couleur = MaterialTheme.colorScheme.onSurfaceVariant)
                    Paragraphe(etatDeLaSauvegarde(en.derniere, fiches), style = MaterialTheme.typography.titleMedium)
                }
                BoutonPrincipal("Faire une sauvegarde", Modifier.repere("sauvegarder"), actif = !occupe, action = en::commencer)
                BoutonSecondaire("Restaurer une sauvegarde", Modifier.fillMaxWidth().repere("restaurer"), actif = !occupe, action = restaurer)
            } else BoutonPrincipal("Restaurer une sauvegarde", Modifier.repere("restaurer"), actif = !occupe, action = restaurer)
            en.attente?.let { Attente(it) }
        }
    }

@Composable
private fun PageDeLaPhrase(titre: String, en: SauvegardeEnCours, occupe: Boolean, aide: String, continuer: () -> Unit) {
    SecretALEcran()
    val champ = remember { FocusRequester() }
    val dessus = 16.dp * LocalDensity.current.fontScale // en très grands caractères, le nom du champ déborde d'une ligne au-dessus
    LaunchedEffect(Unit) { champ.requestFocus() }
    LaunchedEffect(en.erreur) { if (en.erreur != null) champ.requestFocus() } // et le clavier revient avec chaque erreur
    Page(titre, en::abandonner, defile = true, bas = {
        (en.attente ?: en.rappel)?.let { Attente(it) }
        BoutonPrincipal("Continuer", Modifier.repere("continuer"), actif = !occupe, action = continuer)
    }) {
        Champ(
            "Phrase de la sauvegarde", en.phrase, { if (!occupe) en.ecrire(it) },
            Modifier.padding(start = Marge, top = dessus, end = Marge, bottom = 16.dp)
                .focusRequester(champ).focusProperties { canFocus = !occupe } // pendant le calcul, le clavier se ferme
                .repere("phrase").semantics { if (en.erreur != null) liveRegion = LiveRegionMode.Polite }, // TalkBack lit l'erreur aussitôt
            clavier = KeyboardOptions(autoCorrectEnabled = false, keyboardType = KeyboardType.Password, imeAction = ImeAction.Done),
            aide = aide, erreur = en.erreur, uneLigne = false,
        )
    }
}

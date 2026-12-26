// SPDX-License-Identifier: GPL-3.0-only

package fr.trousseau.clavier

import android.content.Context
import android.provider.DocumentsContract
import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.LocalContentColor
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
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
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.LifecycleStartEffect
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.viewmodel.compose.viewModel
import androidx.lifecycle.withResumed
import fr.trousseau.coffre.Coffre
import fr.trousseau.coffre.EtatCoffre
import fr.trousseau.coffre.EtatSauvegarde
import fr.trousseau.coffre.InviteEmpreinte
import fr.trousseau.coffre.PageDeSauvegarde
import fr.trousseau.coffre.Panne
import fr.trousseau.coffre.SauvegardeAuto
import helium314.keyboard.latin.R
import helium314.keyboard.latin.utils.getActivity
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

/** Un retard ne dérange pas la personne tout de suite : souvent, il n'y avait qu'à attendre le réseau. */
private const val PATIENCE_MS = 24 * 3600_000L

private fun jour(quand: Long) = SimpleDateFormat("d MMMM yyyy", Locale.FRENCH).format(Date(quand)).replace(Regex("^1 "), "1er ")
private fun heure(quand: Long) = SimpleDateFormat("H 'h' mm", Locale.FRENCH).format(Date(quand))

private fun EtatSauvegarde.traine(maintenant: Long) = panne?.definitive != true && depuis != 0L && maintenant - depuis > PATIENCE_MS

/** La personne a quelque chose à faire. */
internal fun EtatSauvegarde.alerte(maintenant: Long = System.currentTimeMillis()) = panne?.definitive == true || traine(maintenant)

internal fun EtatSauvegarde.enBref(maintenant: Long = System.currentTimeMillis()): String = when {
    panne?.definitive == true -> "Arrêtée"
    traine(maintenant) -> "Pas à jour depuis le ${jour(depuis)}"
    !aJour || panne != null -> "Mise à jour en attente"
    else -> "À jour"
}

private fun EtatSauvegarde.explication(): String = when (panne) {
    Panne.PERDUE -> "Android ne laisse plus Trousseau écrire dans ce fichier. Retrouvez-le dans Drive pour continuer."
    Panne.PRISE -> "Ce fichier contient maintenant la sauvegarde d'un autre téléphone. Activez-en une nouvelle pour celui-ci."
    Panne.AUTRE_CLE -> "Le coffre a une nouvelle clé. Choisissez de nouveau une question et un mot de passe."
    Panne.GARDEE -> "Des fiches ont été perdues sur ce téléphone, et la sauvegarde les a encore : Trousseau n'y touche plus. " +
        "Restaurez-la pour les retrouver."
    Panne.MUETTE ->
        if (alerte()) "Le fichier ne répond plus. Si le réseau marche, il a peut-être été supprimé : choisissez un autre endroit."
        else "Le fichier ne répond pas, souvent faute de réseau. Trousseau réessaie tout seul."
    null ->
        if (alerte()) "Le téléphone n'a pas encore laissé Trousseau s'en occuper. Touchez « Réessayer »."
        else if (!aJour) "Trousseau s'en occupe dans un instant."
        else if (dansGoogleDrive) "Dernier changement confié à Google Drive le ${jour(quand)} à ${heure(quand)}. Drive l'envoie ensuite, parfois seulement en Wi-Fi."
        else "Dernier changement copié le ${jour(quand)} à ${heure(quand)}."
}

/** Où aller, sur un ordinateur. */
private fun EtatSauvegarde.ouLOuvrir() =
    if (dansGoogleDrive) "allez sur drive.google.com et ouvrez « $nom ». Si la page ne s'affiche pas, téléchargez le fichier, puis ouvrez-le."
    else "ouvrez « $nom » là où vous l'avez rangé."

/** Jamais « supprimez-le » : l'ancien fichier peut être le seul à avoir encore certaines fiches. [avant] : où en était l'ancienne. */
private fun lequelOuvrir(avant: EtatSauvegarde) = when (avant.panne) {
    Panne.PRISE -> "L'ancien fichier, lui, est la sauvegarde de l'autre téléphone : gardez les deux."
    Panne.GARDEE -> "S'il y a deux fichiers de ce nom, ouvrez le plus récent, et gardez l'autre : il a encore les fiches perdues sur ce téléphone."
    else -> "S'il y a deux fichiers de ce nom, ouvrez le plus récent."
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

/** Il y a quelque chose à faire, ou à savoir : la ligne « Sauvegarde » passe devant les fiches. */
internal fun EtatSauvegarde.appelle() = changement || alerte()

/** La ligne « Sauvegarde » de l'accueil et des réglages. */
@Composable
internal fun RangeeDeSauvegarde(coffre: Coffre, ouvrir: () -> Unit) {
    val etat by coffre.sauvegarde.etat.collectAsState()
    val enBref = if (etat?.changement == true) "Changement interrompu" else etat?.enBref() ?: "Pas encore activée"
    val alerte = etat?.appelle() == true
    Rangee(
        "Sauvegarde", Modifier.repere("sauvegarde"), detail = if (alerte) "" else enBref, alerte = if (alerte) enBref else "",
        icone = R.drawable.trousseau_sauvegarder, lignesDuDetail = Int.MAX_VALUE, action = ouvrir,
    )
}

private const val SI_DRIVE_MANQUE = "Si Drive n'est pas affiché, touchez ☰ en haut à gauche, puis Drive. S'il n'est pas dans la liste, " +
    "ouvrez une fois l'appli Drive, puis revenez ici."

/** La fenêtre de fichiers s'ouvre là s'il y a Google Drive. Sinon, Android l'ouvre où elle était la dernière fois. */
private val DRIVE = DocumentsContract.buildRootUri("com.google.android.apps.docs.storage", "acc=1")

private object NouveauFichier : ActivityResultContracts.CreateDocument("text/html") {
    override fun createIntent(context: Context, input: String) =
        super.createIntent(context, input).putExtra(DocumentsContract.EXTRA_INITIAL_URI, DRIVE)
}

private object UnFichier : ActivityResultContracts.OpenDocument() {
    override fun createIntent(context: Context, input: Array<String>) =
        super.createIntent(context, input).putExtra(DocumentsContract.EXTRA_INITIAL_URI, DRIVE)
}

@Composable
fun EcranSauvegarde(coffre: Coffre, gardien: Gardien, retour: () -> Unit) {
    val contexte = LocalContext.current
    val cycle = LocalLifecycleOwner.current
    val etat by coffre.etat.collectAsState()
    val sauvegarde by coffre.sauvegarde.etat.collectAsState()
    val en = viewModel { SauvegardeEnCours(coffre, contexte) }

    // Une fenêtre du système (empreinte, choix d'un fichier) est devant : un second toucher n'en ouvre pas une autre.
    var ailleurs by remember { mutableStateOf(false) }
    var retrouver by rememberSaveable { mutableStateOf(false) } // le fichier choisi est celui de la sauvegarde, pas un à restaurer
    val occupe = ailleurs || en.occupe
    val endroit = rememberLauncherForActivityResult(NouveauFichier) {
        ailleurs = false
        en.rangerA(it)
    }
    val fichier = rememberLauncherForActivityResult(UnFichier) {
        ailleurs = false
        if (it != null) if (retrouver) en.retrouver(it) else en.lire(it)
    }
    fun ouvrir(quoi: () -> Unit) {
        if (ailleurs || en.occupe) return
        ailleurs = true
        quoi()
    }
    fun choisirLEndroit() = ouvrir { endroit.launch(SauvegardeAuto.NOM) }
    fun choisirLeFichier(leMeme: Boolean) = ouvrir { retrouver = leMeme; fichier.launch(arrayOf("*/*")) }
    fun demanderLEmpreinte(pour: String, sinon: () -> Unit = {}, faire: (ByteArray) -> Unit) = ouvrir {
        gardien.demander("Trousseau", pour, sinon = { ailleurs = false; sinon() }) { cle -> ailleurs = false; faire(cle) }
    }

    LaunchedEffect(en.ouverte) {
        if (en.ouverte != null) cycle.withResumed {
            en.prendreLOuverte()?.let { ouverte -> demanderLEmpreinte("Restaurer une sauvegarde", en::sansEmpreinte) { en.importer(it, ouverte) } }
        }
    }
    LaunchedEffect(sauvegarde?.changement) { en.signalerUnChangementInterrompu() }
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
        etape is Etape.Fermer -> PageDeSaisie(
            if (etape.changement) "Question et mot de passe" else "Activer la sauvegarde", en, occupe,
            listOf(
                Saisie(
                    Case.QUESTION, "Question secrète", "Elle s'affiche quand on ouvre la sauvegarde. Par exemple : Quel était le surnom de ma grand-mère ?",
                    KeyboardOptions(KeyboardCapitalization.Sentences, imeAction = ImeAction.Next),
                ),
                Saisie(Case.REPONSE, "Réponse", "Les majuscules, les accents et les espaces ne comptent pas.", SECRETE.copy(imeAction = ImeAction.Next)),
                Saisie(
                    Case.MOT_DE_PASSE, "Mot de passe de la sauvegarde",
                    "${PageDeSauvegarde.MOT_DE_PASSE_MIN} caractères au moins. Il ne doit servir nulle part ailleurs. Par exemple, quatre mots sans rapport.",
                ),
            ),
            fin = "Il faudra la réponse et le mot de passe. Notez-les sur un papier, chez vous : sans les deux, personne ne peut ouvrir la sauvegarde.",
        ) { if (en.toutEstBon()) demanderLEmpreinte("Préparer la sauvegarde", faire = en::preparer) }
        etape is Etape.Ranger -> PageDeLEndroit(en, occupe, ::choisirLEndroit)
        etape is Etape.Repondre -> PageDeSaisie(
            "Restaurer une sauvegarde", en, occupe,
            listOf(
                Saisie(Case.REPONSE, "Votre réponse", clavier = SECRETE.copy(imeAction = ImeAction.Next)),
                Saisie(Case.MOT_DE_PASSE, "Mot de passe de la sauvegarde", "Dans les deux, les majuscules, les accents et les espaces ne comptent pas."),
            ),
            debut = etape.page.question, continuer = en::ouvrir,
        )
        etape is Etape.DonnerPhrase -> PageDeSaisie(
            "Restaurer une sauvegarde", en, occupe,
            listOf(Saisie(
                Case.MOT_DE_PASSE, "Phrase de la sauvegarde",
                if (etape.duCoffreWeb) "Le code principal de l'ancien coffre." else "Celle que vous avez notée en faisant la sauvegarde.",
            )),
            continuer = en::ouvrir,
        )
        else -> OuEnEstElle(sauvegarde, coffre.fiches.isEmpty(), en, occupe, retour, ::choisirLeFichier)
    }

    when (val avis = en.avis) {
        null -> {}
        is Avis.Activee -> Message(
            "Sauvegarde activée.",
            "Gardez la réponse et le mot de passe sur un papier, chez vous. Puis essayez la sauvegarde : sur un ordinateur, ${sauvegarde?.ouLOuvrir()}" +
                avis.avant?.let { " " + lequelOuvrir(it) }.orEmpty(),
            en::avisLu,
        )
        Avis.Changee -> Message(
            "Sauvegarde changée.",
            "Elle s'ouvre maintenant avec la réponse et le mot de passe que vous venez d'écrire. Notez-les à la place des anciens. " +
                "Les copies déjà téléchargées, et les versions que Drive garde un mois, s'ouvrent encore avec les anciens.",
            en::avisLu,
        )
        Avis.ChangementInterrompu -> Message(
            "Changement interrompu.",
            "Il n'est pas allé au bout. La sauvegarde s'ouvre peut-être encore avec l'ancienne réponse et l'ancien mot de passe : gardez-les, " +
                "puis recommencez.",
            en::avisLu,
        )
        Avis.Retrouvee -> Message("Sauvegarde retrouvée.", "Trousseau la tient de nouveau à jour.", en::avisLu)
        Avis.NonChangee -> Message(
            "Rien n'a changé.", "Le fichier n'a pas pu être réécrit. Vérifiez que le téléphone a du réseau, puis réessayez.", en::avisLu,
        )
        Avis.NonEnregistree -> Confirmation(
            "Sauvegarde non enregistrée.", "Elle n'a pas pu être enregistrée à cet endroit. Vérifiez que le téléphone a du réseau, ou choisissez un autre endroit.",
            "Choisir un endroit", "Annuler", danger = false, fermer = en::avisLu, faire = ::choisirLEndroit,
        )
        Avis.SurLeTelephone -> Confirmation(
            "Pas sur ce téléphone.", "Ce fichier serait perdu avec le téléphone. Choisissez Drive.",
            "Choisir un endroit", "Annuler", danger = false, fermer = en::avisLu, faire = ::choisirLEndroit,
        )
        Avis.CopieDuTelephone -> Confirmation(
            "Pas cette copie.", "Ce fichier est sur le téléphone : il serait perdu avec lui. Choisissez celui qui est dans Drive.",
            "Choisir un autre fichier", "Annuler", danger = false, fermer = en::avisLu,
        ) { choisirLeFichier(true) }
        is Avis.DejaUneSauvegarde -> Confirmation(
            "Une sauvegarde est déjà là.", "Ce fichier contient une autre sauvegarde. Restaurez-la d'abord : Trousseau pourra continuer dans le même fichier.",
            "La restaurer", "Annuler", danger = false, fermer = en::avisLu,
        ) { en.lire(avis.adresse) }
        Avis.Interrompue -> Message(
            "Sauvegarde non enregistrée.", "Le téléphone a fermé Trousseau pendant que vous choisissiez l'endroit. Recommencez.", en::avisLu,
        )
        Avis.PasUneSauvegarde -> Confirmation(
            "Fichier non reconnu.", "Ce fichier n'est pas une sauvegarde de Trousseau, ou il est abîmé.",
            "Choisir un autre fichier", "Annuler", danger = false, fermer = en::avisLu,
        ) { choisirLeFichier(retrouver) }
        Avis.FichierPasLu -> Confirmation(
            "Fichier illisible.", "Ce fichier n'a pas pu être lu. S'il est en ligne, vérifiez que le téléphone a du réseau.",
            "Choisir un autre fichier", "Annuler", danger = false, fermer = en::avisLu,
        ) { choisirLeFichier(retrouver) }
        Avis.PlusDePlace -> Message("Sauvegarde non restaurée.", InviteEmpreinte.PLUS_DE_PLACE, en::avisLu)
        is Avis.Restauree ->
            if (avis.suite == null) Message("Sauvegarde restaurée.", avis.bilan.enPhrase()) { en.avisLu(); retour() }
            else Confirmation(
                "Sauvegarde restaurée.",
                avis.bilan.enPhrase() + " Trousseau peut maintenant tenir ce fichier à jour, avec la même question et le même mot de passe. " +
                    "Touchez « Non » seulement si vous avez un autre téléphone avec Trousseau.",
                "Continuer", "Non", danger = false, fermer = en::avisLu,
            ) { en.continuer(avis.suite) }
    }
}

@Composable
private fun OuEnEstElle(
    etat: EtatSauvegarde?, coffreVide: Boolean, en: SauvegardeEnCours, occupe: Boolean, retour: () -> Unit, choisirLeFichier: (leMeme: Boolean) -> Unit,
) = Page("Sauvegarde", retour, defile = true) {
    var arreter by remember { mutableStateOf(false) }

    @Composable
    fun Bouton(texte: String, repere: String, premier: Boolean, action: () -> Unit) =
        if (premier) BoutonPrincipal(texte, Modifier.repere(repere), actif = !occupe, action = action)
        else BoutonSecondaire(texte, Modifier.fillMaxWidth().repere(repere), actif = !occupe, action = action)

    Column(Modifier.padding(horizontal = Marge, vertical = 20.dp), Arrangement.spacedBy(12.dp)) {
        if (etat == null) {
            if (coffreVide) { // un téléphone neuf, peut-être après une perte
                Paragraphe("Votre sauvegarde est dans Google Drive ? Restaurez-la : dans la fenêtre d'Android, touchez Mon Drive, puis « ${SauvegardeAuto.NOM} ».")
                Paragraphe(SI_DRIVE_MANQUE, Modifier.padding(bottom = 8.dp), couleur = MaterialTheme.colorScheme.onSurfaceVariant)
                Bouton("Restaurer une sauvegarde", "restaurer", premier = true) { choisirLeFichier(false) }
            } else {
                Paragraphe("Le coffre n'existe que sur ce téléphone. Si vous le perdez, vos fiches sont perdues avec lui.")
                Paragraphe(
                    "Trousseau peut en garder une copie chiffrée dans votre Google Drive, et la tenir à jour tout seul. Sur un ordinateur, elle s'ouvre " +
                        "avec la réponse à une question secrète et un mot de passe.",
                    Modifier.padding(bottom = 8.dp),
                )
            }
            Bouton("Activer la sauvegarde", "activer", premier = !coffreVide) { en.commencer() }
        } else {
            Column(Modifier.padding(bottom = 8.dp).repere("etat_sauvegarde"), Arrangement.spacedBy(4.dp)) {
                Paragraphe(
                    etat.enBref(), style = MaterialTheme.typography.titleLarge,
                    couleur = if (etat.alerte()) MaterialTheme.colorScheme.error else LocalContentColor.current,
                )
                Paragraphe(etat.explication())
                if (etat.panne == Panne.PERDUE) Paragraphe(SI_DRIVE_MANQUE, couleur = MaterialTheme.colorScheme.onSurfaceVariant)
            }
            when (etat.panne) {
                null ->
                    if (etat.alerte()) Bouton("Réessayer", "reessayer", premier = true, action = en::reessayer)
                    else Encart("En cas de perte du téléphone", Modifier.padding(bottom = 8.dp)) {
                        Paragraphe("Sur un ordinateur, ${etat.ouLOuvrir()}")
                        if (etat.dansGoogleDrive) Paragraphe(
                            "Pour ouvrir Drive sans ce téléphone, gardez aussi sur papier le mot de passe de votre compte Google et un de ses codes de secours."
                        )
                    }
                Panne.MUETTE -> {
                    Bouton("Réessayer", "reessayer", premier = true, action = en::reessayer)
                    if (etat.alerte()) Bouton("Choisir un autre endroit", "endroit", premier = false, action = en::changerDEndroit)
                }
                Panne.PERDUE -> {
                    Bouton("Retrouver le fichier", "retrouver", premier = true) { choisirLeFichier(true) }
                    Bouton("Choisir un autre endroit", "endroit", premier = false, action = en::changerDEndroit)
                }
                Panne.PRISE -> Bouton("Activer la sauvegarde", "activer", premier = true) { en.commencer() }
                Panne.AUTRE_CLE -> Bouton("Activer de nouveau", "activer", premier = true) { en.commencer(changement = !coffreVide) }
                Panne.GARDEE -> {
                    Bouton("Restaurer cette sauvegarde", "restaurer_celle_ci", premier = true) { en.lire(etat.adresse) }
                    Bouton("En activer une nouvelle", "activer", premier = false) { en.commencer() }
                }
            }
            if (etat.panne?.definitive != true && !coffreVide) // refaire le fichier d'un coffre vidé, ce serait en effacer les dernières fiches
                Bouton("Changer la question ou le mot de passe", "changer", premier = false) { en.commencer(changement = true) }
        }
        if (etat != null || !coffreVide) Bouton("Restaurer une sauvegarde", "restaurer", premier = false) { choisirLeFichier(false) }
        if (etat != null) BoutonDiscret("Arrêter la sauvegarde", Modifier.repere("arreter")) { if (!occupe) arreter = true }
        en.attente?.let { Attente(it) }
    }
    if (arreter) Confirmation(
        "Arrêter la sauvegarde ?", "Trousseau ne tiendra plus le fichier à jour. Il reste où il est : vous pourrez encore l'ouvrir, ou le supprimer.",
        "Arrêter", "Annuler", fermer = { arreter = false }, faire = en::arreter,
    )
}

@Composable
private fun PageDeLEndroit(en: SauvegardeEnCours, occupe: Boolean, choisir: () -> Unit) = Page("Dans Google Drive", en::abandonner, defile = true, bas = {
    en.attente?.let { Attente(it) }
    BoutonPrincipal("Choisir l'endroit", Modifier.repere("endroit"), actif = !occupe, action = choisir)
}) {
    Column(Modifier.padding(horizontal = Marge, vertical = 20.dp), Arrangement.spacedBy(12.dp)) {
        Paragraphe("Tout est prêt. Il reste à choisir où garder le fichier : une fenêtre d'Android va s'ouvrir.")
        Paragraphe("1. Si Drive n'est pas affiché, touchez ☰ en haut à gauche, puis Drive.")
        Paragraphe("2. Touchez Mon Drive, puis Enregistrer.")
        Paragraphe("Si Drive n'est pas dans la liste, ouvrez une fois l'appli Drive, puis revenez ici.", couleur = MaterialTheme.colorScheme.onSurfaceVariant)
    }
}

private class Saisie(val case: Case, val nom: String, val aide: String? = null, val clavier: KeyboardOptions = SECRETE)

/** Le clavier n'apprend pas ce qui s'écrit ici, et ne le corrige pas. */
private val SECRETE = KeyboardOptions(autoCorrectEnabled = false, keyboardType = KeyboardType.Password, imeAction = ImeAction.Done)

@Composable
private fun PageDeSaisie(
    titre: String, en: SauvegardeEnCours, occupe: Boolean, saisies: List<Saisie>, debut: String? = null, fin: String? = null, continuer: () -> Unit,
) {
    SecretALEcran()
    val places = remember { Case.entries.associateWith { FocusRequester() } }
    val dessus = 16.dp * LocalDensity.current.fontScale // en très grands caractères, le nom du champ déborde d'une ligne au-dessus
    val fautive = saisies.firstOrNull { en.erreur(it.case) != null }?.case
    LaunchedEffect(Unit) { places.getValue((saisies.find { en.texte(it.case).isEmpty() } ?: saisies.first()).case).requestFocus() }
    LaunchedEffect(fautive) { if (fautive != null) places.getValue(fautive).requestFocus() } // et le clavier revient avec chaque erreur
    Page(titre, en::abandonner, defile = true, bas = {
        (en.attente ?: en.rappel)?.let { Attente(it) }
        BoutonPrincipal("Continuer", Modifier.repere("continuer"), actif = !occupe, action = continuer)
    }) {
        Column(Modifier.padding(start = Marge, top = dessus, end = Marge, bottom = 16.dp), Arrangement.spacedBy(12.dp)) {
            if (debut != null) Paragraphe(debut, style = MaterialTheme.typography.titleLarge)
            for (s in saisies) {
                val erreur = en.erreur(s.case)
                Champ(
                    s.nom, en.texte(s.case), { if (!occupe) en.ecrire(s.case, it) },
                    Modifier.focusRequester(places.getValue(s.case)).focusProperties { canFocus = !occupe } // pendant le calcul, le clavier se ferme
                        .repere(s.case.name.lowercase()).semantics { if (erreur != null) liveRegion = LiveRegionMode.Polite }, // TalkBack la lit aussitôt
                    clavier = s.clavier, aide = s.aide, erreur = erreur, uneLigne = false,
                )
            }
            if (fin != null) Paragraphe(fin)
        }
    }
}

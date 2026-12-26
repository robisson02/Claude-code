// SPDX-License-Identifier: GPL-3.0-only
//
// Pont entre HeliBoard et le moteur Correcteur Réel (paquet fr.correcteurreel, copié depuis clavier/moteur).
//
// Toute la logique est dans fr.correcteurreel.Saisie, testée sans Android (clavier/moteur/src/test/.../SaisieTest.kt) ;
// ce pont ne fait que charger le dictionnaire, traduire les objets de HeliBoard et protéger le clavier :
//   - le moteur ne travaille que pour une disposition française, une fois son dictionnaire chargé ;
//     sinon chaque fonction renvoie null ou ne fait rien, et HeliBoard se comporte comme d'habitude,
//     sauf la protection des sites et des e-mails, qui n'a pas besoin du dictionnaire ;
//   - toute erreur du moteur est rattrapée ici pour ne jamais faire planter le clavier.

package helium314.keyboard.latin.correcteur

import android.content.Context
import fr.correcteurreel.Avis
import fr.correcteurreel.Correcteur
import fr.correcteurreel.Lexique
import fr.correcteurreel.ProfilUtilisateur
import fr.correcteurreel.RemplacementFin
import fr.correcteurreel.Saisie
import fr.correcteurreel.SuiviAdresse
import fr.correcteurreel.adresseEntiere
import fr.correcteurreel.debutColle
import fr.correcteurreel.finCollee
import fr.correcteurreel.finitParUneAdresse
import fr.correcteurreel.forme
import fr.correcteurreel.suitUnNombre
import helium314.keyboard.compat.isUserLocked
import helium314.keyboard.latin.NgramContext
import helium314.keyboard.latin.SuggestedWords
import helium314.keyboard.latin.SuggestedWords.SuggestedWordInfo
import helium314.keyboard.latin.dictionary.Dictionary
import helium314.keyboard.latin.settings.SettingsValues
import helium314.keyboard.latin.utils.InputTypeUtils
import helium314.keyboard.latin.utils.Log
import kotlinx.serialization.json.Json
import java.io.File
import kotlin.concurrent.thread

object CorrecteurReel {
    private const val TAG = "CorrecteurReel"
    private const val FICHIER_PROFIL = "correcteur-reel-profil.json"
    /** Nombre de caractères relus avant le curseur pour la grammaire. */
    const val LONGUEUR_RELUE = 300

    // Le moteur est appelé depuis le fil de l'interface et depuis celui des suggestions : un seul à la fois.
    private val verrou = Any()
    @Volatile private var saisie: Saisie? = null
    @Volatile private var chargementLance = false
    private var fichierProfil: File? = null
    private var aSauvegarder = false

    /** Source des suggestions du moteur dans la barre de HeliBoard. */
    @JvmField val dictionnaire: Dictionary = Dictionary.PhonyDictionary("correcteur_reel")

    /** Charge le dictionnaire en arrière-plan : le clavier reste utilisable pendant ce temps. */
    @JvmStatic
    fun initialiser(context: Context) {
        if (chargementLance) return
        chargementLance = true
        val app = context.applicationContext
        thread(name = TAG, isDaemon = true) {
            try {
                val debut = System.currentTimeMillis()
                val lexique = Lexique()
                // L'outil de construction d'Android décompresse les ressources « .gz » et leur retire cette extension :
                // lexique-fr.tsv.gz, copié par construire-apk.sh, s'appelle lexique-fr.tsv dans l'APK.
                app.assets.open("correcteur/lexique-fr.tsv").bufferedReader().useLines { lignes -> lignes.forEach(lexique::charger) }
                app.assets.open("correcteur/complements.tsv").use { lexique.charger(it.bufferedReader().readText()) }
                lexique.finaliser()
                // Avant le premier déverrouillage du téléphone, le profil ne se lit pas : il ne faut pas non plus écrire
                // par-dessus. Le clavier est relancé une fois le téléphone déverrouillé.
                val illisible = isUserLocked(app)
                val fichier = File(app.filesDir, FICHIER_PROFIL)
                val profil = if (fichier.exists()) {
                    ProfilUtilisateur.importer(Json.parseToJsonElement(fichier.readText()), lexique)
                } else {
                    ProfilUtilisateur(lexique)
                }
                synchronized(verrou) {
                    fichierProfil = fichier.takeUnless { illisible }
                    saisie = Saisie(Correcteur(lexique, profil))
                }
                Log.i(TAG, "dictionnaire chargé en ${System.currentTimeMillis() - debut} ms")
            } catch (e: Throwable) {
                Log.e(TAG, "impossible de charger le correcteur", e)
            }
        }
    }

    /** Enregistre ce que le clavier a appris (en arrière-plan). */
    @JvmStatic
    fun sauvegarder() {
        retenirAdresse()
        val (json, fichier) = synchronized(verrou) {
            if (!aSauvegarder) return
            aSauvegarder = false
            (saisie?.correcteur?.profil?.exporter()?.toString() ?: return) to (fichierProfil ?: return)
        }
        thread(name = "$TAG-sauvegarde") {
            try {
                val temporaire = File(fichier.parentFile, fichier.name + ".tmp")
                temporaire.writeText(json)
                temporaire.renameTo(fichier)
            } catch (e: Throwable) {
                Log.e(TAG, "sauvegarde impossible", e)
            }
        }
    }

    /**
     * Après une restauration de sauvegarde : reprend les mots appris de la sauvegarde.
     * Si elle n'en contenait pas, garde ceux en mémoire et les réécrit, pour ne rien perdre.
     */
    @JvmStatic
    fun recharger() {
        synchronized(verrou) {
            val correcteur = saisie?.correcteur ?: return
            val fichier = fichierProfil ?: return
            try {
                if (fichier.exists()) {
                    correcteur.profil = ProfilUtilisateur.importer(Json.parseToJsonElement(fichier.readText()), correcteur.lexique)
                    aSauvegarder = false
                } else {
                    aSauvegarder = true
                }
            } catch (e: Throwable) {
                Log.e(TAG, "profil restauré illisible", e)
                aSauvegarder = true
            }
        }
        sauvegarder()
    }

    /** Le moteur ne travaille que pour une disposition française, si l'utilisateur ne l'a pas désactivé. */
    @JvmStatic
    fun actif(sv: SettingsValues): Boolean = sv.mCorrecteurReel && sv.mLocale.language == "fr" && saisie != null

    /** Pas d'apprentissage en navigation privée, dans les champs de mot de passe, ni si l'utilisateur l'a refusé. */
    private fun peutApprendre(sv: SettingsValues) = !sv.mIncognitoModeEnabled && sv.mUsePersonalizedDicts

    private inline fun <T> sansPlanter(defaut: T, action: () -> T): T = try {
        action()
    } catch (e: Throwable) {
        Log.e(TAG, "erreur du correcteur", e)
        defaut
    }

    private inline fun <T> securise(defaut: T, action: (Saisie) -> T): T =
        sansPlanter(defaut) { synchronized(verrou) { saisie?.let(action) ?: defaut } }

    private fun motPrecedent(ngram: NgramContext): String? = ngram.getNthPrevWord(1)?.toString()

    // --- Pendant la frappe : barre de suggestions et décision de corriger ------------------------

    /** [natives] : les suggestions de HeliBoard. */
    @JvmStatic
    fun avis(sv: SettingsValues, tape: String, ngram: NgramContext, natives: List<SuggestedWordInfo>): Avis? {
        if (tape.isEmpty() || !actif(sv)) return null
        return securise<Avis?>(null) {
            it.avis(tape, motPrecedent(ngram), ngram.isBeginningOfSentenceContext, natives.map(SuggestedWordInfo::mWord),
                natives.any { n -> n.mWord.equals(tape, ignoreCase = true) && n.mSourceDict.mDictType == Dictionary.TYPE_MAIN })
        }
    }

    /** Place les propositions du moteur en tête de la liste de suggestions de HeliBoard. */
    @JvmStatic
    fun ajouterPropositions(liste: ArrayList<SuggestedWordInfo>, avis: Avis, ngram: NgramContext) {
        if (avis.propositions.isEmpty()) return
        val contexte = ngram.extractPrevWordsContext()
        liste.removeAll { it.mWord in avis.propositions }
        liste.addAll(0, avis.propositions.mapIndexed { i, mot ->
            val auto = i == 0 && avis.correction == mot
            SuggestedWordInfo(
                mot, contexte, SuggestedWordInfo.MAX_SCORE - 1 - i,
                if (auto) SuggestedWordInfo.KIND_CORRECTION or SuggestedWordInfo.KIND_FLAG_APPROPRIATE_FOR_AUTO_CORRECTION
                else SuggestedWordInfo.KIND_CORRECTION,
                dictionnaire, SuggestedWordInfo.NOT_AN_INDEX, SuggestedWordInfo.NOT_A_CONFIDENCE,
            )
        })
    }

    /** Vrai si la première suggestion est la correction automatique décidée par le moteur. */
    @JvmStatic
    fun estCorrectionDuMoteur(info: SuggestedWordInfo?, avis: Avis): Boolean {
        val correction = avis.correction ?: return false
        return info != null && info.mSourceDict === dictionnaire && forme(info.mWord) == forme(correction)
    }

    /**
     * « alamaison » est un oubli, « laplacedesartisans » un nom de site ou un pseudo : à partir de trois espaces à ajouter, la
     * bande propose de séparer, mais rien ne se fait tout seul.
     */
    @JvmStatic
    fun separeTrop(sv: SettingsValues, tape: String, info: SuggestedWordInfo?): Boolean =
        enFrancais(sv) && info != null && info.mWord.count { it == ' ' } - tape.count { it == ' ' } > ESPACES_OUBLIEES

    private const val ESPACES_OUBLIEES = 2

    /** Remplacement à faire avant le curseur : tout ce qui suit [debut] devient [nouvelleFin]. */
    class Remplacement(@JvmField val debut: Int, @JvmField val nouvelleFin: String)

    private fun RemplacementFin.pourHeliBoard() = Remplacement(debut, nouvelleFin)

    // --- Sites et e-mails --------------------------------------------------------------------------
    //
    // Pour toute disposition française, même sans le moteur : HeliBoard corrige déjà de lui-même.
    // Ces fonctions ne sont appelées que depuis le fil de l'interface.

    private val adresse = SuiviAdresse()

    private fun enFrancais(sv: SettingsValues) = sv.mLocale.language == "fr"

    /**
     * À la fin d'un mot : ce qu'il faut écrire. [mot] est la correction prévue, ou le mot tapé s'il n'y en a pas.
     * Dans un site ou un e-mail, c'est le mot tapé ; sinon la correction, accordée avec ce qui précède.
     * Elle passe par le même chemin que la correction automatique : un retour arrière l'annule.
     */
    @JvmStatic
    fun motAEcrire(sv: SettingsValues, texteAvant: CharSequence?, tape: String, mot: String, separateur: String): String {
        if (!enFrancais(sv) || texteAvant == null) return mot
        val texte = texteAvant.toString()
        return sansPlanter(mot) {
            if (adresse.dansUneAdresse(texte, separateur) || suitUnNombre(texte.removeSuffix(tape), tape)) tape
            else adresse.motAEcrire(texte, tape, accorder(sv, texte, tape, mot, separateur), separateur)
        }
    }

    /** Un mot vient d'être écrit à la fin de [texteAvant] : faux s'il fait partie d'un site ou d'un e-mail. */
    @JvmStatic
    fun aRetenir(sv: SettingsValues, texteAvant: CharSequence?, separateur: String): Boolean =
        !enFrancais(sv) || texteAvant == null || sansPlanter(true) { adresse.aRetenir(texteAvant.toString(), separateur) }

    /** HeliBoard vient d'ajouter de lui-même une espace après un mot choisi dans la barre. */
    @JvmStatic
    fun espaceAjoutee(sv: SettingsValues, texteAvant: CharSequence?) {
        if (enFrancais(sv) && texteAvant != null) sansPlanter(Unit) { adresse.espaceAjoutee(texteAvant.toString()) }
    }

    /**
     * Après chaque caractère : « téléphone.fr » redevient « telephone.fr », puisque c'était un site.
     * [enCours], le mot en cours de frappe à la fin de [texteAvant], reste le même.
     */
    @JvmStatic
    fun adresseApresTouche(sv: SettingsValues, texteAvant: CharSequence?, enCours: String): Remplacement? {
        if (!enFrancais(sv) || texteAvant == null) return null
        return sansPlanter(null) { adresse.apresTouche(texteAvant.toString(), enCours)?.pourHeliBoard() }
    }

    /**
     * Dans une adresse, la bande ne propose pas de la couper (« la place des artisans ») et n'annonce pas de correction :
     * il n'y en aura pas. Une adresse entière n'a plus rien à compléter : « org » n'est pas le début d'« organisé ».
     * Une adresse déjà tapée revient dès ses premières lettres, sans jamais s'écrire d'elle-même.
     * [avant] et [apres] : le texte autour du curseur.
     */
    @JvmStatic
    fun suggestionsEtAdresses(sv: SettingsValues, avant: CharSequence?, apres: CharSequence?, mots: SuggestedWords?): SuggestedWords? {
        if (mots == null || !enFrancais(sv)) return mots
        val colle = finCollee(avant) + debutColle(apres)
        val dansUneAdresse = InputTypeUtils.isUriOrEmailType(sv.mInputAttributes.mInputType) || finitParUneAdresse(colle)
        val tape = mots.mTypedWordInfo?.mWord.orEmpty()
        val entiere = tape.isNotEmpty() && adresseEntiere(colle) != null
        val garderLeMot = dansUneAdresse || (tape.isNotEmpty() && suitUnNombre(colle.removeSuffix(tape), tape))
        val connue = if (colle.length < DEBUT_ADRESSE || colle != mots.mTypedWordInfo?.mWord || !actif(sv)) null
            else securise<String?>(null) { it.correcteur.profil.adresseCommencantPar(colle) }
        val gardes = (0 until mots.size()).map(mots::getInfo).filterNotTo(ArrayList()) {
            (entiere && it.mWord != tape) || (dansUneAdresse && ' ' in it.mWord) ||
                (it.mSourceDict === dictionnaire && it.isKindOf(SuggestedWordInfo.KIND_COMPLETION))
        }
        if (!garderLeMot && connue == null && gardes.size == mots.size()) return mots
        // La troisième place : la bande la montre, et la correction automatique est à la deuxième.
        if (connue != null) gardes.add(minOf(2, gardes.size), SuggestedWordInfo(connue, "", 0, SuggestedWordInfo.KIND_COMPLETION,
            dictionnaire, SuggestedWordInfo.NOT_AN_INDEX, SuggestedWordInfo.NOT_A_CONFIDENCE))
        return SuggestedWords(gardes, mots.mRawSuggestions, mots.mTypedWordInfo, mots.mTypedWordValid, mots.mWillAutoCorrect && !garderLeMot,
            mots.mIsObsoleteSuggestions, mots.mInputStyle, mots.mSequenceNumber)
    }

    /** Combien de lettres taper pour revoir une adresse. */
    private const val DEBUT_ADRESSE = 3

    /** Le site ou l'e-mail qui précède le curseur, retenu dès que la personne passe à la suite sans l'avoir effacé. */
    private var adresseTapee: String? = null

    /** Après chaque caractère ou mot choisi. [avant] : le texte avant le curseur, sans les valeurs du coffre. */
    @JvmStatic
    fun suivreAdresse(sv: SettingsValues, avant: CharSequence?) {
        val morceau = finCollee(avant)
        if (adresseTapee?.let { morceau.startsWith(it, ignoreCase = true) } == false) retenirAdresse()
        adresseTapee = if (actif(sv) && peutApprendre(sv)) adresseEntiere(morceau) else null
    }

    /** La touche effacer. */
    @JvmStatic
    fun adresseEffacee() { adresseTapee = null }

    private fun retenirAdresse() {
        val adresse = adresseTapee ?: return
        adresseTapee = null
        securise(Unit) {
            it.correcteur.profil.retenirAdresse(adresse)
            aSauvegarder = true
        }
    }

    /** Le coffre écrit dans le champ : rien de ce qui était prévu pour la frappe d'avant ne doit toucher à sa valeur. */
    @JvmStatic
    fun oublierAdresse() = adresse.oublier()

    // --- Grammaire ---------------------------------------------------------------------------------

    /** À la fin d'un mot : l'accorde avec ce qui précède (« ils mange » → « ils mangent »). */
    private fun accorder(sv: SettingsValues, texteAvant: String, tape: String, mot: String, separateur: String): String {
        if (!actif(sv) || !sv.mCorrecteurReelGrammaire) return mot
        return securise(mot) { it.accorder(texteAvant, tape, mot, separateur) }
    }

    /** Après chaque mot : corrige les mots qui le précèdent (« je vais a paris » → « à paris »). */
    @JvmStatic
    fun grammaireApresMot(sv: SettingsValues, texteAvant: CharSequence?): Remplacement? {
        if (!actif(sv) || !sv.mCorrecteurReelGrammaire || texteAvant == null) return null
        return securise<Remplacement?>(null) { it.grammaireApresMot(texteAvant.toString())?.pourHeliBoard() }
    }

    // --- Apprentissage -------------------------------------------------------------------------------

    /** Appui long sur une proposition. */
    @JvmStatic
    fun oublier(mot: String) = securise(Unit) {
        it.correcteur.profil.oublier(mot)
        aSauvegarder = true
    }

    /** Les suggestions personnelles sont désactivées : comme HeliBoard, on efface ce qui a été appris. */
    @JvmStatic
    fun toutOublier() = securise(Unit) {
        it.correcteur.profil = ProfilUtilisateur(it.correcteur.lexique)
        aSauvegarder = false
        fichierProfil?.delete()
    }

    /** Un mot vient d'être écrit. [garde] : l'utilisateur a choisi le mot exactement comme il l'avait tapé. */
    @JvmStatic
    fun motEcrit(sv: SettingsValues, ecrit: String, garde: Boolean, ngram: NgramContext) {
        if (!actif(sv) || !peutApprendre(sv) || ecrit.isEmpty()) return
        securise(Unit) {
            it.motEcrit(ecrit, garde, motPrecedent(ngram), ngram.isBeginningOfSentenceContext)
            aSauvegarder = true
        }
    }

    /** L'utilisateur a annulé une correction (retour arrière juste après) : le moteur s'en souvient. */
    @JvmStatic
    fun correctionAnnulee(sv: SettingsValues, tape: String, correction: String, ngram: NgramContext) {
        if (!actif(sv)) return
        securise(Unit) {
            val apprendre = peutApprendre(sv)
            it.correctionAnnulee(tape, correction, motPrecedent(ngram), ngram.isBeginningOfSentenceContext, apprendre)
            if (apprendre) aSauvegarder = true
        }
    }
}

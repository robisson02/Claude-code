// SPDX-License-Identifier: GPL-3.0-only
package helium314.keyboard.latin.coffre

import android.app.KeyguardManager
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.os.UserManager
import androidx.core.content.ContextCompat
import fr.trousseau.coffre.Partie
import helium314.keyboard.latin.LatinIME

/** Après une écriture que le champ n'a pas prise telle quelle : ce qu'il faut dire, et les autres écritures à proposer. */
class Suite(val message: String?, val formes: List<String> = emptyList(), internal val echeance: Echeance? = null)

/** Relie le remplissage au clavier. */
class CoffreClavier(private val clavier: LatinIME) : Hote {
    private val poignee = Handler(Looper.getMainLooper())
    private val connexion get() = clavier.mInputLogic.mConnection
    val secrets = SecretsRecents()
    val remplissage = Remplissage(this)

    /** Montré par la bande à la place des suggestions ; null dès la touche suivante ou dans un autre champ. */
    var suite: Suite? = null
        internal set(valeur) {
            if (field === valeur) return
            field = valeur
            partiesChangees()
        }

    /** L'année, à proposer dans le champ qui suit celui du mois. */
    private var suiteDuChampSuivant: Suite? = null
    private var montreeDepuis: Long? = null

    /** Quand une valeur de la fiche ouverte est arrivée dans un champ, une fois par ouverture ; branché sur Coffre.noterUsage. */
    override var ficheEcrite: (fiche: String, appli: String) -> Unit = { _, _ -> }

    /** Change à chaque champ, à chaque touche et à chaque écriture : une écriture commencée avant s'arrête là. */
    private var moment = 0

    /** Ce que l'on vient d'écrire. [seul] dans le champ ; [visible] : l'appli dit au clavier ce que le champ contient. */
    private class Ecrit(val moment: Int, val partie: Partie, val longueur: Int, val seul: Boolean, val visible: Boolean)
    private var ecrit: Ecrit? = null

    /** Jusque-là, un appui est le second d'un double appui, parfois sur le bouton qui vient de prendre la place. */
    private var doubleAppuiJusqua = 0L

    /** Un mot de passe du coffre a été écrit dans ce champ. */
    private var secretIci = false

    /** Où sont les [ValeursEcrites]. */
    private var champEcrit: ChampCible? = null

    private val ecranEteint = object : BroadcastReceiver() {
        override fun onReceive(context: Context, intent: Intent) = remplissage.oublier()
    }

    /** À la création du service. */
    fun demarrer() {
        ContextCompat.registerReceiver(clavier, ecranEteint, IntentFilter(Intent.ACTION_SCREEN_OFF),
            ContextCompat.RECEIVER_NOT_EXPORTED)
        enService = this
    }

    /** À la destruction du service. */
    fun arreter() {
        if (enService === this) enService = null
        clavier.unregisterReceiver(ecranEteint)
        remplissage.oublier()
    }

    /** À la fin de onStartInput. */
    fun champDemarre() {
        moment++
        secretIci = false
        if (champActuel() != champEcrit) connexion.mValeursEcrites.oublier()
        suite = suiteDuNouveauChamp()
        remplissage.champDemarre()
    }

    /** Une page annonce parfois le même champ plusieurs fois de suite. */
    private fun suiteDuNouveauChamp(): Suite? {
        if (suiteDuChampSuivant == null || !aDesBoutons()) return null
        val debut = montreeDepuis ?: maintenant().also { montreeDepuis = it }
        if (maintenant() - debut > RAFALE) suiteDuChampSuivant = null
        return suiteDuChampSuivant
    }

    /** Une touche, un mot choisi dans la bande ou un mot glissé : la personne a repris la main. */
    fun toucheTapee() {
        moment++
        doubleAppuiJusqua = 0
        suite = null
    }

    /** Vrai si un mot de passe du coffre est dans ce champ : le clavier le traite alors comme un champ de mot de passe. */
    fun champSensible(): Boolean = when {
        secretIci -> true
        connexion.hasSlowInputConnection() -> secrets.connaitUnSecret
        else -> secrets.presentDans(clavier.currentInputConnection)
    }

    /** Les [longueur] caractères avant le curseur viennent d'être collés : un mot de passe copié dans Trousseau ne s'apprend pas. */
    fun texteArrive(longueur: Int) {
        if (!secrets.connaitUnSecret || longueur !in SecretsRecents.LONGUEUR_MIN..LONGUEUR_COLLEE) return
        val texte = connexion.getTextBeforeCursor(longueur, 0) ?: return
        if (secrets.presentDans(texte)) proteger(texte.toString())
    }

    /** Ce que la frappe ne doit ni rouvrir, ni changer, ni apprendre dans ce champ. */
    private fun proteger(texte: String) {
        connexion.mValeursEcrites.noter(texte)
        champEcrit = champActuel()
    }

    override fun maintenant() = SystemClock.elapsedRealtime()

    override fun programmer(minuteur: Minuteur, delai: Long, action: () -> Unit) {
        annuler(minuteur)
        poignee.postDelayed(action, minuteur, delai)
    }

    override fun annuler(minuteur: Minuteur) = poignee.removeCallbacksAndMessages(minuteur)

    override fun champActuel() = ChampCible.depuis(clavier.currentInputEditorInfo, clavier.currentInputBinding?.uid)

    override fun clavierVisible() = clavier.isInputViewShown

    override fun afficherClavier() = clavier.requestShowSelf(0)

    override fun connexionVivante() = clavier.currentInputConnection?.getTextBeforeCursor(1, 0) != null

    override fun saisir(valeur: CharSequence, partie: Partie, ecrite: () -> Unit): Boolean {
        val echeance = if (partie == Partie.EXPIRATION) Echeance.de(valeur) else null
        return appui { ecrire(partie, echeance?.formes ?: listOf(valeur.toString()), echeance, ecrite = ecrite) }
    }

    /** Un bouton de [Suite.formes] : écrit ce texte tel quel, à la place de ce que le champ contient. */
    fun saisirForme(forme: String): Boolean {
        val proposee = suite?.takeIf { forme in it.formes } ?: return false
        // Un champ de deux chiffres ne garde que « 20 » de l'année : « 31 » est essayé ensuite.
        val formes = if (forme.length == 4) listOf(forme, forme.takeLast(2)) else listOf(forme)
        return appui { ecrire(Partie.EXPIRATION, formes, proposee.echeance, choisie = true) {} }
    }

    private fun appui(ecrire: () -> Boolean): Boolean {
        if (maintenant() < doubleAppuiJusqua || !ecrire()) return false
        doubleAppuiJusqua = maintenant() + DOUBLE_APPUI // maintenant : si l'appli a bloqué le clavier, le second appui attendait son tour
        return true
    }

    private fun ecrire(
        partie: Partie, formes: List<String>, echeance: Echeance?, choisie: Boolean = false, essai: Int = 1, ecrite: () -> Unit
    ): Boolean {
        val cible = champActuel()
        if (cible == null || !autorise(clavier, cible)) return false
        val dernier = ecrit?.takeIf { it.moment == moment } // rien n'a été tapé depuis
        var contenu = contenu()
        val encore = dernier?.partie == partie && !choisie
        if (encore) {
            if (contenu == null) return false // l'appli ne montre rien : la valeur y est déjà
            if (echeance != null && dernier.seul && contenu.texte.isNotEmpty()) {
                suite = echeance.autresFormes // le champ a pris la date, mais la page l'attend autrement
                return true
            }
        }
        val muette = contenu == null && !connexion.repond()
        if (muette && essai < Remplissage.ESSAIS_MAX) {
            val champ = Champ(cible, partie, muette, ecrite)
            champ.plusTard(Remplissage.DELAI_STABLE) {
                if (champ.encoreLeMeme()) ecrire(partie, formes, echeance, choisie, essai + 1, ecrite)
            }
            return true
        }
        // Cachée ou perdue, la valeur d'avant est remplacée : jamais en double.
        val cache = dernier != null && (contenu == null || contenu.texte.isEmpty() && !dernier.visible)
        if (cache) contenu = ChampOuvert.Contenu("•".repeat(dernier.longueur), dernier.longueur, dernier.longueur)
        val remplacement = if (encore && cache || choisie && dernier?.seul == true) Remplacement.TOUT
            else Remplacement.pour(clavier.currentInputEditorInfo.inputType, partie)
        moment++
        annuler(Minuteur.SAISIE)
        return Ecriture(Champ(cible, partie, muette, ecrite), partie, formes, echeance) { ici, ensuite ->
            suite = ici
            suiteDuChampSuivant = ensuite
            montreeDepuis = null
        }.commencer(contenu, remplacement)
    }

    private fun contenu(): ChampOuvert.Contenu? {
        val lu = connexion.relireTout() ?: return null
        val texte = lu.text?.toString() ?: return null
        val debut = minOf(lu.selectionStart, lu.selectionEnd)
        val fin = maxOf(lu.selectionStart, lu.selectionEnd)
        // Un curseur hors du texte : l'appli n'en donne qu'une partie.
        return if (debut >= 0 && fin <= texte.length) ChampOuvert.Contenu(texte, debut, fin) else null
    }

    /** [muette] : l'appli ne dit jamais rien, impossible de savoir si la connexion est vivante. */
    private inner class Champ(
        private val cible: ChampCible, private val partie: Partie, private val muette: Boolean, private val ecrite: () -> Unit
    ) : ChampOuvert {
        private val depart = moment
        private val fin = maintenant() + Remplissage.SAISIE_AUTOMATIQUE

        /** Une appli qui met plus d'une seconde à répondre bloque le clavier chaque fois : on ne lui demande rien de plus. */
        override fun lire() = if (connexion.hasSlowInputConnection()) null else contenu()

        override fun effacer(avant: Int, apres: Int): Boolean {
            ecrit = null
            return clavier.effacerPourCoffre(avant, apres)
        }

        override fun ecrire(texte: String, seul: Boolean): Boolean {
            // Avant d'écrire : les réglages du champ sont rechargés juste après.
            if (partie.secrete) secretIci = secrets.noter(texte) || secretIci
            if (!partie.secrete || texte.all(Char::isLetter)) proteger(texte) // un simple mot : voir SecretsRecents.presentDans
            if (!clavier.saisirValeurCoffre(texte)) return false
            ecrit = Ecrit(moment, partie, texte.length, seul, visible = !connexion.getTextBeforeCursor(1, 0).isNullOrEmpty())
            ecrite()
            return true
        }

        override fun encoreLeMeme() =
            moment == depart && maintenant() < fin && champActuel() == cible && autorise(clavier, cible)

        override fun repond() = muette || connexion.repond()

        override fun plusTard(delai: Long, action: () -> Unit) = programmer(Minuteur.SAISIE, delai, action)
    }

    override fun partiesChangees() {
        clavier.redessinerBande()
    }

    override fun sessionFinie() {
        suiteDuChampSuivant = null
        if (suite == null) partiesChangees() else suite = null
    }

    /**
     * Vrai tant que la barre propose les parties de la fiche ouverte. Le clavier ne rouvre alors pas le mot que touche
     * le curseur : ses suggestions prendraient la place des boutons, et ce mot est souvent la valeur juste écrite.
     */
    fun aDesBoutons() = remplissage.partiesDisponibles().isNotEmpty()

    /** La touche Coffre et les boutons ne se montrent que si ceci est vrai. */
    fun propose(): Boolean {
        val champ = champActuel() ?: return false
        return autorise(clavier, champ) && remplissage.proposeDans(champ)
    }

    companion object {
        private const val SYSTEME = "com.android.systemui"
        private const val DOUBLE_APPUI = 400L
        private const val RAFALE = 1_000L
        private const val LONGUEUR_COLLEE = 256

        /** Pour l'activité d'empreinte, qui tourne dans le même processus ; null si le clavier est arrêté. */
        var enService: CoffreClavier? = null
            private set

        /** Le coffre est caché tant que le téléphone est verrouillé, et dans les fenêtres du système. */
        fun autorise(context: Context, champ: ChampCible?): Boolean {
            val garde = context.getSystemService(KeyguardManager::class.java) ?: return false
            val utilisateur = context.getSystemService(UserManager::class.java) ?: return false
            return champ != null && champ.editable && champ.paquet != SYSTEME &&
                utilisateur.isUserUnlocked && !garde.isKeyguardLocked && !garde.isDeviceLocked
        }
    }
}

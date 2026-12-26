// SPDX-License-Identifier: GPL-3.0-only
//
// La fenêtre d'empreinte du système. InviteEmpreinte sert aux écrans du coffre ; EmpreinteActivity est
// l'activité transparente que le clavier ouvre (un service de clavier ne peut pas montrer cette fenêtre lui-même).
// Rien de secret ne passe par l'Intent : la demande reste dans la mémoire de ce processus, et la clé du coffre
// n'existe que le temps de Demande.faire.

package fr.trousseau.coffre

import android.app.Activity
import android.app.AlertDialog
import android.content.Context
import android.content.Intent
import android.hardware.biometrics.BiometricManager.Authenticators
import android.hardware.biometrics.BiometricPrompt
import android.os.Bundle
import android.os.CancellationSignal
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import java.io.IOException
import javax.crypto.Cipher

/**
 * Une demande d'empreinte. Un seul des deux est appelé, une seule fois, sur le fil principal :
 * [faire] reçoit la clé du coffre pour ouvrir ou sceller une fiche ; elle est effacée dès qu'il se termine ;
 * [sinon] quand la personne a renoncé, ou après qu'elle a lu pourquoi cela n'a pas marché.
 */
class Demande(
    val titre: String,
    val sousTitre: String?,
    val etat: EtatCle,
    private val faire: (cleDuCoffre: ByteArray) -> Unit,
    private val sinon: () -> Unit = {},
) {
    internal var close = false
        private set
    internal var montree = false

    internal fun reussir(cle: ByteArray) {
        if (close) return
        close = true
        try {
            faire(cle)
        } catch (e: Exception) {
            close = false // « sinon » suivra, après le message
            throw e
        }
    }

    internal fun abandonner() {
        if (close) return
        close = true
        sinon()
    }
}

/** Montre la fenêtre d'empreinte par-dessus [activite], une seule à la fois. [quandFini] est appelé après chaque demande. */
class InviteEmpreinte(private val activite: Activity, private val quandFini: () -> Unit = {}) {
    private val fil = Handler(Looper.getMainLooper())
    private var enCours: Demande? = null
    private var signal: CancellationSignal? = null
    private var explication: AlertDialog? = null

    fun montrer(demande: Demande) {
        annuler()
        enCours = demande
        if (activite.isFinishing || activite.isDestroyed) return clore() // fermée pendant que la clé se préparait
        val ouverture = (demande.etat as? EtatCle.Prete)?.ouverture ?: return expliquer(demande, demande.etat.message)
        // Garde-fou : il arrive que le système oublie de répondre.
        fil.postDelayed({ if (enCours === demande && explication == null) annuler() }, DUREE_MAXIMALE_MS)
        demander(demande, ouverture, dernierEssai = false)
    }

    private fun demander(demande: Demande, ouverture: Ouverture, dernierEssai: Boolean) {
        val arret = CancellationSignal().also { signal = it }
        val debut = SystemClock.uptimeMillis()
        // « signal === arret » : la réponse tardive d'une ancienne fenêtre ne doit pas clore la nouvelle demande.
        val rappel = object : BiometricPrompt.AuthenticationCallback() {
            override fun onAuthenticationSucceeded(resultat: BiometricPrompt.AuthenticationResult) = surLeFilPrincipal {
                if (signal === arret) ouvrir(demande, ouverture, resultat.cryptoObject?.cipher)
            }

            // texte peut être nul, et l'appel venir d'un autre fil : c'est le cas du bouton « Annuler » de la
            // Vérification d'identité sur Android 15 et 16.
            override fun onAuthenticationError(code: Int, texte: CharSequence?) = surLeFilPrincipal {
                if (signal === arret) {
                    // Trop rapide pour une main : c'est le système qui l'a refermée, car une autre appli était devant.
                    val refermee = code in FERMETURES && SystemClock.uptimeMillis() - debut < TROP_COURT_MS
                    when {
                        refermee && dernierEssai -> expliquer(demande, REFERMEE)
                        refermee -> {
                            signal = null
                            fil.postDelayed({ if (enCours === demande) demander(demande, ouverture, true) }, AVANT_LE_SECOND_ESSAI_MS)
                        }
                        code in FERMETURES -> clore() // la personne a renoncé, il n'y a rien à dire
                        else -> expliquer(demande, traduire(code, texte))
                    }
                }
            }
            // onAuthenticationFailed (mauvais doigt) : rien à faire, la fenêtre du système propose déjà de recommencer.
        }
        try {
            BiometricPrompt.Builder(activite)
                .setTitle(demande.titre)
                .apply { demande.sousTitre?.let(::setSubtitle) }
                .setConfirmationRequired(false)
                // Avec DEVICE_CREDENTIAL, setNegativeButton est interdit (IllegalArgumentException).
                .setAllowedAuthenticators(Authenticators.BIOMETRIC_STRONG or Authenticators.DEVICE_CREDENTIAL)
                .build()
                .authenticate(BiometricPrompt.CryptoObject(ouverture.chiffreur), arret, activite.mainExecutor, rappel)
        } catch (e: RuntimeException) {
            return expliquer(demande, PAS_OUVERTE)
        }
    }

    /** Ferme la fenêtre ou l'explication ; sans effet s'il n'y en a pas. À appeler au plus tard dans onDestroy. */
    fun annuler() {
        signal?.cancel()
        clore()
    }

    private fun clore() {
        val demande = enCours ?: return
        enCours = null
        signal = null
        fil.removeCallbacksAndMessages(null) // le garde-fou garderait la demande en mémoire, avec ce qu'elle contient
        explication?.dismiss()
        explication = null
        demande.abandonner() // sans effet si « faire » a abouti
        quandFini()
    }

    /** Tout de suite, dans le rappel : l'autorisation tombe quand la fenêtre du système se ferme. */
    private fun ouvrir(demande: Demande, ouverture: Ouverture, autorise: Cipher?) {
        val cle = try {
            ouverture.finir(autorise ?: ouverture.chiffreur)
        } catch (e: IOException) {
            return expliquer(demande, PLUS_DE_PLACE)
        } catch (e: Exception) {
            // AEADBadTagException : cle.bin abîmé ; IllegalBlockSizeException : clé non autorisée ou panne ; ProviderException…
            return expliquer(demande, PANNE)
        }
        try {
            demande.reussir(cle)
        } catch (e: IOException) {
            return expliquer(demande, PLUS_DE_PLACE)
        } catch (e: Exception) { // GeneralSecurityException d'Enveloppe.ouvrir, ou contenu illisible
            return expliquer(demande, FICHE_ABIMEE)
        } finally {
            cle.fill(0)
        }
        if (enCours === demande) clore() // « faire » a pu en montrer une autre
    }

    /** Un message qui attend d'être lu. Pas de « toast » : deux lignes au plus, et Android jette ceux d'un clavier. */
    private fun expliquer(demande: Demande, texte: String) {
        if (activite.isFinishing || activite.isDestroyed) return clore()
        signal = null
        explication = AlertDialog.Builder(activite)
            .setTitle(demande.titre)
            .setMessage(texte)
            .setPositiveButton(android.R.string.ok, null)
            .setOnDismissListener { if (enCours === demande) clore() }
            .show()
    }

    private fun traduire(code: Int, texte: CharSequence?): String = when (code) {
        BiometricPrompt.BIOMETRIC_ERROR_LOCKOUT -> "Trop d'essais. Attendez 30 secondes, puis réessayez."
        BiometricPrompt.BIOMETRIC_ERROR_LOCKOUT_PERMANENT ->
            "L'empreinte est bloquée. Verrouillez le téléphone, déverrouillez-le avec votre code, puis réessayez."
        BiometricPrompt.BIOMETRIC_ERROR_NO_DEVICE_CREDENTIAL -> EtatCle.SansVerrouillage.message
        BiometricPrompt.BIOMETRIC_ERROR_NO_BIOMETRICS -> "Aucune empreinte n'est enregistrée sur ce téléphone."
        BiometricPrompt.BIOMETRIC_ERROR_HW_UNAVAILABLE ->
            "Le capteur d'empreinte n'est pas disponible pour l'instant. Réessayez."
        else -> texte?.toString()?.ifBlank { null } ?: PANNE // texte du système, déjà en français
    }

    private fun surLeFilPrincipal(bloc: () -> Unit) {
        if (Looper.myLooper() == Looper.getMainLooper()) bloc() else fil.post(bloc)
    }

    internal companion object {
        /** Avec les 8 s du lancement, reste sous les 90 s que le clavier attend (Remplissage.ATTENTE_EMPREINTE). */
        const val DUREE_MAXIMALE_MS = 80_000L
        const val TROP_COURT_MS = 800L
        const val AVANT_LE_SECOND_ESSAI_MS = 400L
        val FERMETURES = setOf(
            BiometricPrompt.BIOMETRIC_ERROR_USER_CANCELED, BiometricPrompt.BIOMETRIC_ERROR_CANCELED, BiometricPrompt.BIOMETRIC_ERROR_TIMEOUT)
        const val REFERMEE = "La fenêtre d'empreinte s'est refermée toute seule. Réessayez."
        const val PANNE = "Le téléphone n'a pas pu ouvrir le coffre. Réessayez ; si cela continue, redémarrez-le."
        const val PAS_OUVERTE = "La fenêtre d'empreinte n'a pas pu s'ouvrir. Réessayez."
        const val PLUS_DE_PLACE = "Le téléphone n'a plus de place pour enregistrer le coffre."
        const val FICHE_ABIMEE = "Cette fiche est abîmée et ne peut pas être ouverte."
    }
}

/** Écran vide et transparent, le temps d'une empreinte demandée par le clavier. */
class EmpreinteActivity : Activity() {
    private var demande: Demande? = null
    private val fil = Handler(Looper.getMainLooper())
    private val invite = InviteEmpreinte(this, ::finish) // le résultat est donné avant finish()

    override fun onCreate(etat: Bundle?) {
        super.onCreate(etat)
        // Elle reste en attente tant qu'aucune fenêtre ne la montre : après deux touchers rapides, Android remplace aussitôt
        // ce premier écran par un second, qui doit la retrouver.
        demande = enAttente
        if (demande == null) finish() // recréée par le système, ou processus relancé : la demande n'existe plus
    }

    /**
     * L'empreinte n'est demandée qu'une fois cet écran réellement affiché. onResume vient un instant trop tôt : pour
     * Android, l'appli d'avant est encore devant, et il referme la fenêtre d'empreinte (dès Android 15, sans la montrer).
     */
    override fun onWindowFocusChanged(devant: Boolean) {
        super.onWindowFocusChanged(devant)
        if (devant) montrer()
    }

    override fun onResume() {
        super.onResume()
        if (demande?.close == true) return finish() // trop tard, le clavier a repris la main
        fil.postDelayed(::montrer, SANS_ANNONCE_MS) // si l'annonce ci-dessus ne venait jamais
    }

    override fun onPause() {
        fil.removeCallbacksAndMessages(null)
        super.onPause()
    }

    private fun montrer() {
        val d = demande ?: return
        if (d.close || d.montree) return
        d.montree = true
        enAttente = null
        invite.montrer(d)
    }

    override fun onDestroy() {
        invite.annuler()
        super.onDestroy()
    }

    companion object {
        private var enAttente: Demande? = null

        /** Fil principal. [contexte] : le service du clavier (l'exception « clavier actif » autorise ce lancement). */
        fun lancer(contexte: Context, demande: Demande) {
            enAttente?.abandonner()
            enAttente = demande
            fun renoncer() {
                if (enAttente === demande) enAttente = null
                demande.abandonner()
            }
            try {
                contexte.startActivity(
                    Intent(contexte, EmpreinteActivity::class.java)
                        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TASK or Intent.FLAG_ACTIVITY_NO_ANIMATION)
                )
            } catch (e: RuntimeException) {
                return renoncer()
            }
            // Un lancement refusé par Android ne lève aucune erreur, et l'écran peut être détruit avant d'avoir servi : sans
            // fenêtre au bout de 8 s, on rend la main.
            Handler(Looper.getMainLooper()).postDelayed({ if (!demande.montree) renoncer() }, DELAI_LANCEMENT_MS)
        }

        private const val DELAI_LANCEMENT_MS = 8_000L
        private const val SANS_ANNONCE_MS = 1_000L
    }
}

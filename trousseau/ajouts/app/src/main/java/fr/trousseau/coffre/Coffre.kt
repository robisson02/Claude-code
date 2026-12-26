// SPDX-License-Identifier: GPL-3.0-only
//
// Le coffre : le fichier des fiches, et ce qu'on en fait avec la clé. Un seul exemplaire par processus, partagé par les
// écrans et par le clavier. Le fichier est dans noBackupFilesDir : jamais dans une sauvegarde Google ni dans celle de
// HeliBoard, et illisible tant que le téléphone redémarré n'a pas été déverrouillé.
//   coffre.json : noms et informations visibles en clair, secrets scellés (Enveloppe)
//   cle.bin     : la clé du coffre, emballée par la clé matérielle (CleCoffre)
//   sauvegarde.json : où est la sauvegarde, et comment elle va (SauvegardeAuto)

package fr.trousseau.coffre

import android.content.Context
import android.os.UserManager
import java.io.File
import java.io.IOException
import java.nio.file.Files
import java.security.GeneralSecurityException
import java.util.UUID
import java.util.concurrent.Executors
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json

sealed interface EtatCoffre {
    /** Pas encore lu : le téléphone a redémarré et n'a pas encore été déverrouillé, ou personne n'a appelé [Coffre.charger]. */
    data object PasLu : EtatCoffre
    class Lu(val fiches: List<Fiche>) : EtatCoffre
    /** Le fichier existe mais ne se lit pas. On n'écrit jamais par-dessus. */
    data object Illisible : EtatCoffre
}

class Coffre internal constructor(contexte: Context) {
    private val app = contexte.applicationContext
    private val dossier get() = File(app.noBackupFilesDir, "coffre")
    private val fichier get() = File(dossier, "coffre.json")
    private val cle = CleCoffre(app)
    private val arrierePlan = Executors.newSingleThreadExecutor()
    private val _etat = MutableStateFlow<EtatCoffre>(EtatCoffre.PasLu)

    val sauvegarde = SauvegardeAuto(app, this)
    val etat: StateFlow<EtatCoffre> = _etat.asStateFlow()
    val fiches: List<Fiche> get() = (_etat.value as? EtatCoffre.Lu)?.fiches.orEmpty()
    fun fiche(id: String): Fiche? = fiches.firstOrNull { it.id == id }

    /** Lit le fichier si ce n'est pas déjà fait. Sans effet avant le premier déverrouillage du téléphone. */
    @Synchronized
    fun charger(): EtatCoffre {
        if (_etat.value !is EtatCoffre.Lu && app.getSystemService(UserManager::class.java).isUserUnlocked) {
            sauvegarde.charger()
            _etat.value = try { EtatCoffre.Lu(lire(fichier)) } catch (e: Exception) { EtatCoffre.Illisible }
            arrierePlan.execute { sauvegarde.verifier() }
        }
        return _etat.value
    }

    /** [charger], hors du fil principal. Si le fichier ne se lisait pas, on réessaie. */
    fun chargerPlusTard() {
        if (_etat.value !is EtatCoffre.Lu) arrierePlan.execute { charger() }
    }

    /**
     * La clé, prête à être libérée par une empreinte (voir InviteEmpreinte). Hors du fil principal.
     * [creer] : vrai depuis l'appli, faux depuis le clavier. Même vrai, une clé n'est créée que si aucune fiche n'est scellée.
     * Une clé gardée puis effacée, ou d'avant une remise à neuf, est refusée par une GeneralSecurityException : redemander l'empreinte.
     */
    fun preparerCle(creer: Boolean): EtatCle {
        val lu = charger() as? EtatCoffre.Lu
        return cle.preparer(coffreVide = creer && lu != null && lu.fiches.none { it.scelle != null })
    }

    /** Toutes les parties d'une fiche. Lève une GeneralSecurityException si elle est abîmée. */
    fun ouvrir(cle: ByteArray, id: String): Contenu = (fiche(id) ?: throw GeneralSecurityException("Fiche absente")).ouvrir(cle)

    /** Avec une copie de la clé, que l'appelant ne peut plus effacer en route : à moitié effacée, elle scellerait des fiches perdues. */
    private inline fun <T> avecLaCle(cle: ByteArray, quoi: (ByteArray) -> T): T =
        cle.clone().puisEffacer { this.cle.verifier(it); quoi(it) }

    /**
     * Ajoute une fiche ([id] nul) ou remplace celle qui porte cet [id]. [cle] peut être nulle pour un e-mail seulement.
     * Lève une IOException si le téléphone n'a pas pu écrire : le coffre est alors resté comme avant.
     */
    fun enregistrer(cle: ByteArray?, id: String?, contenu: Contenu): Fiche {
        val propre = contenu.propre()
        val idFiche = id ?: nouvelId()
        val scellee = if (cle == null || propre.aSceller.isEmpty()) sceller(null, propre, idFiche)
            else avecLaCle(cle) { sceller(it, propre, idFiche) }
        lateinit var resultat: Fiche
        changer { fiches ->
            val avant = fiches.firstOrNull { it.id == id }
            resultat = scellee.copy(utilisee = avant?.utilisee ?: 0, applis = avant?.applis.orEmpty())
            if (avant == null) fiches + resultat else fiches.map { if (it.id == id) resultat else it }
        }
        return resultat
    }

    fun supprimer(id: String) = changer { fiches -> fiches.filter { it.id != id } }

    /** Après une saisie par le clavier, pour proposer cette fiche en premier la prochaine fois. Ne lève rien. */
    fun noterUsage(id: String, appli: String) = arrierePlan.execute {
        try {
            changer { fiches ->
                fiches.map {
                    if (it.id != id) it
                    else it.copy(utilisee = System.currentTimeMillis(), applis = (listOf(appli) + (it.applis - appli)).take(APPLIS_MAX))
                }
            }
        } catch (e: IOException) {
            // tant pis pour l'ordre des fiches
        }
    }

    /** De quoi fermer une sauvegarde de ce coffre. Quelques secondes de calcul : jamais sur le fil principal. */
    fun preparerSauvegarde(cle: ByteArray, question: String, reponse: String, motDePasse: String): Preparee =
        avecLaCle(cle) { Preparee(PageDeSauvegarde.poser(question, reponse, motDePasse, it), sauvegarde.empreinteDeLaCle()) }

    class Bilan(val ajoutees: Int, val dejaLa: Int)

    /**
     * Ajoute les fiches d'une sauvegarde, sauf celles que le coffre contient déjà à l'identique. Une fiche à compléter
     * retrouve son secret. Rien n'est remplacé : si le secret a changé depuis, l'ancien arrive à côté, « nom (sauvegarde) ».
     */
    fun importer(cle: ByteArray, contenus: List<Contenu>): Bilan = avecLaCle(cle) { copie ->
        var ajoutees = 0
        changer { fiches ->
            val resultat = mutableListOf<Fiche>()
            val memeNom = HashMap<Triple<Categorie, String, String>, MutableList<Int>>() // leurs places dans « resultat »
            fun ajouter(f: Fiche) { memeNom.getOrPut(Triple(f.categorie, f.nom, f.visible)) { mutableListOf() } += resultat.size; resultat += f }
            fiches.forEach(::ajouter)
            val connues = fiches.mapNotNullTo(HashSet()) { try { it.ouvrir(copie) } catch (e: GeneralSecurityException) { null } }
            for (c in contenus.map { it.propre() }) {
                if (c in connues) continue
                val jumelles = memeNom[Triple(c.categorie, c.nom, c.visible)].orEmpty()
                if (jumelles.isNotEmpty() && c.aSceller.isEmpty()) continue // rien que le coffre ne montre déjà
                val aCompleter = jumelles.firstOrNull { resultat[it].aCompleter }
                if (aCompleter != null)
                    resultat[aCompleter] = resultat[aCompleter].let { sceller(copie, c, it.id).copy(utilisee = it.utilisee, applis = it.applis) }
                else {
                    val neuve = if (jumelles.isEmpty()) c else Contenu(c.categorie, "${c.nom} (sauvegarde)", c.parties)
                    if (!connues.add(neuve)) continue
                    ajouter(sceller(copie, neuve, nouvelId()))
                }
                connues += c
                ajoutees++
            }
            resultat
        }
        Bilan(ajoutees, contenus.size - ajoutees)
    }

    /**
     * Si la clé est perdue, et que la personne a choisi de continuer ; sans effet sinon. Aucune fiche ne disparaît : celles que
     * plus rien ne peut ouvrir gardent leur nom et ce qui se voyait ([Fiche.aCompleter]). La prochaine [preparerCle]
     * pourra alors créer une clé neuve. Hors du fil principal.
     */
    fun abandonnerSecretsPerdus() = changer { fiches ->
        val perdue = cle.preparer(coffreVide = false) == EtatCle.ClePerdue // ici, et pas avant : rien ne peut être scellé entre-temps
        if (perdue && fiches.any { it.scelle != null }) sauvegarde.garder()
        fiches.map { if (perdue && it.scelle != null) it.copy(scelle = null) else it }
    }

    /**
     * Seulement quand le fichier est illisible et que la personne l'a choisi : le met de côté et repart de zéro. S'il se lit
     * de nouveau, la panne était passagère : on le garde. Un fichier déjà mis de côté n'est jamais écrasé.
     */
    @Synchronized
    fun mettreDeCoteFichierIllisible() {
        if (charger() != EtatCoffre.Illisible) return
        sauvegarde.garder()
        val cote = generateSequence(1) { it + 1 }.map { File(dossier, "coffre-illisible-$it.json") }.first { !it.exists() }
        Files.move(fichier.toPath(), cote.toPath())
        _etat.value = EtatCoffre.Lu(emptyList())
    }

    private fun nouvelId() = UUID.randomUUID().toString()

    private fun sceller(cle: ByteArray?, c: Contenu, id: String) =
        Fiche(id, c.categorie, c.nom, c.visible, c.sceller(cle, id), modifiee = System.currentTimeMillis())

    @Synchronized
    private fun changer(quoi: (List<Fiche>) -> List<Fiche>) {
        val lu = charger() as? EtatCoffre.Lu ?: throw IOException("coffre non lu")
        val fiches = quoi(lu.fiches)
        if (fiches == lu.fiches) return
        ecrire(fichier, fiches)
        _etat.value = EtatCoffre.Lu(fiches)
        arrierePlan.execute { sauvegarde.verifier() }
    }

    companion object {
        private const val APPLIS_MAX = 5
        @Volatile private var unique: Coffre? = null

        @JvmStatic
        fun de(contexte: Context): Coffre = unique ?: synchronized(this) { unique ?: Coffre(contexte).also { unique = it } }

        /** Pour les essais : le prochain [de] repartira du disque. */
        internal fun oublier() { unique = null }
    }
}

// ---- le fichier ----

@Serializable private class CoffreRange(val v: Int, val fiches: List<FicheRangee>)

private const val VERSION = 1

/**
 * Un fichier absent est un coffre vide ; tout le reste (abîmé, version plus récente) est une erreur. Un champ inconnu aussi :
 * le laisser passer, ce serait le perdre au prochain enregistrement.
 */
private fun lire(fichier: File): List<Fiche> {
    val octets = lireSIlExiste(fichier) ?: return emptyList()
    val range = Json.decodeFromString<CoffreRange>(octets.decodeToString())
    check(range.v == VERSION) { "version ${range.v}" }
    return range.fiches.map { it.fiche() }
}

private fun ecrire(fichier: File, fiches: List<Fiche>) =
    ecrireDUnBloc(fichier, Json.encodeToString(CoffreRange(VERSION, fiches.map { it.rangee() })).toByteArray())

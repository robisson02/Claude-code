// SPDX-License-Identifier: GPL-3.0-only
//
// Une fiche telle qu'elle s'écrit, dans coffre.json comme dans une sauvegarde : ce qui se voit est en clair, le secret scellé.

package fr.trousseau.coffre

import java.security.GeneralSecurityException
import java.util.Base64
import kotlinx.serialization.Serializable
import kotlinx.serialization.builtins.MapSerializer
import kotlinx.serialization.builtins.serializer
import kotlinx.serialization.json.Json

@Serializable
internal class FicheRangee(
    val id: String, val categorie: Categorie, val nom: String, val visible: String, val scelle: String? = null,
    val modifiee: Long = 0, val utilisee: Long = 0, val applis: List<String> = emptyList(),
) {
    fun fiche() = Fiche(id, categorie, nom, visible, scelle?.let(Base64.getDecoder()::decode), modifiee, utilisee, applis)
}

internal fun Fiche.rangee() =
    FicheRangee(id, categorie, nom, visible, scelle?.let(Base64.getEncoder()::encodeToString), modifiee, utilisee, applis)

private val SECRETS = MapSerializer(Partie.serializer(), String.serializer())

/** [cle] peut être nulle si ce contenu n'a rien à sceller. */
internal fun Contenu.sceller(cle: ByteArray?, id: String): ByteArray? =
    if (aSceller.isEmpty()) null
    else Json.encodeToString(SECRETS, aSceller).toByteArray().puisEffacer { Enveloppe.sceller(requireNotNull(cle), id, it) }

/** Toutes les parties. Lève une GeneralSecurityException si la fiche est abîmée ou si ce n'est pas sa clé. */
internal fun Fiche.ouvrir(cle: ByteArray): Contenu {
    val visibles = when (categorie) {
        Categorie.MOT_DE_PASSE -> mapOf(Partie.IDENTIFIANT to visible)
        Categorie.CARTE -> emptyMap()
        Categorie.EMAIL -> mapOf(Partie.EMAIL to visible)
    }.filterValues { it.isNotEmpty() }
    val scellees = scelle?.let {
        Enveloppe.ouvrir(cle, id, it).puisEffacer { clair ->
            try { Json.decodeFromString(SECRETS, clair.decodeToString()) }
            catch (e: IllegalArgumentException) { throw GeneralSecurityException("Fiche illisible") } // « e » cite le texte, donc le secret
        }
    }
    return Contenu(categorie, nom, visibles + scellees.orEmpty())
}

/** D'une fiche abîmée, il reste ce qui se voit : elle n'empêche pas de sauver les autres. */
internal fun Fiche.ouvrirAuMieux(cle: ByteArray) =
    try { ouvrir(cle) } catch (e: GeneralSecurityException) { copy(scelle = null).ouvrir(cle) }

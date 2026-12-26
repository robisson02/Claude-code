// SPDX-License-Identifier: GPL-3.0-only

package fr.trousseau.clavier

import fr.trousseau.coffre.Categorie

/** Les endroits de l'appli. Rien de secret ici : ni valeur, ni nom de fiche. */
sealed interface Lieu {
    data object Accueil : Lieu
    /** Une fiche ouverte, valeurs lisibles. */
    data class Lecture(val id: String) : Lieu
    /** [id] nul : une fiche neuve. */
    data class Formulaire(val categorie: Categorie, val id: String? = null) : Lieu
    data object Reglages : Lieu
    data object Sauvegarde : Lieu
    data object Licences : Lieu
    /** Le téléphone ne peut plus ouvrir le coffre. */
    data object ClePerdue : Lieu
}

/** Ce que les écrans demandent à l'activité. */
interface Gardien {
    /**
     * Demande l'empreinte, puis appelle [faire] sur le fil principal avec la clé du coffre, effacée dès qu'il se termine.
     * [sinon] : la personne a renoncé, ou a lu pourquoi cela n'a pas marché. Si la clé est perdue, mène à [Lieu.ClePerdue].
     * [faire] peut lever une IOException : le message « plus de place » est déjà prévu, puis [sinon].
     */
    fun demander(titre: String, sousTitre: String? = null, sinon: () -> Unit = {}, faire: (cleDuCoffre: ByteArray) -> Unit)
}

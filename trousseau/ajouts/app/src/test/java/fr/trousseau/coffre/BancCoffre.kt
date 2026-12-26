// SPDX-License-Identifier: GPL-3.0-only
package fr.trousseau.coffre

import android.app.Application
import android.app.KeyguardManager
import android.os.UserManager
import java.io.File
import org.junit.After
import org.junit.Before
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config

/** Un vrai coffre sur un vrai disque, avec un faux AndroidKeyStore. Toutes les valeurs sont inventées. */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [36])
abstract class BancCoffre {
    protected val app: Application get() = RuntimeEnvironment.getApplication()
    protected val dossier get() = File(app.noBackupFilesDir, "coffre")
    protected val fichier get() = File(dossier, "coffre.json")
    protected val fichierCle get() = File(dossier, "cle.bin")
    protected val coffre get() = Coffre.de(app)

    protected val banque = Contenu(Categorie.MOT_DE_PASSE, "Banque des Exemples",
        mapOf(Partie.IDENTIFIANT to "marie.exemple", Partie.MOT_DE_PASSE to " Tulipe-42 zkQ!é "))
    protected val carte = Contenu(Categorie.CARTE, "Carte bleue", mapOf(Partie.NUMERO to "4242 4242 4242 4242",
        Partie.EXPIRATION to "5/31", Partie.CVC to "737", Partie.TITULAIRE to "MARIE EXEMPLE"))
    protected val courriel = Contenu(Categorie.EMAIL, "Perso", mapOf(Partie.EMAIL to "marie@exemple.fr"))

    @Before fun ouvrirLeBanc() {
        FauxMagasin.installer()
        shadowOf(app.getSystemService(KeyguardManager::class.java)).setIsDeviceSecure(true)
        shadowOf(app.getSystemService(UserManager::class.java)).setUserUnlocked(true)
        Coffre.oublier()
    }
    @After fun fermerLeBanc() { FauxMagasin.retirer(); Coffre.oublier() }

    /** Ce que fait une empreinte acceptée. */
    protected fun cle(creer: Boolean = true) =
        (coffre.preparerCle(creer) as EtatCle.Prete).ouverture.let { it.finir(it.chiffreur) }

    /** Le processus est tué, puis relancé. */
    protected fun relancer(): EtatCoffre { Coffre.oublier(); return coffre.charger() }

    protected fun mdp(nom: String, valeur: String, identifiant: String = "") =
        Contenu(Categorie.MOT_DE_PASSE, nom, mapOf(Partie.IDENTIFIANT to identifiant, Partie.MOT_DE_PASSE to valeur))

    protected fun attendre(condition: () -> Boolean) {
        repeat(1000) { if (condition()) return; Thread.sleep(10) }
        throw AssertionError("toujours pas")
    }
}

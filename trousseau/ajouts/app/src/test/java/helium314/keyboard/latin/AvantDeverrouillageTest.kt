// SPDX-License-Identifier: GPL-3.0-only
package helium314.keyboard.latin

import android.app.KeyguardManager
import android.content.Context
import android.content.ContextWrapper
import android.content.SharedPreferences
import android.database.sqlite.SQLiteException
import android.os.UserManager
import android.text.InputType
import androidx.core.content.edit
import helium314.keyboard.latin.correcteur.CorrecteurReel
import helium314.keyboard.latin.database.ClipboardDao
import helium314.keyboard.latin.database.Database
import helium314.keyboard.latin.utils.DeviceProtectedUtils
import helium314.keyboard.latin.utils.prefs
import org.junit.After
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config
import org.robolectric.util.ReflectionHelpers
import java.io.File
import java.util.concurrent.CopyOnWriteArrayList
import kotlin.test.assertEquals
import kotlin.test.assertFailsWith
import kotlin.test.assertFalse
import kotlin.test.assertNotNull
import kotlin.test.assertNull

/**
 * Le téléphone vient de redémarrer et personne ne l'a encore déverrouillé. Android lance déjà le clavier, mais tient fermé
 * son stockage ordinaire : un dossier ne s'y lit ni ne s'y crée, et les réglages qui y sont rangés lèvent une erreur.
 */
private class Stockage(base: Context) : ContextWrapper(base) {
    private val dossiers = listOf(filesDir, noBackupFilesDir, cacheDir, getDatabasePath("x").parentFile!!)
    /** À la place de chaque dossier, un simple fichier : rien ne se lit ni ne se crée « dedans ». Les chemins, eux, ne changent pas. */
    var ouvert = true
        set(oui) {
            if (field == oui) return
            field = oui
            for (dossier in dossiers) {
                val cote = File(dossier.path + ".cote")
                if (oui) { dossier.delete(); cote.renameTo(dossier) } else { dossier.renameTo(cote); dossier.writeText("") }
            }
        }

    override fun getSharedPreferences(nom: String, mode: Int): SharedPreferences = if (ouvert) super.getSharedPreferences(nom, mode) else
        throw IllegalStateException("SharedPreferences in credential encrypted storage are not available until after user is unlocked")
}

@RunWith(RobolectricTestRunner::class)
@Config(shadows = [ServiceBranche::class, AttenteSansLimite::class], qualifiers = BancClavier.TELEPHONE)
class AvantDeverrouillageTest {
    private val app = RuntimeEnvironment.getApplication()
    private val stockage = Stockage(app.baseContext)
    private val pannes = CopyOnWriteArrayList<Throwable>()
    private val avant = Thread.getDefaultUncaughtExceptionHandler()

    @Before fun redemarrer() {
        Thread.setDefaultUncaughtExceptionHandler { _, e -> pannes += e } // sur le téléphone, le clavier s'arrêterait
        ReflectionHelpers.setField(ContextWrapper::class.java, app, "mBase", stockage)
        verrouille(true)
        oublierLesBases()
        app.onCreate()
    }

    @After fun ranger() {
        Thread.setDefaultUncaughtExceptionHandler(avant)
        oublierLesBases()
    }

    /** Elles restent ouvertes d'un essai à l'autre ; un téléphone qui redémarre n'en a aucune. */
    private fun oublierLesBases() {
        for (classe in listOf(Database::class.java, ClipboardDao::class.java)) BancClavier.prive(classe, "instance").set(null, null)
    }

    private fun verrouille(oui: Boolean) {
        stockage.ouvert = !oui
        shadowOf(app.getSystemService(UserManager::class.java)).setUserUnlocked(!oui)
        shadowOf(app.getSystemService(KeyguardManager::class.java)).run { setKeyguardLocked(oui); setIsDeviceLocked(oui) }
    }

    @Test fun `seul le stockage ordinaire est ferme`() {
        assertFalse(app.getSystemService(UserManager::class.java).isUserUnlocked)
        assertNull(app.filesDir.listFiles()); assertFalse(File(app.noBackupFilesDir, "coffre").mkdirs())
        assertFailsWith<SQLiteException> { Database.getInstance(app).readableDatabase }
        app.prefs().edit(commit = true) { putString("essai", "ouvert") }
        assertEquals("ouvert", app.prefs().getString("essai", null))
        assertNotNull(DeviceProtectedUtils.getFilesDir(app).listFiles(), "là où sont les réglages du clavier")
    }

    @Test fun `le clavier demarre, ecrit et ne montre rien du coffre`() {
        val banc = BancClavier(dictionnaire = false)
        assertEquals(app.filesDir, banc.latinIME.filesDir, "le service voit le même stockage fermé que l'appli")
        banc.taper("bonjour ")
        assertEquals("Bonjour ", banc.texte)
        for (type in listOf(InputType.TYPE_TEXT_VARIATION_PASSWORD, InputType.TYPE_TEXT_VARIATION_EMAIL_ADDRESS, InputType.TYPE_TEXT_VARIATION_URI)) {
            banc.ouvrirChamp("", InputType.TYPE_CLASS_TEXT or type)
            assertFalse(banc.latinIME.mCoffre.propose(), "la touche Coffre reste cachée")
            banc.taper("abc")
            assertEquals("abc", banc.texte)
        }
        banc.latinIME.mHandler.onFinishInputView(true); banc.latinIME.mHandler.onFinishInput()
        banc.attendre(2_000)
        Thread.sleep(1_000) // les tâches de fond du démarrage
        assertEquals(emptyList(), pannes.toList())
    }

    /** Android relance le clavier au déverrouillage, mais pas à l'instant même : ce qu'il sait déjà ne doit pas être remplacé par rien. */
    @Test fun `les mots appris ne sont pas remplaces par un profil vide`() {
        val profil = File(app.filesDir, "correcteur-reel-profil.json")
        fun champ(nom: String) = BancClavier.prive(CorrecteurReel::class.java, nom)
        champ("saisie").set(null, null); champ("chargementLance").set(null, false)
        CorrecteurReel.initialiser(app)
        val limite = System.nanoTime() + 60_000_000_000
        while (champ("saisie").get(null) == null && System.nanoTime() < limite) Thread.sleep(50)
        assertNotNull(champ("saisie").get(null), "le moteur se charge quand même : ses mots sont dans l'appli")

        verrouille(false)
        profil.writeText("les mots d'avant")
        champ("aSauvegarder").set(null, true)
        CorrecteurReel.sauvegarder()
        Thread.sleep(1_000)
        assertEquals("les mots d'avant", profil.readText())
    }
}

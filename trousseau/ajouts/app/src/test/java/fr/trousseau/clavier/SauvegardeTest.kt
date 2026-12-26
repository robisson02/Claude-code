// SPDX-License-Identifier: GPL-3.0-only
package fr.trousseau.clavier

import android.app.Activity
import android.content.Context
import android.content.Intent
import android.net.Uri
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.core.content.edit
import helium314.keyboard.latin.R
import helium314.keyboard.latin.utils.DeviceProtectedUtils
import helium314.keyboard.latin.utils.prefs
import helium314.keyboard.latin.utils.protectedPrefs
import helium314.keyboard.settings.Setting
import helium314.keyboard.settings.preferences.BackupRestorePreference
import org.junit.runner.RunWith
import org.robolectric.Robolectric
import org.robolectric.RobolectricTestRunner
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config
import org.robolectric.shadows.ShadowDialog
import java.io.ByteArrayInputStream
import java.io.ByteArrayOutputStream
import java.io.File
import java.util.zip.ZipEntry
import java.util.zip.ZipInputStream
import java.util.zip.ZipOutputStream
import kotlin.test.AfterTest
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertTrue

/** « Sauvegarde et restauration » des réglages du clavier : ce qui y entre, ce qui y survit. Le coffre doit rester hors de portée. */
@RunWith(RobolectricTestRunner::class)
@Config(qualifiers = "fr-w360dp-h780dp-xhdpi")
class SauvegardeTest {
    private val pilote = Robolectric.buildActivity(ComponentActivity::class.java).setup()
    private val activite = pilote.get()
    private val ctx: Context = activite.applicationContext
    private val adresse = Uri.parse("content://essai/sauvegarde.zip")
    private val secret = "valeur-d-essai-du-coffre"

    private val fichiers = mapOf(
        "noBackupFilesDir" to File(ctx.noBackupFilesDir, "coffre/entrees"),
        "filesDir" to File(ctx.filesDir, "coffre/entrees"),
        "base à part" to ctx.getDatabasePath("coffre.db"),
    )
    private val reglages = mapOf(
        "préférences à part" to ctx.getSharedPreferences("coffre", Context.MODE_PRIVATE),
        "prefs()" to ctx.prefs(),
        "protectedPrefs()" to ctx.protectedPrefs(),
    )
    private fun poser() {
        fichiers.values.forEach { it.parentFile!!.mkdirs(); it.writeText(secret) }
        reglages.values.forEach { it.edit(commit = true) { putString("coffre", secret) } }
    }
    private fun presents() = fichiers.filterValues { it.exists() && it.readText() == secret }.keys +
        reglages.filterValues { it.getString("coffre", null) == secret }.keys

    /** Touche le bouton, puis rend au clavier le fichier que l'utilisateur aurait choisi. */
    private fun lancer(bouton: Int) {
        val setting = Setting(ctx, "essai", R.string.backup_restore_title) { BackupRestorePreference(it) }
        activite.setContent { ThemeTrousseau { setting.Preference() } }
        Ecran.attendre()
        Ecran.toucher(activite.window.decorView, ctx.getString(R.string.backup_restore_title))
        Ecran.toucher(ShadowDialog.getLatestDialog().window!!.decorView, ctx.getString(bouton))
        val demande = shadowOf(activite).nextStartedActivityForResult.intent
        shadowOf(activite).receiveResult(demande, Activity.RESULT_OK, Intent().setData(adresse))
        Ecran.attendre()
    }
    private fun restaurer(zip: ByteArray) {
        shadowOf(ctx.contentResolver).registerInputStream(adresse, ByteArrayInputStream(zip))
        lancer(R.string.button_restore)
    }
    private fun zip(vararg entrees: Pair<String, String>) = ByteArrayOutputStream().also { sortie ->
        ZipOutputStream(sortie).use { z -> for ((nom, texte) in entrees) { z.putNextEntry(ZipEntry(nom)); z.write(texte.toByteArray()); z.closeEntry() } }
    }.toByteArray()

    @AfterTest fun fermer() = Ecran.fermer(pilote)

    @Test fun ceQuiEntreDansLaSauvegarde() {
        poser()
        File(ctx.filesDir, "UserHistoryDictionary.fr.dict/UserHistoryDictionary.fr.dict.body").apply { parentFile!!.mkdirs() }.writeText("mots")
        val sortie = ByteArrayOutputStream()
        shadowOf(ctx.contentResolver).registerOutputStream(adresse, sortie)
        lancer(R.string.button_backup)
        val contenu = buildMap {
            ZipInputStream(ByteArrayInputStream(sortie.toByteArray())).use { z -> generateSequence { z.nextEntry }.forEach { put(it.name, String(z.readBytes())) } }
        }
        assertEquals(setOf("preferences.json", "protected_preferences.json"), contenu.filterValues { secret in it }.keys)
        assertTrue(contenu.keys.none { "coffre" in it })
    }

    /** Un fichier fait par l'ancien clavier (autre applicationId) : rien n'y dit de quelle appli il vient. */
    @Test fun restaurerLAncienClavier() {
        poser()
        ctx.prefs().edit(commit = true) { putString("reglage_de_trousseau", "choisi dans la nouvelle appli") }
        restaurer(zip(
            "UserHistoryDictionary.fr.dict/UserHistoryDictionary.fr.dict.header" to "entete",
            "UserHistoryDictionary.fr.dict/UserHistoryDictionary.fr.dict.body" to "mots appris",
            "preferences.json" to "boolean settings\n{\"use_contacts\":true,\"debug_mode\":true}\nint settings\n{\"version_code\":4300}\nlong settings\n{}\n" +
                "float settings\n{}\nstring settings\n{\"toolbar_keys\":\"SETTINGS:true|VOICE:false\"}\nstring set settings\n{}",
            "protected_preferences.json" to "boolean settings\n{}\nint settings\n{}\nlong settings\n{}\nfloat settings\n{}\nstring settings\n{}\nstring set settings\n{}",
        ))
        assertEquals("mots appris", File(ctx.filesDir, "UserHistoryDictionary.fr.dict/UserHistoryDictionary.fr.dict.body").readText())
        assertEquals(setOf("noBackupFilesDir", "base à part", "préférences à part"), presents())
        assertFalse(ctx.prefs().contains("reglage_de_trousseau"))
    }

    /** Un fichier trafiqué ne peut pas écrire à côté, dans le dossier du coffre. */
    @Test fun restaurerUnFichierHostile() {
        poser()
        restaurer(zip(
            "clipboard/../../no_backup/coffre/entrees" to "remplacé",
            "unprotected/clipboard/../../no_backup/coffre/entrees" to "remplacé",
            "clipboard/../../../../../../../../../../../..${fichiers.getValue("noBackupFilesDir")}" to "remplacé",
        ))
        assertTrue("noBackupFilesDir" in presents())
    }

    /** Un zip quelconque choisi par erreur. */
    @Test fun restaurerUnAutreFichier() {
        poser()
        val fond = File(DeviceProtectedUtils.getFilesDir(ctx), "custom_background_image").apply { parentFile!!.mkdirs(); writeText("image") }
        restaurer(zip("photo.jpg" to "rien à voir"))
        assertEquals(fichiers.keys + reglages.keys, presents())
        assertTrue(fond.exists(), "les fichiers du clavier (fond, dispositions) reviennent aussi")
    }
}

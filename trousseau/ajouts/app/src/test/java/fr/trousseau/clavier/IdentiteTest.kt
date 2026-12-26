// SPDX-License-Identifier: GPL-3.0-only
package fr.trousseau.clavier

import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import androidx.core.content.edit
import androidx.test.core.app.ApplicationProvider
import helium314.keyboard.latin.BuildConfig
import helium314.keyboard.latin.R
import helium314.keyboard.latin.define.DebugFlags
import helium314.keyboard.latin.dictionary.DictionaryInfoUtils
import helium314.keyboard.latin.settings.DebugSettings
import helium314.keyboard.latin.settings.Settings
import helium314.keyboard.latin.utils.prefs
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertTrue

@RunWith(RobolectricTestRunner::class)
class IdentiteTest {
    private val contexte = ApplicationProvider.getApplicationContext<Context>()

    @Test fun identifiantEtNoms() {
        assertEquals("fr.trousseau.clavier", BuildConfig.APPLICATION_ID)
        assertEquals("Trousseau", contexte.applicationInfo.loadLabel(contexte.packageManager).toString())
        val infos = contexte.packageManager.getPackageInfo(contexte.packageName, PackageManager.GET_PERMISSIONS or PackageManager.GET_PROVIDERS)
        assertEquals(setOf("android.permission.VIBRATE", "android.permission.USE_BIOMETRIC", "android.permission.HIDE_OVERLAY_WINDOWS", "fr.trousseau.clavier.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION"),
            infos.requestedPermissions!!.toSet())
        assertTrue(infos.providers!!.all { it.authority.startsWith("fr.trousseau.clavier") })
        assertEquals(listOf("main_en-GB.dict", "main_en-US.dict", "main_fr.dict"), DictionaryInfoUtils.getAssetsDictionaryList(contexte)!!.sorted())
    }

    @Test fun textesDesLicences() {
        val fichiers = contexte.assets.list("licences")!!
        assertEquals(7, fichiers.size)
        for (f in fichiers) { // recoller les lignes ne doit pas changer un mot
            val brut = contexte.assets.open("licences/$f").bufferedReader().use { it.readText() }
            assertEquals(brut.split(Regex("\\s+")), texteDeLicence(contexte, f).split(Regex("\\s+")), f)
        }
    }

    /** Premier lancement : on retient la version de HeliBoard, pas la nôtre, et rien d'autre ne change. */
    @Test fun versionRetenue() {
        assertEquals(BuildConfig.HELIBOARD_VERSION_CODE, contexte.prefs().getInt(Settings.PREF_VERSION_CODE, 0))
    }

    /** Une sauvegarde de l'ancien clavier (version d'essai) peut rapporter ce réglage : il ferait écrire chaque mot tapé dans le journal. */
    @Test fun jamaisDeJournalDesMotsTapes() {
        contexte.prefs().edit(commit = true) { putBoolean(DebugSettings.PREF_DEBUG_MODE, true) }
        DebugFlags.init(contexte)
        assertFalse(DebugFlags.DEBUG_ENABLED)
    }

    @Test fun lanceur() {
        val i = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER).setPackage(contexte.packageName)
        assertEquals(listOf(AccueilActivity::class.java.name), contexte.packageManager.queryIntentActivities(i, 0).map { it.activityInfo.name })
        assertEquals("Trousseau", contexte.getString(R.string.english_ime_name))
    }
}

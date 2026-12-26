// SPDX-License-Identifier: GPL-3.0-only
package fr.trousseau.coffre

import android.content.Context
import android.content.pm.ApplicationInfo
import android.content.pm.PackageManager
import androidx.test.core.app.ApplicationProvider
import helium314.keyboard.latin.R
import org.junit.Assert.assertEquals
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.xmlpull.v1.XmlPullParser

/** Ce qu'Android et les autres applis peuvent ouvrir, copier ou effacer. */
@RunWith(RobolectricTestRunner::class)
class PortesTest {
    private val contexte = ApplicationProvider.getApplicationContext<Context>()
    private val appli: ApplicationInfo get() = contexte.applicationInfo

    /** Une porte de plus, même venue d'une bibliothèque, doit être une décision. */
    @Test fun `ce que les autres applis peuvent ouvrir`() {
        val tout = contexte.packageManager.getPackageInfo(contexte.packageName, PackageManager.GET_ACTIVITIES or
            PackageManager.GET_SERVICES or PackageManager.GET_RECEIVERS or PackageManager.GET_PROVIDERS)
        fun court(nom: String) = nom.substringAfterLast('.')
        assertEquals(setOf("AccueilActivity", "SettingsActivity", "SpellCheckerSettingsActivity"),
            tout.activities!!.filter { it.exported }.map { court(it.name) }.toSet())
        assertEquals("réservés au système", mapOf(
            "LatinIME" to "android.permission.BIND_INPUT_METHOD",
            "AndroidSpellCheckerService" to "android.permission.BIND_TEXT_SERVICE",
            "ProfileInstallReceiver" to "android.permission.DUMP",
        ), tout.services!!.filter { it.exported }.associate { court(it.name) to it.permission } +
            tout.receivers!!.filter { it.exported }.associate { court(it.name) to it.permission })
        assertEquals(emptyList<String>(), tout.providers!!.filter { it.exported }.map { it.name })
    }

    @Test fun `rien ne part vers Google ni vers un autre telephone`() {
        assertEquals(0, appli.flags and ApplicationInfo.FLAG_ALLOW_BACKUP)
        val exclus = mutableMapOf<String, MutableSet<String?>>()
        contexte.resources.getXml(R.xml.data_extraction_rules).use { xml ->
            var partie = ""
            while (xml.next() != XmlPullParser.END_DOCUMENT) if (xml.eventType == XmlPullParser.START_TAG) when (xml.name) {
                "cloud-backup", "device-transfer" -> partie = xml.name
                "exclude" -> { assertEquals(".", xml.getAttributeValue(null, "path")); exclus.getOrPut(partie) { mutableSetOf() } += xml.getAttributeValue(null, "domain") }
                "include" -> throw AssertionError("rien n'est inclus")
            }
        }
        val domaines = listOf("root", "file", "database", "sharedpref").flatMap { listOf(it, "device_$it") } + "external"
        assertEquals(mapOf("cloud-backup" to domaines.toSet(), "device-transfer" to domaines.toSet()), exclus)
    }

    /** « Effacer les données », conseillé partout pour un clavier qui va mal, effacerait le coffre et sa clé sans une empreinte. */
    @Test fun `les reglages d'Android ne proposent pas d'effacer le coffre`() {
        assertEquals("fr.trousseau.clavier.AccueilActivity", appli.manageSpaceActivityName)
    }
}

// SPDX-License-Identifier: GPL-3.0-only
package helium314.keyboard.rendu

import android.graphics.BitmapFactory
import android.os.SystemClock
import android.view.MotionEvent
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.material3.Surface
import androidx.compose.ui.Modifier
import androidx.core.graphics.ColorUtils
import fr.trousseau.clavier.ThemeTrousseau
import helium314.keyboard.latin.utils.SubtypeSettings
import helium314.keyboard.latin.utils.locale
import helium314.keyboard.settings.SettingsActivity
import helium314.keyboard.settings.preferences.SwitchPreference
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertTrue

/** Les réglages du clavier, tels qu'on les atteint depuis l'appli. */
class ReglagesRendu : Rendu() {
    /** WCAG 1.4.11 : la forme d'une commande se distingue à 3 pour 1. */
    @Test fun `un interrupteur eteint se voit`() = capture("reglage-eteint") {
        compose { ThemeTrousseau(nuit) { Surface(Modifier.safeDrawingPadding()) { SwitchPreference("Un réglage", key = "essai", default = false) } } }
        val image = BitmapFactory.decodeFile(photo().path)
        val dp = image.width / 360
        // de la plus à la moins étendue : la page, la piste, puis le bouton et son trait
        val (page, piste, bouton) = (30 * dp until 90 * dp).flatMap { y -> (image.width - 64 * dp until image.width).map { x -> image.getPixel(x, y) } }
            .groupingBy { it }.eachCount().entries.sortedByDescending { it.value }.take(3).map { it.key }
        for (autour in listOf(page, piste)) ColorUtils.calculateContrast(bouton, autour).let { assertTrue(it >= 3, "$mode : $it") }
    }

    @Test fun `rien en anglais`() = capture("reglages-avances", listOf(Mode.JOUR)) {
        activite(SettingsActivity::class.java)
        toucher("Paramètres avancés")
        val vus = LinkedHashSet<String>()
        do { val avant = vus.size; vus += textes(); glisser() } while (vus.size > avant)
        assertEquals(emptyList(), vus.filter { it in listOf("Letters", "Words") || "unknown" in it })
        assertTrue("Lettres" in vus && "Charger la bibliothèque de saisie gestuelle" in vus, vus.toString())
    }

    /** Le français sert dès l'installation, sans avoir été choisi : la liste le dit, et une langue de plus ne le remplace pas. */
    @Test fun `une langue de plus garde le francais`() = capture("reglages-langues") {
        activite(SettingsActivity::class.java)
        toucher("Langues & Dispositions")
        fun langues() = SubtypeSettings.getEnabledSubtypes(true).map { it.locale().toLanguageTag() }.toSet()
        fun basculer(langue: String) {
            val (racine, _, y) = Reperage.chercher(langue).first()
            val debut = SystemClock.uptimeMillis()
            for (geste in listOf(MotionEvent.ACTION_DOWN, MotionEvent.ACTION_UP))
                racine.dispatchTouchEvent(MotionEvent.obtain(debut, debut + 50, geste, racine.width * .9f, y, 0))
            patienter()
        }
        assertEquals(setOf("fr"), langues())
        photo("avant")
        basculer("Français (Suisse)"); assertEquals(setOf("fr", "fr-CH"), langues())
        basculer("Français"); assertEquals(setOf("fr-CH"), langues())
        basculer("Français (Suisse)"); basculer("Français"); assertEquals(setOf("fr"), langues(), "il en reste toujours une")
    }

    private fun Scene.glisser() {
        val racine = Photographe.fenetres().first()
        val debut = SystemClock.uptimeMillis()
        fun doigt(action: Int, pas: Int) =
            racine.dispatchTouchEvent(MotionEvent.obtain(debut, SystemClock.uptimeMillis(), action, racine.width / 2f, racine.height * (.8f - .03f * pas), 0))
        doigt(MotionEvent.ACTION_DOWN, 0)
        for (pas in 1..20) { patienter(16); doigt(MotionEvent.ACTION_MOVE, pas) }
        doigt(MotionEvent.ACTION_UP, 20)
        patienter(900)
    }
}

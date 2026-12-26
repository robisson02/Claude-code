// SPDX-License-Identifier: GPL-3.0-only
package helium314.keyboard.latin

import helium314.keyboard.latin.correcteur.CorrecteurReel
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.shadows.ShadowLog
import kotlin.test.assertNotNull

/**
 * Le moteur doit se charger depuis les ressources telles que l'APK les contient. L'outil de construction d'Android
 * décompresse les fichiers « .gz » et leur retire cette extension : sans ce test, le clavier publié n'avait jamais
 * chargé son moteur, et l'erreur n'apparaissait que dans le journal du téléphone.
 */
@RunWith(RobolectricTestRunner::class)
class ChargementMoteurTest {
    private fun champ(nom: String) = CorrecteurReel::class.java.getDeclaredField(nom).apply { isAccessible = true }

    @Test fun `le moteur se charge depuis les ressources de l'application`() {
        // Un autre test a pu le charger avant celui-ci.
        champ("saisie").set(null, null)
        champ("chargementLance").set(null, false)
        CorrecteurReel.initialiser(RuntimeEnvironment.getApplication())

        val limite = System.nanoTime() + 60_000_000_000
        fun journal() = ShadowLog.getLogsForTag("CorrecteurReel").joinToString { "${it.msg} ${it.throwable ?: ""}" }
        while (champ("saisie").get(null) == null && journal().isEmpty() && System.nanoTime() < limite) Thread.sleep(50)
        assertNotNull(champ("saisie").get(null), "le moteur ne s'est pas chargé : ${journal()}")
    }
}

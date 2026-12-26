// SPDX-License-Identifier: GPL-3.0-only
package helium314.keyboard.latin.correcteur

import android.content.Context
import androidx.test.core.app.ApplicationProvider
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import kotlin.test.Test
import kotlin.test.assertNotNull

/**
 * Le dictionnaire du correcteur doit s'ouvrir tel qu'il est rangé dans l'APK. L'outil de construction Android décompresse
 * les assets en .gz et leur retire ce suffixe : demandé sous son ancien nom, il manquait et le moteur restait éteint,
 * sans autre signe qu'une ligne dans le journal.
 */
@RunWith(RobolectricTestRunner::class)
class ChargementLexiqueTest {
    @Test fun leMoteurSeCharge() {
        val debut = System.currentTimeMillis()
        CorrecteurReel.initialiser(ApplicationProvider.getApplicationContext<Context>())
        val moteur = CorrecteurReel::class.java.getDeclaredField("saisie").apply { isAccessible = true }
        while (moteur.get(null) == null && System.currentTimeMillis() < debut + 120_000) Thread.sleep(50)
        assertNotNull(moteur.get(null), "le moteur n'est pas chargé")
    }
}

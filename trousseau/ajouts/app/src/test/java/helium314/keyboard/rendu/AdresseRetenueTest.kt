// SPDX-License-Identifier: GPL-3.0-only
package helium314.keyboard.rendu

import android.os.SystemClock
import android.view.MotionEvent
import android.view.View
import android.view.ViewGroup
import android.widget.TextView
import fr.correcteurreel.Saisie
import helium314.keyboard.latin.correcteur.CorrecteurReel
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import org.robolectric.util.ReflectionHelpers

/** Un e-mail déjà tapé, dans la vraie bande : l'appui long puis la corbeille l'oublient, même s'il y est raccourci. */
class AdresseRetenueTest : Rendu() {
    private val adresse = "marguerite.dubois@exemple.fr"
    private val retenues get() =
        ReflectionHelpers.getStaticField<Saisie>(CorrecteurReel::class.java, "saisie").correcteur.profil.adresses.toList()

    private fun mots(vue: View): List<TextView> = when (vue) {
        is TextView -> listOf(vue)
        is ViewGroup -> (0 until vue.childCount).flatMap { mots(vue.getChildAt(it)) }
        else -> emptyList()
    }

    @Test fun adresseRetenue() = capture("adresse-retenue") {
        val c = clavier(Champ.TEXTE).taper("$adresse ")
        assertEquals(listOf(adresse), retenues)
        c.taper("mar")
        photo()
        val mot = mots(c.barre).first { '…' in it.text }
        mot.performLongClick()
        photo("corbeille")
        val debut = SystemClock.uptimeMillis()
        for (geste in listOf(MotionEvent.ACTION_DOWN, MotionEvent.ACTION_UP))
            mot.dispatchTouchEvent(MotionEvent.obtain(debut, debut, geste, 9f, 9f, 0))
        patienter()
        assertEquals(emptyList<String>(), retenues)
        assertTrue(mots(c.barre).none { '…' in it.text })
    }
}

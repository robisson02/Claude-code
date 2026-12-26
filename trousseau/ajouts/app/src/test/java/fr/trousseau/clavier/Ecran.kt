// SPDX-License-Identifier: GPL-3.0-only
package fr.trousseau.clavier

import android.graphics.Bitmap
import android.graphics.Canvas
import android.os.Looper
import android.view.View
import android.view.ViewGroup
import androidx.compose.ui.node.RootForTest
import androidx.compose.ui.semantics.SemanticsActions
import androidx.compose.ui.semantics.SemanticsNode
import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.semantics.getOrNull
import org.robolectric.Shadows.shadowOf
import org.robolectric.android.controller.ActivityController
import java.time.Duration

/** Lire et toucher un écran Compose sans téléphone ni dépendance de plus : on passe par l'arbre d'accessibilité. */
object Ecran {
    private fun vues(v: View): List<View> = listOf(v) + if (v is ViewGroup) (0 until v.childCount).flatMap { vues(v.getChildAt(it)) } else emptyList()
    private fun noeuds(n: SemanticsNode): List<SemanticsNode> = listOf(n) + n.children.flatMap { noeuds(it) }
    private fun tous(racine: View) = vues(racine).filterIsInstance<RootForTest>().flatMap { noeuds(it.semanticsOwner.rootSemanticsNode) }
    /** Les espaces insécables sont lues comme des espaces : les essais écrivent les phrases comme le code. */
    private fun String.simple() = replace('\u00A0', ' ')
    private fun SemanticsNode.dit(texte: String) =
        noeuds(this).any { n -> n.config.getOrNull(SemanticsProperties.Text).orEmpty().any { it.text.simple() == texte } ||
            texte in n.config.getOrNull(SemanticsProperties.ContentDescription).orEmpty() }

    fun textes(racine: View): List<String> = tous(racine.also { dessiner(it) }).flatMap { it.config.getOrNull(SemanticsProperties.Text).orEmpty() }.map { it.text.simple() }

    fun toucher(racine: View, texte: String) {
        dessiner(racine)
        val n = tous(racine).filter { it.config.contains(SemanticsActions.OnClick) && it.dit(texte) }.minBy { noeuds(it).size }
        n.config[SemanticsActions.OnClick].action!!()
        attendre()
    }

    fun attendre() = repeat(6) { shadowOf(Looper.getMainLooper()).idleFor(Duration.ofMillis(100)); Thread.sleep(30) }

    /** Une activité laissée ouverte garde des images en attente, et l'horloge de Compose reste bloquée pour les essais suivants. */
    fun fermer(pilote: ActivityController<*>) { pilote.close(); attendre() }

    /** Une image, comme en ferait le téléphone : sans elle, les listes de Compose restent vides (elles se remplissent à la mise en page). */
    internal fun dessiner(vue: View) = Bitmap.createBitmap(vue.width, vue.height, Bitmap.Config.ARGB_8888).also { vue.draw(Canvas(it)) }
}

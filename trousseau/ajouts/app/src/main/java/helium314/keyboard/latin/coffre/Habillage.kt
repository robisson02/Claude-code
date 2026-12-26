// SPDX-License-Identifier: GPL-3.0-only

package helium314.keyboard.latin.coffre

import android.content.Context
import android.content.res.ColorStateList
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.Drawable
import android.graphics.drawable.GradientDrawable
import android.graphics.drawable.InsetDrawable
import android.graphics.drawable.RippleDrawable
import android.graphics.fonts.Font
import android.graphics.fonts.FontFamily
import android.graphics.fonts.FontStyle
import androidx.annotation.DrawableRes
import androidx.core.content.ContextCompat
import androidx.core.graphics.ColorUtils
import helium314.keyboard.latin.R
import helium314.keyboard.latin.common.ColorType
import helium314.keyboard.latin.settings.Settings
import helium314.keyboard.latin.utils.dpToPx
import kotlin.math.min

/** L'apparence du coffre sur le clavier : la police et les formes de l'appli, sur les couleurs des touches. */
internal object Habillage {
    private val polices = HashMap<Int, Typeface>()

    /** La police de l'appli, variable : chaque graisse est une position sur son axe « wght ». */
    fun police(context: Context, graisse: Int): Typeface = polices.getOrPut(graisse) {
        val police = Font.Builder(context.resources, R.font.plus_jakarta_sans)
            .setWeight(graisse).setFontVariationSettings("'wght' $graisse").build()
        Typeface.CustomFallbackBuilder(FontFamily.Builder(police).build())
            .setStyle(FontStyle(graisse, FontStyle.FONT_SLANT_UPRIGHT)).setSystemFallback("sans-serif").build()
    }

    fun couleur(type: ColorType, opacite: Int = 0xFF): Int =
        ColorUtils.setAlphaComponent(Settings.getValues().mColors.get(type), opacite)

    /**
     * Un fond arrondi, avec son [trait], qui réagit au doigt. [marge] : ce qui se touche sans se voir, au-dessus et au-dessous.
     * [encre] : la couleur du texte posé dessus.
     */
    fun fond(context: Context, encre: Int, couleur: Int, trait: Int, rayon: Int, marge: Int = 0): Drawable {
        val res = context.resources
        fun forme(couleur: Int) = GradientDrawable().apply { setColor(couleur); cornerRadius = rayon.dpToPx(res).toFloat() }
        val vu = forme(couleur).apply { setStroke(1.dpToPx(res), trait) }
        val appui = RippleDrawable(ColorStateList.valueOf(ColorUtils.setAlphaComponent(encre, 0x24)), vu, forme(Color.WHITE))
        return InsetDrawable(appui, 0, marge.dpToPx(res), 0, marge.dpToPx(res))
    }

    /** Une icône de l'appli (traits noirs), à la couleur voulue. */
    fun icone(context: Context, @DrawableRes icone: Int, couleur: Int, taille: Int): Drawable =
        ContextCompat.getDrawable(context, icone)!!.mutate().apply { setTint(couleur); setBounds(0, 0, taille, taille) }

    /** Les textes de la bande suivent la taille choisie dans Android, mais pas au-delà de ce que sa hauteur permet. */
    fun echelle(context: Context) = min(context.resources.configuration.fontScale, 1.2f)
}

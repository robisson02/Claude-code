// SPDX-License-Identifier: GPL-3.0-only

package helium314.keyboard.latin.coffre

import android.content.Context
import android.content.Intent
import android.os.Build
import android.util.AttributeSet
import android.view.LayoutInflater
import android.view.View
import android.view.ViewGroup
import android.view.inputmethod.EditorInfo
import android.widget.Button
import android.widget.LinearLayout
import android.widget.TextView
import android.window.OnBackInvokedCallback
import android.window.OnBackInvokedDispatcher
import androidx.annotation.RequiresApi
import androidx.compose.ui.graphics.toArgb
import androidx.core.view.ViewCompat
import androidx.core.view.isInvisible
import androidx.core.view.isVisible
import androidx.recyclerview.widget.GridLayoutManager
import androidx.recyclerview.widget.RecyclerView
import fr.trousseau.clavier.AccueilActivity
import fr.trousseau.clavier.Teintes
import fr.trousseau.coffre.RECENTES
import helium314.keyboard.keyboard.KeyboardElement
import helium314.keyboard.keyboard.KeyboardLayoutSet
import helium314.keyboard.keyboard.KeyboardSwitcher
import helium314.keyboard.keyboard.MainKeyboardView
import helium314.keyboard.keyboard.PointerTracker
import helium314.keyboard.latin.LatinIME
import helium314.keyboard.latin.R
import helium314.keyboard.latin.common.ColorType
import helium314.keyboard.latin.settings.Settings
import helium314.keyboard.latin.utils.ResourceUtils
import helium314.keyboard.latin.utils.dpToPx

/**
 * Le coffre à la place des touches. Seul KeyboardState l'ouvre et le ferme (touche Coffre, ABC, retour, autre champ) :
 * ni [ouvrir] ni [fermer] ne doivent changer l'état du clavier.
 */
class CoffreView @JvmOverloads constructor(
    context: Context, attrs: AttributeSet?, defStyle: Int = R.attr.clipboardHistoryViewStyle
) : LinearLayout(context, attrs, defStyle) {
    private var ouvert = false
    private var retour: RetourCoffre? = null

    private val liste by lazy { findViewById<RecyclerView>(R.id.coffre_liste) }
    private val vide by lazy { findViewById<View>(R.id.coffre_vide) }
    private val message by lazy { findViewById<TextView>(R.id.coffre_message) }
    private val versLappli by lazy { findViewById<Button>(R.id.coffre_ouvrir) }
    private val rangeeDuBas by lazy { findViewById<MainKeyboardView>(R.id.bottom_row_keyboard) }

    init {
        fitsSystemWindows = true // comme le presse-papiers : laisse la place de la barre de navigation
        ViewCompat.setAccessibilityPaneTitle(this, context.getString(R.string.coffre))
        // les noms et les identifiants : absents d'un écran partagé ou enregistré
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.VANILLA_ICE_CREAM) contentSensitivity = CONTENT_SENSITIVITY_SENSITIVE
    }

    /** La même place que les touches, d'après les réglages (paysage, une main et flottant compris). */
    override fun onMeasure(widthMeasureSpec: Int, heightMeasureSpec: Int) {
        val reglages = Settings.getValues()
        val largeur = ResourceUtils.getKeyboardWidth(context, reglages) + paddingLeft + paddingRight
        val hauteur = ResourceUtils.getSecondaryKeyboardHeight(resources, reglages) + paddingTop + paddingBottom
        super.onMeasure(
            MeasureSpec.makeMeasureSpec(largeur, MeasureSpec.EXACTLY),
            MeasureSpec.makeMeasureSpec(hauteur, MeasureSpec.EXACTLY)
        )
    }

    /** Appelé aussi à chaque rechargement du clavier (redimensionnement compris) : doit rester léger. */
    fun ouvrir(service: LatinIME) {
        fermer()
        ouvert = true
        rangeeDuBas.setKeyboardActionListener(service.mKeyboardActionListener)
        PointerTracker.switchTo(rangeeDuBas)
        rangeeDuBas.setKeyboard(
            KeyboardLayoutSet.Builder.buildEmojiClipBottomRow(context, service.currentInputEditorInfo ?: EditorInfo())
                .getKeyboard(KeyboardElement.CLIPBOARD_BOTTOM_ROW)
        )
        remplir(service)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) retour = RetourCoffre(service).also { it.poser() }
    }

    /** La catégorie choisie, telle qu'elle est en ce moment dans le coffre. */
    fun remplir(service: LatinIME) {
        val panneau = service.mSourceCoffre.panneau()
        liste.isVisible = panneau.lignes.isNotEmpty()
        vide.isVisible = panneau.message != null
        if (panneau.message != null) refuser(service, panneau.message, panneau.bouton)

        val colonnes = (ResourceUtils.getKeyboardWidth(context, Settings.getValues()) / 280.dpToPx(resources)).coerceAtLeast(1)
        val lignes = Lignes(panneau.lignes, colonnes) { ligne ->
            KeyboardSwitcher.getInstance().resetKeyboardStateToAlphabet() // ferme d'abord le panneau
            service.mSourceCoffre.ligneChoisie(ligne)
        }
        liste.adapter = lignes
        liste.layoutManager = GridLayoutManager(context, colonnes).apply {
            spanSizeLookup = object : GridLayoutManager.SpanSizeLookup() {
                override fun getSpanSize(position: Int) = if (lignes.estUnTitre(position)) colonnes else 1
            }
        }
    }

    private fun refuser(service: LatinIME, pourquoi: String, avecBouton: Boolean) {
        message.text = pourquoi
        message.typeface = Habillage.police(context, 500)
        message.setTextColor(Habillage.couleur(ColorType.KEY_TEXT))
        versLappli.isVisible = avecBouton
        versLappli.typeface = Habillage.police(context, 600)
        versLappli.setTextColor(Teintes.Creme.toArgb())
        versLappli.background = Habillage.fond(context, Teintes.Creme.toArgb(), Teintes.Nuit2.toArgb(), Teintes.Or.toArgb(), rayon = 12)
        versLappli.setOnClickListener {
            BandeCoffre.vibrer(it)
            // comme l'icône de l'appli : ce qui y était en cours reste là
            service.startActivity(Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER)
                .setClass(service, AccueilActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
            service.requestHideSelf(0)
        }
    }

    /** Appelé aussi quand le clavier est détruit ou refait, panneau fermé : ne fait alors rien. */
    fun fermer() {
        if (!ouvert) return
        ouvert = false
        liste.adapter = null
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) retour?.retirer()
        retour = null
    }

    /** Les fiches, les plus récentes d'abord ; deux petits titres les séparent des autres quand il y en a beaucoup. */
    private class Lignes(
        lignes: List<LigneCoffre>, private val colonnes: Int, private val choisir: (LigneCoffre) -> Unit,
    ) : RecyclerView.Adapter<Lignes.Vue>() {
        private val elements: List<Any> = if (lignes.size <= SANS_TITRES) lignes
            else listOf("Récents") + lignes.take(RECENTES) + "De A à Z" + lignes.drop(RECENTES)

        class Vue(vue: View) : RecyclerView.ViewHolder(vue)

        fun estUnTitre(position: Int) = elements[position] is String

        override fun getItemCount() = elements.size

        override fun getItemViewType(position: Int) = if (estUnTitre(position)) R.layout.coffre_titre else R.layout.coffre_ligne

        override fun onCreateViewHolder(parent: ViewGroup, viewType: Int): Vue {
            val context = parent.context
            val vue = LayoutInflater.from(context).inflate(viewType, parent, false)
            if (vue is TextView) {
                vue.typeface = Habillage.police(context, 600)
                vue.setTextColor(Habillage.couleur(ColorType.KEY_HINT_TEXT))
                ViewCompat.setAccessibilityHeading(vue, true)
            } else {
                val encre = Habillage.couleur(ColorType.KEY_TEXT)
                vue.background = Habillage.fond(context, encre, 0, 0, rayon = 0)
                vue.findViewById<TextView>(R.id.coffre_nom).apply { typeface = Habillage.police(context, 600); setTextColor(encre) }
                vue.findViewById<TextView>(R.id.coffre_detail).apply {
                    typeface = Habillage.police(context, 400)
                    setTextColor(Habillage.couleur(ColorType.KEY_TEXT, 0xC0))
                }
                vue.findViewById<View>(R.id.coffre_filet).setBackgroundColor(Habillage.couleur(ColorType.KEY_TEXT, 0x1C))
            }
            return Vue(vue)
        }

        override fun onBindViewHolder(vue: Vue, position: Int) {
            val ligne = elements[position]
            if (ligne !is LigneCoffre) {
                (vue.itemView as TextView).text = ligne as String
                return
            }
            vue.itemView.findViewById<TextView>(R.id.coffre_nom).text = ligne.nom
            vue.itemView.findViewById<TextView>(R.id.coffre_detail).apply {
                text = ligne.detail
                isVisible = ligne.detail.isNotEmpty()
            }
            // un filet entre deux fiches, comme dans l'appli ; sur plusieurs colonnes, sous chacune
            vue.itemView.findViewById<View>(R.id.coffre_filet).isInvisible = colonnes == 1 && elements.getOrNull(position + 1) !is LigneCoffre
            vue.itemView.contentDescription = ligne.lecture
            vue.itemView.setOnClickListener {
                BandeCoffre.vibrer(it)
                choisir(ligne)
            }
        }
    }

    private companion object {
        /** Tout se voit presque d'un coup d'œil : les titres n'aideraient pas. */
        const val SANS_TITRES = 6
    }
}

/**
 * Le geste retour ferme le panneau, pas le clavier. Depuis Android 15 QPR1, le système ferme tout le clavier sans passer par
 * LatinIME.onKeyDown : il faut donc se déclarer avant lui. Demande enableOnBackInvokedCallback="true" (déjà dans le manifeste).
 */
@RequiresApi(Build.VERSION_CODES.TIRAMISU)
private class RetourCoffre(service: LatinIME) {
    private val aiguilleur = service.window.onBackInvokedDispatcher
    private val rappel = OnBackInvokedCallback { KeyboardSwitcher.getInstance().resetKeyboardStateToAlphabet() }
    fun poser() = aiguilleur.registerOnBackInvokedCallback(OnBackInvokedDispatcher.PRIORITY_OVERLAY, rappel)
    fun retirer() = aiguilleur.unregisterOnBackInvokedCallback(rappel)
}

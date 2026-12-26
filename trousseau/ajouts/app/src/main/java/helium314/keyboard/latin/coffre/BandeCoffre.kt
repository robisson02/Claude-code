// SPDX-License-Identifier: GPL-3.0-only

package helium314.keyboard.latin.coffre

import android.content.Context
import android.graphics.Rect
import android.text.TextUtils
import android.util.TypedValue
import android.view.Gravity
import android.view.View
import android.view.ViewGroup.LayoutParams.MATCH_PARENT
import android.view.ViewGroup.LayoutParams.WRAP_CONTENT
import android.view.inputmethod.InlineSuggestion
import android.widget.Button
import android.widget.HorizontalScrollView
import android.widget.LinearLayout
import android.widget.TextView
import androidx.compose.ui.graphics.toArgb
import androidx.core.view.doOnNextLayout
import fr.trousseau.clavier.Teintes
import fr.trousseau.clavier.insecable
import fr.trousseau.coffre.Categorie
import helium314.keyboard.accessibility.AccessibilityUtils
import helium314.keyboard.event.HapticEvent
import helium314.keyboard.keyboard.internal.keyboard_parser.floris.KeyCode
import helium314.keyboard.latin.AudioAndHapticFeedbackManager
import helium314.keyboard.latin.LatinIME
import helium314.keyboard.latin.R
import helium314.keyboard.latin.common.ColorType
import helium314.keyboard.latin.inputlogic.InputLogic
import helium314.keyboard.latin.settings.Settings
import helium314.keyboard.latin.suggestions.SuggestionStripView
import helium314.keyboard.latin.utils.InlineAutofillUtils
import helium314.keyboard.latin.utils.ToolbarKey
import helium314.keyboard.latin.utils.ToolbarMode
import helium314.keyboard.latin.utils.createToolbarKey
import helium314.keyboard.latin.utils.dpToPx

/** Le coffre dans la bande de suggestions, par le même chemin que le presse-papiers et le remplissage d'Android. */
object BandeCoffre {
    /** Notre vue, ou celle que nous partageons avec un autre gestionnaire ; son tag dit ce que nous y montrons. */
    private val ID = View.generateViewId()

    /**
     * À appeler avant de mettre quoi que ce soit dans la bande.
     * @return vrai si elle est prise par ce que le coffre a à montrer (voir SourceTrousseau.bande)
     */
    @JvmStatic
    fun montrer(service: LatinIME, logique: InputLogic, bande: SuggestionStripView): Boolean {
        val contenu = service.mSourceCoffre.bande(logique, bande.panneauOuvert) ?: return false
        val enPlace = bande.findViewById<View>(ID)
        // Déjà là : ne rien refaire. Dans un champ de mot de passe, la bande est redemandée à chaque touche.
        if (enPlace?.tag == contenu) return true
        if (enPlace is VuePastilles && contenu is ContenuBande.Pastilles && contenu.choisie != null) {
            enPlace.choisir(contenu.choisie) // sur place : TalkBack garde sa position
            enPlace.tag = contenu
            return true
        }
        val vue = vue(bande.context, service, contenu)
        vue.id = ID
        vue.tag = contenu
        vue.layoutParams = LinearLayout.LayoutParams(0, MATCH_PARENT, 1f)
        bande.setExternalSuggestionView(vue, false)
        if (contenu is ContenuBande.APoursuivre && contenu.message != null) annoncer(vue, contenu.message)
        // Rien de tout cela ne doit rester caché derrière la barre d'outils dépliée.
        if (Settings.getValues().mToolbarMode == ToolbarMode.EXPANDABLE) bande.setToolbarVisibility(false)
        return true
    }

    @JvmStatic
    fun estMontre(bande: SuggestionStripView) = bande.findViewById<View>(ID) != null

    /** Le coffre ou le champ a changé : la bande n'est refaite que si ce qu'elle en montre n'est plus à jour. */
    @JvmStatic
    fun coffreChange(service: LatinIME, logique: InputLogic, bande: SuggestionStripView) {
        if (!montrer(service, logique, bande) && bande.findViewById<View>(ID)?.tag != null) service.redessinerBande()
    }

    /**
     * Les suggestions d'un autre gestionnaire (Samsung Pass, Google) arrivent : les nôtres viennent devant.
     * @return null si la bande ne se partage pas : panneau ou fiche ouverte, valeur que le champ n'a pas prise
     */
    @JvmStatic
    fun avec(
        autres: List<InlineSuggestion>, contexte: Context, service: LatinIME, logique: InputLogic, bande: SuggestionStripView,
    ): View? {
        val contenu = service.mSourceCoffre.bande(logique, bande.panneauOuvert)
        if (contenu != null && contenu !is ContenuBande.Propositions) return null
        val notres = (contenu as? ContenuBande.Propositions)?.let { rangee(bande.context, service, it.puces) }
        notres?.layoutParams = LinearLayout.LayoutParams(WRAP_CONTENT, MATCH_PARENT)
        return InlineAutofillUtils.createView(autres, contexte, notres).apply {
            id = ID
            tag = contenu
        }
    }

    /** Le champ est dans notre propre appli : on n'y remplit pas le coffre avec le coffre. */
    @JvmStatic
    fun chezNous(context: Context) = Settings.getValues().mInputAttributes.mTargetApplicationPackageName == context.packageName

    private fun vue(context: Context, service: LatinIME, contenu: ContenuBande): View = when (contenu) {
        is ContenuBande.Pastilles -> if (contenu.choisie == null) View(context) else VuePastilles(context, contenu.choisie) {
            service.mSourceCoffre.categorie = it
            service.coffreChange()
        }
        is ContenuBande.APoursuivre -> {
            val message = contenu.message?.let { message(context, it) }
            if (message != null && contenu.formes.isEmpty()) message
            else Defilant(rangee(context, service, contenu.formes).apply {
                if (message != null) addView(message, 0, LinearLayout.LayoutParams(156.dpToPx(resources), MATCH_PARENT))
            })
        }
        is ContenuBande.FicheOuverte -> LinearLayout(context).apply {
            addView(Defilant(rangee(context, service, contenu.puces)), LinearLayout.LayoutParams(0, MATCH_PARENT, 1f))
            addView(croix(context, service), LinearLayout.LayoutParams(40.dpToPx(resources), MATCH_PARENT))
        }
        is ContenuBande.Propositions -> Defilant(rangee(context, service, contenu.puces))
    }

    /** Peu de boutons : au milieu ; beaucoup : on fait défiler, et le bord s'estompe pour le dire. */
    private open class Defilant(rangee: LinearLayout) : HorizontalScrollView(rangee.context) {
        init {
            isHorizontalScrollBarEnabled = false
            overScrollMode = OVER_SCROLL_NEVER
            isFillViewport = true
            isHorizontalFadingEdgeEnabled = true
            setFadingEdgeLength(20.dpToPx(resources))
            addView(rangee, LayoutParams(WRAP_CONTENT, MATCH_PARENT))
        }
    }

    private fun rangee(context: Context, service: LatinIME, puces: List<Puce>) = LinearLayout(context).apply {
        gravity = Gravity.CENTER
        puces.forEach { puce ->
            val icone = when (puce.genre) {
                Puce.Genre.MOT_DE_PASSE -> R.drawable.trousseau_cle
                Puce.Genre.CARTE -> R.drawable.trousseau_carte
                else -> null
            }
            addView(bouton(context, puce.texte, puce.lecture, icone) { service.mSourceCoffre.puceChoisie(puce) }.apply {
                // une adresse garde son début et son domaine
                ellipsize = if (puce.genre == Puce.Genre.ADRESSE) TextUtils.TruncateAt.MIDDLE else TextUtils.TruncateAt.END
            }, placeDeBouton(context))
        }
    }

    private fun placeDeBouton(context: Context) = LinearLayout.LayoutParams(WRAP_CONTENT, MATCH_PARENT).apply {
        marginStart = 3.dpToPx(context.resources)
        marginEnd = marginStart
    }

    private fun bouton(context: Context, texte: String, lecture: String, icone: Int? = null, action: () -> Unit): Button {
        val res = context.resources
        val echelle = Habillage.echelle(context)
        return Button(context, null, R.attr.suggestionWordStyle).apply { // Button : TalkBack dit « bouton »
            setPadding(12.dpToPx(res), 0, 12.dpToPx(res), 0)
            habiller(this, Habillage.couleur(ColorType.KEY_TEXT), Habillage.couleur(ColorType.KEY_BACKGROUND),
                Habillage.couleur(ColorType.KEY_TEXT, 0x26))
            typeface = Habillage.police(context, 600)
            setTextSize(TypedValue.COMPLEX_UNIT_DIP, 14 * echelle)
            includeFontPadding = false
            setHorizontallyScrolling(false) // le style l'active, et la bande ne sait alors plus défiler jusqu'à lui (TalkBack)
            text = texte
            contentDescription = lecture
            minWidth = 44.dpToPx(res)
            maxWidth = 256.dpToPx(res) // ce qui se voit d'un coup : au-delà, il faudrait faire défiler pour lire
            isFocusable = true
            if (icone != null) {
                val couleur = Habillage.couleur(ColorType.KEY_HINT_TEXT)
                setCompoundDrawablesRelative(Habillage.icone(context, icone, couleur, (17 * echelle).toInt().dpToPx(res)), null, null, null)
                compoundDrawablePadding = 7.dpToPx(res)
            }
            setOnClickListener {
                vibrer(it)
                action()
            }
        }
    }

    private fun habiller(bouton: Button, encre: Int, fond: Int, trait: Int) {
        bouton.setTextColor(encre)
        val cotes = bouton.paddingLeft
        bouton.background = Habillage.fond(bouton.context, encre, fond, trait, rayon = 20, marge = 4)
        bouton.setPadding(cotes, 0, cotes, 0) // le fond vient d'imposer les siennes
    }

    /** Deux lignes tiennent dans la bande ; le texte rapetisse un peu s'il le faut. */
    private fun message(context: Context, texte: String) = TextView(context).apply {
        text = texte.insecable()
        typeface = Habillage.police(context, 500)
        setTextColor(Habillage.couleur(ColorType.KEY_TEXT))
        gravity = Gravity.CENTER_VERTICAL
        includeFontPadding = false
        maxLines = 2
        setAutoSizeTextTypeUniformWithConfiguration(10, (13 * Habillage.echelle(context)).toInt(), 1, TypedValue.COMPLEX_UNIT_DIP)
        setPadding(6.dpToPx(resources), 0, 4.dpToPx(resources), 0)
    }

    private fun croix(context: Context, service: LatinIME): View {
        val croix = createToolbarKey(context, ToolbarKey.CLOSE_HISTORY)
        croix.contentDescription = context.getString(R.string.coffre_fermer)
        Settings.getValues().mColors.setColor(croix, ColorType.REMOVE_SUGGESTION_ICON)
        croix.isFocusable = true
        croix.setOnClickListener {
            vibrer(it)
            service.mSourceCoffre.fermerFiche()
            service.removeExternalSuggestions()
        }
        return croix
    }

    private fun annoncer(vue: View, texte: String) {
        val accessibilite = AccessibilityUtils.instance
        if (accessibilite.isAccessibilityEnabled) accessibilite.announceForAccessibility(vue, texte)
    }

    /** Le son et la vibration suivent les réglages du clavier, pas ceux du système. */
    internal fun vibrer(vue: View) =
        AudioAndHapticFeedbackManager.getInstance().performHapticAndAudioFeedback(KeyCode.NOT_SPECIFIED, vue, HapticEvent.KEY_PRESS)

    /** Les catégories du panneau : les pastilles de l'appli. */
    private class VuePastilles(context: Context, choisie: Categorie, toucher: (Categorie) -> Unit) : Defilant(LinearLayout(context)) {
        private val rangee = getChildAt(0) as LinearLayout
        private val boutons = Categorie.entries.map { bouton(context, nom(it), "") { toucher(it) } }
        private var place = 0

        init {
            rangee.setPadding(11.dpToPx(resources), 0, 0, 0) // le même bord gauche que les fiches
            boutons.forEach { rangee.addView(it, placeDeBouton(context)) }
            choisir(choisie)
            // clavier flottant, très étroit : la pastille choisie se voit
            doOnNextLayout {
                val bouton = boutons[choisie.ordinal]
                requestChildRectangleOnScreen(rangee, Rect(bouton.left, bouton.top, bouton.right, bouton.bottom), true)
            }
        }

        /** Petit écran ou grands caractères : les trois noms restent entiers, plus serrés puis plus petits. */
        override fun onMeasure(largeur: Int, hauteur: Int) {
            if (place != MeasureSpec.getSize(largeur)) {
                place = MeasureSpec.getSize(largeur)
                val taille = 14 * Habillage.echelle(context)
                for ((cotes, texte) in listOf(12 to taille, 8 to taille, 8 to 14f, 8 to 13f, 8 to 12f)) {
                    boutons.forEach {
                        it.setTextSize(TypedValue.COMPLEX_UNIT_DIP, texte)
                        it.setPadding(cotes.dpToPx(resources), 0, cotes.dpToPx(resources), 0)
                    }
                    rangee.measure(MeasureSpec.UNSPECIFIED, hauteur)
                    if (rangee.measuredWidth <= place) break
                }
            }
            super.onMeasure(largeur, hauteur)
        }

        fun choisir(choisie: Categorie) = Categorie.entries.zip(boutons).forEach { (categorie, bouton) ->
            val oui = categorie == choisie
            bouton.contentDescription = if (oui) "${nom(categorie)}, sélectionné" else nom(categorie)
            if (oui) habiller(bouton, Teintes.Creme.toArgb(), Teintes.Nuit2.toArgb(), Teintes.Or.toArgb())
            else habiller(bouton, Habillage.couleur(ColorType.KEY_TEXT, 0xD0), 0, Habillage.couleur(ColorType.KEY_TEXT, 0x26))
        }

        private fun nom(categorie: Categorie) = when (categorie) {
            Categorie.MOT_DE_PASSE -> "Mots de passe"
            Categorie.CARTE -> "Cartes"
            Categorie.EMAIL -> "E-mails"
        }
    }
}

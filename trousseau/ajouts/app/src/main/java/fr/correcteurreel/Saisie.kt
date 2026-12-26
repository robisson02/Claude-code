// Ce que le clavier demande au moteur pendant la frappe, sans rien qui dépende d'Android :
// le pont avec HeliBoard (clavier/heliboard/src/CorrecteurReel.kt) ne fait que traduire ses objets vers ceux-ci.
//
// Particularité du clavier : il garde « j'ai » ou « l'homme » en un seul mot, alors que le moteur raisonne sur
// « j' » + « ai ». Chaque fonction ne traite donc que le dernier morceau du mot, avec le morceau d'avant comme contexte.

package fr.correcteurreel

/** Nombre de mots en arrière que la grammaire peut encore retoucher : on ne modifie pas un texte ancien. */
const val MOTS_RETOUCHABLES = 4

private val ACCORD = Regex("([lnst]?e)?s?")

/** « er » dans « 1er », « km » dans « 10 km » : une abréviation, que le clavier garde telle quelle. */
fun suitUnNombre(avant: CharSequence?, mot: String) = avant?.lastOrNull()?.isDigit() == true && forme(mot) in APRES_UN_NOMBRE

/** Des mots du dictionnaire que l'on tape presque toujours pour autre chose : « s'il », « y a », « t'étais ». */
private val SANS_APOSTROPHE = setOf("sil", "ya", "tétais")

private val APRES_UN_NOMBRE = ("er re ère ere e ème eme è nd nde h min mn s sec ms j km m dm cm mm m² m³ kg g mg t l dl cl ml kw kwh w v ah mah " +
    "go mo ko to € eur k ke x pers ch cv ans").split(' ').toSet()

/** Ce que le moteur pense du mot en cours de frappe. */
class Avis(
    /** Correction à appliquer à l'espace, ou null. */
    val correction: String?,
    /** Le mot tapé est valide : le clavier ne doit pas le corriger. */
    val valide: Boolean,
    /** Propositions pour la barre de suggestions, la correction en premier. */
    val propositions: List<String>,
)

/** Remplacement dans le texte avant le curseur : tout ce qui suit [debut] devient [nouvelleFin]. */
class RemplacementFin(val debut: Int, val nouvelleFin: String)

class Saisie(val correcteur: Correcteur) {
    /** Corrections de grammaire que l'utilisateur a annulées, pour ne pas les refaire. */
    private val grammaireRefusee = HashSet<String>()

    private fun morceaux(mot: String) = tokeniser(mot) { correcteur.lexique.contient(it) }

    /**
     * Contexte du dernier morceau d'un mot : le morceau d'avant (« j' ») ou, à défaut, le mot précédent tel que
     * le clavier le donne (dont on garde aussi le dernier morceau : « ai » pour « j'ai »).
     */
    private fun contexte(parties: List<Mot>, motPrecedent: String?, debutPhrase: Boolean): ContexteMot {
        if (parties.size > 1) return ContexteMot(parties[parties.size - 2].texte, false)
        val precedent = motPrecedent?.takeIf { it.isNotEmpty() }?.let { morceaux(it).lastOrNull()?.texte }
        return ContexteMot(precedent, debutPhrase)
    }

    /**
     * Notre lexique n'a ni majuscules ni « œ » : quand le clavier propose le même mot, il sait mieux l'écrire (« Paris »,
     * « SNCF », « écœurant »), sauf s'il le connaît aussi comme nous (« pierre », « rose »). Il met pourtant des majuscules
     * à bien des mots ordinaires (« tu IRAS », « un OVNI », « Soufflez ») : ceux du lexique gardent leurs minuscules.
     */
    private fun commeLeClavier(mot: String, modele: Casse, parForme: Map<String, List<String>>, ctx: ContexteMot): String {
        val memes = parForme[forme(mot)].orEmpty().map { appliquerCasse(it, modele) }
            .filter { it == mot || !it.equals(mot, ignoreCase = true) || prendUneMajuscule(forme(mot).substringAfterLast('\''), ctx) }
        return if (modele == Casse.MIXTE || mot in memes) mot else memes.firstOrNull() ?: mot
    }

    private fun prendUneMajuscule(f: String, ctx: ContexteMot): Boolean = with(correcteur.lexique) {
        // « Jean », mais « un jean »
        !contient(f) || aCategorie(f, "SIG") ||
            // « à Paris », mais « les paris sont ouverts »
            (f in NOMS_PROPRES && (f != "paris" || DETERMINANTS[ctx.precedent?.let(::forme)]?.second != "p")) ||
            (aCategorie(f, "NPR") && !(aCategorie(f, "NOM") && ctx.precedent?.let(::forme) in DETERMINANTS))
    }

    private fun lettres(s: String) = cle(s).filter(Char::isLetter)

    /**
     * Mots collés : le clavier propose les mêmes lettres avec une séparation (« par contre », « je suis », « s'il »).
     * Le moteur, lui, ne sait que mettre un autre mot (« parcmètre », « jésus ») : il laisse alors le clavier décider.
     * Un mot qui existe (« surprends », « lavais ») ne se coupe jamais, sauf ceux qu'on n'écrit que faute d'apostrophe (« sil »).
     */
    private fun clavierSepare(tape: String, mot: Mot, valide: Boolean, propositions: List<String>): Boolean {
        val attendu = lettres(tape)
        val separations = tape.count { !it.isLetter() }
        val rang = propositions.indexOfFirst { p -> p.count { !it.isLetter() } > separations && lettres(p) == attendu }
        return if (valide) rang == 0 && mot.forme in SANS_APOSTROPHE && !correcteur.profil.estAppris(mot.forme) else rang >= 0
    }

    /**
     * Une première lettre « en trop » est presque toujours une élision mal tapée ou une abréviation, que le moteur
     * ferait disparaître : « jsuis » en « suis », « cc » en « c' », « p. ex. » en « l'. ex. ».
     */
    private fun perdUneElision(tape: String, correction: String): Boolean {
        val l = lettres(tape)
        val c = lettres(correction)
        return (correction.endsWith('\'') && c != l) || (l.length > 2 && l[0] in "cdjlmnsty" && l[0] != l[1] && c == l.drop(1))
    }

    private fun cleRefus(precedent: String?, avant: String, apres: String) =
        "${precedent?.let(::forme) ?: "^"}|${forme(avant)}→${forme(apres)}"

    /**
     * Pendant la frappe : propositions pour la barre et décision de corriger à l'espace.
     * Null si le moteur n'a pas d'avis : le clavier fait alors comme d'habitude.
     *
     * @param propositionsClavier les suggestions du clavier, de la meilleure à la moins bonne
     * @param connuDuClavier le mot tapé figure dans le dictionnaire du clavier
     */
    fun avis(
        tape: String,
        motPrecedent: String?,
        debutPhrase: Boolean,
        propositionsClavier: List<String> = emptyList(),
        connuDuClavier: Boolean = false,
    ): Avis? {
        if (tape.isEmpty()) return null
        val parties = morceaux(tape)
        val dernier = parties.lastOrNull() ?: return null
        // Chiffres ou symboles collés au mot : le clavier garde son comportement habituel.
        val debut = tape.substring(0, dernier.debut)
        if (dernier.fin != tape.length || debut.any(Char::isDigit)) return null
        val modele = casse(tape)
        if (suitUnNombre(motPrecedent, dernier.forme)) return Avis(null, true, emptyList())
        val connue = correcteur.fauteConnue(dernier.forme) != null
        val ctx = contexte(parties, motPrecedent, debutPhrase)
        // Le clavier connaît le mot tapé, écrit autrement : à lui de décider, sinon « france » deviendrait « francs ».
        if (!connue && commeLeClavier(tape, modele, propositionsClavier.take(1).groupBy(::forme), ctx) != tape &&
            !correcteur.profil.estAppris(dernier.forme) && !correcteur.lexique.estAbreviation(dernier.forme)) return null
        val analyse = correcteur.analyserMot(dernier.texte, ctx)
        // « sushis », « commercialise » : le dictionnaire du clavier connaît des mots qui manquent au nôtre. Il ne leur manque rien,
        // sauf parfois un accent (« les salaries »).
        val connuDuSeulClavier = connuDuClavier && !connue && !correcteur.profil.estValide(dernier.forme)
        val prevue = if (connuDuSeulClavier) {
            correcteur.versionAccentuee(dernier.forme, ctx)?.takeIf { sansAccents(dernier.forme) == dernier.forme }
                ?.let { correcteur.ecrire(it, casse(dernier.texte)) }
        } else analyse.correction?.takeIf { analyse.auto && !perdUneElision(dernier.texte, it) }
        val memesLettres = prevue != null && lettres(debut + prevue) == lettres(tape)
        if (!connue && !memesLettres && clavierSepare(tape, dernier, analyse.valide, propositionsClavier)) return null
        // Un pluriel ou un féminin (« orignals », « situationnelle ») ne redevient pas un masculin singulier.
        val correction = prevue?.takeUnless {
            !connue && dernier.texte.startsWith(it) && ACCORD.matches(dernier.texte.removePrefix(it)) && correcteur.lexique.aCategorie(it, "NOM", "ADJ")
        }
        val parForme = propositionsClavier.groupBy(::forme)
        val ecrite = correction?.let { commeLeClavier(debut + it, modele, parForme, ctx) }
        val propositions = (listOfNotNull(ecrite) +
            (correcteur.suggestions(dernier.texte, ctx) + analyse.suggestions).map { commeLeClavier(debut + it, modele, parForme, ctx) })
            .filter { it != tape }
            .distinct()
        return Avis(ecrite?.takeIf { it != tape }, analyse.valide || connuDuClavier, propositions)
    }

    /**
     * À l'espace : accorde le mot qui se termine avec ce qui précède (« ils mange » → « ils mangent »,
     * « il est la. » → « là »). Renvoie le mot à écrire.
     *
     * @param texteAvant le texte avant le curseur, mot tapé compris
     * @param tape le mot tapé, tel qu'il est à la fin de [texteAvant]
     * @param mot le mot qui va être écrit (le mot tapé ou sa correction)
     * @param separateur ce qui termine le mot (espace, ponctuation)
     */
    fun accorder(texteAvant: String, tape: String, mot: String, separateur: String?): String {
        if (mot.isEmpty() || !texteAvant.endsWith(tape)) return mot
        val prefixe = texteAvant.substring(0, texteAvant.length - tape.length)
        val texte = masquerAdresses(prefixe) + mot + (separateur ?: "")
        val fin = prefixe.length + mot.length
        val mots = tokeniser(texte) { correcteur.lexique.contient(it) }
        val correction = correcteur.verifierGrammaire(texte, enCours = true).map(::ceQuiChange).firstOrNull { c ->
            c.confiance == Confiance.HAUTE && c.fin == fin && c.debut >= prefixe.length &&
                cleRefus(mots.lastOrNull { it.fin <= c.debut }?.texte, c.avant, c.apres) !in grammaireRefusee
        } ?: return mot
        return mot.substring(0, correction.debut - prefixe.length) + correction.apres
    }

    /** Dans une locution, seuls les mots qui changent sont à récrire : le « a » de « tout a l'heure », le « sur » de « bien sur ». */
    private fun ceQuiChange(c: CorrectionGrammaire): CorrectionGrammaire {
        if (' ' !in c.avant) return c
        val debut = c.avant.commonPrefixWith(c.apres).lastIndexOf(' ') + 1
        val suite = c.avant.drop(debut).commonSuffixWith(c.apres.drop(debut))
        val fin = if (' ' in suite) suite.length - suite.indexOf(' ') else 0
        return c.copy(debut = c.debut + debut, fin = c.fin - fin, avant = c.avant.drop(debut).dropLast(fin), apres = c.apres.drop(debut).dropLast(fin))
    }

    /**
     * Après chaque mot, et après une ponctuation tapée à part : relit les derniers mots et corrige ce qui peut l'être maintenant
     * (« je vais a paris » devient « je vais à paris » dès que « paris » est tapé, « tu es la » attend son « ? »).
     */
    fun grammaireApresMot(texteAvant: String): RemplacementFin? {
        val texte = masquerAdresses(texteAvant)
        val mots = tokeniser(texte) { correcteur.lexique.contient(it) }
        if (mots.size < 2) return null
        // « c'est » compte pour un mot, comme on l'écrit
        val limite = mots.filterIndexed { k, m -> k == 0 || m.debut > mots[k - 1].fin }.let { it[maxOf(0, it.size - MOTS_RETOUCHABLES)].debut }
        val corrections = correcteur.verifierGrammaire(texte, enCours = true).map(::ceQuiChange).filter { c ->
            c.confiance == Confiance.HAUTE && c.debut >= limite &&
                cleRefus(mots.lastOrNull { it.fin <= c.debut }?.texte, c.avant, c.apres) !in grammaireRefusee
        }
        if (corrections.isEmpty()) return null
        val debut = corrections.first().debut
        val nouvelleFin = StringBuilder(texteAvant.substring(debut))
        for (c in corrections.sortedByDescending { it.debut }) nouvelleFin.replace(c.debut - debut, c.fin - debut, c.apres)
        return RemplacementFin(debut, nouvelleFin.toString())
    }

    /**
     * Un mot vient d'être écrit : le moteur apprend ce qui reste dans le texte, sauf une forme sans accent d'un
     * mot existant. [garde] : l'utilisateur a choisi le mot exactement comme il l'avait tapé.
     */
    fun motEcrit(ecrit: String, garde: Boolean, motPrecedent: String?, debutPhrase: Boolean): Apprentissage? {
        val parties = morceaux(ecrit)
        val dernier = parties.lastOrNull() ?: return null
        val ctx = contexte(parties, motPrecedent, debutPhrase)
        if (garde) return correcteur.garderMot(dernier.texte, ctx)
        return correcteur.profil.observer(
            dernier.texte,
            precedent = ctx.precedent,
            nomPropre = casse(dernier.texte) == Casse.CAPITALE && !ctx.debutPhrase,
        )
    }

    /** L'utilisateur a annulé une correction (retour arrière juste après) : on ne la refera pas. */
    fun correctionAnnulee(
        tape: String,
        correction: String,
        motPrecedent: String?,
        debutPhrase: Boolean,
        apprendre: Boolean,
    ): Apprentissage? {
        if (tape == correction) return null
        val partiesTape = morceaux(tape)
        val dernierTape = partiesTape.lastOrNull() ?: return null
        val dernierCorrige = morceaux(correction).lastOrNull() ?: return null
        val ctx = contexte(partiesTape, motPrecedent, debutPhrase)
        grammaireRefusee += cleRefus(ctx.precedent, dernierTape.texte, dernierCorrige.texte)
        return if (apprendre) correcteur.annulerCorrection(dernierTape.texte, dernierCorrige.texte, ctx) else null
    }
}

// Règles de grammaire contextuelles : homophones (a/à, ou/où…), accord sujet-verbe,
// participe passé ou infinitif (« j'ai manger » → « j'ai mangé »). Portage de correcteur/src/grammaire.js.
//
// Chaque règle examine un mot et ses voisins DANS LA MÊME PROPOSITION et peut proposer une correction :
//   - confiance HAUTE   : le clavier peut l'appliquer tout seul ;
//   - confiance MOYENNE : à souligner et à proposer, sans l'appliquer.
// Les règles privilégient la précision : dans le doute, elles ne disent rien.

package fr.correcteurreel

enum class Confiance { HAUTE, MOYENNE }

/** Une correction de grammaire, avec sa position dans le texte vérifié. */
data class CorrectionGrammaire(
    val debut: Int,
    val fin: Int,
    val avant: String,
    val apres: String,
    val regle: String,
    val message: String,
    val confiance: Confiance,
)

private val TAG_PERSONNEL = Regex("^(ind|sub|cnd):(\\w+):\\d[sp]$")
private val FIN_FERMEE = Regex("[.!?…\\n,;:()\"«»]")

private class Contexte(val lex: Lexique, val enCours: Boolean, val finFermee: Boolean)

private class Proposition(
    val i: Int,
    val remplacement: String,
    val regle: String,
    val message: String,
    val confiance: Confiance = Confiance.HAUTE,
    val j: Int = i,
)

private typealias Regle = (List<Mot>, Int, Contexte) -> Proposition?

/**
 * Vérifie la grammaire d'un texte.
 *
 * @param enCours le texte est en cours de frappe : la fin du texte n'est pas la fin de la phrase
 */
fun verifierGrammaire(texte: String, lexique: Lexique, enCours: Boolean = false): List<CorrectionGrammaire> {
    val t = tokeniser(texte, nombres = true) { lexique.contient(it) }
    val finFermee = t.isNotEmpty() && FIN_FERMEE.containsMatchIn(texte.substring(t.last().fin))
    val ctx = Contexte(lexique, enCours, finFermee)
    val corrections = mutableListOf<CorrectionGrammaire>()
    val pris = HashSet<Int>()
    for (regle in REGLES) {
        for (i in t.indices) {
            val c = regle(t, i, ctx) ?: continue
            val indices = c.i..c.j
            if (indices.any { it in pris }) continue
            val debut = t[c.i].debut
            val fin = t[c.j].fin
            val avant = texte.substring(debut, fin)
            val apres = appliquerCasse(c.remplacement, casse(t[c.i].texte))
            if (forme(avant) == forme(apres)) continue
            pris.addAll(indices)
            corrections += CorrectionGrammaire(debut, fin, avant, apres, c.regle, c.message, c.confiance)
        }
    }
    return corrections.sortedBy { it.debut }
}

/** Applique des corrections (positions dans le texte d'origine) en partant de la fin. */
fun appliquerCorrections(texte: String, corrections: List<Remplacement>): String {
    var resultat = texte
    for (c in corrections.sortedByDescending { it.debut }) {
        resultat = resultat.substring(0, c.debut) + c.apres + resultat.substring(c.fin)
    }
    return resultat
}

data class Remplacement(val debut: Int, val fin: Int, val apres: String)

fun CorrectionGrammaire.enRemplacement() = Remplacement(debut, fin, apres)

// --- Outils -------------------------------------------------------------------------------------

private fun precedent(t: List<Mot>, i: Int) = if (i > 0 && !t[i].debutProposition) t[i - 1] else null

private fun suivant(t: List<Mot>, i: Int) = if (i + 1 < t.size && !t[i + 1].debutProposition) t[i + 1] else null

/** true : la proposition s'arrête après le mot i ; false : un mot suit ; null : pas encore tapé. */
private fun finProposition(t: List<Mot>, i: Int, ctx: Contexte): Boolean? {
    if (i + 1 < t.size) return t[i + 1].debutProposition
    if (ctx.finFermee) return true
    return if (ctx.enCours) null else true
}

private fun estNomPropre(mot: Mot) = casse(mot.texte) == Casse.CAPITALE && !mot.debutPhrase

/** « vas-tu » → « vas » : la partie verbale d'une inversion. */
private fun partieVerbale(lex: Lexique, f: String) = if (lex.contient(f)) f else f.split('-')[0]

/** "avoir", "être" ou null selon que le mot est une forme conjuguée (ou l'infinitif) d'un auxiliaire. */
private fun auxiliaire(lex: Lexique, f: String): String? {
    for (l in lex.lecturesVerbales(f)) {
        if ((l.lemme == "avoir" || l.lemme == "être") && l.tags.any { TAG_PERSONNEL.containsMatchIn(it) || it == "inf" }) {
            return l.lemme
        }
    }
    return null
}

/** Vrai si le mot est le plus souvent un nom (« chat », « travail ») plutôt qu'un pronom ou un verbe (« rien »). */
private fun estSurtoutNom(lex: Lexique, f: String) = lex.part(f, "NOM") >= 0.5

private val RELATIFS = setOf("que", "qu'", "qui", "dont", "où", "quoi")

/** Un relatif (« ce QUE tu dis a… ») rend le sujet du verbe suivant difficile à trouver : on baisse la confiance. */
private fun contientRelatif(t: List<Mot>, i: Int): Boolean {
    for (k in i - 1 downTo 0) {
        if (t[k].forme in RELATIFS) return true
        if (t[k].debutProposition) break
    }
    return false
}

private class Sujet(val index: Int, val forme: String, val personne: String)

/**
 * Cherche le pronom sujet du verbe en position i, en remontant les pronoms compléments :
 * « il NOUS LE donne » → « il » ; « nous LE donnons » → « nous ».
 */
private fun trouverSujet(t: List<Mot>, i: Int, lex: Lexique): Sujet? {
    var k = i - 1
    val chaine = ArrayDeque<Int>()
    while (k >= 0 && !t[k + 1].debutProposition && t[k].forme in CLITIQUES) {
        chaine.addFirst(k)
        k--
    }
    val avant = if (k >= 0 && !t[k + 1].debutProposition) t[k] else null
    if (avant != null && avant.forme in SUJETS) {
        if (avant.forme in TONIQUES && precedent(t, k)?.forme in PREPOSITIONS) return null
        // « lui et elle mangent » : le vrai sujet est coordonné, on ne sait pas l'accorder.
        if (avant.forme in TONIQUES && k >= 2 && !t[k].debutProposition && !t[k - 1].debutProposition &&
            t[k - 1].forme in setOf("et", "ou", "ni")
        ) {
            val x = t[k - 2]
            val nom = casse(x.texte) == Casse.CAPITALE ||
                (lex.aCategorie(x.forme, "NOM", "NPR") && !lex.estVerbeConjugue(x.forme))
            if (x.forme in TONIQUES || nom) return null
        }
        return Sujet(k, avant.forme, SUJETS.getValue(avant.forme))
    }
    if (chaine.isNotEmpty() && (avant == null || avant.forme in OUVRANTS)) {
        val premier = t[chaine.first()].forme
        if (premier == "nous" || premier == "vous") return Sujet(chaine.first(), premier, SUJETS.getValue(premier))
    }
    return null
}

// --- Locutions figées ---------------------------------------------------------------------------

private class Expression(
    motif: List<String>,
    val par: String,
    val si: ((List<Mot>, Int, Int, Contexte) -> Boolean?)? = null,
) {
    val cles = motif.map(::cle)
}

private val siQuestion: (List<Mot>, Int, Int, Contexte) -> Boolean? = { t, i, _, _ ->
    val p = precedent(t, i)
    p == null || p.forme in INTERROGATIFS
}
/** « Merci, à plus ! », « bisous à toute » ; mais « y en a plus », « mon frère a plus ». */
private val AVANT_A_PLUS = setOf(
    "ok", "okay", "merci", "bisous", "bisou", "bises", "bise", "salut", "ciao", "tchao", "bye", "allez", "bon", "et", "alors",
    "journée", "soirée", "nuit", "aprem", "après-midi", "week-end", "weekend", "courage", "route",
)
private val siAuRevoir: (List<Mot>, Int, Int, Contexte) -> Boolean? = { t, i, j, ctx ->
    val p = precedent(t, i)
    if (p == null || p.forme in AVANT_A_PLUS) finProposition(t, j, ctx) else false
}

private val siPasApresAvoir: (List<Mot>, Int, Int, Contexte) -> Boolean? = { t, i, _, ctx ->
    precedent(t, i)?.let { auxiliaire(ctx.lex, it.forme) != "avoir" } ?: true
}

private val APRES_BIEN_SUR = SUJETS.keys + setOf("que", "qu'", "c'", "ça", "oui", "non", "si", "pas", "mais", "et", "merci", "avec", "pour")

private val EXPRESSIONS = listOf(
    // « bien sur que oui » mais « il est bien sur internet »
    Expression(listOf("bien", "sur"), "bien sûr") { t, _, j, ctx ->
        val n = suivant(t, j)
        if (n != null) n.forme in APRES_BIEN_SUR else finProposition(t, j, ctx)
    },
    Expression(listOf("la", "bas"), "là-bas"),
    Expression(listOf("au", "dela"), "au-delà"),
    Expression(listOf("aujourd", "hui"), "aujourd'hui"),
    Expression(listOf("quelqu", "un"), "quelqu'un"),
    // « c'est peut-être », « il vient peut-être », mais « il peut être » et « ce livre peut être utile »
    Expression(listOf("peut", "etre"), "peut-être") { t, i, _, ctx ->
        val p = precedent(t, i)
        p == null || (ctx.lex.estVerbeConjugue(p.forme) && p.forme !in SUJETS && (p.debutPhrase || p.texte[0].isLowerCase()) &&
            (auxiliaire(ctx.lex, p.forme) != null || trouverSujet(t, i - 1, ctx.lex) != null))
    },
    // « est-ce que tu viens » mais « c'est ce que je veux »
    Expression(listOf("est", "ce", "que"), "est-ce que", siQuestion),
    Expression(listOf("est", "ce", "qu'"), "est-ce qu'", siQuestion),
    Expression(listOf("c'", "est", "a", "dire"), "c'est-à-dire"),
    Expression(listOf("tout", "a", "fait"), "tout à fait") { t, _, j, ctx ->
        val n = suivant(t, j)
        if (n != null) n.forme !in DETERMINANTS && !ctx.lex.estParticipePasse(n.forme) else finProposition(t, j, ctx)
    },
    Expression(listOf("a", "tout", "a", "l'", "heure"), "à tout à l'heure"),
    Expression(listOf("tout", "a", "l'", "heure"), "tout à l'heure"),
    Expression(listOf("a", "peu", "pres"), "à peu près"),
    Expression(listOf("a", "plus", "tard"), "à plus tard"),
    Expression(listOf("a", "plus"), "à plus", siAuRevoir),
    Expression(listOf("a", "toute"), "à toute", siAuRevoir),
    // « dès que tu peux » ; mais « j'en ai des que tu connais »
    Expression(listOf("des", "que"), "dès que", siPasApresAvoir),
    Expression(listOf("des", "qu'"), "dès qu'", siPasApresAvoir),
) + listOf("celui", "celle", "ceux", "celles").flatMap { d ->
    listOf(Expression(listOf(d, "la"), "$d-là"), Expression(listOf(d, "ci"), "$d-ci"))
}

private fun regleExpressions(t: List<Mot>, i: Int, ctx: Contexte): Proposition? {
    for (e in EXPRESSIONS) {
        val j = i + e.cles.size - 1
        if (j >= t.size) continue
        var ok = true
        var k = 0
        while (k < e.cles.size && ok) {
            ok = cle(t[i + k].forme) == e.cles[k] && (k == 0 || !t[i + k].debutProposition)
            k++
        }
        if (!ok) continue
        if (e.si != null && e.si.invoke(t, i, j, ctx) != true) continue
        return Proposition(i, e.par, "locution", "Locution : « ${e.par} »", Confiance.HAUTE, j)
    }
    return null
}

// --- a / à --------------------------------------------------------------------------------------

private val AVANT_A_VERBE = setOf("il", "on", "qui", "y", "n'", "l'", "m'", "t'", "en")
// « ça à marché », mais « donne ça à Marie » ; « elle à faim », mais « chez elle à Lyon ».
private val AVANT_A_VERBE_OU_PREPOSITION = setOf("elle", "ça", "cela", "ceci", "lui", "leur", "nous", "vous")
private val SUJETS_DE_A = setOf("il", "elle", "on", "qui", "ça", "cela", "ceci")
private val AVANT_A_PREPOSITION = setOf("jusqu'", "grâce", "face", "quant", "rapport", "attention")
// « a priori », « a fortiori » : locutions latines, sans accent.
private val LATIN = setOf("priori", "posteriori", "fortiori", "minima", "maxima")
private val QUEL = setOf("quel", "quelle", "quels", "quelles")
private val APRES_A_PREPOSITION = QUEL + setOf(
    "côté", "cause", "partir", "peine", "propos", "travers", "part", "bientôt", "demain", "chaque", "qui", "quoi", "moi", "toi", "lui", "nous", "vous", "eux", "pied", "cheval", "vélo", "fond",
    "midi", "minuit", "condition", "présent", "nouveau", "gauche", "droite", "jeun", "jour",
)

/** « Marie », « Benedito » : un prénom, connu ou non du lexique ; mais « Travail à terminer ». */
private fun estPrenom(lex: Lexique, mot: Mot) =
    casse(mot.texte) == Casse.CAPITALE &&
        (lex.aCategorie(mot.forme, "NPR") || (!lex.contient(mot.forme) && !lex.estVerbeConjugue(partieVerbale(lex, mot.forme))))

private val JAMAIS_APRES_AVOIR = setOf("vous", "nous", "moi", "toi", "lui", "eux", "bientôt", "demain", "côté", "cause", "travers", "propos")

/** Le pronom en position k mène au verbe : « ÇA à marché », « et ELLE à faim », « il LUI à dit », « Marie NOUS à vus ». */
private fun annonceLeVerbe(t: List<Mot>, k: Int, lex: Lexique): Boolean {
    var s = k
    while (t[s].forme in CLITIQUES) s = if (precedent(t, s) != null) s - 1 else return false
    // « j'ai que ça à faire », « plus grand qu'elle à cet âge »
    val avant = precedent(t, s)
    if (t[s].forme in SUJETS_DE_A && (avant == null || (avant.forme in OUVRANTS && avant.forme !in RELATIFS))) return true
    val n = suivant(t, k + 1) ?: return false
    return lex.estParticipePasse(n.forme) || (n.forme == "l'" && suivant(t, k + 2)?.forme == "air")
}

/** « la personne ALITÉE a une amie », « le solstice d'ÉTÉ a lieu » : un participe sans auxiliaire devant lui. */
private fun estEpithete(t: List<Mot>, i: Int, lex: Lexique): Boolean {
    if (!lex.estParticipePasse(t[i].forme) || lex.estVerbeConjugue(t[i].forme)) return false
    var p = precedent(t, i)
    while (p != null && p.forme in ADVERBES_INTERCALES) p = precedent(t, t.indexOf(p))
    return p == null || auxiliaire(lex, p.forme) == null
}

private fun regleA(t: List<Mot>, i: Int, ctx: Contexte): Proposition? {
    val lex = ctx.lex
    val f = t[i].forme
    if (f != "a" && f != "à") return null
    val p = precedent(t, i)
    val n = suivant(t, i)
    if (p != null && (p.forme in AVANT_A_VERBE || p.forme in AVANT_A_VERBE_OU_PREPOSITION)) {
        if (f == "à" && !(n != null && n.forme in APRES_A_PREPOSITION) &&
            (p.forme in AVANT_A_VERBE || annonceLeVerbe(t, i - 1, lex))
        ) {
            return Proposition(i, "a", "a/à", "Après « ${p.texte} », c'est le verbe avoir : « a » (sans accent)")
        }
        return null
    }
    if (t[i].texte == "A" && !t[i].debutPhrase) return null // « groupe A »
    if (f == "à") {
        val participe = n != null && lex.estParticipePasse(n.forme) && n.forme !in APRES_A_PREPOSITION && n.forme !in ADVERBES_INTERCALES
        return if (participe && p != null && estPrenom(lex, p)) Proposition(i, "a", "a/à", "Ici c'est le verbe avoir : « a » (sans accent)") else null
    }
    // « Marie a… » : un mot avec majuscule devant « a » est sans doute un sujet, même en début de phrase. « Félicitations a vous » non.
    val annonceA = p != null && p.forme in AVANT_A_PREPOSITION // « Grâce a Paul », « Attention a la marche »
    if (p != null && casse(p.texte) == Casse.CAPITALE && !annonceA && n?.forme !in JAMAIS_APRES_AVOIR) return null
    // « ce qu'il voulait a été fait » : « a » est l'auxiliaire du participe qui suit.
    if (n != null && lex.estParticipePasse(n.forme) && n.forme !in APRES_A_PREPOSITION) return null
    if (n != null && n.forme in LATIN) return null

    val message = "Ici c'est la préposition « à » (on ne peut pas dire « avait »)"
    val pp = if (p != null) precedent(t, i - 1) else null
    val pDetermine = pp != null && (pp.forme in DETERMINANTS || pp.forme in QUEL)
    if (annonceA && !pDetermine) return Proposition(i, "à", "a/à", message)
    if (n != null && n.forme in QUEL && p != null && estSurtoutNom(lex, p.forme)) return null // « ton fils a quel âge ? »
    if (n != null && n.forme in APRES_A_PREPOSITION) return Proposition(i, "à", "a/à", message)
    val relatif = contientRelatif(t, i)
    if (p != null) {
        // « une grosse vague a tout pris », « le petit bus a du retard » : des noms, malgré « vaguer » et « boire ».
        val verbe = lex.part(p.forme, "VER", "AUX")
        val pVerbal = !pDetermine && p.forme !in SUJETS && !estEpithete(t, i - 1, lex) &&
            (verbe >= 0.5 || (verbe > 0 && trouverSujet(t, i - 1, lex) != null))
        // « je vais a Paris », « j'ai pensé a toi », « c'est a moi ». On attend le mot d'après : « l'homme blessé a… crié ».
        if (pVerbal && (n != null || !ctx.enCours)) {
            return Proposition(i, "à", "a/à", message, if (relatif) Confiance.MOYENNE else Confiance.HAUTE)
        }
    }
    if (n != null && lex.estInfinitif(n.forme)) {
        // « rien a manger » → « à » ; mais « le chat a manger » est sans doute « le chat a mangé ».
        val pNom = p != null && estSurtoutNom(lex, p.forme)
        return Proposition(i, "à", "a/à", message, if (pNom || relatif) Confiance.MOYENNE else Confiance.HAUTE)
    }
    // « A demain », « A mon avis » en début de phrase
    if (t[i].debutPhrase && n != null) return Proposition(i, "à", "a/à", message)
    return null
}

// --- Accord du verbe avec un pronom sujet -------------------------------------------------------

private val HOMOPHONES_APRES_SUJET = mapOf(
    "3p" to mapOf("son" to "sont", "on" to "ont"),
    "1p" to mapOf("somme" to "sommes"),
    "2p" to mapOf("faite" to "faites", "dite" to "dites"),
)
private val FIN_EN_E = Regex("(aient|ais|ait|ai|ez|er|é)$")
private val FIN_MUETTE = Regex("(ent|es|e|s|t|x)$")

/** Ce qui s'entend d'un verbe, en gros : pareil pour « avez » et « avait », « mange » et « mangent ». */
private fun oreille(f: String) = f.replace(FIN_EN_E, "é").replace(FIN_MUETTE, "")

private val AVANT_VOUS_INFINITIF = setOf("et", "ou", "puis", "où", "comment", "pourquoi", "quand")
private val SANS_ELISION = setOf("je", "ne", "me", "te", "se", "le", "la")

private fun regleAccord(t: List<Mot>, i: Int, ctx: Contexte): Proposition? {
    val lex = ctx.lex
    val f = t[i].forme
    val sujet = trouverSujet(t, i, lex) ?: return null
    val homophone = HOMOPHONES_APRES_SUJET[sujet.personne]?.get(f)
    if (homophone != null) {
        return Proposition(i, homophone, "accord", "Après « ${sujet.forme} », il faut le verbe : « $homophone »")
    }
    // « si vous manger » → « mangez », mais « comment vous aider », « je viens et vous aider » se comprennent.
    if (sujet.forme == "vous" && f.endsWith("er") && lex.estInfinitif(f) && precedent(t, sujet.index)?.forme !in AVANT_VOUS_INFINITIF) {
        val conjugue = lex.conjuguer(f, "ind:pre:2p").firstOrNull() ?: return null
        return Proposition(i, conjugue.forme, "accord", "Le verbe s'accorde avec « vous » : « ${conjugue.forme} »")
    }
    if (!lex.estVerbeConjugue(f) || lex.saccordeAvec(f, sujet.personne)) return null
    // « il sont partis », « elle mangent » : c'est le « s » du pronom qui manque.
    if ((sujet.forme == "il" || sujet.forme == "elle") && lex.saccordeAvec(f, "3p")) {
        return Proposition(sujet.index, sujet.forme + "s", "accord", "Le verbe est au pluriel : « ${sujet.forme}s »")
    }

    // Même verbe, même temps, à la bonne personne : « ils mange » → « mangent ».
    class Option(val forme: String, val score: Double)
    val options = mutableListOf<Option>()
    for (l in lex.lecturesVerbales(f)) {
        for (tag in l.tags) {
            val m = TAG_PERSONNEL.find(tag) ?: continue
            val (mode, temps) = m.destructured
            if (temps == "pas" && lex.estParticipePasse(f)) continue // « on pris » : il manque « a », pas « on prit »
            for (c in lex.conjuguer(l.lemme, "$mode:$temps:${sujet.personne}")) {
                options += Option(c.forme, StrictMath.log10(l.freq + 0.1) + if (mode == "ind") 1 else 0)
            }
        }
    }
    if (options.isEmpty()) return null
    // « je peut » : « peux » s'entend pareil, « puis » non.
    val tries = options.filter { oreille(it.forme) == oreille(f) }.ifEmpty { options }.sortedByDescending { it.score }
    val choix = tries[0].forme
    // « que nous réserve l'avenir », « ce que vous disent les gens » : « nous » et « vous » n'y sont pas sujets.
    val complementPossible = sujet.forme in CLITIQUES && !t[sujet.index].debutPhrase
    if (complementPossible && oreille(f) != oreille(choix)) return null
    // « il se sont » : « se est » n'existe pas.
    if (t[i - 1].forme in SANS_ELISION && choix[0] in "aeiouéê") return null
    val rival = tries.firstOrNull { it.forme != choix }
    val confiance = if (rival != null && tries[0].score - rival.score < 0.5) Confiance.MOYENNE else Confiance.HAUTE
    return Proposition(i, choix, "accord", "Le verbe s'accorde avec « ${sujet.forme} » : « $choix »", confiance)
}

/** « les enfants SON partis » → « sont », « mes parents ON acheté » → « ont ». « Les gars on fait quoi » ne change pas. */
private fun regleSontOnt(t: List<Mot>, i: Int, ctx: Contexte): Proposition? {
    val lex = ctx.lex
    val verbe = HOMOPHONES_APRES_SUJET.getValue("3p")[t[i].forme] ?: return null
    val p = precedent(t, i) ?: return null
    if (!estSurtoutNom(lex, p.forme) || lex.lectures(p.forme).any { it.cgram == "NOM" && it.nombre != "p" }) return null
    var n = suivant(t, i)
    while (n != null && n.forme in ADVERBES_INTERCALES) n = suivant(t, t.indexOf(n))
    if (n == null || lex.estVerbeConjugue(n.forme)) return null
    val attribut = lex.lectures(n.forme).any { "par:pas" in it.tags || (verbe == "sont" && it.cgram == "ADJ") }
    if (!attribut || (verbe == "sont" && lex.lectures(n.forme).any { it.nombre != "p" })) return null
    return Proposition(i, verbe, "accord", "Après « ${p.texte} », il faut le verbe : « $verbe »")
}

/** « elle a fini SONT travail », « avec SONT frère » → « son » ; « ce sont », « où sont » ne changent pas. */
private fun regleSon(t: List<Mot>, i: Int, ctx: Contexte): Proposition? {
    val lex = ctx.lex
    if (t[i].forme != "sont") return null
    val p = precedent(t, i) ?: return null
    val n = suivant(t, i) ?: return null
    val fait = lex.estParticipePasse(p.forme) && precedent(t, i - 1)?.let { auxiliaire(lex, it.forme) } == "avoir" // « a fini sont travail »
    val attendUnNom = fait || p.forme in PREPOSITIONS || p.forme == "dans" || (p.forme !in SUJETS && !lex.aCategorie(p.forme, "NOM", "ADJ") &&
        (lex.estVerbeConjugue(p.forme) || lex.estInfinitif(p.forme) || lex.estParticipePasse(p.forme)))
    val nom = lex.part(n.forme, "NOM") >= 0.8 && lex.lectures(n.forme).none { it.nombre == "p" || (it.cgram == "NOM" && it.nombre.isEmpty()) }
    if (!attendUnNom || !nom) return null
    return Proposition(i, "son", "accord", "« son » (le sien) ; « sont » est le verbe être")
}

/** « les enfants JOUE », « mes voisins PARLE trop » : le sujet est un nom au pluriel, en tête de proposition. */
private fun regleSujetPluriel(t: List<Mot>, i: Int, ctx: Contexte): Proposition? {
    val lex = ctx.lex
    val f = t[i].forme
    if (!lex.estVerbeConjugue(f) || lex.saccordeAvec(f, "3p") || !lex.saccordeAvec(f, "3s") || lex.part(f, "VER", "AUX") < 0.7) return null
    var k = i - 1
    while (k >= 0 && !t[k + 1].debutProposition && t[k].forme in CLITIQUES && t[k].forme !in SUJETS) k--
    if (k < 1 || t[k + 1].debutProposition || t[k].debutProposition) return null
    val noms = lex.lectures(t[k].forme).filter { it.cgram == "NOM" }
    if (noms.isEmpty() || noms.any { it.nombre != "p" } || !estSurtoutNom(lex, t[k].forme)) return null
    if (t[k - 1].forme !in PLURIELS) return null
    val avant = precedent(t, k - 1)
    if (avant != null && avant.forme !in OUVRANTS - RELATIFS) return null // « un de mes amis habite ici »
    val formes = lex.lecturesVerbales(f).flatMap { l ->
        l.tags.mapNotNull { TAG_PERSONNEL.find(it) }.filter { it.groupValues[2] != "pas" }
            .flatMap { m -> lex.conjuguer(l.lemme, "${m.groupValues[1]}:${m.groupValues[2]}:3p").map { it.forme } }
    }
    val choix = formes.firstOrNull { oreille(it) == oreille(f) } ?: formes.firstOrNull() ?: return null
    return Proposition(i, choix, "accord", "Le verbe s'accorde avec « ${t[k].texte} » : « $choix »")
}

private val PLURIELS = setOf("les", "des", "ces", "mes", "tes", "ses", "nos", "vos", "leurs")

// --- Participe passé après un auxiliaire : « j'ai manger » → « j'ai mangé » ---------------------

private val SANS_ACCENT = Regex("^[a-z]*[a-df-z]es?$")
private val FIN_SANS_ACCENT = Regex("e(s?)$")
private val ACCORD_ETRE = mapOf("elle" to ("f" to "s"), "ils" to ("m" to "p"), "elles" to ("f" to "p"), "nous" to ("m" to "p"))

private fun regleAuxiliaire(t: List<Mot>, i: Int, ctx: Contexte): Proposition? {
    val lex = ctx.lex
    val f = t[i].forme
    val lectures = lex.lecturesVerbales(f).filter { it.lemme.endsWith("er") }
    val sansAccent = SANS_ACCENT.containsMatchIn(f)
    val lecture = when {
        f == "était" || f == "étais" -> lex.lecturesVerbales(f).firstOrNull()
        f.endsWith("er") -> lectures.firstOrNull { "inf" in it.tags }
        f.endsWith("ez") -> lectures.firstOrNull { l -> l.tags.any { it.endsWith(":2p") } }
        // « tu as mange », « on est arrives » ; mais « il a envie », « elle est sale », « tu es sûre »
        sansAccent && !estNomPropre(t[i]) && lex.part(f, "VER") >= 0.7 && !lex.aCategorie(f, "ADJ") -> lectures.firstOrNull()
        else -> null
    }
    if (lecture == null || lex.part(f, "ADJ") >= 0.5) return null // « je suis fier »

    var k = i - 1
    while (k >= 0 && !t[k + 1].debutProposition && t[k].forme in ADVERBES_INTERCALES) k--
    if (k < 0 || t[k + 1].debutProposition) return null
    val aux = auxiliaire(lex, t[k].forme) ?: return null
    if (lecture.lemme == "être" && aux == "être") return null
    val avantAux = if (k > 0 && !t[k].debutProposition) t[k - 1] else null
    // « il y a à manger » ; et « a » sans sujet devant est peut-être « à » (traité par la règle a/à).
    if (avantAux?.forme == "y") return null
    val sujet = trouverSujet(t, k, lex)
    if (t[k].forme == "a" && sujet == null && !(avantAux != null && (avantAux.forme in AVANT_A_VERBE || estNomPropre(avantAux) ||
            (sansAccent && (casse(avantAux.texte) == Casse.CAPITALE || estSurtoutNom(lex, avantAux.forme)))))
    ) return null
    // Sans pronom sujet, l'auxiliaire est à la 3e personne : « les avions décoller » ne parle pas de « nous avions ».
    val sansSujet = aux == "avoir" && lex.lecturesVerbales(t[k].forme).any { l -> l.tags.any { it == "inf" || ":3" in it } }
    if (sujet == null && !sansSujet) return null

    val accord = if (aux == "être") ACCORD_ETRE[sujet!!.forme] else null
    // « on est arrives » : il ne manque que l'accent.
    val accentue = if (sansAccent && accord == null) f.replace(FIN_SANS_ACCENT, "é$1").takeIf(lex::estParticipePasse) else null
    val (genre, nombre) = accord ?: ("m" to "s")
    val participes = lex.conjuguer(lecture.lemme, "par:pas")
    val participe = accentue
        ?: participes.firstOrNull { it.genre == genre && it.nombre == nombre }?.forme
        ?: participes.firstOrNull { it.genre.ifEmpty { "m" } == genre && it.nombre.ifEmpty { "s" } == nombre }?.forme
        ?: return null
    return Proposition(
        i, participe, "participe", "Après l'auxiliaire « ${t[k].texte} », on écrit le participe passé : « $participe »",
    )
}

// --- Infinitif après un verbe ou une préposition : « je vais mangé » → « je vais manger » --------

private val MODAUX = setOf("pouvoir", "vouloir", "devoir", "aller", "falloir", "savoir", "oser")
private val PREFERENCES = setOf("aimer", "adorer", "détester", "préférer")
private val PREPOSITIONS_INFINITIF = setOf("pour", "à", "de", "d'", "sans")
private val PRONOMS_INDEFINIS = setOf("rien", "chose", "truc", "personne", "quoi", "quelqu'un", "un", "ça", "cela", "ceci", "a", "avait")

private fun regleInfinitif(t: List<Mot>, i: Int, ctx: Contexte): Proposition? {
    val lex = ctx.lex
    val f = t[i].forme
    val lectures = lex.lecturesVerbales(f).filter { it.lemme.endsWith("er") && lex.estInfinitif(it.lemme) }
    val lecture = lectures.firstOrNull { "par:pas" in it.tags && f.endsWith("é") } // « d'affilée », « une de perdue »
        ?: if (f.endsWith("ez")) lectures.firstOrNull { l -> l.tags.any { it.endsWith(":2p") } } else null
    if (lecture == null) return null

    var k = i - 1
    var clitique = false
    while (k >= 0 && !t[k + 1].debutProposition &&
        (t[k].forme in ADVERBES_INTERCALES || (t[k].forme in CLITIQUES && t[k].forme !in SUJETS))
    ) {
        if (t[k].forme in CLITIQUES) clitique = true
        k--
    }
    if (k < 0 || t[k + 1].debutProposition) return null
    val declencheur = t[k]
    val lemmes = lex.lecturesVerbales(partieVerbale(lex, declencheur.forme)).map { it.lemme }
    if (declencheur.forme in PREPOSITIONS_INFINITIF) {
        if (lex.aCategorie(f, "NOM")) return null // « de marché », « pour employé »
        // « rien de prévu », « quelque chose de cassé », « il y a quoi de prévu » : le participe y est un adjectif.
        val avant = precedent(t, k)
        if (declencheur.forme == "à" && avant != null && (
                avant.forme == "peu" || // « s'est peu à peu calmé »
                    // « Tom à mangé », « on lui à dit » : c'est « à » qui est faux.
                    estPrenom(lex, avant) || avant.forme in AVANT_A_VERBE ||
                    (avant.forme in AVANT_A_VERBE_OU_PREPOSITION && annonceLeVerbe(t, k - 1, lex)))
        ) return null
        if ((declencheur.forme == "de" || declencheur.forme == "d'") && k > 0 && t[k - 1].forme in PRONOMS_INDEFINIS) {
            return null
        }
    } else if (declencheur.forme == "aimant" || (declencheur.forme in MODAUX && precedent(t, k)?.forme in DETERMINANTS) ||
        lemmes.none { it in MODAUX || (it in PREFERENCES && !clitique) }
    ) {
        return null // « un aimant caché », « le pouvoir privé »
    }
    return Proposition(
        i, lecture.lemme, "infinitif",
        "Après « ${declencheur.texte} », on écrit l'infinitif : « ${lecture.lemme} »",
    )
}

// --- ou / où ------------------------------------------------------------------------------------

private val AVANT_OU_RELATIF = setOf("d'", "par", "importe", "jusqu'")
private val LIEUX_TEMPS = setOf(
    "jour", "jours", "moment", "endroit", "endroits", "lieu", "ville", "pays", "maison", "instant", "heure", "année",
    "époque", "soir", "matin", "nuit", "semaine", "mois", "période", "cas", "pièce", "chambre", "rue", "place", "coin",
    "fois", "temps",
)
private val VERBES_INTERROGATION = setOf("savoir", "demander", "ignorer")
private val SUJETS_APRES_OU = SUJETS.keys + setOf("c'", "ça", "ce")
private val CLITIQUES_APRES_OU = setOf("t'", "m'", "s'", "l'", "y", "en", "me", "te", "se")

private fun regleOu(t: List<Mot>, i: Int, ctx: Contexte): Proposition? {
    val lex = ctx.lex
    if (t[i].forme != "ou") return null
    val p = precedent(t, i)
    val n = suivant(t, i)
    val message = "« où » (lieu, moment) prend un accent ; « ou » sans accent veut dire « ou bien »"
    if (p != null && p.forme in AVANT_OU_RELATIF && (p.forme != "importe" || precedent(t, i - 1)?.forme == "n'")) {
        return Proposition(i, "où", "ou/où", message)
    }
    val nSujet = n != null && n.forme in SUJETS_APRES_OU
    if (p?.forme == "la" && nSujet) {
        return Proposition(i - 1, "là où", "ou/où", "« là où » : les deux mots prennent un accent", Confiance.HAUTE, i)
    }
    if (p != null && p.forme in LIEUX_TEMPS && nSujet) return Proposition(i, "où", "ou/où", message)
    if (p != null && nSujet) {
        // « je sais (pas) où il est », « je me demande où tu vas »
        val verbe = if (p.forme == "pas" && i >= 2 && !t[i - 1].debutProposition) t[i - 2] else p
        if (lex.lecturesVerbales(partieVerbale(lex, verbe.forme)).any { it.lemme in VERBES_INTERROGATION }) {
            return Proposition(i, "où", "ou/où", message)
        }
    }
    if (t[i].debutPhrase && n != null) {
        // « Où est… ? », « Où t'es ? », « Où vas-tu ? »
        var k = i + 1
        while (k < t.size && !t[k].debutProposition && t[k].forme in CLITIQUES_APRES_OU) k++
        val v = if (k < t.size && !t[k].debutProposition) t[k] else null
        if (v != null && v.forme !in SUJETS &&
            (v.forme.startsWith("est-ce") || lex.estVerbeConjugue(partieVerbale(lex, v.forme)))
        ) {
            return Proposition(i, "où", "ou/où", message)
        }
    }
    if (n?.forme == "ça" && finProposition(t, i + 1, ctx) == true) return Proposition(i, "où", "ou/où", message)
    return null
}

// --- la / là ------------------------------------------------------------------------------------

private val DEMONSTRATIFS = setOf("ce", "cet", "cette", "ces")

private fun regleLa(t: List<Mot>, i: Int, ctx: Contexte): Proposition? {
    val lex = ctx.lex
    if (t[i].forme != "la" || finProposition(t, i, ctx) != true) return null
    val p = precedent(t, i) ?: return null
    val message = "« là » (à cet endroit) prend un accent ; « la » est un article ou un pronom"
    // « ce jour la » → « ce jour-là »
    if (i >= 2 && !t[i - 1].debutProposition && t[i - 2].forme in DEMONSTRATIFS && lex.aCategorie(p.forme, "NOM")) {
        return Proposition(i - 1, "${p.forme}-là", "la/là", message, Confiance.HAUTE, i)
    }
    val ici = p.forme == "et" && i >= 2 && t[i - 2].forme == "ici"
    if (p.forme == "par" || ici || auxiliaire(lex, p.forme) == "être") return Proposition(i, "là", "la/là", message)
    return null
}

// --- sur / sûr ----------------------------------------------------------------------------------

private val SUR = mapOf("sur" to "sûr", "sure" to "sûre", "surs" to "sûrs", "sures" to "sûres")
private val INTENSIFS = setOf("pas", "plus", "bien", "très", "tout", "trop", "vraiment", "assez", "presque", "si")

private fun regleSur(t: List<Mot>, i: Int, ctx: Contexte): Proposition? {
    val remplacement = SUR[t[i].forme] ?: return null
    var p = precedent(t, i)
    if (p != null && p.forme in INTENSIFS) p = precedent(t, i - 1)
    if (p == null || auxiliaire(ctx.lex, p.forme) != "être") return null
    val n = suivant(t, i)
    if (if (n != null) n.forme !in setOf("de", "d'", "que", "qu'", "et") else finProposition(t, i, ctx) != true) return null
    return Proposition(
        i, remplacement, "sur/sûr", "« sûr » (certain) prend un accent circonflexe ; « sur » veut dire « dessus »",
    )
}

// --- ce / se, c'est / s'est ---------------------------------------------------------------------

private fun regleCeSe(t: List<Mot>, i: Int, ctx: Contexte): Proposition? {
    val lex = ctx.lex
    val f = t[i].forme
    if (f !in setOf("ce", "c'", "ses", "ces")) return null
    var k = i - 1
    if (k >= 0 && !t[k + 1].debutProposition && (t[k].forme == "ne" || t[k].forme == "n'")) k--
    if (k < 0 || t[k + 1].debutProposition) return null
    val sujet = t[k].forme
    if (sujet !in setOf("il", "elle", "on", "ils", "elles")) return null
    val n = suivant(t, i) ?: return null
    val message = "Devant un verbe, après un pronom sujet, c'est le pronom « se » / « s' »"
    if (f == "ce" && lex.estVerbeConjugue(partieVerbale(lex, n.forme))) return Proposition(i, "se", "ce/se", message)
    if (sujet !in setOf("il", "elle", "on")) return null
    // « il c'est trompé » → « il s'est trompé » ; « il ses trompé » → « il s'est trompé »
    if (f == "c'" && n.forme == "est") {
        val v = suivant(t, i + 1)
        return if (v != null && lex.estParticipePasse(v.forme)) Proposition(i, "s'", "ce/se", message) else null
    }
    if ((f == "ses" || f == "ces") && lex.estParticipePasse(n.forme) && !lex.aCategorie(n.forme, "NOM")) {
        return Proposition(i, "s'est", "ce/se", message)
    }
    return null
}

// --- sa / ça ------------------------------------------------------------------------------------

private val APRES_CA = setOf("m'", "me", "t'", "te", "nous", "vous", "lui", "leur", "y", "en", "ne", "n'")

private fun regleSaCa(t: List<Mot>, i: Int, ctx: Contexte): Proposition? {
    val lex = ctx.lex
    if (t[i].forme != "sa") return null
    val n = suivant(t, i)
    val message = "« ça » (= cela) ; « sa » est un déterminant (« sa maison »)"
    if (n == null) return if (finProposition(t, i, ctx) == true) Proposition(i, "ça", "sa/ça", message) else null
    if (n.forme in APRES_CA) return Proposition(i, "ça", "sa/ça", message)
    // « sa va », « faire sa avec toi » : ce qui suit ne peut pas dépendre de « sa », comme dans « sa (très belle) maison ».
    val lectures = lex.lectures(partieVerbale(lex, n.forme))
    val dependant = lectures.isEmpty() || lectures.any {
        it.cgram == "ADV" || (it.cgram == "NOM" || it.cgram.startsWith("ADJ")) && it.genre != "m" && it.nombre != "p"
    }
    return if (dependant) null else Proposition(i, "ça", "sa/ça", message)
}

// --- ces / ses / c'est --------------------------------------------------------------------------

private val APRES_CEST = setOf(
    "bon", "bien", "vrai", "normal", "super", "ça", "moi", "toi", "lui", "eux", "pour", "quoi", "qui", "possible",
    "impossible", "dommage", "génial", "sûr", "clair", "fini", "dur", "facile", "compliqué", "beau", "cool", "top", "nul",
    "mieux", "juste", "faux", "grave", "mort", "quand", "comme", "ok", "là", "ici", "rien", "mal", "dingue", "ouf",
    "chaud", "chiant", "drôle", "marrant", "simple", "gentil", "sympa", "incroyable", "important",
)
private val AMPLIFICATEURS = setOf("pas", "trop", "vraiment", "tellement", "très", "plus", "toujours", "jamais")

private fun regleCesCest(t: List<Mot>, i: Int, @Suppress("UNUSED_PARAMETER") ctx: Contexte): Proposition? {
    val f = t[i].forme
    if (f != "ces" && f != "ses") return null
    var n = suivant(t, i)
    if (n != null && n.forme in AMPLIFICATEURS) n = suivant(t, i + 1)
    if (n == null || n.forme !in APRES_CEST) return null
    return Proposition(
        i, "c'est", "ces/c'est", "« c'est » (= cela est) ; « ces » et « ses » sont des déterminants pluriels",
    )
}

// --- et / est -----------------------------------------------------------------------------------

private fun regleEtEst(t: List<Mot>, i: Int, @Suppress("UNUSED_PARAMETER") ctx: Contexte): Proposition? {
    if (t[i].forme != "et") return null
    val p = precedent(t, i)
    if (p == null || p.forme !in setOf("il", "on", "c'")) return null
    return Proposition(i, "est", "et/est", "« est » (verbe être) ; « et » sert à relier deux éléments")
}

private val REGLES: List<Regle> = listOf(
    ::regleExpressions, ::regleA, ::regleAccord, ::regleSontOnt, ::regleSon, ::regleSujetPluriel, ::regleAuxiliaire, ::regleInfinitif, ::regleOu, ::regleLa, ::regleSur,
    ::regleCeSe, ::regleSaCa, ::regleCesCest, ::regleEtEst,
)

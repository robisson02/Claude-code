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

internal val TAG_PERSONNEL = Regex("^(ind|sub|cnd):(\\w+):\\d[sp]$")
private val FIN_FERMEE = Regex("[.!?…\\n,;:()\"«»]")

internal class Contexte(val lex: Lexique, val enCours: Boolean, val finFermee: Boolean, val question: Boolean)

internal class Proposition(
    val i: Int,
    val remplacement: String,
    val regle: String,
    val message: String,
    val confiance: Confiance = Confiance.HAUTE,
    val j: Int = i,
)

internal typealias Regle = (List<Mot>, Int, Contexte) -> Proposition?

/**
 * Vérifie la grammaire d'un texte.
 *
 * @param enCours le texte est en cours de frappe : la fin du texte n'est pas la fin de la phrase
 */
fun verifierGrammaire(texte: String, lexique: Lexique, enCours: Boolean = false): List<CorrectionGrammaire> {
    val t = tokeniser(texte, nombres = true) { lexique.contient(it) }
    val fermeture = t.lastOrNull()?.let { FIN_FERMEE.find(texte, it.fin)?.value }
    val ctx = Contexte(lexique, enCours, fermeture != null, fermeture == "?")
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

internal fun precedent(t: List<Mot>, i: Int) = if (i > 0 && !t[i].debutProposition) t[i - 1] else null

internal fun suivant(t: List<Mot>, i: Int) = if (i + 1 < t.size && !t[i + 1].debutProposition) t[i + 1] else null

/** true : la proposition s'arrête après le mot i ; false : un mot suit ; null : pas encore tapé. */
internal fun finProposition(t: List<Mot>, i: Int, ctx: Contexte): Boolean? {
    if (i + 1 < t.size) return t[i + 1].debutProposition
    if (ctx.finFermee) return true
    return if (ctx.enCours) null else true
}

internal fun estNomPropre(mot: Mot) = casse(mot.texte) == Casse.CAPITALE && !mot.debutPhrase

/** « vas-tu » → « vas » : la partie verbale d'une inversion. */
internal fun partieVerbale(lex: Lexique, f: String) = if (lex.contient(f)) f else f.split('-')[0]

/** "avoir", "être" ou null selon que le mot est une forme conjuguée (ou l'infinitif) d'un auxiliaire. */
internal fun auxiliaire(lex: Lexique, f: String): String? {
    for (l in lex.lecturesVerbales(f)) {
        if ((l.lemme == "avoir" || l.lemme == "être") && l.tags.any { TAG_PERSONNEL.containsMatchIn(it) || it == "inf" }) {
            return l.lemme
        }
    }
    return null
}

/** Vrai si le mot est le plus souvent un nom (« chat », « travail ») plutôt qu'un pronom ou un verbe (« rien »). */
internal fun estSurtoutNom(lex: Lexique, f: String) = lex.part(f, "NOM") >= 0.5

internal val RELATIFS = setOf("que", "qu'", "qui", "dont", "où", "quoi")

/** Un relatif (« ce QUE tu dis a… ») rend le sujet du verbe suivant difficile à trouver : on baisse la confiance. */
internal fun contientRelatif(t: List<Mot>, i: Int): Boolean {
    for (k in i - 1 downTo 0) {
        if (t[k].forme in RELATIFS) return true
        if (t[k].debutProposition) break
    }
    return false
}

internal class Sujet(val index: Int, val forme: String, val personne: String)

/**
 * Cherche le pronom sujet du verbe en position i, en remontant les pronoms compléments :
 * « il NOUS LE donne » → « il » ; « nous LE donnons » → « nous ».
 */
internal fun trouverSujet(t: List<Mot>, i: Int, lex: Lexique): Sujet? {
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
/** Juste avant « à plus », ils suffisent : « ok à plus », « on se dit demain, à plus ». */
private val AVANT_A_PLUS = setOf(
    "ok", "okay", "merci", "bisous", "bisou", "bises", "bise", "salut", "ciao", "tchao", "bye", "allez", "bon", "et", "alors", "mais",
    "journée", "soirée", "nuit", "aprem", "après-midi", "week-end", "weekend", "courage", "route", "demain", "soir", "matin", "midi",
    "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi", "dimanche", "d'accord", "rien", "oui", "ouais", "non", "voilà",
    "super", "parfait", "cool", "nickel", "top", "génial", "noté", "reçu", "vu", "compris", "entendu",
)
/** En tête, ils ouvrent un au revoir ou un vœu, qui se passe de verbe : « merci Paul, à plus », « bonne soirée les filles, à plus ». */
private val SALUTS = setOf(
    "ok", "okay", "merci", "bisous", "bisou", "bises", "bise", "salut", "coucou", "ciao", "tchao", "bye", "bonsoir", "bonjour",
    "bon", "bonne", "bons", "bonnes", "joyeux", "joyeuse", "joyeuses", "gros", "grosse", "grosses", "pas",
)

/** La proposition a déjà son verbe devant le mot i : « je te LAISSE », « on se VOIT ce soir » ; mais « LA MARCHE », « Marie ». */
private fun dejaUnVerbe(t: List<Mot>, i: Int, lex: Lexique): Boolean {
    var k = i - 1
    while (k >= 0 && !t[k + 1].debutProposition && t[k].forme !in OUVRANTS) {
        val f = t[k].forme
        val conjugue = lex.estVerbeConjugue(f)
        if (conjugue && trouverSujet(t, k, lex) != null) return true
        if ((conjugue || lex.estInfinitif(f)) && lex.part(f, "VER", "AUX") >= 0.5 && !lex.aCategorie(f, "NPR") &&
            precedent(t, k)?.forme !in DETERMINANTS) return true
        k--
    }
    return false
}

/** « je file, A PLUS » : la proposition a déjà son verbe, ou s'en passe. « mon frère A plus », « y en A plus » : ce verbe, c'est « a ». */
private val siAuRevoir: (List<Mot>, Int, Int, Contexte) -> Boolean? = { t, i, j, ctx ->
    val p = precedent(t, i)
    val auRevoir = when {
        p == null || p.forme in AVANT_A_PLUS -> true
        contientRelatif(t, i) -> false
        p.forme in AVANT_A_VERBE || p.forme in AVANT_A_VERBE_OU_PREPOSITION -> precedent(t, i - 1)?.forme in PREPOSITIONS // « merci à vous »
        dejaUnVerbe(t, i, ctx.lex) -> true
        else -> t[(i downTo 0).first { it == 0 || t[it].debutProposition || t[it - 1].forme in OUVRANTS }].forme in SALUTS
    }
    if (auRevoir) finProposition(t, j, ctx) else false
}

/** « LES dés », « tes TROIS vieux dés », « un peu D'attention », « le voisin d'EN face » : le mot i est un vrai nom, dans son groupe. */
private fun estUnNom(t: List<Mot>, i: Int, lex: Lexique): Boolean {
    var p = precedent(t, i)
    var k = i - 1
    while (p != null) {
        val f = p.forme
        if (f in DETERMINANTS || f in QUEL || f in setOf("de", "d'", "en") || f.all(Char::isDigit)) return true
        if (lex.part(f, "ADJ:ind", "ADJ:num") > 0.2) return true // « aucune attention », « trois dés »
        if (lex.part(f, "ADJ") < 0.1) return false
        p = precedent(t, k)
        k--
    }
    return false
}

/** « dès que tu peux », tapé « des que » ou « dés que » ; mais « j'en ai des que tu connais », « les dés que je t'ai prêtés ». */
private val siDesQue: (List<Mot>, Int, Int, Contexte) -> Boolean? = { t, i, _, ctx ->
    val p = precedent(t, i)
    p == null || (auxiliaire(ctx.lex, p.forme) != "avoir" && p.forme !in DETERMINANTS && !(t[i].forme == "dés" && estUnNom(t, i, ctx.lex)))
}

/** « compte la dessus », « on est la haut » ; mais « mets la dessus » : la mettre dessus, peut-être. */
private val siPasUnObjet: (List<Mot>, Int, Int, Contexte) -> Boolean? = { t, i, _, ctx ->
    val p = precedent(t, i)
    p == null || precedent(t, i - 1) != null || !ctx.lex.estVerbeConjugue(p.forme)
}

private val APRES_BIEN_SUR = SUJETS.keys + setOf("que", "qu'", "c'", "ça", "oui", "non", "si", "pas", "mais", "et", "merci", "avec", "pour")

/** Aucun d'eux n'est le sujet de « peut » : « oui peut être », « je sais pas trop peut être demain ». */
private val AVANT_PEUT_ETRE = setOf("oui", "ouais", "non", "sinon", "ok", "donc", "alors", "trop", "pas", "ben", "bah")

private val EXPRESSIONS = listOf(
    // « bien sur que oui » mais « il est bien sur internet »
    Expression(listOf("bien", "sur"), "bien sûr") { t, _, j, ctx ->
        val n = suivant(t, j)
        // « cette robe est bien sur elle », « ça rend bien sur toi », « c'est bien sur ça que je compte »
        val porte = n != null && (n.forme in TONIQUES || n.forme == "ça") && precedent(t, j - 1)?.let { ctx.lex.estVerbeConjugue(it.forme) && it.forme !in SUJETS } == true
        if (n != null) n.forme in APRES_BIEN_SUR && !porte else finProposition(t, j, ctx)
    },
    Expression(listOf("micro", "onde"), "micro-ondes"),
    Expression(listOf("micro", "ondes"), "micro-ondes"),
    Expression(listOf("la", "bas"), "là-bas"),
    Expression(listOf("la", "haut"), "là-haut", siPasUnObjet),
    Expression(listOf("la", "dessus"), "là-dessus", siPasUnObjet),
    Expression(listOf("la", "dessous"), "là-dessous", siPasUnObjet),
    Expression(listOf("la", "dedans"), "là-dedans", siPasUnObjet),
    Expression(listOf("jusque", "la"), "jusque-là"),
    Expression(listOf("oh", "la", "la"), "oh là là"),
    Expression(listOf("fois", "ci"), "fois-ci"),
    Expression(listOf("au", "dessus"), "au-dessus"),
    Expression(listOf("au", "dessous"), "au-dessous"),
    Expression(listOf("week", "end"), "week-end"),
    Expression(listOf("quest", "ce", "que"), "qu'est-ce que"),
    Expression(listOf("en", "vacance"), "en vacances"),
    Expression(listOf("quelques", "part"), "quelque part"),
    Expression(listOf("certaine", "fois"), "certaines fois"),
    Expression(listOf("rendez", "vous"), "rendez-vous"),
    Expression(listOf("en", "faite"), "en fait"),
    Expression(listOf("si", "il"), "s'il"),
    Expression(listOf("si", "ils"), "s'ils"),
    Expression(listOf("quelque", "fois"), "quelquefois"),
    Expression(listOf("quelques", "chose"), "quelque chose"),
    Expression(listOf("quelle", "que", "chose"), "quelque chose"),
    Expression(listOf("quelque", "un"), "quelqu'un"),
    Expression(listOf("quelques", "un"), "quelques-uns"),
    Expression(listOf("quelques", "uns"), "quelques-uns"),
    Expression(listOf("quelques", "unes"), "quelques-unes"),
    Expression(listOf("vis", "a", "vis"), "vis-à-vis"),
    Expression(listOf("tout", "a", "coup"), "tout à coup"),
    Expression(listOf("petit", "a", "petit"), "petit à petit"),
    Expression(listOf("peu", "a", "peu"), "peu à peu"),
    Expression(listOf("au", "dela"), "au-delà"),
    Expression(listOf("aujourd", "hui"), "aujourd'hui"),
    Expression(listOf("quelqu", "un"), "quelqu'un"),
    // « c'est peut-être », « il vient peut-être », mais « il peut être » et « ce livre peut être utile »
    Expression(listOf("peut", "etre"), "peut-être") { t, i, j, ctx ->
        val p = precedent(t, i)
        if (p?.forme in setOf("et", "ou", "mais") && suivant(t, j)?.forme != "pas") {
            // « et peut être demain » ; mais « il est vieux et peut être facilement abîmé »
            val suite = t.subList(j + 1, t.size).takeWhile { !it.debutProposition }.firstOrNull { it.forme !in ADVERBES_INTERCALES && !it.forme.endsWith("ment") }
            return@Expression if (suite != null) !ctx.lex.aCategorie(suite.forme, "ADJ") && !ctx.lex.estParticipePasse(suite.forme) else finProposition(t, t.lastIndex, ctx)
        }
        p == null || p.forme in AVANT_PEUT_ETRE || suivant(t, j)?.forme == "pas" || (!contientRelatif(t, i) && ctx.lex.estVerbeConjugue(p.forme) && p.forme !in SUJETS && (p.debutPhrase || p.texte[0].isLowerCase()) &&
            (auxiliaire(ctx.lex, p.forme) != null || trouverSujet(t, i - 1, ctx.lex) != null))
    },
    // « est-ce que tu viens » mais « c'est ce que je veux »
    Expression(listOf("est", "ce", "que"), "est-ce que", siQuestion),
    Expression(listOf("est", "ce", "qu'"), "est-ce qu'", siQuestion),
    Expression(listOf("es", "ce", "que"), "est-ce que", siQuestion),
    Expression(listOf("es", "ce", "qu'"), "est-ce qu'", siQuestion),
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
    Expression(listOf("des", "que"), "dès que", siDesQue),
    Expression(listOf("des", "qu'"), "dès qu'", siDesQue),
) + listOf("celui", "celle", "ceux", "celles").flatMap { d ->
    // « prends celle la moins chère »
    listOf(Expression(listOf(d, "la"), "$d-là") { t, _, j, ctx -> (d != "celle" || finProposition(t, j, ctx) != null) && suivant(t, j)?.forme !in setOf("moins", "plus", "mieux") }, Expression(listOf(d, "ci"), "$d-ci"))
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
// « merci a tous », « un gros bisou a ta mère », « bonne année a toute la famille » : pas de verbe dans un salut ni dans un vœu.
internal val SALUTATIONS = setOf(
    "merci", "mercis", "bonjour", "bonsoir", "salut", "coucou", "bisous", "bisou", "bises", "bise", "bravo", "félicitations", "bienvenue", "condoléances",
)
private val DESTINATAIRES = setOf(
    "toi", "vous", "tous", "toutes", "toute", "tout", "ta", "ton", "tes", "votre", "vos", "ma", "mon", "mes", "notre", "nos", "ceux", "celles", "celui", "celle", "lui", "eux",
)
private val MERCI_BEAUCOUP = setOf("beaucoup", "encore", "bien", "infiniment", "énormément", "vraiment", "mille", "fois")
private val APRES_A_BIENTOT = setOf("bientôt", "demain", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi", "dimanche", "ce", "la", "très", "plus")
internal val VOEUX = setOf("bon", "bonne", "bons", "bonnes", "joyeux", "joyeuse", "joyeuses", "belle", "belles", "super", "excellent", "excellente", "meilleurs")
internal val OBJETS_DE_VOEUX = setOf(
    "année", "journée", "matinée", "aprem", "après-midi", "soirée", "nuit", "semaine", "week-end", "weekend", "dimanche", "samedi", "vacances",
    "noël", "pâques", "réveillon", "fête", "fêtes", "anniversaire", "anniv", "santé", "voeux", "appétit", "courage", "chance", "voyage", "route",
    "retour", "séjour", "rentrée", "reprise", "continuation", "rétablissement", "travail", "match", "visite", "lecture", "retraite",
)
// « a priori », « a fortiori » : locutions latines, sans accent.
private val LATIN = setOf("priori", "posteriori", "fortiori", "minima", "maxima")
internal val QUEL = setOf("quel", "quelle", "quels", "quelles")
private val APRES_A_PREPOSITION = QUEL + setOf(
    "côté", "cause", "partir", "peine", "propos", "travers", "part", "bientôt", "demain", "chaque", "qui", "quoi", "moi", "toi", "lui", "nous", "vous", "eux", "pied", "cheval", "vélo", "fond",
    "midi", "minuit", "condition", "présent", "nouveau", "gauche", "droite", "jeun", "jour",
)

/** « Marie », « Benedito » : un prénom, connu ou non du lexique ; mais « Travail à terminer ». */
internal fun estPrenom(lex: Lexique, mot: Mot) =
    casse(mot.texte) == Casse.CAPITALE &&
        (lex.aCategorie(mot.forme, "NPR") || (!lex.contient(mot.forme) && !lex.estVerbeConjugue(partieVerbale(lex, mot.forme))))

private val JAMAIS_APRES_AVOIR = setOf("vous", "nous", "moi", "toi", "lui", "eux", "bientôt", "demain", "côté", "cause", "travers", "propos")

/** Le pronom en position k mène au verbe : « ÇA à marché », « et ELLE à faim », « il LUI à dit », « Marie NOUS à vus ». */
private fun annonceLeVerbe(t: List<Mot>, k: Int, lex: Lexique): Boolean {
    var s = k
    while (t[s].forme in CLITIQUES) s = if (precedent(t, s) != null) s - 1 else return false
    // « j'ai que ça à faire », « plus grand qu'elle à cet âge »
    val avant = precedent(t, s)
    // « Paul arrive à 8h et elle à 9h », « ça au frigo et ça à la poubelle » ; mais « et ça à l'air bon »
    val apres = suivant(t, k + 1)
    if (if (apres == null) avant?.forme == "et" else HEURE.matches(apres.forme) || (avant?.forme == "et" && apres.forme in DETERMINANTS && suivant(t, k + 2)?.forme != "air")) return false
    if (avant?.forme == "comme" && t[s].forme == "ça") return false // « c'est comme ça à la maison »
    if (apres != null && (t[s].forme == "ça" || t[s].forme in TONIQUES)) {
        // « ça à la poubelle », « elle à la maison et moi au travail », « elle à Lyon » ; mais « elle à la grippe »
        val lieu = apres.forme in setOf("la", "l'", "le", "les") && suivant(t, k + 2)?.forme.let { it != "air" && (it == null || t[s].forme == "ça" || it in LIEUX) }
        if (lieu || estNomPropre(apres) || estPrenom(lex, apres)) return false
    }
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

/** Dans « merci A tous », « bonne année à toi et A ta famille », personne n'a rien : un salut ou un vœu n'a pas de verbe. */
/** « rien A faire », « du boulot A finir ». */
private val LIEUX = setOf(
    "maison", "crèche", "école", "plage", "piscine", "cuisine", "cave", "gare", "poste", "banque", "mer", "montagne", "campagne", "boulangerie", "pharmacie", "clinique", "maternité", "garderie", "cantine",
    "caisse", "porte", "fac", "poubelle", "chambre", "gym", "danse", "bibliothèque", "mairie", "hôpital", "hôtel", "aéroport", "église", "appart", "étranger", "extérieur", "intérieur", "étage",
)
private val AVANT_A_FAIRE = setOf("rien", "chose", "choses", "truc", "trucs", "travail", "boulot", "beaucoup", "trop")
private val PRENOMS_AMBIGUS = setOf("marie", "lise", "ambre", "marine", "aimée", "désiré", "désirée", "honoré", "renée", "claire", "rose", "pierre", "carole", "france")
private val APRES_A_SANS_SUJET = ADVERBES_INTERCALES - setOf("plus", "peu", "tout", "jamais", "rien")
private val HEURE = Regex("^\\d+h\\d*$")
private val SANS_ARTICLE_APRES_A = setOf("froid", "chaud", "faim", "soif", "mal", "peur", "sommeil", "envie", "besoin", "hâte", "un", "raison", "tort")
private val APRES_VIRGULE_SUJET = setOf("mais", "si", "quand", "comme", "donc", "alors", "puis", "ce")

private fun suitUnSalut(t: List<Mot>, i: Int, lex: Lexique): Boolean {
    val p = precedent(t, i) ?: return false
    val apres = suivant(t, i)?.forme
    if (p.forme == "et") {
        val avant = t.subList((i downTo 0).first { it == 0 || t[it].debutProposition }, i - 1).map { it.forme }
        val salut = avant.any { it in SALUTATIONS } || avant.zipWithNext().any { (x, y) -> x in VOEUX && y in OBJETS_DE_VOEUX }
        return salut && ("à" in avant || apres in DESTINATAIRES || apres in APRES_A_BIENTOT) && !dejaUnVerbe(t, i - 1, lex)
    }
    if (p.forme in MERCI_BEAUCOUP) {
        var k = i - 1
        while (k > 0 && !t[k].debutProposition && t[k].forme in MERCI_BEAUCOUP) k--
        return t[k].forme in SALUTATIONS && apres in DESTINATAIRES && !estUnNom(t, k, lex)
    }
    if (p.forme in OBJETS_DE_VOEUX) return precedent(t, i - 1)?.forme in VOEUX && !estUnNom(t, i - 1, lex) // « la bonne année a commencé »
    if (p.forme !in SALUTATIONS) return false
    // « un gros bisou a ta mère » ; mais « un simple merci a plus de valeur »
    val n = suivant(t, i)
    return !estUnNom(t, i - 1, lex) || (n != null && (n.forme in DESTINATAIRES || estNomPropre(n)))
}

private fun regleA(t: List<Mot>, i: Int, ctx: Contexte): Proposition? {
    val lex = ctx.lex
    val f = t[i].forme
    if (f != "a" && f != "à") return null
    val p = precedent(t, i)
    val n = suivant(t, i)
    if (n?.forme == "t" || n?.forme == "t'") return null // « a t il mangé »
    if (f == "a" && n?.forme in SUJETS && n?.forme !in TONIQUES) return null // « a tu vu »
    if (f == "a" && p?.forme in PRENOMS_AMBIGUS) return null // « marie a raison », sans majuscule
    // « a encore mal au ventre », « a l'air fatigué » : le sujet est sous-entendu ; « ont a faim » : voir « on »
    if (f == "a" && t[i].debutPhrase && (n?.forme in APRES_A_SANS_SUJET || (n?.forme == "l'" && suivant(t, i + 1)?.forme == "air"))) return null
    if (f == "a" && p?.forme == "ont" || f == "à" && p?.forme == "qui" && precedent(t, i - 1)?.forme == "à") return null // « c'est à qui à jouer ? »
    if (f == "à" && n == null && (p?.forme == "ça" || p?.forme == "elle")) return null // « ça à la poubelle », « elle à la maison et moi au travail » : on attend
    if (f == "à" && p?.forme == "en" && precedent(t, i - 1)?.let { it.forme !in SUJETS && lex.estVerbeConjugue(it.forme) } == true) return null // « prends en à la boulangerie »
    if (f == "a" && p?.forme == "conduire" && precedent(t, i - 2)?.forme == "permis") return null
    if (f == "à" && p?.forme == "y" && precedent(t, i - 1)?.forme in setOf("va", "vas", "allons", "allez")) return null // « vas y à 14h »
    if (f == "a" && t[i].debutPhrase && (n?.forme in setOf("de", "d'", "du", "des") || n?.forme in SANS_ARTICLE_APRES_A)) return null // « a de la fièvre », « a froid »
    // « ma machine à laver a un problème »
    if (f == "a" && p != null && lex.estInfinitif(p.forme) && precedent(t, i - 1)?.forme == "à" && precedent(t, i - 2)?.let { estSurtoutNom(lex, it.forme) } == true) return null
    if (f == "a" && p != null && p.forme in AVANT_A_FAIRE && n != null && ctx.lex.estInfinitif(n.forme)) {
        return Proposition(i, "à", "a/à", "« ${p.texte} à ${n.texte} » : la préposition « à »")
    }
    if (f == "à" && p?.forme == "tu" && precedent(t, i - 1).let { it == null || it.forme in OUVRANTS || it.forme in INTERROGATIFS || it.forme in RELATIFS || it.forme in APRES_VIRGULE_SUJET }) return Proposition(i, "as", "a/à", "Après « tu », c'est le verbe avoir : « as »")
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
    val annonceA = p != null && (suitUnSalut(t, i, lex) || (p.forme in AVANT_A_PREPOSITION && !estUnNom(t, i - 1, lex)))
    if (p != null && casse(p.texte) == Casse.CAPITALE && !annonceA && n?.forme !in JAMAIS_APRES_AVOIR) return null
    // « ce qu'il voulait a (bien) été fait » : « a » est l'auxiliaire du participe qui suit.
    val v = generateSequence(i + 1) { it + 1 }.takeWhile { it < t.size && !t[it].debutProposition }.firstOrNull { t[it].forme !in ADVERBES_INTERCALES }
    if (v != null && lex.estParticipePasse(t[v].forme) && t[v].forme !in APRES_A_PREPOSITION) return null
    if (v == null && n != null && ctx.enCours && !ctx.finFermee && n.forme !in APRES_A_PREPOSITION) return null // « il parle a tout… » : le monde, ou cassé ?
    if (n != null && n.forme in LATIN) return null

    val message = "Ici c'est la préposition « à » (on ne peut pas dire « avait »)"
    val pp = if (p != null) precedent(t, i - 1) else null
    val pDetermine = pp != null && (pp.forme in DETERMINANTS || pp.forme in QUEL)
    if (annonceA) return if (n != null || !ctx.enCours) Proposition(i, "à", "a/à", message) else null
    if (n != null && n.forme in QUEL && p != null && estSurtoutNom(lex, p.forme)) return null // « ton fils a quel âge ? »
    if (n != null && n.forme in APRES_A_PREPOSITION) return Proposition(i, "à", "a/à", message)
    val relatif = contientRelatif(t, i)
    if (p != null) {
        // « une grosse vague a tout pris », « le petit bus a du retard » : des noms, malgré « vaguer » et « boire ».
        val verbe = lex.part(p.forme, "VER", "AUX")
        val pVerbal = !pDetermine && p.forme !in SUJETS && !(pp != null && pp.forme in PREPOSITIONS && !lex.estInfinitif(p.forme)) && !estEpithete(t, i - 1, lex) && // « le club de marche a 20 ans »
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
private val FIN_EN_AIT = Regex("(aient|ais|ait)$")
private val FIN_MUETTE = Regex("(ent|es|e|s|t|x)$")

/** Ce qui s'entend d'un verbe, en gros : pareil pour « avez » et « avait », « mange » et « mangent ». */
internal fun oreille(f: String) = f.replace(FIN_EN_E, "é").replace(FIN_MUETTE, "")

private val AVANT_VOUS_INFINITIF = setOf("et", "ou", "puis", "où", "comment", "pourquoi", "quand")
private val SANS_ELISION = setOf("je", "ne", "me", "te", "se", "le", "la")

/** « ÇA vas », « que ÇA me fais » : « ça » est sujet en tête de proposition ; mais « comme ça », « avec ça ». */
private fun sujetCa(t: List<Mot>, i: Int): Sujet? {
    var k = i - 1
    while (k >= 0 && !t[k + 1].debutProposition && t[k].forme in CLITIQUES && t[k].forme !in SUJETS) k--
    if (k < 0 || t[k + 1].debutProposition || (t[k].forme != "ça" && t[k].forme != "cela")) return null
    val p = precedent(t, k)
    return if (p == null || (p.forme in OUVRANTS && p.forme != "comme")) Sujet(k, t[k].forme, "3s") else null
}

private val CA_TE_L_A_FAIT = setOf("plu", "fait", "dérangé", "manqué", "aidé", "suffi", "coûté", "servi", "intéressé", "surpris", "choqué", "énervé", "gêné", "touché", "étonné", "amusé", "soulagé", "rappelé", "paru")

/** « ça T'AS vu ? », « et ça T'EN penses quoi ? », « ça DIS rien à maman » : « ça » n'y est pas le sujet ; « ça t'as plu ? », si. */
private fun tuEstLeSujet(t: List<Mot>, i: Int, ca: Int, ctx: Contexte): Boolean {
    if (t[ca + 1].forme == "t'" && ca + 1 < i) return t[i].forme != "as" || suivant(t, i)?.forme !in CA_TE_L_A_FAIT
    if (ca + 1 != i) return false
    val n = suivant(t, i)?.forme
    val ordre = t[i].forme in setOf("mets", "prends", "range", "ranges", "laisse", "laisses", "garde", "gardes", "jette", "jettes")
    if (t[i].forme == "fais" && n == "attention" || (ordre || t[i].forme == "fais") && finProposition(t, i, ctx) == null) return true
    if (ordre && n in setOf("le", "la", "les") && suivant(t, i + 1)?.forme.let { it == null || it in PREPOSITIONS || it in setOf("au", "aux", "dans", "en", "là", "ici") }) return true // « ça mets le au frigo »
    return t[i].forme in setOf("attends", "tiens", "viens", "vois") || (t[i].forme == "dis" && suivant(t, i)?.forme !in setOf("quoi", "que", "quelque", "tout", "bien"))
}

private fun regleAccord(t: List<Mot>, i: Int, ctx: Contexte): Proposition? {
    val lex = ctx.lex
    val f = t[i].forme
    val sujet = trouverSujet(t, i, lex) ?: sujetCa(t, i)?.takeIf { (lex.saccordeAvec(f, "1s") || lex.saccordeAvec(f, "2s")) && !tuEstLeSujet(t, i, it.index, ctx) } ?: return null
    // « j'y est cru », « je lui est dit » : voir regleJai, qui attend la suite
    if ((f == "est" || f == "es") && (sujet.forme == "je" || sujet.forme == "j'") && sujet.index != i - 1 && (precedent(t, i)?.forme in setOf("y", "en") || finProposition(t, i, ctx) == null)) return null
    if (sujet.forme in TONIQUES && sujet.index < i - 1) {
        // « comme elle nous recevons des gens », « après elle vous avez » : le vrai sujet est juste devant le verbe
        val entre = t.subList(sujet.index + 1, i)
        if (f == "fait" && t[i - 1].forme == "en") return null // « elles, en fait… »
        if (entre.any { (it.forme == "nous" && lex.saccordeAvec(f, "1p")) || (it.forme == "vous" && lex.saccordeAvec(f, "2p")) }) return null
    }
    val homophone = HOMOPHONES_APRES_SUJET[sujet.personne]?.get(f)
    if (homophone != null) {
        // « comme elles on règlera ça »
        if (f == "on" && sujet.forme in TONIQUES && suivant(t, i)?.let { lex.saccordeAvec(it.forme, "3s") && !lex.estParticipePasse(it.forme) } == true) return null
        return Proposition(i, homophone, "accord", "Après « ${sujet.forme} », il faut le verbe : « $homophone »")
    }
    // « si vous manger » → « mangez », mais « comment vous aider », « je viens et vous aider » se comprennent.
    if (sujet.forme == "vous" && f.endsWith("er") && lex.estInfinitif(f) && precedent(t, sujet.index)?.forme !in AVANT_VOUS_INFINITIF) {
        // « vous aider c'est mon métier »
        if (t[sujet.index].debutPhrase && (finProposition(t, i, ctx) == null || suivant(t, i)?.forme in setOf("c'", "ce", "est", "était", "serait", "sera", "me", "m'"))) return null
        val conjugue = lex.conjuguer(f, "ind:pre:2p").firstOrNull() ?: return null
        return Proposition(i, conjugue.forme, "accord", "Le verbe s'accorde avec « vous » : « ${conjugue.forme} »")
    }
    if (!lex.estVerbeConjugue(f) || lex.saccordeAvec(f, sujet.personne)) return null
    if (sujet.forme == "vous" && FIN_EN_AIT.containsMatchIn(f) && (t[sujet.index].debutPhrase || t[sujet.index - 1].forme in setOf("si", "mais"))) {
        val present = f.replace(FIN_EN_AIT, "ez")
        if (lex.lecturesVerbales(present).any { "ind:pre:2p" in it.tags }) return Proposition(i, present, "accord", "Le verbe s'accorde avec « vous » : « $present »")
    }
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
    // « Vous souhaite une bonne année », « vous tiens au courant » : « je » est sous-entendu
    if ((sujet.forme == "vous" || sujet.forme == "nous") && t[sujet.index].debutPhrase && lex.saccordeAvec(f, "1s") && oreille(choix) != oreille(f)) return null
    // « que nous réserve l'avenir », « ce que vous disent les gens » : « nous » et « vous » n'y sont pas sujets.
    val complementPossible = sujet.forme in CLITIQUES && !t[sujet.index].debutPhrase
    if (complementPossible && oreille(f) != oreille(choix)) return null
    // « il se sont » : « se est » n'existe pas ; ni « je t'suis » pour « je t'es dit ».
    if (t[i - 1].forme in SANS_ELISION && choix[0] in "aeiouéê" || t[i - 1].forme.endsWith('\'') && choix[0] !in "aeiouyhéê") return null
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
    if (f == "fait" && precedent(t, i)?.forme == "en" || f == "importe" && precedent(t, i)?.forme == "n'") return null // « les gars en fait on vient », « n'importe quoi »
    var k = i - 1
    while (k >= 0 && !t[k + 1].debutProposition && t[k].forme in CLITIQUES && t[k].forme !in SUJETS) k--
    if (k < 1 || t[k + 1].debutProposition || t[k].debutProposition) return null
    val noms = lex.lectures(t[k].forme).filter { it.cgram == "NOM" }
    if (noms.isEmpty() || noms.any { it.nombre != "p" } || !estSurtoutNom(lex, t[k].forme)) return null
    if (t[k - 1].forme !in PLURIELS) return null
    // « tes clés, regarde dans ton manteau », « les gars regarde il arrive »
    if (f in setOf("regarde", "oublie", "laisse", "arrête", "cherche", "écoute") && (t[k - 1].forme == "tes" || finProposition(t, i, ctx) == null || suivant(t, i)?.forme.let { it in SUJETS || it == "c'" || it == "j'" })) return null
    // « tes affaires range les », « les enfants laisse les dormir » ; mais « les filles range la chambre »
    if (finProposition(t, i, ctx) == null && (t[k - 1].forme == "tes" || f in setOf("range", "enlève", "garde", "jette", "prépare", "lave", "pose", "donne", "ramène", "apporte", "mets"))) return null
    if (suivant(t, i)?.forme in setOf("les", "le", "la", "moi", "lui") && suivant(t, i + 1).let { it == null || !lex.aCategorie(it.forme, "NOM", "ADJ") || lex.estInfinitif(it.forme) || it.forme in PREPOSITIONS }) return null
    val avant = precedent(t, k - 1)
    if (avant != null && avant.forme !in OUVRANTS - RELATIFS) return null // « un de mes amis habite ici »
    val formes = lex.lecturesVerbales(f).flatMap { l ->
        l.tags.mapNotNull { TAG_PERSONNEL.find(it) }.filter { it.groupValues[2] != "pas" }
            .flatMap { m -> lex.conjuguer(l.lemme, "${m.groupValues[1]}:${m.groupValues[2]}:3p").map { it.forme } }
    }
    val choix = formes.firstOrNull { oreille(it) == oreille(f) } ?: formes.firstOrNull() ?: return null
    return Proposition(i, choix, "accord", "Le verbe s'accorde avec « ${t[k].texte} » : « $choix »")
}

internal val PLURIELS = setOf("les", "des", "ces", "mes", "tes", "ses", "nos", "vos", "leurs")

// --- Participe passé après un auxiliaire : « j'ai manger » → « j'ai mangé » ---------------------

private val PROFESSIONS = setOf("reporter", "boucher", "conseiller", "officier", "étranger")
private val REPAS = setOf("goûter", "dîner", "déjeuner", "souper")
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
    if (f in REPAS && (finProposition(t, i, ctx) == null || suivant(t, i)?.forme in setOf("de", "d'"))) return null // « on a goûter d'anniversaire »

    var k = i - 1
    while (k >= 0 && !t[k + 1].debutProposition && t[k].forme in ADVERBES_INTERCALES) k--
    if (k < 0 || t[k + 1].debutProposition) return null
    val aux = auxiliaire(lex, t[k].forme) ?: return null
    if (lecture.lemme == "être" && aux == "être") return null
    if (aux == "être" && (f in PROFESSIONS || f in setOf("regarde", "écoute", "arrête"))) return null // « je suis reporter », « il est où regarde »
    if (t[k].forme == "ont" && t[k].debutPhrase && lex.saccordeAvec(f, "3s")) return null // « ont joue à 15h » : « on joue »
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

internal val MODAUX = setOf("pouvoir", "vouloir", "devoir", "aller", "falloir", "savoir", "oser")
internal val MOUVEMENTS = setOf("venir", "revenir", "passer", "partir", "repartir", "monter", "descendre", "courir", "retourner", "rentrer", "sortir")
private val SUBORDONNANTS = setOf("si", "s'", "quand", "lorsque", "lorsqu'", "dès", "comme", "puisque", "puisqu'", "pendant")
private val PREFERENCES = setOf("aimer", "adorer", "détester", "préférer")
private val PREPOSITIONS_INFINITIF = setOf("pour", "à", "de", "d'", "sans")
private val PRONOMS_INDEFINIS = setOf("rien", "chose", "truc", "personne", "quoi", "quelqu'un", "un", "ça", "cela", "ceci", "a", "avait")

/** « je peux VOUS aidez », « il vient NOUS cherché » : « vous » et « nous » y sont compléments ; mais « si vous voulez vous mangez avant ». */
private fun estComplement(t: List<Mot>, k: Int, lex: Lexique): Boolean {
    val verbe = precedent(t, k)?.forme ?: return false
    return lex.lecturesVerbales(verbe).any { (it.lemme in MODAUX && it.lemme != "savoir") || it.lemme in MOUVEMENTS } && !verbe.endsWith("ez") && !verbe.endsWith("ons")
}

private fun regleInfinitif(t: List<Mot>, i: Int, ctx: Contexte): Proposition? {
    val lex = ctx.lex
    val f = t[i].forme
    val lectures = lex.lecturesVerbales(f).filter { it.lemme.endsWith("er") && lex.estInfinitif(it.lemme) }
    val lecture = lectures.firstOrNull { "par:pas" in it.tags && f.endsWith("é") } // « d'affilée », « une de perdue »
        ?: if (f.endsWith("ez")) lectures.firstOrNull { l -> l.tags.any { it == "ind:pre:2p" || it == "imp:pre:2p" } } else null // pas « mangerez »
    if (lecture == null) return null

    var k = i - 1
    var clitique = false
    while (k >= 0 && !t[k + 1].debutProposition &&
        (t[k].forme in ADVERBES_INTERCALES || (t[k].forme in CLITIQUES && (t[k].forme !in SUJETS || estComplement(t, k, lex))))
    ) {
        if (f.endsWith("ez") && (t[k].forme == "ne" || t[k].forme == "n'")) return null // « où tu viens vous n'y allez pas »
        if (t[k].forme in CLITIQUES) clitique = true
        k--
    }
    if (k < 0 || t[k + 1].debutProposition) return null
    val declencheur = t[k]
    val lemmes = lex.lecturesVerbales(partieVerbale(lex, declencheur.forme)).map { it.lemme }
    if (declencheur.forme == "puis" && precedent(t, k)?.forme != "je") return null // « et puis vous cherchez », « et puis désolé »
    // « quand tu pars vous restez ? », « si il veut pas laissez tomber » ; mais « si vous pouvez venez » → « venir »
    if (f.endsWith("ez") && (k downTo 0).takeWhile { it == k || !t[it + 1].debutProposition }.any { t[it].forme in SUBORDONNANTS } && (!lex.saccordeAvec(declencheur.forme, "2p") || "vouloir" in lemmes)) return null
    if (f == "déguisé" && "aller" in lemmes) return null // « il va déguisé à l'école »
    if (f.endsWith("ez") && "savoir" in lemmes) return null // « tu sais embrassez votre père pour moi »
    if (f.endsWith("ez") && declencheur.forme == "allez" && precedent(t, k)?.forme != "vous") return null // « allez chantez avec moi »
    if (f.endsWith("ez") && lemmes.any { it in PREFERENCES } && precedent(t, k)?.forme.let { it in CLITIQUES && it !in SUJETS }) return null // « je t'aime reculez »
    if (f.endsWith("ez") && declencheur.forme == "va" && precedent(t, k)?.forme == "ça") return null // « ça va vous mangez bien ? »
    if ("vouloir" in lemmes && precedent(t, k)?.forme in setOf("le", "la", "les")) return null // « vous le voulez emballé ? »
    if (lemmes.any { it in PREFERENCES } && lex.part(f, "ADJ") >= 0.2) return null // « je préfère fumé »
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
        if (declencheur.forme == "de" && precedent(t, k - 1)?.forme in setOf("un", "une")) return null // « j'ai un pneu de crevé »
    } else if (declencheur.forme == "aimant" || (declencheur.forme in MODAUX && precedent(t, k)?.forme in DETERMINANTS) ||
        lemmes.none { it in MODAUX || (it in PREFERENCES && !clitique) || (it in MOUVEMENTS && clitique && lex.part(f, "ADJ") < 0.5) } ||
        (precedent(t, k)?.forme == "un" && declencheur.forme.startsWith("peu"))
    ) {
        return null // « un aimant caché », « le pouvoir privé », « un peut fatigué »
    }
    return Proposition(
        i, lecture.lemme, "infinitif",
        "Après « ${declencheur.texte} », on écrit l'infinitif : « ${lecture.lemme} »",
    )
}

// --- ou / où ------------------------------------------------------------------------------------

private val AVANT_OU_RELATIF = setOf("d'", "par", "importe", "jusqu'")
internal val LIEUX_TEMPS = setOf(
    "jour", "jours", "moment", "endroit", "endroits", "lieu", "ville", "pays", "maison", "instant", "heure", "année",
    "époque", "soir", "matin", "nuit", "semaine", "mois", "période", "cas", "pièce", "chambre", "rue", "place", "coin",
    "fois", "temps",
)
private val VERBES_INTERROGATION = setOf("savoir", "demander", "ignorer")
private val VERBES_DE_LIEU = setOf("être", "aller", "habiter")
private val SUJETS_APRES_OU = SUJETS.keys + setOf("c'", "ça", "ce")
private val CLITIQUES_APRES_OU = setOf("t'", "m'", "s'", "l'", "y", "en", "me", "te", "se")

/** Après eux, presque toujours « où » : « le jour où », « l'endroit où ». */
private val MOMENTS = setOf("jour", "jours", "moment", "endroit", "endroits", "lieu", "instant", "époque", "période", "cas", "fois")

/** « on se voit ce soir OU on attend ? », « tu restes à la maison OU tu sors ? » : deux possibilités, pas un lieu ni un moment. */
private fun estUnChoix(t: List<Mot>, i: Int): Boolean {
    val nom = t[i - 1].forme
    val d = precedent(t, i - 1)?.forme
    if (nom == "fois" && d in DEMONSTRATIFS) return true // « on y va cette fois ou on laisse tomber ? »
    if (nom in MOMENTS) return false
    if (t[i + 1].forme in setOf("c'", "ça")) return true // « une chambre ou c'est complet ? »
    if (d == null || d in DEMONSTRATIFS || d !in DETERMINANTS || (nom == "maison" && precedent(t, i - 2)?.forme == "à")) return true
    val sujet = t[i + 1].forme
    return sujet in setOf("tu", "on", "vous", "t'") && (i - 2 downTo 0).takeWhile { !t[it + 1].debutProposition }.any { t[it].forme == sujet }
}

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
    if (p != null && p.forme in LIEUX_TEMPS && nSujet && !estUnChoix(t, i)) return Proposition(i, "où", "ou/où", message)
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
        if (v?.forme == "peut" && (finProposition(t, k, ctx) == null || cle(suivant(t, k)?.forme ?: "") == "etre")) return null // « ou peut être demain »
        if (v != null && v.forme !in SUJETS &&
            (v.forme.startsWith("est-ce") || lex.estVerbeConjugue(partieVerbale(lex, v.forme)))
        ) {
            return Proposition(i, "où", "ou/où", message)
        }
    }
    if (n?.forme == "ça" && finProposition(t, i + 1, ctx) == true && (p == null || lex.part(p.forme, "VER", "AUX") >= 0.5)) return Proposition(i, "où", "ou/où", message)
    // « t'es ou ? », « tu vas ou ? » ; mais « on y va ou ? », « ça va ou ? » (… ou pas ?)
    if (ctx.question && i == t.lastIndex && p != null && precedent(t, i - 1)?.forme !in setOf("y", "ça", "sa") &&
        lex.lecturesVerbales(p.forme).any { it.lemme in VERBES_DE_LIEU }
    ) return Proposition(i, "où", "ou/où", message)
    return null
}

// --- la / là ------------------------------------------------------------------------------------

private val DEMONSTRATIFS = setOf("ce", "cet", "cette", "ces")

private val VERBES_D_ICI = setOf("être", "rester", "venir", "revenir", "arriver", "aller", "dormir", "habiter", "vivre")
private val APRES_LA = setOf("je", "j'", "tu", "il", "on", "ils", "c'", "ça", "maintenant")

private fun regleLa(t: List<Mot>, i: Int, ctx: Contexte): Proposition? {
    val lex = ctx.lex
    if (t[i].forme != "la") return null
    val p = precedent(t, i)
    val n = suivant(t, i)
    val message = "« là » (à cet endroit) prend un accent ; « la » est un article ou un pronom"
    val fin = finProposition(t, i, ctx) == true
    // « ce jour la », « à ce moment la il me dit » → « -là »
    if (p != null && precedent(t, i - 1)?.forme in DEMONSTRATIFS && lex.aCategorie(p.forme, "NOM") && (fin || n?.forme in APRES_LA)) {
        return Proposition(i - 1, "${p.forme}-là", "la/là", message, Confiance.HAUTE, i)
    }
    // « la je suis au travail », « et la c'est bon » ; mais « prends la tu verras »
    if (n != null && n.forme in APRES_LA && (p == null || p.forme in setOf("et", "mais", "donc", "alors"))) return Proposition(i, "là", "la/là", message)
    if (p == null || !fin) return null
    val ici = p.forme == "ici" && precedent(t, i - 1)?.forme == "d'" || p.forme == "et" && precedent(t, i - 1)?.forme == "ici"
    // « je suis (pas) la », « reste la », « pose ça la »
    val v = (i - 1 downTo 0).takeWhile { !t[it + 1].debutProposition }.firstOrNull { t[it].forme !in ADVERBES_INTERCALES }
    val verbe = v != null && lex.lecturesVerbales(partieVerbale(lex, t[v].forme)).any { it.lemme in VERBES_D_ICI }
    return if (p.forme == "par" || p.forme == "ça" || ici || verbe) Proposition(i, "là", "la/là", message) else null
}

// --- sur / sûr ----------------------------------------------------------------------------------

private val SUR = mapOf("sur" to "sûr", "sure" to "sûre", "surs" to "sûrs", "sures" to "sûres")
private val INTENSIFS = setOf("pas", "plus", "bien", "très", "tout", "trop", "vraiment", "assez", "presque", "si")

private fun regleSur(t: List<Mot>, i: Int, ctx: Contexte): Proposition? {
    val remplacement = SUR[t[i].forme] ?: return null
    val k = if (precedent(t, i)?.forme in INTENSIFS) i - 1 else i
    val p = precedent(t, k)
    if (p == null || auxiliaire(ctx.lex, p.forme) != "être") return null
    val n = suivant(t, i)
    if (if (n != null) n.forme !in setOf("de", "d'", "que", "qu'", "et") else finProposition(t, i, ctx) != true) return null
    // « on est sur de la bonne viande »
    if (t[i].forme == "sur" && n?.forme == "de" && precedent(t, k - 1)?.forme in setOf("on", "c'") && (finProposition(t, i + 1, ctx) == null || suivant(t, i + 1)?.forme in setOf("la", "l'"))) return null
    val accorde = when (if (t[i].forme == "sur") trouverSujet(t, k - 1, ctx.lex)?.forme else null) { "elle" -> "sûre"; "elles" -> "sûres"; "ils" -> "sûrs"; else -> remplacement }
    return Proposition(
        i, accorde, "sur/sûr", "« sûr » (certain) prend un accent circonflexe ; « sur » veut dire « dessus »",
    )
}

// --- ce / se, c'est / s'est ---------------------------------------------------------------------

private val SE_FAIRE = setOf("faire", "mettre", "rendre", "casser", "couper", "brûler", "perdre", "laver", "blesser", "débrouiller", "moquer", "dire", "demander", "excuser", "plaindre", "battre", "habituer", "occuper", "acheter", "trouver", "habiller", "préparer", "calmer", "barrer", "taper")

private fun regleCeSe(t: List<Mot>, i: Int, ctx: Contexte): Proposition? {
    val lex = ctx.lex
    val f = t[i].forme
    if (f !in setOf("ce", "c'", "ses", "ces")) return null
    var k = i - 1
    if (k >= 0 && !t[k + 1].debutProposition && (t[k].forme == "ne" || t[k].forme == "n'")) k--
    if (k < 0 || t[k + 1].debutProposition) return null
    val sujet = t[k].forme
    if (sujet !in setOf("il", "elle", "on", "ils", "elles")) return null
    if (sujet in TONIQUES && precedent(t, k)?.forme.let { it in PREPOSITIONS || it in AUTRES_PREPOSITIONS || it in setOf("et", "ou", "selon", "sauf") }) return null // « pour elle c'est fini », « d'après elle c'est cassé »
    val n = suivant(t, i) ?: return null
    val message = "Devant un verbe, après un pronom sujet, c'est le pronom « se » / « s' »"
    // « plus grand qu'elle ce serait bien »
    if (f == "ce" && sujet in TONIQUES && lex.lecturesVerbales(n.forme).any { it.lemme == "être" } && suivant(t, i + 1)?.let { lex.estParticipePasse(it.forme) } != true) return null
    if (f == "ce" && lex.estVerbeConjugue(partieVerbale(lex, n.forme))) return Proposition(i, "se", "ce/se", message)
    if (sujet !in setOf("il", "elle", "on")) return null
    // « il c'est trompé » → « il s'est trompé » ; « il ses trompé » → « il s'est trompé »
    if (f == "c'" && n.forme == "est") {
        val v = suivant(t, i + 1)
        // « elle c'est fini », « elle c'est compliqué »
        if (sujet == "elle" && v != null && lex.lecturesVerbales(v.forme).none { "par:pas" in it.tags && (it.genre == "f" || it.lemme in PRONOMINAUX || it.lemme in SE_FAIRE) }) return null
        return if (v != null && lex.estParticipePasse(v.forme)) Proposition(i, "s'", "ce/se", message) else null
    }
    if ((f == "ses" || f == "ces") && lex.estParticipePasse(n.forme) && !lex.aCategorie(n.forme, "NOM")) {
        return Proposition(i, "s'est", "ce/se", message)
    }
    return null
}

// --- sa / ça ------------------------------------------------------------------------------------

private val APRES_CA = setOf("m'", "me", "t'", "te", "nous", "vous", "lui", "leur", "y", "en", "ne", "n'", "c'", "s'", "se", "le", "la", "les", "l'")
private val APRES_CA_MARCHE = setOf("pas", "jamais", "rien", "quoi", "beaucoup", "mieux", "bien")

private fun regleSaCa(t: List<Mot>, i: Int, ctx: Contexte): Proposition? {
    val lex = ctx.lex
    if (t[i].forme != "sa") return null
    val n = suivant(t, i)
    val message = "« ça » (= cela) ; « sa » est un déterminant (« sa maison »)"
    if (n == null) return if (finProposition(t, i, ctx) == true) Proposition(i, "ça", "sa/ça", message) else null
    if (t.getOrNull(i + 2)?.debut == n.fin) return null // « sa ps4 »
    if (n.forme in APRES_CA) return Proposition(i, "ça", "sa/ça", message)
    if (n.forme == "ou" || lex.lectures(n.forme).any { l -> l.cgram == "ABR" || (l.tags.isNotEmpty() && l.tags.all { it.startsWith("ind:pas") }) }) return null
    // « c'est sa montre pas la mienne », « il a perdu sa montre quoi »
    val p = precedent(t, i)
    if (p != null && p.forme !in OUVRANTS && p.forme !in setOf("bon", "ok", "non", "oui") && lex.lectures(n.forme).any { it.cgram == "NOM" && it.genre == "f" && it.nombre == "s" }) return null
    // « sa marche pas », « sa passe bien » ; mais « sa demande bien argumentée »
    val pasLaMienne = suivant(t, i + 2)?.forme in setOf("la", "le", "les", "encore") // « sa voiture pas la mienne », « sa commande pas encore arrivée »
    val verbe = lex.part(n.forme, "VER")
    if (lex.saccordeAvec(n.forme, "3s") && suivant(t, i + 1)?.forme in APRES_CA_MARCHE && (verbe >= 0.6 || (verbe >= 0.3 && !pasLaMienne && finProposition(t, i + 2, ctx) != null)) &&
        suivant(t, i + 2)?.let { lex.aCategorie(it.forme, "ADJ") || lex.estParticipePasse(it.forme) } != true
    ) return Proposition(i, "ça", "sa/ça", message)
    // « sa va », « faire sa avec toi » : ce qui suit ne peut pas dépendre de « sa », comme dans « sa (très belle) maison ».
    val lectures = lex.lectures(partieVerbale(lex, n.forme))
    val dependant = lectures.isEmpty() || lectures.any {
        it.cgram == "ADV" || (it.cgram == "NOM" || it.cgram.startsWith("ADJ")) && it.genre != "m" && it.nombre != "p"
    }
    // « sa coloc », « sa Golf », « sa p'tite sœur » ; mais « on fait sa dimanche »
    val nom = (estSurtoutNom(lex, n.forme) && n.forme !in SANS_ARTICLE) || estNomPropre(n) || n.forme.startsWith("p'tit")
    return if (dependant || nom) null else Proposition(i, "ça", "sa/ça", message)
}

// --- ces / ses / c'est --------------------------------------------------------------------------

private val APRES_CEST = setOf(
    "bon", "bien", "vrai", "normal", "super", "ça", "moi", "toi", "lui", "eux", "pour", "quoi", "qui", "possible",
    "impossible", "dommage", "génial", "sûr", "clair", "fini", "dur", "facile", "compliqué", "beau", "cool", "top", "nul",
    "mieux", "juste", "faux", "grave", "mort", "quand", "comme", "ok", "là", "ici", "rien", "mal", "dingue", "ouf",
    "chaud", "chiant", "drôle", "marrant", "simple", "gentil", "sympa", "incroyable", "important",
)
private val AMPLIFICATEURS = setOf("pas", "trop", "vraiment", "tellement", "très", "plus", "toujours", "jamais")

private fun regleCesCest(t: List<Mot>, i: Int, ctx: Contexte): Proposition? {
    val f = t[i].forme
    if (f != "ces" && f != "ses") return null
    var n = suivant(t, i)
    if (n != null && n.forme in AMPLIFICATEURS) n = suivant(t, i + 1)
    if (n == null || n.forme !in APRES_CEST) return null
    if (precedent(t, i)?.let { it.forme in PREPOSITIONS || it.forme in AUTRES_PREPOSITIONS } == true) return null // « dans ses pas quand… »
    // « ces super photos », « ses faux cils »
    val j = t.indexOf(n)
    if (n.forme in setOf("super", "faux", "cool", "sympa", "top") && (finProposition(t, j, ctx) == null || suivant(t, j)?.let { estSurtoutNom(ctx.lex, it.forme) || !ctx.lex.contient(it.forme) } == true)) return null
    return Proposition(
        i, "c'est", "ces/c'est", "« c'est » (= cela est) ; « ces » et « ses » sont des déterminants pluriels",
    )
}

// --- et / est -----------------------------------------------------------------------------------

private fun regleEtEst(t: List<Mot>, i: Int, ctx: Contexte): Proposition? {
    if (t[i].forme != "et") return null
    val p = precedent(t, i)
    // « elle et partie » ; mais « elle et ses amies », « pour elle et grâce à elle »
    val attribut = p?.forme == "elle" && precedent(t, i - 1)?.forme.let { it !in PREPOSITIONS && it != "comme" } &&
        (precedent(t, i - 1)?.forme != "qu'" || (0 until i).none { t[it].forme in setOf("plus", "moins", "aussi", "autant", "mieux", "pire", "autre") }) && // « plus belle qu'elle et gentille »
        suivant(t, i)?.let { n -> n.forme !in DETERMINANTS && ctx.lex.lectures(n.forme).let { l ->
            l.any { it.cgram == "ADJ" || "par:pas" in it.tags } && l.none { it.nombre == "p" } && (ctx.lex.part(n.forme, "ADJ", "VER") >= 0.5 || n.forme == "partie")
        } } == true
    // « ma voiture et réparée. », « le chat et malade. »
    val nom = p != null && estNom(ctx.lex, p.forme, "s") && precedent(t, i - 1)?.let { it.debutProposition && it.forme in DETERMINANTS } == true &&
        suivant(t, i)?.let { ctx.lex.part(it.forme, "ADJ", "VER") >= 0.8 && ctx.lex.lectures(it.forme).any { l -> l.cgram == "ADJ" || "par:pas" in l.tags } } == true &&
        finProposition(t, i + 1, ctx) == true
    if (p == null || (p.forme !in setOf("il", "on", "c'") && !attribut && !nom)) return null
    return Proposition(i, "est", "et/est", "« est » (verbe être) ; « et » sert à relier deux éléments")
}

private val REGLES: List<Regle> by lazy {
    listOf(::regleExpressions) + REGLES_COURANTES + REGLES_DE_VERBE + listOf(
        ::regleA, ::regleAccord, ::regleSontOnt, ::regleSon, ::regleSujetPluriel, ::regleAuxiliaire, ::regleInfinitif, ::regleOu, ::regleLa, ::regleSur,
        ::regleCeSe, ::regleSaCa, ::regleCesCest, ::regleEtEst,
    ) + REGLES_D_ACCORD
}

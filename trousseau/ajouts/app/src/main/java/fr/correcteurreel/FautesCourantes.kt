// Les fautes les plus courantes des messages, celles que l'oreille n'entend pas : homophones (« il ma dit », « se soir »,
// « tout les jours »), accords (« les enfant », « elle est parti ») et traits d'union (« dis moi », « as tu »).
//
// Même principe que dans Grammaire.kt : une règle ne parle que si la phrase tapée ne peut pas être juste.

package fr.correcteurreel

private val NEGATIONS = setOf("pas", "jamais", "rien")
private val VOYELLE = Regex("^h?[aeiouàâéèêëîïôöûüœ]")

/** La place du premier mot après i qui n'est pas un adverbe : « il ma PAS ENCORE dit » → « dit ». */
private fun apresAdverbes(t: List<Mot>, i: Int): Int? {
    var k = i + 1
    while (k < t.size && !t[k].debutProposition && t[k].forme in ADVERBES_INTERCALES) k++
    return k.takeIf { it < t.size && !t[it].debutProposition }
}

/** Le mot qui suit i n'est pas encore tapé : mieux vaut l'attendre. */
private fun attend(t: List<Mot>, i: Int, ctx: Contexte) = finProposition(t, i, ctx) == null

/** Le mot i ouvre sa proposition, ou suit un de ces mots. */
private fun ouvre(t: List<Mot>, i: Int, apres: Set<String>): Boolean {
    val p = precedent(t, i)
    return p == null || p.forme in apres || (p.forme == "et" && p.debutPhrase)
}

/** « POUR samedi c'est arrangé », « AVEC ton frère… » : ce nom est un complément, pas le sujet de ce qui suit. */
private fun apresPreposition(t: List<Mot>, i: Int): Boolean {
    var k = i - 1
    while (k >= 0 && !t[k + 1].debutProposition && ((t[k].forme in DETERMINANTS && t[k].forme !in CONTRACTES) || t[k].forme in JOURS || t[k].forme in setOf("demain", "hier", "aujourd'hui"))) k--
    return k >= 0 && !t[k + 1].debutProposition && (t[k].forme in PREPOSITIONS || t[k].forme in AUTRES_PREPOSITIONS || t[k].forme in CONTRACTES)
}
private val CONTRACTES = setOf("au", "aux", "du")
internal val AUTRES_PREPOSITIONS = setOf("depuis", "dans", "pendant", "après", "avant", "dès", "en", "jusqu'")

/** « enfant » n'est qu'un nom au singulier, « jours » qu'un nom au pluriel ; « avis » et « cure-dents » sont les deux. */
internal fun estNom(lex: Lexique, f: String, nombre: String): Boolean {
    val noms = lex.lectures(f).filter { it.cgram == "NOM" }
    if (f == "personne") return nombre == "s"
    return noms.isNotEmpty() && noms.all { it.nombre == nombre && (nombre == "s" || it.lemme != f) } && '-' !in f &&
        lex.part(f, "NOM") >= 0.75 && !lex.aCategorie(f, "NPR")
}

/** Le genre et le nombre d'un nom, quand toutes ses lectures s'accordent ; null dans le doute. */
private fun genreEtNombre(lex: Lexique, f: String): Pair<String, String>? {
    val noms = lex.lectures(f).filter { it.cgram == "NOM" }
    val genre = noms.map { it.genre }.filter { it.isNotEmpty() }.distinct().singleOrNull() ?: return null
    val nombre = noms.map { it.nombre }.distinct().singleOrNull()?.ifEmpty { null } ?: return null
    return if (lex.part(f, "NOM", "ADJ") < 0.8 || lex.aCategorie(f, "NPR") || f == "putain") null else genre to nombre // « ce putain de train »
}

// --- Avoir et être collés à un pronom -----------------------------------------------------------

private val ELIDES = mapOf("ma" to "m'", "mon" to "m'", "mes" to "m'", "ta" to "t'", "ton" to "t'", "tes" to "t'", "la" to "l'")
/** Collés au pronom : « je TAI vu », « tu MAS dit », « je LAI fait ». */
private val COLLES = mapOf("je tai" to "t'ai", "je tais" to "t'ai", "je lai" to "l'ai", "tu mas" to "m'as", "tu las" to "l'as", "tu tes" to "t'es", "il mas" to "m'a", "elle mas" to "m'a", "on mas" to "m'a")
private val AVANT_TU_ELIDE = setOf("mais", "si", "quand", "comme", "donc", "alors", "puis", "car", "pourquoi", "comment", "où", "ou")
private val VERBES_AVEC_ETRE = setOf(
    "aller", "venir", "revenir", "devenir", "partir", "repartir", "arriver", "rester", "tomber", "entrer", "rentrer", "sortir", "naître", "mourir", "retourner", "parvenir",
)

/** « vu », « dit » : un participe masculin, qui ne peut pas suivre « ma », « ta » ni « la ». */
private fun participeMasculin(lex: Lexique, f: String) =
    lex.lecturesVerbales(f).any { "par:pas" in it.tags && it.genre != "f" } && lex.lectures(f).none { it.cgram == "NOM" && it.genre != "m" }

/** « il MA dit », « TA pas compris », « ils MON vu », « je TES appelé », « on LA perdu » : un pronom élidé suivi d'« avoir ». */
private fun regleAuxiliaireColle(t: List<Mot>, i: Int, ctx: Contexte): Proposition? {
    val lex = ctx.lex
    val f = t[i].forme
    val p = precedent(t, i)
    val n = suivant(t, i) ?: return null
    COLLES["${p?.forme} $f"]?.let { choix ->
        val v = apresAdverbes(t, i)
        val suite = n.forme in NEGATIONS || (v != null && lex.estParticipePasse(t[v].forme)) || (f == "tes" && v != null && lexADJ(lex, t[v].forme))
        return if (suite) Proposition(i, choix, "avoir", "Ici c'est un verbe : « $choix »") else null
    }
    val elide = ELIDES[f] ?: return null
    val v = apresAdverbes(t, i)
    if (n.forme !in NEGATIONS && (v == null || !participeMasculin(lex, t[v].forme) || t[v].forme in setOf("foutu", "fichu", "sacré", "maudit"))) return null // « mon foutu téléphone »
    val sujet = p?.forme
    val avoir = when {
        f == "mon" || f == "ton" ->
            if (sujet == "ils" || sujet == "elles" || (p != null && p.forme !in SALUTATIONS && estNom(lex, p.forme, "p") && v != null && !lex.aCategorie(t[v].forme, "NOM"))) "ont" else null
        f == "mes" -> if (sujet == "tu") "as" else null
        f == "tes" -> if (sujet == "je") "ai" else null
        f == "la" -> {
            val (forme, personne) = when (sujet) { "je" -> "ai" to "1s"; "tu" -> "as" to "2s"; "il", "elle", "on", "qui", "ça" -> "a" to "3s"; else -> return null }
            // « elle la dit », « il la fait » : un présent, pas un participe.
            if (v == i + 1 && lex.saccordeAvec(t[v].forme, personne)) null else forme
        }
        sujet == "je" -> if (f == "ta") "ai" else null
        sujet == "tu" -> if (f == "ma") "as" else null
        sujet == "que" || sujet == "qu'" -> {
            // « ce que ta dit ton père », mais « ce que ta fait »
            if (f != "ta" || v == null || attend(t, v, ctx)) return null
            val s = suivant(t, v)
            if (s != null && (s.forme in DETERMINANTS || estPrenom(lex, s) || estSurtoutNom(lex, s.forme))) "a" else "as"
        }
        ouvre(t, i, AVANT_TU_ELIDE) -> if (f == "ta") "as" else null
        sujet in setOf("il", "elle", "on", "qui", "ça", "cela") || estPrenom(lex, p!!) || estNom(lex, p.forme, "s") -> "a"
        else -> null
    } ?: return null
    return Proposition(i, elide + avoir, "avoir", "Ici c'est le verbe avoir : « $elide$avoir »")
}

/** « J'EST mangé », « je T'ES dit », « je N'EST pas compris » : « ai » ; mais « je m'est trompé », « je n'est pas venu » : « suis ». */
private fun regleJai(t: List<Mot>, i: Int, ctx: Contexte): Proposition? {
    val lex = ctx.lex
    val f = t[i].forme
    val p = precedent(t, i) ?: return null
    val message = "Après « je », c'est « ai » ou « suis »"
    if (p.forme == "j'") {
        val ai = f == "es" || f == "est" || f == "et" || (f == "ait" && precedent(t, i - 1)?.forme !in RELATIFS)
        return if (ai) Proposition(i, "ai", "avoir", message) else null
    }
    val sujet = trouverSujet(t, i, lex)?.forme
    if (p.forme == "en" && sujet == "j'" && (f == "est" || f == "es")) {
        if (attend(t, i, ctx)) return null
        val suis = apresAdverbes(t, i)?.let { t[it].forme.startsWith("sûr") || t[it].forme.startsWith("sur") || t[it].forme in setOf("là", "certain", "certaine", "convaincu", "convaincue", "capable") } == true
        return Proposition(i, if (suis) "suis" else "ai", "avoir", message) // « j'en est marre »
    }
    if ((f != "es" && f != "est") || p.forme == "je" || (sujet != "je" && !(p.forme == "y" && sujet == "j'"))) return null
    if (p.forme == "m'") return Proposition(i - 1, "me suis", "avoir", message, j = i)
    val v = apresAdverbes(t, i) ?: return if (p.forme == "y" && !attend(t, i, ctx)) Proposition(i, "suis", "avoir", message) else null
    val participe = lex.estParticipePasse(t[v].forme)
    if (p.forme == "y" && (!participe || lex.lecturesVerbales(t[v].forme).any { it.lemme in VERBES_AVEC_ETRE })) return Proposition(i, "suis", "avoir", message)
    if (p.forme != "n'") return if (participe) Proposition(i, "ai", "avoir", message) else null
    val suis = if (participe) lex.lecturesVerbales(t[v].forme).any { it.lemme in VERBES_AVEC_ETRE } else lex.aCategorie(t[v].forme, "ADJ") && t[v].forme !in SANS_QUANTITE
    return if (suis) Proposition(i - 1, "ne suis", "avoir", message, j = i) else Proposition(i, "ai", "avoir", message)
}

/** « T'A raison », « T'EST où ? », « TES fatigué » : « tu » élidé, en tête de proposition ; « quelqu'un t'a vu » ne change pas. */
private fun regleTuElide(t: List<Mot>, i: Int, ctx: Contexte): Proposition? {
    val lex = ctx.lex
    val f = t[i].forme
    val message = "« t' » est ici le sujet « tu »"
    if (precedent(t, i)?.forme == "t'" && ouvre(t, i - 1, AVANT_TU_ELIDE) && precedent(t, i - 2)?.forme != "qui") {
        // « il t'a vu mais t'a pas reconnu » : le sujet est déjà dit
        if ((0 until i - 1).any { t[it].forme in setOf("il", "elle", "on", "qui") && t.subList(it + 1, i).none(Mot::debutPhrase) }) return null
        if (attend(t, i, ctx) || apresAdverbes(t, i)?.let { t[it].forme } in setOf("plu", "manqué", "suffi")) return null // « alors t'a plu le cadeau ? »
        // « comme t'a dit maman », « comment t'est venue cette idée ? » : le sujet suit
        if (precedent(t, i - 1)?.forme in setOf("comme", "comment")) {
            val v = apresAdverbes(t, i) ?: return null
            val s = suivant(t, v)
            if (attend(t, v, ctx) || (s != null && (DETERMINANTS[s.forme]?.second == "s" || estPrenom(lex, s) || estSurtoutNom(lex, s.forme)))) return null
        }
        val l = lex.lecturesVerbales(f).firstOrNull { it.lemme == "avoir" || it.lemme == "être" } ?: return null
        val tag = l.tags.firstOrNull { it.endsWith(":3s") } ?: return null
        val choix = lex.conjuguer(l.lemme, tag.dropLast(2) + "2s").firstOrNull()?.forme ?: return null
        return Proposition(i, choix, "accord", message)
    }
    if (f != "tes" || !ouvre(t, i, AVANT_TU_ELIDE)) return null
    val n = suivant(t, i) ?: return null
    if (n.forme == "ou" || n.forme == "la") {
        return if (finProposition(t, i + 1, ctx) == true) Proposition(i, if (n.forme == "ou") "t'es où" else "t'es là", "accord", message, j = i + 1) else null
    }
    if (n.forme in NEGATIONS || n.forme in setOf("où", "là", "qui", "chez")) return Proposition(i, "t'es", "accord", message)
    // « tes parti », « tes trop fatigué » ; mais « tes grand-mères », « tes petit frères »
    val v = apresAdverbes(t, i) ?: return null
    val lectures = lex.lectures(t[v].forme)
    val attribut = lex.part(t[v].forme, "NOM") < 0.3 && lectures.any { it.cgram == "ADJ" || "par:pas" in it.tags } && lectures.none { it.nombre == "p" }
    if (!attribut || attend(t, v, ctx) || suivant(t, v)?.let { lex.aCategorie(it.forme, "NOM", "ADJ") } == true) return null
    return Proposition(i, "t'es", "accord", message)
}

private val MOTS_D_ACCORD = setOf("ok", "oui", "non", "bon", "ben", "bah", "ah", "oh", "super", "parfait", "merci", "mdr", "désolé", "désolée")
private val AVANT_CEST = setOf("mais", "donc", "alors", "car", "que", "comme", "puis")
private val DEBUTS_D_ADVERBE = setOf("quand", "super", "hyper", "un", "petit", "de", "suite", "plutôt", "ensuite", "après")
private val SE_PASSER = setOf("passé", "passée", "déroulé", "déroulée", "arrangé", "calmé", "amélioré")
private val APRES_JE_SAIS = setOf("pas", "plus", "que", "qu'", "quoi", "où", "comment", "pourquoi", "si", "quand", "qui", "bien", "tout", "rien", "jamais")

/** « C'ES bon », « S'EST bon », « ça C'EST bien passé », « je C'EST pas » : « c'est », « s'est » ou « sais ». */
private fun regleCest(t: List<Mot>, i: Int, ctx: Contexte): Proposition? {
    val lex = ctx.lex
    val f = t[i].forme
    val p = precedent(t, i)
    val n = suivant(t, i)
    val message = "« c'est » (= cela est), « s'est » (verbe pronominal) ou « sais » (savoir)"
    if (p?.forme == "je" || p?.forme == "tu") {
        val fin = if ((f == "c'" || f == "s'") && n?.forme == "est") i + 1 else if (f == "ses" || f == "ces") i else return null
        val apres = suivant(t, fin) ?: return if (finProposition(t, fin, ctx) == true) Proposition(i, "sais", "sais/c'est", message, j = fin) else null
        return if (apres.forme in APRES_JE_SAIS) Proposition(i, "sais", "sais/c'est", message, j = fin) else null
    }
    if ((f == "sais" || f == "sait") && t[i].debutPhrase && n != null && lexADJ(lex, n.forme)) return Proposition(i, "c'est", "sais/c'est", message)
    if (p?.forme == "c'") return if (f == "es") Proposition(i, "est", "c'est", message) else if (f == "étais") Proposition(i, "était", "c'est", message) else null
    if (n == null || (n.forme != "est" && !(f == "s'" && n.forme in setOf("es", "était", "étais")))) return null
    val v = apresAdverbes(t, i + 1)?.let { k -> (k until t.size).takeWhile { !t[it].debutProposition }.firstOrNull { t[it].forme !in ADVERBES_INTERCALES && t[it].forme != "super" && t[it].forme != "hyper" } }
    val apresUnMot = p == null && !t[i].debutPhrase && t.getOrNull(i - 1)?.forme !in MOTS_D_ACCORD // « le chat, lui-même blessé, s'est enfui »
    if (f == "s'" && ouvre(t, i, AVANT_CEST) && !apresUnMot) {
        // « que s'est il passé », « mais s'est quand même excusé », « s'est super bien passé »
        val suite = t.subList(i + 2, t.size).takeWhile { !it.debutProposition }.take(5)
        val ouvert = finProposition(t, i + 1 + suite.size, ctx) == null
        if (ouvert && suite.isNotEmpty() && suite.last().forme.let { it in ADVERBES_INTERCALES || it in DEBUTS_D_ADVERBE || it.endsWith("ment") }) return null
        if (suite.firstOrNull()?.forme in setOf("il", "elle", "on", "t", "t'") || suite.any { it.forme in SE_PASSER || (p != null && lex.estFormeDeParticipe(it.forme)) }) return null
        // « s'est un peu énervé ce matin », « s'est tout de suite endormi »
        if (suite.dropWhile { it.forme in ADVERBES_INTERCALES || it.forme in DEBUTS_D_ADVERBE || it.forme.endsWith("ment") }.firstOrNull()?.let { lex.estFormeDeParticipe(it.forme) && it.forme !in setOf("parti", "fini", "mort") } == true) return null
        // « et s'est enfui », « ce que s'est dit Paul » ; mais « s'est parti ! »
        if (v == null && (ctx.enCours && !ctx.finFermee && t.last().fin >= t[i + 1].fin && t.subList(i + 1, t.size).none { it.debutProposition })) return null
        if (v != null && (lex.estParticipePasse(t[v].forme) || t[v].forme == "tu" || t[v].forme == "donc") && (p != null || t[v].forme !in setOf("parti", "fini", "mort"))) return null
        return Proposition(i, "c'", "c'est", message)
    }
    if (f == "c'" && (p?.forme == "elle" || p?.forme == "elles") && precedent(t, i - 1)?.forme !in PREPOSITIONS && v != null && lex.lectures(t[v].forme).any { it.lemme in PRONOMINAUX && ("par:pas" in it.tags || it.cgram == "ADJ") }) {
        return Proposition(i, "s'", "c'est", message) // « elle c'est trompée »
    }
    if (f == "c'" && p != null && v != null && t[v].forme in SE_PASSER && (p.forme in setOf("ça", "tout", "cela") || ((estNom(lex, p.forme, "s") || p.forme == "rdv") && !apresPreposition(t, i - 1) && !(t[v].forme.startsWith("passé") && v == i + 2)))) {
        // « le rdv c'est bien passé » ; mais « noël c'est passé », « la douleur c'est passé »
        return Proposition(i, "s'", "c'est", message)
    }
    return null
}

/** « grave », « vrai » : surtout un adjectif. */
private fun lexADJ(lex: Lexique, f: String) = lex.part(f, "ADJ") >= 0.5 && !lex.estVerbeConjugue(f)

/** « CES un problème », « SES à toi », « SES la vie » : aucun déterminant ne suit « ces » ni « ses ». */
private fun regleCesUn(t: List<Mot>, i: Int, ctx: Contexte): Proposition? {
    if (t[i].forme != "ces" && t[i].forme != "ses") return null
    val n = suivant(t, i) ?: return null
    // « ses pas » : les pas de quelqu'un ; « ses quelques amis »
    val article = n.forme in DETERMINANTS && n.forme != t[i].forme && n.forme != "quelques" &&
        !(n.forme == "un" && (attend(t, i + 1, ctx) || suivant(t, i + 1)?.forme in setOf("an", "mois"))) // « ses un an »
    val pas = n.forme == "pas" && precedent(t, i) == null && suivant(t, i + 1)?.let { it.forme in DETERMINANTS || lexADJ(ctx.lex, it.forme) } == true
    return if (article || n.forme == "à" || pas) Proposition(i, "c'est", "ces/c'est", "« c'est » (= cela est)") else null
}

// --- Pouvoir, devoir, peu et du -----------------------------------------------------------------

/** « je PEU pas », « ça PEU aller » → « peux », « peut » ; « un PEUT fatigué », « j'ai PEUT de temps » → « peu ». */
private fun reglePeu(t: List<Mot>, i: Int, ctx: Contexte): Proposition? {
    val lex = ctx.lex
    val f = t[i].forme
    val p = precedent(t, i) ?: return null
    val message = "« peux », « peut » : le verbe pouvoir ; « peu » : une petite quantité"
    if (f == "peu") {
        if (attend(t, i, ctx) || suivant(t, i)?.forme in setOf("de", "d'", "importe")) return null // « ça peu de gens le savent »
        val sujet = trouverSujet(t, i, lex)?.forme ?: p.forme.takeIf { it == "ça" && ouvre(t, i - 1, OUVRANTS) } ?: return null
        val verbe = when (sujet) { "je", "tu" -> "peux"; "il", "elle", "on", "ça" -> "peut"; "ils", "elles" -> "peuvent"; else -> return null }
        return Proposition(i, verbe, "peu/peut", message)
    }
    if (f != "peut" && f != "peux") return null
    val n = suivant(t, i)
    if (p.forme == "un") {
        if (precedent(t, i - 1)?.forme in setOf("l'", "chaque") || (n == null && attend(t, i, ctx))) return null
        var k = i + 1
        while (k < t.size && !t[k].debutProposition && (t[k].forme in CLITIQUES || t[k].forme in ADVERBES_INTERCALES)) k++
        if (k < t.size && !t[k].debutProposition && lex.estInfinitif(t[k].forme)) return null // « sur dix, un peut venir »
        return Proposition(i, "peu", "peu/peut", message)
    }
    val quantite = (p.forme in setOf("très", "trop", "si", "assez") && !attend(t, i, ctx) && n?.forme != "être" && n?.forme != "etre") || (auxiliaire(lex, p.forme) != null && (n?.forme == "de" || n?.forme == "d'"))
    return if (quantite) Proposition(i, "peu", "peu/peut", message) else null
}

/** « j'ai DU partir », « il a DU te le dire » : le verbe devoir ; mais « j'ai du pouvoir », « il y a du manger ». */
private fun regleDu(t: List<Mot>, i: Int, ctx: Contexte): Proposition? {
    val lex = ctx.lex
    if (t[i].forme != "du") return null
    var a = i - 1
    while (a >= 0 && !t[a + 1].debutProposition && t[a].forme in ADVERBES_INTERCALES) a--
    if (a < 0 || t[a + 1].debutProposition || auxiliaire(lex, t[a].forme) != "avoir") return null
    var k = i + 1
    while (k < t.size && !t[k].debutProposition && t[k].forme in CLITIQUES) k++
    val fini = finProposition(t, i, ctx) == true
    val verbe = k < t.size && !t[k].debutProposition && lex.estInfinitif(t[k].forme) &&
        (k > i + 1 || VOYELLE.containsMatchIn(t[k].forme) || !lex.aCategorie(t[k].forme, "NOM"))
    return if (fini || verbe) Proposition(i, "dû", "du/dû", "« dû » : le participe du verbe devoir") else null
}

// --- Ce, se, leur, mais, on ---------------------------------------------------------------------

private val APRES_MAIS = SUJETS.keys + setOf("non", "oui", "si", "c'", "ça", "pourquoi", "comment", "quand", "alors", "moi", "toi", "pour", "avec")
private val ETRE_FUTUR = setOf("sera", "serait", "seront", "seraient")

private val MASCULINS_EN_H = setOf("homme", "hôtel", "hôpital", "hiver", "horaire", "humour", "héritage", "habit", "hommage")
/** « cette auteur », « cette ingénieur » : l'usage hésite, on ne touche à rien. */
private val METIERS = setOf("aprèm", "aprem", "auteur", "ingénieur", "agent", "écrivain", "officier", "adjoint", "expert", "avocat", "après-midi", "interview")

/** « CETTE homme », « CET école », « CE endroit » : ce, cet, cette selon le nom. */
private fun demonstratif(t: List<Mot>, i: Int, lex: Lexique): Proposition? {
    val n = suivant(t, i) ?: return null
    if (!estNom(lex, n.forme, "s") && n.forme != "été" || n.forme in METIERS) return null
    val genre = if (n.forme == "été") "m" else genreEtNombre(lex, n.forme)?.first ?: return null
    val voyelle = n.forme in MASCULINS_EN_H || (!n.forme.startsWith("h") && VOYELLE.containsMatchIn(n.forme))
    val f = t[i].forme
    val choix = when {
        genre == "f" -> "cette"
        voyelle -> "cet"
        f == "cette" || n.forme.startsWith("h") -> return null // « cette Paul », « ce héros »
        else -> "ce"
    }
    if (f == choix || (f == "ce" && n.forme == "été")) return null // « ce été » n'existe pas, « c'a été » oui
    return Proposition(i, choix, "ce/cet", "Devant « ${n.texte} » : « $choix »")
}

/** « SE soir », « SE que tu veux », « SE n'est pas » → « ce » ; « il faut CE lever » → « se » ; « MES non » → « mais ». */
private fun reglePetitsMots(t: List<Mot>, i: Int, ctx: Contexte): Proposition? {
    val lex = ctx.lex
    val p = precedent(t, i)
    if (t[i].debutPhrase) MOTS_SEULS[t[i].forme]?.let { return Proposition(i, it, "orthographe", "En tête de phrase : « $it »") }
    if (t[i].forme == "fou" && p?.forme == "en") {
        val fout = when (trouverSujet(t, i, lex)?.forme) { "je", "tu" -> "fous"; "il", "elle", "on" -> "fout"; else -> return null }
        return Proposition(i, fout, "accord", "Le verbe : « $fout »")
    }
    val n = suivant(t, i) ?: return null
    when (t[i].forme) {
        "contant", "contante", "contants", "contantes" -> if (auxiliaire(lex, t[(i - 1 downTo 0).firstOrNull { t[it].forme !in SAUTS_APRES_ETRE } ?: return null].forme) == "être") {
            return Proposition(i, t[i].forme.replaceFirst("contan", "conten"), "orthographe", "« content » (heureux)")
        }
        "ce", "cet", "cette" -> demonstratif(t, i, lex)?.let { return it }
        "sont" -> if (p == null && estNom(lex, n.forme, "s") && lex.lectures(n.forme).any { it.cgram == "NOM" && it.genre == "m" }) {
            return Proposition(i, "son", "accord", "« son » (le sien) ; « sont » est le verbe être") // « sont père est là »
        }
        "est" -> if ((p?.forme == "moi" || p?.forme == "toi") && n.forme in TONIQUES) return Proposition(i, "et", "et/est", "« et » relie deux personnes")
        "et" -> if (p?.forme == "tu" && precedent(t, i - 1).let { it == null || it.forme in OUVRANTS }) return Proposition(i, "es", "et/est", "Après « tu », le verbe être : « es »")
    }
    when (t[i].forme) {
        "se" -> {
            val message = "« ce » (ceci) ; « se » accompagne un verbe"
            val attribut = apresAdverbes(t, i + 1)
            val ce = n.forme in setOf("que", "qu'", "qui", "dont", "ne", "n'") ||
                (n.forme == "sont" && p == null && suivant(t, i + 1)?.forme in DETERMINANTS) ||
                (n.forme in ETRE_FUTUR && ouvre(t, i, OUVRANTS) && attribut != null && !lex.estParticipePasse(t[attribut].forme))
            if (ce) return Proposition(i, "ce", "ce/se", message)
            if (p != null && (p.forme in SUJETS || p.forme == "qui" || p.forme == "ça" || p.forme == "ne")) return null // « on se rappel demain »
            val masculin = lex.lectures(n.forme).filter { it.cgram == "NOM" }.let { l -> l.isNotEmpty() && l.all { it.genre == "m" && it.nombre != "p" } }
            if (p != null && estNom(lex, p.forme, "p")) return null // « les enfants se régal »
            if (!masculin || lex.part(n.forme, "NOM") < 0.8 || lex.estVerbeConjugue(n.forme) || lex.estInfinitif(n.forme)) return null
            return Proposition(i, if (VOYELLE.containsMatchIn(n.forme)) "cet" else "ce", "ce/se", message)
        }
        "ce", "c'" -> {
            if (p == null || !lex.estInfinitif(n.forme)) return null
            val message = "Devant l'infinitif, c'est le pronom « se »"
            if (t[i].forme == "c'") return Proposition(i, "s'", "ce/se", message)
            val lemmes = lex.lecturesVerbales(partieVerbale(lex, p.forme)).map { it.lemme }
            val nom = lex.aCategorie(n.forme, "NOM")
            val verbe = lemmes.any { it in MODAUX && ((it != "vouloir" && it != "devoir") || !nom) } && precedent(t, i - 1)?.forme !in DETERMINANTS
            val preposition = p.forme in setOf("à", "de", "sans", "pour") && !nom && !(p.forme == "pour" && n.forme == "faire")
            return if (verbe || preposition) Proposition(i, "se", "ce/se", message) else null
        }
        "leurs" -> {
            val verbe = lex.estVerbeConjugue(n.forme) || lex.estInfinitif(n.forme)
            val pronom = n.forme == "y" || n.forme == "en" || (verbe && lex.part(n.forme, "VER", "AUX") >= 0.9 && lex.lectures(n.forme).none { it.cgram == "NOM" && it.nombre == "p" }) ||
                (verbe && p != null && (p.forme in SUJETS || p.forme == "ne") && !lex.lectures(n.forme).any { it.nombre == "p" })
            return if (pronom) Proposition(i, "leur", "leur/leurs", "Devant un verbe, « leur » ne prend pas de « s »") else null
        }
        "leur" -> return if (estNom(lex, n.forme, "p") && n.forme !in SALUTATIONS && // « fais leur bisous »
             !lex.estVerbeConjugue(n.forme)) Proposition(i, "leurs", "leur/leurs", "Devant un nom au pluriel : « leurs »") else null
        "mes" -> return if (n.forme in APRES_MAIS && !(n.forme == "si" && suivant(t, i + 1)?.forme.let { it !in SUJETS && it !in setOf("c'", "ça", "t'", "jamais", "besoin") })) // « mes si beaux souvenirs »
             Proposition(i, "mais", "mes/mais", "« mais » oppose ; « mes » : les miens") else null
        "mai" -> return if (p == null && n.forme in setOf("je", "j'", "c'", "non", "oui", "pas", "tu", "il", "elle", "on")) Proposition(i, "mais", "mes/mais", "« mais » oppose") else null
        "ont" -> {
            if (!t[i].debutPhrase) return null
            val v = if (n.forme in CLITIQUES) suivant(t, i + 1) ?: return null else n
            if (attend(t, i + 1, ctx) || v.forme in SANS_QUANTITE || (n === v && suivant(t, i + 1)?.forme in setOf("de", "d'"))) return null // « ont hâte de vous voir »
            val sujet = lex.saccordeAvec(v.forme, "3s") && !(n === v && lex.estParticipePasse(v.forme) && v.forme != "fait" && v.forme != "dit")
            return if (sujet) Proposition(i, "on", "on/ont", "« on » (nous) ; « ont » : le verbe avoir") else null
        }
        "ni" -> return if (lex.lecturesVerbales(n.forme).any { it.lemme == "avoir" } && (p == null || p.forme in SUJETS || p.forme in OUVRANTS)) {
            Proposition(i, "n'y", "ni/n'y", "« il n'y a »")
        } else null
        "des" -> {
            val des = n.forme in APRES_DES || (DETERMINANTS[n.forme]?.second == "s" && n.forme !in setOf("un", "une", "au", "du", "chaque") && suivant(t, i + 1) != null)
            return if (des) Proposition(i, "dès", "des/dès", "« dès » (à partir de) prend un accent") else null
        }
        "quelque" -> return if (estNom(lex, n.forme, "p")) Proposition(i, "quelques", "nombre", "Devant un nom au pluriel : « quelques »") else null
        "entrain" -> return if ((n.forme == "de" || n.forme == "d'") && p?.forme !in setOf("l'", "d'", "son", "ton", "mon", "leur", "cet", "avec")) Proposition(i, "en train", "locution", "Locution : « en train de »") else null
    }
    return null
}

/** « Désoler pour hier », « Bonjours à tous » : ces formes existent, mais pas en tête de phrase. */
private val MOTS_SEULS = mapOf("désoler" to "désolé", "bonjours" to "bonjour", "félicitation" to "félicitations")
private val JOURS = setOf("lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi", "dimanche")
private val APRES_DES = JOURS + setOf("demain", "maintenant", "aujourd'hui", "midi", "lors")

// --- Quel, quelle, qu'elle ; quand, quant -------------------------------------------------------

private val ETRE_3 = setOf("est", "sont", "était", "étaient", "sera", "seront", "serait", "seraient")
private val APRES_QUELLE = setOf("être", "pouvoir", "devoir", "sembler", "paraître") // « quelle peut être la cause ? »

private fun regleQuel(t: List<Mot>, i: Int, ctx: Contexte): Proposition? {
    val lex = ctx.lex
    val f = t[i].forme
    val p = precedent(t, i)
    val n = suivant(t, i) ?: return null
    if (f == "quant") return if (n.forme !in setOf("à", "a", "au", "aux")) Proposition(i, "quand", "quand/quant", "« quand » : à quel moment") else null
    if (f == "quand" && (n.forme == "à" || n.forme == "a")) {
        val moi = suivant(t, i + 1)?.forme in setOf("moi", "toi", "lui", "elle", "nous", "vous", "eux", "elles")
        return if (moi && (p == null || p.forme == "et" || p.forme == "mais")) Proposition(i, "quant", "quand/quant", "« quant à » : en ce qui concerne") else null
    }
    if (f == "qu'" && n.forme == "elle") {
        // « qu'elle heure est-il », « qu'elle belle journée »
        val nom = suivant(t, i + 1) ?: return null
        if (lex.estVerbeConjugue(nom.forme) || nom.forme in CLITIQUES || nom.forme in ADVERBES_INTERCALES || nom.forme == "seule") return null
        if ((0 until i).any { t[it].forme in setOf("plus", "moins", "aussi", "autant", "mieux", "pire") }) return null // « plus douée qu'elle question cuisine »
        return if (genreEtNombre(lex, nom.forme) == ("f" to "s")) Proposition(i, "quelle", "quel", "Devant un nom : « quelle »", j = i + 1) else null
    }
    if (f !in QUEL || p?.forme == "tel" || p?.forme == "telle" || n.forme == "son") return null
    if (n.forme in ETRE_3 && f in QUEL) {
        // « quel est la réponse », « quel sont les horaires » ; « quelle est la meilleure solution » attend son nom
        val article = suivant(t, i + 1)?.takeIf { it.forme in DETERMINANTS }
        var k = i + 3
        while (article != null && k < t.size && !t[k].debutProposition && lex.part(t[k].forme, "ADJ") > 0.5) k++
        val nom = t.getOrNull(k)?.takeIf { article != null && !it.debutProposition }
        if (nom != null) {
            val (genre, nombre) = genreEtNombre(lex, nom.forme) ?: return null
            val (genreArticle, nombreArticle) = DETERMINANTS.getValue(article!!.forme)
            if (nombre != nombreArticle || lex.saccordeAvec(n.forme, "3p") != (nombre == "p") || genreArticle !in setOf("", genre) || (genre == "m" && (article.forme == "l'" || nom.forme in METIERS) && f.startsWith("quelle"))) return null
            val choix = (if (genre == "f") "quelle" else "quel") + if (nombre == "p") "s" else ""
            return if (choix == f) null else Proposition(i, choix, "quel", "« $choix » s'accorde avec « ${nom.texte} »")
        }
    }
    if (f == "quelle" && p != null && p.forme !in setOf("mais", "et", "oh", "ah")) {
        val verbes = lex.lecturesVerbales(n.forme).map { it.lemme }
        val message = "« qu'elle » (que + elle) ; « quelle » accompagne un nom"
        if (n.forme in CLITIQUES && n.forme != "en" && n.forme != "y") return Proposition(i, "qu'elle", "quel", message)
        if (lex.estVerbeConjugue(n.forme) && lex.part(n.forme, "VER", "AUX") >= 0.9 && verbes.none { it in APRES_QUELLE }) {
            // « quelle a été sa réaction », « quelle va être la suite »
            if ("avoir" in verbes || "aller" in verbes) if (attend(t, i + 1, ctx)) return null
            return if (suivant(t, i + 1)?.forme in setOf("été", "être")) null else Proposition(i, "qu'elle", "quel", message)
        }
        if ("être" in verbes) {
            // « je crois quelle est malade », mais « je sais quelle est la réponse »
            val a = apresAdverbes(t, i + 1) ?: return null
            val attribut = t[a].forme !in DETERMINANTS && lex.part(t[a].forme, "ADJ", "VER") >= 0.5 && lex.lectures(t[a].forme).none { it.genre == "m" && it.cgram == "NOM" }
            return if (attribut && lex.lectures(t[a].forme).any { it.cgram == "ADJ" || "par:pas" in it.tags }) Proposition(i, "qu'elle", "quel", message) else null
        }
    }
    // « quelle belle journée », « quel impayable numéro » : c'est le nom qui compte
    var k = i + 1
    while (k < t.size && !(k > i + 1 && t[k].debutProposition) && lex.part(t[k].forme, "ADJ") > 0.5 && !lex.aCategorie(t[k].forme, "VER")) k++
    val nom = t.getOrNull(k)?.takeIf { k == i + 1 || !it.debutProposition } ?: return null
    if (!lex.aCategorie(nom.forme, "NOM") || (k > i + 1 && lex.part(nom.forme, "NOM") < 0.9 && attend(t, k, ctx))) return null
    if (suivant(t, k)?.let { !lex.contient(it.forme) || estNom(lex, it.forme, "s") } == true) return null // « quelle drag queen »
    if (k > i + 1 && lex.lectures(t[k - 1].forme).any { it.cgram == "NOM" && it.genre == if (f.startsWith("quelle")) "f" else "m" }) return null // « quelle bonne nouvelle papa »
    val (genre, nombre) = genreEtNombre(lex, nom.forme) ?: return null
    if ((f.startsWith("quelle")) == (genre == "f")) return null
    val choix = if (genre == "f") "quelle" else "quel"
    return Proposition(i, if (nombre == "p") choix + "s" else choix, "quel", "« $choix » s'accorde avec « ${nom.texte} »")
}

/** « QUELQUE soit le prix », « QUEL que soit l'heure » → « quel que soit », accordé avec le nom qui suit. */
private fun regleQuelQueSoit(t: List<Mot>, i: Int, ctx: Contexte): Proposition? {
    val f = t[i].forme
    var k = i + 1
    if (f in QUEL && suivant(t, i)?.forme == "que") k++ else if (f != "quelque" && f != "quelques") return null
    val soit = t.getOrNull(k)?.takeIf { !it.debutProposition && (it.forme == "soit" || it.forme == "soient") } ?: return null
    // « la » suffit à dire le genre ; « l' » et « les » attendent leur nom
    val article = suivant(t, k)?.let { DETERMINANTS[it.forme] }
    val sur = article?.takeIf { it.first.isNotEmpty() && it.second.isNotEmpty() }
    if (attend(t, k, ctx) || (sur == null && attend(t, k + 1, ctx))) return null
    val nom = sur ?: article?.let { suivant(t, k + 1) }?.let { genreEtNombre(ctx.lex, it.forme) }
    val quel = if (nom == null) (if (f in QUEL) return null else "quel") else (if (nom.first == "f") "quelle" else "quel") + (if (nom.second == "p") "s" else "")
    val choix = "$quel que ${if (nom?.second == "p") "soient" else soit.forme}"
    return if (f == quel && k == i + 2) null else Proposition(i, choix, "quel", "« $choix » : en trois mots", j = k)
}

/** « BONNE anniversaire », « BON journée », « BONNE vacances » : les vœux, là où un « bon » mal accordé se voit le plus. */
private fun regleVoeux(t: List<Mot>, i: Int, ctx: Contexte): Proposition? {
    val formes = when (t[i].forme) {
        "bon", "bonne", "bons", "bonnes" -> listOf("bon", "bonne", "bons", "bonnes")
        "joyeux", "joyeuse", "joyeuses" -> listOf("joyeux", "joyeuse", "joyeux", "joyeuses")
        else -> return null
    }
    val n = suivant(t, i) ?: return null
    if (precedent(t, i)?.let { it.forme in MOTS_D_ACCORD || auxiliaire(ctx.lex, it.forme) != null } == true) return null // « c'est bon vacances réservées »
    if (t[i].forme in setOf("bonnes", "joyeuses") && n.forme == "fête") return Proposition(i + 1, "fêtes", "accord", "Au pluriel : « fêtes »")
    if (t[i].forme == "bon" && suivant(t, i + 1)?.let { ctx.lex.estParticipePasse(it.forme) } == true) return null // « bon, semaine chargée »
    val choix = formes[SOUHAITS[n.forme] ?: return null]
    if (choix == t[i].forme || (n.forme == "semaine" && attend(t, i + 1, ctx)) || suivant(t, i + 1)?.forme in setOf("prochaine", "dernière", "et")) return null // « bon, semaine prochaine on se voit »
    return Proposition(i, choix, "accord", "S'accorde avec « ${n.texte} » : « $choix »")
}

/** Le rang de la forme à employer : masculin, féminin, puis les deux pluriels. */
private val SOUHAITS = listOf(
    "anniversaire appétit week-end weekend courage noël retour voyage séjour rétablissement réveillon ramadan",
    "journée soirée nuit année fête chance continuation route rentrée semaine matinée santé",
    "", "vacances fêtes pâques",
).flatMapIndexed { rang, noms -> noms.split(' ').map { it to rang } }.toMap()

// --- Tout, tous, toute, toutes ------------------------------------------------------------------

private val DETERMINANTS_APRES_TOUT = setOf("le", "la", "les", "l'", "mon", "ma", "mes", "ton", "ta", "tes", "son", "sa", "ses", "ce", "cet", "cette", "ces", "notre", "nos", "votre", "vos", "leur", "leurs")
private val NOMBRES = setOf("deux", "trois", "quatre", "cinq", "six", "sept", "huit", "neuf", "dix", "onze", "douze", "quinze", "vingt", "trente", "quarante", "cinquante", "soixante", "cent", "mille")
/** « ils ont tous la grippe », « ils aiment tous les frites » : seules les durées et « le monde » se rattachent sûrement à « tout ». */
private val DUREES = setOf(
    "jour", "jours", "soir", "soirs", "matin", "matins", "midis", "nuit", "nuits", "semaine", "semaines", "journée", "soirée", "matinée", "mois", "an", "ans", "année", "années", "heures",
    "minutes", "week-end", "week-ends", "fois", "temps", "monde", "après-midi", "vacances",
)

private val PERSONNES = setOf("filles", "gars", "amis", "amies", "copains", "copines", "enfants", "loulous", "parents", "potes", "mecs", "garçons", "chérie", "chéri", "cousins", "cousines", "belle", "beau", "puce")
private val REPERES = setOf("prochain", "prochaine", "dernier", "dernière", "suivant", "suivante", "même", "seule", "autre")
/** « je te dis TOUT », « on a TOUT fini » : « tout » y est l'objet du verbe, pas le début de « toute la soirée ». */
private val AVEC_TOUT = setOf("dire", "expliquer", "raconter", "finir", "régler", "payer", "savoir", "vouloir", "voir", "prendre", "donner", "envoyer", "préparer", "ranger", "recevoir", "mériter", "terminer", "changer", "gérer", "organiser", "rendre", "laisser", "nettoyer")

/** « ON se voit TOUS ce soir », « je VOUS attends TOUS » : plusieurs personnes sont déjà là avant « tous ». */
private fun plusieursAvant(t: List<Mot>, i: Int, lex: Lexique): Boolean =
    (i - 1 downTo 0).takeWhile { !t[it + 1].debutProposition }.any { k ->
        val f = t[k].forme
        f in setOf("on", "nous", "vous", "ils", "elles", "les", "eux", "leur") || DETERMINANTS[f]?.second == "p" ||
            (lex.part(f, "VER", "AUX") >= 0.5 && listOf("1p", "2p", "3p").any { lex.saccordeAvec(f, it) })
    }

private val PRONOM_PLURIEL_LIE = Regex("-(ils|elles|nous|vous)$")

/** « TOUT les jours » → « tous », « TOUS le monde » → « tout », « TOUTE les semaines » → « toutes ». */
private fun regleTout(t: List<Mot>, i: Int, ctx: Contexte): Proposition? {
    val lex = ctx.lex
    val f = t[i].forme
    if (f !in setOf("tout", "tous", "toute", "toutes")) return null
    val d = suivant(t, i) ?: return null
    val p = precedent(t, i)
    val message = "« tout » s'accorde avec ce qui suit"
    val sujetPluriel = p != null && (PRONOM_PLURIEL_LIE.containsMatchIn(p.forme) || listOf("1p", "2p", "3p").any { lex.saccordeAvec(p.forme, it) }) // « ils savent tous ce qu'ils veulent »
    if (f == "tous" && !sujetPluriel && (d.forme == "ça" || d.forme == "cela" || (d.forme == "ce" && suivant(t, i + 1)?.forme in RELATIFS))) {
        // « on fait tous ça », « bonjour à tous ça va ? », « je vous aime tous ça fait plaisir »
        val quiSontTous = p?.forme == "à" || p?.forme in setOf("nous", "vous", "eux", "elles", "ils", "les") || p != null && (trouverSujet(t, i - 1, lex)?.forme == "on" || precedent(t, i - 1)?.forme in setOf("nous", "vous", "les"))
        return if (quiSontTous) null else Proposition(i, "tout", "tout", message)
    }
    if (d.forme !in DETERMINANTS_APRES_TOUT || p?.forme in setOf("du", "le", "au", "voilà", "avant", "après", "malgré", "comme", "pas")) return null
    val n = suivant(t, i + 1) ?: return null
    if (p?.forme == "en" && n.forme != "cas") return null // « en tout les travaux ont coûté 3000 euros »
    val pluriel = DETERMINANTS.getValue(d.forme).second == "p"
    if (pluriel && n.forme in NOMBRES) return if (f == "tout") Proposition(i, "tous", "tout", message) else null
    // « tout les petits matins », « tout les autres jours »
    var k = i + 2
    while (k < t.size && !t[k].debutProposition && lex.part(t[k].forme, "ADJ") > 0.5 && !lex.aCategorie(t[k].forme, "VER")) k++
    if (k >= t.size || t[k].debutProposition) k--
    val nom = t[k].forme
    val duree = nom in DUREES
    if (!pluriel && nom != "monde") {
        // « merci à tous la soirée était top », « souviens-toi de tout la semaine prochaine », « tu mérites tout ma chérie »
        if (p?.forme in PREPOSITIONS || p?.forme == "en" || nom == "fois" || nom in PERSONNES) return null
        if (f == "tout" && nom in setOf("semaine", "année") && attend(t, k, ctx)) return null
        if (listOf(t.getOrNull(k + 1)?.takeIf { !it.debutProposition }, t[k - 1]).any { it != null && it.forme in REPERES }) return null // « je t'explique tout la semaine prochaine »
        if (f == "tout" && p != null && lex.lecturesVerbales(p.forme).any { it.lemme in AVEC_TOUT }) return null // « on se dit tout cette semaine »
        if (f == "tout" && p != null && auxiliaire(lex, p.forme) == "être" && precedent(t, i - 1)?.forme in setOf("c'", "ce")) return null // « c'est tout la semaine prochaine »
        if ((f == "tous" || f == "toutes") && plusieursAvant(t, i, lex) && (nom != "temps" || p?.let { x -> lex.lecturesVerbales(x.forme).any { it.lemme == "avoir" || it.lemme == "prendre" } } == true)) return null // « on se voit tous ce soir »
    }
    if (nom in PERSONNES && p != null && (p.forme == "pour" || lex.lecturesVerbales(p.forme).any { it.lemme in AVEC_TOUT })) return null // « merci pour tout les filles »
    if (!duree && (f == "tous" || f == "toutes" || (p != null && auxiliaire(lex, p.forme) == "être" && precedent(t, i - 1)?.forme in setOf("c'", "ce", "ça")))) return null // « c'est tout les filles »
    if (f == "tous" && nom != "monde" && p != null && (auxiliaire(lex, p.forme) == "avoir" || (sujetPluriel && !pluriel))) return null // « on a tous le temps »
    val noms = lex.lectures(nom).filter { it.cgram == "NOM" }
    if (noms.isEmpty() || lex.part(nom, "NOM") < 0.5 || lex.estVerbeConjugue(nom) && lex.part(nom, "NOM") < 0.8) return null
    val genre = noms.map { it.genre }.filter { it.isNotEmpty() }.distinct().singleOrNull() ?: return null
    if (noms.any { it.nombre == if (pluriel) "s" else "p" }) return null
    val choix = if (pluriel) if (genre == "f") "toutes" else "tous" else if (genre == "f") "toute" else "tout"
    return if (choix == f) null else Proposition(i, choix, "tout", message)
}

// --- Pluriel et singulier des noms --------------------------------------------------------------

private val DETERMINANTS_PLURIELS = PLURIELS + setOf("quelques", "plusieurs", "aux")
private val DETERMINANTS_SINGULIERS = setOf("un", "une", "chaque", "aucun", "aucune", "mon", "ma", "ton", "ta", "son", "sa", "cette", "notre", "votre")
/** Après un nombre en chiffres, seules les quantités s'accordent : « 12 rue Pasteur », « le 2 mai » ne changent pas. */
private val UNITES = setOf(
    "minute", "heure", "jour", "semaine", "année", "an", "seconde", "euro", "personne", "litre", "mètre", "kilo", "kilomètre", "gramme", "degré", "point", "page", "photo", "message",
    "enfant", "sac", "bouteille", "siècle", "mot", "but", "pièce", "couche", "biberon", "tour", "invité",
)
/** « ces maman », « ses vendredi » : « c'est maman », peut-être. */
internal val SANS_ARTICLE = JOURS + setOf("maman", "papa", "mamie", "papi", "papy", "tata", "tonton", "noël", "dommage")

/** « pause 10 MINUTE » : une mesure, même après un nom. */
private val MESURES = setOf("minute", "heure", "seconde", "euro", "litre", "mètre", "kilo", "kilomètre", "gramme", "degré")
private val PREMIERS_ELEMENTS = setOf("micro", "porte", "garde", "casse", "passe", "tire", "lave", "essuie", "ouvre", "coupe", "cache", "pare", "grille", "sèche", "monte", "chauffe", "lance", "brise", "cure", "auto", "chasse", "bouche", "gratte", "vide", "abat")
private val EN_COUPLE = setOf(
    "date", "père", "mère", "oncle", "tante", "numéro", "adresse", "taille", "pointure", "âge", "poids", "frère", "sœur", "soeur", "neveu", "nièce", "cousin", "cousine", "parrain", "marraine", "marque", "modèle",
)
private val PROCHES = setOf("maman", "papa", "bébé", "mamie", "papi", "papy", "mamy", "tata", "tonton", "chéri", "chérie", "frère", "frérot", "sœurette", "loulou", "chouchou", "doudou", "patron", "chef", "poulette", "cocotte", "champion")
private val FACE_A_FACE = setOf("face", "tête", "bouche", "corps", "dos")
private val INVARIABLES_AU_PLURIEL = setOf("nom", "prénom", "spaghetti", "ravioli", "confetti", "graffiti", "paparazzi", "gnocchi", "macaroni", "cannelloni", "tortellini", "pourcent") // « vos nom et prénom »
private val SANS_QUANTITE = setOf("froid", "chaud", "hâte", "sommeil", "mal", "marre", "peur", "raison", "tort", "faim", "soif", "envie", "besoin", "honte")

private fun auPluriel(lex: Lexique, f: String): String? =
    listOf(f + "s", f + "x", f.removeSuffix("al") + "aux", f.removeSuffix("ail") + "aux").firstOrNull { c ->
        lex.lectures(c).any { it.cgram == "NOM" && it.nombre != "s" && it.lemme == f }
    }

/** « les ENFANT », « deux SEMAINE », « 10 MINUTE » → pluriel ; « un AMIS », « chaque JOURS », « aucun SOUCIS » → singulier. */
private fun regleNombre(t: List<Mot>, i: Int, ctx: Contexte): Proposition? {
    val lex = ctx.lex
    val f = t[i].forme
    val p = precedent(t, i) ?: return null
    if (casse(t[i].texte) != Casse.MINUSCULES) return null
    val avantP = precedent(t, i - 1)
    // « laisse les maman », « prends en deux bébé » : on s'adresse à quelqu'un
    if (f in PROCHES && avantP != null && (avantP.forme == "en" || (p.forme == "les" && lex.lecturesVerbales(avantP.forme).any { l -> l.tags.any { it.startsWith("imp") } }))) return null
    // « exercice 3 page 45 », « lundi 6 point d'équipe », « le 11 jour férié » : un numéro ou une date, pas une quantité
    val numero = avantP != null && f !in MESURES && (avantP.forme == "le" || avantP.forme in JOURS || estSurtoutNom(lex, avantP.forme))
    val n1 = suivant(t, i)
    val chiffre = n1?.forme?.all(Char::isDigit) == true
    if (p.forme.all(Char::isDigit)) {
        if (f == "page" && (attend(t, i, ctx) || chiffre)) return null // « exercice 4 page 12 »
        if (f == "heure" && avantP?.forme.let { it == "le" || it in JOURS }) return null // « le 5 heure à confirmer »
        if (p.forme.length == 4 && p.forme.startsWith("20") && avantP?.forme.let { it == null || it in PREPOSITIONS || it in AUTRES_PREPOSITIONS }) return null // « en 2020 année du covid »
    }
    if (f == "personne" && (attend(t, i, ctx) || n1?.forme == "ne" || n1?.forme == "n'")) return null // « sur dix personne n'a répondu »
    if (f in JOURS && avantP?.forme != "tous" && (t.getOrNull(i + 1).let { it == null || it.forme in JOURS } || chiffre || n1?.forme == "et" || n1?.forme == "ou")) return null // « les lundi et mardi », « les jeudi 12 »
    if (f in FACE_A_FACE && (attend(t, i, ctx) || n1?.forme == "à")) return null // « des tête à tête »
    val quantite = p.forme.all(Char::isDigit) && (p.forme.toLongOrNull() ?: 0) >= 2 && f in UNITES && !numero
    if (quantite || p.forme in DETERMINANTS_PLURIELS || p.forme in NOMBRES) {
        if (!estNom(lex, f, "s") || f in INVARIABLES_AU_PLURIEL || ((p.forme == "ces" || p.forme == "ses" || p.forme in NOMBRES) && f in SANS_ARTICLE)) return null
        if (p.forme in NOMBRES && avantP?.forme == "les" && precedent(t, i - 2)?.forme in setOf("tous", "toutes") && f !in setOf("jour", "semaine", "heure", "minute", "an", "année")) return null // « tous les deux bébé »
        if (p.forme == "neuf" && f !in UNITES || p.forme in NOMBRES && avantP?.forme in NOMBRES) return null // « quoi de neuf docteur », « un deux trois soleil »
        if (f in PREMIERS_ELEMENTS && (attend(t, i, ctx) || suivant(t, i)?.let { lex.aCategorie(it.forme, "NOM") } == true)) return null // « les micro ondes »
        if (f in EN_COUPLE && p.forme in setOf("mes", "tes", "ses", "nos", "vos", "leurs", "les") && (attend(t, i, ctx) || suivant(t, i)?.forme == "et")) return null // « mes père et mère »
        if (p.forme == "les" && f.endsWith("er") && avantP != null && (avantP.forme in setOf("pour", "de", "à", "sans") || lex.lecturesVerbales(avantP.forme).any { it.lemme in MODAUX })) return null // « je vais les scanner »
        if (p.forme == "les" && lex.estVerbeConjugue(f)) return null // « je ne les tartine pas »
        if (p.forme in NOMBRES && (f in SANS_QUANTITE || precedent(t, i - 1)?.forme in setOf("tous", "toutes", "tout", "nous", "vous", "eux"))) return null // « tous les deux peur »
        val n = suivant(t, i)
        if (n != null && (!lex.contient(n.forme) || estNom(lex, n.forme, "p"))) return null // « des freak shows »
        if ((n?.forme == "et" || n?.forme == "ou") && suivant(t, i + 1)?.let { estNom(lex, it.forme, "s") } == true) return null // « mes oncle et tante »
        val pluriel = auPluriel(lex, f) ?: return null
        return Proposition(i, pluriel, "nombre", "Après « ${p.texte} », le nom est au pluriel : « $pluriel »")
    }
    if (p.forme !in DETERMINANTS_SINGULIERS || !estNom(lex, f, "p")) return null
    val avant = precedent(t, i - 1)?.forme
    if (avant == "et" || avant == "ils" || avant == "elles" || avant in NOMBRES || (avant != null && estNom(lex, avant, "p"))) return null // « vingt et un jours », « ils son amis »
    val singulier = lex.lectures(f).first { it.cgram == "NOM" }.lemme
    if (!estNom(lex, singulier, "s") || lex.frequence(singulier) < lex.frequence(f) * 0.3) return null // « mon parents » → « mes parents » ?
    return Proposition(i, singulier, "nombre", "Après « ${p.texte} », le nom est au singulier : « $singulier »")
}

// --- Accord du participe et de l'adjectif après « être » ----------------------------------------

internal val PRONOMINAUX = setOf("tromper", "endormir", "endormi", "lever", "coucher", "réveiller", "énerver", "fâcher", "marier", "inscrire", "asseoir", "enfuir", "évanouir")
private val COULEURS = setOf("blond", "châtain", "gris", "noir", "blanc", "bleu", "vert", "rouge", "jaune", "rose", "violet", "brun", "beige")
private val NUANCES = setOf("et", "foncé", "clair", "pâle", "vif", "marine", "pastel", "cassé", "nacré", "métallisé", "ciel", "roi", "turquoise", "crème", "anthracite", "doré", "argenté", "fluo", "cendré", "vénitien", "platine")
private val INVARIABLES = setOf("promis", "pareil", "grave", "direct", "fort", "net", "juste", "sympa", "cool", "super", "con", "marron", "orange", "bien", "mal", "ok", "tout", "tous", "toute", "toutes", "même", "bon marché")
private val SAUTS_APRES_ETRE = ADVERBES_INTERCALES + setOf("tous", "toutes", "si", "moins", "super", "hyper", "donc")
private val FEMININS = listOf(
    "" to "e", "" to "ne", "" to "le", "" to "te", "eux" to "euse", "if" to "ive", "er" to "ère", "eau" to "elle", "eur" to "euse", "eur" to "rice", "c" to "che", "c" to "que", "et" to "ète",
    "ou" to "olle", "oux" to "ouse", "aux" to "ausse", "ais" to "aîche", "g" to "gue", "in" to "igne", "s" to "sse",
)

/** La forme de ce mot au genre et au nombre voulus : « parti » → « partie », « content » → « contente », « heureux » → « heureuse ». */
private fun accorde(lex: Lexique, f: String, genre: String, nombre: String): String? {
    val lectures = lex.lectures(f)
    val participe = lectures.firstOrNull { "par:pas" in it.tags }
    if (participe != null) {
        lex.conjuguer(participe.lemme, "par:pas").firstOrNull { it.genre == genre && it.nombre == nombre }?.let { return it.forme }
    }
    val adjectif = lectures.firstOrNull { it.cgram == "ADJ" } ?: return null
    val base = adjectif.lemme
    val s = if (nombre == "p") "s" else ""
    val formes = if (genre == "f") FEMININS.filter { base.endsWith(it.first) }.map { base.removeSuffix(it.first) + it.second + s } else if (nombre == "p") listOf(base + "s", base + "x", base.removeSuffix("al") + "aux") else listOf(base)
    return formes.firstOrNull { c -> lex.lectures(c).any { it.cgram == "ADJ" && it.lemme == base && it.genre in setOf(genre, "") && it.nombre in setOf(nombre, "") } }
}

/** « elle est PARTI », « ils sont ARRIVÉ », « ma mère est FATIGUÉ » : le participe et l'adjectif s'accordent avec le sujet. */
private fun regleAttribut(t: List<Mot>, i: Int, ctx: Contexte): Proposition? {
    val lex = ctx.lex
    val f = t[i].forme
    val lectures = lex.lectures(f).filter { it.cgram == "ADJ" || "par:pas" in it.tags }
    if (lectures.isEmpty() || f in INVARIABLES || lex.part(f, "ADJ", "VER") < 0.5 || casse(t[i].texte) != Casse.MINUSCULES) return null
    var k = i - 1
    while (k >= 0 && !t[k + 1].debutProposition && t[k].forme in SAUTS_APRES_ETRE) k--
    if (k < 1 || t[k + 1].debutProposition || t[k].debutProposition || auxiliaire(lex, t[k].forme) != "être") return null
    if (t[i - 1].forme == "tout" && f == "compris") return null // « la formule est tout compris »
    if (t[i - 1].forme == "bien" && f == "sûr" && suivant(t, i)?.forme !in setOf("de", "d'", "que", "qu'")) return null // « elle est bien sûr en retard »
    if (f == "bon" && (attend(t, i, ctx) || suivant(t, i)?.forme.let { it in SUJETS || it in setOf("c'", "ça", "et", "là") })) return null // « on y est presque bon vous avez fini ? »
    if (f in COULEURS && (attend(t, i, ctx) || suivant(t, i)?.forme in NUANCES)) return null // « elle est gris foncé »
    if (f == "petit" && (attend(t, i, ctx) || suivant(t, i)?.forme == "à")) return null // « elle est petit à petit devenue célèbre »
    if (f == "plein" && lex.saccordeAvec(t[k].forme, "3p") || f == "plein" && lex.saccordeAvec(t[k].forme, "1p")) return null // « ils sont plein dans la classe »
    if (f == "désolé" && contientRelatif(t, k)) return null // « je sais pas où elle est désolé »
    val pronom = trouverSujet(t, k, lex)
    if (pronom != null && !lex.saccordeAvec(t[k].forme, pronom.personne)) return null // « plus jeune qu'elle vous vous êtes arrêtés »
    if (pronom != null && t.subList(pronom.index + 1, k).any { it.forme == "l'" || it.forme == "les" }) return null // « il se l'est tapée »
    val reflechi = t.subList((pronom?.index ?: maxOf(0, k - 2)) + if (pronom != null) 1 else 0, k).any { it.forme == "s'" || it.forme == "se" || it.forme == pronom?.forme }
    if (reflechi && pronom?.forme != "il") {
        val n = suivant(t, i)
        if (lectures.none { it.lemme in PRONOMINAUX } || attend(t, i, ctx) || n?.forme in DETERMINANTS) return null
    }
    val auPluriel = lex.saccordeAvec(t[k].forme, "3p")
    val (genre, nombre) = when {
        pronom?.forme == "nous" && !lex.saccordeAvec(t[k].forme, "1p") -> return null // « tout nous est donné »
        t[k - 1].forme == "c'" || pronom?.forme == "il" -> {
            if (precedent(t, k - 1)?.forme in setOf("elle", "elles")) return null // « elle c'est trompée » : voir regleCest
            // « il est venue », « c'est gentille » ; mais « il est partie prenante », « c'est bonne idée »
            if (lex.part(f, "NOM") >= 0.3 && finProposition(t, i, ctx) != true) return null
            if (pronom?.forme != "il" && finProposition(t, i, ctx) != true && suivant(t, i)?.forme !in setOf("de", "d'", "à", "pour")) return null
            "m" to "s"
        }
        pronom != null -> when (pronom.forme) { "elle" -> "f" to "s"; "ils" -> "m" to "p"; "elles" -> "f" to "p"; "nous" -> "" to "p"; else -> return null }
        else -> {
            // « ma mère », « les enfants » : un nom et son déterminant, en tête ; « la fille de mon frère » n'en est pas.
            var s = k - 1
            while (s > 0 && !t[s].debutProposition && t[s].forme in CLITIQUES) s--
            if (s < 1 || t[s].debutProposition || t[s - 1].forme !in DETERMINANTS || !ouvre(t, s - 1, AVANT_SUJET)) return null
            val noms = lex.lectures(t[s].forme).filter { it.cgram == "NOM" }
            val nom = (noms.map { it.genre }.filter { it.isNotEmpty() }.distinct().singleOrNull() ?: return null) to (noms.map { it.nombre }.distinct().singleOrNull() ?: return null)
            if (nom.second.isEmpty() || lex.part(t[s].forme, "NOM") < 0.3 || t[s].forme in setOf("plupart", "majorité", "moitié")) return null
            val (genreDuDeterminant, nombreDuDeterminant) = DETERMINANTS.getValue(t[s - 1].forme)
            if (nombreDuDeterminant != nom.second || genreDuDeterminant !in setOf("", nom.first) || nom == ("m" to "s")) return null
            if (lectures.none { "par:pas" in it.tags } || auPluriel != (nom.second == "p")) return null // « Paul et ma mère sont partis »
            nom
        }
    }
    val voulu = if (genre.isEmpty()) lectures.map { it.genre }.distinct().singleOrNull() ?: return null else genre
    if (lectures.any { (it.genre == voulu || it.genre.isEmpty()) && (it.nombre == nombre || it.nombre.isEmpty()) }) return null
    val n = suivant(t, i)
    // « elle est fort sympathique », « elle est haut placée », « elle est bon marché »
    if (lectures.none { "par:pas" in it.tags } && (attend(t, i, ctx) || n?.let { lex.aCategorie(it.forme, "NOM") && it.forme !in APRES_ATTRIBUT } == true)) return null // « elle est grand reporter »
    if (n != null && (n.forme == "marché" || lex.lectures(n.forme).any { (it.cgram == "ADJ" || "par:pas" in it.tags) && it.genre != "m" })) return null
    val choix = accorde(lex, f, voulu, nombre) ?: return null
    if (genre == "f" && t[i - 1].forme == "tout" && !VOYELLE.containsMatchIn(choix)) {
        return Proposition(i - 1, "${if (nombre == "p") "toutes" else "toute"} $choix", "accord", "S'accorde avec le sujet : « $choix »", j = i)
    }
    return Proposition(i, choix, "accord", "S'accorde avec le sujet : « $choix »")
}

/** Aussi des noms, mais jamais juste après un adjectif qui les qualifierait : « elle est content pour toi ». */
private val APRES_ATTRIBUT = setOf("pour", "avec", "que", "de", "en", "car", "sans", "hier", "demain", "maintenant", "aujourd'hui", "ou", "contre", "dans", "sur", "après", "avant", "là", "pas", "plus", "mais", "a", "comme", "si")
private val AVANT_SUJET = setOf("mais", "donc", "alors", "car", "quand", "que", "qu'", "si", "comme", "puis")

// --- Traits d'union -----------------------------------------------------------------------------

private val AVANT_IMPERATIF = setOf("mais", "alors", "donc", "puis", "allez", "ok", "oui", "non", "bon", "stp", "svp")
private val AVANT_INVERSION = INTERROGATIFS + setOf("mais", "alors", "donc", "ou", "que")
private val NOM_POUR_VERBE = mapOf("appel" to "appelle", "rappel" to "rappelle", "envoi" to "envoie")
private val INVERSIONS_3P = setOf("est", "était", "sont", "étaient", "ont", "peut", "doit", "veut", "sait", "faut")

/** « DIS MOI », « appel moi », « VAS Y », « AS TU », « est il », « y A T IL » : le verbe et son pronom se lient. */
private fun regleTraitDUnion(t: List<Mot>, i: Int, ctx: Contexte): Proposition? {
    val lex = ctx.lex
    val f = t[i].forme
    val n = suivant(t, i) ?: return null
    val apres = suivant(t, i + 1)
    fun lier(verbe: String, pronom: String = n.forme, j: Int = i + 1) = Proposition(i, "$verbe-$pronom", "trait d'union", "Le verbe et son pronom se lient : « $verbe-$pronom »", j = j)
    // « y a t il », « va t'on »
    if ((n.forme == "t" || n.forme == "t'") && apres != null && apres.forme in setOf("il", "elle", "on") && f.last() in "ae" && lex.saccordeAvec(f, "3s")) return lier(f, "t-${apres.forme}", i + 2)
    if (n.forme == "y") {
        val verbe = when (f) { "vas", "va" -> "vas"; "allons", "allez" -> f; else -> return null }
        // « va y avoir du monde », « va y en avoir pour tout le monde »
        val infinitif = apres != null && (lex.estInfinitif(apres.forme) || (apres.forme == "en" && (attend(t, i + 2, ctx) || suivant(t, i + 2)?.let { lex.estInfinitif(it.forme) } == true)))
        return if (ouvre(t, i, AVANT_IMPERATIF) && !attend(t, i + 1, ctx) && !infinitif) lier(verbe) else null
    }
    val verbes = lex.lecturesVerbales(f)
    if (f == "merde" || f == "grave") return null // « grave moi ça me saoule »
    if (lex.part(f, "ADV", "PRE", "CON", "PRO") > 0.3) return null // « contre moi », « plus tu manges »
    var suite = i + 2
    while (suite < t.size && !t[suite].debutProposition && t[suite].forme in CLITIQUES) suite++
    val infinitif = suite < t.size && !t[suite].debutProposition && lex.estInfinitif(t[suite].forme)
    val mouvement = verbes.any { it.lemme in MOUVEMENTS || it.lemme == "aller" || it.lemme == "vouloir" }
    val semiAuxiliaire = mouvement || verbes.any { it.lemme in setOf("devoir", "pouvoir", "falloir", "oser", "filer", "imaginer") } // « ose lui dire »
    if (n.forme in setOf("moi", "toi", "lui", "nous")) {
        if (!ouvre(t, i, AVANT_IMPERATIF) || attend(t, i + 1, ctx) || (semiAuxiliaire && infinitif)) return null // « veuillez nous dire », « venez lui parler »
        // « regarde moi je fais », « attends moi aussi », « mange toi c'est froid » ; mais « dis moi tu viens ? », « crois moi je sais »
        val autreSujet = when (n.forme) {
            "moi" -> apres?.forme == "ça" && (verbes.any { it.lemme == "écouter" } || attend(t, i + 2, ctx) || suivant(t, i + 2)?.let { it.forme in CLITIQUES || lex.saccordeAvec(it.forme, "3s") } == true) || // « attends moi ça va pas du tout »
                apres?.forme in setOf("je", "j'") && verbes.none { it.lemme == "croire" } || apres?.forme == "c'" && verbes.none { it.lemme == "croire" || it.lemme == "dire" }
            else -> apres != null && (apres.forme in SUJETS || apres.forme in setOf("et", "si", "ça", "c'", "t'", "s'", "se", "ne", "n'") || (lex.estVerbeConjugue(apres.forme) && lex.part(apres.forme, "VER", "AUX") > 0.5))
        }
        if (autreSujet || apres?.forme in setOf("aussi", "même", "non", "qui")) return null
        if (apres?.forme in setOf("demain", "hier", "aujourd'hui", "là", "perso") && verbes.any { it.lemme in setOf("écouter", "regarder", "attendre", "tenir") }) return null // « écoute moi demain je peux pas »
        val imperatif = NOM_POUR_VERBE[f] ?: when {
            verbes.any { l -> l.tags.any { it == "imp:pre:2s" || it == "imp:pre:2p" } } -> f
            else -> verbes.firstOrNull { "ind:pre:3s" in it.tags }?.let { l -> lex.conjuguer(l.lemme, "imp:pre:2s").firstOrNull { oreille(it.forme) == oreille(f) }?.forme }
        } ?: return null
        if (n.forme == "nous" && !imperatif.endsWith("ez") && !imperatif.endsWith("tes") || imperatif in setOf("va", "viens", "allez", "venez", "sois", "aie", "sache")) return null
        return lier(imperatif)
    }
    if (n.forme != "tu" && n.forme != "vous" && n.forme !in setOf("il", "elle", "on", "ils", "elles")) return null
    // « m'as tu vu », « y es tu » : les compléments passent devant.
    var debut = i
    while (debut > 0 && !t[debut].debutProposition && t[debut - 1].forme in CLITIQUES && t[debut - 1].forme !in setOf("nous", "vous")) debut--
    if (!ouvre(t, debut, AVANT_INVERSION) || attend(t, i + 1, ctx)) return null
    val suiteVerbe = apres != null && (apres.forme in CLITIQUES && apres.forme != "y" && apres.forme != "en" && !lex.estInfinitif(f) || lex.estVerbeConjugue(apres.forme) && lex.part(apres.forme, "VER", "AUX") > 0.5 && !lex.estParticipePasse(apres.forme))
    if (suiteVerbe) return null // « regarde tu vois », « dites vous venez ? »
    // « dis tu en penses quoi ? », « t'inquiète tu y arriveras », « dis tu joues ce soir ? » : le verbe de « tu » est après
    if ((apres?.forme == "y" || apres?.forme == "en") && attend(t, i + 2, ctx)) return null
    val personne = if (n.forme == "tu") "2s" else "2p"
    // « attends tu notes bien ? » : « notes » n'est qu'un nom pour le lexique
    if (n.forme == "tu" && apres != null && apres.forme.endsWith("es") && lex.saccordeAvec(apres.forme.dropLast(1), "1s")) return null
    if ((n.forme == "tu" || n.forme == "vous") && suite < t.size && !t[suite].debutProposition && lex.saccordeAvec(t[suite].forme, personne) && (!lex.estParticipePasse(t[suite].forme) || t[suite].forme == "faites" || t[suite].forme == "dites")) return null // « venez vous y serez bien »
    if (n.forme == "vous" && apres?.forme in setOf("même", "mêmes")) return null // « soyez vous même »
    if (precedent(t, i)?.forme == "qui" && f !in setOf("est", "était", "sont")) return null // « qui veut ? il en reste »
    if (n.forme == "il" && apres?.forme == "y") return null // « qui sait il y a peut-être une solution »
    if (n.forme == "tu") {
        if (lex.saccordeAvec(f, "2s") && f !in SUJETS) return lier(f)
        val verbe = verbes.firstOrNull { l -> l.tags.any { it == "ind:pre:3s" } } ?: return null
        return lex.conjuguer(verbe.lemme, "ind:pre:2s").firstOrNull { oreille(it.forme) == oreille(f) }?.let { lier(it.forme) }
    }
    if (n.forme == "vous") {
        if (!lex.saccordeAvec(f, "2p") || lex.aCategorie(f, "NOM")) return null
        // « allez vous coucher », mais « voulez vous manger ? »
        return if (infinitif && (mouvement && verbes.none { it.lemme == "vouloir" } || verbes.any { it.lemme == "oser" })) null else lier(f)
    }
    return if (f in INVERSIONS_3P && lex.saccordeAvec(f, SUJETS.getValue(n.forme))) lier(f) else null
}

private val APRES_MEME = setOf("ça", "ma", "mon", "mes", "ta", "ton", "tes", "sa", "son", "ses", "pas", "si", "s'", "plus", "quand", "que", "qu'", "à", "en", "avec", "sans", "un", "une", "le", "la", "les", "des", "du", "pour", "dans", "sur", "au", "aux", "avant", "après", "demain", "ce", "cette", "cet", "aujourd'hui", "maintenant", "là", "ici", "chez")

/** « moi MÊME » → « moi-même », « nous MÊME » → « nous-mêmes » ; mais « moi même pas », « lui même si ». */
private fun regleMeme(t: List<Mot>, i: Int, ctx: Contexte): Proposition? {
    if (t[i].forme !in setOf("moi", "toi", "lui", "elle", "soi", "nous", "vous", "eux", "elles")) return null
    val n = suivant(t, i) ?: return null
    if ((n.forme != "même" && n.forme != "mêmes") || attend(t, i + 1, ctx) || suivant(t, i + 1)?.forme in APRES_MEME) return null
    val n2 = suivant(t, i + 1)
    val avant = precedent(t, i)?.forme
    if (n2 != null && ((avant != "par" && (avant in PREPOSITIONS || avant in setOf("comme", "que", "qu'"))) || (estSurtoutNom(ctx.lex, n2.forme) && n2.forme !in JOURS) || casse(n2.texte) == Casse.CAPITALE || (t[i].debutPhrase && ctx.lex.part(n2.forme, "ADJ", "VER") >= 0.8 && ctx.lex.lectures(n2.forme).any { it.cgram == "ADJ" || "par:pas" in it.tags }))) return null // « pour moi même chose », « toi même heure ? »
    val meme = if (t[i].forme in setOf("nous", "eux", "elles") || n.forme == "mêmes") "mêmes" else "même"
    return Proposition(i, "${t[i].forme}-$meme", "trait d'union", "« ${t[i].forme}-$meme » prend un trait d'union", j = i + 1)
}

/** « c'est COMME MÊME bien » → « quand même » ; mais « comme même les enfants le savent ». */
private fun regleCommeMeme(t: List<Mot>, i: Int, ctx: Contexte): Proposition? {
    if (t[i].forme != "comme" || suivant(t, i)?.forme != "même") return null
    val apres = suivant(t, i + 1)
    val quand = if (apres == null) finProposition(t, i + 1, ctx) == true
    else apres.forme !in DETERMINANTS && apres.forme !in SUJETS && apres.forme !in TONIQUES && apres.forme != "si" && !estNomPropre(apres) && !estSurtoutNom(ctx.lex, apres.forme)
    return if (quand) Proposition(i, "quand", "locution", "Locution : « quand même »") else null
}

/** À lire avant les règles de Grammaire.kt : « j'est mangé » n'est pas un accord de « être ». */
internal val REGLES_COURANTES: List<Regle> = listOf(
    ::regleAuxiliaireColle, ::regleJai, ::regleTuElide, ::regleCest, ::regleCesUn, ::reglePeu, ::regleDu, ::reglePetitsMots, ::regleQuelQueSoit, ::regleQuel, ::regleVoeux, ::regleTout,
    ::regleTraitDUnion, ::regleMeme, ::regleCommeMeme,
)
/** À lire après elles. */
internal val REGLES_D_ACCORD: List<Regle> = listOf(::regleNombre, ::regleAttribut)

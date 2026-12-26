// Les fautes de conjugaison qui ne s'entendent pas : « elle a mangée », « il faut que je part », « prend ton temps », « je travail ».
// Même principe que dans Grammaire.kt : dans le doute, ne rien dire.

package fr.correcteurreel

/** La forme de ce verbe à ce temps, si elle existe : (« partir », « sub:pre:1s ») → « parte ». */
private fun forme(lex: Lexique, lemme: String, tag: String) = lex.conjuguer(lemme, tag).maxByOrNull { it.freq }?.forme

/** Le verbe le plus courant parmi les lectures de f dont une conjugaison commence ainsi. */
private fun lemme(lex: Lexique, f: String, debut: String) =
    lex.lecturesVerbales(f).filter { l -> l.tags.any { it.startsWith(debut) } }.maxByOrNull { it.freq }?.lemme

private fun attend(t: List<Mot>, i: Int, ctx: Contexte) = finProposition(t, i, ctx) == null

// --- Participe passé avec « avoir » -------------------------------------------------------------

private val OBJETS_AVANT = setOf("l'", "le", "la", "les", "m'", "me", "t'", "te", "s'", "se", "en")
private val QUE = setOf("que", "qu'")
private val CONJONCTIONS_EN_QUE = setOf("parce", "alors", "dès", "avant", "après", "bien", "pour", "depuis", "tant", "pendant", "sans", "afin")

/** Un complément placé avant peut accorder le participe : « la pomme QUE j'ai mangée », « QUELLE robe as-tu achetée ». */
private fun objetAvant(t: List<Mot>, k: Int, lex: Lexique): Boolean {
    var i = k - 1
    // « elle LES lui a donnés », « il VOUS y a amenés » ; mais « nous avons mangé »
    while (i >= 0 && !t[i + 1].debutProposition && t[i].forme in CLITIQUES) {
        if (t[i].forme in OBJETS_AVANT || t[i].forme == "y") return true
        if ((t[i].forme == "nous" || t[i].forme == "vous") && !(i == trouverSujet(t, k, lex)?.index && lex.saccordeAvec(t[k].forme, SUJETS.getValue(t[i].forme)))) return true
        i--
    }
    while (i >= 0) {
        val f = t[i].forme
        if (f in QUEL || f == "combien" || f.startsWith("lesquel") || f == "laquelle") return true
        if (f in QUE) {
            val p = precedent(t, i) ?: return true
            if (p.forme !in CONJONCTIONS_EN_QUE && lex.part(p.forme, "VER", "AUX") < 0.8) return true
        }
        if (t[i].debutPhrase) break
        i--
    }
    return false
}

/** « elle a MANGÉE », « ils ont FINIS », « j'ai PERDUE mon sac » : sans complément placé avant, rien ne s'accorde. */
private fun regleParticipeAvoir(t: List<Mot>, i: Int, ctx: Contexte): Proposition? {
    val lex = ctx.lex
    val f = t[i].forme
    val participes = lex.lecturesVerbales(f).filter { "par:pas" in it.tags }
    if (f != "étés" && f != "pue" && (participes.isEmpty() || participes.any { it.genre != "f" && it.nombre != "p" })) return null
    var k = i - 1
    while (k >= 0 && !t[k + 1].debutProposition && t[k].forme in ADVERBES_INTERCALES) k--
    if (k < 0 || t[k + 1].debutProposition || auxiliaire(lex, t[k].forme) != "avoir" || objetAvant(t, k, lex)) return null
    val n = suivant(t, i)
    // « tu as vue sur la mer », « il y a entrée libre » : un nom ; « tu as vue le match » : le participe
    if (lex.part(f, "NOM") >= 0.3 && f != "étés" && n?.forme !in DETERMINANTS) return null
    if (f == "pue" && (n == null || !lex.estInfinitif(n.forme))) return null
    val choix = when (f) { "étés" -> "été"; "pue" -> "pu"; else -> lex.conjuguer(participes.first().lemme, "par:pas").firstOrNull { it.genre == "m" && it.nombre == "s" }?.forme } ?: return null
    return if (choix == f) null else Proposition(i, choix, "participe", "Avec « avoir », le participe ne s'accorde pas avec le sujet : « $choix »")
}

// --- Subjonctif, et « si » sans conditionnel ----------------------------------------------------

/** « il faut que je PART », « pour que tu PEUX », « je veux qu'il VIENT » → le subjonctif. */
private fun regleSubjonctif(t: List<Mot>, i: Int, ctx: Contexte): Proposition? {
    val lex = ctx.lex
    val f = t[i].forme
    if (!lex.estVerbeConjugue(f)) return null
    val sujet = trouverSujet(t, i, lex) ?: return null
    if (precedent(t, sujet.index)?.forme !in QUE) return null
    val declencheur = precedent(t, sujet.index - 1) ?: return null
    val verbes = lex.lecturesVerbales(declencheur.forme).map { it.lemme }
    if (declencheur.forme !in setOf("pour", "avant", "afin") && "falloir" !in verbes && ("vouloir" !in verbes || declencheur.forme == "voulu")) return null
    val tag = "sub:pre:${sujet.personne}"
    if (lex.lecturesVerbales(f).any { tag in it.tags }) return null
    val verbe = lemme(lex, f, "ind:pre") ?: lemme(lex, f, "sub:pre") ?: return null
    val choix = forme(lex, verbe, tag) ?: return null
    return if (choix == f) null else Proposition(i, choix, "subjonctif", "Après « ${declencheur.texte} que », le subjonctif : « $choix »")
}

/** « Si j'AURAIS su », « si tu POURRAIS venir » : l'imparfait. « Même si j'aurais préféré », « je ne sais pas si tu viendrais » sont justes. */
private fun regleSi(t: List<Mot>, i: Int, ctx: Contexte): Proposition? {
    val lex = ctx.lex
    val sujet = trouverSujet(t, i, lex) ?: return null
    val si = precedent(t, sujet.index) ?: return null
    if (!si.debutPhrase || (si.forme != "si" && si.forme != "s'")) return null
    val tag = "cnd:pre:${sujet.personne}"
    val verbe = lex.lecturesVerbales(t[i].forme).filter { tag in it.tags }.maxByOrNull { it.freq }?.lemme ?: return null
    val choix = forme(lex, verbe, "ind:imp:${sujet.personne}") ?: return null
    return Proposition(i, choix, "si", "Après « si », l'imparfait : « $choix »")
}

// --- Impératif ----------------------------------------------------------------------------------

private val APRES_IMPERATIF = setOf("ton", "ta", "tes", "toi", "ici", "soin", "attention", "gaffe", "voir", "vite", "ça")

/** « PREND ton temps », « FAIT attention », « REGARDES ça » : un ordre, en tête de phrase. */
private fun regleImperatif(t: List<Mot>, i: Int, ctx: Contexte): Proposition? {
    val lex = ctx.lex
    val f = t[i].forme
    if (!t[i].debutPhrase) return null
    val n = suivant(t, i) ?: return null
    val message = "L'impératif, avec « tu »"
    if (f.endsWith("es") && n.forme !in setOf("tu", "y", "en") && lex.estVerbeConjugue(f)) {
        // « Montres et bijoux », « Places disponibles » sont des noms
        val ordre = n.forme in APRES_IMPERATIF || (lex.part(f, "NOM", "ADJ") < 0.2 && n.forme in setOf("moi", "pas", "le", "la", "les", "l'", "un", "une", "bien"))
        val sansS = f.dropLast(1)
        return if (ordre && lex.lecturesVerbales(sansS).any { "imp:pre:2s" in it.tags }) Proposition(i, sansS, "impératif", "$message : sans « s »") else null
    }
    if ((n.forme !in APRES_IMPERATIF && f != "attend") || lex.lecturesVerbales(f).any { "imp:pre:2s" in it.tags }) return null
    val verbe = lemme(lex, f, "ind:pre:3s") ?: return null
    val choix = lex.conjuguer(verbe, "imp:pre:2s").firstOrNull { it.forme.trimEnd('s', 't', 'd') == f.trimEnd('s', 't', 'd') }?.forme ?: return null
    return if (choix == f) null else Proposition(i, choix, "impératif", "$message : « $choix »")
}

// --- Un nom à la place du verbe -----------------------------------------------------------------

private val NOMS_DE_VERBES = mapOf(
    "travail" to "travailler", "appel" to "appeler", "rappel" to "rappeler", "envoi" to "envoyer", "renvoi" to "renvoyer", "essai" to "essayer", "emploi" to "employer",
    "ennui" to "ennuyer", "conseil" to "conseiller", "réveil" to "réveiller", "accueil" to "accueillir", "cri" to "crier", "pari" to "parier", "oubli" to "oublier",
)

/** « je TRAVAIL demain », « tu m'APPEL », « je VOIE pas », « j'AIE pas compris » : le verbe à l'indicatif. */
private fun regleNomPourVerbe(t: List<Mot>, i: Int, ctx: Contexte): Proposition? {
    val lex = ctx.lex
    val f = t[i].forme
    if (f == "être" && t[i].debutProposition.not() && precedent(t, i)?.let { it.forme == "vous" && it.debutPhrase } == true) return Proposition(i, "êtes", "accord", "Après « vous » : « êtes »")
    val subjonctif = when (f) { "voie", "voies" -> "voir"; "croie", "croies" -> "croire"; "aie" -> "avoir"; else -> null }
    val verbe = NOMS_DE_VERBES[f] ?: subjonctif ?: return null
    val sujet = trouverSujet(t, i, lex) ?: return null
    if (sujet.personne == "1p" || sujet.personne == "2p" || (subjonctif != null && (sujet.personne == "3p" || !ouvreUnePrincipale(t, sujet.index)))) return null
    val choix = forme(lex, verbe, "ind:pre:${sujet.personne}") ?: return null
    return Proposition(i, choix, "accord", "Ici c'est le verbe : « $choix »")
}

/** Ni « que » ni « qui » avant : « il faut que je voie » garde son subjonctif. */
private fun ouvreUnePrincipale(t: List<Mot>, i: Int) = precedent(t, i).let { it == null || it.forme in setOf("mais", "et", "donc", "alors", "car", "là") }

// --- voir / voire, sans / s'en ------------------------------------------------------------------

private fun regleVoirSans(t: List<Mot>, i: Int, ctx: Contexte): Proposition? {
    val lex = ctx.lex
    val p = precedent(t, i)
    val n = suivant(t, i)
    return when (t[i].forme) {
        "voire" -> {
            // « pour voire », « tu vas voire », « viens me voire » ; mais « deux, voire trois »
            val verbe = p != null && (p.forme in setOf("pour", "à", "de", "sans", "me", "te", "se", "le", "la", "les") ||
                lex.lecturesVerbales(partieVerbale(lex, p.forme)).any { it.lemme in MODAUX || it.lemme in MOUVEMENTS || it.lemme == "aller" })
            if (verbe) Proposition(i, "voir", "voir/voire", "Le verbe : « voir » ; « voire » : et même") else null
        }
        "sans" -> {
            val verbe = p != null && p.forme in setOf("il", "on", "elle", "ils", "elles") && precedent(t, i - 1)?.forme !in PREPOSITIONS &&
                n != null && lex.estVerbeConjugue(n.forme) && lex.part(n.forme, "VER", "AUX") >= 0.8 && !lex.estInfinitif(n.forme)
            if (verbe) Proposition(i, "s'en", "sans/s'en", "« s'en » devant un verbe ; « sans » : le contraire de « avec »") else null
        }
        "s'" -> if (n?.forme == "en" && suivant(t, i + 1)?.forme in setOf("toi", "moi", "lui", "eux")) {
            Proposition(i, "sans", "sans/s'en", "« sans » : le contraire de « avec »", j = i + 1)
        } else null
        else -> null
    }
}

/** À lire avant les règles d'accord de Grammaire.kt : « il faut que je part » n'est pas « que je pars ». */
internal val REGLES_DE_VERBE: List<Regle> = listOf(::regleParticipeAvoir, ::regleSubjonctif, ::regleSi, ::regleImperatif, ::regleNomPourVerbe, ::regleVoirSans)

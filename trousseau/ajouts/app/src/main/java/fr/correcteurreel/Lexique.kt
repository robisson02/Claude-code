// Dictionnaire de référence : uniquement des mots validés, avec leurs fréquences et leurs analyses.
// Portage de correcteur/src/lexique.js.

package fr.correcteurreel

private val MODES_PERSONNELS = Regex("^(ind|sub|cnd):")

/** Catégories du fichier de compléments : un verbe régulier à conjuguer, une abréviation à laisser telle quelle. */
private const val VERBE_EN_ER = "VER:er"
const val ABREVIATION = "ABR"

// Les terminaisons régulières. Le lexique ne contient que les formes rencontrées dans ses textes : « vous captez », pas « tu captes ».
private val FINS_SONORES = "ons ez ais ait ions iez aient ant ai as a âmes âtes èrent é ée és ées ât asse asses assions assiez assent ante ants antes".split(' ')
private val FINS_MUETTES = "e es ent erai eras era erons erez eront erais erait erions eriez eraient".split(' ')
private val FINS_EN_IR = ("is it issons issez issent issais issait issions issiez issaient issant isse isses irai iras ira irons irez iront " +
    "irais irait irions iriez iraient îmes îtes irent ît i ie ies").split(' ')
private const val CONSONNES = "[bcdfghjklmnpqrstvxzç]"
/** Radicaux qui changent devant un « e » muet : « j'achète », « il cède », « tu nettoies ». */
private val RADICAL_VARIABLE = Regex("é$CONSONNES+u?$|e$CONSONNES$|evr$|[ou]y$")

/** Ceux qui prennent un « x » au pluriel : « bijous » reste une faute. */
private val PLURIELS_EN_X = Regex("(al|ail|au|eu|bijou|caillou|chou|genou|hibou|joujou|pou)$")

/** Une analyse possible d'une forme : « a » est à la fois un nom (la lettre) et le verbe avoir. */
class Lecture(
    val lemme: String,
    val cgram: String,
    val genre: String,
    val nombre: String,
    val freq: Double,
    /** Conjugaisons : « ind:pre:3s », « inf », « par:pas »… */
    val tags: List<String>,
) {
    val verbale get() = cgram == "VER" || cgram == "AUX"
}

/** Une forme conjuguée d'un verbe, avec l'analyse qui la décrit. */
class FormeConjuguee(val forme: String, val lecture: Lecture) {
    val genre get() = lecture.genre
    val nombre get() = lecture.nombre
    val freq get() = lecture.freq
}

class Entree(val forme: String) {
    var freq = 0.0
    val lectures = ArrayList<Lecture>(1)
}

/** Lexique 3 se trompe parfois de personne ou de mode : « vous acheter », « nous donnes », « tu suis (être) », « viens » à l'infinitif. */
private fun finPossible(f: String, lemme: String, tag: String) = when (if (tag == "inf") tag else if (tag.length > 3 && tag[3] == ':') tag.takeLast(3) else "") {
    "inf" -> f.endsWith("r") || f.endsWith("re")
    ":1s" -> f.last() in "esxi"
    ":2s" -> (f.last() in "sx" && !(f == "suis" && lemme == "être")) || tag.startsWith("imp")
    ":3s" -> f.last() in "etadc"
    ":1p" -> f.endsWith("ons") || f.endsWith("mes")
    ":2p" -> f.endsWith("ez") || f.endsWith("tes")
    ":3p" -> f.endsWith("nt")
    else -> true
}

class Lexique {
    /** forme → fréquence et analyses */
    val entrees = HashMap<String, Entree>(200_000)
    /** clé sans accents → formes, de la plus fréquente à la moins fréquente */
    private val parCle = HashMap<String, MutableList<String>>(200_000)
    /** lemme → tag de conjugaison (« ind:pre:3p ») → formes portant ce tag */
    private val conjugaisons = HashMap<String, HashMap<String, MutableList<FormeConjuguee>>>()
    private var clesTriees: Array<String> = emptyArray()
    /** première lettre → longueur → clés, pour chercher les mots à deux fautes près */
    private val parInitiale = HashMap<Char, HashMap<Int, MutableList<String>>>()
    // Partage des petites chaînes et listes répétées des milliers de fois (catégories, conjugaisons, lemmes).
    private val chaines = HashMap<String, String>()
    private val listesDeTags = HashMap<String, List<String>>()
    private val verbesEnEr = HashMap<String, Double>()

    private fun partager(s: String) = chaines.getOrPut(s) { s }

    /** Charge un fichier au format de correcteur/data/lexique-fr.tsv (une ligne par analyse). */
    fun charger(texte: CharSequence) {
        for (ligne in texte.lineSequence()) {
            if (ligne.isEmpty() || ligne.startsWith("#")) continue
            val c = ligne.split('\t')
            val ortho = c[0]
            val lemme = c.getOrNull(1).orEmpty().ifEmpty { ortho }
            val brut = c.getOrNull(6).orEmpty()
            val tags = if (brut.isNotEmpty() && !brut.split(',').all { finPossible(ortho, lemme, it) }) {
                brut.split(',').filter { finPossible(ortho, lemme, it) }.joinToString(",")
            } else brut
            ajouter(
                ortho,
                Lecture(
                    lemme = partager(lemme),
                    cgram = partager(c.getOrNull(2).orEmpty()),
                    genre = partager(c.getOrNull(3).orEmpty()),
                    nombre = partager(c.getOrNull(4).orEmpty()),
                    freq = c.getOrNull(5)?.toDoubleOrNull()?.takeUnless { it.isNaN() } ?: 0.0,
                    tags = listesDeTags.getOrPut(tags) { if (tags.isEmpty()) emptyList() else tags.split(',').map(::partager) },
                ),
            )
        }
    }

    fun ajouter(ortho: String, lecture: Lecture) {
        val f = forme(ortho)
        if (lecture.cgram == VERBE_EN_ER) {
            verbesEnEr[f] = lecture.freq
            return
        }
        // Lexique 3 range « n' » dans avoir et « lui » dans luire : « je n'ai » s'accordait en « je aiai ».
        if (lecture.verbale && (f in SUJETS || f in CLITIQUES)) return
        val entree = entrees.getOrPut(f) {
            val k = cle(f)
            // La plupart des mots n'ont ni accent ni apostrophe : leur clé est la forme elle-même.
            parCle.getOrPut(if (k == f) f else k) { ArrayList(1) }.add(f)
            Entree(f)
        }
        entree.freq += lecture.freq
        entree.lectures += lecture
        if (lecture.verbale) {
            val parTag = conjugaisons.getOrPut(lecture.lemme) { HashMap() }
            for (tag in lecture.tags) parTag.getOrPut(tag) { mutableListOf() } += FormeConjuguee(f, lecture)
        }
    }

    /** « kiffer » se conjugue comme « aimer », que le lexique connaît en entier. */
    private fun conjuguerCommeAimer(infinitif: String, freq: Double) {
        val aimer = conjugaisons["aimer"]?.values?.flatten()?.distinctBy { it.lecture } ?: return
        val total = aimer.sumOf { it.freq }
        for (a in aimer) with(a.lecture) {
            ajouter(infinitif.dropLast(2) + a.forme.removePrefix("aim"), Lecture(infinitif, cgram, genre, nombre, freq * this.freq / total, tags))
        }
    }

    /** À appeler une fois tout chargé : trie les formes et construit les index de recherche. */
    fun finaliser() {
        verbesEnEr.forEach(::conjuguerCommeAimer)
        verbesEnEr.clear()
        for (formes in parCle.values) formes.sortByDescending { frequence(it) }
        clesTriees = parCle.keys.toTypedArray().also { it.sort() }
        for (k in clesTriees) {
            if (k.isEmpty()) continue
            parInitiale.getOrPut(k[0]) { HashMap() }.getOrPut(k.length) { mutableListOf() } += k
        }
        chaines.clear()
        listesDeTags.clear()
    }

    /** Clés de même initiale et de longueur proche (on se trompe rarement sur la première lettre deux fois). */
    fun clesVoisines(k: String, ecart: Int = 2): Sequence<String> = sequence {
        val parLongueur = parInitiale[k[0]] ?: return@sequence
        for (n in k.length - ecart..k.length + ecart) parLongueur[n]?.let { yieldAll(it) }
    }

    fun contient(mot: String) = entrees.containsKey(forme(mot))

    fun frequence(mot: String) = entrees[forme(mot)]?.freq ?: 0.0

    fun lectures(mot: String): List<Lecture> = entrees[forme(mot)]?.lectures ?: emptyList()

    fun formesParCle(k: String): List<String> = parCle[k] ?: emptyList()

    /** Formes d'un verbe pour un tag donné (« ind:pre:3p »), de la plus fréquente à la moins fréquente. */
    fun conjuguer(lemme: String, tag: String): List<FormeConjuguee> =
        conjugaisons[lemme]?.get(tag)?.sortedByDescending { it.freq } ?: emptyList()

    /** Clés commençant par un préfixe, pour proposer des complétions pendant la frappe. */
    fun clesCommencantPar(prefixe: String): Sequence<String> = sequence {
        var bas = 0
        var haut = clesTriees.size
        while (bas < haut) {
            val milieu = (bas + haut) ushr 1
            if (clesTriees[milieu] < prefixe) bas = milieu + 1 else haut = milieu
        }
        var i = bas
        while (i < clesTriees.size && clesTriees[i].startsWith(prefixe)) yield(clesTriees[i++])
    }

    // --- Analyse grammaticale élémentaire ------------------------------------------------------

    fun aCategorie(mot: String, vararg categories: String) =
        lectures(mot).any { l -> categories.any { c -> l.cgram == c || l.cgram.startsWith("$c:") } }

    fun lecturesVerbales(mot: String) = lectures(mot).filter { it.verbale }

    /** Part des emplois du mot où il appartient à ces catégories : « couple » est un nom, presque jamais un verbe. */
    fun part(mot: String, vararg categories: String): Double {
        val lectures = lectures(mot)
        val total = lectures.sumOf { it.freq }
        return if (total == 0.0) 0.0 else lectures.filter { l -> categories.any(l.cgram::startsWith) }.sumOf { it.freq } / total
    }

    fun estAbreviation(mot: String) = aCategorie(mot, ABREVIATION)

    /** « paul », mais pas « pierre » ni « rose ». */
    fun estNomPropre(mot: String) = lectures(mot).let { l -> l.isNotEmpty() && l.all { it.cgram == "NPR" } }

    /** « chouquettes », « followers » : le pluriel en « s » d'un nom ou d'un adjectif connu. */
    fun estPlurielRegulier(mot: String): Boolean {
        val singulier = forme(mot).takeIf { it.length > 3 && it.endsWith('s') }?.dropLast(1) ?: return false
        return singulier.last() !in "sxz" && !PLURIELS_EN_X.containsMatchIn(singulier) &&
            lectures(singulier).any { (it.cgram == "NOM" || it.cgram == "ADJ") && it.nombre != "p" }
    }

    /** « tu captes », « nous noircissions » : la forme régulière d'un verbe connu, avec ses accents. */
    fun estConjugaisonReguliere(mot: String): Boolean {
        val f = forme(mot)
        fun enEr(radical: String) = radical != "all" && estInfinitif(radical + "er")
        return FINS_SONORES.any { fin ->
            val radical = f.removeSuffix(fin)
            val durci = fin[0] in "aâo"
            radical != f && radical.length > 1 && when {
                durci && radical.endsWith('ç') -> enEr(radical.dropLast(1) + "c")
                durci && radical.endsWith("ge") -> enEr(radical.dropLast(1))
                durci && radical.last() in "cg" -> false
                else -> enEr(radical)
            }
        } || FINS_MUETTES.any { fin ->
            val radical = f.removeSuffix(fin)
            radical != f && radical.length > 1 && when {
                radical.endsWith("oi") || radical.endsWith("ui") -> enEr(radical.dropLast(1) + "y")
                RADICAL_VARIABLE.containsMatchIn(radical) -> false
                'è' in radical -> radical.lastIndexOf('è').let { enEr(radical.replaceRange(it, it + 1, "e")) || enEr(radical.replaceRange(it, it + 1, "é")) }
                else -> enEr(radical)
            }
        } || FINS_EN_IR.any { fin ->
            val radical = f.removeSuffix(fin)
            radical != f && radical.length > 1 && estInfinitif(radical + "ir") && listOf("issent", "issait", "issant").any { contient(radical + it) }
        }
    }

    /** Vrai si le mot peut être un verbe conjugué à un mode personnel (indicatif, subjonctif, conditionnel). */
    fun estVerbeConjugue(mot: String) =
        lecturesVerbales(mot).any { l -> l.tags.any { MODES_PERSONNELS.containsMatchIn(it) } }

    fun estInfinitif(mot: String) = lecturesVerbales(mot).any { "inf" in it.tags }

    fun estParticipePasse(mot: String) = lecturesVerbales(mot).any { "par:pas" in it.tags }

    /** « endormie », que le lexique ne range que parmi les adjectifs, compte aussi. */
    fun estFormeDeParticipe(mot: String) = estParticipePasse(mot) || estParticipePasse(mot.removeSuffix("s").removeSuffix("e"))

    /** Vrai si le mot peut s'accorder avec une personne (« 3p ») à un mode personnel. */
    fun saccordeAvec(mot: String, personne: String) = lecturesVerbales(mot).any { l ->
        l.tags.any { MODES_PERSONNELS.containsMatchIn(it) && it.endsWith(":$personne") }
    }

    companion object {
        /** Construit un lexique à partir d'un ou plusieurs fichiers au format de lexique-fr.tsv. */
        fun depuisTextes(vararg textes: CharSequence): Lexique {
            val lexique = Lexique()
            for (texte in textes) lexique.charger(texte)
            lexique.finaliser()
            return lexique
        }
    }
}

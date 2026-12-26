// Sites, e-mails et noms de fichiers : les reconnaître pendant qu'ils sont tapés, pour ne jamais les couper ni les corriger.
//
// Quand on tape « telephone. », rien ne dit encore si « fr » va suivre. [SuiviAdresse] laisse donc corriger le mot tout de
// suite, comme à la fin d'une phrase, garde ce qui a été tapé, et le remet dès que la suite montre que c'était un site.
// Séparer un mot (« parcontre. » en « par contre. ») se verrait trop : cela attend de savoir ce qui suit le point.

package fr.correcteurreel

/**
 * Fins de sites et de fichiers les plus courantes. Il y manque volontairement celles qui sont aussi des mots français
 * courants (je, me, la, de, es, ca, ai, ma…) : « c'est fini.je rentre » est une espace oubliée, pas un site. Elles sont
 * quand même reconnues avec une page (« wa.me/33… »), un « www. » ou un « @ ».
 */
private val SITES = (
    "com fr net org eu info pro biz be ch lu mc uk us it pt nl pl at ie dk gr ro jp cn br tn dz sn re gp gf mq yt nc pf " +
        "io co tv app dev shop store online site website blog club boutique tech cloud xyz paris bzh alsace corsica " +
        "gouv asso edu gov"
    ).split(' ').toHashSet()
private val SUFFIXES = SITES + (
    "pdf jpg jpeg png gif webp heic doc docx odt xls xlsx ods csv ppt pptx txt zip rar mp3 mp4 mov avi wav html htm php apk ics"
    ).split(' ')

/** Celles qui ne sont pas aussi le début d'une phrase (« Info », « Net », « Beaucoup ») : voir [espaceDeTrop]. */
private val SUFFIXES_SURS = setOf("com", "fr", "org", "eu", "gouv")

private val MOTS_ADRESSE = setOf("http", "https", "www", "ftp", "mailto")

private val IDENTIFIANT = Regex("[\\p{L}\\p{N}]_")

/** Lettres, chiffres et signes que l'on trouve dans un site ou un e-mail ; tout le reste (espace, virgule…) le termine. */
private fun estCaractereAdresse(c: Char) = c.isLetterOrDigit() || c in "-._@/:?=&%+~#"

/** Le dernier morceau du texte est-il un site, un e-mail, un pseudo ou un nom de fichier, même encore incomplet ? */
fun finitParUneAdresse(texte: String): Boolean {
    val morceau = texte.takeLastWhile(::estCaractereAdresse).lowercase()
    return '@' in morceau || "://" in morceau || "www." in morceau ||
        morceau.takeLastWhile(Char::isLetterOrDigit) in MOTS_ADRESSE ||
        // « jean_dupont », mais pas « _téléphone_ » (texte en italique dans les messageries)
        (!morceau.startsWith('_') && IDENTIFIANT.containsMatchIn(morceau)) ||
        estSite(morceau) || estSite(morceau.substringAfterLast(':')) // « site:ecole.fr »
}

/** Ce qui, au début de [texte], est collé au curseur : la fin de l'adresse quand il est au milieu. */
fun debutColle(texte: CharSequence?): String = texte?.takeWhile(::estCaractereAdresse)?.toString().orEmpty()

/** Ce qui, à la fin de [texte], est collé au curseur. */
fun finCollee(texte: CharSequence?): String = texte?.takeLastWhile(::estCaractereAdresse)?.toString().orEmpty()

private val EMAIL_ENTIER = Regex("[\\p{L}\\p{N}._%+-]+@([\\p{L}\\p{N}-]+\\.)+\\p{L}{2,}")
private val SITE_ENTIER = Regex("([\\p{L}\\p{N}-]+\\.)+(\\p{L}{2,})(/[\\p{L}\\p{N}/._-]*)?")

/** Le site ou l'e-mail à proposer une prochaine fois ; null si [morceau] n'en est pas encore un, ou est autre chose. */
fun adresseEntiere(morceau: String): String? {
    if ('.' !in morceau || morceau.length > 60) return null
    // La majuscule de début de phrase n'en fait pas partie ; dans une page, les majuscules comptent.
    val adresse = morceau.trimEnd { !it.isLetterOrDigit() }.let { if ('/' in it) it.replaceFirstChar(Char::lowercase) else it.lowercase() }
    if (EMAIL_ENTIER.matches(adresse)) return adresse
    val fin = SITE_ENTIER.matchEntire(adresse)?.groupValues?.get(2) ?: return null
    return adresse.takeIf { fin in SITES || '/' in it || it.startsWith("www.") && it.count { c -> c == '.' } > 1 }
}

/** « ecole.fr », « impots.gouv.fr », « wa.me/33… ». « bonjour...fr » et « 3.50 » n'en sont pas. */
private fun estSite(morceau: String): Boolean {
    val site = morceau.trimStart { !it.isLetterOrDigit() }
    val hote = site.takeWhile { it !in "/:?#" }
    val parties = hote.trimEnd('.').split('.')
    if (parties.size < 2 || parties.any(String::isEmpty)) return false
    return parties.drop(1).any { it in SUFFIXES } || site.getOrNull(hote.length) == '/'
}

/**
 * Après un mot choisi dans la barre, le clavier met lui-même une espace : « orange. fr », « jean @gmail.com ».
 * Elle est de trop quand ce qui la suit n'est que la fin d'une adresse.
 */
private fun espaceDeTrop(avant: String, suite: String): Boolean = when {
    suite.startsWith('@') -> estSite(suite.drop(1).lowercase())
    !avant.endsWith('.') -> false
    else -> suite.lowercase().takeWhile { it !in "/:?#" }.trimEnd('.').split('.').all { it in SUFFIXES_SURS }
}

/** Remplace les sites et e-mails par des lettres quelconques (mêmes positions) : la grammaire n'a rien à y lire. */
fun masquerAdresses(texte: String): String {
    val masque = StringBuilder(texte)
    var debut = 0
    for (i in 0..texte.length) {
        if (i < texte.length && estCaractereAdresse(texte[i])) continue
        if (finitParUneAdresse(texte.substring(debut, i))) for (j in debut until i) masque[j] = 'x'
        debut = i + 1
    }
    return masque.toString()
}

/**
 * Suit le morceau de texte en cours (ce qui est collé avant le curseur) depuis sa première correction.
 * Ne garde rien quand rien n'a été corrigé, et oublie tout si le texte ne correspond plus (curseur déplacé, correction
 * annulée, autre champ).
 */
class SuiviAdresse {
    /** Ce qui a été tapé (« telephone »), ce que les corrections en ont fait (« téléphone ») et ce qui est affiché. */
    private var tape = ""
    private var corrige = ""
    private var affiche = ""
    /** [corrige] avec son dernier mot séparé (« par contre »), en attendant de savoir ce qui suit. */
    private var separe: String? = null
    /** Le changement suivi est une espace mise par le clavier, pas une correction. */
    private var espaceAuto = false

    fun oublier() {
        affiche = ""
        separe = null
        espaceAuto = false
    }

    /** Ce qui a été écrit depuis la partie suivie, ou null si elle n'est pas dans ce morceau de texte. */
    private fun suite(texte: String): String? {
        val i = if (affiche.isEmpty()) -1 else texte.lastIndexOf(affiche)
        return if (i < 0) null else texte.substring(i + affiche.length).takeIf { it.all(::estCaractereAdresse) }
    }

    /** Comme [suite], pour prolonger une correction ; une espace mise par le clavier et suivie d'un mot est définitive. */
    private fun suiteCorrection(texte: String) = if (espaceAuto) null else suite(texte)

    private fun estAdresse(avant: String, suite: String) =
        if (espaceAuto) espaceDeTrop(tape, suite) else finitParUneAdresse(avant + tape + suite)

    /** Faut-il apprendre le mot qui finit [texte] ? Pas un morceau d'adresse, ni un mot corrigé qui peut encore en devenir un. */
    fun aRetenir(texte: String, separateur: String): Boolean {
        val correctionEnAttente = affiche.isNotEmpty() && !espaceAuto && separateur.any(::estCaractereAdresse)
        return !correctionEnAttente && !dansUneAdresse(texte, separateur)
    }

    /** Le mot qui finit [texte], terminé par [separateur], fait partie d'une adresse : il ne faut pas le corriger. */
    fun dansUneAdresse(texte: String, separateur: String): Boolean {
        val suite = suite(texte)
        val avant = if (suite == null) texte else texte.dropLast(suite.length + affiche.length)
        val vraimentTape = if (suite == null || (espaceAuto && !estAdresse(avant, suite))) texte else avant + tape + suite
        return finitParUneAdresse(vraimentTape) || finitParUneAdresse(vraimentTape + separateur)
    }

    /**
     * Le mot [motTape], à la fin de [texte], va être remplacé par [correction]. Renvoie ce qu'il faut écrire : la
     * correction, ou le mot tapé quand la correction ajoute une espace là où un site peut encore se former.
     */
    fun motAEcrire(texte: String, motTape: String, correction: String, separateur: String): String {
        if (correction == motTape) return motTape
        val avant = texte.removeSuffix(motTape)
        var ecrit = correction
        if (correction.count { it == ' ' } > motTape.count { it == ' ' }) {
            // Un hashtag (« #laplace ») ne se sépare pas.
            if ('#' in avant.takeLastWhile(::estCaractereAdresse)) return motTape
            if (separateur.any(::estCaractereAdresse) && separateur != ":" && separateur != "?") ecrit = motTape
        }
        val suite = suiteCorrection(avant)
        val dejaTape = if (suite == null) "" else tape + suite
        val dejaCorrige = if (suite == null) "" else corrige + suite
        val dejaAffiche = if (suite == null) "" else affiche + suite
        oublier()
        tape = dejaTape + motTape
        corrige = dejaCorrige + ecrit
        affiche = dejaAffiche + ecrit
        if (ecrit != correction) separe = dejaCorrige + correction
        return ecrit
    }

    /** Le clavier vient d'ajouter lui-même une espace à la fin de [texte], après un mot choisi dans la barre. */
    fun espaceAjoutee(texte: String) {
        val lu = texte.dropLast(1)
        val suite = suiteCorrection(lu)
        val mot = if (suite == null) lu.takeLastWhile { !it.isWhitespace() } else affiche + suite
        val motTape = if (suite == null) mot else tape + suite
        oublier()
        if (mot.isEmpty()) return
        tape = motTape
        corrige = "$mot "
        affiche = corrige
        espaceAuto = true
    }

    /**
     * Après chaque caractère ajouté à la fin de [texte] : ce qu'il faut remplacer pour que le texte affiché soit celui qui a
     * été tapé si c'est une adresse, sa correction sinon ; ou null si tout est déjà bon.
     *
     * @param enCours le mot en cours de frappe, à la fin de [texte] ; le remplacement n'y touche pas
     */
    fun apresTouche(texte: String, enCours: String): RemplacementFin? {
        if (affiche.isEmpty()) return null
        // Le caractère qui termine le morceau, s'il vient d'être tapé.
        val fin = texte.takeLastWhile { !estCaractereAdresse(it) }
        val fini = fin.isNotEmpty()
        val lu = texte.removeSuffix(fin)
        val suite = suite(lu)
        // Pas dans la suite : le curseur est revenu dans la partie suivie, que l'utilisateur retouche lui-même.
        if (suite == null || !suite.endsWith(enCours)) {
            oublier()
            return null
        }
        val avant = lu.dropLast(suite.length + affiche.length)
        val adresse = estAdresse(avant, suite)
        if (fini || ".." in suite) {
            // Ce ne sera pas un site : on peut séparer.
            corrige = separe ?: corrige
            separe = null
        } else if (suite.any(Char::isLetterOrDigit)) {
            // Quelque chose est collé après le point : c'est peut-être une adresse, dans le doute on ne sépare pas.
            separe = null
        }
        val voulu = if (adresse) tape else corrige
        // « Google.Fr » : majuscule automatique, puisque le clavier croyait commencer une phrase.
        val majusculeAuto = espaceAuto && adresse && fini && suite.length > 1 && suite[0].isUpperCase() && suite[1].isLowerCase()
        val suiteVoulue = if (majusculeAuto) suite.replaceFirstChar(Char::lowercase) else suite
        val change = voulu + suiteVoulue != affiche + suite
        affiche = voulu
        if (fini) oublier()
        return if (change) RemplacementFin(avant.length, voulu + suiteVoulue + fin) else null
    }
}

// Les textes français du contenu : espaces insécables, accents oubliés, mots interdits (docs/recherche-dofus.md, annexe ; BIBLE §0).

export const NBSP = '\u00A0';

/**
 * Met les espaces insécables du français : avant : ; ! ? » %, après «. Ajoute l'espace oubliée après une lettre (« Oh! » → « Oh ! »).
 * Redresse aussi les apostrophes (le jeu entier écrit ' droite) et les points de suspension.
 */
export function insecables(t: string): string {
  return t
    .replace(/’/g, '\'').replace(/\.\.\./g, '…')
    .replace(/«[ \u202F\u00A0]*/g, `«${NBSP}`).replace(/[ \u202F\u00A0]*»/g, `${NBSP}»`)
    .replace(/[ \u202F\u00A0]+([:;!?])/g, `${NBSP}$1`).replace(/(\d)[ \u202F\u00A0]*%/g, `$1${NBSP}%`)
    .replace(/([\p{L})»%…])([:;!?])(?=[\s»)]|$)/gu, `$1${NBSP}$2`)
    .replace(/»\u00A0?([:;!?])/g, `»${NBSP}$1`);
}

export interface DefautTexte { code: 'typographie' | 'accent' | 'mot-interdit'; grave: boolean; message: string; correction: string }

const extrait = (t: string, i: number, n = 1): string => {
  const de = Math.max(0, i - 14), a = Math.min(t.length, i + n + 10);
  return `« ${de ? '…' : ''}${t.slice(de, a).replace(/[\u00A0\u202F]/g, ' ')}${a < t.length ? '…' : ''} »`;
};

// ---------------------------------------------------------------------------------------------------------------------
// Typographie
// ---------------------------------------------------------------------------------------------------------------------

export function verifierTypographie(t: string): DefautTexte[] {
  const d: DefautTexte[] = [];
  const dire = (grave: boolean, message: string, correction: string) => { d.push({ code: 'typographie', grave, message, correction }); };
  const auto = 'Lance « npx tsx outils/typographie.ts » : il les met tout seul.';
  let m = /[ \u202F]([:;!?»])/.exec(t);
  if (m) dire(false, `espace ordinaire avant « ${m[1]} » : ${extrait(t, m.index)}`, `Mets une espace insécable (U+00A0). ${auto}`);
  m = /[\p{L})»…]([:;!?])(?=[\s»)]|$)/u.exec(t);
  if (m) dire(false, `il manque l'espace insécable avant « ${m[1]} » : ${extrait(t, m.index)}`, auto);
  m = /«(?!\u00A0)|[^\u00A0 \u202F]»/.exec(t);
  if (m) dire(false, `guillemet sans son espace insécable : ${extrait(t, m.index)}`, auto);
  if ((t.match(/«/g)?.length ?? 0) !== (t.match(/»/g)?.length ?? 0)) dire(false, 'un guillemet « ouvert n\'est pas refermé (ou l\'inverse)', 'Mets « et » par paires.');
  m = /’/.exec(t);
  if (m) dire(false, `apostrophe courbe : ${extrait(t, m.index)}`, `Le jeu entier écrit l'apostrophe droite ('). ${auto}`);
  m = /\.\.\./.exec(t);
  if (m) dire(false, `trois points au lieu de … : ${extrait(t, m.index)}`, auto);
  m = /"/.exec(t);
  if (m) dire(false, `guillemets droits : ${extrait(t, m.index)}`, 'Écris « … ».');
  m = / {2,}| [.,](?!\d)|^\s|\s$/.exec(t);
  if (m) dire(false, `espace en trop : ${t.trim() === t ? extrait(t, m.index) : 'au bord du texte'}`, 'Retire-la.');
  m = /\b(oeuf|oeufs|boeuf|boeufs|coeur|coeurs|oeil|soeur|soeurs|noeud|noeuds|voeu|voeux|oeuvre|oeuvres|manoeuvre\w*|oeillet\w*|choeur\w*|moeurs|rancoeur)\b/i.exec(t);
  if (m) dire(false, `« ${m[0]} » s'écrit avec œ`, `Écris « ${m[0].replace(/oe/i, x => (x[0] === 'O' ? 'Œ' : 'œ'))} ».`);
  return d;
}

// ---------------------------------------------------------------------------------------------------------------------
// Accents oubliés : seulement des mots qui n'existent jamais sans accent.
// ---------------------------------------------------------------------------------------------------------------------

const ACCENTS: Record<string, string> = Object.fromEntries((
  'tres:très apres:après poele:poêle poeles:poêles rape:râpe meme:même memes:mêmes deja:déjà voila:voilà bientot:bientôt plutot:plutôt aussitot:aussitôt etre:être etait:était etaient:étaient etais:étais '
  + 'epice:épice epices:épices etal:étal etals:étals etoile:étoile etoiles:étoiles legume:légume legumes:légumes creme:crème cremes:crèmes mere:mère meres:mères '
  + 'pere:père peres:pères frere:frère freres:frères derriere:derrière premiere:première premieres:premières derniere:dernière dernieres:dernières lumiere:lumière '
  + 'riviere:rivière matiere:matière maniere:manière poussiere:poussière fete:fête fetes:fêtes tete:tête tetes:têtes bete:bête betes:bêtes fenetre:fenêtre '
  + 'interet:intérêt pret:prêt prets:prêts prete:prête hote:hôte drole:drôle droles:drôles controle:contrôle diplome:diplôme fantome:fantôme patissier:pâtissier '
  + 'patisserie:pâtisserie chateau:château gateau:gâteau gateaux:gâteaux baton:bâton cle:clé cles:clés degats:dégâts recolte:récolte recoltes:récoltes epee:épée '
  + 'ecole:école eclair:éclair eclairs:éclairs epi:épi epis:épis ecaille:écaille ecailles:écailles etable:étable etiquette:étiquette etiquettes:étiquettes '
  + 'equipe:équipe ble:blé pate:pâte pates:pâtes boulangere:boulangère fromagere:fromagère bergere:bergère fermiere:fermière cafe:café epicerie:épicerie '
  + 'desert:désert peche:pêche hopital:hôpital numero:numéro reponse:réponse quete:quête quetes:quêtes cuisiniere:cuisinière theatre:théâtre memoire:mémoire '
  + 'colere:colère siecle:siècle piege:piège pieges:pièges regle:règle regles:règles fidele:fidèle chevre:chèvre chevres:chèvres lievre:lièvre fievre:fièvre '
  + 'caractere:caractère mystere:mystère probleme:problème systeme:système espece:espèce especes:espèces piece:pièce pieces:pièces siege:siège cortege:cortège '
  + 'bonte:bonté sante:santé liberte:liberté qualite:qualité quantite:quantité verite:vérité beaute:beauté moitie:moitié amitie:amitié ecume:écume elan:élan '
  + 'ecorce:écorce epine:épine etrange:étrange echalote:échalote ecoute:écoute etage:étage etages:étages evidemment:évidemment energie:énergie enorme:énorme '
  + 'enormes:énormes egal:égal ete:été etabli:établi eternel:éternel marchande:marchande vegetal:végétal secher:sécher celebre:célèbre metier:métier metiers:métiers '
  + 'reine:reine tete-de:tête-de surement:sûrement dega:déjà la-bas:là-bas celeri:céleri pate-crue:pâte-crue tablee:tablée fournee:fournée fournees:fournées '
  + 'bouchee:bouchée bouchees:bouchées gelee:gelée puree:purée fumee:fumée journee:journée soiree:soirée annee:année annees:années arrivee:arrivée entree:entrée '
  + 'poignee:poignée pincee:pincée maree:marée marees:marées ideee:idée idee:idée idees:idées armee:armée allee:allée vallee:vallée rosee:rosée'
).split(' ').map(x => x.split(':') as [string, string]).filter(([a, b]) => a !== b));

export function verifierAccents(t: string): DefautTexte[] {
  const d: DefautTexte[] = [], vus = new Set<string>();
  const dire = (mot: string, bon: string) => { if (!vus.has(mot)) { vus.add(mot); d.push({ code: 'accent', grave: false, message: `accent oublié : « ${mot} »`, correction: `Écris « ${bon} ».` }); } };
  for (const m of t.matchAll(/[\p{L}]+(?:-[\p{L}]+)*/gu)) {
    const mot = m[0], bon = ACCENTS[mot.toLowerCase()];
    if (bon) dire(mot, mot[0] === mot[0]!.toUpperCase() ? bon[0]!.toUpperCase() + bon.slice(1) : bon);
    else if (mot === 'ca' || mot === 'Ca') dire(mot, mot === 'ca' ? 'ça' : 'Ça');
  }
  const m = /(?:^|[.!?…]\s+|«\u00A0)(A) (?!-t-)(?=\p{Ll})/u.exec(t);
  if (m) dire('A', 'À');
  return d;
}

// ---------------------------------------------------------------------------------------------------------------------
// Mots interdits
// ---------------------------------------------------------------------------------------------------------------------

/** Ne s'écrivent jamais, nulle part : mots d'autres jeux et vraies marques. */
const JAMAIS_JEUX = ('kama kamas zaap zaaps zaapi zaapis havre-sac havre-sacs almanax kolizéum kolizeum percepteur percepteurs glyphe glyphes forgemagie forgemage tacle tacler tacleur '
  + 'prospection érosion pods dofus wakfu waven krosmoz krosmique ankama amakna astrub incarnam bonta brâkmar brakmar pandala frigost ogrine ogrines iop iops crâ crâs sadida sadidas '
  + 'sacrieur sacrieurs eniripsa eniripsas enutrof enutrofs sram srams xélor xelor xélors ecaflip ecaflips féca feca fécas osamodas pandawa pandawas zobal zobals steamer steamers '
  + 'eliotrope eliotropes huppermage huppermages ouginak ouginaks forgelance forgelances bouftou bouftous tofu tofus wabbit wabbits bwork bworks dragodinde dragodindes muldo muldos '
  + 'volkorne volkornes dopeul dopeuls moskito moskitos chafer chafers abraknyde abraknydes kralamoure blop blops craqueleur craqueleurs téléfrag telefrag intaclable inébranlable brokle flamiche').split(' ');
const JAMAIS_MARQUES = ['Monoprix', 'Franprix', 'Vival', 'Spar', 'Leader Price', 'Foir\'Fouille', 'Foirfouille', 'La Foir', 'Noz', 'Aldi', 'Lidl', 'Netto', 'Intermarché', 'Système U', 'Super U',
  'Hyper U', 'Marché U', 'Promocash', 'Costco', 'Auchan', 'Brioche Dorée', 'Brioche dorée', 'Cora', 'Metro', 'Leclerc', 'Carrefour', 'Amazon', 'Grand Frais', '8 à Huit', 'Huit à Huit', 'Ikea',
  'Decathlon', 'Décathlon', 'Fnac', 'Darty', 'Nutella', 'Coca-Cola', 'Coca', 'Pepsi', 'Danone', 'Nestlé', 'Haribo', 'Ferrero', 'Bonne Maman', 'Babybel', 'Boursin', 'Maggi', 'Knorr', 'Panzani',
  'Barilla', 'Lustucru', 'Findus', 'Fleury Michon', 'Herta', 'Cochonou', 'Michelin', 'Tupperware', 'Opinel', 'Tefal', 'Perrier', 'Evian', 'Vittel', 'Orangina', 'Nesquik', 'Banania',
  'McDonald', 'McDo', 'Burger King', 'KFC', 'Uber Eats', 'Deliveroo', 'Haagen', 'Magnum', 'Toblerone', 'Carambar', 'Vache qui rit', 'Kiri', 'Playmobil', 'Lego', 'Biocoop', 'Naturalia', 'Cdiscount', 'Caddie', 'Frigidaire', 'Scotch', 'Sopalin', 'Post-it'];
/** Mots ordinaires qui sentent un autre jeu : interdits seuls dans un nom, à regarder dans une phrase. */
const DOUTEUX = ('puissance sagesse initiative fuite challenge challenges prisme prismes grade grades variante variantes rune runes over exo tactique pesanteur poisse zombie zombies').split(' ');
const NOMS_PRIS = ('bond colère pression flèche-explosive statue zombie barbare économe doume lourd pesanteur poisse puits prisme fuite sagesse initiative puissance action champion casino continent '
  + 'mammouth picard metro proxi match').split(' ');
/** Les jeux de mots validés qui contiennent un mot surveillé. */
const PERMIS = /Proxi-Mite|Promo-Cachalot|Moineau-Prix|Champ-Pignon|Huit-à-Huître/g;

const motEntier = (mot: string, casse: string) => new RegExp(`(?<![\\p{L}\\d-])${mot.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\d]|-\\p{L})`, casse);
const R_JEUX = JAMAIS_JEUX.map(m => [m, motEntier(m, 'iu')] as const);
/** Des marques devenues des mots de tous les jours : on les écrit souvent sans majuscule, et on n'en veut pas davantage. */
const COURANTES = new Set(['Caddie', 'Frigidaire', 'Scotch', 'Sopalin', 'Post-it', 'Tupperware', 'Nutella', 'Lego']);
const R_MARQUES = JAMAIS_MARQUES.map(m => [m, motEntier(m, COURANTES.has(m) ? 'iu' : 'u')] as const);
const R_DOUTEUX = DOUTEUX.map(m => [m, motEntier(m, 'iu')] as const);

export function verifierMots(brut: string, o: { nom?: boolean; zone?: string } = {}): DefautTexte[] {
  const t = brut.normalize('NFC').replace(/[\u00A0\u202F]/g, ' ').replace(PERMIS, '…'), d: DefautTexte[] = [];
  const dire = (grave: boolean, message: string, correction: string) => { d.push({ code: 'mot-interdit', grave, message, correction }); };
  for (const [mot, r] of R_JEUX) if (r.test(t)) dire(true, `« ${mot} » vient d'un autre jeu`, 'Trouve un mot à nous (docs/recherche-dofus.md, annexe).');
  for (const [mot, r] of R_MARQUES) if (r.test(t)) dire(true, `« ${mot} » est une vraie marque`, 'Jamais de vrai nom : garde le jeu de mots, ou change de mot (« croisement » pour un carrefour).');
  if (/(?<![\p{L}\d-])(PA|PM|PO)(?![\p{L}\d-])/u.test(t)) dire(true, '« PA », « PM » ou « PO » vient d\'un autre jeu', 'Chez nous : CM (coups de main), Pas, Rayon.');
  if (/mousquetaire/i.test(t)) dire(true, 'pas de mousquetaire dans Orvane', 'C\'est l\'emblème d\'une enseigne : change de personnage.');
  if (/brioche/i.test(t) && (o.zone === 'patacombes' || /Brochet-Doré/.test(brut))) dire(true, 'jamais « brioche » près du Brochet-Doré', 'On lirait une vraie enseigne : parle de pain, de mie ou de croûte.');
  if (o.nom && NOMS_PRIS.includes(t.trim().toLowerCase().replace(/ /g, '-'))) dire(true, `« ${t.trim()} » ne peut pas être un nom à lui seul`, 'Ce nom existe dans un autre jeu ou sur une devanture : ajoute-lui un jeu de mots.');
  else for (const [mot, r] of R_DOUTEUX) if (r.test(t)) dire(false, `« ${mot} » rappelle un autre jeu`, 'Si c\'est le mot ordinaire dans une phrase, laisse-le ; sinon change-le.');
  return d;
}

export const verifierTexte = (t: string, o: { nom?: boolean; zone?: string } = {}): DefautTexte[] => [...verifierTypographie(t), ...verifierAccents(t), ...verifierMots(t, o)];

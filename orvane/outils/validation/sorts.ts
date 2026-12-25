// Vérificateur de sorts : la logique de l'ancien moteur (ancien/moteur/regles.js, verifierSort et verifierClasse), étendue aux monstres, aux boss
// et aux outils. Écrit à part du moteur exprès : deux lectures du contrat (src/combat/CONTRAT.md) valent mieux qu'une.
import { CLASSES, ELEMENTS, type ClasseId, type Element } from '../../src/types/commun';
import type { Brique, SortDef } from '../../src/types/contenu';
import { slug } from './forme';
import { suggestion, type Gravite } from './rapport';

export interface ProblemeSort { gravite: Gravite; ou: string; message: string; correction: string }
/** classe : sort du grimoire ; famille : recette de famille ; monstre : sort de monstre ou de boss ; outil : Coup d'outil ; commis : sort d'un Commis d'artisan. */
export type GenreSort = 'classe' | 'famille' | 'monstre' | 'outil' | 'commis';

const FORMES = ['case', 'croix', 'rond', 'anneau', 'ligne', 'travers', 'cone', 'demi-rond', 'carre', 'terrain'];
const LANCERS = ['libre', 'ligne', 'diagonale', 'ligne+diagonale'];
const CIBLES = ['ennemi', 'allie', 'combattant', 'caseLibre', 'case', 'soi'];
const ETATS = ['brule', 'ramolli', 'enracine', 'plante', 'glissant', 'derobe', 'nappe', 'fume', 'attendri', 'affine', 'feve', 'maree-haute', 'maree-basse'];
const ETATS_MONSTRES = ['etourdi', 'invulnerable', 'silence', 'marque', 'pesant', 'aveugle'];
const CARACS = ['levure', 'rayon', 'pas', 'cm', 'conservation', 'coupDeMaitre', 'rideau', 'fauxFuyant', 'ouverture', 'degatsPct'];
const CONDITIONS = ['cibleBlessee', 'dansLeDos', 'auContact', 'cibleAffinee', 'mareeHaute', 'mareeBasse', 'buffetComplet', 'cibleTombe'];
const POSES = ['nappe', 'piege', 'fournee', 'graine', 'ustensile'];
const BRIQUES = ['degats', 'soin', 'bouclier', 'pousse', 'attire', 'ramene', 'bond', 'echange', 'dans-le-dos', 'etat', 'retire', 'bonus', 'gainCM', 'entame',
  'rebond', 'renforce', 'si', 'pose', 'invoque'];
const BRIQUES_MONSTRES = ['vole', 'dissipe'];
const CLASSES_SOIN: readonly ClasseId[] = ['patissorcier', 'pateladin'];
const ETATS_SOUTIEN = ['glissant', 'derobe', 'nappe', 'plante', 'maree-haute', 'maree-basse', 'invulnerable'];

/** Niveaux fixes (contrat, décision 9) : emplacement → [sort de base, déclinaison]. */
export const NIVEAUX_EMPLACEMENTS: Record<number, [number, number]> = {
  1: [1, 3], 2: [1, 5], 3: [1, 7], 4: [10, 18], 5: [26, 34], 6: [41, 49], 7: [57, 65], 8: [73, 81], 9: [88, 96], 10: [104, 112], 11: [120, 128],
  12: [135, 143], 13: [151, 159], 14: [167, 175], 15: [182, 190], 16: [200, 200]
};
/** Les pages du carnet de famille, après les seize emplacements du métier. */
const PAGES_DE_FAMILLE = [17, 18, 19, 20];

type TypeChamp = 'texte' | 'nombre' | 'objet' | 'liste' | 'oui-non' | 'texte?' | 'nombre?';
const CHAMPS: Record<string, TypeChamp> = {
  id: 'texte', nom: 'texte', classe: 'texte?', emplacement: 'nombre?', declinaisonDe: 'texte?', niveau: 'nombre', element: 'texte', cm: 'nombre', rayon: 'objet',
  lancer: 'texte', vue: 'oui-non', cible: 'texte', parTour: 'nombre', parCible: 'nombre', relance: 'nombre', relanceInitiale: 'nombre', plafondPose: 'nombre',
  maitre: 'nombre', zone: 'objet', touche: 'texte', effets: 'liste', texte: 'texte', change: 'texte', priorite: 'nombre', icone: 'texte', suitLaMain: 'oui-non'
};
/** Images communes des sorts de monstres (art/listes/icones-sorts.json). */
export const ICONES_SORTS: readonly string[] = ['griffes', 'morsure', 'charge', 'jet', 'crachat', 'cri', 'venin', 'racines', 'carapace', 'soin', 'renfort', 'regard',
  'queue', 'etincelle', 'bond', 'gel'];
/** Toujours exigés, quel que soit le genre de sort. */
const EXIGES = ['id', 'nom', 'niveau', 'element', 'cm', 'rayon', 'lancer', 'vue', 'cible', 'parTour', 'parCible', 'relance', 'relanceInitiale', 'maitre', 'zone', 'touche', 'effets'];
const EXIGES_COMMIS = ['id', 'nom', 'element', 'cm', 'rayon', 'cible', 'effets'];
/** Exigés en plus pour une recette de famille, et pour un sort du grimoire. */
const EXIGES_FAMILLE = ['emplacement', 'declinaisonDe', 'plafondPose', 'texte', 'change'], EXIGES_CLASSE = ['classe', ...EXIGES_FAMILLE];

/** Réglages de chaque brique : obligatoires, puis facultatifs. */
const REGLAGES: Record<string, [string[], string[]]> = {
  degats: [['min', 'max'], ['element', 'maitre', 'puissance']], soin: [['min', 'max'], ['maitre', 'puissance']], bouclier: [['valeur'], ['tours', 'couchesMax', 'couches', 'puissance', 'qui']],
  pousse: [['cases'], []], attire: [['cases'], []], ramene: [['cases'], []], bond: [[], []], echange: [[], []], 'dans-le-dos': [[], []],
  etat: [['etat', 'tours'], ['couches', 'couchesMax', 'valeur', 'puissance']], retire: [['quoi', 'n'], []], bonus: [['carac', 'valeur', 'tours', 'qui'], []], gainCM: [['n'], ['qui']],
  entame: [['part', 'tours'], []], rebond: [['fois', 'rayon', 'part'], []], renforce: [['quoi', 'valeur'], ['tours', 'fois', 'poses']], si: [['condition', 'effets'], ['n']],
  pose: [['quoi'], ['tours', 'declenche', 'zone', 'touche', 'maitre', 'effets', 'victuailles', 'commis', 'nom', 'cuitTout', 'n']], invoque: [['commis'], []],
  vole: [['quoi'], ['n', 'part']], dissipe: [[], ['quoi']]
};

const typeDe = (v: unknown): string => (v === null ? 'rien' : Array.isArray(v) ? 'liste' : typeof v === 'boolean' ? 'oui-non' : typeof v === 'object' ? 'objet' : typeof v === 'number' ? 'nombre' : 'texte');
const entierPositif = (v: unknown): boolean => Number.isInteger(v) && (v as number) >= 0;

/** Toutes les briques, celles des « si », des poses et des Commis comprises. */
export function parcourir(effets: Brique[] | undefined, f: (b: Brique, ou: string) => void, ou = 'effets'): void {
  (effets ?? []).forEach((b, i) => {
    const ici = `${ou}[${i}]`;
    f(b, ici);
    if (!b) return;
    if (b.type === 'si' || b.type === 'pose') parcourir(b.effets, f, `${ici}.effets`);
    if (b.type === 'invoque' || b.type === 'pose') (b.commis?.sorts ?? []).forEach((s, j) => parcourir(s.effets, f, `${ici}.commis.sorts[${j}].effets`));
  });
}
/** Dégâts du sort lui-même et de ses « si » (ceux d'une pose ou d'un Commis visent leur propre camp). */
const degatsDirects = (effets: Brique[] | undefined): boolean => (effets ?? []).some(b => b?.type === 'degats' || (b?.type === 'si' && degatsDirects(b.effets)));
function genreDe(effets: Brique[] | undefined): 'ennemis' | 'allies' | null {
  let attaque = false, soutien = false;
  const voir = (l: Brique[] | undefined) => {
    for (const b of l ?? []) {
      if (!b) continue;
      if (['degats', 'pousse', 'attire', 'retire', 'entame', 'rebond', 'vole'].includes(b.type)) attaque = true;
      else if (['soin', 'bouclier', 'ramene'].includes(b.type) || (b.type === 'bonus' && (b.qui ?? 'cible') === 'cible')) soutien = true;
      else if (b.type === 'etat') { if (ETATS_SOUTIEN.includes(b.etat ?? '')) soutien = true; else attaque = true; }
      else if (b.type === 'si') voir(b.effets);
    }
  };
  voir(effets);
  return attaque === soutien ? null : attaque ? 'ennemis' : 'allies';
}

export function verifierSort(sort: SortDef, genre: GenreSort = 'classe'): ProblemeSort[] {
  const p: ProblemeSort[] = [];
  const faute = (ou: string, message: string, correction: string) => { p.push({ gravite: 'faute', ou, message, correction }); };
  const avis = (ou: string, message: string, correction: string) => { p.push({ gravite: 'avertissement', ou, message, correction }); };
  if (!sort || typeof sort !== 'object' || Array.isArray(sort)) { faute('', 'ce n\'est pas un sort', 'Écris un objet { … }.'); return p; }
  const s = sort as SortDef & Record<string, unknown>, monstre = genre === 'monstre', libre = monstre || genre === 'outil';

  // Champs présents, connus, du bon type
  const exiges = genre === 'commis' ? EXIGES_COMMIS : [...EXIGES, ...(genre === 'classe' ? EXIGES_CLASSE : genre === 'famille' ? EXIGES_FAMILLE : [])];
  for (const k of exiges) if (s[k] === undefined) faute(k, `il manque le champ « ${k} »`, 'Un sort se décrit en entier : rien n\'est sous-entendu (docs/CONTENU.md).');
  for (const [k, v] of Object.entries(s)) {
    const t = CHAMPS[k];
    if (!t) { if (k !== 'qui') faute(k, `le champ « ${k} » n'existe pas dans un sort`, suggestion(k, Object.keys(CHAMPS)).trim() || 'Retire-le.'); continue; }
    if (v === null ? !t.endsWith('?') : typeDe(v) !== t.replace('?', '')) faute(k, `« ${k} » devrait être : ${t.replace('?', ' (ou null)')}`, 'Corrige la valeur.');
  }
  if (p.some(x => x.gravite === 'faute' && ['effets', 'rayon', 'zone'].includes(x.ou))) return p;

  if (![...ELEMENTS, 'N'].includes(s.element)) faute('element', `élément inconnu « ${s.element} »`, 'F, E, T, S, C, ou N pour un sort sans dégâts.');
  if (!(s.cm >= 1 && s.cm <= 7)) faute('cm', `${s.cm} CM`, 'Un sort coûte de 1 à 7 CM.');
  if (s.cm === 7 && genre === 'classe' && s.niveau < 100) faute('cm', '7 CM avant le niveau 100', 'Garde 6 CM au plus.');
  if (s.lancer && !LANCERS.includes(s.lancer)) faute('lancer', `manière de lancer inconnue « ${s.lancer} »`, `Permises : ${LANCERS.join(', ')}.`);
  if (s.cible && !CIBLES.includes(s.cible)) faute('cible', `cible inconnue « ${s.cible} »`, `Permises : ${CIBLES.join(', ')}.`);
  const { min = 0, max = 0 } = s.rayon ?? {};
  if (!entierPositif(min) || !entierPositif(max)) faute('rayon', 'le Rayon se compte en cases entières', 'Deux entiers, 0 ou plus.');
  else if (min > max) faute('rayon', `Rayon à l'envers : ${min} à ${max}`, `Écris min ${max}, max ${min}.`);
  if (s.cible === 'soi' && (min || max)) faute('rayon', 'un sort sur soi n\'a pas de Rayon', 'Mets min 0 et max 0.');
  if ((s.cible === 'ennemi' || s.cible === 'allie') && max === 0) faute('rayon', 'ce sort ne peut atteindre personne (Rayon 0)', 'Donne un Rayon d\'au moins 1.');
  for (const k of ['parTour', 'parCible', 'relance', 'relanceInitiale', 'plafondPose']) if (s[k] !== undefined && !entierPositif(s[k])) faute(k, `« ${k} » doit être un entier, 0 ou plus`, 'Corrige la valeur.');
  const z = s.zone;
  if (z) {
    if (!FORMES.includes(z.forme)) faute('zone.forme', `forme de zone inconnue « ${z.forme} »`, `Permises : ${FORMES.join(', ')}.`);
    if (!entierPositif(z.taille ?? 0) || !entierPositif(z.tailleMin ?? 0)) faute('zone.taille', 'la taille d\'une zone est un entier', 'Corrige-la.');
    else if ((z.tailleMin ?? 0) > (z.taille ?? 0) && z.forme !== 'terrain') faute('zone.tailleMin', 'tailleMin dépasse taille', 'tailleMin est le trou du milieu : plus petit que taille.');
    if (z.forme === 'case' && z.taille) faute('zone.taille', 'une zone « case » n\'a pas de taille', 'Mets 0, ou choisis croix, rond, ligne…');
    if (z.forme !== 'case' && z.forme !== 'terrain' && !z.taille) avis('zone.taille', `une zone « ${z.forme} » de taille 0 ne touche qu'une case`, 'Mets taille 1 ou plus.');
    for (const k of Object.keys(z)) if (!['forme', 'taille', 'tailleMin', 'baisse'].includes(k)) faute(`zone.${k}`, `le champ « ${k} » n'existe pas dans une zone`, 'Retire-le.');
  }
  if (s.touche && s.touche !== 'ennemis' && s.touche !== 'allies') faute('touche', `« ${s.touche} » : qui le sort touche-t-il ?`, 'Écris « ennemis » (attaque) ou « allies » (soutien).');

  // Identifiant et emplacement
  if (genre === 'classe') {
    if (!CLASSES.includes(s.classe as ClasseId)) faute('classe', `classe inconnue « ${s.classe} »`, 'Une des huit classes.');
    const e = s.emplacement ?? -1, nv = NIVEAUX_EMPLACEMENTS[e];
    if (!nv) faute('emplacement', `emplacement ${e}`, 'De 1 à 16.');
    else {
      const attendu = nv[s.declinaisonDe ? 1 : 0];
      if (s.niveau !== attendu) faute('niveau', `niveau ${s.niveau}, mais cet emplacement s'ouvre au niveau ${attendu}`, `Mets ${attendu} (contrat, décision 9).`);
      if (e === 16 && !s.nom.startsWith('Chef-d\'œuvre')) faute('nom', 'le dernier sort s\'appelle « Chef-d\'œuvre … »', 'Commence le nom ainsi.');
    }
  }
  if (genre === 'famille') {
    if (s.classe) faute('classe', `une recette de famille pour « ${s.classe} » seulement`, 'Retire la classe : elle sert à tous les métiers.');
    if (!PAGES_DE_FAMILLE.includes(s.emplacement ?? -1)) faute('emplacement', `emplacement ${s.emplacement}`, `Une page du carnet de famille : ${PAGES_DE_FAMILLE.join(', ')}.`);
  } else if (s.suitLaMain) faute('suitLaMain', 'seule une recette de famille suit l\'élément le plus fort', 'Retire « suitLaMain ».');
  if (genre === 'classe' || genre === 'famille') {
    if (s.declinaisonDe && !s.change?.trim()) faute('change', 'une déclinaison dit ce qui change', 'Une phrase, comparée au sort de base.');
  }
  if (typeof s.id === 'string' && s.nom && genre !== 'commis') {
    const [avant, ...reste] = s.id.split('.');
    if (!reste.length) faute('id', `« ${s.id} » : il manque ce qui est avant le point`, `Écris « ${genre === 'classe' ? s.classe : genre === 'famille' ? genre : 'id-du-monstre'}.${slug(s.nom)} ».`);
    else if (reste.join('.') !== slug(s.nom)) faute('id', `« ${s.id} » ne suit pas le nom « ${s.nom} »`, `Écris « ${avant}.${slug(s.nom)} ».`);
    if (genre === 'famille' && avant !== 'famille') faute('id', `« ${s.id} » n'est pas au carnet de famille`, `Écris « famille.${slug(s.nom)} ».`);
    if (genre === 'classe' && avant !== s.classe) faute('id', `« ${s.id} » n'est pas à la classe « ${s.classe} »`, `Écris « ${s.classe}.${slug(s.nom)} ».`);
  }

  let aDegats = false, aSoin = false;
  parcourir(s.effets, (b, ou) => {
    if (!b || typeof b !== 'object') { faute(ou, 'effet illisible', 'Écris un objet { "type": … }.'); return; }
    const connue = BRIQUES.includes(b.type), reservee = BRIQUES_MONSTRES.includes(b.type);
    if (!connue && !reservee) { faute(ou, `effet inconnu « ${b.type} »`, (suggestion(String(b.type), [...BRIQUES, ...BRIQUES_MONSTRES]).trim() || `Permis : ${BRIQUES.join(', ')}.`)); return; }
    if (reservee && !monstre && !(genre === 'famille' && b.type === 'dissipe')) faute(ou, `« ${b.type} » est réservé aux monstres`, 'Choisis un autre effet.');
    const [obligatoires, facultatifs] = REGLAGES[b.type]!, bb = b as unknown as Record<string, unknown>;
    const puissance = b.puissance !== undefined;
    if (puissance && !libre && genre !== 'commis') faute(ou, '« puissance » est réservée aux monstres et aux outils', 'Écris min et max.');
    if (puissance && !(b.puissance! > 0)) faute(ou, `puissance ${b.puissance}`, 'Une puissance est plus grande que 0 (1 = un coup normal).');
    if (monstre && puissance && b.puissance! > 3) avis(ou, `puissance ${b.puissance} : ce coup enlèverait plus d'un sixième des Victuailles à lui seul`, 'Au-delà de 3, garde-le pour un boss, avec une relance et un avertissement.');
    for (const k of obligatoires) if (bb[k] === undefined && !(puissance && ['min', 'max', 'valeur'].includes(k))) faute(ou, `« ${b.type} » sans « ${k} »`, puissance ? 'Complète-le.' : (libre && ['min', 'max'].includes(k) ? 'Écris « puissance » (multiple du coup de référence).' : 'Complète-le.'));
    for (const k of Object.keys(bb)) if (k !== 'type' && !obligatoires.includes(k) && !facultatifs.includes(k)) faute(`${ou}.${k}`, `« ${k} » n'existe pas dans l'effet « ${b.type} »`, suggestion(k, [...obligatoires, ...facultatifs]).trim() || 'Retire-le.');
    if (monstre && ['degats', 'soin', 'bouclier'].includes(b.type) && !puissance) faute(ou, `« ${b.type} » en valeur brute`, 'Dans une fiche de monstre, tout se dit en « puissance » : la même fiche sert à tous les niveaux.');
    if (b.type === 'degats') {
      aDegats = true;
      if (b.element && b.element !== s.element && genre !== 'outil' && !ou.includes('.commis.')) faute(ou, `dégâts ${b.element} dans un sort ${s.element}`, 'Les dégâts ont l\'élément du sort.');
      if ((b.element as string) === 'N') faute(ou, 'des dégâts ne sont jamais neutres', 'Choisis F, E, T, S ou C.');
      if (!puissance && !(b.min! <= b.max!)) faute(ou, `dégâts à l'envers : ${b.min} à ${b.max}`, 'min ≤ max.');
      if (b.maitre !== undefined && !(Array.isArray(b.maitre) && b.maitre.length === 2 && b.maitre[0]! <= b.maitre[1]!)) faute(ou, 'coup de maître illisible', 'Écris [min, max].');
    }
    if (b.type === 'soin') { aSoin = true; if (!puissance && !(b.min! <= b.max!)) faute(ou, 'soin à l\'envers', 'min ≤ max.'); }
    if (b.type === 'bouclier' && !puissance && !(b.valeur! > 0)) faute(ou, 'bouclier vide', 'Mets une valeur plus grande que 0.');
    if (['pousse', 'attire', 'ramene'].includes(b.type) && b.cases !== undefined && !(Number.isInteger(b.cases) && b.cases >= 1)) faute(ou, `${b.cases} case(s)`, 'Un entier, 1 ou plus.');
    if (b.type === 'etat' && b.etat !== undefined) {
      if (![...ETATS, ...ETATS_MONSTRES].includes(b.etat)) faute(ou, `état inconnu « ${b.etat} »`, (suggestion(b.etat, [...ETATS, ...ETATS_MONSTRES]).trim() || `Permis : ${ETATS.join(', ')}.`));
      else if (ETATS_MONSTRES.includes(b.etat) && !monstre) faute(ou, `l'état « ${b.etat} » est réservé aux monstres`, 'Choisis un autre état.');
      if (b.etat === 'etourdi' && b.tours! > 1) avis(ou, 'un Étourdi de plus d\'un tour prive le joueur de jeu', 'Un tour au plus.');
    }
    if (b.type === 'bonus') {
      if (b.carac !== undefined && ![...CARACS, ...(monstre ? ['remontant'] : [])].includes(b.carac)) faute(ou, `caractéristique inconnue « ${b.carac} »`, `Permises : ${CARACS.join(', ')}.`);
      if (b.carac === 'ouverture') faute(ou, 'un bonus d\'Ouverture ne fait rien en combat', 'L\'ordre de jeu est fixé au début : choisis une autre caractéristique.');
      if (b.qui !== undefined && !['soi', 'allies', 'cible', ...(monstre ? ['ennemis'] : [])].includes(b.qui)) faute(ou, `« qui » : ${b.qui}`, 'soi, allies ou cible.');
    }
    if (b.type === 'gainCM' && b.qui !== undefined && b.qui !== 'soi' && b.qui !== 'allies') faute(ou, 'gainCM : pour qui ?', 'soi ou allies.');
    if (b.type === 'si') {
      if (b.condition !== undefined && !CONDITIONS.includes(b.condition)) faute(ou, `condition inconnue « ${b.condition} »`, (suggestion(b.condition, CONDITIONS).trim() || `Permises : ${CONDITIONS.join(', ')}.`));
      if (b.condition === 'cibleAffinee' && b.n === undefined) faute(ou, 'cibleAffinee sans « n »', 'Dis combien de couches d\'Affiné.');
    }
    if (b.type === 'pose') {
      if (b.quoi !== undefined && !POSES.includes(b.quoi)) faute(ou, `on ne pose pas « ${b.quoi} »`, `Permis : ${POSES.join(', ')}.`);
      if (b.quoi === 'nappe' && b.declenche !== undefined && !['debut', 'entree', 'fin'].includes(b.declenche)) faute(ou, `déclenchement inconnu « ${b.declenche} »`, 'debut, entree ou fin.');
      if (b.touche !== undefined && b.touche !== 'ennemis' && b.touche !== 'allies') faute(ou, 'la pose touche qui ?', 'ennemis ou allies.');
      if (b.touche === 'allies' && degatsDirects(b.effets)) faute(ou, 'une pose qui fait des dégâts ne touche que les ennemis', 'Mets touche « ennemis » (contrat, décision 2).');
    }
    if (b.type === 'retire' && b.quoi !== undefined && b.quoi !== 'cm' && b.quoi !== 'pas') faute(ou, `on ne retire pas « ${b.quoi} »`, 'cm ou pas.');
    if (b.type === 'vole') {
      if (!['cm', 'pas', 'victuailles'].includes(b.quoi ?? '')) faute(ou, `on ne vole pas « ${b.quoi} »`, 'cm, pas ou victuailles.');
      if ((b.quoi === 'cm' || b.quoi === 'pas') && !(b.n! >= 1)) faute(ou, 'combien en vole-t-il ?', 'Ajoute « n » (1 ou 2).');
    }
    if (b.type === 'dissipe' && b.quoi !== undefined && !['bonus', 'boucliers', 'etats', 'tout'].includes(b.quoi)) faute(ou, `on ne dissipe pas « ${b.quoi} »`, 'bonus, boucliers, etats ou tout.');
    if ((b.type === 'invoque' || b.type === 'pose') && b.commis) {
      const c = b.commis as unknown as Record<string, unknown>;
      for (const k of ['nom', 'cm', 'pas']) if (c[k] === undefined) faute(ou, `Commis sans « ${k} »`, 'Complète sa fiche.');
      if (c.victuailles === undefined && c.victuaillesPuissance === undefined) faute(ou, 'Commis sans Victuailles', monstre ? 'Écris victuaillesPuissance (multiple de H).' : 'Écris victuailles.');
      if (monstre && c.victuaillesPuissance === undefined) faute(ou, 'Commis de monstre en Victuailles brutes', 'Écris victuaillesPuissance : 0,4 = deux cinquièmes d\'un monstre normal.');
      (b.commis.sorts ?? []).forEach((k, i) => {
        for (const x of verifierSort(k, monstre ? 'monstre' : 'commis')) {
          // Le sort d'un Commis de monstre n'a pas besoin de tous les champs : le moteur les complète.
          if (monstre && x.message.startsWith('il manque') && !EXIGES_COMMIS.includes(x.ou)) continue;
          p.push({ ...x, ou: `${ou}.commis.sorts[${i}].${x.ou}` });
        }
      });
    }
  });

  if (aDegats) {
    if (s.element === 'N' && genre !== 'outil') faute('element', 'un sort neutre ne fait pas de dégâts', 'Choisis F, E, T, S ou C.');
    if (s.touche !== 'ennemis' && degatsDirects(s.effets)) faute('touche', 'un sort qui fait des dégâts touche les ennemis', 'Mets touche « ennemis » : les zones de dégâts n\'atteignent jamais les siens.');
    if (!(s.parTour > 0 || s.parCible > 0 || s.relance > 0)) faute('parTour', 'aucune limite de lancer', 'Mets parTour (2 à 3 CM : 2 ou 3 ; 4 CM et plus : 1).');
  }
  if (!degatsDirects(s.effets) && s.touche === 'ennemis') {
    const g = genreDe(s.effets);
    if (g === 'allies' || (!g && (s.cible === 'allie' || s.cible === 'soi') && (!z?.forme || z.forme === 'case')))
      faute('touche', 'ce sort de soutien touche les ennemis : il ne ferait rien', 'Mets touche « allies ».');
  }
  if (aSoin && (genre === 'famille' || (genre === 'classe' && !CLASSES_SOIN.includes(s.classe!)))) faute('effets', 'seuls le Pâtissorcier et le Pâtéladin soignent', 'Remplace le soin par un bouclier ou un bonus.');
  if (!aDegats && !aSoin && s.maitre) faute('maitre', 'coup de maître sans dégâts ni soin', 'Mets maitre 0.');
  if (!(s.maitre >= 0 && s.maitre <= 25) && s.maitre !== undefined) faute('maitre', `coup de maître à ${s.maitre} %`, 'De 0 à 25.');

  if (s.icone !== undefined && !ICONES_SORTS.includes(s.icone)) faute('icone', `image de sort inconnue « ${s.icone} »`, (suggestion(s.icone, ICONES_SORTS).trim() || `Permises : ${ICONES_SORTS.join(', ')}.`));
  if (monstre) {
    if (s.vue === false && max > 1 && aDegats) avis('vue', 'ce coup traverse les murs : se cacher ne sert plus à rien', 'Mets vue true, sauf si c\'est le sujet du monstre.');
    if (aDegats && s.cm >= 5 && !s.relance && s.parTour !== 1) avis('parTour', `un coup à ${s.cm} CM peut être lancé plusieurs fois par tour`, 'Mets parTour 1.');
    if (s.priorite !== undefined && !(s.priorite >= 0.1 && s.priorite <= 5)) avis('priorite', `priorité ${s.priorite}`, '1 = normale, 2 = dès que possible.');
  }
  return p;
}

const elementsDegats = (s: SortDef): Set<Element> => {
  const els = new Set<Element>();
  parcourir(s.effets, b => { if (b?.type === 'degats') els.add((b.element ?? s.element) as Element); });
  return els;
};
/** Emplacements qui offrent des dégâts de chaque élément au niveau donné (sort ou déclinaison). */
export function couverture(sorts: SortDef[], niveau: number): Record<Element, number> {
  const c: Record<Element, number> = { F: 0, E: 0, T: 0, S: 0, C: 0 };
  for (let e = 1; e <= 16; e++) {
    const offre = new Set<Element>();
    for (const s of sorts) if (s.emplacement === e && s.niveau <= niveau) for (const x of elementsDegats(s)) offre.add(x);
    for (const x of offre) c[x]++;
  }
  return c;
}
/** Les seuils du contrat §4 pour le grimoire d'une classe. */
export function verifierGrimoireDeClasse(classe: string, sorts: SortDef[]): string[] {
  const pb: string[] = [];
  for (const [niveau, mini] of [[34, 1], [81, 2], [200, 4]] as const) {
    const c = couverture(sorts, niveau);
    for (const e of ELEMENTS) if (c[e] < mini) pb.push(`${classe} : au niveau ${niveau}, ${c[e]} emplacement(s) en ${e} (${mini} au moins)`);
    if (niveau === 200 && ELEMENTS.filter(e => c[e] >= 5).length < 3) pb.push(`${classe} : au niveau 200, moins de trois éléments à 5 emplacements`);
  }
  return pb;
}

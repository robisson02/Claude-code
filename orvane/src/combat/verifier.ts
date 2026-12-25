// Le vérificateur du contenu : un sort contre le contrat (§3, §4), une classe contre les seuils du §4.
import type { Brique, SortDef } from '../types/contenu';
import {
  BRIQUES_MONSTRE, CARACS_BONUS, CIBLES, CLASSES_SOIN, CONDITIONS, ELEMENTS_SORT, ETATS, ETATS_CONTRAT, FORMES, LANCERS, NIVEAUX_EMPLACEMENTS,
  POSES, TYPES_BRIQUES
} from './constantes';
import { aDegatsDirects, parcourirBriques, soutienOuAttaque } from './sorts';

/** Les champs du §3 et leur type (« ? » : peut valoir null). */
const CHAMPS: Record<string, string> = {
  id: 'string', classe: 'string?', emplacement: 'number?', declinaisonDe: 'string?', niveau: 'number', nom: 'string',
  element: 'string', cm: 'number', rayon: 'object', lancer: 'string', vue: 'boolean', cible: 'string', parTour: 'number', parCible: 'number',
  relance: 'number', relanceInitiale: 'number', plafondPose: 'number', maitre: 'number', zone: 'object', touche: 'string', effets: 'array',
  texte: 'string', change: 'string'
};
const TOUJOURS = ['id', 'nom', 'element', 'cm', 'rayon', 'cible', 'effets'];
/** Champs des sorts d'artisans qu'un sort de monstre ou d'outil peut laisser de côté. */
const FACULTATIFS = ['classe', 'emplacement', 'declinaisonDe', 'plafondPose', 'texte', 'change'];
const PARAMS: Partial<Record<Brique['type'], (keyof Brique)[]>> = {
  degats: ['min', 'max'], soin: ['min', 'max'], bouclier: ['valeur'], pousse: ['cases'], attire: ['cases'], ramene: ['cases'],
  etat: ['etat', 'tours'], retire: ['quoi', 'n'], bonus: ['carac', 'valeur', 'tours', 'qui'], gainCM: ['n'], entame: ['part', 'tours'],
  rebond: ['fois', 'rayon', 'part'], renforce: ['quoi', 'valeur'], si: ['condition', 'effets'], pose: ['quoi'], invoque: ['commis'], vole: ['quoi']
};

/** « Mie-raille » → « mie-raille » ; « Coup d'outil » → « coup-d-outil ». */
export function slug(nom: string): string {
  return String(nom || '').toLowerCase().replace(/œ/g, 'oe').replace(/æ/g, 'ae').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
}
function typeOk(v: unknown, t: string): boolean {
  const nul = t.endsWith('?'), base = nul ? t.slice(0, -1) : t;
  if (v === null) return nul;
  if (base === 'array') return Array.isArray(v);
  if (base === 'object') return !!v && typeof v === 'object' && !Array.isArray(v);
  return typeof v === base && (base !== 'number' || Number.isFinite(v));
}
const entierPositif = (v: unknown): boolean => Number.isInteger(v) && (v as number) >= 0;

export interface OptionsVerification {
  /** false : seulement les valeurs, pas les champs manquants (c'est ce que fait creerCombat). */
  presence?: boolean;
  /** Sort de monstre, de boss ou d'outil : `puissance`, états et briques du jeu complet permis. */
  monstre?: boolean;
  /** Sort d'un Commis : au même format, sans emplacement. */
  commis?: boolean;
}

/** Problèmes d'un sort, en français ; liste vide si tout va bien. */
export function verifierSort(sort: SortDef, opts: OptionsVerification = {}): string[] {
  if (!sort || typeof sort !== 'object') return ['sort absent'];
  const s = sort as SortDef & Record<string, unknown>, p: string[] = [], nom = s.id || s.nom || '?';
  const pb = (m: string) => { p.push(nom + ' : ' + m); };
  const presence = opts.presence !== false && !opts.commis, outil = s.emplacement === 0, libre = !!opts.monstre || outil, famille = !s.classe && (s.emplacement || 0) > 16;
  for (const k of TOUJOURS) if (s[k] === undefined) pb('champ manquant « ' + k + ' »');
  for (const k in CHAMPS) {
    if (s[k] === undefined) { if (presence && !TOUJOURS.includes(k) && !(opts.monstre && FACULTATIFS.includes(k))) pb('champ manquant « ' + k + ' »'); continue; }
    if (!typeOk(s[k], CHAMPS[k]!)) pb('champ « ' + k + ' » : ' + CHAMPS[k]!.replace('?', ' ou null') + ' attendu');
  }
  if (s.element && !ELEMENTS_SORT.includes(s.element)) pb('élément inconnu ' + s.element);
  if (s.cm !== undefined && (s.cm < 1 || s.cm > 7)) pb('coût hors de 1 à 7 CM');
  if (s.cm === 7 && !opts.monstre && (s.niveau || 0) < 100) pb('7 CM avant le niveau 100');
  if (s.lancer && !LANCERS.includes(s.lancer)) pb('manière de lancer inconnue ' + s.lancer);
  if (s.cible && !CIBLES.includes(s.cible)) pb('cible inconnue ' + s.cible);
  if (s.rayon && typeof s.rayon === 'object') {
    if (!entierPositif(s.rayon.min ?? 0) || !entierPositif(s.rayon.max ?? 0)) pb('rayon : min et max entiers, 0 ou plus');
    else if ((s.rayon.min || 0) > (s.rayon.max || 0)) pb('rayon : min > max');
  }
  for (const k of ['parTour', 'parCible', 'relance', 'relanceInitiale', 'plafondPose']) if (s[k] !== undefined && !entierPositif(s[k])) pb(k + ' : entier, 0 ou plus');
  const z = s.zone;
  if (z && z.forme && !FORMES.includes(z.forme)) pb('forme de zone inconnue ' + z.forme);
  if (z && ((z.taille !== undefined && !entierPositif(z.taille)) || ((z.tailleMin || 0) > (z.taille || 0) && z.forme !== 'case' && z.forme !== 'terrain'))) pb('zone : taille entière, tailleMin ≤ taille');
  if (s.touche && s.touche !== 'ennemis' && s.touche !== 'allies') pb('touche doit valoir « ennemis » ou « allies »');
  if (s.classe && !opts.commis) verifierEmplacement(s, pb);
  else if (presence && typeof s.id === 'string' && s.nom && s.id.slice(s.id.indexOf('.') + 1) !== slug(s.nom)) pb('id « ' + s.id + ' » : « ….' + slug(s.nom) + ' » attendu');

  let aDegats = false, aSoin = false;
  parcourirBriques(s.effets, b => {
    if (!b || typeof b !== 'object') { pb('brique absente'); return; }
    if (BRIQUES_MONSTRE.includes(b.type)) { if (!opts.monstre && !(famille && b.type === 'dissipe')) pb('brique ' + b.type + ' réservée aux monstres'); }
    else if (!TYPES_BRIQUES.includes(b.type)) { pb('brique inconnue ' + b.type); return; }
    const puissance = b.puissance !== undefined && (b.type === 'degats' || b.type === 'soin' || b.type === 'bouclier');
    if (puissance && !libre) pb('brique ' + b.type + ' : « puissance » est réservée aux monstres et aux outils');
    if (puissance && !(b.puissance! > 0)) pb('brique ' + b.type + ' : puissance > 0');
    if (!puissance) for (const k of PARAMS[b.type] ?? []) if (b[k] === undefined) pb('brique ' + b.type + ' sans « ' + k + ' »');
    if (b.type === 'degats') {
      aDegats = true;
      if (b.element && s.element && b.element !== s.element && !outil) pb('brique de dégâts d\'un autre élément que le sort');
      if ((b.element as string) === 'N') pb('une brique de dégâts n\'est jamais N');
      if (!puissance && !(b.min! <= b.max!)) pb('dégâts min > max');
      if (b.maitre !== undefined && !(Array.isArray(b.maitre) && b.maitre.length === 2 && b.maitre[0] <= b.maitre[1])) pb('maitre des dégâts : [min, max]');
    }
    if (b.type === 'soin') { aSoin = true; if (!puissance && !(b.min! <= b.max!)) pb('soin min > max'); }
    if (b.type === 'bouclier' && !puissance && !(b.valeur! > 0)) pb('bouclier : valeur > 0');
    if ((b.type === 'pousse' || b.type === 'attire' || b.type === 'ramene') && b.cases !== undefined && !(Number.isInteger(b.cases) && b.cases >= 1)) pb(b.type + ' : cases entier, 1 ou plus');
    if (b.type === 'etat' && b.etat !== undefined && !(opts.monstre ? ETATS : ETATS_CONTRAT).includes(b.etat)) pb((ETATS.includes(b.etat) ? 'état réservé aux monstres ' : 'état inconnu ') + b.etat);
    if (b.type === 'bonus') verifierBonus(b, !!opts.monstre, pb);
    if (b.type === 'bouclier' && b.qui !== undefined && b.qui !== 'soi') pb('bouclier : qui = soi, ou rien');
    if (b.poses && !(b.type === 'renforce' && b.quoi?.startsWith('famille:'))) pb('poses : seulement pour un « renforce » d\'une famille');
    if (b.type === 'gainCM' && b.qui !== undefined && b.qui !== 'soi' && b.qui !== 'allies') pb('gainCM : qui = soi ou allies');
    if (b.type === 'si' && b.condition !== undefined && !CONDITIONS.includes(b.condition)) pb('condition inconnue ' + b.condition);
    if (b.type === 'si' && b.condition === 'cibleAffinee' && b.n === undefined) pb('condition cibleAffinee sans « n »');
    if (b.type === 'pose') {
      if (b.quoi !== undefined && !POSES.includes(b.quoi)) pb('pose inconnue ' + b.quoi);
      if (b.quoi === 'nappe' && b.declenche !== undefined && !['debut', 'entree', 'fin'].includes(b.declenche)) pb('nappe : declenche = debut, entree ou fin');
      if (b.touche !== undefined && b.touche !== 'ennemis' && b.touche !== 'allies') pb('pose : touche doit valoir « ennemis » ou « allies »');
      if (b.touche === 'allies' && aDegatsDirects(b.effets)) pb('un objet qui fait des dégâts touche les ennemis');
    }
    if (b.type === 'retire' && b.quoi !== undefined && b.quoi !== 'cm' && b.quoi !== 'pas') pb('retrait de « cm » ou « pas » seulement');
    if (b.type === 'vole' && !['cm', 'pas', 'victuailles'].includes(b.quoi ?? '')) pb('vol de « cm », « pas » ou « victuailles » seulement');
    if (b.type === 'dissipe' && b.quoi !== undefined && !['bonus', 'boucliers', 'etats', 'tout'].includes(b.quoi)) pb('dissipe : bonus, boucliers, etats ou tout');
    if (b.type === 'invoque' && b.commis && typeof b.commis === 'object') {
      const c = b.commis as unknown as Record<string, unknown>;
      for (const k of ['nom', 'victuailles', 'cm', 'pas']) if (c[k] === undefined && !(k === 'victuailles' && c.victuaillesPuissance !== undefined)) pb('Commis sans « ' + k + ' »');
    }
    if ((b.type === 'invoque' || b.type === 'pose') && Array.isArray(b.commis?.sorts)) {
      for (const k of b.commis.sorts) for (const m of verifierSort(k, { commis: true, monstre: !!opts.monstre })) p.push(nom + ' › ' + m);
    }
  });
  if (aDegats) {
    if (s.element === 'N' && !outil) pb('un sort N ne fait pas de dégâts');
    if ((s.touche || 'ennemis') !== 'ennemis' && aDegatsDirects(s.effets)) pb('un sort qui fait des dégâts touche les ennemis');
    if (!((s.parTour || 0) > 0 || (s.parCible || 0) > 0 || (s.relance || 0) > 0)) pb('sort de dégâts sans aucune limite');
  }
  // Décision 2 : un sort de soutien touche les alliés, sinon il ne fait rien.
  if (!aDegatsDirects(s.effets) && s.touche === 'ennemis') {
    const genre = soutienOuAttaque(s.effets);
    if (genre === 'allies' || (!genre && (s.cible === 'allie' || s.cible === 'soi') && (!z?.forme || z.forme === 'case')))
      pb('un sort de soutien touche les alliés (touche « allies ») : avec « ennemis », il ne fait rien');
  }
  if (aSoin && s.classe && !CLASSES_SOIN.includes(s.classe)) pb('brique soin hors Pâtissorcier et Pâtéladin');
  if (!aDegats && !aSoin && (s.maitre || 0) !== 0) pb('maitre doit valoir 0 sans dégâts ni soin');
  if ((s.maitre || 0) > 25 || (s.maitre || 0) < 0) pb('maitre hors de 0 à 25');
  return p;
}

function verifierBonus(b: Brique, monstre: boolean, pb: (m: string) => void): void {
  if (b.carac !== undefined && !CARACS_BONUS.includes(b.carac) && !(monstre && b.carac === 'remontant')) pb('carac de bonus inconnue ' + b.carac);
  if (b.carac === 'ouverture') pb('bonus d\'Ouverture sans effet en combat (l\'ordre de jeu est fixé au début, partie 3.4)');
  if (b.qui !== undefined && !['soi', 'allies', 'cible'].includes(b.qui) && !(monstre && b.qui === 'ennemis')) pb('bonus : qui = soi, allies ou cible');
}

function verifierEmplacement(s: SortDef, pb: (m: string) => void): void {
  const e = s.emplacement;
  if (!Number.isInteger(e) || e! < 0 || e! > 16) pb('emplacement : 0 (Coup d\'outil) ou 1 à 16');
  else {
    const nv = NIVEAUX_EMPLACEMENTS[e!]![s.declinaisonDe ? 1 : 0];
    if (e !== 0 && s.niveau !== nv) pb('niveau ' + s.niveau + ' : l\'emplacement ' + e + (s.declinaisonDe ? ' (déclinaison)' : '') + ' se débloque au niveau ' + nv + ' (décision 9)');
    if (e === 16 && !String(s.nom || '').startsWith('Chef-d\'œuvre')) pb('un sort de l\'emplacement 16 s\'appelle « Chef-d\'œuvre … »');
    if (e === 0 && s.declinaisonDe) pb('le Coup d\'outil n\'a pas de déclinaison');
  }
  if (typeof s.id === 'string' && s.nom && s.id !== s.classe + '.' + slug(s.nom)) pb('id « ' + s.id + ' » : « ' + s.classe + '.' + slug(s.nom) + ' » attendu (classe + nom sans accents)');
}

type Couverture = Record<string, number>;
/** Les seuils du §4 pour les sorts d'une ou plusieurs classes (le Coup d'outil n'y entre pas). */
export function verifierClasse(sorts: SortDef[]): { ok: boolean; problemes: string[]; couverture: Record<string, Record<number, Couverture>> } {
  const problemes: string[] = [], couverture: Record<string, Record<number, Couverture>> = {}, noms = new Map<string, string>();
  const parClasse = new Map<string, SortDef[]>();
  for (const s of sorts ?? []) {
    problemes.push(...verifierSort(s));
    if (!s || s.emplacement === 0) continue;
    if (noms.has(s.nom)) problemes.push('nom « ' + s.nom + ' » en double (' + noms.get(s.nom) + ' et ' + s.id + ') : les noms sont uniques dans tout le jeu');
    else noms.set(s.nom, s.id);
    const cl = String(s.classe);
    parClasse.set(cl, [...(parClasse.get(cl) ?? []), s]);
  }
  const elementsDegats = (s: SortDef): Set<string> => {
    const els = new Set<string>();
    parcourirBriques(s.effets, b => { if (b.type === 'degats') els.add(b.element || s.element); });
    return els;
  };
  for (const [cl, liste] of parClasse) {
    const emp = new Map<number, { base: SortDef[]; decl: SortDef[] }>();
    for (const s of liste) {
      const e = emp.get(s.emplacement!) ?? { base: [], decl: [] };
      (s.declinaisonDe ? e.decl : e.base).push(s);
      emp.set(s.emplacement!, e);
    }
    for (let i = 1; i <= 16; i++) {
      const e = emp.get(i);
      if (!e || e.base.length !== 1) problemes.push(cl + ' : emplacement ' + i + ' : ' + (e ? e.base.length : 0) + ' sort de base (1 attendu)');
      if (e && e.decl.length > 1) problemes.push(cl + ' : emplacement ' + i + ' : ' + e.decl.length + ' déclinaisons (1 au plus)');
      if (e && e.base.length === 1) for (const d of e.decl) if (d.declinaisonDe !== e.base[0]!.id) problemes.push(d.id + ' : declinaisonDe doit valoir « ' + e.base[0]!.id + ' »');
    }
    const parNiveau: Record<number, Couverture> = {};
    for (const [L, mini] of [[34, 1], [81, 2], [200, 4]] as const) {
      const c: Couverture = { F: 0, E: 0, T: 0, S: 0, C: 0 };
      for (const e of emp.values()) {
        const offre = new Set<string>();
        for (const s of [...e.base, ...e.decl]) if ((s.niveau || 1) <= L) for (const x of elementsDegats(s)) offre.add(x);
        for (const x of offre) if (c[x] !== undefined) c[x]++;
      }
      parNiveau[L] = c;
      for (const x in c) if (c[x]! < mini) problemes.push(cl + ' : au niveau ' + L + ', ' + c[x] + ' emplacement(s) en ' + x + ' (' + mini + ' au moins)');
      if (L === 200 && Object.values(c).filter(n => n >= 5).length < 3) problemes.push(cl + ' : au niveau 200, moins de 3 éléments à 5 emplacements ou plus');
    }
    couverture[cl] = parNiveau;
  }
  return { ok: !problemes.length, problemes, couverture };
}

// Ce que l'ordinateur sait au moment de choisir : les combattants qu'il voit, le danger de chaque case, le prix du sol.
// Les grilles sont des tableaux typés gardés d'un appel à l'autre : l'IA ne joue qu'un combattant à la fois.
import type { Case, Element } from '../../types/commun';
import type { Brique, ZoneSort } from '../../types/contenu';
import { DIRS } from '../base';
import { bouclierTotal, caracEff, etatDe, maxVictuailles, sommeBonus } from '../combattants';
import { CONST } from '../constantes';
import { baisseZone } from '../degats';
import { casesZone, estCachePour, filtreTouche, grilleVue, terrainXY, vueLibre, type CarteEtat } from '../grille';
import type { Acteur, Etat, Sort } from '../interne';
import { courbe } from '../monstres';
import { contientType, parcourirBriques, rayonMax } from '../sorts';

/** Coup de référence au niveau 2, sur lequel les poids de l'IA ont été réglés. */
const COUP_DE_BASE = 7;
export const LOIN = 999;

export interface Menace { e: Acteur; x: number; y: number; rayon: number; portee: number; degats: number }

export interface Savoir {
  etat: Etat;
  c: Acteur;
  largeur: number;
  hauteur: number;
  /** Échelle des valeurs : 1 au niveau 2, puis comme les coups de référence. */
  k: number;
  /** Tous ceux qu'il voit ; lui-même est le premier. */
  tous: Acteur[];
  /** Case → indice dans `tous` + 1 (0 : personne). Lui-même n'y est pas : l'IA imagine d'autres cases. */
  qui: Int16Array;
  /** Ce qui coupe la vue, sans lui. */
  vue: Uint8Array;
  /** 1 : on n'y marche pas. */
  murs: Uint8Array;
  ennemis: Acteur[];
  /** Ceux qui valent un coup (tous, si aucun n'en vaut) : c'est d'eux qu'on s'approche. Un tas ou une borne sans intérêt n'arrête personne en chemin. */
  vises: Acteur[];
  allies: Acteur[];
  menaces: Menace[];
  /** Intérêt de chaque combattant de `tous` (1 : normal). */
  interet: Float64Array;
  /** Ce que coûte le fait de finir son tour sur chaque case : nappes adverses, attaques annoncées. */
  sol: Float64Array;
  /** La part de `sol` qui vient des attaques annoncées. Elles tombent après son tour : il peut frapper de là, puis s'en aller. */
  annonce: Float64Array;
  /** Pas à faire pour sortir des cases annoncées ; 0 ailleurs. */
  sortie: Int16Array;
  /** Pas à faire pour toucher l'ennemi le plus proche. */
  marche: Int16Array;
  fragile: Acteur | null;
  /** Commande que la brigade essaie de tenir ; elle y renonce si le service traîne. */
  regle: string | null;
  /** 1 au début, 0 quand le combat s'éternise : plus personne ne se cache, il faut bien finir. */
  prudence: number;
}
const PATIENCE = { commande: 10, prudence: 10, courage: 24 };

// ---------------------------------------------------------------------------------------------------------------------
// Analyse d'un sort, faite une fois
// ---------------------------------------------------------------------------------------------------------------------

export interface Analyse {
  degats: boolean;
  soin: boolean;
  offensif: boolean;
  soutien: boolean;
  pose: Brique | null;
  invoque: boolean;
  bond: boolean;
  /** Il ne fait que déplacer le lanceur : il s'approche avant de frapper, il se sauve après. */
  depart: boolean;
  /** Il change quelqu'un de place : on vise les combattants eux-mêmes, amis ou ennemis. */
  place: boolean;
  /** Il frappe plus fort dans le dos. */
  dos: boolean;
  /** Sa valeur dépend de la case d'où il part (zone orientée, dos, contact, poussée, entrave…). */
  position: boolean;
  /** Cases autour de la cible où il peut être utile de viser. */
  etendue: number;
  /** Portée de ses dégâts, poses et Commis compris. */
  frappe: boolean;
  /** Ordre dans le tour : 0 se préparer, 1 affaiblir, 2 frapper. */
  ordre: 0 | 1 | 2;
}
const analyses = new WeakMap<Sort, Analyse>();
const ORIENTEES = ['ligne', 'travers', 'cone', 'demi-rond'];

export function analyser(s: Sort): Analyse {
  let a = analyses.get(s);
  if (a) return a;
  const types = new Set<string>(), directs: Brique[] = [];
  const voir = (effets: Brique[] | undefined) => { for (const b of effets ?? []) { types.add(b.type); directs.push(b); if (b.type === 'si') { types.add('si:' + b.condition); voir(b.effets); } } };
  voir(s.effets);
  const pose = directs.find(b => b.type === 'pose') ?? null, a_ = (...t: string[]) => t.some(x => types.has(x));
  let zonePose = 0;
  for (const b of directs) if (b.type === 'pose') zonePose = Math.max(zonePose, b.zone?.taille || 0);
  const taille = s.zone.forme === 'case' ? 0 : s.zone.taille, degats = a_('degats');
  // Enraciner ou ralentir ne vaut que si l'ennemi n'arrive plus jusqu'à soi : tout dépend d'où l'on tire.
  const entrave = directs.some(b => (b.type === 'etat' && (b.etat === 'enracine' || b.etat === 'ramolli')) || (b.type === 'retire' && b.quoi !== 'cm'));
  const affaiblit = directs.some(b => (b.type === 'etat' && (b.etat === 'attendri' || b.etat === 'marque')) || (b.type === 'bonus' && b.qui !== 'soi' && (b.valeur ?? 0) < 0));
  a = {
    degats, soin: a_('soin'), pose, invoque: a_('invoque'), bond: a_('bond'), depart: !degats && a_('bond', 'echange', 'dans-le-dos'), place: a_('echange', 'dans-le-dos', 'ramene'), dos: a_('si:dansLeDos'),
    offensif: s.touche !== 'allies' && a_('degats', 'etat', 'retire', 'pousse', 'attire', 'entame', 'vole', 'dissipe', 'bonus'),
    soutien: s.touche === 'allies' || a_('soin', 'bouclier'),
    position: entrave || ORIENTEES.includes(s.zone.forme) || a_('si:dansLeDos', 'si:auContact', 'pousse', 'attire', 'bond', 'echange', 'dans-le-dos', 'ramene') || (s.cible === 'soi' && taille > 0),
    etendue: pose ? Math.max(1, taille, zonePose) : ORIENTEES.includes(s.zone.forme) ? 1 : taille,
    frappe: contientType(s.effets, ['degats']),
    ordre: degats ? 2 : affaiblit || a_('attire') ? 1 : a_('gainCM', 'renforce', 'bonus') ? 0 : 2
  };
  analyses.set(s, a);
  return a;
}
/** Ceux qui vont chercher l'ennemi ; les autres gardent leurs distances. */
export const approche = (c: Acteur): boolean => c.comportement === 'colle' || c.comportement === 'embusque';
/** Part du danger comptée selon le comportement : aller au contact fait partie du métier de « colle ». */
const PEUR: Record<string, number> = { colle: 0.15, tire: 0.45, soutien: 0.5, soigne: 0.5, embusque: 0.3, invoque: 0.55, fuit: 0.7, immobile: 0 };
export const peurDe = (c: Acteur): number => (PEUR[c.comportement] ?? 0.3) * (1 + 0.6 * (1 - c.victuailles / Math.max(1, c.victuaillesMax)));

/** Tout ce qu'un combattant pourrait faire comme dégâts en un tour, avec son meilleur sort. */
export function degatsParTour(e: Acteur): number {
  const levure = caracEff(e, 'levure'), cm = Math.max(1, e.cmBase);
  let best = 0;
  for (const s of e.sorts) {
    let d = 0;
    for (const b of s.effets) if (b.type === 'degats') d += (b.min! + b.max!) / 2 * (100 + (e.affinites[b.element as Element] || 0) + levure) / 100;
    if (!d) continue;
    let n = Math.floor(cm / Math.max(1, s.cm));
    if (s.parTour) n = Math.min(n, s.parTour);
    if (s.relance) n = Math.min(n, 1);
    best = Math.max(best, d * n);
  }
  return best * e.interne.multDegats;
}
export function porteeDegats(e: Acteur): number {
  let p = 0;
  for (const s of e.sorts) if (analyser(s).frappe) p = Math.max(p, rayonMax(e, s) + (s.zone.forme === 'case' ? 0 : s.zone.taille));
  return p;
}

// ---------------------------------------------------------------------------------------------------------------------
// Zones en décalages : [dx, dy, distance au centre] à la suite, un tableau par direction
// ---------------------------------------------------------------------------------------------------------------------

const COTE = 81, MILIEU = 40;
const vierge = { carte: { nom: '', largeur: COTE, hauteur: COTE, lignes: Array.from({ length: COTE }, () => '.'.repeat(COTE)), decors: {}, departs: [] } as CarteEtat };
const parZone = new WeakMap<object, (Int8Array | undefined)[]>();

/** Direction de `axe` (grille.ts) en indice de 0 à 8 ; sur place, celle du regard. */
export function indiceAxe(dx: number, dy: number, regard: Case): number {
  if (!dx && !dy) return (regard[0] + 1) * 3 + regard[1] + 1;
  const ax = Math.abs(dx), ay = Math.abs(dy);
  return ((ay > ax ? 0 : Math.sign(dx)) + 1) * 3 + (ax > ay ? 0 : Math.sign(dy)) + 1;
}
export function decalages(zone: ZoneSort, direction: number): Int8Array {
  let t = parZone.get(zone);
  if (!t) parZone.set(zone, t = new Array(9));
  let z = t[direction];
  if (z) return z;
  const dx = Math.floor(direction / 3) - 1, dy = direction % 3 - 1;
  const cases = casesZone(vierge, zone, [MILIEU - dx, MILIEU - dy], [MILIEU, MILIEU], [dx, dy]);
  z = new Int8Array(cases.length * 3);
  cases.forEach((k, i) => { z![i * 3] = k.case[0] - MILIEU; z![i * 3 + 1] = k.case[1] - MILIEU; z![i * 3 + 2] = k.dist; });
  t[direction] = z;
  return z;
}

// ---------------------------------------------------------------------------------------------------------------------
// Le savoir du moment
// ---------------------------------------------------------------------------------------------------------------------

let qui = new Int16Array(0), vue = new Uint8Array(0), murs = new Uint8Array(0), sol = new Float64Array(0), annonce = new Float64Array(0), sortie = new Int16Array(0), marche = new Int16Array(0), file = new Int32Array(0);
let interet = new Float64Array(64);

export function savoirDe(etat: Etat, c: Acteur): Savoir {
  const { largeur, hauteur } = etat.carte, n = largeur * hauteur;
  if (qui.length !== n) {
    qui = new Int16Array(n); vue = new Uint8Array(n); murs = new Uint8Array(n); sol = new Float64Array(n); annonce = new Float64Array(n); sortie = new Int16Array(n); marche = new Int16Array(n); file = new Int32Array(n);
  }
  qui.fill(0);
  for (let y = 0, i = 0; y < hauteur; y++) for (let x = 0; x < largeur; x++, i++) murs[i] = terrainXY(etat.carte, x, y) === 'sol' ? 0 : 1;
  for (const o of etat.sol) if (o.bloque) for (const k of o.cases) if (k[0] >= 0 && k[1] >= 0 && k[0] < largeur && k[1] < hauteur) murs[k[1] * largeur + k[0]] = 1;
  grilleVue(etat, vue, c.id);

  const tous: Acteur[] = [c], ennemis: Acteur[] = [], allies: Acteur[] = [];
  for (const k of etat.combattants) {
    if (!k.vivant || !k.case || k === c || estCachePour(k, c.camp)) continue;
    tous.push(k);
    qui[k.case[1] * largeur + k.case[0]] = tous.length;
    if (k.genre !== 'ustensile') (k.camp === c.camp ? allies : ennemis).push(k);
  }
  allies.push(c);
  if (interet.length < tous.length) interet = new Float64Array(tous.length * 2);
  const interessants = ennemis.filter(e => e.interne.interet > 0);
  const v: Savoir = {
    vises: interessants.length ? interessants : ennemis, etat, c, largeur, hauteur, k: Math.max(0.5, courbe('D', c.niveau) / COUP_DE_BASE), tous, qui, vue, murs, ennemis, allies, interet, sol, annonce, sortie, marche, fragile: null, regle: null,
    prudence: Math.max(0, Math.min(1, (PATIENCE.courage - etat.manche) / (PATIENCE.courage - PATIENCE.prudence))),
    menaces: ennemis.map(e => {
      const rayon = porteeDegats(e), sonne = etatDe(e, 'etourdi') !== null;
      return { e, x: e.case![0], y: e.case![1], rayon, portee: Math.max(0, e.pasBase + sommeBonus(e, 'pas')) + rayon, degats: sonne ? 0 : degatsParTour(e) };
    })
  };
  const k = etat.commande;
  if (c.camp === 'artisans' && k?.choisie && k.respectee && etat.manche <= PATIENCE.commande) v.regle = k.choisie;
  noterInteret(v);
  noterSol(v);
  noterMarche(v);
  return v;
}

/** Qui viser d'abord : la cible marquée, celle déjà entamée, celle qui frappe fort ou qui soigne. */
function noterInteret(v: Savoir): void {
  let moinsDe = Infinity, plusFort = 1;
  for (const e of v.ennemis) {
    const pv = e.victuailles + bouclierTotal(e);
    if (e.interne.interet > 0 && pv < moinsDe) { moinsDe = pv; v.fragile = e; }
  }
  for (const m of v.menaces) plusFort = Math.max(plusFort, m.degats);
  const attendu = v.regle === 'a-la-chaine' ? v.etat.commande!.ordre?.[v.etat.commande!.prochain ?? 0] : null;
  for (let i = 0; i < v.tous.length; i++) {
    const e = v.tous[i]!;
    if (e.camp === v.c.camp) { v.interet[i] = 1; continue; }
    let p = 1;
    if (e.genre !== 'ustensile') {
      p += 0.15 * (v.menaces.find(m => m.e === e)?.degats ?? 0) / plusFort + 0.2 * (1 - e.victuailles / Math.max(1, maxVictuailles(e)));
      if (e.comportement === 'soigne' || e.comportement === 'soutien' || e.comportement === 'invoque') p += 0.12;
      if (etatDe(e, 'marque')) p += 0.5;
      if (e.id === attendu) p += 0.6;
    } else p = 0.3;
    v.interet[i] = p * e.interne.interet;
  }
}
/** Nappes et cases spéciales de l'autre camp, attaques annoncées par un boss. */
function noterSol(v: Savoir): void {
  const { etat, c } = v;
  v.sol.fill(0);
  v.annonce.fill(0);
  for (const o of etat.sol) {
    if ((o.quoi !== 'nappe' && o.quoi !== 'case-speciale') || (!o.effets.length && !o.aspect?.startsWith('danger'))) continue;
    const poseur = etat.combattants.find(k => k.id === o.poseur);
    if (!poseur || !filtreTouche(poseur, c, o.touche)) continue;
    let prix = 0;
    parcourirBriques(o.effets, b => {
      if (b.type === 'degats') prix += (b.min! + b.max!) / 2 * poseur.interne.multDegats * (o.renfort ?? 1);
      else if (b.type === 'soin' || b.type === 'bouclier') prix -= (b.type === 'soin' ? (b.min! + b.max!) / 2 : b.valeur ?? 0) * 0.5;
      else if (b.type === 'etat' || b.type === 'retire') prix += (o.touche === 'allies' ? -5 : 6) * v.k;
    });
    if (o.aspect?.startsWith('danger')) prix = Math.max(prix, 10 * v.k);
    for (const k of o.cases) v.sol[k[1] * v.largeur + k[0]]! += prix;
  }
  if (!etat.boss?.annonces.length || c.camp !== 'artisans') return;
  // Une attaque annoncée vaut mieux qu'on perde son tour à l'éviter.
  const grave = Math.max(25 * v.k, maxVictuailles(c) * 0.6);
  const dedans = (k: Case) => k[0] >= 0 && k[1] >= 0 && k[0] < v.largeur && k[1] < v.hauteur, sures: Case[] = [], tranquilles: Case[] = [];
  for (const a of etat.boss.annonces) {
    if (a.type === 'danger') for (const k of a.cases.filter(dedans)) v.annonce[k[1] * v.largeur + k[0]]! += grave;
    if (a.type === 'sur') sures.push(...a.cases.filter(dedans));
  }
  if (sures.length) {
    // Partout ailleurs, c'est grave ; un peu moins près d'un abri : trop loin pour ce tour, on marche quand même vers lui.
    distancesMarche(v, v.marche, sures);
    for (let i = 0; i < v.sol.length; i++) { const d = v.marche[i]!; if (d) v.annonce[i]! += grave * (0.7 + 0.03 * Math.min(10, d)); }
  }
  for (let i = 0; i < v.sol.length; i++) {
    v.sol[i]! += v.annonce[i]!;
    if (!v.annonce[i] && !v.murs[i] && !v.qui[i]) tranquilles.push([i % v.largeur, Math.floor(i / v.largeur)]);
  }
  distancesMarche(v, v.sortie, tranquilles);
}
/** Remplit `dist` avec les Pas à faire pour atteindre les cases de départ (on traverse les combattants). */
export function distancesMarche(v: Savoir, dist: Int16Array, departs: readonly Case[]): void {
  const { largeur: L, hauteur: H } = v;
  dist.fill(LOIN);
  let debut = 0, fin = 0;
  for (const d of departs) { const i = d[1] * L + d[0]; if (dist[i]) { dist[i] = 0; file[fin++] = i; } }
  while (debut < fin) {
    const i = file[debut++]!, x = i % L, y = (i - x) / L, d = dist[i]! + 1;
    for (let q = 0; q < 4; q++) {
      const nx = x + DIRS[q]![0], ny = y + DIRS[q]![1];
      if (nx < 0 || ny < 0 || nx >= L || ny >= H) continue;
      const j = ny * L + nx;
      if (v.murs[j] || dist[j] !== LOIN) continue;
      dist[j] = d;
      file[fin++] = j;
    }
  }
}
const noterMarche = (v: Savoir): void => distancesMarche(v, v.marche, v.vises.map(e => e.case!));

// ---------------------------------------------------------------------------------------------------------------------
// Questions sur une case
// ---------------------------------------------------------------------------------------------------------------------

/** Dégâts que les ennemis pourraient y faire à leur prochain tour ; avec `pas`, s'il lui en reste autant pour s'en éloigner encore. */
export function danger(v: Savoir, x: number, y: number, pas = 0): number {
  let d = 0;
  for (const m of v.menaces) if (Math.abs(m.x - x) + Math.abs(m.y - y) + pas <= m.portee) d += m.degats;
  return d;
}
export function auContact(v: Savoir, x: number, y: number): boolean {
  for (let q = 0; q < 4; q++) {
    const nx = x + DIRS[q]![0], ny = y + DIRS[q]![1];
    if (nx < 0 || ny < 0 || nx >= v.largeur || ny >= v.hauteur) continue;
    const i = v.qui[ny * v.largeur + nx]!;
    if (i && v.tous[i - 1]!.camp !== v.c.camp && v.tous[i - 1]!.genre !== 'ustensile') return true;
  }
  return false;
}
export function ennemiProche(v: Savoir, x: number, y: number): number {
  let d = LOIN;
  for (const e of v.vises) d = Math.min(d, Math.abs(e.case![0] - x) + Math.abs(e.case![1] - y));
  return d;
}
export const voit = (v: Savoir, ax: number, ay: number, bx: number, by: number): boolean => vueLibre(v.vue, v.largeur, v.hauteur, ax, ay, bx, by);
export const BAISSES = [0, 1, 2, 3].map(baisseZone);
export const baisse = (d: number): number => BAISSES[Math.min(CONST.ZONE.baisseMax, d)]!;

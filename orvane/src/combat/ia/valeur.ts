// Ce que vaut un sort lancé d'une case vers une autre, en Victuailles environ. Aucune allocation : c'est la boucle la plus chaude.
import type { Case, Element, ElementSort } from '../../types/commun';
import type { Brique, ZoneSort } from '../../types/contenu';
import { attraitsDuBoss, bossDemain, modifierDegats } from '../boss/crochets';
import { mecanique } from '../boss/index';
import { bouclierTotal, caracEff, commisDe, conservationEff, etatDe, maxVictuailles } from '../combattants';
import { CONDITIONS_LANCEUR, CONST } from '../constantes';
import { multDegats } from '../degats';
import { apresRideau, partGardee } from '../deplacement';
import { conditionVraie } from '../effets';
import type { Acteur, Coup, ObjetSol, Sort } from '../interne';
import type { Attendu, Attrait } from '../types';
import { chanceMaitre } from '../sorts';
import { analyser, approche, auContact, baisse, danger, decalages, degatsParTour, ennemiProche, indiceAxe, LOIN, peurDe, porteeDegats, type Savoir } from './savoir';

/** Poids réglés par la simulation de l'ancien moteur, au niveau 2 (multipliés par Savoir.k ensuite). */
export const IA = {
  bonusChute: 60, bonusChuteSure: 1000, bonusFragile: 6,
  poidsPose: { fournee: 0.4, piege: 0.35, nappe: 0.4, ustensile: 0.33 } as Record<string, number>,
  /** Une fournée ou un piège posé là où le boss a montré qu'il serait. */
  poidsAttendu: 0.85
};
/** Un sort qui vaut moins que cela n'est pas lancé. */
export const RIEN = 0.5;
/** Un coup ordinaire, à l'échelle de Savoir.k. */
const COUP = 7;

const PLACES = 128;
interface Liste { t: Int16Array; d: Int16Array; n: number }
const listes: Liste[] = Array.from({ length: 6 }, () => ({ t: new Int16Array(PLACES), d: new Int16Array(PLACES), n: 0 }));
/** Dégâts cumulés par cible : [0] tout de suite, [1] plus tard (poses). */
const min = [new Float64Array(PLACES), new Float64Array(PLACES)], max = [new Float64Array(PLACES), new Float64Array(PLACES)];
const mmin = [new Float64Array(PLACES), new Float64Array(PLACES)], mmax = [new Float64Array(PLACES), new Float64Array(PLACES)];
const poidsDe = [new Float64Array(PLACES), new Float64Array(PLACES)];
const depuis: Case = [0, 0];
const ELEMENTS: readonly ElementSort[] = ['F', 'E', 'T', 'S', 'C', 'N'];
/** Conservation de chaque combattant de `tous`, par élément ; NaN : à calculer. */
let conservations = new Float64Array(PLACES * 6);

let v: Savoir, sort: Sort, mult = 1, chance = 0, levure = 0, boss = false, val = 0;
/** Pièges et nappes de son camp, où il peut envoyer un ennemi. */
let embuches: ObjetSol[] = [];
/** Portée de ses propres coups, et les Pas qui lui restent là où il se tient. */
let maPortee = 0, pasRestants = 0;
/** Les cases où le sort du moment sert la mécanique du boss (faire fondre une armure, rallumer un four), et leur prix. */
let attraits: readonly Attrait[] = [], prix = new Float64Array(0), prixUn = new Float64Array(0), partout = 0;
/** Ceux qui demandent de frapper d'un certain côté : à juger selon la case d'où part le sort. */
let deCote: readonly Attrait[] = [];
export const attraitsDuSort = (): readonly Attrait[] => attraits;
/** Où sera le boss à la prochaine manche, quand une annonce le montre et qu'il bouge ; sa place dans `tous` ; joue-t-il encore d'ici là ? */
let demain: Attendu | null = null, rangBoss = -1, bossAJouer = false;
export const attenduDemain = (): Case | null => demain && demain.case;
/** Le dernier sort évalué fait-il tomber quelqu'un à coup sûr ? */
export let chuteSure = false;

/** À appeler avant d'évaluer : une fois par choix. */
export function preparerValeurs(savoir: Savoir): void {
  v = savoir;
  if (conservations.length < v.tous.length * 6) conservations = new Float64Array(v.tous.length * 12);
  conservations.fill(NaN);
  levure = caracEff(v.c, 'levure');
  boss = !!v.etat.boss && !!mecanique(v.etat.boss.mecanique)?.modifierDegats;
  embuches = v.etat.sol.filter(o => o.camp === v.c.camp && o.effets.length > 0 && (o.quoi === 'piege' || (o.quoi === 'nappe' && o.touche === 'ennemis')));
  const vu = v.etat.boss && v.c.camp === 'artisans' ? bossDemain(v.etat) : null, idBoss = v.etat.boss?.boss;
  rangBoss = vu ? v.tous.findIndex(x => x.id === idBoss) : -1;
  demain = vu && rangBoss > 0 && (vu.case[0] !== v.tous[rangBoss]!.case![0] || vu.case[1] !== v.tous[rangBoss]!.case![1]) ? vu : null;
  bossAJouer = !!demain && v.etat.frise.indexOf(idBoss!) > v.etat.indexActif;
  maPortee = porteeDegats(v.c);
  pasRestants = v.c.pas;
}
/** Les Pas qui lui resteront sur la case d'où l'on évalue. */
export function partirAvec(pas: number): void { pasRestants = pas; }
export function choisirSort(s: Sort): void {
  sort = s;
  mult = multDegats(v.c, s);
  chance = chanceMaitre(v.c, s.maitre) / 100;
  if (attraits.length) { prix.fill(0); prixUn.fill(0); partout = 0; deCote = []; }
  attraits = v.etat.boss && v.c.camp === 'artisans' ? attraitsDuBoss(v.etat, v.c, s) : [];
  if (!attraits.length) return;
  if (prix.length !== v.largeur * v.hauteur) { prix = new Float64Array(v.largeur * v.hauteur); prixUn = new Float64Array(prix.length); }
  deCote = attraits.filter(a => a.depuis);
  for (const a of attraits) {
    if (a.depuis) continue;
    const x = a.valeur * COUP * v.k, i = a.case ? a.case[1] * v.largeur + a.case[0] : -1;
    if (i < 0) partout += x; else if (a.une) prixUn[i] = Math.max(prixUn[i]!, x); else prix[i]! += x;
  }
}
/** Ce que gagne la brigade aux cases touchées, en plus des dégâts. */
function gagner(ox: number, oy: number, cx: number, cy: number): number {
  const L = v.largeur, z = sort.zone.forme === 'terrain' ? [] : decalages(sort.zone, indiceAxe(cx - ox, cy - oy, v.c.orientation));
  let s = partout, un = 0;
  for (let i = 0; i < z.length; i += 3) {
    const x = cx + z[i]!, y = cy + z[i + 1]!;
    if (x < 0 || y < 0 || x >= L || y >= v.hauteur) continue;
    s += prix[y * L + x]!;
    un = Math.max(un, prixUn[y * L + x]!);
    for (const a of deCote) if (a.case![0] === x && a.case![1] === y && a.depuis!(depuis)) s += a.valeur * COUP * v.k;
  }
  return s + un;
}
/** Vrai si la mécanique du boss peut changer les dégâts selon la case du lanceur. */
export const dependDuBoss = (): boolean => boss;

function conservation(q: number, el: ElementSort): number {
  const i = q * 6 + ELEMENTS.indexOf(el);
  let x = conservations[i]!;
  if (x !== x) x = conservations[i] = (100 - conservationEff(v.tous[q]!, el)) / 100 * (etatDe(v.tous[q]!, 'marque') ? 1 + (etatDe(v.tous[q]!, 'marque')!.valeur ?? CONST.ETATS.marque.degatsRecusPct!) / 100 : 1);
  return x;
}
function ajouter(out: Liste, allies: boolean, q: number, d: number): void {
  const o = v.tous[q]!;
  if (allies ? o.camp !== v.c.camp || o.genre === 'ustensile' : o.camp === v.c.camp) return;
  if (out.n < PLACES) { out.t[out.n] = q; out.d[out.n++] = d; }
}
/** Qui la zone touche-t-elle, lancée de (ox, oy) vers (cx, cy) ? */
function toucher(zone: ZoneSort, allies: boolean, ox: number, oy: number, cx: number, cy: number, out: Liste): void {
  const L = v.largeur;
  out.n = 0;
  if (zone.forme === 'terrain') {
    for (let q = 0; q < v.tous.length; q++) { const k = q ? v.tous[q]!.case! : depuis; ajouter(out, allies, q, Math.abs(k[0] - cx) + Math.abs(k[1] - cy)); }
    return;
  }
  const z = decalages(zone, indiceAxe(cx - ox, cy - oy, v.c.orientation));
  for (let i = 0; i < z.length; i += 3) {
    const x = cx + z[i]!, y = cy + z[i + 1]!;
    if (x < 0 || y < 0 || x >= L || y >= v.hauteur) continue;
    if (x === ox && y === oy) ajouter(out, allies, 0, z[i + 2]!); else { const q = v.qui[y * L + x]!; if (q) ajouter(out, allies, q - 1, z[i + 2]!); }
  }
}
function frapper(q: number, b: Brique, d: number, avecBaisse: boolean, poids: number, renfort: number): void {
  const n = poids === 1 ? 0 : 1, el = b.element ?? sort.element ?? 'N';
  if (!n && etatDe(v.tous[q]!, 'invulnerable')) return;
  const a = (100 + (el === 'N' ? 0 : v.c.affinites[el as Element] || 0) + levure) / 100 * conservation(q, el) * mult * renfort * (avecBaisse ? baisse(d) : 1);
  let bas = b.min! * a, haut = b.max! * a, mbas = (b.maitre?.[0] ?? b.min!) * a, mhaut = (b.maitre?.[1] ?? b.max!) * a;
  if (boss && haut > 0) {
    // Le module juge le coup depuis la case envisagée (de face, de dos…). Ce qui frappera plus tard (un Ustensile, un piège) ne s'en ressent que s'il ne peut rien.
    const ici = v.c.case;
    v.c.case = depuis;
    const m = modifierDegats(v.etat, v.tous[q]!, haut, coup(el));
    v.c.case = ici;
    if (m && (n === 0 || !m.valeur)) { const r = m.valeur / haut; bas *= r; haut *= r; mbas *= r; mhaut *= r; }
  }
  min[n]![q]! += bas; max[n]![q]! += haut; mmin[n]![q]! += mbas; mmax[n]![q]! += mhaut;
  poidsDe[n]![q] = poids;
}
const coupIA: Coup = { source: null, sortId: null, element: 'N' };
function coup(el: ElementSort): Coup {
  coupIA.source = v.c.id; coupIA.sortId = sort.id; coupIA.element = el; coupIA.sort = sort; coupIA.zone = sort.zone.forme !== 'case';
  return coupIA;
}
const probaAuMoins = (a: number, b: number, seuil: number): number => (b < seuil ? 0 : a >= seuil ? 1 : (b - seuil + 1) / (b - a + 1));

/** Les Pas qu'il aurait encore pour s'écarter après ce sort, Rideau des voisins compris. */
function pasDeRetraite(x: number, y: number): number {
  if (approche(v.c) || pasRestants <= 0) return 0;
  return auContact(v, x, y) ? apresRideau(pasRestants, v.c.cm, partGardee(v.etat, v.c, x, y)).pas : pasRestants;
}
/**
 * Ce que vaut d'ôter `n` Pas à cet ennemi. S'il doit marcher pour frapper et n'y arrive plus : le mal qu'il ne fera pas. S'il a déjà quelqu'un sous
 * la main : presque rien, il restera là et frappera quand même.
 */
function valeurEntrave(t: Acteur, n: number): number {
  const m = v.menaces.find(x => x.e === t), k = v.k, compte = Math.min(n, CONST.RETRAIT_MAX.pas);
  if (!m || n <= 0) return 0;
  let d = LOIN;
  for (const a of v.allies) {
    const moi = a === v.c, [x, y] = moi && depuis[0] >= 0 ? depuis : a.case!;
    d = Math.min(d, Math.abs(x - m.x) + Math.abs(y - m.y) + (moi ? pasDeRetraite(x, y) : 0));
  }
  const pas = m.portee - m.rayon, aFaire = d - m.rayon;
  let x = 0.4 * k * compte;
  if (aFaire > 0 && aFaire <= pas) x = aFaire > pas - n ? Math.max(3 * k, m.degats * 0.6) : 1.2 * k * compte;
  // Un tireur qui ne peut plus reculer, c'est ce que cherchent ceux qui vont au contact.
  if (!approche(t) && v.allies.some(approche)) x += 1.5 * k * compte;
  return x;
}
/** Chaque CM ôté, ce sont autant de coups en moins. */
const valeurCm = (t: Acteur, n: number): number => n * Math.max(2 * v.k, 1.2 * menaceDe(t) / Math.max(1, t.cmBase));

/** Ce que vaut l'état posé sur `t`. */
function valeurEtat(b: Brique, t: Acteur, q: number): number {
  const k = v.k, deja = etatDe(t, b.etat!), dpt = q && t.camp !== v.c.camp ? menaceDe(t) : 0;
  let x: number;
  if (t.camp !== v.c.camp) {
    if (t.genre === 'ustensile') return 0;
    switch (b.etat) {
      case 'brule': return (b.valeur || CONST.ETATS.brule.degats!) * mult * (100 + v.c.affinites.F + levure) / 100 * Math.max(1, b.tours || 2) * 0.8 * (deja && deja.tours > 1 ? 0.4 : 1);
      case 'ramolli': x = valeurEntrave(t, b.couches ?? 1); break;
      case 'enracine': x = 0.5 * k + valeurEntrave(t, LOIN); break;
      case 'fume': x = 3 * k + dpt * 0.15; break;
      case 'attendri': x = 5 * k; break;
      case 'affine': x = 3 * k; break;
      case 'feve': x = 3 * k; break;
      case 'etourdi': x = 4 * k + dpt * 0.9; break;
      case 'silence': x = 2 * k + dpt * 0.5; break;
      case 'aveugle': x = 2 * k + dpt * 0.4; break;
      case 'marque': x = 4 * k; break;
      case 'pesant': x = 1.5 * k; break;
      default: return 0;
    }
    const plein = deja && deja.couches >= Math.min(CONST.ETATS[b.etat!].max, b.couches ?? 1) && CONST.ETATS[b.etat!].max === 1;
    return plein && deja!.tours !== 1 ? x * 0.15 : deja && CONST.ETATS[b.etat!].max > 1 && deja.couches >= CONST.ETATS[b.etat!].max ? x * 0.3 : x;
  }
  const px = q ? t.case![0] : depuis[0], py = q ? t.case![1] : depuis[1];
  switch (b.etat) {
    case 'glissant': x = ennemiProche(v, px, py) <= 1 ? 3 * k : 0.6 * k; break;
    case 'plante': x = k; break;
    case 'derobe': x = 3 * k + danger(v, px, py) * 0.3; break;
    case 'invulnerable': x = danger(v, px, py) * 0.8; break;
    case 'nappe': x = 0; break;
    case 'maree-haute': case 'maree-basse': return deja ? 0 : 2 * k;
    default: return -4 * k;   // un état gênant sur les siens
  }
  return deja ? x * 0.15 : x;
}
const menaceDe = (t: Acteur): number => { for (const m of v.menaces) if (m.e === t) return m.degats; return 0; };

function valeurBouclier(b: Brique, t: Acteur, x: number, y: number): number {
  const plein = b.valeur ?? 0;
  return Math.min(plein, Math.max(danger(v, x, y), plein * 0.3)) * 0.45 * (bouclierTotal(t) > plein ? 0.4 : 1);
}
function valeurBonus(b: Brique, t: Acteur, q: number): number {
  const n = b.valeur || 0, tours = Math.min(3, b.tours || 3), k = v.k, sens = t.camp === v.c.camp ? 1 : -1;
  if (t.genre === 'ustensile' || !n) return 0;
  // Un bonus d'un tour ne sert à un allié que s'il joue encore : il le garde jusqu'à la fin de son tour.
  let x: number;
  switch (b.carac) {
    case 'levure': case 'degatsPct': x = (sens > 0 ? degatsParTour(t) : menaceDe(t)) * n / 100 * tours * 0.6; break;
    case 'coupDeMaitre': x = degatsParTour(t) * n / 400 * tours; break;
    case 'cm': x = 6 * k * n * tours * 0.7; break;
    case 'pas': x = 2 * k * n; break;
    case 'rayon': x = 2 * k * n; break;
    case 'conservation': x = (sens > 0 ? danger(v, q ? t.case![0] : depuis[0], q ? t.case![1] : depuis[1]) * 0.5 : degatsParTour(v.c)) * n / 100 * tours; break;
    case 'remontant': x = n * 0.3; break;
    default: x = 0.1 * n * k;
  }
  return x * sens;
}
/** Ce que vaut d'ôter à l'un des siens tout ce qui le gêne. */
function valeurSoulagement(t: Acteur, q: number): number {
  const k = v.k;
  let x = 0;
  for (const e of t.etats) switch (e.etat) {
    case 'brule': x += Math.min(t.victuailles, (e.valeur || CONST.ETATS.brule.degats!) * e.couches * Math.max(1, e.tours) * (100 + (v.tous.find(s => s.id === e.source)?.affinites.F || 0)) / 100); break;
    case 'etourdi': x += 4 * k + degatsParTour(t) * 0.6; break;
    case 'silence': x += 2 * k + degatsParTour(t) * 0.4; break;
    case 'attendri': case 'aveugle': case 'marque': x += 4 * k; break;
    case 'enracine': case 'ramolli': x += (approche(t) ? 4 : 2) * k; break;
    case 'fume': case 'affine': case 'feve': case 'pesant': x += 1.5 * k; break;
  }
  for (const b of t.bonus) if (b.valeur < 0) x += Math.max(2 * k, -valeurBonus({ type: 'bonus', carac: b.carac, valeur: b.valeur, tours: b.tours }, t, q));
  return x;
}
const libre = (x: number, y: number): boolean => x >= 0 && y >= 0 && x < v.largeur && y < v.hauteur && !v.murs[y * v.largeur + x] && !v.qui[y * v.largeur + x];
const seul: Liste[] = Array.from({ length: 2 }, () => ({ t: new Int16Array(1), d: new Int16Array(1), n: 1 }));
/** Un ennemi déplacé entre sur cette case : un piège de son camp à lui l'y attend-il ? Vrai s'il s'y arrête. */
function tomberDansUnPiege(q: number, x: number, y: number, poids: number, niveau: number): boolean {
  if (niveau >= seul.length) return false;
  for (const o of embuches) if (o.quoi === 'piege' && o.case[0] === x && o.case[1] === y) {
    seul[niveau]!.t[0] = q;
    parcourir(o.effets, ZONE_CASE, seul[niveau]!, poids === 1 ? 1 : poids, niveau + 1, x, y, x, y, o.renfort ?? 1);
    return true;
  }
  return false;
}
/** Il finit sur une nappe de l'autre camp, où il n'était pas : elle le touchera à son tour. */
function finirSurUneNappe(q: number, ax: number, ay: number, bx: number, by: number, poids: number, niveau: number): void {
  if (niveau >= seul.length || (ax === bx && ay === by)) return;
  for (const o of embuches) {
    if (o.quoi !== 'nappe' || !o.cases.some(k => k[0] === bx && k[1] === by) || o.cases.some(k => k[0] === ax && k[1] === ay)) continue;
    seul[niveau]!.t[0] = q;
    parcourir(o.effets, ZONE_CASE, seul[niveau]!, poids * 0.6, niveau + 1, bx, by, bx, by, o.renfort ?? 1);
  }
}
/** Dégâts d'Écrasement si `t` est poussé de n cases, et l'avantage de l'éloigner. */
function valeurPoussee(t: Acteur, q: number, n: number, ox: number, oy: number, poids: number, niveau: number): number {
  if (!q || t.genre === 'ustensile' || etatDe(t, 'plante') || t.camp === v.c.camp) return 0;
  const x = t.case![0], y = t.case![1], i = indiceAxe(x - ox, y - oy, v.c.orientation), dx = Math.floor(i / 3) - 1, dy = i % 3 - 1;
  let libres = 0, pris = false;
  while (libres < n && !pris && libre(x + dx * (libres + 1), y + dy * (libres + 1))) { libres++; pris = embuches.length > 0 && tomberDansUnPiege(q, x + dx * libres, y + dy * libres, poids, niveau); }
  if (embuches.length) finirSurUneNappe(q, x, y, x + dx * libres, y + dy * libres, poids, niveau);
  if (pris) n = libres;
  const pv = t.victuailles + bouclierTotal(t), choc = Math.min(pv, (n - libres) * (CONST.ECRASEMENT.base + v.c.niveau / CONST.ECRASEMENT.diviseurNiveau));
  return choc * v.interet[q]! + (v.c.comportement !== 'colle' && libres ? (Math.abs(x - depuis[0]) + Math.abs(y - depuis[1]) <= 2 ? 4 : 1.5) * v.k : 0.5 * v.k);
}

/** Où s'arrête celui qu'on tire de n cases vers (vx, vy) : même chemin que dans effets.ts. */
const arret: Case = [0, 0];
function tirer(q: number, n: number, vx: number, vy: number, poids: number, niveau: number): void {
  const t = v.tous[q]!, ennemi = t.camp !== v.c.camp;
  arret[0] = t.case![0]; arret[1] = t.case![1];
  if (etatDe(t, 'plante')) return;
  for (let i = 0; i < n; i++) {
    const dx = vx - arret[0], dy = vy - arret[1];
    if (Math.abs(dx) + Math.abs(dy) <= 1) return;
    const enX = Math.abs(dx) >= Math.abs(dy), x = arret[0] + (enX ? Math.sign(dx) : 0), y = arret[1] + (enX ? 0 : Math.sign(dy));
    if (!libre(x, y)) return;
    arret[0] = x; arret[1] = y;
    if (ennemi && embuches.length && tomberDansUnPiege(q, x, y, poids, niveau)) return;
  }
}
/** Ce que vaut d'attirer un ennemi : le mettre à portée de ceux qui frappent de près, dans un piège ou sur une nappe, jamais contre un tireur. */
function valeurAttirance(q: number, n: number, ox: number, oy: number, poids: number, niveau: number): void {
  const c = v.c, k = v.k, t = v.tous[q]!, x = t.case![0], y = t.case![1];
  tirer(q, n, ox, oy, poids, niveau);
  const bx = arret[0], by = arret[1], bouge = Math.abs(bx - x) + Math.abs(by - y);
  if (!bouge) return;
  if (embuches.length) finirSurUneNappe(q, x, y, bx, by, poids, niveau);
  const d = Math.abs(bx - ox) + Math.abs(by - oy);
  let x_ = c.comportement === 'colle' ? (ennemiProche(v, ox, oy) > 1 ? 2 + bouge * 0.6 + (d <= 1 ? 1.5 : 0) : 1.5) : d <= 2 ? -1.5 : 0;
  // Les siens qui se battent de près le reçoivent à leur portée.
  for (const a of v.allies) if (a !== c && a.comportement === 'colle' && Math.abs(a.case![0] - bx) + Math.abs(a.case![1] - by) <= 2 && Math.abs(a.case![0] - x) + Math.abs(a.case![1] - y) > 2) x_ += 1.2;
  val += x_ * k * poids * v.interet[q]!;
}

/** Ce que gagne `t` (soi-même ou un ami) à passer de (ax, ay) à (bx, by) : se rapprocher pour « colle », se mettre à l'abri pour les autres et les blessés. */
function gainPlace(t: Acteur, ax: number, ay: number, bx: number, by: number): number {
  const k = v.k, L = v.largeur, moi = t === v.c, vide = 1 - t.victuailles / Math.max(1, maxVictuailles(t)), sol = (v.sol[ay * L + ax]! - v.sol[by * L + bx]!) * 0.5;
  const part = t.genre === 'commis' ? 0.5 : 1, avant = auContact(v, ax, ay), apres = auContact(v, bx, by);
  if (approche(t) && (vide < 0.65 || moi)) {
    const da = Math.min(v.marche[ay * L + ax]!, 60), db = Math.min(v.marche[by * L + bx]!, 60);
    // Ce qu'il ferait à pied à son prochain tour ne compte guère.
    const gagne = Math.max(-12, Math.min(12, da - db)) * (da > 1 + t.pasBase ? 1.2 : 0.5);
    return (gagne + (db <= 1 && da > 1 ? 2 : da <= 1 && db > 1 ? -3 : 0)) * k * part + sol;
  }
  const garde = moi ? pasRestants : 0, peur = Math.max(peurDe(t), vide >= 0.65 ? 0.6 : 0) * v.prudence;
  const pris = moi && avant && garde > 0 ? apresRideau(garde, v.c.cm, partGardee(v.etat, v.c, ax, ay)).pas : garde;
  let x = (danger(v, ax, ay, pris) - danger(v, bx, by, apres ? 0 : garde)) * peur + sol + ((avant ? 2 : 0) - (apres ? 2 : 0)) * k * v.prudence;
  if (moi && maPortee > 0) {
    // Trop loin pour frapper, même en marchant : s'approcher vaut le détour, et s'éloigner encore, non.
    const loinA = Math.max(0, ennemiProche(v, ax, ay) - maPortee - pris), loinB = Math.max(0, ennemiProche(v, bx, by) - maPortee - garde);
    x += (Math.min(6, loinA) - Math.min(6, loinB)) * k;
  }
  return x * part;
}
/** Combien des siens sont à deux cases ou moins : c'est là qu'il fait bon envoyer un ennemi. */
function amisAutour(x: number, y: number): number {
  let n = 0;
  for (const a of v.allies) if (a !== v.c && a.genre !== 'ustensile' && Math.abs(a.case![0] - x) + Math.abs(a.case![1] - y) <= 2) n++;
  return Math.min(3, n);
}
/** Changer de place avec celui qui se tient en (cx, cy). */
function valeurEchange(ox: number, oy: number, cx: number, cy: number): number {
  const k = v.k, q = v.qui[cy * v.largeur + cx]! - 1, t = q >= 0 ? v.tous[q]! : null;
  if (!t || t.genre === 'ustensile' || etatDe(t, 'plante') || etatDe(t, 'pesant')) return 0;
  const moi = gainPlace(v.c, ox, oy, cx, cy);
  if (t.camp === v.c.camp) return moi + gainPlace(t, cx, cy, ox, oy);
  return Math.max(-2 * k, moi + (1.5 + 2 * (amisAutour(ox, oy) - amisAutour(cx, cy))) * k);
}
/** Passer dans le dos de celui qui se tient en (cx, cy). */
function valeurDos(ox: number, oy: number, cx: number, cy: number): number {
  const k = v.k, q = v.qui[cy * v.largeur + cx]! - 1, t = q >= 0 ? v.tous[q]! : null;
  if (!t) return 0;
  const x = cx - t.orientation[0], y = cy - t.orientation[1];
  if (x === ox && y === oy) return 0;
  if (!libre(x, y)) return -1.5 * k;
  let dos = 0.5 * k;
  for (const s of v.c.sorts) if (s !== sort && s.cm + sort.cm <= v.c.cm && !v.c.relances[s.id] && analyser(s).dos) dos = 3.5 * k;
  return dos + (approche(v.c) ? valeurArrivee(ox, oy, x, y) : Math.min(0, gainPlace(v.c, ox, oy, x, y)) * 0.5);
}

/** Combien de fois le coup sautera d'un ennemi touché à un autre, de proche en proche. */
function rebonds(liste: Liste, fois: number, rayon: number): number {
  let pris = 0, total = 0;
  for (let i = 0; i < liste.n; i++) pris |= 1 << liste.t[i]!;
  for (let i = 0; i < liste.n; i++) {
    const t = v.tous[liste.t[i]!]!;
    if (t.camp === v.c.camp) continue;
    let [x, y] = t.case!;
    for (let n = 0; n < fois; n++) {
      let mieux = -1, d = rayon + 1;
      for (let q = 1; q < v.tous.length; q++) {
        const e = v.tous[q]!, loin = Math.abs(e.case![0] - x) + Math.abs(e.case![1] - y);
        if (e.camp !== v.c.camp && e.genre !== 'ustensile' && loin < d && !(pris & (1 << q)) && !etatDe(e, 'derobe')) { d = loin; mieux = q; }
      }
      if (mieux < 0) break;
      pris |= 1 << mieux;
      [x, y] = v.tous[mieux]!.case!;
      total++;
    }
  }
  return total;
}
function parcourir(effets: Brique[] | undefined, zone: ZoneSort, liste: Liste, poids: number, niveau: number, ox: number, oy: number, cx: number, cy: number, renfort: number): void {
  if (!effets) return;
  const c = v.c, k = v.k, avecBaisse = zone.baisse !== false;
  for (const b of effets) {
    switch (b.type) {
      case 'degats':
        for (let i = 0; i < liste.n; i++) if (v.tous[liste.t[i]!]!.camp !== c.camp) frapper(liste.t[i]!, b, liste.d[i]!, avecBaisse, poids, renfort);
        break;
      case 'soin': {
        if (v.regle === 'sans-sel') { val -= 500 * k * poids; break; }
        const moyenne = (b.min! + b.max!) / 2 * (100 + (b.element ? c.affinites[b.element] || 0 : 0) + levure) / 100 + caracEff(c, 'remontant');
        for (let i = 0; i < liste.n; i++) {
          const t = v.tous[liste.t[i]!]!;
          if (t.camp !== c.camp || t.genre === 'ustensile') continue;
          const plein = maxVictuailles(t), manque = plein - t.victuailles, vide = manque / Math.max(1, plein);
          // Plus il est mal en point, plus le soin presse ; un Commis attend.
          val += Math.min(manque, moyenne) * (vide < 0.12 ? 0.3 : 0.6 + 1.2 * vide) * (t.genre === 'commis' ? 0.5 : 1) * poids * (c.comportement === 'soigne' ? 1.4 : 1);
        }
        break;
      }
      case 'bouclier':
        if (b.qui === 'soi') { val += valeurBouclier(b, c, ox, oy) * poids; break; }
        for (let i = 0; i < liste.n; i++) {
          const t = v.tous[liste.t[i]!]!;
          if (t.camp === c.camp && t.genre !== 'ustensile') val += valeurBouclier(b, t, liste.t[i] ? t.case![0] : ox, liste.t[i] ? t.case![1] : oy) * poids;
        }
        break;
      case 'etat': for (let i = 0; i < liste.n; i++) { const q = liste.t[i]!; val += valeurEtat(b, v.tous[q]!, q) * poids * (v.tous[q]!.camp === c.camp ? 1 : v.interet[q]!); } break;
      case 'retire': case 'vole':
        if (b.type === 'vole' && b.quoi === 'victuailles') { val += Math.min(maxVictuailles(c) - c.victuailles, 6 * k) * 0.5 * poids; break; }
        for (let i = 0; i < liste.n; i++) {
          const q = liste.t[i]!, t = v.tous[q]!, quoi = b.quoi === 'cm' ? 'cm' : 'pas';
          if (t.camp === c.camp || t.genre === 'ustensile') continue;
          const n = Math.max(0, Math.min(b.n || 1, CONST.RETRAIT_MAX[quoi] - t.interne.retraits[quoi]));
          val += (quoi === 'cm' ? valeurCm(t, n) : valeurEntrave(t, n)) * poids * v.interet[q]!;
        }
        break;
      case 'pousse': {
        const parCentre = zone.forme !== 'case', px = parCentre ? cx : ox, py = parCentre ? cy : oy;
        for (let i = 0; i < liste.n; i++) { const q = liste.t[i]!, t = v.tous[q]!, surCentre = q && t.case![0] === px && t.case![1] === py; val += valeurPoussee(t, q, b.cases || 1, surCentre ? ox : px, surCentre ? oy : py, poids, niveau) * poids; }
        break;
      }
      case 'attire':
        for (let i = 0; i < liste.n; i++) {
          const q = liste.t[i]!, t = v.tous[q]!;
          if (t.camp !== c.camp && t.genre !== 'ustensile') valeurAttirance(q, b.cases || 1, ox, oy, poids, niveau);
        }
        break;
      case 'ramene':
        for (let i = 0; i < liste.n; i++) {
          const q = liste.t[i]!, t = v.tous[q]!;
          if (!q || t.camp !== c.camp || t.genre === 'ustensile') continue;
          tirer(q, b.cases || 1, ox, oy, poids, niveau);
          val += Math.max(-2 * k, gainPlace(t, t.case![0], t.case![1], arret[0], arret[1])) * poids;
        }
        break;
      case 'echange': val += valeurEchange(ox, oy, cx, cy) * poids; break;
      case 'bonus':
        if (b.qui === 'soi') val += valeurBonus(b, c, 0) * poids;
        else if (b.qui === 'allies') for (let q = 0; q < v.tous.length; q++) { if (v.tous[q]!.camp === c.camp) val += valeurBonus(b, v.tous[q]!, q) * poids; }
        else if (b.qui === 'ennemis') for (let q = 0; q < v.tous.length; q++) { if (v.tous[q]!.camp !== c.camp) val += valeurBonus(b, v.tous[q]!, q) * poids; }
        else for (let i = 0; i < liste.n; i++) val += valeurBonus(b, v.tous[liste.t[i]!]!, liste.t[i]!) * poids;
        break;
      case 'gainCM': val += 4 * k * (b.n || 1) * poids * (b.qui === 'allies' ? v.allies.length : 1); break;
      case 'entame': val += 2 * k * poids * liste.n; break;
      case 'renforce': val += Math.max(2 * k, degatsParTour(c) * (b.valeur || 0) / 100 * Math.min(3, b.tours || b.fois || 1) * 0.6) * poids * (c.interne.renforts.some(r => r.quoi === b.quoi) ? 0.3 : 1); break;
      case 'invoque': if (commisDe(v.etat, c).length < caracEff(c, 'commis')) val += 25 * k * poids; break;
      case 'pose': valeurPose(b, poids, niveau, ox, oy, cx, cy); break;
      case 'si': {
        if (b.condition === 'cibleTombe') { parcourir(b.effets, zone, liste, poids * 0.3, niveau + 1, ox, oy, cx, cy, renfort); break; }
        if (CONDITIONS_LANCEUR.includes(b.condition!)) { if (demander(b, null)) parcourir(b.effets, zone, liste, poids, niveau + 1, ox, oy, cx, cy, renfort); break; }
        const sous = listes[niveau + 1]!;
        sous.n = 0;
        for (let i = 0; i < liste.n; i++) if (demander(b, v.tous[liste.t[i]!]!)) { sous.t[sous.n] = liste.t[i]!; sous.d[sous.n++] = liste.d[i]!; }
        if (sous.n) parcourir(b.effets, zone, sous, poids, niveau + 1, ox, oy, cx, cy, renfort);
        break;
      }
      case 'rebond': {
        const n = rebonds(liste, b.fois || 1, b.rayon || 2);
        if (!n) break;
        let moyenne = 0;
        for (const d of effets) if (d.type === 'degats') moyenne += (d.min! + d.max!) / 2 * (100 + (c.affinites[d.element as Element] || 0) + levure) / 100 * mult;
        val += moyenne * (b.part || 50) / 100 * n * 0.6 * poids;
        break;
      }
      case 'bond': val += valeurArrivee(ox, oy, cx, cy) * poids; break;
      case 'dans-le-dos': val += valeurDos(ox, oy, cx, cy) * poids; break;
      case 'dissipe':
        for (let i = 0; i < liste.n; i++) {
          const t = v.tous[liste.t[i]!]!, ennemi = t.camp !== c.camp;
          if (!ennemi) { val += valeurSoulagement(t, liste.t[i]!) * poids; continue; }
          let n = 0;
          for (const x of t.bonus) if (x.valeur > 0) n++;
          for (const x of t.etats) if (x.etat === 'nappe' || x.etat === 'invulnerable') n++;
          val += (n * 4 * k + bouclierTotal(t) * 0.4) * poids;
        }
        break;
      default: break;
    }
  }
}
const question = { etat: null as unknown as Savoir['etat'], lanceur: null as unknown as Acteur, tombes: new Set<string>() };
function demander(b: Brique, t: Acteur | null): boolean {
  question.etat = v.etat;
  question.lanceur = v.c;
  return conditionVraie(question, b, t, depuis);
}

function valeurPose(b: Brique, poids: number, niveau: number, ox: number, oy: number, cx: number, cy: number): void {
  const k = v.k;
  if (b.quoi === 'graine') { if (commisDe(v.etat, v.c).length < caracEff(v.c, 'commis')) val += 18 * k * poids; return; }
  // Un Ustensile barre le passage et la vue, puis agit à chaque début de tour.
  if (b.quoi === 'ustensile') val += 2 * k * poids;
  if (!b.effets?.length || niveau >= listes.length - 1) return;
  const zone = b.zone ?? ZONE_CASE, sous = listes[niveau + 1]!, allies = (b.touche ?? sort.touche) === 'allies';
  toucher(zone, allies, ox, oy, cx, cy, sous);
  // Le boss a montré où il va : ce qui éclate plus tard l'attend là-bas. Une nappe le prend encore ici s'il n'a pas joué.
  const attendu = demain && !allies && zone.forme !== 'terrain' && !(b.quoi === 'nappe' && bossAJouer) ? retrouver(demain.case, zone, ox, oy, cx, cy, sous) : -1;
  let w = poids * (IA.poidsPose[b.quoi!] ?? 0.4) * (b.quoi === 'nappe' ? Math.min(2, Math.max(1, b.tours || 1)) : b.quoi === 'ustensile' ? Math.min(3, b.tours || 3) : 1);
  if (b.quoi === 'piege' && !sous.n && !allies) {
    // Un piège vaut surtout sur le chemin d'un ennemi proche.
    for (let q = 1; q < v.tous.length && sous.n < 1; q++) {
      const t = v.tous[q]!, d = Math.abs(t.case![0] - cx) + Math.abs(t.case![1] - cy);
      if (t.camp !== v.c.camp && t.genre !== 'ustensile' && d <= 2 && d < Math.abs(t.case![0] - ox) + Math.abs(t.case![1] - oy)) { sous.t[0] = q; sous.d[0] = 0; sous.n = 1; w *= 0.8; }
    }
  }
  if (sous.n) parcourir(b.effets, zone, sous, w === 1 ? 0.99 : w, niveau + 1, ox, oy, cx, cy, 1);
  if (attendu < 0 || (b.quoi === 'piege' && attendu > 0)) return;
  const B = v.tous[rangBoss]!, ou = B.case, sens = B.orientation;
  sous.t[0] = rangBoss; sous.d[0] = attendu; sous.n = 1;
  B.case = demain!.case; B.orientation = demain!.sens ?? sens;
  parcourir(b.effets, zone, sous, b.quoi === 'fournee' || b.quoi === 'piege' ? poids * IA.poidsAttendu : w, niveau + 1, ox, oy, cx, cy, 1);
  B.case = ou; B.orientation = sens;
}
/** Ôte le boss de ceux que la zone touche là où ils sont, et dit à quelle distance du centre elle le prendra demain ; −1 : elle le manque. */
function retrouver(la: Case, zone: ZoneSort, ox: number, oy: number, cx: number, cy: number, l: Liste): number {
  let j = 0;
  for (let i = 0; i < l.n; i++) if (l.t[i] !== rangBoss) { l.t[j] = l.t[i]!; l.d[j++] = l.d[i]!; }
  l.n = j;
  const z = decalages(zone, indiceAxe(cx - ox, cy - oy, v.c.orientation));
  for (let i = 0; i < z.length; i += 3) if (cx + z[i]! === la[0] && cy + z[i + 1]! === la[1]) return z[i + 2]!;
  return -1;
}
const ZONE_CASE: ZoneSort = { forme: 'case', taille: 0 };

/** Bondir de (ox, oy) à (cx, cy) : se rapprocher pour « colle », s'écarter du danger pour les autres. */
function valeurArrivee(ox: number, oy: number, cx: number, cy: number): number {
  if (!approche(v.c)) {
    const gain = Math.max(-2 * v.k, gainPlace(v.c, ox, oy, cx, cy));
    // Un bond qui frappe pose au milieu des ennemis : pour un tireur, jamais une façon de se mettre à l'abri.
    return analyser(sort).degats ? Math.min(-v.k, gain) : gain;
  }
  const L = v.largeur, d0 = v.marche[oy * L + ox]!, d1 = v.marche[cy * L + cx]!, k = v.k;
  const peur = (danger(v, ox, oy) - danger(v, cx, cy) + v.sol[oy * L + ox]! - v.sol[cy * L + cx]!) * 0.3;
  return d0 > 1 && d1 < d0 && d0 < LOIN ? Math.min(12, d0 - d1) * 1.2 * k + (d1 <= 1 ? 3 * k : 0) + Math.min(0, peur) * 0.3 : -k;
}

/** Valeur attendue du sort courant (choisirSort) lancé de (ox, oy) vers (cx, cy). `chuteSure` dit s'il finit quelqu'un. */
export function evaluer(ox: number, oy: number, cx: number, cy: number): number {
  depuis[0] = ox; depuis[1] = oy;
  val = 0;
  chuteSure = false;
  const nb = v.tous.length;
  for (let n = 0; n < 2; n++) { min[n]!.fill(0, 0, nb); max[n]!.fill(0, 0, nb); mmin[n]!.fill(0, 0, nb); mmax[n]!.fill(0, 0, nb); }
  const liste = listes[0]!;
  toucher(sort.zone, sort.touche === 'allies', ox, oy, cx, cy, liste);
  parcourir(sort.effets, sort.zone, liste, 1, 0, ox, oy, cx, cy, 1);

  const k = v.k, regle = v.regle, outil = sort.emplacement === 0;
  for (let n = 0; n < 2; n++) for (let q = 1; q < nb; q++) {
    if (!max[n]![q] && !mmax[n]![q]) continue;
    const t = v.tous[q]!, pv = t.victuailles + bouclierTotal(t), w = n ? poidsDe[n]![q]! : 1, cote = v.interet[q]!;
    const moyenne = (1 - chance) * (min[n]![q]! + max[n]![q]!) / 2 + chance * (mmin[n]![q]! + mmax[n]![q]!) / 2;
    let x = Math.min(moyenne, pv);
    if (t.genre !== 'ustensile') {
      const chute = (1 - chance) * probaAuMoins(min[n]![q]!, max[n]![q]!, pv) + chance * probaAuMoins(mmin[n]![q]!, mmax[n]![q]!, pv);
      x += chute * (IA.bonusChute * k + t.niveau) * (t.genre === 'commis' ? 0.4 : 1);
      if (chute >= 1 && !n && cote > 0) chuteSure = true;
      if (chute > 0 && regle && !t.interne.renfortBoss && t.genre === 'monstre' && ((regle === 'fait-main' && !outil) || (regle === 'a-la-chaine' && t.id !== v.etat.commande!.ordre?.[v.etat.commande!.prochain ?? 0]))) {
        x -= chute * 400 * k;
        chuteSure = false;
      }
    }
    if (t === v.fragile && moyenne > 0) x += IA.bonusFragile * k;
    val += x * w * (x < 0 ? 1 : cote);
  }
  if (attraits.length) val += gagner(ox, oy, cx, cy);
  const p = sort.priorite ?? 1;
  return val > RIEN * k ? (p > 1 ? val + 200 * k * (p - 1) : val * p) : val;
}

// Ce que vaut un sort lancé d'une case vers une autre, en Victuailles environ. Aucune allocation : c'est la boucle la plus chaude.
import type { Case, Element, ElementSort } from '../../types/commun';
import type { Brique, ZoneSort } from '../../types/contenu';
import { modifierDegats } from '../boss/crochets';
import { mecanique } from '../boss/index';
import { bouclierTotal, caracEff, commisDe, conservationEff, etatDe, maxVictuailles } from '../combattants';
import { CONDITIONS_LANCEUR, CONST } from '../constantes';
import { multDegats } from '../degats';
import { conditionVraie } from '../effets';
import type { Acteur, Coup, Sort } from '../interne';
import { chanceMaitre } from '../sorts';
import { baisse, danger, decalages, degatsParTour, ennemiProche, indiceAxe, LOIN, type Savoir } from './savoir';

/** Poids réglés par la simulation de l'ancien moteur, au niveau 2 (multipliés par Savoir.k ensuite). */
export const IA = {
  bonusChute: 60, bonusChuteSure: 1000, bonusFragile: 6,
  poidsPose: { fournee: 0.4, piege: 0.35, nappe: 0.4 } as Record<string, number>
};
/** Un sort qui vaut moins que cela n'est pas lancé. */
export const RIEN = 0.5;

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
/** Le dernier sort évalué fait-il tomber quelqu'un à coup sûr ? */
export let chuteSure = false;

/** À appeler avant d'évaluer : une fois par choix. */
export function preparerValeurs(savoir: Savoir): void {
  v = savoir;
  if (conservations.length < v.tous.length * 6) conservations = new Float64Array(v.tous.length * 12);
  conservations.fill(NaN);
  levure = caracEff(v.c, 'levure');
  boss = !!v.etat.boss && !!mecanique(v.etat.boss.mecanique)?.modifierDegats;
}
export function choisirSort(s: Sort): void {
  sort = s;
  mult = multDegats(v.c, s);
  chance = chanceMaitre(v.c, s.maitre) / 100;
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
  const a = (100 + (el === 'N' ? 0 : v.c.affinites[el as Element] || 0) + levure) / 100 * conservation(q, el) * mult * renfort * (avecBaisse ? baisse(d) : 1);
  let bas = b.min! * a, haut = b.max! * a, mbas = (b.maitre?.[0] ?? b.min!) * a, mhaut = (b.maitre?.[1] ?? b.max!) * a;
  if (boss && n === 0 && haut > 0) {
    // Le module juge le coup depuis la case envisagée (de face, de dos…).
    const ici = v.c.case;
    v.c.case = depuis;
    const m = modifierDegats(v.etat, v.tous[q]!, haut, coup(el));
    v.c.case = ici;
    if (m) { const r = m.valeur / haut; bas *= r; haut *= r; mbas *= r; mhaut *= r; }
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

/** Ce que vaut l'état posé sur `t`. */
function valeurEtat(b: Brique, t: Acteur, q: number): number {
  const k = v.k, deja = etatDe(t, b.etat!), dpt = q && t.camp !== v.c.camp ? menaceDe(t) : 0;
  let x: number;
  if (t.camp !== v.c.camp) {
    if (t.genre === 'ustensile') return 0;
    switch (b.etat) {
      case 'brule': return (b.valeur || CONST.ETATS.brule.degats!) * mult * (100 + v.c.affinites.F + levure) / 100 * Math.max(1, b.tours || 2) * 0.8 * (deja && deja.tours > 1 ? 0.4 : 1);
      case 'ramolli': x = 6 * k; break;
      case 'enracine': x = 7 * k; break;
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
/** Dégâts d'Écrasement si `t` est poussé de n cases, et l'avantage de l'éloigner. */
function valeurPoussee(t: Acteur, q: number, n: number, ox: number, oy: number): number {
  if (!q || t.genre === 'ustensile' || etatDe(t, 'plante')) return 0;
  const x = t.case![0], y = t.case![1], i = indiceAxe(x - ox, y - oy, v.c.orientation), dx = Math.floor(i / 3) - 1, dy = i % 3 - 1;
  let libres = 0;
  for (; libres < n; libres++) {
    const nx = x + dx * (libres + 1), ny = y + dy * (libres + 1);
    if (nx < 0 || ny < 0 || nx >= v.largeur || ny >= v.hauteur || v.murs[ny * v.largeur + nx] || v.qui[ny * v.largeur + nx]) break;
  }
  if (t.camp === v.c.camp) return 0;
  const pv = t.victuailles + bouclierTotal(t), choc = Math.min(pv, (n - libres) * (CONST.ECRASEMENT.base + v.c.niveau / CONST.ECRASEMENT.diviseurNiveau));
  return choc * v.interet[q]! + (v.c.comportement !== 'colle' && libres ? (Math.abs(x - depuis[0]) + Math.abs(y - depuis[1]) <= 2 ? 4 : 1.5) * v.k : 0.5 * v.k);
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
        for (let i = 0; i < liste.n; i++) {
          const t = v.tous[liste.t[i]!]!;
          if (t.camp !== c.camp || t.genre === 'ustensile') continue;
          const px = liste.t[i] ? t.case![0] : ox, py = liste.t[i] ? t.case![1] : oy, risque = danger(v, px, py);
          val += Math.min(b.valeur ?? 0, Math.max(risque, (b.valeur ?? 0) * 0.3)) * 0.45 * poids * (bouclierTotal(t) > (b.valeur ?? 0) ? 0.4 : 1);
        }
        break;
      case 'etat': for (let i = 0; i < liste.n; i++) { const q = liste.t[i]!; val += valeurEtat(b, v.tous[q]!, q) * poids * (v.tous[q]!.camp === c.camp ? 1 : v.interet[q]!); } break;
      case 'retire': case 'vole':
        if (b.type === 'vole' && b.quoi === 'victuailles') { val += Math.min(maxVictuailles(c) - c.victuailles, 6 * k) * 0.5 * poids; break; }
        for (let i = 0; i < liste.n; i++) {
          const q = liste.t[i]!, t = v.tous[q]!, quoi = b.quoi === 'cm' ? 'cm' : 'pas';
          if (t.camp === c.camp || t.genre === 'ustensile') continue;
          val += (quoi === 'cm' ? 6 : 4) * k * Math.max(0, Math.min(b.n || 1, CONST.RETRAIT_MAX[quoi] - t.interne.retraits[quoi])) * poids * v.interet[q]!;
        }
        break;
      case 'pousse': {
        const parCentre = zone.forme !== 'case', px = parCentre ? cx : ox, py = parCentre ? cy : oy;
        for (let i = 0; i < liste.n; i++) { const q = liste.t[i]!, t = v.tous[q]!, surCentre = q && t.case![0] === px && t.case![1] === py; val += valeurPoussee(t, q, b.cases || 1, surCentre ? ox : px, surCentre ? oy : py) * poids; }
        break;
      }
      case 'attire':
        for (let i = 0; i < liste.n; i++) {
          const t = v.tous[liste.t[i]!]!;
          if (t.camp === c.camp || t.genre === 'ustensile') continue;
          val += (c.comportement === 'colle' && ennemiProche(v, ox, oy) > 1 ? 4 : c.comportement === 'colle' ? 1.5 : -1.5) * k * poids;
        }
        break;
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
        let moyenne = 0;
        for (const d of effets) if (d.type === 'degats') moyenne += (d.min! + d.max!) / 2 * (100 + (c.affinites[d.element as Element] || 0) + levure) / 100 * mult;
        val += moyenne * (b.part || 50) / 100 * Math.min(b.fois || 1, Math.max(0, v.ennemis.length - 1)) * 0.6 * poids;
        break;
      }
      case 'bond': val += valeurArrivee(ox, oy, cx, cy) * poids; break;
      case 'dans-le-dos': val += 2 * k * poids; break;
      case 'dissipe':
        for (let i = 0; i < liste.n; i++) {
          const t = v.tous[liste.t[i]!]!, ennemi = t.camp !== c.camp;
          let n = 0;
          for (const x of t.bonus) if (ennemi ? x.valeur > 0 : x.valeur < 0) n++;
          for (const x of t.etats) if (ennemi ? x.etat === 'nappe' || x.etat === 'invulnerable' : x.etat === 'brule' || x.etat === 'enracine' || x.etat === 'attendri' || x.etat === 'etourdi') n++;
          val += (n * 4 * k + (ennemi ? bouclierTotal(t) * 0.4 : 0)) * poids;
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
  if (b.quoi === 'ustensile') { val += 4 * k * poids; return; }
  if (!b.effets?.length || niveau >= listes.length - 1) return;
  const zone = b.zone ?? ZONE_CASE, sous = listes[niveau + 1]!, allies = (b.touche ?? sort.touche) === 'allies';
  toucher(zone, allies, ox, oy, cx, cy, sous);
  let w = poids * (IA.poidsPose[b.quoi!] ?? 0.4) * (b.quoi === 'nappe' ? Math.min(2, Math.max(1, b.tours || 1)) : 1);
  if (b.quoi === 'piege' && !sous.n && !allies) {
    // Un piège vaut surtout sur le chemin d'un ennemi proche.
    for (let q = 1; q < v.tous.length && sous.n < 1; q++) {
      const t = v.tous[q]!, d = Math.abs(t.case![0] - cx) + Math.abs(t.case![1] - cy);
      if (t.camp !== v.c.camp && t.genre !== 'ustensile' && d <= 2 && d < Math.abs(t.case![0] - ox) + Math.abs(t.case![1] - oy)) { sous.t[0] = q; sous.d[0] = 0; sous.n = 1; w *= 0.8; }
    }
  }
  if (sous.n) parcourir(b.effets, zone, sous, w === 1 ? 0.99 : w, niveau + 1, ox, oy, cx, cy, 1);
}
const ZONE_CASE: ZoneSort = { forme: 'case', taille: 0 };

/** Bondir de (ox, oy) à (cx, cy) : se rapprocher pour « colle », s'écarter du danger pour les autres. */
function valeurArrivee(ox: number, oy: number, cx: number, cy: number): number {
  const L = v.largeur, d0 = v.marche[oy * L + ox]!, d1 = v.marche[cy * L + cx]!, k = v.k;
  const peur = (danger(v, ox, oy) - danger(v, cx, cy) + v.sol[oy * L + ox]! - v.sol[cy * L + cx]!) * 0.3;
  if (v.c.comportement === 'colle' || v.c.comportement === 'embusque') return d0 > 1 && d1 < d0 && d0 < LOIN ? Math.min(12, d0 - d1) * 1.2 * k + (d1 <= 1 ? 3 * k : 0) + Math.min(0, peur) * 0.3 : -k;
  return d0 <= 2 && d1 > d0 ? peur + 2 * k : -2 * k;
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
    const t = v.tous[q]!, pv = t.victuailles + bouclierTotal(t), w = n ? poidsDe[n]![q]! : 1, prix = v.interet[q]!;
    const moyenne = (1 - chance) * (min[n]![q]! + max[n]![q]!) / 2 + chance * (mmin[n]![q]! + mmax[n]![q]!) / 2;
    let x = Math.min(moyenne, pv);
    if (t.genre !== 'ustensile') {
      const chute = (1 - chance) * probaAuMoins(min[n]![q]!, max[n]![q]!, pv) + chance * probaAuMoins(mmin[n]![q]!, mmax[n]![q]!, pv);
      x += chute * (IA.bonusChute * k + t.niveau) * (t.genre === 'commis' ? 0.4 : 1);
      if (chute >= 1 && !n && prix > 0) chuteSure = true;
      if (chute > 0 && regle && !t.interne.renfortBoss && t.genre === 'monstre' && ((regle === 'fait-main' && !outil) || (regle === 'a-la-chaine' && t.id !== v.etat.commande!.ordre?.[v.etat.commande!.prochain ?? 0]))) {
        x -= chute * 400 * k;
        chuteSure = false;
      }
    }
    if (t === v.fragile && moyenne > 0) x += IA.bonusFragile * k;
    val += x * w * (x < 0 ? 1 : prix);
  }
  const p = sort.priorite ?? 1;
  return val > RIEN * k ? (p > 1 ? val + 200 * k * (p - 1) : val * p) : val;
}

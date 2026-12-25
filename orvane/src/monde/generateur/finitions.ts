// Les dernières touches : réparations (tout le sol se rejoint), matières en fondu, petits décors, et la carte finale.
import type { CarteJouable } from '../../types/api';
import { COMMUNS, MATIERE_PLANCHES, MATIERE_TAPIS, tirer } from './catalogue';
import type { Ebauche } from './ebauche';
import { aplanirEaux } from './formes';
import { mouiller } from './mer';
import { CASES, COINS, COTE, COTE_COINS, CU, CV, KU, KV, N, N_COINS, TOUR, UM, VM, VOISINES, caseDe, distance, indice, indiceProche, lisse, xDe, yDe } from './geometrie';
import { ARENE, BORDURE, CHEMIN, EAU, GUE, MASSE, MER, PLEIN, PONT, RANGS_MAX, RESERVE, SOL, SORTIE, STRUCTURE, VIDE } from './toile';
import { distanceTrace } from './traces';

const DIST = new Int16Array(N);
/** Un bout de terre isolé plus petit que cela reste un décor : on ne lui jette pas de pont. */
const GRAND_MORCEAU = 34;

/** Une marche de plus d'un palier entre deux cases de sol ne se franchit pas : on l'adoucit. */
export function adoucirRelief(e: Ebauche): void {
  const { t } = e;
  for (let tour = 0; tour < 4; tour++) {
    let change = false;
    for (const i of CASES) {
      if (t.t[i] !== SOL) continue;
      for (let k = i * 4; k < i * 4 + 4; k++) {
        const q = VOISINES[k]!;
        if (q < 0 || t.t[q] !== SOL || t.relief[i]! - t.relief[q]! < 2) continue;
        if (t.a(i, RESERVE) && !t.a(q, RESERVE | MER)) t.relief[q] = t.relief[i]! - 1; else t.relief[i] = t.relief[q]! + 1;
        change = true;
      }
    }
    if (!change) return;
  }
}

/** Relie les morceaux de sol séparés, bouche les recoins perdus. */
export function relierLeSol(e: Ebauche): void {
  const { t } = e;
  const depart = CASES.find(i => t.estSol(i) && t.a(i, SORTIE)) ?? CASES.find(i => t.estSol(i) && t.a(i, ARENE)) ?? CASES.find(i => t.estSol(i));
  if (depart === undefined) return;
  for (let tour = 0; tour < 12; tour++) {
    t.inonder(depart, DIST);
    const perdues: number[] = [];
    let important = -1;
    for (const i of CASES) if (t.t[i] === SOL && DIST[i] === -1) { perdues.push(i); if (important < 0 && t.a(i, SORTIE | ARENE | CHEMIN)) important = i; }
    if (!perdues.length) return;
    if (important < 0) {
      // Un grand morceau mérite d'être rejoint, un petit devient décor
      const vus = new Set<number>(); let grand: number[] = [];
      for (const i of perdues) {
        if (vus.has(i)) continue;
        const bloc = [i]; vus.add(i);
        for (let k = 0; k < bloc.length; k++) for (let j = bloc[k]! * 4; j < bloc[k]! * 4 + 4; j++) { const q = VOISINES[j]!; if (q >= 0 && t.t[q] === SOL && !vus.has(q)) { vus.add(q); bloc.push(q); } }
        if (bloc.length > grand.length) grand = bloc;
        if (bloc.length < GRAND_MORCEAU) for (const q of bloc) boucher(e, q);
      }
      if (grand.length < GRAND_MORCEAU) continue;
      important = grand[0]!;
    }
    percer(e, important);
  }
  t.inonder(depart, DIST);
  for (const i of CASES) if (t.t[i] === SOL && DIST[i] === -1) boucher(e, i);
}

/** Ferme une case perdue : eau si elle touche l'eau, sinon un petit obstacle, ou un bout d'arrière-cour qu'on voit sans y entrer. */
function boucher(e: Ebauche, i: number): void {
  const { t, alea, cat } = e;
  if (t.dessus[i]) t.retirer(i);
  if (t.a(i, MER)) { mouiller(e, i); return; }
  let eau = 0, vide = 0;
  for (let k = i * 4; k < i * 4 + 4; k++) { const q = VOISINES[k]!; if (q >= 0 && t.t[q] === EAU) eau++; if (q >= 0 && t.t[q] === VIDE) vide++; }
  if (eau >= 2) { t.t[i] = EAU; t.franche[i] = ''; return; }
  if (vide >= 2) { t.t[i] = VIDE; return; }
  const serre = t.tropSerre(i), bas = cat.menus.filter(m => m.hauteur * m.taille[1] <= (serre ? 1.2 : Math.min(9, t.hautMax(i) + 0.3)));
  const m = !serre && cat.arbre.hauteur * 0.9 <= t.hautMax(i) && alea.chance(0.3) ? cat.arbre : tirer(alea, bas);
  if (m && !t.a(i, BORDURE) && alea.chance(e.style.squelette === 'nature' ? 0.7 : 0.4)) t.poser(m, i, { force: true, flou: 8 });
  else { const p = tirer(alea, cat.ambiance); if (p && alea.chance(0.6)) t.poser(p, i, { flou: 10 }); t.t[i] = PLEIN; t.marquer(i, MASSE); }
}

/**
 * Le filet de sécurité du regard : devant un endroit où l'on marche, jamais plus de deux rangs serrés de décors hauts, et rien de
 * bloquant collé à un chemin. Ce qui dépasse s'en va ; la place devient une clairière si on peut y entrer, un sous-bois sinon.
 */
export function eclaircir(e: Ebauche): number {
  const { t } = e; let coupes = 0;
  for (let tour = 0; tour < 9; tour++) {
    const trop = decorsMalPlaces(e);
    if (!trop.length) break;
    for (const i of trop) { t.retirer(i); coupes++; }
    relierLeSol(e);
  }
  return coupes;
}
/** Un bout de mur, de haie ou de barrière tout seul ne veut rien dire : on l'enlève. */
export function retirerOrphelins(e: Ebauche): void {
  const { t } = e; let n = 0;
  for (const p of t.poses) {
    if (!p || p.garde || p.ex > 1 || p.ey > 1 || !(p.genre === 'mur' || p.genre === 'haie' || p.genre === 'cloture')) continue;
    let suite = false;
    for (let k = p.i * 4; k < p.i * 4 + 4; k++) { const q = VOISINES[k]!; if (q >= 0 && t.pose(q)?.genre === p.genre) suite = true; }
    if (!suite && !t.a(p.i, MASSE)) { t.retirer(p.i); n++; }
  }
  if (n) { relierLeSol(e); eclaircir(e); }
}
/** Le plus petit recoin qui mérite deux issues, et ce qu'on élargit au plus dans une salle. */
const RECOIN = 3, GOULOTS_MAX = 12;
/**
 * Dans une salle fermée, un recoin ne tient jamais à une seule case : celui qui s'y placerait serait enfermé par le premier monstre venu
 * (ou par un boss, qui ne se contourne pas). On ouvre une case de plus à côté du goulot ; s'il n'y en a pas, le recoin se bouche.
 */
export function elargirGoulots(e: Ebauche): void {
  const { t } = e, sol = [...CASES].filter(i => t.t[i] === SOL), morceau = new Int16Array(N), bouche = new Set<number>();
  for (let tour = 0; tour < GOULOTS_MAX; tour++) {
    let goulot = -1, pire: number[] = [];
    for (const b of sol) {
      if (t.t[b] !== SOL || bouche.has(b)) continue;
      // Le goulot retiré, le sol se coupe-t-il ? On garde le plus gros des petits morceaux.
      morceau.fill(-1);
      const blocs: number[][] = [];
      for (let k = b * 4; k < b * 4 + 4; k++) {
        const depart = VOISINES[k]!;
        if (depart < 0 || t.t[depart] !== SOL || morceau[depart] !== -1) continue;
        const bloc = [depart]; morceau[depart] = blocs.length;
        for (let a = 0; a < bloc.length; a++) for (let j = bloc[a]! * 4; j < bloc[a]! * 4 + 4; j++) {
          const q = VOISINES[j]!;
          if (q >= 0 && q !== b && t.t[q] === SOL && morceau[q] === -1) { morceau[q] = blocs.length; bloc.push(q); }
        }
        blocs.push(bloc);
      }
      const petit = blocs.sort((a, c) => c.length - a.length)[1];
      if (petit && petit.length >= RECOIN && petit.length > pire.length) { pire = petit; goulot = b; }
    }
    if (goulot < 0) return;
    // Une case pleine qui touche des deux côtés : un décor d'abord, un bout de mur sinon.
    const dedans = new Set(pire); let mieux = -1, note = Infinity;
    for (const i of pire) for (let k = i * 4; k < i * 4 + 4; k++) {
      const q = VOISINES[k]!;
      if (q < 0 || t.t[q] !== PLEIN) continue;
      let dehors = false;
      for (let j = q * 4; j < q * 4 + 4; j++) { const v = VOISINES[j]!; if (v >= 0 && v !== goulot && t.t[v] === SOL && !dedans.has(v)) dehors = true; }
      if (!dehors) continue;
      const p = t.pose(q), n = (p ? (p.garde ? 100 : p.ex * p.ey) : 4) + distance(q, goulot) * 0.1;
      if (n < note) { note = n; mieux = q; }
    }
    if (mieux >= 0 && note < 100) {
      const relief = t.relief[goulot]!;
      t.retirer(mieux);
      if (t.t[mieux] !== SOL) { t.t[mieux] = SOL; t.franche[mieux] = ''; t.relief[mieux] = relief; }
      sol.push(mieux);
    } else if (!pire.some(i => t.a(i, SORTIE | CHEMIN))) for (const i of pire) boucher(e, i);
    else bouche.add(goulot);
  }
}
/** Une case de chaque décor qui gêne : troisième rang, ou collé à un chemin. */
export function decorsMalPlaces(e: Ebauche): number[] {
  const { t } = e, rang = new Uint8Array(33), dernier = new Int16Array(33).fill(-1), seuls = new Uint8Array(33).fill(1), vu = new Uint8Array(33), trop = new Set<number>(), out: number[] = [];
  const ecarter = (i: number): void => { const n = t.dessus[i]!; if (n && !trop.has(n)) { trop.add(n); out.push(i); } };
  for (const i of CASES) {
    const c = CU[i]! + 16, n = t.dessus[i]!;
    if (t.t[i] === SOL) { vu[c] = 1; rang[c] = 0; continue; }
    const p = t.pose(i);
    if (p?.bloquant && !p.garde && !trop.has(n) && t.a(i, BORDURE | CHEMIN | SORTIE)) ecarter(i);
    if (!t.haut(i) || trop.has(n)) { rang[c] = 0; continue; }
    if (!vu[c]) continue;
    if (rang[c] === 0) seuls[c] = 1; else if (dernier[c] !== n) seuls[c] = 0;
    dernier[c] = n; rang[c]!++;
    // Une seule grande chose (la merveille, une porte) a le droit d'être profonde.
    if (rang[c]! > RANGS_MAX && !seuls[c]) {
      // Ce qu'on garde fait partir son voisin de derrière
      if (!p!.garde) { ecarter(i); rang[c] = 0; continue; }
      let q = i; while (q >= 0 && t.dessus[q] === n) q = indice(xDe(q) - 1, yDe(q) - 1);
      if (q >= 0 && t.haut(q) && !t.pose(q)!.garde) ecarter(q);
    }
  }
  return out;
}

/** Ouvre le passage le moins coûteux entre une case perdue et le reste du sol. */
function percer(e: Ebauche, de: number): void {
  const { t } = e, cout = new Float32Array(N).fill(Infinity), prec = new Int16Array(N).fill(-1);
  const prix = [40, 1, 5, 12];
  cout[de] = 0;
  const file = [de];
  let but = -1;
  while (file.length) {
    let k = 0;
    for (let j = 1; j < file.length; j++) if (cout[file[j]!]! < cout[file[k]!]!) k = j;
    const i = file[k]!; file[k] = file[file.length - 1]!; file.pop();
    if (DIST[i] !== -1 && t.t[i] === SOL) { but = i; break; }
    for (let j = i * 4; j < i * 4 + 4; j++) {
      const q = VOISINES[j]!;
      if (q < 0) continue;
      const c = cout[i]! + prix[t.t[q]!]! + (t.pose(q)?.garde ? 500 : 0);
      if (c < cout[q]!) { if (cout[q] === Infinity) file.push(q); cout[q] = c; prec[q] = i; }
    }
  }
  for (let i = but; i >= 0; i = prec[i]!) {
    if (t.dessus[i]) t.retirer(i);
    if (t.t[i] !== SOL) {
      t.franche[i] = t.t[i] === PLEIN ? '' : e.sols.pont;
      if (t.t[i] !== PLEIN) t.marquer(i, PONT);
      t.t[i] = SOL;
    }
    t.marquer(i, CHEMIN);
  }
}

// ---------------------------------------------------------------------------------------------------------------------
// Matières
// ---------------------------------------------------------------------------------------------------------------------

export function peindreSols(e: Ebauche): void {
  const { t, style, sols, bruit, centre } = e;
  const seuil = (0.5 - style.taches) * 1.25;
  const tache = (matiere: string, g: number, s: number) => {
    const c = t.couche(matiere);
    for (const k of COINS) {
      const p = 0.9 * lisse(s - 0.14, s + 0.22, bruit(KU[k]! + g, KV[k]! - g, style.tailleTaches) + 0.35 * bruit(KU[k]! - g, KV[k]!, style.tailleTaches / 3));
      if (p > c[k]!) c[k] = p;
    }
  };
  // Une pièce dessinée à la main garde son plancher propre : le pays ne s'y répand pas
  const propre = !!e.ctx.plan && e.ctx.role === 'interieur';
  if (style.taches > 0 && !propre) tache(sols.second, 11, seuil);
  if (sols.tiers !== sols.second && !propre) tache(sols.tiers, 57, seuil + 0.12);
  t.peindreCases(sols.second, i => t.a(i, MASSE) && !t.franche[i], style.sousMasse);
  if (style.trace > 0) {
    for (const tr of e.traces) t.peindre(sols.chemin, (u, v) => distanceTrace(tr, u, v) + 0.35 + bruit(u, v, 2.2) * 0.75, 0.95, style.trace);
    if (!e.ctx.plan) t.peindre(sols.chemin, (u, v) => Math.hypot(u - centre.u, (v - centre.v) / 1.1) - centre.r * 0.5 + bruit(u, v, 3) * 2, 2.6, style.trace * 0.7);
  }
  // Un plan demande telle matière à telle case : si elle fait déjà partie des couches du pays, c'est là qu'on la met
  if (e.ctx.plan) for (const m of new Set([sols.second, sols.tiers, sols.chemin])) if (m !== sols.base && CASES.some(i => t.franche[i] === m)) t.peindreCases(m, i => t.franche[i] === m, 1);
}

/**
 * La couche d'eau, tout ou rien : ou bien elle couvre toutes les cases d'eau de la carte et déborde un peu sur leurs rives, ou bien elle manque et l'eau suit
 * le bord des cases (quais, canaux). Au pied d'une falaise, le rendu suit lui aussi le bord des cases. Aux gués elle reste mince : on voit le fond.
 */
function coucheEau(e: Ebauche): void {
  const { t, sols, style } = e;
  if (style.bergesFranches) return;
  const eau = (i: number): boolean => t.t[i] === EAU || t.franche[i] === sols.eau, mouilles = new Uint8Array(N_COINS), secs = new Uint8Array(N_COINS), hautes = new Uint8Array(N_COINS), gues = new Uint8Array(N_COINS);
  let rives = 0;
  for (const i of CASES) {
    const k = i + ((i / COTE) | 0);                        // coin (x, y) de la case
    if (t.a(i, GUE) && t.t[i] === SOL) for (const d of QUATRE_COINS) gues[k + d] = 1;
    if (!eau(i)) { if (t.t[i] !== VIDE) for (const d of QUATRE_COINS) secs[k + d]!++; continue; }
    for (const d of QUATRE_COINS) mouilles[k + d] = 1;
    for (let d = 0; d < 4; d++) {
      const q = VOISINES[i * 4 + d]!;
      if (q < 0 || eau(q) || t.t[q] === VIDE) continue;
      rives++;
      if (t.relief[q]! > t.relief[i]!) for (const c of COINS_COTE[d]!) hautes[k + c] = 1;
    }
  }
  if (!rives) return;
  const c = t.couche(sols.eau);
  for (const k of COINS) c[k] = mouilles[k] ? (gues[k] ? 0.62 : hautes[k] ? 0.55 : RIVE[secs[k]!]!) : gues[k] ? 0.47 : 0;
  // Une langue de terre, ou un filet d'eau, d'une case de large n'a que des rives : l'une se noierait, l'autre s'interromprait
  for (const i of CASES) if (!eau(i) && t.t[i] !== VIDE && !t.a(i, GUE | PONT)) { const k = i + ((i / COTE) | 0); if (QUATRE_COINS.reduce((s, d) => s + c[k + d]!, 0) > 2) for (const d of QUATRE_COINS) c[k + d] = Math.min(c[k + d]!, 0.44); }
  for (const i of CASES) if (eau(i)) { const k = i + ((i / COTE) | 0); if (QUATRE_COINS.every(d => c[k + d]! < 0.75)) for (const d of QUATRE_COINS) if (c[k + d]! > 0.5) c[k + d] = 0.7; }
}
/** Poids de l'eau à un coin qu'elle touche, selon le nombre de cases sèches autour : le bord de l'eau passe à la limite des cases, on voit où l'on marche. */
const RIVE = [0.98, 0.62, 0.57, 0.54] as const;
/** Ce que le rendu sait peindre : trois matières fondues en plus de l'eau, et une seule à bord net. */
const COUCHES_MAX = 3;
/**
 * Garde nette la matière où l'on marche (planches, tapis) ; la roche des hauteurs, puis ce qu'un plan demande en plus, passent en couches qui couvrent
 * exactement leurs cases. S'il y a trop de couches, la moins étendue des taches du pays s'en va.
 */
function tenirDansLeRendu(e: Ebauche): void {
  const { t, sols } = e, n = new Map<string, number>(), surQuoi = [sols.pont, MATIERE_PLANCHES, MATIERE_TAPIS];
  // Un pays dont le chemin est déjà en planches : son pont prend un autre nom, pour rester net au-dessus de l'eau
  for (const m of surQuoi) if (m === sols.base || t.couches.has(m)) for (const i of CASES) if (t.franche[i] === m) t.franche[i] = `${m}-pont`;
  for (const i of CASES) { const m = t.franche[i]; if (m && t.t[i] !== VIDE && m !== sols.base && m !== sols.eau) n.set(m, (n.get(m) ?? 0) + 1); }
  const rang = (m: string): number => (surQuoi.some(q => m.startsWith(q)) ? 2 : m === sols.flancs ? 0 : 1);
  const [nette] = [...n.keys()].filter(m => !t.couches.has(m)).sort((a, b) => rang(b) - rang(a) || n.get(b)! - n.get(a)!);
  for (const m of n.keys()) {
    if (m === nette) continue;
    const c = t.couche(m), dedans = new Uint8Array(N_COINS), autour = new Uint8Array(N_COINS);
    for (const i of CASES) if (t.t[i] !== VIDE) for (const d of QUATRE_COINS) { const k = i + ((i / COTE) | 0) + d; autour[k]!++; if (t.franche[i] === m) dedans[k]!++; }
    for (const k of COINS) if (dedans[k]) c[k] = Math.max(c[k]!, dedans[k] === autour[k] ? 0.98 : 0.66);
  }
  const poids = (m: string): number => t.couches.get(m)!.reduce((s, x) => s + x, 0);
  const taches = [...new Set([sols.second, sols.tiers])].filter(m => t.couches.has(m) && !n.has(m)).sort((a, b) => poids(a) - poids(b));
  while (taches.length && [...t.couches.keys()].filter(m => m !== sols.eau && m !== sols.base).length > COUCHES_MAX) t.couches.delete(taches.shift()!);
}

/** Les quatre coins d'une case, puis les deux qu'elle partage avec sa voisine de chaque côté (+x, +y, −x, −y). */
const QUATRE_COINS = [0, 1, COTE_COINS, COTE_COINS + 1] as const, COINS_COTE = [[1, COTE_COINS + 1], [COTE_COINS, COTE_COINS + 1], [0, COTE_COINS], [0, 1]] as const;

// ---------------------------------------------------------------------------------------------------------------------
// Petits décors
// ---------------------------------------------------------------------------------------------------------------------

/** Sème touffes, fleurs et cailloux : au pied des masses, au bord des chemins et de l'eau, par petites familles. */
export function semer(e: Ebauche, pris?: Uint8Array): void {
  const { t, alea, cat, style, bruit } = e;
  // Des pierres basses dans l'eau, de part et d'autre d'un gué : on voit de loin par où passer
  for (const i of CASES) if (t.t[i] === EAU && !t.dessus[i] && !pris?.[i] && [0, 1, 2, 3].some(d => { const q = VOISINES[i * 4 + d]!; return q >= 0 && t.t[q] === SOL && t.a(q, GUE); }) && alea.chance(0.7)) t.poser(COMMUNS.pierresGue, i, { flou: 5 });
  if (!cat.ambiance.length || style.ambiance <= 0) return;
  const familles = cat.ambiance;
  for (const i of CASES) {
    if (t.t[i] !== SOL || t.dessus[i] || t.a(i, SORTIE | PONT | STRUCTURE) || t.franche[i] || pris?.[i]) continue;
    let pied = 0, eau = 0;
    for (let k = i * 8; k < i * 8 + 8; k++) { const q = TOUR[k]!; if (q < 0) continue; if (t.t[q] === PLEIN) pied++; else if (t.t[q] === EAU) eau++; }
    const touffe = Math.max(0, bruit(CU[i]! + 200, CV[i]!, 4.2) + 0.4 * bruit(CU[i]!, CV[i]! + 90, 2) - 0.12), chemin = t.a(i, CHEMIN), arene = t.a(i, ARENE);
    const p = style.ambiance * (0.012 + 0.95 * touffe * touffe + 0.07 * Math.min(3, pied) + 0.05 * Math.min(3, eau)) * (chemin ? 0.12 : arene ? 0.45 : 1);
    if (!alea.chance(p)) continue;
    const k = Math.floor((bruit(CU[i]! - 300, CV[i]!, 7) + 1) * 0.5 * familles.length) % familles.length;
    const m = alea.chance(0.7) && !familles[k]!.pres ? familles[k]! : tirer(alea, familles, eau ? 'eau' : chemin ? 'chemin' : pied ? 'mur' : undefined);
    if (m) t.poser(m, i, { flou: 13 });
  }
}

// ---------------------------------------------------------------------------------------------------------------------
// La carte finale
// ---------------------------------------------------------------------------------------------------------------------

const TERRAIN = ['vide', 'sol', 'plein', 'eau'] as const;
const rond2 = (x: number): number => Math.round(x * 100) / 100;

export type CarteSansVie = Omit<CarteJouable, 'sorties' | 'departs' | 'recoltes' | 'pnj' | 'passages' | 'groupes' | 'depart'>;

export function exporter(e: Ebauche): CarteSansVie {
  const { t, ctx, sols } = e;
  aplanirEaux(e);   // le cadre et les finitions ont pu creuser d'autres cases d'eau
  tenirDansLeRendu(e);
  coucheEau(e);
  // Ordre de peinture : la seconde matière, la troisième, le chemin, l'eau par-dessus.
  const autres = [sols.second, sols.tiers, ...t.couches.keys()].filter(m => m !== sols.chemin && m !== sols.eau);
  const couches = [...new Set([...autres, sols.chemin, sols.eau])].filter(m => m !== sols.base && t.couches.has(m))
    .map(m => ({ matiere: m, c: t.couches.get(m)! })).filter(x => x.c.some(p => p > 0.02));
  const grille = <T>(f: (i: number) => T, vide: T): T[][] => Array.from({ length: COTE }, (_, y) => Array.from({ length: COTE }, (_, x) => { const i = y * COTE + x; return t.t[i] === VIDE ? vide : f(i); }));
  const matiereDe = (i: number): string => {
    if (t.franche[i]) return t.franche[i]!;
    if (t.t[i] === EAU) return sols.eau;
    let m = sols.base;
    const k = i + ((i / COTE) | 0);
    for (const { matiere, c } of couches) if (matiere !== sols.eau && (c[k]! + c[k + 1]! + c[k + COTE_COINS]! + c[k + COTE_COINS + 1]!) / 4 >= 0.5) m = matiere;
    return m;
  };
  const poses = t.poses.filter(p => p !== null).sort((a, b) => CV[a.i]! - CV[b.i]! || CU[a.i]! - CU[b.i]!);
  // La boîte : tout l'écran dehors, même au bord du vide ; un lieu clos et deux cases de vide autour. Au-delà, le rendu prolonge ce qu'il y trouve.
  const clos = ctx.role === 'salle' || ctx.role === 'boss' || ctx.role === 'interieur';
  let u0 = -UM, u1 = UM, v0 = 0, v1 = VM;
  if (clos || ctx.plan) {
    u0 = 99; u1 = -99; v0 = 99; v1 = -99;
    for (const i of CASES) if (t.t[i] !== VIDE) { u0 = Math.min(u0, CU[i]! - 2); u1 = Math.max(u1, CU[i]! + 2); v0 = Math.min(v0, CV[i]! - 2); v1 = Math.max(v1, CV[i]! + 2); }
  }
  const melange = couches.map(({ matiere, c }) => ({
    matiere,
    poids: Array.from({ length: COTE_COINS }, (_, y) => Array.from({ length: COTE_COINS }, (_, x) => rond2(c[y * COTE_COINS + x]!)))
  }));
  return {
    id: ctx.id, nom: ctx.nom, zone: ctx.zone, role: ctx.role, largeur: COTE, hauteur: COTE,
    terrain: grille<(typeof TERRAIN)[number]>(i => TERRAIN[t.t[i]!]!, 'vide'),
    matieres: grille(matiereDe, ''), ...(CASES.some(i => t.t[i] === SOL && t.a(i, MER)) ? { flot: sols.eau } : {}), ...(e.traits.has('large') && e.traits.has('tourbillon') ? { remous: { case: caseDe(indiceProche(e.centre.u, e.centre.v)), rayon: 5.5 } } : {}),
    relief: grille(i => t.relief[i]!, 0),
    ...(melange.length ? { melange } : {}),
    decors: poses.map(p => ({
      id: p.id, case: caseDe(p.i), bloquant: p.bloquant, echelle: rond2(p.echelle), miroir: p.miroir,
      decalage: [Math.round(p.dx), Math.round(p.dy)] as [number, number], variante: p.variante,
      ...(p.ex > 1 || p.ey > 1 ? { emprise: [p.ex, p.ey] as [number, number] } : {})
    })),
    boite: { x: (u0 - 1) * 32, y: (v0 + 14 - 1) * 16, w: (u1 - u0 + 2) * 32, h: (v1 - v0 + 2) * 16 },
    sombre: !!e.style.sombre || ctx.role === 'salle' || ctx.role === 'boss',
    ambiance: { meteo: clos ? null : ctx.biome.meteo?.type ?? null, lumiere: ctx.biome.lumiere }
  };
}

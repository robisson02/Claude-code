// Les dernières touches : réparations (tout le sol se rejoint), matières en fondu, petits décors, et la carte finale.
import type { CarteJouable } from '../../types/api';
import { MATIERE_PLANCHES, tirer } from './catalogue';
import type { Ebauche } from './ebauche';
import { CASES, COINS, COTE, COTE_COINS, CU, CV, KU, KV, N, TOUR, VOISINES, caseDe, indice, lisse, xDe, yDe } from './geometrie';
import { ARENE, BORDURE, CHEMIN, EAU, GUE, MASSE, PLEIN, PONT, RANGS_MAX, RESERVE, SOL, SORTIE, STRUCTURE, VIDE } from './toile';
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
        if (t.a(i, RESERVE) && !t.a(q, RESERVE)) t.relief[q] = t.relief[i]! - 1; else t.relief[i] = t.relief[q]! + 1;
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
  for (let tour = 0; tour < 4; tour++) {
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
  if (n) relierLeSol(e);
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
      t.franche[i] = t.t[i] === PLEIN ? '' : MATIERE_PLANCHES;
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
  if (style.taches > 0) tache(sols.second, 11, seuil);
  if (sols.tiers !== sols.second) tache(sols.tiers, 57, seuil + 0.12);
  t.peindreCases(sols.second, i => t.a(i, MASSE) && !t.franche[i], style.sousMasse);
  if (style.trace > 0) {
    for (const tr of e.traces) t.peindre(sols.chemin, (u, v) => distanceTrace(tr, u, v) + 0.35 + bruit(u, v, 2.2) * 0.75, 0.95, style.trace);
    if (!e.ctx.plan) t.peindre(sols.chemin, (u, v) => Math.hypot(u - centre.u, (v - centre.v) / 1.1) - centre.r * 0.5 + bruit(u, v, 3) * 2, 2.6, style.trace * 0.7);
  }
  // Un plan demande telle matière à telle case : si elle fait déjà partie des couches du pays, c'est là qu'on la met
  if (e.ctx.plan) for (const m of new Set([sols.second, sols.tiers, sols.chemin])) if (m !== sols.base && CASES.some(i => t.franche[i] === m)) t.peindreCases(m, i => t.franche[i] === m, 1);
}

/** Une case d'eau est toujours peinte entière ; cette couche dit seulement comment l'eau mouille ses rives. Pas de fondu au pied d'une berge haute. */
function coucheEau(e: Ebauche): void {
  const { t, sols, style } = e, vu = new Uint8Array(N);
  let c: Float32Array | null = null;
  const mouiller = (i: number, p: number): void => {
    c ??= t.couche(sols.eau);
    const k = i + ((i / COTE) | 0);
    for (const q of [k, k + 1, k + COTE_COINS, k + COTE_COINS + 1]) c[q] = Math.min(1, Math.max(c[q]!, p) + 0.06);
  };
  if (!style.bergesFranches) for (const i of CASES) {
    if (t.t[i] !== EAU || vu[i]) continue;
    const nappe = [i]; let rives = 0, hautes = 0; vu[i] = 1;
    for (let k = 0; k < nappe.length; k++) for (let j = nappe[k]! * 4; j < nappe[k]! * 4 + 4; j++) {
      const q = VOISINES[j]!;
      if (q < 0) continue;
      if (t.t[q] === EAU) { if (!vu[q]) { vu[q] = 1; nappe.push(q); } } else if (t.t[q] !== VIDE) { rives++; if (t.relief[q]! > t.relief[nappe[k]!]!) hautes++; }
    }
    if (hautes <= rives * 0.4) for (const q of nappe) mouiller(q, 0.74);
  }
  for (const i of CASES) if (t.a(i, GUE) && t.t[i] === SOL) mouiller(i, 0.52);
}

// ---------------------------------------------------------------------------------------------------------------------
// Petits décors
// ---------------------------------------------------------------------------------------------------------------------

/** Sème touffes, fleurs et cailloux : au pied des masses, au bord des chemins et de l'eau, par petites familles. */
export function semer(e: Ebauche, pris?: Uint8Array): void {
  const { t, alea, cat, style, bruit } = e;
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
  let u0 = 99, u1 = -99, v0 = 99, v1 = -99;
  for (const i of CASES) if (t.t[i] !== VIDE) { u0 = Math.min(u0, CU[i]!); u1 = Math.max(u1, CU[i]!); v0 = Math.min(v0, CV[i]!); v1 = Math.max(v1, CV[i]!); }
  const melange = couches.map(({ matiere, c }) => ({
    matiere,
    poids: Array.from({ length: COTE_COINS }, (_, y) => Array.from({ length: COTE_COINS }, (_, x) => rond2(c[y * COTE_COINS + x]!)))
  }));
  const clos = ctx.role === 'salle' || ctx.role === 'boss' || ctx.role === 'interieur';
  return {
    id: ctx.id, nom: ctx.nom, zone: ctx.zone, role: ctx.role, largeur: COTE, hauteur: COTE,
    terrain: grille<(typeof TERRAIN)[number]>(i => TERRAIN[t.t[i]!]!, 'vide'),
    matieres: grille(matiereDe, ''),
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

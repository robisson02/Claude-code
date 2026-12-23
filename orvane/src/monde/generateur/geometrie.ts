// Le repère des cartes générées. Une carte est un rectangle d'écran : la bande |x − y| ≤ 14, 55 demi-rangées de haut.
// On compose dans le repère de l'écran (u, v) : u = x − y (vers la droite, −14 à 14), v = x + y − 14 (vers le bas, 0 à 54).
// Au sol, u et v ont la même échelle : un cercle en (u, v) est un vrai cercle, vu de trois quarts par le joueur.
// Un pas à pied change toujours u ET v de 1 : une seule rangée (v constant) ou colonne (u constant) suffit donc à barrer la route.
import type { Case } from '../../types/commun';

export const COTE = 42;
export const N = COTE * COTE;
export const UM = 14;
export const VM = 54;
const DECALAGE = 14;

/** Coins de cases, pour les mélanges de matières : (COTE + 1)². */
export const COTE_COINS = COTE + 1;
export const N_COINS = COTE_COINS * COTE_COINS;

/** u et v de chaque case. */
export const CU = new Int8Array(N);
export const CV = new Int8Array(N);
/** 1 si la case est dans la bande. */
export const DANS = new Uint8Array(N);
/** Voisines à pied : +x (SE), +y (SO), −x (NO), −y (NE) ; −1 = hors de la grille. */
export const VOISINES = new Int16Array(N * 4);
/** Les huit voisines, dans l'ordre du tour : E, SE, S, SO, O, NO, N, NE de l'écran. */
export const TOUR = new Int16Array(N * 8);
/** u et v de chaque coin (le coin (cx, cy) est la pointe haute de la case (cx, cy)). */
export const KU = new Int8Array(N_COINS);
export const KV = new Int8Array(N_COINS);

const PAS: readonly Case[] = [[1, 0], [0, 1], [-1, 0], [0, -1]];
const PAS_TOUR: readonly Case[] = [[1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1]];

const cases: number[] = [];
const coins: number[] = [];

export const xDe = (i: number): number => i % COTE;
export const yDe = (i: number): number => (i / COTE) | 0;
export const caseDe = (i: number): Case => [i % COTE, (i / COTE) | 0];
/** Indice de la case (x, y), ou −1 hors de la bande. */
export function indice(x: number, y: number): number {
  if (x < 0 || y < 0 || x >= COTE || y >= COTE) return -1;
  const i = y * COTE + x;
  return DANS[i] ? i : -1;
}
/** Indice de la case qui contient le point d'écran (u, v), ou −1. */
export function indiceUV(u: number, v: number): number {
  const s = v + DECALAGE;
  return indice(Math.round((s + u) / 2), Math.round((s - u) / 2));
}
/** Comme indiceUV, en ramenant le point dans la bande. */
export function indiceProche(u: number, v: number): number {
  const uu = Math.max(-UM + 1, Math.min(UM - 1, u)), vv = Math.max(1, Math.min(VM - 1, v));
  return indiceUV(uu, vv);
}

for (let y = 0; y < COTE; y++) {
  for (let x = 0; x < COTE; x++) {
    const i = y * COTE + x, u = x - y, v = x + y - DECALAGE;
    CU[i] = u; CV[i] = v;
    DANS[i] = Math.abs(u) <= UM && v >= 0 && v <= VM ? 1 : 0;
  }
}
for (let y = 0; y < COTE; y++) {
  for (let x = 0; x < COTE; x++) {
    const i = y * COTE + x;
    PAS.forEach(([dx, dy], d) => { VOISINES[i * 4 + d] = indice(x + dx, y + dy); });
    PAS_TOUR.forEach(([dx, dy], d) => { TOUR[i * 8 + d] = indice(x + dx, y + dy); });
    if (DANS[i]) cases.push(i);
  }
}
for (let cy = 0; cy < COTE_COINS; cy++) {
  for (let cx = 0; cx < COTE_COINS; cx++) {
    const k = cy * COTE_COINS + cx, u = cx - cy, v = cx + cy - DECALAGE - 1;
    KU[k] = u; KV[k] = v;
    if (Math.abs(u) <= UM + 1 && v >= -1 && v <= VM + 1) coins.push(k);
  }
}
cases.sort((a, b) => CV[a]! - CV[b]! || CU[a]! - CU[b]!);

/** Les cases de la bande, du fond (haut de l'écran) vers l'avant. */
export const CASES = Int16Array.from(cases);
/** Les coins utiles. */
export const COINS = Int16Array.from(coins);

/** Centre du pavé de n × n cases qui contient la case : calculer une forme par pavés lui donne des pans droits, sans dents de scie. */
export function paveDe(i: number, n = 2): [number, number] {
  const x = Math.floor((i % COTE) / n) * n + (n - 1) / 2, y = Math.floor(((i / COTE) | 0) / n) * n + (n - 1) / 2;
  return [x - y, x + y - DECALAGE];
}

/** Distance à pied sans obstacle. */
export const distance = (a: number, b: number): number => Math.abs(xDe(a) - xDe(b)) + Math.abs(yDe(a) - yDe(b));
/** Distance au sol dans le repère (u, v). */
export const ecart = (i: number, u: number, v: number): number => Math.hypot(CU[i]! - u, CV[i]! - v);

/** Transition douce de 0 (t ≤ a) à 1 (t ≥ b). */
export function lisse(a: number, b: number, t: number): number {
  const x = Math.max(0, Math.min(1, (t - a) / (b - a)));
  return x * x * (3 - 2 * x);
}
export const borne = (t: number, min: number, max: number): number => (t < min ? min : t > max ? max : t);

/** Bruit doux et reproductible, dans [−1, 1] ; `e` est la taille des taches. */
export type Bruit = (u: number, v: number, e: number) => number;
export function creerBruit(graine: number): Bruit {
  const h = (x: number, y: number): number => {
    let n = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + graine) | 0;
    n = Math.imul(n ^ (n >>> 13), 1274126177);
    return ((n ^ (n >>> 16)) >>> 0) / 2147483648 - 1;
  };
  return (u, v, e) => {
    const x = u / e, y = v / e, xi = Math.floor(x), yi = Math.floor(y);
    const fx = x - xi, fy = y - yi, sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
    const a = h(xi, yi), b = h(xi + 1, yi), c = h(xi, yi + 1), d = h(xi + 1, yi + 1);
    return a + (b - a) * sx + (c - a + (a - b - c + d) * sx) * sy;
  };
}

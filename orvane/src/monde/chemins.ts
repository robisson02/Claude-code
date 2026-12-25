// À pied sur une carte : le plus court chemin (A*, 8 directions ; au combat, c'est 4) et la case libre la plus proche.
// Les tableaux sont réutilisés d'un appel à l'autre : un doigt qui glisse sur l'écran en demande un par image.
import type { CarteJouable } from '../types/api';
import type { Case } from '../types/commun';

type Occupee = (c: Case) => boolean;
/** Tout droit d'abord, puis en biais : 12 et 17 ont le rapport du côté d'un carré à sa diagonale. */
const PAS: readonly (readonly [number, number, number])[] = [[1, 0, 12], [0, 1, 12], [-1, 0, 12], [0, -1, 12], [1, 1, 17], [1, -1, 17], [-1, 1, 17], [-1, -1, 17]];

let taille = 0, cout = new Int32Array(0), prec = new Int32Array(0), vu = new Int32Array(0), tour = 0;
let tas = new Int32Array(0), rang = new Float64Array(0), n = 0;

function preparer(nb: number): void {
  if (nb > taille) { taille = nb; cout = new Int32Array(nb); prec = new Int32Array(nb); vu = new Int32Array(nb); tas = new Int32Array(nb * 4 + 8); rang = new Float64Array(nb * 4 + 8); tour = 0; }
  tour += 2; n = 0;
}
function pousser(i: number, r: number): void {
  let k = n++;
  while (k > 0) { const p = (k - 1) >> 1; if (rang[p]! <= r) break; tas[k] = tas[p]!; rang[k] = rang[p]!; k = p; }
  tas[k] = i; rang[k] = r;
}
function tirer(): number {
  const haut = tas[0]!, i = tas[--n]!, r = rang[n]!;
  let k = 0;
  for (;;) {
    let f = 2 * k + 1;
    if (f >= n) break;
    if (f + 1 < n && rang[f + 1]! < rang[f]!) f++;
    if (rang[f]! >= r) break;
    tas[k] = tas[f]!; rang[k] = rang[f]!; k = f;
  }
  tas[k] = i; rang[k] = r;
  return haut;
}

export const marchable = (c: CarteJouable, x: number, y: number): boolean => c.terrain[y]?.[x] === 'sol';
/** Cette case se traverse en barque. */
export const aFlot = (c: CarteJouable, x: number, y: number): boolean => !!c.flot && c.matieres[y]?.[x] === c.flot && c.terrain[y]![x] === 'sol';
/** Monter en barque ou en descendre vaut six pas : on ne prend pas la mer pour couper un virage. */
const EMBARQUER = 72;

/**
 * Le plus court chemin, case de départ comprise (comme dans les événements du combat), ou null si l'on ne peut pas y aller.
 * À longueur égale, le plus proche de la ligne droite. La case de départ peut être occupée (on y est), pas celle d'arrivée.
 * En biais, on ne coupe jamais un coin : les deux cases voisines doivent être libres, et on n'embarque que tout droit.
 */
export function chemin(c: CarteJouable, de: Case, vers: Case, occupees?: Occupee): Case[] | null {
  const L = c.largeur, H = c.hauteur, [x0, y0] = de, [x1, y1] = vers;
  if (!marchable(c, x1, y1)) return null;
  if (x0 === x1 && y0 === y1) return [[x0, y0]];
  if (x0 < 0 || y0 < 0 || x0 >= L || y0 >= H || occupees?.([x1, y1])) return null;
  preparer(L * H);
  const ferme = tour + 1, dx = x1 - x0, dy = y1 - y0, but = y1 * L + x1, depart = y0 * L + x0;
  cout[depart] = 0; prec[depart] = -1; vu[depart] = tour;
  pousser(depart, 0);
  while (n > 0) {
    const i = tirer();
    if (vu[i] === ferme) continue;
    if (i === but) {
      const out: Case[] = [];
      for (let k = i; k >= 0; k = prec[k]!) out.push([k % L, (k / L) | 0]);
      return out.reverse();
    }
    vu[i] = ferme;
    const x = i % L, y = (i / L) | 0, flotte = aFlot(c, x, y);
    for (const [px, py, prix] of PAS) {
      const qx = x + px, qy = y + py, q = qy * L + qx;
      if (!marchable(c, qx, qy) || vu[q] === ferme) continue;
      if (px && py && !(marchable(c, qx, y) && marchable(c, x, qy))) continue;
      const saute = !!c.flot && aFlot(c, qx, qy) !== flotte;
      if (px && py && c.flot && (saute || aFlot(c, qx, y) !== flotte || aFlot(c, x, qy) !== flotte)) continue;
      const g = cout[i]! + (saute ? EMBARQUER : prix);
      if (vu[q] === tour && cout[q]! <= g) continue;
      if (occupees && ((q !== but && occupees([qx, qy])) || (px && py && (occupees([qx, y]) || occupees([x, qy]))))) continue;
      vu[q] = tour; cout[q] = g; prec[q] = i;
      // L'écart à la ligne droite ne fait que départager les chemins de même longueur
      const a = Math.abs(qx - x1), b = Math.abs(qy - y1);
      pousser(q, g + 12 * Math.max(a, b) + 5 * Math.min(a, b) + Math.abs((qx - x0) * dy - (qy - y0) * dx) * 1e-4);
    }
  }
  return null;
}

/** La case de sol libre la plus proche à vol d'oiseau (`pres` elle-même si elle convient), ou null si tout est pris. */
export function caseLibre(c: CarteJouable, pres: Case, occupees?: Occupee): Case | null {
  const [x0, y0] = pres, max = c.largeur + c.hauteur, bon = (x: number, y: number): boolean => marchable(c, x, y) && !occupees?.([x, y]);
  if (bon(x0, y0)) return [x0, y0];
  for (let r = 1; r <= max; r++) {
    let mieux: Case | null = null, note = Infinity;
    for (let k = 0; k < r; k++) for (const [x, y] of [[x0 + r - k, y0 + k], [x0 - k, y0 + r - k], [x0 - r + k, y0 - k], [x0 + k, y0 - r + k]] as const) {
      // À distance égale, la plus proche à l'écran
      const d = Math.hypot((x - y - x0 + y0) * 2, x + y - x0 - y0);
      if (d < note && bon(x, y)) { note = d; mieux = [x, y]; }
    }
    if (mieux) return mieux;
  }
  return null;
}

// La forme du monde sur la carte peinte : où sont les pays et les cartes, et leurs côtes irrégulières, toujours les mêmes.
// Unité : une carte. La carte (x, y) est centrée en (x, y) ; le monde va de −7,5 à 7,5.
import ordre from '../../../../donnees/communs/zones-ordre.json';
import { D } from '../../../donnees';
import { monde } from '../../../monde';
import type { CarteDef } from '../../../types/contenu';

export type Point = readonly [number, number];
export interface Lieu { id: string; nom: string; role: CarteDef['role']; x: number; y: number }
export interface Pays { id: string; nom: string; niveaux: [number, number] | null; bloc: Point | null; lieux: Lieu[] }

/** Tous les pays, dans l'ordre de l'histoire, avec leurs cartes posées sur la grille. */
export function pays(): Pays[] {
  const cartes = new Map<string, Lieu[]>();
  try {
    for (const c of monde.toutesLesCartes()) if (c.coord) cartes.set(c.zone, [...(cartes.get(c.zone) ?? []), { id: c.id, nom: c.nom, role: c.role as CarteDef['role'], x: c.coord[0], y: c.coord[1] }]);
  } catch { /* sans contenu, il reste les pays et leurs noms */ }
  return ordre.map(z => ({ id: z.id, nom: D.existe('zone', z.id) ? D.zone(z.id).nom : z.nom, niveaux: z.niveaux as [number, number] | null, bloc: z.bloc as [number, number] | null, lieux: cartes.get(z.id) ?? [] }));
}

/** Des îles dans le ciel, un fond de mer et la pleine mer : ils n'ont pas de côte commune avec le continent. */
export const FLOTTANT = 'iles-flottantes', ENGLOUTI = 'abyscuits', LARGE = 'mer-de-creme';
export const aTerre = (id: string): boolean => id !== FLOTTANT && id !== ENGLOUTI && id !== LARGE;
const TERRES = new Set(ordre.filter(z => z.bloc && aTerre(z.id)).map(z => z.bloc!.join()));
const terre = (bx: number, by: number): boolean => TERRES.has(`${bx},${by}`);

// --- Un tremblé qui ne dépend que de l'endroit : deux pays voisins ont exactement la même frontière -------------------------

const coin = (i: number, j: number, s: number): number => {
  let n = Math.imul(i, 374761393) + Math.imul(j, 668265263) + Math.imul(s, 1442695041);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return (((n ^ (n >>> 16)) >>> 0) / 4294967295) * 2 - 1;
};
export function bruit(x: number, y: number, s: number): number {
  const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v);
  return (coin(i, j, s) * (1 - a) + coin(i + 1, j, s) * a) * (1 - b) + (coin(i, j + 1, s) * (1 - a) + coin(i + 1, j + 1, s) * a) * b;
}
/** 1 au bord du monde, 0 à plus d'une carte : là, les côtes ont droit à de vraies baies. */
const rivage = (v: number): number => { const t = Math.max(0, 1 - (7.5 - Math.abs(v)) / 1.4); return Math.sign(v) * t * t * (3 - 2 * t); };
const trembler = (x: number, y: number): Point => {
  const pas = (s: number) => .27 * bruit(x * .62, y * .62, s) + .13 * bruit(x * 1.7, y * 1.7, s + 1) + .055 * bruit(x * 4.4, y * 4.4, s + 2);
  // La Pointe-de-Brie avance dans la crème ; la baie du Mont-Saint-Miche recule.
  const cap = x < -4.3 && x > -4.7 ? -.75 * Math.exp(-(((y + 3.2) / .62) ** 2)) + .3 * Math.exp(-(((y + 4.7) / .3) ** 2)) + .34 * Math.exp(-(((y + .2) / .5) ** 2)) : 0;
  return [x + pas(11) + cap + rivage(x) * .62 * bruit(y * .58, 4.4, 31), y + pas(23) + rivage(y) * .62 * bruit(x * .58, 8.8, 37)];
};

/** Arrondi des coins qui donnent sur la mer, par pays : [nord-ouest, nord-est, sud-est, sud-ouest]. */
const ARRONDIS: Record<string, [number, number, number, number]> = { 'mont-saint-miche': [1.5, .5, .5, .5] };
const PAS = .11;

/** Le contour d'un pays du continent, dans le sens des aiguilles d'une montre. */
export function contour(id: string, [bx, by]: Point): Point[] {
  const g = 3 * bx - 1.5, h = 3 * by - 1.5, d = g + 3, b = h + 3, r = ARRONDIS[id] ?? [.95, .95, .95, .95];
  const libre = [!terre(bx - 1, by) && !terre(bx, by - 1), !terre(bx + 1, by) && !terre(bx, by - 1), !terre(bx + 1, by) && !terre(bx, by + 1), !terre(bx - 1, by) && !terre(bx, by + 1)].map((l, i) => (l ? r[i]! : 0));
  // Chaque coin : sa place, le sens d'où l'on arrive (vers l'intérieur du côté précédent), le sens où l'on repart.
  const coins: [Point, Point, Point][] = [[[g, h], [0, 1], [1, 0]], [[d, h], [-1, 0], [0, 1]], [[d, b], [0, -1], [-1, 0]], [[g, b], [1, 0], [0, -1]]], l: Point[] = [];
  for (let k = 0; k < 4; k++) {
    const [c, avant, apres] = coins[k]!, a = libre[k]!, [suivant] = coins[(k + 1) % 4]!, fin = libre[(k + 1) % 4]!;
    if (a) for (let t = 0; t <= 8; t++) {
      const u = (t / 8) * (Math.PI / 2), i = a * (1 - Math.sin(u)), j = a * (1 - Math.cos(u));
      l.push([c[0] + avant[0] * i + apres[0] * j, c[1] + avant[1] * i + apres[1] * j]);
    }
    const n = Math.round((3 - a - fin) / PAS), dep: Point = [c[0] + apres[0] * a, c[1] + apres[1] * a], arr: Point = [suivant[0] - apres[0] * fin, suivant[1] - apres[1] * fin];
    for (let t = a ? 1 : 0; t < n; t++) l.push([dep[0] + ((arr[0] - dep[0]) * t) / n, dep[1] + ((arr[1] - dep[1]) * t) / n]);
  }
  return l.map(([x, y]) => trembler(x, y));
}
/** Une tache irrégulière (île, mare, clairière). */
export function tache(x: number, y: number, rayon: number, graine: number, plat = 1, rudesse = .3): Point[] {
  return Array.from({ length: 40 }, (_, i) => {
    const a = (i / 40) * Math.PI * 2, r = rayon * (1 + rudesse * bruit(Math.cos(a) * 1.5 + graine * 7.3, Math.sin(a) * 1.5 - graine * 3.1, 41) + rudesse * .35 * bruit(Math.cos(a) * 4 + graine, Math.sin(a) * 4, 43));
    return [x + Math.cos(a) * r, y + Math.sin(a) * r * plat] as const;
  });
}
/** Le pays sous un point du monde (les îles comptent avec le ciel qui les entoure). */
export const paysAu = (liste: readonly Pays[], x: number, y: number): Pays | null => liste.find(p => p.bloc && p.bloc[0] === Math.round(x / 3) && p.bloc[1] === Math.round(y / 3)) ?? null;
export const lieuAu = (p: Pays, x: number, y: number): Lieu | null => p.lieux.find(l => l.x === Math.round(x) && l.y === Math.round(y)) ?? null;
/** Une carte sans coordonnées (salle, île, souterrain) se montre à la porte de son donjon, sinon au milieu de son pays. */
export function placeDe(liste: readonly Pays[], carte: string): { pays: Pays; x: number; y: number } | null {
  if (!D.existe('carte', carte)) return null;
  const zone = D.carte(carte).zone, p = liste.find(q => q.id === zone), l = p?.lieux.find(q => q.id === carte);
  if (!p) return null;
  if (l) return { pays: p, x: l.x, y: l.y };
  const porte = D.tout.donjons.find(d => d.zone === zone && (d.salles.some(s => s.carte.id === carte) || d.sallesBoss.id === carte))?.porte.carte, q = p.lieux.find(k => k.id === porte);
  return q ? { pays: p, x: q.x, y: q.y } : p.bloc ? { pays: p, x: 3 * p.bloc[0], y: 3 * p.bloc[1] } : { pays: p, x: NaN, y: NaN };
}

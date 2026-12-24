// L'ébauche : tout ce que partagent les étapes de la composition d'une carte, et la recherche de places libres.
import type { Alea, Bord } from '../../types/commun';
import type { Catalogue } from './catalogue';
import type { Contexte, SortiePlan } from './contexte';
import { CASES, COTE, CU, CV, UM, VM, type Bruit, indice, indiceUV } from './geometrie';
import type { ReglageStyle } from './styles';
import { ACCES, ARENE, CHEMIN, RESERVE, SOL, SORTIE, STRUCTURE, type Toile } from './toile';
import type { Point, Trace } from './traces';

/** Un espace ouvert où l'on se bat. */
export interface Arene { u: number; v: number; r: number }
/** Un rectangle de cases, le long des axes de la grille. */
export interface Rect { x: number; y: number; l: number; h: number }

/** Une rivière ou une faille qui traverse toute la carte. */
export interface Fosse {
  sens: 'NS' | 'EO';
  /** Milieu du lit : u en fonction de v (NS), ou v en fonction de u (EO). */
  axe: (s: number) => number;
  demi: number;
  vide: boolean;
  gue: boolean;
  passages: { avant: Point; apres: Point }[];
}

export type GenrePlace = 'etal' | 'etabli' | 'maison' | 'place' | 'porte' | 'quai';

export interface Ebauche {
  ctx: Contexte;
  t: Toile;
  alea: Alea;
  bruit: Bruit;
  cat: Catalogue;
  style: ReglageStyle;
  sols: { base: string; second: string; tiers: string; chemin: string; eau: string; flancs: string; pont: string };
  traits: Set<string>;
  /** Bords sans sortie. */
  fermes: Bord[];
  centre: Arene;
  arenes: Arene[];
  traces: Trace[];
  fosse: Fosse | null;
  /** Travaux à faire une fois les chemins tracés (creuser, monter une falaise…). */
  travaux: (() => void)[];
  /** Poids des masses du bord, dans l'ordre N, NE, E, SE, S, SO, O, NO (0 à 1). */
  poids: number[];
  /** Places déjà prises par une grande forme ou une structure. */
  pris: Arene[];
  /** Bons endroits pour les PNJ, notés par les structures. */
  places: { genre: GenrePlace; i: number }[];
  /** Passages mis en scène par une structure : la case dessinée et celle où l'on se tient. */
  scenes: Partial<Record<'porte' | 'four' | 'radeau', { i: number; acces: number }>>;
}

export const DELTA: Record<Bord, Point> = { N: [0, 1], S: [0, -1], E: [-1, 0], O: [1, 0] };
const SECTEUR: Record<Bord, number> = { N: 0, E: 2, S: 4, O: 6 };

/** Milieu de la sortie, dans le repère (u, v), à `dedans` unités du bord. */
export function pointSortie(s: Pick<SortiePlan, 'bord' | 'centre'>, dedans = 0): Point {
  switch (s.bord) {
    case 'N': return [s.centre, dedans];
    case 'S': return [s.centre, VM - dedans];
    case 'E': return [UM - dedans, s.centre];
    case 'O': return [-UM + dedans, s.centre];
  }
}

/** Les cinq cases d'une sortie, dans l'ordre du bord : la k-ième répond à la k-ième de la sortie d'en face. */
export function casesSortie(s: Pick<SortiePlan, 'bord' | 'centre'>): number[] {
  const out: number[] = [];
  for (let d = -2; d <= 2; d++) {
    const [u, v] = pointSortie(s, Math.abs(d) % 2);
    out.push(s.bord === 'N' || s.bord === 'S' ? indiceUV(u + d, v) : indiceUV(u, v + d));
  }
  return out;
}

export function reserverSorties(e: Ebauche): void {
  for (const s of e.ctx.sorties) {
    for (const i of casesSortie(s)) e.t.marquer(i, SORTIE | CHEMIN);
    const [u, v] = pointSortie(s, 2);
    for (const i of CASES) if (Math.hypot(CU[i]! - u, CV[i]! - v) <= 2.6) e.t.marquer(i, ACCES);
  }
}

/** Un coin lourd, celui d'en face un peu moins, les autres légers ; les bords fermés pèsent plus. */
export function peserLesBords(e: Ebauche): void {
  const { alea, fermes } = e, lourd = alea.entier(0, 3) * 2 + 1;
  e.poids = Array.from({ length: 8 }, (_, k) => {
    const ecart = Math.min((k - lourd + 8) % 8, (lourd - k + 8) % 8), base = [1, 0.7, 0.25, 0.35, 0.65][ecart]!;
    const ferme = fermes.some(b => SECTEUR[b] === k) ? 0.35 : 0;
    return Math.max(0, Math.min(1, base * (0.8 + alea.suivant() * 0.35) + ferme - (k === 4 ? 0.2 : 0)));
  });
}
/** Distance d'une case au bord du rectangle, au sol. */
export const auBord = (i: number): number => Math.min(UM - Math.abs(CU[i]!), CV[i]!, VM - CV[i]!);
/** Poids des masses dans la direction de la case, entre les huit secteurs du cadre. */
export function poidsSecteur(e: Ebauche, i: number): number {
  const a = Math.atan2(CV[i]! / 27 - 1, CU[i]! / UM);              // 0 = est, π/2 = sud
  const s = ((a / (Math.PI / 4)) + 10) % 8, k = Math.floor(s), f = s - k;
  return e.poids[k % 8]! * (1 - f) + e.poids[(k + 1) % 8]! * f;
}

/** Une place ronde libre, loin des chemins et des autres formes. Le rayon diminue s'il le faut, jusqu'à `min`. */
export function placeLibre(e: Ebauche, r: number, o: { min?: number; marge?: number; prefere?: (u: number, v: number) => number; bord?: number } = {}): Arene | null {
  const { t, alea } = e, marge = o.marge ?? 0.6;
  for (let q = r; q >= (o.min ?? r * 0.6); q *= 0.88) {
    const choix: { valeur: Arene; poids: number }[] = [];
    for (let v = 3; v <= 51; v += 1) for (let u = -13; u <= 13; u += 1) {
      const i = indiceUV(u, v + ((u + v) & 1));
      if (i < 0 || t.t[i] !== SOL || t.ouvert[i]! < q + marge || t.a(i, STRUCTURE)) continue;
      if (e.pris.some(p => Math.hypot(p.u - u, p.v - v) < p.r + q + 0.8)) continue;
      const versBord = 1 / (1 + Math.max(0, Math.min(UM - Math.abs(u), v, VM - v) - q * (o.bord ?? 0.8)) * 0.6);
      choix.push({ valeur: { u: CU[i]!, v: CV[i]!, r: q }, poids: Math.pow(versBord * (o.prefere ? Math.max(0, o.prefere(u, v)) : 1), 2) });
    }
    const c = alea.pondere(choix);
    if (c) return c;
  }
  return null;
}

/** Le meilleur rectangle de cases libres. `souple` accepte d'empiéter sur les clairières (cultures), jamais sur les chemins. */
export function rectLibre(e: Ebauche, tailles: readonly [number, number][], o: { souple?: boolean; note?: (r: Rect) => number; marge?: number } = {}): Rect | null {
  const { t, alea } = e, interdit = RESERVE | STRUCTURE | (o.souple ? 0 : ARENE), S = new Int16Array((COTE + 1) * (COTE + 1));
  for (let y = 0; y < COTE; y++) for (let x = 0; x < COTE; x++) {
    const i = indice(x, y), pris = i < 0 || t.t[i] !== SOL || t.dessus[i] !== 0 || (t.marque[i]! & interdit) !== 0 ? 1 : 0;
    S[(y + 1) * (COTE + 1) + x + 1] = pris + S[y * (COTE + 1) + x + 1]! + S[(y + 1) * (COTE + 1) + x]! - S[y * (COTE + 1) + x]!;
  }
  const m = o.marge ?? 0;
  for (const [l, h] of tailles) {
    let mieux: Rect | null = null, note = -Infinity;
    for (let y = m; y + h + m <= COTE; y++) for (let x = m; x + l + m <= COTE; x++) {
      const x1 = x + l + m, y1 = y + h + m, x0 = x - m, y0 = y - m;
      if (S[y1 * (COTE + 1) + x1]! - S[y0 * (COTE + 1) + x1]! - S[y1 * (COTE + 1) + x0]! + S[y0 * (COTE + 1) + x0]! > 0) continue;
      const r = { x, y, l, h }, n = (o.note ? o.note(r) : 0) + alea.suivant() * 2;
      if (n > note) { note = n; mieux = r; }
    }
    if (mieux) return mieux;
  }
  return null;
}
export const centreRect = (r: Rect): Point => [r.x + (r.l - 1) / 2 - r.y - (r.h - 1) / 2, r.x + (r.l - 1) / 2 + r.y + (r.h - 1) / 2 - 14];
/** Cases d'un rectangle. */
export function casesRect(r: Rect): number[] {
  const out: number[] = [];
  for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.l; x++) { const i = indice(x, y); if (i >= 0) out.push(i); }
  return out;
}
export function occuper(e: Ebauche, r: Rect): void {
  for (const i of casesRect(r)) e.t.marquer(i, STRUCTURE);
  const [u, v] = centreRect(r);
  e.pris.push({ u, v, r: (r.l + r.h) / 2.6 });
}

// Prépare les grilles lues par le nuanceur : cases (terrain, relief, sol à bord net) et poids des matières aux coins.
import type { CarteJouable } from '../../types/api';
import { type Matiere, matiere } from './matieres';
import { COTE_DONNEES as N, DECALAGE_DONNEES as DEC } from './nuanceur';

export interface DonneesSol {
  cases: Uint8Array; poidsA: Uint8Array; poidsB: Uint8Array;
  /** Base, quatre matières fondues, une matière à part. `poidsB` : vert, part d'eau ; bleu, rive en falaise. */
  matieres: Matiere[];
  /** Bornes du terrain en (x − y) et (x + y). */
  bornes: [number, number, number, number];
  haut: number; bas: number; eauDouce: boolean; aEau: boolean; /** On y navigue : la pleine mer. */ mer: boolean;
  /** La matière à part a des bords droits (planches, pavés) ; et si c'est un plancher, il tient sur des pilotis. */ franc: boolean; pilotis: boolean;
}
const CODES = { vide: 0, sol: 1, plein: 2, eau: 3 } as const;

export function preparerSol(c: CarteJouable): DonneesSol {
  const { boite: b } = c;
  const u0 = Math.round(b.x / 32) + 1, u1 = Math.round((b.x + b.w) / 32) - 1, s0 = Math.round(b.y / 16) + 1, s1 = Math.round((b.y + b.h) / 16) - 1;
  const couches = c.melange ?? [], flot = c.flot ?? eauDe(c), eau = couches.find(m => m.matiere === flot);   // la matière des cases d'eau, quel que soit son nom
  const fondues = couches.filter(m => m !== eau).slice(0, 3);
  const connues = new Set(couches.map(m => m.matiere));
  // La matière de base : la plus répandue de celles qui ne sont pas fondues ; l'autre (planches…) a un bord net.
  const compte = new Map<string, number>();
  c.matieres.forEach((l, y) => l.forEach((m, x) => { if (m && m !== flot && !connues.has(m) && c.terrain[y]![x] !== 'eau') compte.set(m, (compte.get(m) ?? 0) + 1); }));
  const tri = [...compte].sort((p, q) => q[1] - p[1]), base = tri[0]?.[0] ?? couches[0]?.matiere ?? 'terre', net = tri[1]?.[0];

  // Un rocher les pieds dans l'eau, ou l'eau que l'on traverse en barque : la case est pleine ou libre, mais on y peint de l'eau
  const terrain = (x: number, y: number) => { const t = c.terrain[y]?.[x] ?? 'vide'; return (t === 'plein' || (t === 'sol' && c.flot)) && flot && c.matieres[y]![x] === flot ? 'eau' : t; };
  /** Hors du terrain, on prolonge la case la plus proche. */
  const proche = (x: number, y: number): [number, number] => {
    const u = Math.max(u0, Math.min(u1, x - y)); let s = Math.max(s0, Math.min(s1, x + y));
    if ((u + s) & 1) s += s < s1 ? 1 : -1;
    return [(s + u) / 2, (s - u) / 2];
  };
  const cases = new Uint8Array(N * N * 4), poidsA = new Uint8Array(N * N * 4), poidsB = new Uint8Array(N * N * 4);
  let haut = 0, vide = false, aEau = false;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const k = (j * N + i) * 4, [x, y] = proche(i - DEC, j - DEC), t = terrain(x, y), r = c.relief[y]?.[x] ?? 0;
    if (t === 'vide') vide = true; else haut = Math.max(haut, r);
    if (t === 'eau') aEau = true;
    cases[k] = CODES[t] * 60; cases[k + 1] = r * 60; cases[k + 2] = net && c.matieres[y]?.[x] === net ? 255 : 0; cases[k + 3] = 255;
  }
  // Un coin hors du terrain reprend le plus proche ; si la parité tombe entre deux coins, leur moyenne.
  const lireCoin = (g: number[][] | undefined, i: number, j: number): number => {
    if (!g) return 0;
    const u = Math.max(u0 - 1, Math.min(u1 + 1, i - j)), v = Math.max(s0, Math.min(s1 + 2, i + j)), en = (w: number) => g[(w - u) / 2]?.[(w + u) / 2] ?? 0;
    if (!((u + v) & 1)) return en(v);
    const q = v > s0 ? en(v - 1) : en(v + 1);
    return (q + (v < s1 + 2 ? en(v + 1) : q)) / 2;
  };
  /** Au coin (x, y), l'eau touche-t-elle une terre plus haute qu'elle ? Là, la rive n'est pas une pente douce : elle suit le bord des cases. */
  const falaise = (x: number, y: number): boolean => {
    let eaux = 9, terres = -1;
    for (const [a, b] of [[x - 1, y - 1], [x, y - 1], [x - 1, y], [x, y]] as const) { const [u, v] = proche(a, b), t = terrain(u, v), r = c.relief[v]?.[u] ?? 0; if (t === 'eau') eaux = Math.min(eaux, r); else if (t !== 'vide') terres = Math.max(terres, r); }
    return terres > eaux;
  };
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const k = (j * N + i) * 4;
    for (let q = 0; q < 3; q++) poidsA[k + q] = Math.round(255 * lireCoin(fondues[q]?.poids, i - DEC, j - DEC));
    poidsB[k + 1] = Math.round(255 * lireCoin(eau?.poids, i - DEC, j - DEC));
    poidsB[k + 2] = falaise(i - DEC, j - DEC) ? 255 : 0;
    poidsA[k + 3] = poidsB[k + 3] = 255;
  }
  const noms = [base, ...[0, 1, 2].map(q => fondues[q]?.matiere ?? base), eau?.matiere ?? flot ?? 'eau', net ?? base];
  return { cases, poidsA, poidsB, matieres: noms.map(matiere), bornes: [u0, u1, s0, s1], haut, bas: vide ? -7 : -0.8, eauDouce: !!eau, aEau, mer: !!c.flot, franc: !!net && (matiere(net).droite || matiere(net).bord < 0.45), pilotis: !!net && !!matiere(net).pilotis };
}

function eauDe(c: CarteJouable): string | undefined {
  for (let y = 0; y < c.terrain.length; y++) { const x = c.terrain[y]!.indexOf('eau'); if (x >= 0 && c.matieres[y]![x]) return c.matieres[y]![x]; }
  return undefined;
}

/** Bruit doux répétable (trois champs indépendants), 256 × 256. */
export function creerBruitSol(): Uint8Array {
  const C = 256, o = new Uint8Array(C * C * 4), acc = [new Float32Array(C * C), new Float32Array(C * C), new Float32Array(C * C)];
  let g = 48271;
  const al = () => { g = (g * 48271) % 2147483647; return g / 2147483647; };
  for (const champ of acc) {
    let amp = 0.5;
    for (let p = 4; p <= 64; p *= 2, amp *= 0.55) {
      const t = Float32Array.from({ length: p * p }, al), pas = C / p;
      for (let y = 0; y < C; y++) {
        const fy = y / pas, y0 = Math.floor(fy), ty = fy - y0, sy = ty * ty * (3 - 2 * ty), l0 = (y0 % p) * p, l1 = ((y0 + 1) % p) * p;
        for (let x = 0; x < C; x++) {
          const fx = x / pas, x0 = Math.floor(fx), tx = fx - x0, sx = tx * tx * (3 - 2 * tx), a = x0 % p, b = (x0 + 1) % p;
          const h = t[l0 + a]! + (t[l0 + b]! - t[l0 + a]!) * sx, k = t[l1 + a]! + (t[l1 + b]! - t[l1 + a]!) * sx;
          champ[y * C + x]! += (h + (k - h) * sy) * amp;
        }
      }
    }
    let min = 9, max = -9;
    for (const v of champ) { if (v < min) min = v; if (v > max) max = v; }
    for (let i = 0; i < champ.length; i++) champ[i] = (champ[i]! - min) / (max - min);
  }
  for (let i = 0; i < C * C; i++) { o[i * 4] = acc[0]![i]! * 255; o[i * 4 + 1] = acc[1]![i]! * 255; o[i * 4 + 2] = acc[2]![i]! * 255; o[i * 4 + 3] = 255; }
  return o;
}

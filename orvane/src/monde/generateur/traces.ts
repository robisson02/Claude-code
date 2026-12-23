// Les tracés : chemins et lits de rivière, en courbes souples du repère (u, v), et la distance à ces courbes.
import type { Alea } from '../../types/commun';

export type Point = [number, number];

export interface Trace {
  pts: Point[];
  /** Demi-largeur en chaque point. */
  demi: number[];
}

/** Courbe souple (Catmull-Rom) qui passe par tous les points. */
export function courbe(points: readonly Point[], demi: number | ((t: number) => number), finesse = 7): Trace {
  const pts: Point[] = [], n = points.length;
  if (n === 1) return { pts: [points[0]!, points[0]!], demi: [typeof demi === 'number' ? demi : demi(0), typeof demi === 'number' ? demi : demi(1)] };
  for (let k = 0; k < n - 1; k++) {
    const p0 = points[Math.max(0, k - 1)]!, p1 = points[k]!, p2 = points[k + 1]!, p3 = points[Math.min(n - 1, k + 2)]!;
    for (let j = 0; j < finesse; j++) {
      const t = j / finesse, t2 = t * t, t3 = t2 * t;
      const f = (d: 0 | 1) => 0.5 * (2 * p1[d] + (p2[d] - p0[d]) * t + (2 * p0[d] - 5 * p1[d] + 4 * p2[d] - p3[d]) * t2 + (3 * p1[d] - p0[d] - 3 * p2[d] + p3[d]) * t3);
      pts.push([f(0), f(1)]);
    }
  }
  pts.push(points[n - 1]!);
  return { pts, demi: pts.map((_, i) => (typeof demi === 'number' ? demi : demi(i / (pts.length - 1)))) };
}

/** Ligne brisée, sans arrondi (rues, murs). */
export const ligne = (points: readonly Point[], demi: number): Trace => ({ pts: points.slice(), demi: points.map(() => demi) });

/** Points intermédiaires qui font onduler le trajet de a à b, sans jamais revenir en arrière. */
export function ondule(alea: Alea, a: Point, b: Point, ampleur: number, etapes = 2): Point[] {
  const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, nx = -dy / l, ny = dx / l;
  const out: Point[] = [a];
  let cote = alea.chance(0.5) ? 1 : -1;
  for (let k = 1; k <= etapes; k++) {
    const t = k / (etapes + 1), e = cote * ampleur * (0.4 + 0.6 * alea.suivant()) * Math.min(1, l / 14);
    out.push([a[0] + dx * t + nx * e, a[1] + dy * t + ny * e]);
    cote = -cote;
  }
  out.push(b);
  return out;
}

/** Distance du point au bord du tracé (négative dedans). */
export function distanceTrace(tr: Trace, u: number, v: number): number {
  let m = Infinity;
  const { pts, demi } = tr;
  for (let k = 0; k < pts.length - 1; k++) {
    const a = pts[k]!, b = pts[k + 1]!, dx = b[0] - a[0], dy = b[1] - a[1], pu = u - a[0], pv = v - a[1];
    const l2 = dx * dx + dy * dy, t = l2 ? Math.max(0, Math.min(1, (pu * dx + pv * dy) / l2)) : 0;
    const ex = pu - dx * t, ey = pv - dy * t, d = Math.sqrt(ex * ex + ey * ey) - (demi[k]! + (demi[k + 1]! - demi[k]!) * t);
    if (d < m) m = d;
  }
  return m;
}

export const distanceDisque = (cu: number, cv: number, r: number) => (u: number, v: number): number => Math.hypot(u - cu, v - cv) - r;

/** Écarte un trajet des grandes formes rondes (lac, gouffre) qu'il traverserait. */
export function contourner(points: Point[], ronds: readonly { u: number; v: number; r: number }[], marge: number): Point[] {
  return points.map(([u, v], k) => {
    if (k === 0 || k === points.length - 1) return [u, v];
    for (let tour = 0; tour < 2; tour++) for (const o of ronds) {
      const dx = u - o.u, dy = v - o.v, d = Math.hypot(dx, dy), r = o.r + marge;
      if (d < r) { const f = d > 0.01 ? r / d : 1; u = o.u + (d > 0.01 ? dx * f : r); v = o.v + dy * f; }
    }
    return [Math.max(-12.5, Math.min(12.5, u)), Math.max(2, Math.min(52, v))];
  });
}

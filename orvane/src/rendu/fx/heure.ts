// Les couleurs du ciel selon l'heure : ce que devient une couleur au soleil, à l'ombre, et ce qu'il reste à faire aux lampes.
import type { BiomeDef } from '../../types/contenu';

export type Rvb = [number, number, number];
/** L'état du ciel. Les couleurs multiplient celles de la carte : 1 ne change rien, plus de 1 éclaire. */
export interface Moment {
  vif: Rvb; sombre: Rvb;
  /** De 0 à 1 : ce que l'on voit des ombres de nuages, des rais du soir, et la part de nuages. */
  contraste: number; rais: number; nuages: number;
  /** La force des lampes : 0 en plein jour, 1 en pleine nuit. */
  nuit: number;
  /** Un voile de lumière qui s'ajoute à tout : le bleu de la nuit, l'or du soir. Les ombres ne sont jamais noires. */
  air: Rvb;
}
export const momentVide = (): Moment => ({ vif: [1, 1, 1], sombre: [1, 1, 1], contraste: 0, rais: 0, nuages: 0.5, nuit: 0, air: [0, 0, 0] });

export const rvb = (hex: string): Rvb => { const n = parseInt(hex.slice(1), 16); return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; };
export const entier = (c: Readonly<Rvb>, k = 1): number => { const o = (v: number) => Math.max(0, Math.min(255, Math.round(v * k * 255))); return o(c[0]) << 16 | o(c[1]) << 8 | o(c[2]); };
export const meler = (a: Readonly<Rvb>, b: Readonly<Rvb>, t: number): Rvb => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const fois = (a: Readonly<Rvb>, r: number, g = r, b = r): Rvb => [a[0] * r, a[1] * g, a[2] * b];
const clarte = (c: Readonly<Rvb>): number => 0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2];
/** Jamais plus sombre que cela : la nuit reste jouable. */
const plancher = (c: Rvb, min: number): Rvb => { const l = clarte(c); return l < min ? fois(c, min / l) : c; };

const BLANC: Rvb = [1, 1, 1], ROSE: Rvb = [1, 0.84, 0.83], VIOLET: Rvb = [0.70, 0.62, 0.80];
/** Les quatre moments d'une zone, d'après ses trois couleurs de lumière. */
export interface Journee { nuit: Moment; aube: Moment; jour: Moment; soir: Moment; dedans: Moment }
export function journee(l: BiomeDef['lumiere']): Journee {
  const j = rvb(l.jour), s = rvb(l.soir), n = rvb(l.nuit), aube = meler(meler(s, ROSE, 0.55), BLANC, 0.1);
  // Une cave ou une salle : la couleur de la nuit, réchauffée, et des lampes toujours allumées
  const dedans = plancher(meler(n, [0.80, 0.72, 0.66], 0.42), 0.62);
  return {
    jour: { vif: fois(j, 1.15), sombre: fois(j, 0.86, 0.90, 0.98), contraste: 1, rais: 0.12, nuages: 0.40, nuit: 0, air: [0, 0, 0] },
    soir: { vif: fois(meler(s, BLANC, 0.12), 1.12), sombre: plancher(meler(fois(s, 0.74), VIOLET, 0.62), 0.6), contraste: 1, rais: 1, nuages: 0.50, nuit: 0.62, air: [0.055, 0.022, 0.018] },
    aube: { vif: fois(aube, 1.05), sombre: plancher(meler(n, [0.80, 0.74, 0.84], 0.55), 0.62), contraste: 1, rais: 0.6, nuages: 0.50, nuit: 0.4, air: [0.045, 0.028, 0.045] },
    nuit: { vif: plancher(fois(n, 1.06), 0.62), sombre: plancher(fois(n, 0.90), 0.565), contraste: 1, rais: 0, nuages: 0.5, nuit: 1, air: fois(n, 0.030, 0.062, 0.135) },
    dedans: { vif: dedans, sombre: fois(dedans, 0.9), contraste: 0.6, rais: 0, nuages: 0.5, nuit: 0.92, air: fois(n, 0.024, 0.034, 0.060) }
  };
}

const HEURES: readonly (readonly [number, 'nuit' | 'aube' | 'jour' | 'soir'])[] = [[0, 'nuit'], [4.5, 'nuit'], [6.4, 'aube'], [8.4, 'jour'], [16.4, 'jour'], [18.8, 'soir'], [20, 'soir'], [21.6, 'nuit'], [24, 'nuit']];
/** Le ciel à cette heure (0 à 24), fondu entre deux moments, écrit dans `o`. */
export function ciel(q: Journee, h: number, sombre: boolean, o: Moment): Moment {
  let a = q.dedans, b = q.dedans, t = 0;
  if (!sombre) {
    let i = 1; while (i < HEURES.length - 1 && h > HEURES[i]![0]) i++;
    const u = HEURES[i - 1]!, v = HEURES[i]!, k = Math.max(0, Math.min(1, (h - u[0]) / (v[0] - u[0])));
    a = q[u[1]]; b = q[v[1]]; t = k * k * (3 - 2 * k);
  }
  for (let i = 0; i < 3; i++) { o.vif[i] = a.vif[i]! + (b.vif[i]! - a.vif[i]!) * t; o.sombre[i] = a.sombre[i]! + (b.sombre[i]! - a.sombre[i]!) * t; o.air[i] = a.air[i]! + (b.air[i]! - a.air[i]!) * t; }
  o.contraste = a.contraste + (b.contraste - a.contraste) * t; o.rais = a.rais + (b.rais - a.rais) * t; o.nuages = a.nuages + (b.nuages - a.nuages) * t; o.nuit = a.nuit + (b.nuit - a.nuit) * t;
  return o;
}

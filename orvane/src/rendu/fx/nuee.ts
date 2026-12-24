// La nuée : une réserve de particules et de rubans, toujours les mêmes, rangés dans des tableaux de nombres. Rien n'est créé en plein jeu.
// Une particule vit dans un petit monde en relief : (x, y) au sol, z au-dessus ; elle tombe, rebondit, tourne, change de couleur, s'éteint.
import type * as Phaser from 'phaser';
import { CADRES, cadre } from './formes';
import { type Crayon, Feuille, LUEUR, MATIERE, type Mode, PEINT, eclaire } from './lot';

const TOUR = Math.PI * 2;
/** Un hasard à nous : les pages d'essai le remettent à zéro pour refaire deux fois la même image. */
let suite = 48271;
export const semer = (n: number): void => { suite = Math.max(1, Math.floor(n) % 2147483646); };
export const alea = (): number => (suite = (suite * 16807) % 2147483647) / 2147483647;
export const entre = (a: number, b: number): number => a + (b - a) * alea();

type V = readonly [number, number];
/** Une sorte de grain. Longueurs en unités du monde, vitesses par seconde, `vie` en millisecondes, durées partielles en part de vie. */
export interface Grain {
  forme: string | readonly string[]; mode?: Mode; vie: V;
  /** Plus grand côté. */
  taille: V;
  /** Une à trois couleurs, de la naissance à la fin. */
  teinte?: readonly number[];
  /** Couleur de l'ombre (MATIERE), ou part d'opacité gardée de 0 à 1 (LUEUR). */
  sombre?: number;
  alpha?: number; /** Apparition et disparition. */ entre?: number; sort?: number;
  /** Taille au début et à la fin, en part de `taille`. */
  pousse?: V; /** Surgit avec un petit rebond, pendant cette part de sa vie. */ surgit?: number;
  vitesse?: V; monte?: V; poids?: number; /** Freinage. */ air?: number; /** Rebond au sol, de 0 à 1 ; absent : le sol ne compte pas. */ rebond?: number;
  angle?: V; tourne?: V; /** Couché dans le sens de sa course, et étiré par la vitesse. */ file?: number;
  /** Écrasé en hauteur : 0,5 pour ce qui est couché au sol. */ aplat?: number;
  /** Posé sur son bas. */ pied?: boolean; frisson?: number; /** Largeur multipliée. */ large?: number;
  /** Passe même quand la nuée est presque pleine. */ essentiel?: boolean;
}
export interface GrainPret {
  n: number; cadres: number[]; mode: Mode; vie: V; taille: V; rgb: number[]; sombre: number; alpha: number; entre: number; sort: number; p0: number; p1: number; surgit: number;
  vitesse: V; monte: V; poids: number; air: number; rebond: number; angle: V; tourne: V; file: number; aplat: number; pied: boolean; frisson: number; large: number; essentiel: boolean;
}
const GRAINS: GrainPret[] = [];
/** Prépare une sorte de grain, une fois pour toutes. */
export function grain(g: Grain): GrainPret {
  const t = g.teinte ?? [0xffffff], c = [t[0]!, t[t.length > 2 ? 1 : 0]!, t[t.length - 1]!], rgb = c.flatMap(q => [q >> 16 & 255, q >> 8 & 255, q & 255]);
  if (t.length === 2) for (let i = 0; i < 3; i++) rgb[3 + i] = (rgb[i]! + rgb[6 + i]!) / 2;
  const p: GrainPret = {
    n: GRAINS.length, cadres: (typeof g.forme === 'string' ? [g.forme] : g.forme).map(cadre), mode: g.mode ?? PEINT, vie: g.vie, taille: g.taille, rgb, sombre: eclaire(g.mode ?? PEINT) ? Math.round((g.sombre ?? 0) * 255) << 16 : g.sombre ?? 0, alpha: g.alpha ?? 1,
    entre: g.entre ?? 0, sort: g.sort ?? 0.35, p0: g.pousse?.[0] ?? 1, p1: g.pousse?.[1] ?? 1, surgit: g.surgit ?? 0, vitesse: g.vitesse ?? [0, 0], monte: g.monte ?? [0, 0], poids: g.poids ?? 0, air: g.air ?? 0, rebond: g.rebond ?? -1,
    angle: g.angle ?? [0, 0], tourne: g.tourne ?? [0, 0], file: g.file ?? 0, aplat: g.aplat ?? 1, pied: g.pied ?? false, frisson: g.frisson ?? 0, large: g.large ?? 1, essentiel: g.essentiel ?? false
  };
  GRAINS.push(p);
  return p;
}

const POINTS = 26;
/** Un ruban : une suite de points et de largeurs, du bout (tête) à la queue, avec un cœur plus clair si l'on veut. */
export class Ruban {
  readonly p = new Float32Array(POINTS * 3);
  n = 0; pris = false; cadre = 0; mode: Mode = LUEUR; teinteA = 0xffffff; teinteB = 0xffffff; alphaA = 1; alphaB = 0; sombre = 0; coeur = 0; teinteCoeur = 0xffffff;
  regler(forme: string, mode: Mode, teinteA: number, teinteB: number, alphaA: number, alphaB: number, sombre = 0, coeur = 0, teinteCoeur = 0xffffff): this {
    this.cadre = cadre(forme); this.mode = mode; this.teinteA = teinteA; this.teinteB = teinteB; this.alphaA = alphaA; this.alphaB = alphaB; this.sombre = eclaire(mode) ? Math.round(sombre * 255) << 16 : sombre; this.coeur = coeur; this.teinteCoeur = teinteCoeur; this.n = 0;
    return this;
  }
  vider(): void { this.n = 0; }
  point(x: number, y: number, largeur: number): void { if (this.n < POINTS) { const o = this.n++ * 3; this.p[o] = x; this.p[o + 1] = y; this.p[o + 2] = largeur; } }
  /** Avance la tête : les anciens points reculent d'un rang, le dernier s'oublie. */
  pousser(x: number, y: number, max = POINTS): void {
    const n = Math.min(this.n + 1, max, POINTS);
    this.p.copyWithin(3, 0, (n - 1) * 3); this.p[0] = x; this.p[1] = y; this.n = n;
  }
  /** Donne à chaque point sa largeur : pleine à `ventre` (part de la longueur), nulle à la queue. */
  tailler(l: number, ventre = 0.12): void { for (let i = 0; i < this.n; i++) { const k = this.n > 1 ? i / (this.n - 1) : 0; this.p[i * 3 + 2] = l * (k < ventre ? 0.35 + 0.65 * k / ventre : Math.pow(1 - (k - ventre) / (1 - ventre), 0.8)); } }
}
/** Un acteur : une image que l'on mène soi-même, image après image (tête d'un projectile, halo qui suit). */
export class Acteur {
  pris = false; cadre = 0; mode: Mode = LUEUR; x = 0; y = 0; taille = 0; angle = 0; alpha = 1; teinte = 0xffffff; sombre = 0; aplat = 1; pied = false;
}
const melange = (a: number, b: number, k: number): number => {
  const r = (a >> 16 & 255) + ((b >> 16 & 255) - (a >> 16 & 255)) * k, v = (a >> 8 & 255) + ((b >> 8 & 255) - (a >> 8 & 255)) * k, q = (a & 255) + ((b & 255) - (a & 255)) * k;
  return (r << 16) | (v << 8) | q;
};

// Rangs d'une particule dans le tableau
const X = 0, Y = 1, Z = 2, VX = 3, VY = 4, VZ = 5, ANGLE = 6, ROTATION = 7, AGE = 8, VIE = 9, TAILLE = 10, CADRE = 11, SORTE = 12, PHASE = 13, TEINTE = 14, SOMBRE = 15, ALPHA = 16, RANGS = 17;

/** La place partagée par plusieurs nuées. */
export interface Budget { max: number; n: number; /** Part des grains ordinaires que l'on garde (qualité). */ finesse: number }
const GARDES = 20;

export class Nuee extends Feuille {
  private readonly d: Float32Array;
  private n = 0;
  private readonly rubans: Ruban[];
  private readonly acteurs: Acteur[];
  /** Quand tout est pris, on travaille dans le vide : personne n'a à s'en soucier. */
  private readonly sansRuban = new Ruban(); private readonly sansActeur = new Acteur();
  /** Lumière du moment sur ce qui n'éclaire pas : la nuit, la fumée s'assombrit et la flamme non. */
  readonly ambiance: [number, number, number] = [1, 1, 1];

  constructor(scene: Phaser.Scene, profondeur: number, private readonly budget: Budget, rubans = 0, acteurs = 0) {
    super(scene, profondeur);
    this.d = new Float32Array(budget.max * RANGS);
    this.rubans = Array.from({ length: rubans }, () => new Ruban()); this.acteurs = Array.from({ length: acteurs }, () => new Acteur());
  }
  get vivantes(): number { return this.n; }

  /**
   * Jette `n` grains depuis (x, y), à la hauteur `z`. `rayon` : dispersion au départ ; `force` : multiplie les vitesses ; `echelle` : les tailles ;
   * `dir` et `ouvre` : direction et ouverture au sol, en radians (tout autour par défaut) ; `retard` et `etale` : naissances différées, en ms.
   */
  jeter(g: GrainPret, n: number, x: number, y: number, z = 0, rayon = 0, force = 1, echelle = 1, dir = 0, ouvre = TOUR, retard = 0, etale = 0, teinte = -1, sombre = -1, alpha = 1): void {
    const { d, budget: b } = this, m = g.essentiel || n <= 1 ? n : Math.max(1, Math.round(n * b.finesse)), plein = g.essentiel ? b.max : b.max - GARDES;
    for (let i = 0; i < m; i++) {
      if (b.n >= plein) return;
      const o = this.n++ * RANGS, a = dir + (m > 1 || ouvre < TOUR ? ((i + alea()) / m - 0.5) * ouvre : 0), r = rayon ? rayon * Math.sqrt(alea()) : 0, v = entre(g.vitesse[0], g.vitesse[1]) * force, ca = Math.cos(a), sa = Math.sin(a);
      b.n++;
      d[o + X] = x + ca * r; d[o + Y] = y + sa * r * 0.5; d[o + Z] = z; d[o + VX] = ca * v; d[o + VY] = sa * v * 0.5; d[o + VZ] = entre(g.monte[0], g.monte[1]) * force;
      d[o + ANGLE] = entre(g.angle[0], g.angle[1]); d[o + ROTATION] = entre(g.tourne[0], g.tourne[1]); d[o + AGE] = -retard - (etale ? alea() * etale : 0); d[o + VIE] = entre(g.vie[0], g.vie[1]); d[o + TAILLE] = entre(g.taille[0], g.taille[1]) * echelle;
      d[o + CADRE] = g.cadres[g.cadres.length > 1 ? Math.floor(alea() * g.cadres.length) : 0]!; d[o + SORTE] = g.n; d[o + PHASE] = alea() * TOUR; d[o + TEINTE] = teinte; d[o + SOMBRE] = sombre; d[o + ALPHA] = alpha;
    }
  }
  /** Une image seule, à un angle précis : le corps d'un effet. */
  poser(g: GrainPret, x: number, y: number, z = 0, echelle = 1, angle = 0, retard = 0, teinte = -1, sombre = -1, alpha = 1): void {
    const avant = this.n;
    this.jeter(g, 1, x, y, z, 0, 1, echelle, 0, TOUR, retard, 0, teinte, sombre, alpha);
    if (this.n > avant && angle) this.d[avant * RANGS + ANGLE]! += angle;
  }
  /** Un ruban, un acteur : à rendre avec `rendre`. */
  ruban(): Ruban { for (const r of this.rubans) if (!r.pris) { r.pris = true; r.n = 0; return r; } return this.sansRuban; }
  acteur(forme: string, mode: Mode, taille: number, teinte = 0xffffff, sombre = 0, aplat = 1): Acteur {
    const a = this.acteurs.find(q => !q.pris) ?? this.sansActeur;
    a.pris = true; a.cadre = cadre(forme); a.mode = mode; a.taille = taille; a.teinte = teinte; a.sombre = eclaire(mode) ? Math.round(sombre * 255) << 16 : sombre; a.aplat = aplat; a.alpha = 1; a.angle = 0; a.pied = false; a.x = a.y = -1e6;
    return a;
  }
  rendre(...r: (Ruban | Acteur)[]): void { for (const q of r) { q.pris = false; if (q instanceof Ruban) q.n = 0; } }
  vider(): void { this.budget.n -= this.n; this.n = 0; this.rendre(...this.rubans, ...this.acteurs); this.montrer(false); }

  avancer(dt: number): void {
    const { d } = this, s = dt / 1000;
    let j = 0;
    for (let i = 0; i < this.n; i++) {
      const o = i * RANGS, age = d[o + AGE]! + dt;
      if (age >= d[o + VIE]!) continue;
      d[o + AGE] = age;
      if (age > 0) {
        const g = GRAINS[d[o + SORTE]!]!, f = 1 / (1 + g.air * s);
        let vz = (d[o + VZ]! - g.poids * s) * f, z = d[o + Z]! + vz * s;
        d[o + VX]! *= f; d[o + VY]! *= f;
        if (z < 0 && g.rebond >= 0) { z = 0; vz = vz < -26 ? -vz * g.rebond : 0; d[o + VX]! *= 0.55; d[o + VY]! *= 0.55; d[o + ROTATION]! *= 0.45; }
        d[o + X]! += d[o + VX]! * s; d[o + Y]! += d[o + VY]! * s; d[o + Z] = z; d[o + VZ] = vz; d[o + ANGLE]! += d[o + ROTATION]! * s;
        if (g.frisson) { d[o + X]! += Math.sin(age * 0.0075 + d[o + PHASE]!) * g.frisson * s; d[o + Z]! += Math.cos(age * 0.0061 + d[o + PHASE]! * 2) * g.frisson * s * 0.4; }
      }
      if (j !== i) d.copyWithin(j * RANGS, o, o + RANGS);
      j++;
    }
    this.budget.n -= this.n - j; this.n = j;
    let v = j > 0;
    for (const r of this.rubans) if (r.n > 1) v = true;
    for (const a of this.acteurs) if (a.pris) v = true;
    this.montrer(v);
  }

  protected tracer(c: Crayon): void {
    for (const r of this.rubans) if (r.n > 1) this.tracerRuban(c, r);
    const { d } = this, [ar, av, ab] = this.ambiance, terne = ar < 0.995 || av < 0.995 || ab < 0.995;
    for (let i = 0; i < this.n; i++) {
      const o = i * RANGS, age = d[o + AGE]!;
      if (age <= 0) continue;
      const g = GRAINS[d[o + SORTE]!]!, k = age / d[o + VIE]!, q = CADRES[d[o + CADRE]!]!;
      let s = g.p0 + (g.p1 - g.p0) * (1 - (1 - k) * (1 - k)), al = g.alpha * d[o + ALPHA]!;
      if (k < g.surgit) { const e = k / g.surgit - 1; s *= 1 + 2.7 * e * e * e + 1.7 * e * e; }
      if (k < g.entre) al *= k / g.entre;
      if (1 - k < g.sort) al *= (1 - k) / g.sort;
      // Couleur : trois teintes au fil de la vie, ou une teinte imposée
      let R: number, V: number, B: number, sombre = d[o + SOMBRE]! >= 0 ? d[o + SOMBRE]! : g.sombre;
      const t = d[o + TEINTE]!;
      if (t >= 0) { R = t >> 16 & 255; V = t >> 8 & 255; B = t & 255; }
      else { const c3 = g.rgb, m = k < 0.5 ? k * 2 : k * 2 - 1, p = k < 0.5 ? 0 : 3; R = c3[p]! + (c3[p + 3]! - c3[p]!) * m; V = c3[p + 1]! + (c3[p + 4]! - c3[p + 1]!) * m; B = c3[p + 2]! + (c3[p + 5]! - c3[p + 2]!) * m; }
      if (terne && !eclaire(g.mode)) { R *= ar; V *= av; B *= ab; if (g.mode === MATIERE) sombre = (((sombre >> 16 & 255) * ar) << 16) | (((sombre >> 8 & 255) * av) << 8) | ((sombre & 255) * ab); }
      const e = d[o + TAILLE]! * s / (q.w > q.h ? q.w : q.h) / 2;
      let l = q.w * e * g.large, h = q.h * e, cos = 1, sin = 0;
      if (g.file) {
        const vx = d[o + VX]!, vy = d[o + VY]! - d[o + VZ]!, n = Math.hypot(vx, vy);
        if (n > 1) { cos = vx / n; sin = vy / n; } l *= 1 + g.file * n * 0.01; h *= 1 / (1 + g.file * n * 0.0022);
      } else { const a = d[o + ANGLE]!; if (a) { cos = Math.cos(a); sin = Math.sin(a); } }
      c.image(d[o + CADRE]!, g.mode, d[o + X]!, d[o + Y]! - d[o + Z]!, l, h, cos, sin, g.aplat, (R << 16) | (V << 8) | B, al, sombre, g.pied ? 1 - 2 * q.px : 0, g.pied ? -1 : 0);
    }
    for (const a of this.acteurs) {
      if (!a.pris) continue;
      const q = CADRES[a.cadre]!, e = a.taille / Math.max(q.w, q.h) / 2, t = terne && !eclaire(a.mode) ? (((a.teinte >> 16 & 255) * ar) << 16) | (((a.teinte >> 8 & 255) * av) << 8) | ((a.teinte & 255) * ab) : a.teinte;
      c.image(a.cadre, a.mode, a.x, a.y, q.w * e, q.h * e, a.angle ? Math.cos(a.angle) : 1, a.angle ? Math.sin(a.angle) : 0, a.aplat, t, a.alpha, a.sombre, a.pied ? 1 - 2 * q.px : 0, a.pied ? -1 : 0);
    }
  }

  private tracerRuban(c: Crayon, r: Ruban): void {
    const { p, n } = r;
    for (let passe = 0; passe < (r.coeur ? 2 : 1); passe++) {
      const f = passe ? r.coeur : 1, tA = passe ? r.teinteCoeur : r.teinteA, tB = passe ? melange(r.teinteCoeur, r.teinteB, 0.5) : r.teinteB;
      let gx = 0, gy = 0, dx = 0, dy = 0, tg = tA, ag = r.alphaA;
      for (let i = 0; i < n; i++) {
        const o = i * 3, a = i ? o - 3 : o, b = i < n - 1 ? o + 3 : o, tx = p[a]! - p[b]!, ty = p[a + 1]! - p[b + 1]!, m = Math.hypot(tx, ty) || 1, l = p[o + 2]! * f, nx = ty / m * l, ny = -tx / m * l;
        const Gx = p[o]! + nx, Gy = p[o + 1]! + ny, Dx = p[o]! - nx, Dy = p[o + 1]! - ny, k = i / (n - 1), t = melange(tA, tB, k), al = r.alphaA + (r.alphaB - r.alphaA) * k;
        if (i) c.quad(r.cadre, r.mode, Gx, Gy, Dx, Dy, gx, gy, dx, dy, 1 - k, 1 - (i - 1) / (n - 1), t, al, tg, ag, r.sombre);
        gx = Gx; gy = Gy; dx = Dx; dy = Dy; tg = t; ag = al;
      }
    }
  }
}

// Recoloration des images peintes. Les vêtements, les ustensiles et les icônes sont peints en rouge pur (couleur 1) et en
// bleu pur (couleur 2) ; les autres teintes (acier, bois, mie, verre) restent naturelles. On garde l'ombre et la lumière du
// peintre : seule la couleur change.

export type Couleur = readonly [number, number, number];

export function couleur(hex: string | undefined, defaut: Couleur = [200, 60, 50]): Couleur {
  const m = /^#?([0-9a-f]{6})/i.exec(hex ?? '');
  if (!m) return defaut;
  const n = parseInt(m[1]!, 16);
  return [n >> 16, (n >> 8) & 255, n & 255];
}
export const luminance = (c: Couleur): number => (.3 * c[0] + .59 * c[1] + .11 * c[2]) / 255;
const lisse = (a: number, b: number, x: number): number => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** Table d'une couleur : pour une lumière de 0 à 2 (256 pas), la teinte ombrée ou éclairée (0 à 255). */
export function rampe(c: Couleur, puissance = .95, eclat = .62): Uint8ClampedArray {
  const t = new Uint8ClampedArray(256 * 3), r = c[0] / 255, v = c[1] / 255, b = c[2] / 255;
  // une matière sombre brille moins ; une matière claire garde des ombres lisibles
  const e = eclat * (.5 + .5 * Math.min(1, luminance(c) * 1.7));
  for (let i = 0; i < 256; i++) {
    const l = i / 127.5;
    let R: number, V: number, B: number;
    if (l < 1) {
      const k = l ** puissance, o = (1 - l) * 3;
      R = r * k; V = v * k * .965 ** o; B = b * k * .95 ** o;
    } else {
      const k = Math.min(1.2, l - 1) * e;
      R = r + (1 - r) * k; V = v + (.97 - v) * k; B = b + (.9 - b) * k;
    }
    t[i * 3] = R * 255; t[i * 3 + 1] = V * 255; t[i * 3 + 2] = B * 255;
  }
  return t;
}

export interface Reglage {
  /** Teintes rouges reconnues : bornes en degrés autour de 0. */
  rouge: [number, number, number, number];
  satRouge: [number, number];
  satBleu: [number, number];
}
/** Icônes : même un rouge pâle (gras, pâte, papier) est à recolorer. */
export const POUR_ICONES: Reglage = { rouge: [-38, -26, 19, 27], satRouge: [.14, .30], satBleu: [.16, .32] };
/** Vêtements et ustensiles : le bois des manches garde sa teinte. */
export const POUR_HABITS: Reglage = { rouge: [-36, -24, 15, 22], satRouge: [.24, .42], satBleu: [.20, .38] };

/** Remplace sur place le rouge par `c1` et le bleu par `c2` (null : couleur laissée telle quelle). */
export function recolorier(p: Uint8ClampedArray, c1: Couleur | null, c2: Couleur | null, g: Reglage = POUR_ICONES): void {
  const t1 = c1 && rampe(c1), t2 = c2 && rampe(c2);
  for (let i = 0; i < p.length; i += 4) {
    if (p[i + 3]! < 3) continue;
    const r = p[i]!, v = p[i + 1]!, b = p[i + 2]!, M = Math.max(r, v, b), m = Math.min(r, v, b), d = M - m;
    if (d < 8 || M < 9) continue;
    const s = d / M;
    let h = M === r ? (v - b) / d : M === v ? 2 + (b - r) / d : 4 + (r - v) / d;
    h *= 60; if (h > 180) h -= 360;
    const lum = (.3 * r + .59 * v + .11 * b) / 255;
    let w: number, t: Uint8ClampedArray, l: number;
    if (h > -70 && h < 40) {
      if (!t1) continue;
      w = lisse(g.rouge[0], g.rouge[1], h) * (1 - lisse(g.rouge[2], g.rouge[3], h)) * lisse(g.satRouge[0], g.satRouge[1], s) * lisse(8, 26, M);
      t = t1; l = lum / .30;
    } else if (h > 170 || h < -90) {
      if (!t2) continue;
      const q = h < 0 ? h + 360 : h;
      w = lisse(186, 202, q) * (1 - lisse(248, 264, q)) * lisse(g.satBleu[0], g.satBleu[1], s) * lisse(8, 26, M);
      t = t2; l = lum / .30;
    } else continue;
    if (w <= .003) continue;
    const k = Math.min(255, Math.round(l * 127.5)) * 3, u = 1 - w;
    p[i] = r * u + t[k]! * w; p[i + 1] = v * u + t[k + 1]! * w; p[i + 2] = b * u + t[k + 2]! * w;
  }
}

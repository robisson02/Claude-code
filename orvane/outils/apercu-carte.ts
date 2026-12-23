// Dessine des cartes en vue 3/4 pour les juger : matières, relief, silhouettes des décors, sorties, départs, PNJ, récoltes.
//   npx tsx outils/apercu-carte.ts <id de zone ou de carte>… --vers <dossier> [--echelle 1] [--nu] [--noms]
// Les identifiants sont cherchés dans donnees/, puis dans les zones d'essai (tests/monde/zones.ts). Une zone donne en plus sa planche.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { deflateSync } from 'node:zlib';
import type { CarteJouable } from '../src/types/api';
import type { ZoneDef } from '../src/types/contenu';
import { graineDe } from '../src/noyau/alea';
import { type Genre, lireGenres } from '../src/monde/generateur/catalogue';

type RVB = [number, number, number];
const hex = (s: string): RVB => [parseInt(s.slice(1, 3), 16), parseInt(s.slice(3, 5), 16), parseInt(s.slice(5, 7), 16)];
const mele = (a: RVB, b: RVB, t: number): RVB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const lumiere = (c: RVB, k: number): RVB => (k >= 1 ? mele(c, [255, 250, 235], Math.min(1, (k - 1) * 1.6)) : [c[0] * k, c[1] * k, c[2] * (k + (1 - k) * 0.12)]);

/** Une image en mémoire, avec quelques formes simples. */
export class Image {
  readonly px: Uint8ClampedArray;
  constructor(readonly l: number, readonly h: number, fond: RVB = [24, 26, 34]) {
    this.px = new Uint8ClampedArray(l * h * 3);
    for (let i = 0; i < l * h; i++) { this.px[i * 3] = fond[0]; this.px[i * 3 + 1] = fond[1]; this.px[i * 3 + 2] = fond[2]; }
  }
  point(x: number, y: number, c: RVB, a = 1): void {
    if (x < 0 || y < 0 || x >= this.l || y >= this.h) return;
    const k = ((y | 0) * this.l + (x | 0)) * 3, p = this.px;
    p[k] = p[k]! + (c[0] - p[k]!) * a; p[k + 1] = p[k + 1]! + (c[1] - p[k + 1]!) * a; p[k + 2] = p[k + 2]! + (c[2] - p[k + 2]!) * a;
  }
  poly(pts: [number, number][], c: RVB, a = 1): void {
    let y0 = Infinity, y1 = -Infinity;
    for (const [, y] of pts) { y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    for (let y = Math.max(0, Math.floor(y0)); y <= Math.min(this.h - 1, Math.ceil(y1)); y++) {
      const xs: number[] = [], yc = y + 0.5;
      for (let i = 0; i < pts.length; i++) {
        const [ax, ay] = pts[i]!, [bx, by] = pts[(i + 1) % pts.length]!;
        if ((ay <= yc) !== (by <= yc)) xs.push(ax + (yc - ay) / (by - ay) * (bx - ax));
      }
      xs.sort((p, q) => p - q);
      for (let k = 0; k + 1 < xs.length; k += 2) for (let x = Math.max(0, Math.round(xs[k]!)); x < Math.min(this.l, Math.round(xs[k + 1]!)); x++) this.point(x, y, c, a);
    }
  }
  /** Ellipse éclairée d'en haut à gauche. */
  boule(cx: number, cy: number, rx: number, ry: number, c: RVB, a = 1, relief = 0.35): void {
    for (let y = Math.floor(cy - ry); y <= cy + ry; y++) for (let x = Math.floor(cx - rx); x <= cx + rx; x++) {
      const dx = (x + 0.5 - cx) / rx, dy = (y + 0.5 - cy) / ry, d = dx * dx + dy * dy;
      if (d <= 1) this.point(x, y, relief ? lumiere(c, 1 + relief * (-0.5 * dx - 0.75 * dy - 0.1)) : c, a);
    }
  }
  trait(x0: number, y0: number, x1: number, y1: number, c: RVB, e = 1, a = 1): void {
    const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 1.5) + 1;
    for (let k = 0; k <= n; k++) {
      const x = x0 + (x1 - x0) * k / n, y = y0 + (y1 - y0) * k / n;
      if (e <= 1) this.point(Math.round(x), Math.round(y), c, a);
      else for (let j = 0; j < e; j++) for (let i = 0; i < e; i++) this.point(Math.round(x + i - e / 2), Math.round(y + j - e / 2), c, a);
    }
  }
  reduire(f: number): Image {
    const o = new Image(Math.floor(this.l / f), Math.floor(this.h / f));
    for (let y = 0; y < o.h; y++) for (let x = 0; x < o.l; x++) for (let k = 0; k < 3; k++) {
      let s = 0;
      for (let j = 0; j < f; j++) for (let i = 0; i < f; i++) s += this.px[((y * f + j) * this.l + x * f + i) * 3 + k]!;
      o.px[(y * o.l + x) * 3 + k] = s / (f * f);
    }
    return o;
  }
  coller(o: Image, x0: number, y0: number): void {
    for (let y = 0; y < o.h && y + y0 < this.h; y++) this.px.set(o.px.subarray(y * o.l * 3, y * o.l * 3 + Math.min(o.l, this.l - x0) * 3), ((y + y0) * this.l + x0) * 3);
  }
  png(): Buffer {
    const brut = Buffer.alloc((this.l * 3 + 1) * this.h);
    for (let y = 0; y < this.h; y++) Buffer.from(this.px.buffer, y * this.l * 3, this.l * 3).copy(brut, y * (this.l * 3 + 1) + 1);
    const bloc = (nom: string, d: Buffer): Buffer => {
      const b = Buffer.alloc(d.length + 12); b.writeUInt32BE(d.length, 0); b.write(nom, 4, 'ascii'); d.copy(b, 8);
      let c = ~0; for (let i = 4; i < d.length + 8; i++) { c ^= b[i]!; for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0); }
      b.writeUInt32BE(~c >>> 0, d.length + 8); return b;
    };
    const e = Buffer.alloc(13); e.writeUInt32BE(this.l, 0); e.writeUInt32BE(this.h, 4); e[8] = 8; e[9] = 2;
    return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), bloc('IHDR', e), bloc('IDAT', deflateSync(brut, { level: 4 })), bloc('IEND', Buffer.alloc(0))]);
  }
  /** Petites capitales de 3 × 5 points. */
  texte(s: string, x: number, y: number, c: RVB, e = 1): void {
    let cx = x - (s.length * 4 * e) / 2;
    for (const l of s.normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase()) {
      const g = LETTRES[l] ?? LETTRES['?']!;
      for (let k = 0; k < 15; k++) if (g[k] === '1') for (let j = 0; j < e; j++) for (let i = 0; i < e; i++) this.point(cx + (k % 3) * e + i, y + ((k / 3) | 0) * e + j, c);
      cx += 4 * e;
    }
  }
}
const LETTRES: Record<string, string> = {
  A: '010101111101101', B: '110101110101110', C: '011100100100011', D: '110101101101110', E: '111100110100111', F: '111100110100100', G: '011100101101011', H: '101101111101101', I: '111010010010111',
  J: '001001001101010', K: '101101110101101', L: '100100100100111', M: '101111111101101', N: '110101101101101', O: '010101101101010', P: '110101110100100', Q: '010101101111011', R: '110101110101101', S: '011100010001110',
  T: '111010010010010', U: '101101101101111', V: '101101101101010', W: '101101111111101', X: '101101010101101', Y: '101101010010010', Z: '111001010100111', '0': '111101101101111', '1': '010110010010111', '2': '110001010100111',
  '3': '110001010001110', '4': '101101111001001', '5': '111100110001110', '6': '011100111101111', '7': '111001010010010', '8': '111101111101111', '9': '111101111001110', '-': '000000111000000', '.': '000000000000010',
  ' ': '000000000000000', "'": '010010000000000', '?': '110001010000010', '(': '010100100100010', ')': '010001001001010', ':': '000010000010000'
};

/** Couleur d'une matière : la table donnée, sinon son nom, sinon la palette du biome. */
export function couleurMatiere(m: string, zone: ZoneDef, table: Record<string, string>): RVB {
  if (table[m]) return hex(table[m]!);
  const { palette, sols } = zone.biome, dom = hex(palette.dominante), app = hex(palette.appui);
  if (m === 'planches') return [150, 112, 72];
  if (m === 'tapis-roulant') return [96, 88, 92];
  if (m === 'eau' || m === sols.eau) return /lait|creme/.test(m) ? [236, 228, 204] : [92, 142, 156];
  const parNom: [RegExp, string][] = [[/herbe|pelouse|alpage|mousse|prairie/, '#a3b06a'], [/sable|dune/, '#e4c88e'], [/neige|farine|meringue/, '#efe9da'], [/pave|dalle|beton|bitume|goudron/, '#a59d92'], [/terre|boue|tourbe|humus|vase/, '#8a6e50'], [/brique/, '#9c5f48'], [/planche|bois|parquet/, '#a67c50']];
  const nom = parNom.find(([r]) => r.test(m));
  const base = m === sols.base ? dom : m === sols.secondaires[0] ? app : m === sols.chemin ? lumiere(mele(dom, app, 0.5), 1.25) : m === zone.biome.flancs ? lumiere(app, 0.7) : mele(dom, app, 0.6);
  return nom ? mele(base, hex(nom[1]), 0.6) : base;
}

export interface OptionsApercu { couleurs?: Record<string, string>; feuilles?: string; nu?: boolean; noms?: boolean }

const HP = 15;                                                                  // hauteur d'un palier de relief
/** L'image d'une carte à l'échelle 1 (64 × 32 par case). */
export function dessiner(carte: CarteJouable, zone: ZoneDef, o: OptionsApercu = {}): Image {
  const marge = 40, haut = 190, b = carte.boite, im = new Image(Math.round(b.w) + marge * 2, Math.round(b.h) + haut + marge, carte.sombre ? [14, 14, 20] : mele(hex(zone.biome.palette.ciel[1]), hex(zone.biome.palette.ombre), 0.35));
  const ox = -b.x + marge, oy = -b.y + haut, h = carte.hauteur, l = carte.largeur;
  const ecran = (x: number, y: number): [number, number] => [(x - y) * 32 + ox, (x + y) * 16 + oy];
  const table = o.couleurs ?? {}, couleurs = new Map<string, RVB>(), col = (m: string): RVB => { let c = couleurs.get(m); if (!c) couleurs.set(m, (c = couleurMatiere(m, zone, table))); return c; };
  const T = (x: number, y: number) => (y < 0 || x < 0 || y >= h || x >= l ? 'vide' : carte.terrain[y]![x]!);
  const douce = (carte.melange ?? []).find(m => m.matiere === (zone.biome.sols.eau ?? 'eau'))?.poids;
  const R = (x: number, y: number) => (T(x, y) === 'vide' ? -4 : carte.relief[y]![x]! - (T(x, y) === 'eau' && !((douce?.[y]?.[x] ?? 0) > 0.6) ? 0.45 : 0));
  const bruit = (x: number, y: number) => { let n = Math.imul(x, 374761393) + Math.imul(y, 668265263); n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296 - 0.5; };
  const couches = (carte.melange ?? []).map(m => ({ c: col(m.matiere), p: m.poids, eau: m.matiere === (zone.biome.sols.eau ?? 'eau') }));
  const franches = new Set((carte.melange ?? []).map(m => m.matiere)); franches.add(zone.biome.sols.base);
  const base = col(zone.biome.sols.base), flanc = col(zone.biome.flancs), ombre = hex(zone.biome.palette.ombre), accent = hex(zone.biome.palette.accent);
  const genreDe = lireGenres(zone.biome, zone.id);
  const feuille = o.feuilles ? hex(o.feuilles) : mele(hex(zone.biome.palette.dominante), [110, 140, 70], 0.55);

  const sol = (x: number, y: number): void => {
    const t = T(x, y); if (t === 'vide') return;
    const r = R(x, y) * HP, [cx, cy] = ecran(x, y), m = carte.matieres[y]![x]!, franche = !franches.has(m) || t === 'eau';
    // Flancs visibles : sud-est (+x) et sud-ouest (+y)
    const bas = (q: number) => Math.min(4.5 * HP, r - Math.max(q, -4) * HP);
    const dSE = bas(R(x + 1, y)), dSO = bas(R(x, y + 1)), roche = franche && t !== 'eau' && m !== 'planches' ? col(m) : mele(flanc, base, 0.12);
    const yy = cy - r;
    for (let k = 0; k < dSO; k++) for (let i = 0; i < 32; i++) im.point(cx - 32 + i, yy + i / 2 + k, lumiere(roche, 0.86 - 0.002 * k + bruit((x * 32 + i) >> 2, (y * 7 + k) >> 1) * 0.16 - (k % 11 === 0 ? 0.08 : 0)));
    for (let k = 0; k < dSE; k++) for (let i = 0; i < 32; i++) im.point(cx + i, yy + 16 - i / 2 + k, lumiere(roche, 0.66 - 0.002 * k + bruit((x * 32 + i) >> 2, (y * 7 + k) >> 1) * 0.14 - (k % 11 === 0 ? 0.08 : 0)));
    const plein = franche ? col(m) : null;
    for (let j = -16; j < 16; j++) {
      const large = 32 - Math.abs(j + 0.5) * 2;
      for (let i = Math.ceil(-large); i < large; i++) {
        const fx = (i + 0.5) / 64 + (j + 0.5) / 32 + 0.5, fy = (j + 0.5) / 32 - (i + 0.5) / 64 + 0.5;
        let c: RVB = base; let eau = t === 'eau' && !!plein;
        if (plein) c = plein;
        else for (const k of couches) {
          const p0 = k.p[y]!, p1 = k.p[y + 1]!;
          let w = (p0[x]! * (1 - fx) + p0[x + 1]! * fx) * (1 - fy) + (p1[x]! * (1 - fx) + p1[x + 1]! * fx) * fy;
          if (w <= 0) continue;
          if (k.eau) {
            // Comme le vrai rendu : mince, l'eau laisse voir le fond ; épaisse, elle le cache
            const b = w + bruit((cx + i) >> 1, (cy + j) >> 1) * 0.3, mouille = Math.max(0, Math.min(1, (b - 0.43) / 0.14)), large = Math.max(0, Math.min(1, (w - 0.5) / 0.45));
            c = mele(c, mele(lumiere(mele(c, k.c, 0.38), 1.1), k.c, large), mouille); if (mouille > 0.6 && large > 0.2) eau = true;
            continue;
          }
          // Bord un peu déchiré, comme au pinceau
          w = Math.max(0, Math.min(1, (w - 0.5) * 2.6 + 0.5 + bruit((cx + i) >> 1, (cy + j) >> 1) * 0.35));
          c = mele(c, k.c, w);
        }
        const g = bruit(cx + i, cy + j) * 0.07 + bruit((cx + i) >> 3, (cy + j) >> 2) * 0.06;
        let k = 1.0 + g;
        if (eau) k = 0.97 + 0.05 * Math.sin((cy + j) * 0.7 + Math.sin((cx + i) * 0.06) * 2.2) + g * 0.3;
        if (m === 'planches') k += (Math.floor(fx * 4) % 2 ? 0.05 : -0.05) + (fx * 4 % 1 < 0.12 ? -0.2 : 0);
        if (m === 'tapis-roulant') k = (Math.abs(fx - 0.5) > 0.4 && Math.abs(fy - 0.5) > 0.4 ? 0.8 : 0.95) + (Math.floor((fx + fy) * 5) % 2 ? 0.08 : -0.12);
        if (t === 'plein' && plein) k *= 1.06;
        im.point(cx + i, yy + j, lumiere(c, k));
      }
    }
    // Arête éclairée au bord d'un palier, ombre au pied d'une marche
    if (R(x, y - 1) > R(x, y) + 0.8) im.poly([[cx, yy - 16], [cx + 32, yy], [cx + 24, yy + 4], [cx - 8, yy - 12]], ombre, 0.28);
    if (R(x - 1, y) > R(x, y) + 0.8) im.poly([[cx, yy - 16], [cx - 32, yy], [cx - 24, yy + 4], [cx + 8, yy - 12]], ombre, 0.28);
  };

  const parCase = new Map<number, CarteJouable['decors']>();
  for (const d of carte.decors) { const k = d.case[1] * l + d.case[0], q = parCase.get(k); if (q) q.push(d); else parCase.set(k, [d]); }

  const boite = (x0: number, y0: number, x1: number, y1: number, z: number, hh: number, c: RVB): void => {
    const A = ecran(x0, y0), B = ecran(x1, y0), C = ecran(x1, y1), E = ecran(x0, y1);
    im.poly([[E[0], E[1] - z], [C[0], C[1] - z], [C[0], C[1] - z - hh], [E[0], E[1] - z - hh]], lumiere(c, 0.86));
    im.poly([[B[0], B[1] - z], [C[0], C[1] - z], [C[0], C[1] - z - hh], [B[0], B[1] - z - hh]], lumiere(c, 0.64));
    im.poly([A, B, C, E].map(([px, py]) => [px, py - z - hh]), lumiere(c, 1.1));
  };

  const decor = (d: CarteJouable['decors'][number]): void => {
    const [x, y] = d.case, [ex, ey] = d.emprise ?? [1, 1], def = zone.biome.decors.find(k => k.id === d.id), genre: Genre = def?.usage === 'donjon' ? 'porte' : def?.usage === 'village' && ex > 1 ? 'maison' : genreDe(d.id, d.bloquant);
    const H = (def?.hauteur ?? HAUTEUR[genre]) * d.echelle * 64, z = Math.max(0, R(x, y)) * HP, g = graineDe(d.id), v = (g >>> 3) % 7 / 7;
    const mx = x - (ex - 1) / 2, my = y - (ey - 1) / 2, [px, py] = ecran(mx, my), cx = px + d.decalage[0], cy = py + d.decalage[1] - z, w = 26 * d.echelle * (ex > 1 ? 1.25 : 1);
    const bois: RVB = mele([120, 86, 56], accent, 0.12), pierre = lumiere(mele(flanc, [190, 182, 168], 0.35), 0.95 + 0.12 * v);
    if (d.bloquant || H > 30) im.boule(cx + 6, cy + 4, Math.max(8, w * (ex + ey) / 2 * 0.95), Math.max(4, w * (ex + ey) / 4 * 0.95), ombre, 0.3, 0);
    if (def?.usage === 'remarquable') {
      const c = mele(accent, pierre, 0.35), r = (ex + ey) / 2 * 27;
      boite(mx - ex / 2 + 0.05, my - ey / 2 + 0.05, mx + ex / 2 - 0.05, my + ey / 2 - 0.05, z, 12, pierre);
      im.boule(cx, cy - 12 - H * 0.3, r, H * 0.36, c); im.boule(cx, cy - 12 - H * 0.66, r * 0.62, H * 0.26, lumiere(c, 1.08)); im.boule(cx, cy - 12 - H * 0.92, r * 0.25, H * 0.1, hex('#ffd98a'));
      return;
    }
    switch (genre) {
      case 'maison': {
        const m = 0.46, x0 = mx - ex * m, x1 = mx + ex * m, y0 = my - ey * m, y1 = my + ey * m, mur: RVB = mele([232, 214, 184], flanc, 0.25 + v * 0.2), toit = mele(accent, [120, 70, 50], 0.35 + 0.3 * ((d.variante & 1) as number)), hm = H * 0.55;
        boite(x0, y0, x1, y1, z, hm, mur);
        const s = (a: number, c: number, e: number): [number, number] => { const [q, r2] = ecran(a, c); return [q, r2 - z - e]; };
        if (d.miroir) {                                                        // faîte le long de y, façade au sud-est
          im.poly([s(x0, y1 + 0.1, hm), s(mx, y1 + 0.1, H), s(mx, y0, H), s(x0, y0, hm)], lumiere(toit, 1.05));
          im.poly([s(x1 + 0.1, y1 + 0.1, hm - 4), s(mx, y1 + 0.1, H), s(mx, y0 - 0.1, H), s(x1 + 0.1, y0 - 0.1, hm - 4)], lumiere(toit, 0.82));
          im.poly([s(x0, y1, hm), s(x1, y1, hm), s(mx, y1, H - 4)], lumiere(mur, 0.86));
          im.poly([s(x1, my + 0.22, 0), s(x1, my - 0.12, 0), s(x1, my - 0.12, 34), s(x1, my + 0.22, 34)], bois);
        } else {
          im.poly([s(x0, y1 + 0.1, hm - 4), s(x1, y1 + 0.1, hm - 4), s(x1, my, H), s(x0, my, H)], lumiere(toit, 1));
          im.poly([s(x0, y0, hm), s(x1, y0, hm), s(x1, my, H), s(x0, my, H)], lumiere(toit, 0.9));
          im.poly([s(x1, y1, hm), s(x1, y0, hm), s(x1, my, H - 4)], lumiere(mur, 0.66));
          im.poly([s(mx - 0.12, y1, 0), s(mx + 0.22, y1, 0), s(mx + 0.22, y1, 34), s(mx - 0.12, y1, 34)], bois);
        }
        return;
      }
      case 'arbre': {
        const c = lumiere(mele(feuille, accent, v * 0.25), 0.88 + 0.3 * ((g >>> 7) % 5) / 5), n = ex > 1 ? 1.25 : 1;
        if (H < 75) { im.boule(cx, cy - H * 0.35, w * 0.85, H * 0.42, mele(c, bois, 0.35)); im.boule(cx - 5, cy - H * 0.62, w * 0.5, H * 0.26, lumiere(c, 1.05)); return; }
        im.poly([[cx - 5 * n, cy + 3], [cx + 5 * n, cy + 3], [cx + 3 * n, cy - H * 0.5], [cx - 3 * n, cy - H * 0.5]], bois);
        if (/sapin|meleze|cypres|genevrier/.test(d.id)) { for (let k = 0; k < 3; k++) im.poly([[cx - w * (1 - k * 0.26), cy - H * (0.2 + k * 0.22)], [cx, cy - H * (0.58 + k * 0.21)], [cx + w * (1 - k * 0.26), cy - H * (0.2 + k * 0.22)]], lumiere(c, 0.85 + k * 0.1)); return; }
        if (/palmier/.test(d.id)) { for (let k = 0; k < 6; k++) { const a = k * 1.05 + g; im.boule(cx + Math.cos(a) * w * 0.7, cy - H * 0.9 + Math.sin(a) * w * 0.32, w * 0.6, 6, lumiere(c, 0.9 + 0.05 * k)); } return; }
        im.boule(cx + w * 0.42, cy - H * 0.52, w * 0.72, H * 0.25, lumiere(c, 0.84)); im.boule(cx - w * 0.45, cy - H * 0.55, w * 0.75, H * 0.26, lumiere(c, 0.95)); im.boule(cx, cy - H * 0.74, w * 0.9, H * 0.27, lumiere(c, 1.05));
        return;
      }
      case 'roche': case 'meule': {
        const c = genre === 'meule' ? mele([226, 196, 132], accent, v * 0.2) : pierre;
        if (genre === 'meule') { im.boule(cx, cy - H * 0.3, w * 0.95, H * 0.5, c); return; }
        const p = (a: number, e: number): [number, number] => [cx + a * w, cy - e * H];
        im.poly([p(-1, -0.05), p(-0.85, 0.45), p(-0.35, 0.95), p(0.2, 1), p(0.15, 0.35), p(0.1, -0.2)], lumiere(c, 0.92));
        im.poly([p(0.1, -0.2), p(0.15, 0.35), p(0.2, 1), p(0.7, 0.7), p(1, 0.2), p(0.9, -0.05)], lumiere(c, 0.68));
        im.poly([p(-0.35, 0.95), p(0.2, 1), p(0.7, 0.7), p(0.15, 0.62)], lumiere(c, 1.12));
        return;
      }
      case 'mur': case 'haie': case 'cloture': {
        const c = genre === 'haie' ? feuille : genre === 'cloture' ? bois : pierre, e = genre === 'cloture' ? 0.1 : genre === 'haie' ? 0.32 : 0.2, hh = H * (genre === 'cloture' ? 0.8 : 1);
        if (d.miroir) boite(mx - e, my - ey / 2, mx + e, my + ey / 2, z, hh, c); else boite(mx - ex / 2, my - e, mx + ex / 2, my + e, z, hh, c);
        return;
      }
      case 'caisse': boite(mx - 0.33, my - 0.33, mx + 0.33, my + 0.33, z, H * 0.8, mele(bois, [205, 165, 110], 0.4 + v * 0.3)); return;
      case 'tonneau': { const q = 16 * (ex + ey) / 2; im.boule(cx, cy - 2, q, q * 0.55, bois, 1, 0.2); im.poly([[cx - q, cy - 3], [cx + q, cy - 3], [cx + q, cy - H * 0.75], [cx - q, cy - H * 0.75]], mele(bois, accent, 0.15)); im.boule(cx, cy - H * 0.75, q, q * 0.5, lumiere(bois, 1.25), 1, 0.1); return; }
      case 'tombe': boite(mx - 0.3, my - 0.14, mx + 0.3, my + 0.14, z, H * 0.85, pierre); return;
      case 'colonne': if (/poteau|pieu/.test(d.id)) { im.poly([[cx - 5, cy], [cx + 5, cy], [cx + 4, cy - H], [cx - 4, cy - H]], bois); im.boule(cx, cy - H, 5, 3, lumiere(bois, 1.3), 1, 0); return; } im.boule(cx, cy, 15, 8, pierre, 1, 0); im.poly([[cx - 13, cy], [cx + 13, cy], [cx + 11, cy - H], [cx - 11, cy - H]], lumiere(pierre, 0.85)); im.poly([[cx - 13, cy], [cx - 2, cy], [cx - 2, cy - H], [cx - 11, cy - H]], lumiere(pierre, 1.02)); im.boule(cx, cy - H, 14, 7, lumiere(pierre, 1.15), 1, 0); return;
      case 'lampe': im.trait(cx, cy, cx, cy - H, bois, 4); im.boule(cx, cy - H, 26, 22, [255, 214, 120], 0.3, 0); im.boule(cx, cy - H, 8, 9, [255, 236, 170], 1, 0); return;
      case 'etal': { boite(mx - ex * 0.42, my - ey * 0.42, mx + ex * 0.42, my + ey * 0.42, z, H * 0.34, bois); const q = (a: number, c2: number, e: number): [number, number] => { const [r1, r2] = ecran(a, c2); return [r1, r2 - z - e]; };
        for (let k = 0; k < 4; k++) { const a0 = mx - ex * 0.5 + ex * k / 4, a1 = a0 + ex / 4; im.poly([q(a0, my + ey * 0.55, H * 0.72), q(a1, my + ey * 0.55, H * 0.72), q(a1, my - ey * 0.45, H), q(a0, my - ey * 0.45, H)], k % 2 ? [246, 234, 208] : accent); } return; }
      case 'puits': im.boule(cx, cy - 3, w * 0.95, w * 0.5, pierre); im.boule(cx, cy - H * 0.32, w * 0.95, w * 0.5, lumiere(pierre, 1.15), 1, 0); im.boule(cx, cy - H * 0.32, w * 0.65, w * 0.32, [90, 140, 155], 1, 0); im.poly([[cx - 4, cy - H * 0.3], [cx + 4, cy - H * 0.3], [cx + 3, cy - H], [cx - 3, cy - H]], pierre); return;
      case 'porte': { const e = (ex + ey) / 2 * 34; im.poly([[cx - e, cy + 6], [cx + e, cy + 6], [cx + e, cy - H * 0.7], [cx + e * 0.6, cy - H], [cx - e * 0.6, cy - H], [cx - e, cy - H * 0.7]], lumiere(pierre, 0.9)); im.poly([[cx - e * 0.55, cy + 6], [cx + e * 0.55, cy + 6], [cx + e * 0.55, cy - H * 0.55], [cx, cy - H * 0.8], [cx - e * 0.55, cy - H * 0.55]], [40, 28, 40]); im.boule(cx, cy - H * 0.3, e * 0.4, H * 0.3, accent, 0.45, 0); return; }
      case 'four': boite(mx - ex * 0.45, my - ey * 0.45, mx + ex * 0.45, my + ey * 0.45, z, H * 0.6, mele([170, 92, 66], flanc, 0.2)); im.boule(cx, cy - H * 0.68, w * 0.9, H * 0.3, mele([190, 108, 78], flanc, 0.2)); im.boule(cx - 12, cy - H * 0.2, 11, 13, [255, 170, 70], 1, 0); return;
      case 'bateau': im.poly([[cx - w * 1.2, cy - 12], [cx + w * 1.2, cy - 14], [cx + w * 0.7, cy + 8], [cx - w * 0.7, cy + 8]], bois); im.boule(cx, cy - 13, w * 1.15, 8, lumiere(bois, 1.3), 1, 0); return;
      case 'plante': {
        const c = /fleur|coquelicot|trefle|gentiane|genti/.test(d.id) ? accent : lumiere(feuille, 1.02 + v * 0.2), hh = Math.max(9, H * 0.8);
        for (let k = -3; k <= 3; k++) im.trait(cx + k * 2, cy + 2, cx + k * 5, cy - hh * (1 - Math.abs(k) * 0.12), lumiere(c, 0.8 + 0.08 * (k + 3)), 2);
        return;
      }
      default:
        if (H < 26) { for (let k = 0; k < 4; k++) im.boule(cx + ((g >> k) % 21) - 10, cy + ((g >> (k + 2)) % 9) - 5, 5, 3, lumiere(mele(accent, pierre, 0.5), 0.9 + k * 0.08)); return; }
        im.boule(cx, cy - H * 0.32, w * 0.8, H * 0.45, mele(accent, bois, 0.45));
    }
  };

  // Le sol, le relief et les décors, du fond vers l'avant
  for (let s = 0; s <= l + h; s++) {
    for (let x = Math.max(0, s - h + 1); x <= Math.min(s, l - 1); x++) sol(x, s - x);
    for (let x = Math.max(0, s - h - 1); x <= Math.min(s - 2, l - 1); x++) for (const d of parCase.get((s - 2 - x) * l + x) ?? []) decor(d);
  }
  for (let s = l + h + 1; s <= l + h + 3; s++) for (let x = 0; x < l; x++) for (const d of parCase.get((s - 2 - x) * l + x) ?? []) decor(d);
  if (o.nu) return im;

  // Ce qui se joue
  const pastille = (c: [number, number], couleur: RVB, texte: string, r = 8): void => { const [x, y] = ecran(c[0], c[1]), z = Math.max(0, R(c[0], c[1])) * HP; im.boule(x, y - z - 8, r + 2, r + 2, [20, 18, 24], 0.9, 0); im.boule(x, y - z - 8, r, r, couleur, 1, 0); if (texte) im.texte(texte, x + 1, y - z - 12, [20, 18, 24], 2); };
  const losange = (c: [number, number], couleur: RVB, a: number): void => { const [x, y] = ecran(c[0], c[1]), z = Math.max(0, R(c[0], c[1])) * HP; im.poly([[x, y - 13 - z], [x + 26, y - z], [x, y + 13 - z], [x - 26, y - z]], couleur, a); };
  carte.departs.forEach((d, k) => { for (const c of d.artisans) losange(c, [70, 130, 255], 0.42 - 0.06 * k); for (const c of d.monstres) losange(c, [255, 70, 60], 0.42 - 0.06 * k); });
  for (const s of carte.sorties) for (const c of s.cases) losange(c, [255, 240, 120], 0.5);
  for (const r of carte.recoltes) { if (r.eau) losange(r.eau, [255, 255, 255], 0.4); pastille(r.case, [120, 220, 120], '', 6); }
  for (const p of carte.passages) { losange(p.acces, [200, 120, 255], 0.5); pastille(p.case, [200, 120, 255], 'T', 11); }
  for (const p of carte.pnj) pastille(p.case, [255, 200, 90], 'P', 10);
  for (const g of carte.groupes) pastille(g.maison, [255, 90, 80], 'M', 10);
  if (carte.depart[0] || carte.depart[1]) pastille(carte.depart, [255, 255, 255], 'D', 8);
  if (o.noms) for (const d of carte.decors) { if (!d.bloquant) continue; const [x, y] = ecran(d.case[0], d.case[1]); im.texte(d.id.replace(/^[a-z]+-/, ''), x + 1, y - Math.max(0, R(d.case[0], d.case[1])) * HP + 5, [255, 255, 255]); }
  im.texte(`${carte.nom} - ${carte.role}`, im.l / 2, 14, [255, 255, 255], 3);
  return im;
}
const HAUTEUR: Record<Genre, number> = { arbre: 2, roche: 1.1, mur: 0.8, haie: 0.9, cloture: 0.8, maison: 2.4, etal: 1.5, lampe: 1.7, puits: 1.2, caisse: 0.8, tonneau: 0.9, tombe: 0.9, colonne: 1.4, meule: 1.2, porte: 2.4, four: 1.9, bateau: 0.9, plante: 0.5, divers: 1 };

/** Assemble des images en planche. */
export function planche(images: Image[], colonnes: number): Image {
  const l = Math.max(...images.map(i => i.l)), h = Math.max(...images.map(i => i.h)), o = new Image((l + 6) * Math.min(colonnes, images.length), (h + 6) * Math.ceil(images.length / colonnes), [12, 12, 16]);
  images.forEach((im, k) => o.coller(im, (k % colonnes) * (l + 6) + ((l - im.l) >> 1), ((k / colonnes) | 0) * (h + 6) + ((h - im.h) >> 1)));
  return o;
}

async function principal(): Promise<void> {
  const args = process.argv.slice(2), ids: string[] = [], opt = { vers: '.', echelle: 1, nu: false, noms: false };
  for (let k = 0; k < args.length; k++) {
    if (args[k] === '--vers') opt.vers = args[++k]!; else if (args[k] === '--echelle') opt.echelle = Number(args[++k]); else if (args[k] === '--nu') opt.nu = true; else if (args[k] === '--noms') opt.noms = true; else ids.push(args[k]!);
  }
  if (!ids.length) { console.error('Usage : npx tsx outils/apercu-carte.ts <id de zone ou de carte>… --vers <dossier> [--echelle 0.5] [--nu] [--noms]'); process.exit(1); }
  const { chargerDisque } = await import('./charge-disque'), { D, installer } = await import('../src/donnees'), { monde } = await import('../src/monde'), essai = await import('../tests/monde/zones');
  const vrai = chargerDisque();
  mkdirSync(opt.vers, { recursive: true });
  for (const id of ids) {
    const reel = vrai.zones.has(id) || vrai.cartes.has(id);
    installer(reel ? vrai : essai.contenuEssai());
    const estZone = D.existe('zone', id);
    if (!estZone && !D.existe('carte', id)) { console.error(`« ${id} » : ni zone ni carte connue.`); continue; }
    const cartes = estZone ? monde.toutesLesCartes().filter(c => c.zone === id).map(c => c.id) : [id], images: Image[] = [];
    for (const c of cartes) {
      const t0 = performance.now(), carte = monde.carte(c), t1 = performance.now(), im = dessiner(carte, monde.zoneDe(c), { nu: opt.nu, noms: opt.noms, ...(reel ? {} : { couleurs: essai.COULEURS, feuilles: essai.FEUILLAGES[carte.zone] ?? '#8a9a5a' }) });
      const f = Math.max(1, Math.round(1 / opt.echelle)), r = f > 1 ? im.reduire(f) : im;
      writeFileSync(join(opt.vers, `${c}.png`), r.png());
      images.push(im.reduire(2));
      console.log(`${c} : ${(t1 - t0).toFixed(0)} ms, ${carte.decors.length} décors, ${carte.sorties.length} sorties → ${join(opt.vers, `${c}.png`)}`);
    }
    if (estZone && images.length) { writeFileSync(join(opt.vers, `${id}-planche.png`), planche(images, 3).png()); console.log(`Planche : ${join(opt.vers, `${id}-planche.png`)}`); }
  }
}
if (process.argv[1]?.includes('apercu-carte')) await principal();

// Les formes douces des effets et du ciel : halos, gouttes, miettes, volutes, plumes… peintes par le calcul, une seule fois par partie.
// Les formes « grises » (volute, goutte, miette…) se teintent de l'ombre à la lumière ; voir MATIERE dans lot.ts.
import type * as Phaser from 'phaser';
import { image } from '../images';

export const FORMES = 'fx-formes';
const COTE = 1024, MARGE = 4;

type G = CanvasRenderingContext2D;
type Peintre = (g: G, x: number, y: number, w: number, h: number) => void;

// --- Petits outils --------------------------------------------------------------------------------------------------------
const doux = (a: number, b: number, v: number): number => { const k = Math.min(1, Math.max(0, (v - a) / (b - a))); return k * k * (3 - 2 * k); };
const hasard = (x: number, y: number): number => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
function bruit(x: number, y: number): number {
  const i = Math.floor(x), j = Math.floor(y), u = doux(0, 1, x - i), v = doux(0, 1, y - j), a = hasard(i, j), b = hasard(i + 1, j), c = hasard(i, j + 1), d = hasard(i + 1, j + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
const nuage = (x: number, y: number): number => bruit(x, y) * 0.53 + bruit(x * 2.1 + 7, y * 2.1) * 0.27 + bruit(x * 4.3, y * 4.3 + 3) * 0.14 + bruit(x * 8.7 + 1, y * 8.7) * 0.06;

/** Peint point par point ; `f` reçoit la place (−1 à 1) et rend l'opacité, la clarté se donne par `clarte`. */
let clarte = 1;
const points = (f: (x: number, y: number) => number): Peintre => (g, X, Y, w, h) => {
  const im = g.createImageData(w, h), d = im.data;
  for (let j = 0, o = 0; j < h; j++) for (let i = 0; i < w; i++, o += 4) {
    clarte = 1;
    const a = f((i + 0.5) / w * 2 - 1, (j + 0.5) / h * 2 - 1), l = Math.max(0, Math.min(1, clarte)) * 255;
    d[o] = d[o + 1] = d[o + 2] = l; d[o + 3] = Math.max(0, Math.min(1, a)) * 255;
  }
  g.putImageData(im, X, Y);
};
/** Pareil, en couleurs : `f` reçoit la place en points et rend rouge, vert, bleu (0 à 1) et l'opacité. */
type Teinte = readonly [number, number, number];
const peint = (f: (x: number, y: number) => readonly [number, number, number, number]): Peintre => (g, X, Y, w, h) => {
  const im = g.createImageData(w, h), d = im.data;
  for (let j = 0, o = 0; j < h; j++) for (let i = 0; i < w; i++, o += 4) { const c = f(i + 0.5, j + 0.5); for (let k = 0; k < 4; k++) d[o + k] = Math.max(0, Math.min(1, c[k]!)) * 255; }
  g.putImageData(im, X, Y);
};
const fondre = (a: Teinte, b: Teinte, k: number): Teinte => { const q = Math.max(0, Math.min(1, k)); return [a[0] + (b[0] - a[0]) * q, a[1] + (b[1] - a[1]) * q, a[2] + (b[2] - a[2]) * q]; };
const trace = (f: (g: G, w: number, h: number) => void): Peintre => (g, x, y, w, h) => { g.save(); g.translate(x, y); g.beginPath(); g.rect(0, 0, w, h); g.clip(); g.beginPath(); f(g, w, h); g.restore(); };

// --- Volumes ----------------------------------------------------------------------------------------------------------------
/** Une bouffée : des boules fondues ensemble, éclairées d'en haut à gauche. Le contour ondule, sans grain : farine, fumée, vapeur. */
const volute = (graine: number): Peintre => (g, X, Y, w, h) => {
  const n = 11, F = 0.05, b = Array.from({ length: n }, (_, i) => { const a = i / (n - 1) * 6.283 + hasard(graine, i) * 0.8, d = i ? 0.36 + 0.15 * hasard(i, graine) : 0; return { x: Math.cos(a) * d * 1.08, y: Math.sin(a) * d * 0.95 + 0.02, r: i ? 0.2 + 0.17 * hasard(graine + 3, i) : 0.5 }; });
  const H = new Float32Array(w * h), im = g.createImageData(w, h), d = im.data;
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const x0 = (i + 0.5) / w * 2 - 1, y0 = (j + 0.5) / h * 2 - 1, x = x0 + (nuage(x0 * 2.2 + graine * 5, y0 * 2.2) - 0.5) * 0.3, y = y0 + (nuage(x0 * 2.2 + 40, y0 * 2.2 + graine * 7) - 0.5) * 0.3;
    let s = 0;
    for (const q of b) { const k = ((x - q.x) ** 2 + (y - q.y) ** 2) / (q.r * q.r); s += Math.exp((k < 1 ? q.r * Math.sqrt(1 - k) : q.r * 1.3 * (1 - Math.sqrt(k))) / F); }
    H[j * w + i] = F * Math.log(s);
  }
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const o = j * w + i, s = H[o]!, dx = (H[o + (i < w - 2 ? 2 : 0)]! - H[o - (i > 1 ? 2 : 0)]!) * w * 0.125, dy = (H[o + (j < h - 2 ? w * 2 : 0)]! - H[o - (j > 1 ? w * 2 : 0)]!) * h * 0.125, nz = 1 / Math.sqrt(1 + dx * dx + dy * dy);
    const l = 0.3 + 0.62 * Math.max(0, (dx * 0.48 + dy * 0.66 + 0.58) * nz) + 0.24 * s, a = doux(-0.03, 0.2, s) * (0.8 + 0.2 * doux(0.1, 0.5, s));
    d[o * 4] = d[o * 4 + 1] = d[o * 4 + 2] = Math.max(0, Math.min(1, l)) * 255; d[o * 4 + 3] = a * 255;
  }
  g.putImageData(im, X, Y);
};
/** Miette, caillou, motte : un bloc irrégulier et grenu. */
const miette = (graine: number, coins: number, grain: number): Peintre => points((x, y) => {
  const a = Math.atan2(y, x), r = Math.hypot(x, y), R = 0.7 + 0.2 * (nuage(Math.cos(a) * coins + graine * 9, Math.sin(a) * coins + graine) - 0.5) * 2, k = r / R;
  if (k > 1.12) return 0;
  const z = Math.sqrt(Math.max(0, 1 - k * k)), n = nuage(x * 4 + graine * 3, y * 4) - 0.5;
  clarte = 0.4 + 0.42 * z + (-x * 0.3 - y * 0.42) * (1.1 - z * 0.4) + n * grain - (k > 0.86 ? 0.22 : 0);
  return doux(1.06, 0.93, k);
});

// --- Traits -----------------------------------------------------------------------------------------------------------------
const branches = (n: number, graine: number): Float32Array => {
  const t = new Float32Array(720);
  for (let i = 0; i < n; i++) { const c = (i + hasard(graine, i) * 0.8) / n * 720, l = 4 + 16 * hasard(i, graine), f = 0.35 + 0.65 * hasard(i + 9, graine); for (let k = -40; k <= 40; k++) { const o = ((Math.round(c) + k) % 720 + 720) % 720; t[o] = Math.max(t[o]!, f * Math.exp(-((k / l) ** 2) * 2)); } }
  return t;
};
const RAYONS = branches(23, 4);
const polygone = (g: G, p: readonly number[]): void => { g.beginPath(); for (let i = 0; i < p.length; i += 2) g.lineTo(p[i]!, p[i + 1]!); g.closePath(); };
const etoile = (g: G, cx: number, cy: number, R: number, r: number, n = 5, tour = 0): void => { g.beginPath(); for (let i = 0; i < n * 2; i++) { const a = -Math.PI / 2 + tour + i * Math.PI / n, q = i & 1 ? r : R; g.lineTo(cx + Math.cos(a) * q, cy + Math.sin(a) * q); } g.closePath(); };

/** Un signe blanc cerné de sombre, comme la police du plateau : on le teinte à la volée. */
const signe = (f: (g: G) => void, l = 6): Peintre => trace(g => {
  g.translate(32, 32); g.lineCap = g.lineJoin = 'round';
  g.strokeStyle = g.fillStyle = 'rgba(16,10,8,.92)'; g.lineWidth = l + 9; f(g); g.stroke();
  g.strokeStyle = g.fillStyle = '#fff'; g.lineWidth = l; f(g); g.stroke();
});

// --- Petits objets posés au sol ----------------------------------------------------------------------------------------------
const PLOMB: Teinte = [0.1, 0.08, 0.07];
/** Un plat sous cloche, l'air de rien : le piège du Traîtreur. */
const plat = peint((x, y) => {
  // La cloche d'argent : ciel clair en haut, bande sombre à l'horizon, table chaude en bas
  const nx = (x - 48) / 32, ny = (y - 56) / 36, r = Math.hypot(nx, ny), b = Math.hypot(x - 48, (y - 15)) / 6.4, base = Math.hypot((x - 48) / 34.5, (y - 56) / 11);
  if (b < 1.06) { const c = fondre([0.97, 0.98, 1], [0.42, 0.44, 0.5], Math.hypot(x - 45.5, y - 12) / 8); return [...fondre(c, PLOMB, doux(0.8, 1, b)), doux(1.06, 0.94, b)]; }
  if ((ny < 0 && r < 1.02) || (y >= 56 && base < 1)) {
    const f = Math.min(1, r), z = Math.sqrt(Math.max(0, 1 - f * f)), h = ny + 0.16 * nx * nx;
    let c = fondre([0.86, 0.9, 0.96], [0.62, 0.67, 0.75], doux(-1, -0.45, h)); c = fondre(c, [0.24, 0.26, 0.33], doux(-0.5, -0.34, h) * doux(-0.12, -0.26, h)); c = fondre(c, [0.86, 0.78, 0.66], doux(-0.24, -0.02, h));
    c = fondre(c, [1, 1, 1], 0.95 * doux(0.15, 0.02, Math.abs(nx + 0.46 + 0.22 * ny * ny)) * doux(-0.95, -0.7, ny) * doux(-0.16, -0.36, ny)); c = fondre(c, [1, 1, 1], 0.5 * doux(0.05, 0.01, Math.abs(nx - 0.6)) * doux(-0.7, -0.5, ny) * doux(-0.2, -0.36, ny));
    c = fondre(c, [0.2, 0.2, 0.27], doux(0.5, 0.06, z) * 0.75);
    if (y >= 53) c = fondre([0.92, 0.74, 0.4], [0.5, 0.33, 0.12], doux(-0.7, 0.9, nx)); // l'anneau doré du bas
    return [...fondre(c, PLOMB, y >= 56 ? doux(0.84, 1, base) : doux(0.955, 1, r)), doux(1.02, 0.985, y >= 56 ? base : r)];
  }
  // L'assiette
  const e = Math.hypot((x - 48) / 46, (y - 58) / 16.5), t = (x - 48) / 46 * 0.5 + (y - 58) / 16.5 * 0.5;
  if (e > 1.03) return [0, 0, 0, 0];
  let c = fondre([1, 0.99, 0.95], [0.74, 0.72, 0.72], doux(-0.3, 0.8, t)); c = fondre(c, [0.24, 0.42, 0.68], doux(0.05, 0.02, Math.abs(e - 0.87)) * 0.9); c = fondre(c, [0.35, 0.33, 0.36], doux(0.86, 0.6, e) * 0.75);
  return [...fondre(c, PLOMB, doux(0.95, 1, e)), doux(1.03, 0.98, e)];
});
/** Une miche qui dore sur sa plaque. */
const miche = peint((x, y) => {
  const nx = (x - 52) / 33, ny = (y - 44) / 27, r = Math.hypot(nx, ny * (ny > 0 ? 1.55 : 1)), n = nuage(x * 0.11, y * 0.11) - 0.5, n2 = nuage(x * 0.4 + 9, y * 0.4) - 0.5;
  if (r < 1 + n * 0.08) {
    const z = Math.sqrt(Math.max(0, 1 - r * r)), l = 0.36 + 0.62 * Math.max(0, -nx * 0.42 - ny * 0.62 + z * 0.62) + n * 0.22 + n2 * 0.16;
    let c = fondre([0.34, 0.15, 0.05], [0.87, 0.5, 0.17], l * 1.25); c = fondre(c, [0.99, 0.79, 0.42], doux(0.62, 1, l));
    // Les coups de lame, ouverts et pâles, puis la farine
    for (const [a, q] of [[-0.42, 0.1], [0, 0], [0.42, 0.1]] as const) { const u = nx - a + ny * 0.34 + 0.12, v = ny + q + 0.3, w = Math.abs(u) / 0.085, o = doux(1, 0.5, w) * doux(0.42, 0.3, Math.abs(v)); c = fondre(c, [1, 0.87, 0.6], o); c = fondre(c, [0.42, 0.18, 0.05], doux(0.35, 0.1, Math.abs(w - 1.15)) * doux(0.42, 0.3, Math.abs(v)) * (u > 0 ? 0.8 : 0.35)); }
    c = fondre(c, [1, 0.95, 0.85], doux(0.08, 0.24, n2 + n * 0.5) * doux(-0.1, -0.7, ny) * 0.6);
    return [...fondre(c, PLOMB, doux(0.93, 1.02, r) * 0.9), doux(1.02, 0.97, r - n * 0.08)];
  }
  // La plaque de tôle, en losange, avec son rebord et son épaisseur
  const X = (x - 52) / 50, Y = (y - 52) / 23, k = Math.abs(X) + Math.abs(Y), bas = Math.abs(X) + Math.abs((y - 56) / 23);
  if (k > 1) return bas < 1.02 && y > 52 ? [...fondre([0.2, 0.19, 0.2], PLOMB, doux(0.9, 1, bas)), doux(1.02, 0.98, bas)] : [0, 0, 0, 0];
  let c = fondre([0.36, 0.35, 0.37], [0.2, 0.19, 0.21], doux(-0.4, 0.8, X * 0.4 + Y)); c = fondre(c, [0.62, 0.6, 0.6], doux(0.86, 0.9, k) * (X + Y < 0 ? 0.9 : 0.35)); c = fondre(c, [0.06, 0.05, 0.05], doux(1.45, 1, r) * 0.75);
  return [...fondre(c, PLOMB, doux(0.96, 1, k)), doux(1.0, 0.975, k)];
});
/** Une taupinière ; ouverte, on y voit le trou. */
const butte = (ouverte: boolean): Peintre => peint((x, y) => {
  const nx = (x - 50) / 45, bas = (y - 50) / 13, n = nuage(x * 0.12 + 3, y * 0.14) - 0.5, n2 = nuage(x * 0.34, y * 0.36 + 5) - 0.5, haut = 43 * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(nx), 1.9)), 0.8) * (0.86 + 0.16 * bruit(x * 0.17, 3) + 0.05 * bruit(x * 0.5, 8)), dessus = 51 - haut;
  if (Math.abs(nx) > 1 || (y > 50 ? Math.hypot(nx, bas) > 1 + n * 0.1 : y < dessus)) return [0, 0, 0, 0];
  const h = (y - dessus) / Math.max(6, haut), pente = -nx * 0.55 + (0.5 - h) * 0.45, l = 0.44 + pente * 0.6 + n * 0.75 + n2 * 0.75;
  let c = fondre([0.17, 0.09, 0.04], [0.56, 0.36, 0.2], l); c = fondre(c, [0.78, 0.58, 0.36], doux(0.78, 1.15, l));
  const T = Math.hypot((x - 50) / 17, (y - 19) / 8.5);
  if (ouverte && T < 1.3) { const lev = doux(1.3, 1.08, T) * doux(0.9, 1.02, T); c = T < 1 ? fondre([0.02, 0.01, 0.01], [0.24, 0.13, 0.06], doux(0.55, 1, T) * (y > 19 ? 0.75 : 0.2)) : fondre(c, [0.8, 0.6, 0.38], lev * (y > 19 ? 0.9 : 0.35)); }
  const bord = y > 50 ? 1 - Math.hypot(nx, bas) : Math.min(1, (y - dessus) / 14);
  return [...fondre(c, PLOMB, doux(0.17, 0.05, bord) * 0.9), doux(0, 0.08, bord)];
});
const chiffre = (c: string): Peintre => trace((g, w, h) => {
  g.font = `800 ${h - 10}px "Bricolage", "Atkinson", system-ui, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.lineJoin = 'round';
  g.strokeStyle = 'rgba(14,10,8,.95)'; g.lineWidth = 8; g.strokeText(c, w / 2, h - 10); g.fillStyle = '#fff'; g.fillText(c, w / 2, h - 10);
});

const PEINTRES: Record<string, [number, number, Peintre]> = {
  // Lumière
  halo: [128, 128, points((x, y) => { const r = x * x + y * y; return Math.max(0, Math.exp(-4.2 * r) - 0.015) * 1.0153 * doux(1, 0.8, r); })],
  point: [48, 48, points((x, y) => doux(0.94, 0.4, Math.hypot(x, y)))],
  anneau: [256, 256, points((x, y) => { const r = Math.hypot(x, y), R = 0.88; return r > R ? doux(R + 0.09, R, r) : Math.pow(r / R, 9) * 0.85 + Math.pow(r / R, 40) * 0.15; })],
  souffle: [256, 256, points((x, y) => { const r = Math.hypot(x, y), a = Math.atan2(y, x), n = nuage(Math.cos(a) * 4 + 5, Math.sin(a) * 4 + 5), m = nuage(x * 5, y * 5); return doux(0.99, 0.62 + 0.3 * n, r) * Math.pow(r, 2.4) * (0.35 + 0.9 * n) * (0.65 + 0.6 * m); })],
  rayons: [256, 256, points((x, y) => { const r = Math.hypot(x, y), t = (Math.atan2(y, x) / 6.28318 + 1) % 1 * 720, i = Math.floor(t), f = RAYONS[i % 720]! * (1 - t + i) + RAYONS[(i + 1) % 720]! * (t - i); return Math.pow(Math.max(0, 1 - r / (0.45 + 0.55 * f)), 1.25) * f * doux(0, 0.07, r) + Math.exp(-r * r * 38); })],
  trait: [128, 24, points((x, y) => { const u = (x + 1) / 2, l = (0.12 + 0.8 * Math.pow(u, 1.3)) * (u > 0.88 ? Math.sqrt(Math.max(0, 1 - ((u - 0.88) / 0.12) ** 2)) : 1); return l > 0.01 ? doux(1, 0.15, Math.abs(y) / l) * Math.pow(u, 1.2) : 0; })],
  eclat: [96, 96, points((x, y) => { const X = Math.abs(x), Y = Math.abs(y), r = Math.hypot(x, y), f = (u: number, v: number) => Math.pow(Math.max(0, 1 - u), 2.2) * Math.exp(-((v / (0.018 + 0.05 * (1 - u))) ** 2)), p = Math.abs(x + y) * 0.707, q = Math.abs(x - y) * 0.707; return f(X, Y) + f(Y, X) + 0.5 * (f(p * 1.7, q) + f(q * 1.7, p)) + 0.75 * Math.exp(-r * r * 26); })],
  bande: [32, 64, points((_x, y) => doux(1, 0.1, Math.abs(y)))],
  // Une colonne de lumière : vive au pied, perdue vers le haut
  colonne: [96, 160, points((x, y) => { const q = Math.abs(x); return doux(-1, 0.75, y) * (0.55 * doux(1, 0.1, q) + 0.45 * doux(0.95, 0.72, q) * doux(0.3, 0.8, q)) * doux(1, 0.82, y + 0.12 * x * x) * (0.82 + 0.3 * (bruit(x * 9 + 3, 2) - 0.5)); })],
  coup: [256, 64, points((x, y) => {
    // Un coup de pinceau : les poils laissent des stries, la queue s'effiloche
    const u = (x + 1) / 2, s = nuage(y * 9 + 20, u * 2.4), t = bruit(y * 15 + 4, u * 1.5), bord = 0.94 - 0.35 * Math.pow(1 - u, 2);
    return doux(bord, bord - 0.32, Math.abs(y)) * doux(-0.05, 0.55, u - 0.55 * t * (1 - u)) * (0.38 + 0.9 * s) * doux(1, 0.95, u);
  })],
  // Matières grises
  'volute-a': [160, 160, volute(1)], 'volute-b': [160, 160, volute(2)], 'volute-c': [160, 160, volute(5)],
  goutte: [64, 64, points((x, y) => { const k = Math.hypot(x, y) / 0.86; clarte = 0.34 + 0.3 * doux(0.95, 0.2, k) + 0.12 * doux(-0.2, 0.7, y) + 0.75 * doux(0.34, 0.12, Math.hypot(x + 0.32, y + 0.36)) + 0.18 * doux(0.5, 0.9, y) * doux(0.95, 0.7, k); return doux(1.03, 0.9, k); })],
  bulle: [64, 64, points((x, y) => { const k = Math.hypot(x, y) / 0.9; return doux(1.03, 0.94, k) * (0.1 + 0.62 * Math.pow(Math.min(1, k), 6)) + 0.9 * doux(0.2, 0.08, Math.hypot((x + 0.36) * 0.8, y + 0.42)) + 0.4 * doux(0.14, 0.02, Math.hypot(x - 0.42, y - 0.4)); })],
  'miette-a': [48, 48, miette(1, 1.2, 0.6)], 'miette-b': [48, 48, miette(4, 1.7, 0.7)], 'miette-c': [48, 48, miette(7, 0.9, 0.5)],
  plume: [128, 64, points((x, y) => {
    // Une tige qui se courbe, deux rangs de barbes, quelques accrocs, du duvet à la base
    const u = (x + 1) / 2, v = y - 0.62 * (u - 0.42) ** 2 * 1.9 + 0.2, q = Math.abs(v), t = Math.max(0, (u - 0.1) / 0.9), l = Math.pow(Math.max(0, Math.sin(Math.PI * Math.pow(t, 0.66))), 0.72) * (v < 0 ? 0.56 : 0.68), b = u * 17 - q * 7 + (v < 0 ? 0 : 5), i = Math.floor(b), e = hasard(i, v < 0 ? 3 : 8), f = b - i;
    const bord = l * (e > 0.8 ? 0.66 : 0.9 + 0.14 * e) * (0.9 + 0.1 * Math.sin(f * 3.14)), duvet = u < 0.3 ? 0.3 * bruit(x * 26, y * 14) : 0;
    clarte = (v < 0 ? 0.98 : 0.74) - 0.2 * Math.pow(f, 5) - 0.12 * doux(0.12, 0, q) + duvet * 0.3;
    if (q < 0.045 - 0.03 * u) { clarte = 0.5; return u < 0.93 ? 1 : 0; }
    return doux(bord, bord - 0.09, q) * (e > 0.8 && f > 0.72 ? 0.35 : 1) * (1 - duvet) * (t > 0 ? 1 : 0);
  })],
  feuille: [64, 40, trace((g, w, h) => {
    const c = h / 2, f = g.createLinearGradient(0, 4, 0, h - 4); f.addColorStop(0, '#fff'); f.addColorStop(0.48, '#b4b4b4'); f.addColorStop(0.52, '#808080'); f.addColorStop(1, '#5c5c5c');
    g.moveTo(3, c + 2); g.bezierCurveTo(16, c - 20, 42, c - 19, w - 3, c - 2); g.bezierCurveTo(42, c + 18, 18, c + 18, 3, c + 2); g.fillStyle = f; g.fill();
    g.strokeStyle = 'rgba(40,40,40,.75)'; g.lineWidth = 1.6; g.beginPath(); g.moveTo(3, c + 2); g.quadraticCurveTo(30, c - 3, w - 6, c - 2); g.stroke();
  })],
  petale: [40, 32, trace((g, w, h) => { const f = g.createRadialGradient(w * 0.4, h * 0.35, 2, w / 2, h / 2, w * 0.6); f.addColorStop(0, '#fff'); f.addColorStop(1, '#9c9c9c'); g.moveTo(2, h * 0.55); g.bezierCurveTo(8, 0, w - 8, 0, w - 2, h * 0.36); g.bezierCurveTo(w - 9, h * 0.6, w - 12, h, 14, h - 3); g.closePath(); g.fillStyle = f; g.fill(); })],
  // Flocons : sucre glace, purée, cristal de sucre
  'flocon-a': [32, 32, points((x, y) => { const r = Math.hypot(x, y); return doux(1, 0.25, r) * 0.95; })],
  'flocon-b': [48, 48, points((x, y) => { const a = Math.atan2(y, x), r = Math.hypot(x, y), R = 0.66 + 0.34 * nuage(Math.cos(a) * 1.4 + 3, Math.sin(a) * 1.4 + 8); clarte = 0.72 + 0.3 * (nuage(x * 2.4 + 2, y * 2.4) - 0.4) - 0.24 * y - 0.12 * x; return doux(R, R - 0.24, r); })],
  'flocon-c': [48, 48, trace((g, w) => { g.translate(w / 2, w / 2); g.lineCap = 'round'; g.strokeStyle = '#fff'; for (let i = 0; i < 6; i++) { g.rotate(Math.PI / 3); g.lineWidth = 3; g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -21); g.stroke(); g.lineWidth = 2.2; g.beginPath(); g.moveTo(-6, -18); g.lineTo(0, -11.5); g.lineTo(6, -18); g.stroke(); } })],
  // Papiers qui volent : deux prospectus
  'papier-a': [64, 56, trace(g => { polygone(g, [6, 14, 50, 4, 59, 40, 15, 52]); g.fillStyle = '#fbf6ea'; g.fill(); polygone(g, [6, 14, 50, 4, 52.6, 14, 8.4, 24.4]); g.fillStyle = '#d8402f'; g.fill(); g.fillStyle = '#f6c93b'; g.beginPath(); g.arc(24, 36, 7, 0, 7); g.fill(); g.strokeStyle = '#7d766a'; g.lineWidth = 2; g.beginPath(); for (const k of [0, 6, 12]) { g.moveTo(35 + k * 0.25, 26 + k); g.lineTo(51 + k * 0.25, 22.4 + k); } g.stroke(); polygone(g, [6, 14, 50, 4, 59, 40, 15, 52]); g.strokeStyle = 'rgba(70,58,44,.55)'; g.lineWidth = 1.4; g.stroke(); })],
  'papier-b': [64, 56, trace(g => { g.moveTo(5, 22); g.quadraticCurveTo(26, 2, 58, 12); g.quadraticCurveTo(48, 28, 54, 42); g.quadraticCurveTo(28, 34, 10, 50); g.quadraticCurveTo(14, 34, 5, 22); g.fillStyle = '#fff3c9'; g.fill(); g.strokeStyle = 'rgba(70,58,44,.55)'; g.lineWidth = 1.4; g.stroke(); g.strokeStyle = '#2f7d5b'; g.lineWidth = 5; g.beginPath(); g.moveTo(15, 23); g.quadraticCurveTo(30, 12, 48, 17); g.stroke(); g.strokeStyle = '#8d8676'; g.lineWidth = 1.8; for (const k of [0, 5, 10]) { g.beginPath(); g.moveTo(18, 31 + k); g.quadraticCurveTo(30, 23 + k, 46, 26 + k); g.stroke(); } })],
  // Sol fendu : des failles pleines, qui s'amincissent, avec un bord éclairé
  fissure: [192, 192, trace((g, w) => {
    const c = w / 2, failles: number[][][] = []; g.translate(c, c); g.lineCap = g.lineJoin = 'round';
    for (let i = 0; i < 8; i++) {
      let a = i / 8 * 6.283 + hasard(i, 2) * 0.55, x = 0, y = 0; const n = 5, pas = (c - 9) / n * (0.6 + 0.4 * hasard(i, 6)), p = [[0, 0]];
      for (let k = 0; k < n; k++) { a += (hasard(i, k + 11) - 0.5) * 1.15; x += Math.cos(a) * pas; y += Math.sin(a) * pas; p.push([x, y]); }
      failles.push(p); const q = p[2 + (i & 1)]!, b = a + (i & 1 ? 1 : -1); failles.push([q, [q[0]! + Math.cos(b) * 12, q[1]! + Math.sin(b) * 12], [q[0]! + Math.cos(b + 0.4) * 24, q[1]! + Math.sin(b + 0.4) * 24]]);
    }
    for (const [dx, dy, teinte, plus] of [[1.6, 2.2, 'rgba(255,226,176,.34)', 1.2], [0, 0, 'rgba(24,14,8,.86)', 0]] as const) {
      g.fillStyle = teinte;
      failles.forEach((p, i) => {
        const large = (i & 1 ? 3 : 8.5) + plus; g.beginPath();
        for (let s = -1; s <= 1; s += 2) for (let k = 0; k < p.length; k++) { const j = s < 0 ? k : p.length - 1 - k, q = p[j]!, u = p[Math.max(0, j - 1)]!, v = p[Math.min(p.length - 1, j + 1)]!, m = Math.hypot(v[0]! - u[0]!, v[1]! - u[1]!) || 1, l = large * Math.pow(1 - j / (p.length - 1), 0.85) * (0.75 + 0.5 * hasard(j, i)) * s; g.lineTo(q[0]! - (v[1]! - u[1]!) / m * l + dx, q[1]! + (v[0]! - u[0]!) / m * l + dy); }
        g.closePath(); g.fill();
      });
    }
  })],
  // La cloche de verre, qui sert de bouclier
  cloche: [256, 272, trace((g, w) => {
    const c = w / 2, b = 232, dome = (k: number) => { g.beginPath(); g.moveTo(c - 112 * k, b); g.bezierCurveTo(c - 122 * k, b - 150 * k, c - 78 * k, b - 190 * k, c, b - 190 * k); g.bezierCurveTo(c + 78 * k, b - 190 * k, c + 122 * k, b - 150 * k, c + 112 * k, b); };
    g.save(); g.beginPath(); g.ellipse(c, b, 114, 30, 0, 0, 7); g.fillStyle = 'rgba(190,235,255,.16)'; g.fill(); g.lineWidth = 5; g.strokeStyle = 'rgba(225,246,255,.55)'; g.stroke(); g.restore();
    dome(1); g.ellipse(c, b, 112, 29, 0, 0, Math.PI); g.closePath();
    const v = g.createRadialGradient(c - 10, b - 74, 30, c, b - 80, 150); v.addColorStop(0, 'rgba(190,232,255,.05)'); v.addColorStop(0.55, 'rgba(178,226,255,.14)'); v.addColorStop(0.8, 'rgba(196,236,255,.42)'); v.addColorStop(1, 'rgba(236,250,255,.85)');
    g.fillStyle = v; g.fill();
    dome(1); g.lineWidth = 4.5; g.strokeStyle = 'rgba(240,252,255,.95)'; g.stroke(); dome(0.955); g.lineWidth = 2; g.strokeStyle = 'rgba(150,212,246,.6)'; g.stroke();
    // Reflets : une grande virgule à gauche, deux petites à droite
    g.lineCap = 'round'; g.strokeStyle = 'rgba(255,255,255,.88)'; g.lineWidth = 13; g.beginPath(); g.moveTo(c - 88, b - 62); g.bezierCurveTo(c - 88, b - 112, c - 74, b - 142, c - 48, b - 158); g.stroke();
    g.lineWidth = 8; g.beginPath(); g.moveTo(c - 85, b - 34); g.lineTo(c - 86, b - 40); g.stroke();
    g.strokeStyle = 'rgba(255,255,255,.42)'; g.lineWidth = 7; g.beginPath(); g.moveTo(c + 90, b - 34); g.bezierCurveTo(c + 95, b - 72, c + 90, b - 104, c + 74, b - 132); g.stroke();
    // Socle doré, et le bouton du dessus
    g.beginPath(); g.ellipse(c, b, 114, 30, 0, 0.02, Math.PI - 0.02); g.lineWidth = 11; g.strokeStyle = 'rgba(96,58,16,.85)'; g.stroke(); g.lineWidth = 7.5; g.strokeStyle = '#f2bd4e'; g.stroke(); g.lineWidth = 2.4; g.strokeStyle = '#fff0bd'; g.beginPath(); g.ellipse(c, b - 2, 113, 29, 0, 0.5, Math.PI - 0.9); g.stroke();
    const o = g.createRadialGradient(c - 6, 20, 2, c, 26, 20); o.addColorStop(0, '#fffbe0'); o.addColorStop(0.35, '#f8cf63'); o.addColorStop(1, '#a5681c');
    g.fillStyle = '#b87a24'; g.beginPath(); g.ellipse(c, 44, 13, 5.5, 0, 0, 7); g.fill(); g.fillStyle = o; g.beginPath(); g.arc(c, 26, 16, 0, 7); g.fill(); g.lineWidth = 2.5; g.strokeStyle = 'rgba(84,48,12,.8)'; g.stroke();
  })],
  // Un filet qui tombe : mailles en losange, cordelette claire cernée de sombre, plombs au bord
  filet: [160, 144, trace((g, w) => {
    const c = w / 2, P = (u: number, v: number): [number, number] => { const a = u * Math.PI * 2, q = Math.pow(v, 0.8); return [c + Math.cos(a) * 72 * q, 14 + 92 * Math.pow(v, 1.5) + Math.sin(a) * 20 * q]; };
    g.lineCap = g.lineJoin = 'round';
    for (const [l, t] of [[6, 'rgba(48,30,14,.75)'], [2.8, '#fff1cd']] as const) {
      g.lineWidth = l; g.strokeStyle = g.fillStyle = t;
      for (let s = -1; s <= 1; s += 2) for (let i = 0; i < 12; i++) { g.beginPath(); for (let k = 0; k <= 12; k++) g.lineTo(...P((i + s * k * 0.21) / 12, k / 12)); g.stroke(); }
      g.beginPath(); for (let k = 0; k <= 48; k++) g.lineTo(...P(k / 48, 1)); g.stroke();
      for (let i = 0; i < 12; i++) { const [x, y] = P((i + 0.5) / 12, 1); g.beginPath(); g.arc(x, y, l === 6 ? 6 : 4, 0, 7); g.fill(); }
    }
  })],
  // Ce qui se pose sur une case
  plat: [96, 76, plat], miche: [104, 78, miche], butte: [100, 66, butte(false)], 'butte-ouverte': [100, 66, butte(true)],
  pousse: [64, 72, trace((g, w, h) => {
    // Un petit tas de terre, une tige, deux feuilles grasses et la troisième qui pointe
    const c = w / 2, terre = g.createLinearGradient(8, h - 18, w - 8, h); terre.addColorStop(0, '#a9733f'); terre.addColorStop(0.5, '#7a4c25'); terre.addColorStop(1, '#3c2110');
    g.lineCap = g.lineJoin = 'round'; g.moveTo(6, h - 6); g.quadraticCurveTo(14, h - 21, c, h - 20); g.quadraticCurveTo(w - 12, h - 20, w - 6, h - 6); g.quadraticCurveTo(c, h + 2, 6, h - 6); g.fillStyle = terre; g.strokeStyle = 'rgba(30,16,8,.9)'; g.lineWidth = 2.4; g.fill(); g.stroke();
    g.fillStyle = 'rgba(222,168,106,.75)'; for (const [x, y, r] of [[18, h - 13, 2.4], [27, h - 16, 1.8], [40, h - 11, 2.2], [48, h - 9, 1.6], [24, h - 8, 1.6]] as const) { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }
    const tige = (l: number, t: string) => { g.strokeStyle = t; g.lineWidth = l; g.beginPath(); g.moveTo(c, h - 17); g.bezierCurveTo(c - 4, h - 30, c + 3, h - 38, c, 26); g.stroke(); };
    tige(8, '#1d3a14'); tige(4.6, '#86c645'); tige(1.6, '#d2f08c');
    const feuille = (pts: readonly number[], a: string, b: string, nx: number, ny: number) => { const f = g.createLinearGradient(pts[0]!, pts[1]!, nx, ny); f.addColorStop(0, a); f.addColorStop(1, b); g.beginPath(); g.moveTo(pts[0]!, pts[1]!); g.bezierCurveTo(pts[2]!, pts[3]!, pts[4]!, pts[5]!, pts[6]!, pts[7]!); g.bezierCurveTo(pts[8]!, pts[9]!, pts[10]!, pts[11]!, pts[0]!, pts[1]!); g.fillStyle = f; g.fill(); g.strokeStyle = '#1d3a14'; g.lineWidth = 2.4; g.stroke(); g.strokeStyle = 'rgba(232,255,176,.75)'; g.lineWidth = 1.4; g.beginPath(); g.moveTo(pts[0]!, pts[1]!); g.quadraticCurveTo((pts[2]! + pts[8]!) / 2, (pts[3]! + pts[9]!) / 2, nx * 0.75 + pts[0]! * 0.25, ny * 0.75 + pts[1]! * 0.25); g.stroke(); };
    feuille([c, 40, c - 12, 18, c - 25, 16, 4, 20, 6, 36, 18, 44], '#4f9a2c', '#c6ee72', 5, 20); feuille([c, 36, c + 10, 14, c + 24, 12, w - 4, 15, w - 6, 32, c + 14, 40], '#3c8424', '#9bd94e', w - 5, 15); feuille([c, 28, c - 9, 18, c - 6, 6, c + 1, 3, c + 9, 10, c + 8, 20], '#77bd3a', '#e8ffa2', c + 1, 4);
  })],
  prix: [76, 62, trace(g => {
    // Une étiquette couchée au sol, avec sa ficelle
    const p = [14, 34, 30, 13, 70, 22, 60, 52, 20, 47]; g.lineJoin = g.lineCap = 'round';
    g.strokeStyle = '#5b3a1c'; g.lineWidth = 3.4; g.beginPath(); g.moveTo(27, 29); g.bezierCurveTo(10, 24, 2, 14, 12, 6); g.bezierCurveTo(18, 2, 22, 8, 17, 12); g.stroke(); g.strokeStyle = '#e6c48c'; g.lineWidth = 1.6; g.stroke();
    polygone(g, p.map((v, i) => v + (i & 1 ? 4 : 1))); g.fillStyle = 'rgba(30,16,8,.55)'; g.fill();
    const f = g.createLinearGradient(20, 14, 58, 52); f.addColorStop(0, '#fff2a6'); f.addColorStop(0.55, '#ffd34a'); f.addColorStop(1, '#eb9d1c'); polygone(g, p); g.fillStyle = f; g.fill(); g.strokeStyle = 'rgba(74,38,8,.95)'; g.lineWidth = 2.6; g.stroke();
    g.fillStyle = '#3a2411'; g.beginPath(); g.ellipse(27, 29, 3.6, 3, 0, 0, 7); g.fill(); g.strokeStyle = '#fff6cf'; g.lineWidth = 1.2; g.stroke();
    g.save(); g.transform(1, 0.2, -0.3, 1, 48, 35); g.fillStyle = '#c62a1c'; g.font = '800 25px "Bricolage", system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('%', 0, 1); g.restore();
  })],
  cordon: [60, 76, trace((g, w) => {
    // Un anneau de laiton au bout de sa corde tressée
    const c = w / 2; g.lineCap = 'round';
    for (const [l, t] of [[9, '#3a2411'], [6, '#c99a55']] as const) { g.strokeStyle = t; g.lineWidth = l; g.beginPath(); g.moveTo(c + 4, 2); g.bezierCurveTo(c - 6, 14, c + 8, 22, c, 36); g.stroke(); }
    g.strokeStyle = 'rgba(110,68,26,.9)'; g.lineWidth = 1.8; for (let i = 0; i < 7; i++) { const y = 5 + i * 4.6, x = c + 3 * Math.cos(i * 0.9); g.beginPath(); g.moveTo(x - 3, y + 1.8); g.lineTo(x + 3, y - 1.8); g.stroke(); }
    for (const [l, t] of [[13, '#4a2a08'], [9, '#d79a2e'], [4, '#ffe39a']] as const) { g.strokeStyle = t; g.lineWidth = l; g.beginPath(); g.ellipse(c, 55, 17, 15, 0, l === 4 ? 2.6 : 0, l === 4 ? 5.2 : 7); g.stroke(); }
    g.fillStyle = '#b8791f'; g.strokeStyle = '#4a2a08'; g.lineWidth = 2; g.beginPath(); g.roundRect(c - 7, 33, 14, 10, 4); g.fill(); g.stroke();
  })],
  brique: [58, 80, trace(g => {
    // Une brique de lait, sans son bouchon : face claire à gauche, face à l'ombre à droite, toit plié
    g.lineJoin = 'round'; const face = (p: readonly number[], t: string | CanvasGradient) => { polygone(g, p); g.fillStyle = t; g.fill(); g.strokeStyle = '#26303f'; g.lineWidth = 2.6; g.stroke(); };
    const a = g.createLinearGradient(6, 30, 30, 76); a.addColorStop(0, '#ffffff'); a.addColorStop(1, '#dfe7f2'); const b = g.createLinearGradient(30, 30, 54, 76); b.addColorStop(0, '#b9c6d9'); b.addColorStop(1, '#8b9bb4');
    face([6, 27, 30, 38, 30, 76, 6, 64], a); face([30, 38, 53, 27, 53, 64, 30, 76], b); face([6, 27, 17, 10, 41, 21, 30, 38], '#eef3fa'); face([41, 21, 53, 27, 30, 38], '#a5b4ca'); face([17, 10, 41, 21, 41, 14, 17, 3], '#ffffff');
    g.save(); polygone(g, [6, 27, 30, 38, 30, 76, 6, 64]); g.clip(); g.fillStyle = '#3f8fd6'; g.beginPath(); g.moveTo(4, 50); g.bezierCurveTo(12, 44, 18, 62, 32, 56); g.lineTo(32, 80); g.lineTo(4, 80); g.fill(); g.restore();
    g.save(); polygone(g, [30, 38, 53, 27, 53, 64, 30, 76]); g.clip(); g.fillStyle = '#2d6ba8'; g.beginPath(); g.moveTo(28, 57); g.bezierCurveTo(38, 60, 44, 44, 56, 50); g.lineTo(56, 80); g.lineTo(28, 80); g.fill(); g.restore();
    g.fillStyle = '#26303f'; g.beginPath(); g.ellipse(22, 24, 5, 4, 0.4, 0, 7); g.fill(); g.fillStyle = '#5c6b80'; g.beginPath(); g.ellipse(22, 23, 3, 2, 0.4, 0, 7); g.fill();
  })],
  lanterne: [54, 84, trace((g, w) => {
    // Une lanterne de jardin en fer : toit, vitres claires, socle ; éteinte, on l'assombrit, allumée, on l'éclaire
    const c = w / 2, fer = '#3a3f4a', bord = '#14161c'; g.lineJoin = g.lineCap = 'round';
    g.strokeStyle = bord; g.lineWidth = 5; g.beginPath(); g.arc(c, 11, 7, Math.PI * 0.95, Math.PI * 2.05); g.stroke(); g.strokeStyle = '#7b8494'; g.lineWidth = 2.2; g.stroke();
    const v = g.createLinearGradient(10, 30, 44, 70); v.addColorStop(0, '#fffbe8'); v.addColorStop(0.5, '#ffe9b0'); v.addColorStop(1, '#e8b060');
    polygone(g, [11, 32, 43, 32, 40, 68, 14, 68]); g.fillStyle = v; g.fill(); g.strokeStyle = bord; g.lineWidth = 5.5; g.stroke(); g.strokeStyle = fer; g.lineWidth = 2.6; g.stroke();
    for (const x of [21, 33]) { g.strokeStyle = bord; g.lineWidth = 3.4; g.beginPath(); g.moveTo(x, 32); g.lineTo(x + (c - x) * 0.14, 68); g.stroke(); g.strokeStyle = '#59616f'; g.lineWidth = 1.4; g.stroke(); }
    const t = g.createLinearGradient(6, 14, 46, 34); t.addColorStop(0, '#8a93a3'); t.addColorStop(0.5, '#4a505d'); t.addColorStop(1, '#262a33');
    polygone(g, [c - 7, 15, c + 7, 15, 50, 32, 4, 32]); g.fillStyle = t; g.fill(); g.strokeStyle = bord; g.lineWidth = 2.6; g.stroke(); polygone(g, [9, 68, 45, 68, 49, 79, 5, 79]); g.fillStyle = t; g.fill(); g.stroke();
  })],
  colis: [78, 66, trace(g => {
    // Un colis de carton fermé d'un ruban adhésif, avec sa flèche « haut »
    g.lineJoin = 'round'; const face = (p: readonly number[], t: string | CanvasGradient) => { polygone(g, p); g.fillStyle = t; g.fill(); g.strokeStyle = '#3b2210'; g.lineWidth = 2.8; g.stroke(); };
    const a = g.createLinearGradient(5, 24, 38, 60); a.addColorStop(0, '#dba868'); a.addColorStop(1, '#b57f42'); const b = g.createLinearGradient(39, 36, 72, 50); b.addColorStop(0, '#93622f'); b.addColorStop(1, '#6f461f');
    face([5, 21, 39, 37, 39, 63, 5, 46], a); face([39, 37, 73, 21, 73, 46, 39, 63], b); face([5, 21, 39, 5, 73, 21, 39, 37], '#efc58a');
    g.fillStyle = 'rgba(255,240,196,.85)'; polygone(g, [19, 14.4, 25, 11.6, 59, 27.6, 53, 30.4]); g.fill(); polygone(g, [53, 30.4, 59, 27.6, 59, 37, 53, 40]); g.fillStyle = 'rgba(214,180,120,.8)'; g.fill();
    g.strokeStyle = '#6b3d17'; g.lineWidth = 2.6; g.beginPath(); g.moveTo(16, 47); g.lineTo(16, 36); g.moveTo(12, 38.5); g.lineTo(16, 34.4); g.lineTo(20, 42.4); g.moveTo(26, 52); g.lineTo(26, 41); g.moveTo(22, 43.4); g.lineTo(26, 39.4); g.lineTo(30, 47.4); g.stroke();
  })],
  // Un sac de toile rebondi, noué d'une ficelle, avec un épi peint dessus
  sac: [66, 78, trace(g => {
    g.lineJoin = g.lineCap = 'round'; const f = g.createRadialGradient(23, 40, 3, 33, 48, 37); f.addColorStop(0, '#f6e2b6'); f.addColorStop(0.55, '#d3ab66'); f.addColorStop(1, '#87592a');
    g.beginPath(); g.moveTo(25, 22); g.bezierCurveTo(4, 30, 0, 60, 10, 71); g.quadraticCurveTo(33, 78, 56, 71); g.bezierCurveTo(66, 60, 62, 30, 41, 22); g.closePath(); g.fillStyle = f; g.fill(); g.strokeStyle = '#3b2210'; g.lineWidth = 3; g.stroke();
    g.beginPath(); g.moveTo(26, 21); g.quadraticCurveTo(14, 11, 16, 5); g.quadraticCurveTo(25, 10, 33, 4); g.quadraticCurveTo(41, 10, 50, 5); g.quadraticCurveTo(52, 11, 40, 21); g.closePath(); g.fillStyle = '#ecd09a'; g.fill(); g.stroke();
    for (const [l, t] of [[6, '#5b3413'], [3, '#e0a94f']] as const) { g.strokeStyle = t; g.lineWidth = l; g.beginPath(); g.moveTo(24, 22); g.quadraticCurveTo(33, 25, 42, 22); g.stroke(); }
    g.strokeStyle = '#8a4f12'; g.lineWidth = 2.4; g.beginPath(); g.moveTo(33, 67); g.lineTo(33, 41); g.stroke(); g.fillStyle = '#a9630f';
    for (let i = 0; i < 4; i++) for (const c of [-1, 1]) { g.beginPath(); g.ellipse(33 + c * 5.2, 44 + i * 5.2, 4.8, 2.5, c * -0.75, 0, 7); g.fill(); }
    g.beginPath(); g.ellipse(33, 37.5, 2.7, 4.8, 0, 0, 7); g.fill();
  })],
  // Une roulette de chariot : le caoutchouc, le moyeu et ses rayons
  roulette: [52, 52, trace((g, w) => {
    const c = w / 2; g.fillStyle = '#17181d'; g.beginPath(); g.arc(c, c, 24, 0, 7); g.fill(); g.strokeStyle = '#5a606d'; g.lineWidth = 2.6; g.beginPath(); g.arc(c, c, 20, 0, 7); g.stroke();
    g.fillStyle = '#d3dae4'; g.beginPath(); g.arc(c, c, 14, 0, 7); g.fill(); g.strokeStyle = '#59616f'; g.lineWidth = 3.2; for (let i = 0; i < 5; i++) { const a = i / 5 * 6.283; g.beginPath(); g.moveTo(c, c); g.lineTo(c + Math.cos(a) * 13, c + Math.sin(a) * 13); g.stroke(); }
    g.fillStyle = '#f2bd4e'; g.strokeStyle = '#3a2411'; g.lineWidth = 1.6; g.beginPath(); g.arc(c, c, 5, 0, 7); g.fill(); g.stroke();
  })],
  // Un torchon à carreaux rouges, tenu par deux coins
  torchon: [104, 92, trace((g, w, h) => {
    const bord = () => { g.beginPath(); g.moveTo(8, 10); g.quadraticCurveTo(52, 22, 96, 8); g.bezierCurveTo(88, 34, 100, 58, 90, 84); g.bezierCurveTo(70, 74, 52, 92, 34, 80); g.quadraticCurveTo(22, 74, 12, 84); g.bezierCurveTo(20, 56, 2, 36, 8, 10); g.closePath(); };
    g.lineJoin = 'round'; g.save(); bord(); g.clip(); g.fillStyle = '#fff6ea'; g.fillRect(0, 0, w, h); g.fillStyle = 'rgba(206,38,30,.62)'; for (let i = 0; i < 6; i++) { g.fillRect(i * 18 + 2, 0, 9, h); g.fillRect(0, i * 17 + 4, w, 8.5); }
    const p = g.createLinearGradient(0, 0, w, 6); [0, 0.16, 0.34, 0.5, 0.68, 0.84, 1].forEach((k, i) => p.addColorStop(k, i & 1 ? 'rgba(255,255,255,.22)' : 'rgba(70,8,4,.36)')); g.fillStyle = p; g.fillRect(0, 0, w, h); g.restore();
    bord(); g.strokeStyle = '#4a0e0a'; g.lineWidth = 3; g.stroke();
  })],
  // Un morceau arraché, à teinter : un bord net, le reste en dents
  lambeau: [60, 46, trace(g => {
    const f = g.createLinearGradient(8, 4, 48, 42); f.addColorStop(0, '#fff'); f.addColorStop(0.5, '#bdbdbd'); f.addColorStop(1, '#707070'); g.lineJoin = 'round';
    polygone(g, [5, 9, 52, 4, 47, 12, 56, 19, 49, 25, 55, 33, 43, 36, 38, 43, 30, 36, 22, 42, 16, 33, 8, 34, 11, 22]); g.fillStyle = f; g.fill(); g.strokeStyle = 'rgba(30,30,30,.6)'; g.lineWidth = 2; g.stroke();
    g.strokeStyle = 'rgba(255,255,255,.75)'; g.lineWidth = 1.6; g.beginPath(); g.moveTo(8, 11.5); g.lineTo(49, 6.8); g.stroke();
  })],
  brindille: [72, 28, trace(g => { g.lineCap = g.lineJoin = 'round'; for (const [c, l] of [['#2f1a0a', 8], ['#8a5a2c', 5], ['#cf9b62', 1.8]] as const) { g.strokeStyle = c; g.lineWidth = l; g.beginPath(); g.moveTo(6, 20); g.quadraticCurveTo(34, 10, 66, 15); g.moveTo(34, 13.5); g.lineTo(46, 5); g.stroke(); } })],
  coeur: [60, 54, trace(g => {
    // Un gros cœur en sucre, brillant, avec sa petite étiquette
    const c = () => { g.beginPath(); g.moveTo(30, 50); g.bezierCurveTo(-8, 28, 6, -4, 30, 13); g.bezierCurveTo(54, -4, 68, 28, 30, 50); g.closePath(); }, f = g.createRadialGradient(20, 14, 2, 30, 26, 32); g.lineJoin = 'round';
    f.addColorStop(0, '#ffb3c4'); f.addColorStop(0.35, '#ff5a7e'); f.addColorStop(1, '#b3123c'); c(); g.fillStyle = f; g.fill(); g.strokeStyle = '#4e0a1e'; g.lineWidth = 3; g.stroke();
    g.fillStyle = 'rgba(255,255,255,.85)'; g.beginPath(); g.ellipse(17.5, 15.5, 6, 3.6, -0.7, 0, 7); g.fill(); g.beginPath(); g.arc(11.5, 23, 1.9, 0, 7); g.fill();
  })],
  // Un voile de brume : des nappes couchées, sans bord
  brume: [256, 80, points((x, y) => { const n = nuage(x * 3.1 + 11, y * 1.5 + 3) * 0.62 + nuage(x * 7 + 2, y * 2.6 + 9) * 0.38; clarte = 0.8 + 0.2 * n; return doux(0.30, 0.66, n + 0.18 * (1 - y * y)) * doux(1, 0.35, Math.abs(x)) * doux(1, 0.15, Math.abs(y)); })],
  lettre: [64, 64, trace((g, w, h) => { g.font = '800 62px "Bricolage", system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#fff'; g.fillText('P', w / 2, h / 2 + 4); })],
  // Le sens d'un courant : deux chevrons, vers la droite
  chevrons: [64, 64, trace(g => { g.lineJoin = g.lineCap = 'round'; for (const [c, l] of [['rgba(10,50,80,.55)', 13], ['#fff', 7]] as const) { g.strokeStyle = c; g.lineWidth = l; g.beginPath(); g.moveTo(14, 14); g.lineTo(31, 32); g.lineTo(14, 50); g.moveTo(34, 14); g.lineTo(51, 32); g.lineTo(34, 50); g.stroke(); } })],
  // Les tours qui restent
  pastille: [64, 64, trace(g => { const f = g.createRadialGradient(26, 22, 4, 32, 32, 30); f.addColorStop(0, '#4b3a30'); f.addColorStop(1, '#1d1410'); g.arc(32, 32, 28, 0, 7); g.fillStyle = f; g.fill(); g.lineWidth = 3; g.strokeStyle = 'rgba(12,8,6,.95)'; g.stroke(); })],
  cercle: [64, 64, points((x, y) => { const r = Math.hypot(x, y); return doux(0.9, 0.84, r) * doux(0.66, 0.72, r); })],
  ...Object.fromEntries([...'0123456789'].map(c => [`c${c}`, [34, 46, chiffre(c)] as [number, number, Peintre]])),
  etoile: [64, 64, trace(g => { g.lineJoin = 'round'; etoile(g, 32, 34, 25, 11.5); g.strokeStyle = 'rgba(92,48,8,.9)'; g.lineWidth = 9; g.stroke(); const f = g.createLinearGradient(16, 8, 46, 58); f.addColorStop(0, '#fffbd6'); f.addColorStop(0.45, '#ffd74a'); f.addColorStop(1, '#ee951c'); g.fillStyle = f; g.fill(); g.strokeStyle = '#ffe88f'; g.lineWidth = 2.4; g.stroke(); })],
  // Signes des états
  'signe-haut': [64, 64, signe(g => { g.beginPath(); g.moveTo(-15, 3); g.lineTo(0, -14); g.lineTo(15, 3); g.moveTo(0, -12); g.lineTo(0, 17); }, 8)],
  'signe-bas': [64, 64, signe(g => { g.beginPath(); g.moveTo(-15, -3); g.lineTo(0, 14); g.lineTo(15, -3); g.moveTo(0, 12); g.lineTo(0, -17); }, 8)],
  'signe-spirale': [64, 64, signe(g => { g.beginPath(); for (let i = 0; i <= 40; i++) { const a = i / 40 * 13.4, r = 2 + i * 0.44; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } }, 5)],
  'signe-cible': [64, 64, signe(g => { g.beginPath(); g.arc(0, 0, 13, 0, 7); for (const [x, y] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) { g.moveTo(x * 8, y * 8); g.lineTo(x * 21, y * 21); } }, 5)],
  'signe-oeil': [64, 64, signe(g => { g.beginPath(); g.moveTo(-20, 0); g.quadraticCurveTo(0, -20, 20, 0); g.quadraticCurveTo(0, 20, -20, 0); g.moveTo(4, 0); g.arc(0, 0, 4, 0, 7); g.moveTo(-17, 17); g.lineTo(17, -17); }, 5)],
  'signe-muet': [64, 64, signe(g => { g.beginPath(); g.roundRect(-20, -17, 40, 26, 9); g.moveTo(-7, 9); g.lineTo(-10, 19); g.lineTo(3, 9); g.moveTo(-7, -10); g.lineTo(7, 2); g.moveTo(7, -10); g.lineTo(-7, 2); }, 5)],
  'signe-pas': [64, 64, signe(g => { g.beginPath(); g.moveTo(-9, -18); g.lineTo(-9, 4); g.quadraticCurveTo(-9, 14, 2, 14); g.lineTo(16, 14); g.quadraticCurveTo(17, 4, 6, 1); g.lineTo(3, -18); g.closePath(); }, 5)],
  'signe-cadenas': [64, 64, signe(g => { g.beginPath(); g.roundRect(-14, -3, 28, 21, 4); g.moveTo(-9, -4); g.lineTo(-9, -9); g.arc(0, -9, 9, Math.PI, 0); g.lineTo(9, -4); }, 5)],
  'signe-note': [64, 64, signe(g => { g.beginPath(); g.ellipse(-8, 12, 4.6, 3, -0.4, 0, 7); g.moveTo(-3, 10); g.lineTo(-3, -17); g.quadraticCurveTo(1, -7, 12, -3); }, 6)],
  'signe-poids': [64, 64, signe(g => { g.beginPath(); g.moveTo(-11, -4); g.lineTo(11, -4); g.lineTo(18, 17); g.lineTo(-18, 17); g.closePath(); g.moveTo(6, -11); g.arc(0, -11, 6, 0, 7); }, 5)],
  'signe-couronne': [64, 64, signe(g => { g.beginPath(); g.moveTo(-18, 13); g.lineTo(-20, -11); g.lineTo(-9, 0); g.lineTo(0, -16); g.lineTo(9, 0); g.lineTo(20, -11); g.lineTo(18, 13); g.closePath(); }, 5)],
  'signe-ecu': [64, 64, signe(g => { g.beginPath(); g.moveTo(0, -19); g.quadraticCurveTo(8, -13, 17, -13); g.quadraticCurveTo(18, 10, 0, 20); g.quadraticCurveTo(-18, 10, -17, -13); g.quadraticCurveTo(-8, -13, 0, -19); g.closePath(); }, 5)],
  'signe-sablier': [64, 64, signe(g => { g.beginPath(); g.moveTo(-13, -18); g.lineTo(13, -18); g.lineTo(-13, 18); g.lineTo(13, 18); g.closePath(); }, 5)],
  'signe-coeur': [64, 64, signe(g => { g.beginPath(); g.moveTo(0, 17); g.bezierCurveTo(-30, -3, -14, -23, 0, -8); g.bezierCurveTo(14, -23, 30, -3, 0, 17); g.closePath(); g.moveTo(3, -7); g.lineTo(-4, 0); g.lineTo(4, 5); g.lineTo(-1, 12); }, 4)]
};

// --- Le plan de la feuille, connu avant même de la peindre -----------------------------------------------------------------
export interface Cadre { /** 0 : formes calculées ; 1 : images peintes de l'atlas « effets ». */ tex: 0 | 1; u0: number; v0: number; u1: number; v1: number; w: number; h: number; /** Point d'appui, de 0 à 1. */ px: number }
export const CADRES: Cadre[] = [];
const numeros = new Map<string, number>(), places = new Map<string, [number, number]>();
{
  // Des étagères, des plus hautes aux plus basses : chaque forme va sur la première où elle tient
  const rangs: { x: number; y: number }[] = []; let bas = MARGE;
  for (const [nom, [w, h]] of Object.entries(PEINTRES).sort((a, b) => b[1][1] - a[1][1] || b[1][0] - a[1][0])) {
    let r = rangs.find(q => q.x + w + MARGE <= COTE);
    if (!r) { r = { x: MARGE, y: bas }; rangs.push(r); bas += h + MARGE * 2; if (bas - MARGE > COTE) throw new Error('La feuille des formes déborde'); }
    const { x, y } = r; places.set(nom, [x, y]); r.x += w + MARGE * 2;
    numeros.set(nom, CADRES.push({ tex: 0, u0: x / COTE, v0: 1 - y / COTE, u1: (x + w) / COTE, v1: 1 - (y + h) / COTE, w, h, px: 0.5 }) - 1);
  }
}
/** Numéro d'une forme calculée (« halo ») ou d'une image peinte (« fx-flamme »). */
export function cadre(nom: string): number {
  let n = numeros.get(nom);
  if (n === undefined) {
    const i = image(nom);
    if (!i) throw new Error(`Forme inconnue : ${nom}`);
    numeros.set(nom, (n = CADRES.push({ tex: 1, u0: i.x / i.tl, v0: 1 - i.y / i.th, u1: (i.x + i.w) / i.tl, v1: 1 - (i.y + i.h) / i.th, w: i.w, h: i.h, px: i.piedX / i.w }) - 1));
  }
  return n;
}

/** Peint la feuille des formes, une fois. La toile est gardée en mémoire : Phaser la renvoie lui-même après une perte du contexte graphique. */
export function creerFormes(scene: Phaser.Scene): void {
  if (scene.textures.exists(FORMES)) return;
  const t = scene.textures.createCanvas(FORMES, COTE, COTE)!;
  for (const [nom, [w, h, f]] of Object.entries(PEINTRES)) { const [x, y] = places.get(nom)!; f(t.context, x, y, w, h); t.add(nom, 0, x, y, w, h); }
  t.refresh();
}

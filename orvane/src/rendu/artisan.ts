// Les artisans peints : une base et des masques par vue (outils/art/heros.py), recolorés, coiffés et outillés à la demande.
// Le HTML et le jeu partagent les mêmes dessins, gardés en réserve par apparence : jamais deux fois le même calcul.
import type { Scene } from 'phaser';
import { D } from '../donnees';
import { CLASSES, type ClasseId, type Sexe } from '../types/commun';
import type { ApparenceObjet, DessinPnj, EmplacementObjet } from '../types/contenu';
import type { ApparenceArtisan, Artisan } from '../types/etat';
import atlas from './atlas.json';
import { TAILLE_ARTISAN } from './constantes';
import type { Apparence, Vue } from './creature';
import plan from './heros.json';
import { feuille } from './icones';
import { couleur, luminance, POUR_HABITS, rampe, recolorier, type Couleur } from './recolore';

type Point = readonly [number, number];
interface VuePeinte { r: number[]; pied: number[]; tete: number[]; main: number[]; buste: number[]; yeux: number[]; cuir: number[] }
const PLAN = plan as unknown as Record<ClasseId, { haut: number; vues: Record<string, VuePeinte> }>;
const HABITS = (atlas as unknown as Record<string, { i: Record<string, number[]> }>).habits!.i;

/** Ce qu'il faut savoir pour dessiner un artisan : un `Artisan` convient tel quel. */
export interface ArtisanVu {
  classe: ClasseId;
  apparence: ApparenceArtisan;
  equipement?: Artisan['equipement'];
  /** Vêtements imposés, à la place de l'équipement (habitants). */
  tenue?: readonly ApparenceObjet[];
}
/** Un artisan dessiné, chapeau et outil compris. */
export interface DessinArtisan {
  toile: HTMLCanvasElement;
  /** Le corps seul dans la toile : le chapeau et l'outil peuvent en déborder. */
  corps: { x: number; y: number; w: number; h: number };
  pied: { x: number; base: number };
  /** Carré qui cadre la tête et les épaules. */
  buste: { x: number; y: number; c: number };
}

// --- Images -----------------------------------------------------------------------------------------------------------
const images = new Map<string, Promise<unknown>>(), pretes = new Map<string, HTMLImageElement>();
/** Charge une image et la décode à l'avance : le premier dessin ne fige pas l'écran. */
function image(nom: string): Promise<unknown> {
  let p = images.get(nom);
  if (!p) images.set(nom, (p = feuille(nom === 'habits' ? nom : `../heros/${nom}`).then(async i => {
    if (!i) return images.delete(nom);
    await i.decode().catch(() => undefined);
    return pretes.set(nom, i);
  })));
  return p;
}
const imagesDe = (c: ClasseId, s: Sexe): string[] => [`${c}-${s}`, `${c}-${s}-m`];
/** Précharge les peintures de quelques classes (environ 350 Ko chacune), chapeaux et outils compris. */
export const chargerArtisans = async (classes: readonly ClasseId[]): Promise<void> => { await Promise.all(['habits', ...classes.flatMap(c => [...imagesDe(c, 'h'), ...imagesDe(c, 'f')])].map(image)); };

// --- Couleurs ---------------------------------------------------------------------------------------------------------
type Table = Uint8ClampedArray;
/** La peau : ombres chaudes et saturées, lumières dorées, plus douces sur les peaux sombres. */
function rampePeau(c: Couleur): Table {
  const t = new Uint8ClampedArray(768), M = Math.max(...c, 1), lum = luminance(c), haut: Couleur = [255, 246 - 34 * (1 - lum), 228 - 62 * (1 - lum)];
  for (let i = 0; i < 256; i++) {
    const l = i / 127.5, o = Math.max(0, 1 - l), k = Math.min(1, Math.max(0, l - 1)) * (.42 - .10 * lum);
    for (let j = 0; j < 3; j++) { const v = M * (c[j]! / M) ** (1 + o * 1.1) * Math.min(1, l) ** .92; t[i * 3 + j] = v + (haut[j]! - v) * k; }
  }
  return t;
}

/** Une table par zone, dans l'ordre des masques : peau, cheveux, tablier, chemise, iris, galon, ceinture, sabots (null : laissée telle quelle). */
type Teintes = readonly (Table | null)[];
interface Motif { tuile: Uint8Array; table: Table; pas: number }
const TUILE = 64;

/** Recolore sur place : chaque zone prend la rampe de sa couleur, à la clarté de la base. m : trois rangées de masques. */
function teindre(p: Uint8ClampedArray, m: Uint8ClampedArray, large: number, t: Teintes, cuir: readonly number[], motif: Motif | null): void {
  const n = p.length, parts = [0, 0, 0, 0, 0, 0, 0, 0], decale = [0, 1, 2, n, n + 1, n + 2, 2 * n, 2 * n + 1], zones = t.flatMap((x, z) => (x ? [z] : []));
  // le cuir garde ses couleurs dans la base : sa clarté est ramenée au ton moyen, ses reflets adoucis
  const cuirs = cuir.map(c => Uint16Array.from({ length: 256 }, (_, L) => { const x = L / 255 / (c || .5); return Math.min(255, (x < 1 ? x / 2 : 1 - .5 / x) * 255 | 0) * 3; }));
  for (let i = 0, q = 0; i < n; i += 4, q++) {
    if (!p[i + 3]) continue;
    let s = 0;
    for (const z of zones) s += parts[z] = m[i + decale[z]!]!;
    if (s < 4) continue;
    const r = p[i]!, v = p[i + 1]!, u = p[i + 2]!, L = Math.max(1, (77 * r + 151 * v + 28 * u) >> 8), k = s > 255 ? 1 / s : 1 / 255, reste = Math.max(0, 1 - s * k);
    let R = 0, V = 0, B = 0, R2 = 0, V2 = 0, B2 = 0;
    for (const z of zones) {
      const w = parts[z]!; if (!w) continue;
      const T = t[z]!;
      if (z > 5) { const j = cuirs[z - 6]![L]!; R2 += w * T[j]!; V2 += w * T[j + 1]!; B2 += w * T[j + 2]!; continue; }
      const j = L * 3;
      let a = T[j]!, b = T[j + 1]!, c = T[j + 2]!;
      if (z === 2 && motif) {
        const x = q % large, y = (q / large) | 0, f = motif.tuile[(((y - x * .14) * motif.pas) & 63) * TUILE + (((x + y * .10) * motif.pas) & 63)]! / 255;
        if (f) { a += (motif.table[j]! - a) * f; b += (motif.table[j + 1]! - b) * f; c += (motif.table[j + 2]! - c) * f; }
      }
      R += w * a; V += w * b; B += w * c;
    }
    // la base garde de légères teintes (joues roses, ombres chaudes) : elles passent dans la couleur choisie
    p[i] = r * reste + k * (R * r / L + R2); p[i + 1] = v * reste + k * (V * v / L + V2); p[i + 2] = u * reste + k * (B * u / L + B2);
  }
}

function toile(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h));
  const g = c.getContext('2d', { willReadFrequently: true })!;
  g.imageSmoothingQuality = 'high';
  return [c, g];
}

// --- Motifs des étoffes -----------------------------------------------------------------------------------------------
type Trace = (g: CanvasRenderingContext2D) => void;
const semis = (f: (g: CanvasRenderingContext2D, x: number, y: number) => void): Trace => g => { for (const [x, y] of [[16, 16], [48, 48]] as const) f(g, x, y); };
const rond = (g: CanvasRenderingContext2D, x: number, y: number, r: number): void => { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
const MOTIFS: Record<string, Trace> = {
  rayures: g => { for (let x = 4; x < 64; x += 16) g.fillRect(x, 0, 6, 64); },
  carreaux: g => { g.globalAlpha = .55; for (let i = 4; i < 64; i += 32) { g.fillRect(i, 0, 12, 64); g.fillRect(0, i, 64, 12); } },
  vichy: g => { g.globalAlpha = .5; for (let i = 0; i < 64; i += 16) { g.fillRect(i, 0, 8, 64); g.fillRect(0, i, 64, 8); } },
  pois: semis((g, x, y) => rond(g, x, y, 7)),
  losanges: semis((g, x, y) => { g.beginPath(); g.moveTo(x, y - 15); g.lineTo(x + 11, y); g.lineTo(x, y + 15); g.lineTo(x - 11, y); g.fill(); }),
  etoiles: semis((g, x, y) => { g.beginPath(); for (let i = 0; i < 10; i++) { const a = Math.PI * (i / 5 - .5), r = i % 2 ? 4.5 : 11; g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); } g.fill(); }),
  epis: semis((g, x, y) => { g.fillRect(x - 1, y - 6, 2, 20); for (let i = -2; i < 3; i++) for (const s of [-1, 1]) { g.beginPath(); g.ellipse(x + s * 4, y + i * 5 - 2, 2.4, 5, s * .6, 0, 7); g.fill(); } }),
  ecailles: g => { g.lineWidth = 3; for (let j = 0; j < 6; j++) for (let i = -1; i < 5; i++) { g.beginPath(); g.arc(i * 16 + (j % 2) * 8, j * 12.8 - 6, 9.5, 0, Math.PI); g.stroke(); } },
  broderie: g => { g.lineWidth = 2.5; for (const y of [16, 48]) { g.beginPath(); g.moveTo(-2, y); g.bezierCurveTo(14, y - 14, 18, y + 14, 32, y); g.bezierCurveTo(46, y - 14, 50, y + 14, 66, y); g.stroke(); rond(g, 16, y - 9, 3.2); rond(g, 48, y - 9, 3.2); rond(g, 32, y + 9, 3.2); } }
};
const tuiles = new Map<string, HTMLCanvasElement>();
function tuile(nom: string): HTMLCanvasElement | null {
  const f = MOTIFS[nom.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()];
  if (!f) return null;
  let c = tuiles.get(nom);
  if (!c) { const [n, g] = toile(TUILE, TUILE); g.fillStyle = g.strokeStyle = '#fff'; f(g); tuiles.set(nom, (c = n)); }
  return c;
}
function motifDe(nom: string | undefined, c: Couleur, H: number): Motif | null {
  const n = nom && tuile(nom);
  return n ? { tuile: n.getContext('2d')!.getImageData(0, 0, TUILE, TUILE).data.filter((_, i) => i % 4 === 3) as unknown as Uint8Array, table: rampe(c), pas: TUILE / (H * .085) } : null;
}

// --- Tenue ------------------------------------------------------------------------------------------------------------
const VISIBLES: readonly EmplacementObjet[] = ['toque', 'tablier', 'ceinture', 'sabots', 'outil'];
type Tenue = Partial<Record<EmplacementObjet, ApparenceObjet>>;
/** Ces habits couvrent le buste : leur première couleur va à la chemise, la seconde au tablier. */
const HAUTS = new Set(['blouse', 'tunique', 'veste', 'cape']), TABLIERS = new Set([...HAUTS, 'tablier', 'gilet', 'salopette', 'plastron']);

/** Chapeaux, de face puis de dos. g, d : bouts gauche et droit du bord qui touche la tête, en % du dessin ; bord : ce bord, de gauche à
 *  droite, quand le dessin montre l'intérieur (on coupe dessous et on bombe) ; dessus : on ne garde que ce qui est plus bas (serre-tête) ;
 *  pan : ce qui pend sous le bord et reste ; monte : remontée, en parts de la largeur de la tête ; tasse : hauteur réduite. */
interface Bord { g: Point; d: Point; bord?: readonly Point[]; plat?: boolean; dessus?: readonly Point[]; pan?: Point; monte?: number; tasse?: number }
const CHAPEAUX: Record<string, readonly [Bord, Bord]> = {
  toque: [{ g: [6, 83], d: [72.5, 97.5], bord: [[6, 84], [9, 82.3], [12, 81], [20, 80.3], [32, 81], [45, 84.3], [58, 89.3], [67, 93.8], [72.5, 97.5]] },
    { g: [16.5, 92.5], d: [84, 92.5], bord: [[16.5, 92.5], [20, 90.3], [30, 88.5], [40, 87.8], [50, 87.6], [60, 87.8], [70, 88.5], [80, 90.3], [84, 92.5]] }],
  calot: [{ g: [4, 95], d: [99, 71], tasse: .84 }, { g: [1, 71], d: [96, 96], tasse: .84 }],
  beret: [{ g: [20, 98], d: [92, 71], bord: [[20, 98], [23, 92.5], [30, 87], [40, 82.5], [50, 79], [60, 75.5], [70, 72.3], [80, 70.3], [88, 70], [92, 71]] }, { g: [8, 66], d: [82, 97] }],
  casquette: [{ g: [14, 84], d: [92, 77] }, { g: [10, 83], d: [90, 83] }],
  bonnet: [{ g: [2.5, 83], d: [96, 97.5], bord: [[2.5, 83], [6, 80.3], [12, 78.3], [20, 77.6], [30, 78], [45, 81], [60, 85], [75, 89.5], [88, 94.5], [96, 97.5]] }, { g: [1, 84], d: [99, 84] }],
  chapeau: [{ g: [22, 60], d: [78, 62], monte: .2 }, { g: [20, 64], d: [78, 51], monte: .08 }],
  couronne: [{ g: [10.5, 87], d: [81.5, 95], bord: [[10.5, 87], [15, 84.6], [22, 83.8], [30, 84], [40, 85.2], [50, 86.7], [60, 88.4], [70, 90.2], [78, 92], [81.5, 95]] },
    { g: [9.5, 87.5], d: [82, 95], bord: [[9.5, 87.5], [13, 85], [20, 83.6], [30, 83.7], [40, 84.7], [50, 85.7], [60, 87.2], [70, 89.2], [78, 91.7], [82, 95]] }],
  foulard: [{ g: [1.5, 44], d: [68, 59.5], bord: [[1.5, 44], [6, 41.6], [12, 39.2], [20, 38.5], [30, 39.7], [40, 43.2], [50, 48.2], [60, 54.6], [68, 59.5]], pan: [55, 63] }, { g: [14, 50], d: [99, 44] }],
  casque: [{ g: [5, 78], d: [86.5, 93.5], bord: [[5, 78], [15, 79.3], [30, 80.3], [45, 82.8], [60, 86.3], [75, 90.3], [86.5, 93.5]] }, { g: [14, 95], d: [97, 69.5], bord: [[14, 95], [18, 92.5], [28, 87.6], [40, 83.6], [55, 79.6], [70, 75.6], [85, 72.1], [97, 69.5]] }],
  'serre-tete': [{ g: [2, 40], d: [97, 60], plat: true, bord: [[0, 55], [8, 53], [16, 47], [25, 42.5], [40, 42], [47, 47], [53, 55], [60, 61], [65, 55], [72, 62], [80, 71], [86, 82], [89, 96], [100, 96]] },
    { g: [1, 45], d: [87, 45], dessus: [[0, 20], [6, 22], [12, 30], [20, 42], [34, 52], [50, 55], [64, 51], [76, 40], [84, 26], [88, 24], [89, 100]] }],
  capuche: [{ g: [10, 50], d: [66, 50] }, { g: [20, 45], d: [90, 45] }],
  cloche: [{ g: [1, 70], d: [99, 95.5], bord: [[1, 70], [10, 71.8], [20, 73.2], [35, 76.7], [50, 80.7], [65, 85], [80, 89.2], [92, 93], [99, 95.5]] }, { g: [.5, 80], d: [99, 57], monte: -.04 }]
};
/** Ouvertures de la capuche : là où passe le visage, et la fente sous le bouton. */
const OUVERTURE: readonly Point[] = [[31, 27.5], [37, 29], [48, 38], [60, 52], [61, 56], [54, 62], [43, 67], [38, 69], [32, 65], [22, 55], [13, 44], [14, 38], [22, 32]], FENTE: readonly Point[] = [[39.5, 77], [30, 93], [36, 95], [43.6, 96], [42.5, 88]];
/** Outils : point de prise (en % du dessin), longueur en parts de la taille moyenne, inclinaison vers l'extérieur, retourné de face, de dos. */
const OUTILS: Record<string, readonly [number, number, number, number, 0 | 1, 0 | 1]> = {
  rouleau: [50, 88, .46, 28, 0, 0], couteau: [65, 82, .36, 30, 0, 1], hachoir: [65, 82, .38, 26, 0, 1], louche: [48, 72, .46, 30, 0, 0], fouet: [50, 82, .42, 30, 0, 0], spatule: [50, 82, .44, 28, 0, 0],
  harpon: [40, 64, .66, 18, 0, 1], canne: [15, 88, .66, 14, 1, 0], rape: [50, 80, .38, 24, 0, 0], poele: [47, 72, .46, 30, 0, 0], pelle: [50, 78, .62, 22, 0, 1], serpette: [67, 82, .42, 22, 0, 1],
  pilon: [52, 80, .38, 26, 0, 0], ciseau: [50, 80, .38, 24, 0, 0], fourchette: [50, 82, .46, 26, 0, 0], plateau: [48, 75, .46, 10, 0, 0]
};

function tenueDe(a: ArtisanVu): Tenue {
  const t: Tenue = {};
  if (a.tenue) {
    for (const o of a.tenue) t[o.forme in CHAPEAUX ? 'toque' : o.forme in OUTILS ? 'outil' : TABLIERS.has(o.forme) ? 'tablier' : /sabot|chausson|botte/.test(o.forme) ? 'sabots' : 'ceinture'] = o;
    return t;
  }
  for (const e of VISIBLES) {
    const ref = a.equipement?.[e as 'toque']?.ref, def = ref && D.existe('objet', ref) ? D.objet(ref) : null;
    if (def) t[e] = def.equipement?.apparence ?? def.icone;
  }
  return t;
}
/** Les couleurs portées : tablier, chemise, galon. L'habit équipé passe devant la tenue de départ. */
function etoffes({ tablier: v }: Tenue, [t, c, g]: ApparenceArtisan['tenue']): [Couleur, Couleur, Couleur] {
  const un = v?.couleurs[0], deux = v?.couleurs[1];
  if (!un) return [couleur(t), couleur(c), couleur(g)];
  if (!HAUTS.has(v.forme)) return [couleur(un), couleur(c), couleur(deux ?? g)];
  const u = couleur(un);
  return [deux ? couleur(deux) : [u[0] * .7, u[1] * .68, u[2] * .68], u, deux ? u : couleur(g)];
}

const classeSure = (c: ClasseId): ClasseId => (c in PLAN ? c : CLASSES[0]!);
const nomVue = (a: ArtisanVu, dos: boolean): string => `${a.apparence.sexe === 'f' ? 'f' : 'h'}-${dos ? 'arriere' : 'avant'}`;
/** Deux artisans de même signature ont exactement le même dessin. */
const signature = (a: ArtisanVu): string => JSON.stringify([classeSure(a.classe), a.apparence.sexe, a.apparence.peau, a.apparence.cheveux, a.apparence.yeux, a.apparence.tenue, tenueDe(a)]);

// --- Pièces : chapeaux et outils recolorés, une fois pour tous ----------------------------------------------------------
interface Piece { toile: HTMLCanvasElement; w: number; h: number }
const pieces = new Map<string, Piece>(), PIECES_MAX = 80;
const suivre = (l: readonly Point[], x: number): number => {
  let i = 0;
  while (i < l.length - 2 && x > l[i + 1]![0]) i++;
  const [a, b] = [l[i]!, l[i + 1]!], t = Math.min(1, Math.max(0, (x - a[0]) / (b[0] - a[0] || 1)));
  return a[1] + (b[1] - a[1]) * t;
};
/** Un dessin de l'atlas « habits » dans ses couleurs. */
function piece(nom: string, o: ApparenceObjet, repli: string, faconner?: (c: HTMLCanvasElement) => HTMLCanvasElement): Piece | null {
  const place = HABITS[nom], img = pretes.get('habits');
  if (!place || !img) return null;
  const cle = JSON.stringify([nom, o.couleurs, o.motif, repli]), deja = pieces.get(cle);
  if (deja) { pieces.delete(cle); pieces.set(cle, deja); return deja; }
  const [x, y, w, h] = place as [number, number, number, number], c1 = couleur(o.couleurs[0] ?? repli), c2: Couleur = o.couleurs[1] ? couleur(o.couleurs[1]) : [c1[0] * .55 + 20, c1[1] * .5 + 14, c1[2] * .48 + 12];
  const peindre = (a: Couleur, b: Couleur): [HTMLCanvasElement, CanvasRenderingContext2D] => {
    const r = toile(w, h); r[1].drawImage(img, x, y, w, h, 0, 0, w, h);
    const d = r[1].getImageData(0, 0, w, h); recolorier(d.data, a, b, POUR_HABITS); r[1].putImageData(d, 0, 0);
    return r;
  };
  let [c, g] = peindre(c1, c2);
  const m = o.motif && nom.startsWith('h:') ? tuile(o.motif) : null;
  if (m) {
    // le motif : le même dessin tout en seconde couleur, découpé par la tuile
    const [n, k] = peindre(c2, c2), p = k.createPattern(m, 'repeat')!;
    p.setTransform(new DOMMatrix().rotate(/bonnet|toque/.test(nom) ? 98 : 24).scale(.75)); k.globalCompositeOperation = 'destination-in'; k.fillStyle = p; k.fillRect(0, 0, w, h); g.drawImage(n, 0, 0);
  }
  if (faconner) c = faconner(c);
  const r = { toile: c, w, h };
  pieces.set(cle, r);
  if (pieces.size > PIECES_MAX) pieces.delete(pieces.keys().next().value!);
  return r;
}
/** Coupe l'intérieur visible d'un chapeau et bombe son bord : on le voit d'un peu au-dessus, il épouse le front. */
const couperBord = (b: Bord) => (s: HTMLCanvasElement): HTMLCanvasElement => {
  if (!b.bord && !b.dessus) return s;
  const { width: w, height: h } = s, x0 = b.g[0] / 100 * w, x1 = b.d[0] / 100 * w, creux = b.plat || b.dessus ? 0 : .09 * (x1 - x0), [c, g] = toile(w, h + creux);
  for (let x = 0; x < w; x++) {
    const X = (x + .5) / w * 100, u = 2 * (x + .5 - x0) / (x1 - x0) - 1;
    if (b.dessus) { const y = suivre(b.dessus, X) / 100 * h; g.drawImage(s, x, y, 1, h - y, x, y, 1, h - y); continue; }
    if (u < -1 || u > 1) { g.drawImage(s, x, 0, 1, h, x, 0, 1, h); continue; }
    const y = suivre(b.bord!, X) / 100 * h, corde = (b.g[1] + (b.d[1] - b.g[1]) * (u + 1) / 2) / 100 * h;
    g.drawImage(s, x, 0, 1, y, x, 0, 1, b.plat ? y : corde + creux * (1 - u * u));
  }
  if (b.pan) { const x = Math.round(b.pan[0] / 100 * w), y = Math.round(b.pan[1] / 100 * h); g.drawImage(s, x, y, w - x, h - y, x, y, w - x, h - y); }
  return c;
};

// --- Dessin -----------------------------------------------------------------------------------------------------------
/** Traitreur : la mèche et son olive repassent devant le chapeau. */
const MECHES: Record<string, readonly Point[]> = {
  'h-avant': [[18, 31], [18, 7], [33, 2], [45, -2], [58, -2], [68, 4], [71, 9], [66, 11], [60, 9.5], [57, 6.5], [50, 5.5], [45, 7.5], [45, 10], [45.5, 15], [43, 20], [36, 23.5], [30, 23], [25, 31]],
  'h-arriere': [[13, 31], [13, 7], [28, 2], [40, -2], [52, -2], [62, 3], [67, 8], [62, 10], [56, 9.5], [52, 6.5], [46, 5.8], [41, 8], [41, 11], [41.5, 15], [39, 20], [32, 23], [26, 22.5], [21, 31]],
  'f-avant': [[8, 33], [8, 8], [24, 3], [38, -2], [52, -2], [62, 3], [67, 9], [62, 11], [56, 10], [52, 7.3], [46, 6.3], [40.5, 9], [39.5, 12], [38.5, 16], [36, 22], [28, 25], [21, 24], [16, 33]],
  'f-arriere': [[2, 33], [2, 8], [16, 3], [30, -2], [44, -2], [54, 3], [59, 8], [54, 10], [48, 9.5], [44, 7.3], [38, 6.3], [32, 9], [31.5, 12], [31.5, 16], [29, 22], [21, 25], [14, 24], [9, 33]]
};
/** Queues de cheval : à droite de cette ligne (en %), rien n'est coupé, la queue sort de sous le chapeau. Puis son bout, sous les yeux (en écarts d'yeux). */
const QUEUES: Record<string, readonly [number, number]> = { 'pateladin-f-avant': [58, 3.3], 'pateladin-f-arriere': [55, 3.3], 'merlanceur-f-avant': [63, 2], 'merlanceur-f-arriere': [56, 2] };
/** Ajoute un contour (en % de w × h) au tracé en cours. */
const contour = (g: CanvasRenderingContext2D, l: readonly Point[], w: number, h: number): void => { l.forEach(([x, y], i) => (i ? g.lineTo(x / 100 * w, y / 100 * h) : g.moveTo(x / 100 * w, y / 100 * h))); g.closePath(); };
/** Rectangle qui contient un dessin w × h posé par la transformation m. */
function cadre(m: DOMMatrix, w: number, h: number): [number, number, number, number] {
  const p = [[0, 0], [w, 0], [0, h], [w, h]].map(([x, y]) => [m.a * x! + m.c * y! + m.e, m.b * x! + m.d * y! + m.f]), X = p.map(q => q[0]!), Y = p.map(q => q[1]!);
  return [Math.min(...X), Math.min(...Y), Math.max(...X), Math.max(...Y)];
}

/** Le corps recoloré, sans chapeau ni outil. */
function corps(a: ArtisanVu, classe: ClasseId, q: VuePeinte, k: number, t: Tenue): [HTMLCanvasElement, CanvasRenderingContext2D, Uint8ClampedArray] | null {
  const [nom, masques] = imagesDe(classe, a.apparence.sexe === 'f' ? 'f' : 'h') as [string, string], A = pretes.get(nom), M = pretes.get(masques);
  if (!A || !M) return null;
  const [x, y, w, h] = q.r as [number, number, number, number], W = Math.round(w * k), H = Math.round(h * k), [c, g] = toile(W, H), [, m] = toile(W, H * 3), ap = a.apparence;
  g.drawImage(A, x, y, w, h, 0, 0, W, H);
  for (let i = 0; i < 3; i++) m.drawImage(M, x, y + i * A.naturalHeight, w, h, 0, i * H, W, H);
  const d = g.getImageData(0, 0, W, H), zones = m.getImageData(0, 0, W, H * 3).data, [tablier, chemise, galon] = etoffes(t, ap.tenue), cuir = (o?: ApparenceObjet) => (o?.couleurs[0] ? rampe(couleur(o.couleurs[0])) : null);
  teindre(d.data, zones, W, [rampePeau(couleur(ap.peau)), rampe(couleur(ap.cheveux)), rampe(tablier), rampe(chemise), rampe(couleur(ap.yeux)), rampe(galon), cuir(t.ceinture), cuir(t.sabots)], q.cuir, motifDe(t.tablier?.motif, galon, H));
  g.putImageData(d, 0, 0);
  return [c, g, zones];
}

function dessiner(a: ArtisanVu, dos: boolean, echelle: number): DessinArtisan | null {
  const classe = classeSure(a.classe), p = PLAN[classe], vue = nomVue(a, dos), q = p.vues[vue], t = tenueDe(a), c = t.toque && CHAPEAUX[t.toque.forme]?.[dos ? 1 : 0], o = t.outil && OUTILS[t.outil.forme];
  if (!q || ((c || o) && !pretes.has('habits'))) return null;
  const k = echelle * 2 * p.haut / q.r[3]!, fait = corps(a, classe, q, k, t);
  if (!fait) return null;
  const [nu, n, zones] = fait, W = nu.width, H = nu.height, boite: [number, number, number, number] = [0, 0, W, H];
  const grandir = (m: DOMMatrix, e: Piece): DOMMatrix => { const r = cadre(m, e.w, e.h); for (let i = 0; i < 4; i++) boite[i] = i < 2 ? Math.min(boite[i]!, r[i]!) : Math.max(boite[i]!, r[i]!); return m; };

  // l'outil, tenu à droite du corps (à gauche de l'image de face), derrière le poing
  const outil = o ? piece(`o:${t.outil!.forme}`, t.outil!, '#8E5B3A') : null;
  let mo: DOMMatrix | null = null;
  if (outil && o) {
    const [gx, gy, long, incl, faceRetournee, dosRetourne] = o, s = long * (p.haut + HAUT_MOYEN) * echelle / outil.h, retourne = dos ? dosRetourne : faceRetournee;
    mo = grandir(new DOMMatrix().translate(q.main[0]! / 100 * W, q.main[1]! / 100 * H).rotate(dos ? incl : -incl).scale(retourne ? -s : s, s).translate(-gx / 100 * outil.w, -gy / 100 * outil.h), outil);
  }
  // le chapeau, son bord sur la ligne du front
  const coiffe = c ? piece(`h:${t.toque!.forme}-${dos ? 'arriere' : 'avant'}`, t.toque!, a.apparence.tenue[2], couperBord(c)) : null, [tx, ty, large, penche] = q.tete as [number, number, number, number], tete = large / 100 * W;
  let mc: DOMMatrix | null = null, vraieTete: HTMLCanvasElement | null = null, devant = coiffe?.toile;
  const capuche = coiffe && t.toque!.forme === 'capuche', queue = QUEUES[`${classe}-${vue}`];
  if (capuche && !dos) {
    const [v, g] = toile(coiffe.w, coiffe.h); g.drawImage(coiffe.toile, 0, 0); g.globalCompositeOperation = 'destination-out'; g.beginPath(); for (const l of [OUVERTURE, FENTE]) contour(g, l, coiffe.w, coiffe.h); g.fill(); devant = v;
  }
  if (coiffe && c) {
    const gx = c.g[0] / 100 * coiffe.w, gy = c.g[1] / 100 * coiffe.h, dx = c.d[0] / 100 * coiffe.w - gx, dy = c.d[1] / 100 * coiffe.h - gy, s = tete * 1.05 / Math.hypot(dx, dy), incl = Math.atan2(dy, dx) * 180 / Math.PI;
    const [vx, vy, ecart] = q.yeux.map((v, i) => v / 100 * (i ? H : W)) as [number, number, number], sc = ecart * 5.7 / coiffe.w;
    mc = capuche ? new DOMMatrix().translate(vx, vy).scale(sc, sc).translate(-(dos ? .56 : .36) * coiffe.w, -(dos ? .40 : .43) * coiffe.h)
      : new DOMMatrix().translate(tx / 100 * W, ty / 100 * H - (c.monte ?? 0) * tete).rotate(penche - incl).scale(s, s).rotate(incl).scale(1, c.tasse ?? 1).rotate(-incl).translate(-gx - dx / 2, -gy - dy / 2);
    grandir(mc, coiffe);
    if (classe === 'traitreur') { const [v, h] = toile(W, H); h.drawImage(nu, 0, 0); vraieTete = v; }
    // les cheveux qui dépasseraient au-dessus du bord s'en vont, sauf les feuilles du Légumancien et sous un serre-tête
    if (capuche) {
      // la peau et les cheveux qui sortiraient de la capuche
      const bas = Math.round(vy + ecart * (queue?.[1] ?? 1.1)), d = n.getImageData(0, 0, W, bas), [, v] = toile(W, bas);
      if (!dos) { v.setTransform(mc); v.beginPath(); contour(v, OUVERTURE, coiffe.w, coiffe.h); v.fill(); }
      const dedans = v.getImageData(0, 0, W, bas).data;
      for (let i = classe === 'legumancien' ? Math.round(ty / 100 * H) * W * 4 : 0; i < dedans.length; i += 4) if (zones[i]! + zones[i + 1]! > 90) d.data[i + 3] = Math.min(d.data[i + 3]!, dedans[i + 3]!);
      n.putImageData(d, 0, 0);
    } else if (classe !== 'legumancien' && t.toque!.forme !== 'serre-tete') {
      n.save(); n.translate(tx / 100 * W, ty / 100 * H - (c.monte ?? 0) * tete); n.rotate(penche * Math.PI / 180); n.clearRect(-2 * W, -2 * H, 2 * W + ((queue?.[0] ?? 200) - tx) / 100 * W, 2 * H - tete * .05); n.restore();
    }
    // l'ombre du chapeau sur la tête
    n.save(); n.globalCompositeOperation = 'source-atop'; n.shadowColor = 'rgba(28,14,8,.5)'; n.shadowBlur = tete * .07; n.shadowOffsetY = tete * .06; n.setTransform(mc); n.drawImage(devant!, 0, 0); n.restore();
  }

  const M = 2, X = Math.ceil(M - boite[0]), Y = Math.ceil(M - boite[1]), [sortie, g] = toile(X + boite[2] + M, Y + boite[3] + M), poser = (m: DOMMatrix, e: HTMLCanvasElement): void => { g.setTransform(new DOMMatrix().translate(X, Y).multiply(m)); g.drawImage(e, 0, 0); g.setTransform(1, 0, 0, 1, 0, 0); };
  if (mo && outil) poser(mo, outil.toile);
  if (capuche && !dos) poser(mc!, coiffe.toile);
  g.drawImage(nu, X, Y);
  if (mc && !c?.dessus) poser(mc, devant!);              // vu de dos, un serre-tête ne dépasse pas de la tête : son ombre l'y a déjà posé
  if (vraieTete) { g.save(); g.translate(X, Y); g.beginPath(); contour(g, MECHES[vue]!, W, H); g.clip(); g.drawImage(vraieTete, 0, 0); g.restore(); }
  // le buste : on remonte et on élargit un peu pour garder le chapeau dans le cadre
  const [bx, by, bc] = q.buste as [number, number, number], bas = (by + bc) / 100 * H, haut = coiffe && mc ? Math.max(cadre(mc, coiffe.w, coiffe.h)[1], (by - bc * .32) / 100 * H) : by / 100 * H, cote = bas - Math.min(haut, by / 100 * H);
  return { toile: sortie, corps: { x: X, y: Y, w: W, h: H }, pied: { x: q.pied[0]! * k, base: q.pied[1]! * k }, buste: { x: X + bx / 100 * W - cote / 2, y: Y + bas - cote, c: cote } };
}

const reserve = new Map<string, DessinArtisan>(), RESERVE_MAX = 40, PAUSE = 40;
let file: Promise<unknown> = Promise.resolve(), dernier = -PAUSE;

export interface OptionsDessin { dos?: boolean; /** 1 : pleine finesse (portraits) ; 0,62 : celle du jeu ; jusqu'à 1,5 pour les très grands portraits. */ echelle?: number }
function garder(a: ArtisanVu, { dos = false, echelle = 1 }: OptionsDessin, calculer: boolean): DessinArtisan | null {
  const cle = `${signature(a)}|${dos}|${echelle}`, d = reserve.get(cle) ?? (calculer ? dessiner(a, dos, echelle) : null);
  if (!d) return null;
  reserve.delete(cle); reserve.set(cle, d);
  if (reserve.size > RESERVE_MAX) reserve.delete(reserve.keys().next().value!);
  return d;
}
/** Le dessin tout de suite, pour afficher sans clignoter : s'il est en réserve, ou si ses images sont là et qu'on n'en demande pas
 *  plusieurs d'affilée (une page de portraits ne fige pas l'écran). Sinon null : passer par `dessinerArtisan`. */
export function dessinPret(a: ArtisanVu, o: OptionsDessin = {}): DessinArtisan | null {
  const libre = performance.now() - dernier > PAUSE, d = garder(a, o, libre);
  if (libre) dernier = performance.now();
  return d;
}
/** Dessine un artisan (un seul à la fois, en rendant la main entre deux). Null si ses peintures manquent. */
export function dessinerArtisan(a: ArtisanVu, o: OptionsDessin = {}): Promise<DessinArtisan | null> {
  const suite = file.then(async () => {
    const deja = garder(a, o, false);
    if (deja) return deja;
    const t = tenueDe(a);
    await Promise.all([...imagesDe(classeSure(a.classe), a.apparence.sexe === 'f' ? 'f' : 'h'), ...(t.toque || t.outil ? ['habits'] : [])].map(image));
    await new Promise(f => setTimeout(f));
    return garder(a, o, true);
  });
  file = suite.catch(() => null);
  return suite;
}

// --- Dans le jeu ------------------------------------------------------------------------------------------------------
/** Hauteur moyenne des huit classes, dans les mesures de heros.json. */
const HAUT_MOYEN = 247, ECHELLE_JEU = .62, textures = new WeakMap<object, Map<string, Promise<Apparence | null>>>();
/** Allure : les lourds bougent lentement, les vifs plus vite ; le Pâtissorcier ne touche pas le sol. */
const VIF: Partial<Record<ClasseId, number>> = { bouchevalier: .84, levainqueur: .9, fromagicien: .94, patissorcier: 1.08, traitreur: 1.14 }, FLOTTE: Partial<Record<ClasseId, number>> = { patissorcier: 6 };
/** Hauteur des hanches, en part du corps : là où l'on plie pour s'asseoir sur une monture. */
const HANCHE: Record<ClasseId, number> = { levainqueur: .27, patissorcier: .2, bouchevalier: .3, pateladin: .43, fromagicien: .2, merlanceur: .47, traitreur: .37, legumancien: .42 };

/** L'apparence d'un artisan pour `Corps`. Les textures sont partagées entre artisans pareils. */
export function apparenceArtisan(scene: Scene, a: ArtisanVu): Promise<Apparence | null> {
  let deja = textures.get(scene.textures);
  if (!deja) textures.set(scene.textures, (deja = new Map()));
  const s = signature(a);
  let p = deja.get(s);
  if (!p) deja.set(s, (p = composer(scene, a, `artisan:${s}`)));
  return p;
}
async function composer(scene: Scene, a: ArtisanVu, cle: string): Promise<Apparence | null> {
  const d = await dessinerArtisan(a, { echelle: ECHELLE_JEU }), o = await dessinerArtisan(a, { dos: true, echelle: ECHELLE_JEU }), classe = classeSure(a.classe);
  if (!d || !o) return null;
  // face et dos côte à côte, pieds sur la même ligne, dans une seule texture en puissances de deux (pour les réductions douces)
  const M = 2, haut = Math.max(d.corps.y + d.corps.h, o.corps.y + o.corps.h) + 2 * M, large = d.toile.width + o.toile.width + 4 * M;
  const [c, g] = toile(2 ** Math.ceil(Math.log2(large)), 2 ** Math.ceil(Math.log2(haut)));
  const vue = (e: DessinArtisan, x: number): Vue => {
    const y = haut - M - e.corps.y - e.corps.h;
    g.drawImage(e.toile, 0, 0, e.toile.width, e.corps.y + e.corps.h, x, y, e.toile.width, e.corps.y + e.corps.h);
    return { cle, x: x - M, y: 0, w: e.toile.width + 2 * M, h: haut, tl: c.width, th: c.height, piedX: e.corps.x + e.pied.x + M, base: e.pied.base };
  };
  const avant = vue(d, M), arriere = vue(o, d.toile.width + 3 * M);
  if (!scene.textures.exists(cle)) scene.textures.addCanvas(cle, c);
  return { avant, arriere, dosVers: 'NO', hauteur: TAILLE_ARTISAN * PLAN[classe].haut / HAUT_MOYEN * haut / d.corps.h, vif: VIF[classe], flotte: FLOTTE[classe], hanche: HANCHE[classe] * d.corps.h / haut };
}
/** Libère les textures des artisans, sauf ceux qu'on garde. À appeler quand plus aucun `Corps` ne s'en sert. */
export function oublierArtisans(scene: Scene, garder: readonly ArtisanVu[] = []): void {
  const deja = textures.get(scene.textures), g = new Set(garder.map(signature));
  for (const s of [...(deja?.keys() ?? [])]) if (!g.has(s)) { deja!.delete(s); if (scene.textures.exists(`artisan:${s}`)) scene.textures.remove(`artisan:${s}`); }
}

/** Un habitant au corps de classe, vu comme un artisan. */
export const artisanDePnj = (d: DessinPnj): ArtisanVu => ({
  classe: d.classe ?? CLASSES[0]!, tenue: d.tenue ?? [],
  apparence: { sexe: d.sexe ?? 'h', peau: d.peau ?? '#E3BC94', cheveux: d.cheveux ?? '#6B4A2E', yeux: '#4A3222', tenue: ['#F4EBDD', '#FFFDF8', '#C9A24A'] }
});

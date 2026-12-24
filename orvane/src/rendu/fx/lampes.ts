// Les décors qui éclairent : lanternes, torches, fours, phares, néons, fenêtres. On les reconnaît à leur nom,
// et l'on cherche dans l'image elle-même où brille la flamme : un décor repeint garde sa lumière au bon endroit.
import type * as Phaser from 'phaser';
import type { VueCarte } from '../carte';
import type { DecorPose } from '../decors';
import type { Image } from '../images';

export type Sorte = 'flamme' | 'lampe' | 'neon' | 'phare' | 'fenetre';
export interface Lampe {
  sorte: Sorte;
  /** Le point qui brille, et le pied du décor, en unités du monde. */
  x: number; y: number; pied: number;
  teinte: number;
  /** Portée de la lumière au sol ; taille de la lueur autour de la flamme (0 : on ne la voit pas). */
  rayon: number; lueur: number;
  /** Ce qu'il en reste en plein jour, de 0 à 1. */
  jour: number;
  phase: number;
}
/** Une cheminée : le haut de son conduit. */
export interface Cheminee { x: number; y: number; taille: number; phase: number }
interface Famille { motif: RegExp; sorte: Sorte; teinte: number; rayon: number; jour: number; /** Où chercher dans l'image, de haut en bas. */ zone: readonly [number, number]; nombre?: number; froid?: boolean }

const LAMPES: readonly Famille[] = [
  { motif: /torche|flambeau|braser|braisillon|feu-de-camp|nenu-phare|bougie|chandel/, sorte: 'flamme', teinte: 0xff9f45, rayon: 118, jour: 0.3, zone: [0, 0.45] },
  { motif: /(^|-)four(-banal|-pain|-a-pain)?$|cheminee|atre$/, sorte: 'flamme', teinte: 0xff8f3a, rayon: 128, jour: 0.32, zone: [0.25, 0.8] },
  { motif: /phare/, sorte: 'phare', teinte: 0xffdc92, rayon: 190, jour: 0.2, zone: [0, 0.34] },
  { motif: /reverbleu/, sorte: 'lampe', teinte: 0x8af4e6, rayon: 132, jour: 0, zone: [0, 0.62] },
  { motif: /loupiote/, sorte: 'lampe', teinte: 0xff8a78, rayon: 132, jour: 0, zone: [0, 0.62] },
  { motif: /lantern|lampion|lampadaire|lampa-|reverb|arbre-a-chats|cornet-de-lueur|^barque$|barque-sauciere/, sorte: 'lampe', teinte: 0xffc268, rayon: 132, jour: 0, zone: [0, 0.62] },
  { motif: /passe-plat|cloche-voyage/, sorte: 'lampe', teinte: 0xffc65e, rayon: 104, jour: 0.45, zone: [0.25, 0.8] },
  { motif: /mare-au-bazar/, sorte: 'lampe', teinte: 0xffc552, rayon: 104, jour: 0.25, zone: [0, 0.3], nombre: 2 },
  { motif: /escalier-des-patacombes/, sorte: 'lampe', teinte: 0xffcf9a, rayon: 96, jour: 0.25, zone: [0.2, 0.7], nombre: 2 },
  { motif: /neon|boite-de-nuit|porte-pyramide|enseigne/, sorte: 'neon', teinte: 0x62f4ee, rayon: 92, jour: 0.1, zone: [0, 1], froid: true },
  { motif: /etoile-filee|cristal|lueur/, sorte: 'lampe', teinte: 0xffd77c, rayon: 74, jour: 0.3, zone: [0, 1] }
];

// --- Chercher la lumière dans une image ---------------------------------------------------------------------------------------
const L = 44;
let toile: CanvasRenderingContext2D | null = null;
/** L'image réduite à 44 points de large, en couleurs de 0 à 255. */
function reduire(scene: Phaser.Scene, im: Image): { d: Uint8ClampedArray; h: number } | null {
  const source = scene.textures.exists(im.cle) ? (scene.textures.get(im.cle).getSourceImage() as CanvasImageSource) : null, h = Math.max(6, Math.round(im.h / im.w * L));
  if (!source) return null;
  toile ??= Object.assign(document.createElement('canvas'), { width: L, height: L * 4 }).getContext('2d', { willReadFrequently: true });
  if (!toile || h > L * 4) return null;
  toile.clearRect(0, 0, L, L * 4); toile.imageSmoothingQuality = 'high'; toile.drawImage(source, im.x, im.y, im.w, im.h, 0, 0, L, h);
  return { d: toile.getImageData(0, 0, L, h).data, h };
}
const connus = new Map<string, readonly (readonly [number, number])[]>();
/** Les points les plus lumineux de l'image, en parts de sa largeur et de sa hauteur. */
function briller(scene: Phaser.Scene, im: Image, f: Famille): readonly (readonly [number, number])[] {
  const deja = connus.get(im.nom); if (deja) return deja;
  const r = reduire(scene, im), points: [number, number][] = [];
  if (r) {
    const { d, h } = r, q = new Float32Array(L * h);
    for (let j = 0; j < h; j++) if ((j + 0.5) / h >= f.zone[0] && (j + 0.5) / h <= f.zone[1]) for (let i = 0; i < L; i++) {
      const o = (j * L + i) * 4, R = d[o]! / 255, G = d[o + 1]! / 255, B = d[o + 2]! / 255, l = 0.3 * R + 0.59 * G + 0.11 * B;
      if (d[o + 3]! > 150) q[j * L + i] = f.froid ? Math.min(1, Math.max(0, (Math.min(G, B) - R) * 2.2)) * l : l * l * (0.35 + 0.65 * Math.min(1, Math.max(0, (R - B) * 1.5)));
    }
    for (let n = f.nombre ?? 1; n > 0; n--) {
      let mieux = 2, X = -1, Y = 0;
      for (let j = 2; j < h - 2; j++) for (let i = 2; i < L - 2; i++) { let s = 0; for (let v = -2; v <= 2; v++) for (let u = -2; u <= 2; u++) s += q[(j + v) * L + i + u]!; if (s > mieux) { mieux = s; X = i; Y = j; } }
      if (X < 0) break;
      points.push([(X + 0.5) / L, (Y + 0.5) / h]);
      for (let j = 0; j < h; j++) for (let i = 0; i < L; i++) if (Math.hypot(i - X, j - Y) < L * 0.2) q[j * L + i] = 0;
    }
  }
  if (!points.length) points.push([0.5, f.zone[0] + (f.zone[1] - f.zone[0]) * 0.5]);
  connus.set(im.nom, points);
  return points;
}
/** La maison à toit de chaume et ses cousines : quatre fenêtres, dont on sait la place. */
const FENETRES: readonly (readonly [number, number])[] = [[0.272, 0.7], [0.735, 0.695], [0.297, 0.47], [0.737, 0.49]];
function fenetres(scene: Phaser.Scene, im: Image): readonly (readonly [number, number])[] {
  const cle = `f:${im.nom}`, deja = connus.get(cle); if (deja) return deja;
  let l: readonly (readonly [number, number])[] = [];
  if (Math.abs(im.w / im.h - 1.088) < 0.005 && im.w > 420) {
    const r = reduire(scene, im), a = (x: number) => (r ? r.d[(2 * L + Math.round(x * L)) * 4 + 3]! : 0), droite = a(0.7) > 120, gauche = a(0.3) > 120;
    if (droite !== gauche) l = droite ? FENETRES : FENETRES.map(([x, y]) => [1 - x, y] as const);
  }
  connus.set(cle, l);
  return l;
}

const place = (q: DecorPose, x: number, y: number): { x: number; y: number } => ({ x: q.x - q.piedX + (q.miroir ? 1 - x : x) * q.w, y: q.y - q.h + y * q.h });
/** Un autre décor cache-t-il ce point ? On regarde s'il y est vraiment peint. */
function cache(vue: VueCarte, q: DecorPose, x: number, y: number): boolean {
  return vue.poses.some(d => {
    if (d === q || d.prof <= q.prof) return false;
    const u = (x - d.x + d.piedX) / d.w, v = (y - d.y + d.h) / d.h;
    if (u <= 0 || u >= 1 || v <= 0 || v >= 1) return false;
    const r = reduire(vue.scene, d.image);
    return !!r && r.d[(Math.floor(v * r.h) * L + Math.floor((d.miroir ? 1 - u : u) * L)) * 4 + 3]! > 120;
  });
}
/** Toutes les lumières d'une carte. Une lampe cachée derrière un arbre n'éclaire plus que le sol, la nuit. */
export function lampesDe(vue: VueCarte): Lampe[] {
  const o: Lampe[] = [];
  vue.poses.forEach((q, i) => {
    const f = LAMPES.find(k => k.motif.test(q.id)), phase = i * 2.399;
    if (f) { const l = briller(vue.scene, q.image, f); l.forEach(([x, y], n) => { const p = place(q, x, y), c = cache(vue, q, p.x, p.y); o.push({ sorte: f.sorte, x: p.x, y: p.y, pied: q.y - 4, teinte: f.teinte, rayon: f.rayon * Math.min(1.3, Math.max(0.6, q.h / 90)) / Math.sqrt(l.length) * (c ? 0.7 : 1), lueur: c ? 0 : Math.min(30, Math.max(7, q.w * (f.sorte === 'phare' ? 0.3 : 0.26))), jour: c ? 0 : f.jour, phase: phase + n }); }); return; }
    if (/lanterne-|torche-/.test(q.id)) return;
    const l = fenetres(vue.scene, q.image);
    l.forEach(([x, y], n) => { const p = place(q, x, y); if (!cache(vue, q, p.x, p.y)) o.push({ sorte: 'fenetre', x: p.x, y: p.y, pied: q.y - q.h * 0.06, teinte: 0xffb95c, rayon: n < 2 ? 92 : 0, lueur: q.w * 0.052, jour: 0, phase: phase + n * 1.7 }); });
  });
  return o;
}

/** Où fume une image : le haut de son conduit, en parts de l'image. */
const CONDUITS: readonly { motif: RegExp; x: number; y: number }[] = [{ motif: /^four-banal$/, x: 0.49, y: 0.03 }, { motif: /^four-pain$/, x: 0.55, y: 0.03 }];
/** Toutes les cheminées qui fument : les fours, et les maisons à toit de chaume. */
export function chemineesDe(vue: VueCarte): Cheminee[] {
  const o: Cheminee[] = [];
  vue.poses.forEach((q, i) => {
    const c = CONDUITS.find(k => k.motif.test(q.image.nom)), f = c ? null : fenetres(vue.scene, q.image);
    if (!c && !f?.length) return;
    const p = place(q, c ? c.x : f![0]![0] < 0.5 ? 0.695 : 0.305, c ? c.y : 0.03);
    o.push({ x: p.x, y: p.y, taille: q.w * (c ? 0.11 : 0.075), phase: (i * 0.618) % 1 });
  });
  return o;
}

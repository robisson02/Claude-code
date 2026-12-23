// Les artisans peints : une base et des masques par vue (outils/art/heros.py), recolorés, coiffés et outillés à la demande.
// Le HTML et le jeu partagent les mêmes dessins, gardés en réserve par apparence : jamais deux fois le même calcul.
import type { Scene } from 'phaser';
import { D } from '../donnees';
import { CLASSES, type ClasseId } from '../types/commun';
import type { ApparenceObjet, DessinPnj, EmplacementObjet } from '../types/contenu';
import type { ApparenceArtisan, Artisan } from '../types/etat';
import { TAILLE_ARTISAN } from './constantes';
import type { Apparence, Vue } from './creature';
import plan from './heros.json';
import { couleur, luminance, rampe, type Couleur } from './recolore';

interface VuePeinte { r: number[]; pied: number[]; tete: number[]; main: number[]; buste: number[] }
const PLAN = plan as unknown as Record<ClasseId, { l: number; h: number; haut: number; vues: Record<string, VuePeinte> }>;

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
const images = new Map<string, Promise<HTMLImageElement | null>>(), pretes = new Map<string, HTMLImageElement>();
function image(chemin: string): Promise<HTMLImageElement | null> {
  let p = images.get(chemin);
  if (!p) images.set(chemin, (p = new Promise(fini => {
    const i = new Image();
    i.onload = () => { pretes.set(chemin, i); fini(i); };
    i.onerror = () => { console.warn(`Image absente : ${chemin}`); images.delete(chemin); fini(null); };
    i.src = `./ressources/heros/${chemin}.webp`;
  })));
  return p;
}
/** Précharge les peintures de quelques classes (environ 150 Ko chacune). */
export const chargerArtisans = async (classes: readonly ClasseId[]): Promise<void> => { await Promise.all(classes.flatMap(c => [image(c), image(`${c}-m`)])); };

// --- Couleurs ---------------------------------------------------------------------------------------------------------
type Table = Uint8ClampedArray;
/** La peau : ombres chaudes et saturées, lumières dorées, plus douces sur les peaux sombres. */
function rampePeau(c: Couleur): Table {
  const t = new Uint8ClampedArray(768), M = Math.max(...c, 1), lum = luminance(c), haut: Couleur = [255, 246 - 34 * (1 - lum), 228 - 62 * (1 - lum)];
  for (let i = 0; i < 256; i++) {
    const l = i / 127.5, o = Math.max(0, 1 - l), k = Math.min(1, Math.max(0, l - 1)) * (.34 + .34 * lum);
    for (let j = 0; j < 3; j++) { const v = M * (c[j]! / M) ** (1 + o * 1.1) * Math.min(1, l) ** .92; t[i * 3 + j] = v + (haut[j]! - v) * k; }
  }
  return t;
}

interface Teintes { peau: Table; cheveux: Table; tablier: Table; chemise: Table | null; iris: Table | null; ceinture: Table | null; sabots: Table | null }

/** Recolore sur place : chaque zone prend la rampe de sa couleur, à la clarté de la base. */
function teindre(p: Uint8ClampedArray, haut: Uint8ClampedArray, bas: Uint8ClampedArray, t: Teintes): void {
  for (let i = 0; i < p.length; i += 4) {
    if (!p[i + 3]) continue;
    const a = haut[i]!, b = haut[i + 1]!, c = haut[i + 2]!, d = t.chemise ? bas[i]! : 0, e = t.iris ? bas[i + 1]! : 0, s = a + b + c + d + e;
    if (s < 4) continue;
    const r = p[i]!, v = p[i + 1]!, u = p[i + 2]!, L = Math.max(1, (77 * r + 151 * v + 28 * u) >> 8), k = L * 3, n = s > 255 ? 1 / s : 1 / 255, reste = Math.max(0, 1 - s * n);
    let R = 0, V = 0, B = 0;
    if (a) { R += a * t.peau[k]!; V += a * t.peau[k + 1]!; B += a * t.peau[k + 2]!; }
    if (b) { R += b * t.cheveux[k]!; V += b * t.cheveux[k + 1]!; B += b * t.cheveux[k + 2]!; }
    if (c) { R += c * t.tablier[k]!; V += c * t.tablier[k + 1]!; B += c * t.tablier[k + 2]!; }
    if (d) { R += d * t.chemise![k]!; V += d * t.chemise![k + 1]!; B += d * t.chemise![k + 2]!; }
    if (e) { R += e * t.iris![k]!; V += e * t.iris![k + 1]!; B += e * t.iris![k + 2]!; }
    // la base garde de légères teintes (joues roses) : elles passent dans la couleur choisie
    p[i] = r * reste + R * n * r / L; p[i + 1] = v * reste + V * n * v / L; p[i + 2] = u * reste + B * n * u / L;
  }
}

function toile(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = Math.ceil(w); c.height = Math.ceil(h);
  return [c, c.getContext('2d', { willReadFrequently: true })!];
}

// --- Tenue ------------------------------------------------------------------------------------------------------------
const VISIBLES: readonly EmplacementObjet[] = ['toque', 'tablier', 'ceinture', 'sabots', 'outil'];
type Tenue = Partial<Record<EmplacementObjet, ApparenceObjet>>;
const TABLIERS = new Set(['tablier', 'blouse', 'tunique', 'gilet', 'veste', 'cape', 'salopette', 'plastron']);

function tenueDe(a: ArtisanVu): Tenue {
  const t: Tenue = {};
  if (a.tenue) { for (const o of a.tenue) if (TABLIERS.has(o.forme)) t.tablier = o; return t; }
  for (const e of VISIBLES) {
    const ref = a.equipement?.[e as 'toque']?.ref, def = ref && D.existe('objet', ref) ? D.objet(ref) : null;
    if (def) t[e] = def.equipement?.apparence ?? def.icone;
  }
  return t;
}

const classeSure = (c: ClasseId): ClasseId => (c in PLAN ? c : CLASSES[0]!);
const nomVue = (a: ArtisanVu, dos: boolean): string => `${a.apparence.sexe === 'f' ? 'f' : 'h'}-${dos ? 'arriere' : 'avant'}`;
/** Deux artisans de même signature ont exactement le même dessin. */
const signature = (a: ArtisanVu): string => JSON.stringify([classeSure(a.classe), a.apparence.sexe, a.apparence.peau, a.apparence.cheveux, a.apparence.yeux, a.apparence.tenue, tenueDe(a)]);

// --- Dessin -----------------------------------------------------------------------------------------------------------
function dessiner(a: ArtisanVu, dos: boolean, k: number): DessinArtisan | null {
  const classe = classeSure(a.classe), A = pretes.get(classe), M = pretes.get(`${classe}-m`), p = PLAN[classe], q = p.vues[nomVue(a, dos)];
  if (!A || !M || !q) return null;
  const [x, y, w, h] = q.r as [number, number, number, number], W = Math.round(w * k), H = Math.round(h * k), [c, g] = toile(W, H), [, m] = toile(W, H * 2), t = tenueDe(a), ap = a.apparence;
  g.imageSmoothingQuality = m.imageSmoothingQuality = 'high';
  g.drawImage(A, x, y, w, h, 0, 0, W, H);
  m.drawImage(M, x, y, w, h, 0, 0, W, H); m.drawImage(M, x, y + p.h, w, h, 0, H, W, H);
  const d = g.getImageData(0, 0, W, H), n = W * H * 4, z = m.getImageData(0, 0, W, H * 2).data;
  teindre(d.data, z.subarray(0, n), z.subarray(n), {
    peau: rampePeau(couleur(ap.peau)), cheveux: rampe(couleur(ap.cheveux)), tablier: rampe(couleur(t.tablier?.couleurs[0] ?? ap.tenue[0])),
    chemise: rampe(couleur(ap.tenue[1])), iris: rampe(couleur(ap.yeux)), ceinture: null, sabots: null
  });
  g.putImageData(d, 0, 0);
  const [bx, by, bc] = q.buste as [number, number, number], cote = bc / 100 * H;
  return { toile: c, corps: { x: 0, y: 0, w: W, h: H }, pied: { x: q.pied[0]! * k, base: q.pied[1]! * k }, buste: { x: bx / 100 * W - cote / 2, y: by / 100 * H, c: cote } };
}

const reserve = new Map<string, DessinArtisan>(), RESERVE_MAX = 48;
const cleDe = (a: ArtisanVu, dos: boolean, echelle: number): string => `${signature(a)}|${dos ? 1 : 0}|${echelle}`;
let file: Promise<unknown> = Promise.resolve();

export interface OptionsDessin { dos?: boolean; /** 1 : pleine finesse (portraits) ; 0,62 : celle du jeu. */ echelle?: number }
/** Le dessin s'il est déjà en réserve ou si ses images sont chargées, sinon null : pour afficher sans clignoter. */
export function dessinPret(a: ArtisanVu, o: OptionsDessin = {}): DessinArtisan | null {
  const dos = !!o.dos, k = o.echelle ?? 1, cle = cleDe(a, dos, k), d = reserve.get(cle) ?? dessiner(a, dos, k);
  if (!d) return null;
  reserve.delete(cle); reserve.set(cle, d);
  if (reserve.size > RESERVE_MAX) reserve.delete(reserve.keys().next().value!);
  return d;
}
/** Dessine un artisan (un seul à la fois, en rendant la main entre deux). Null si ses peintures manquent. */
export function dessinerArtisan(a: ArtisanVu, o: OptionsDessin = {}): Promise<DessinArtisan | null> {
  const suite = file.then(async () => {
    await chargerArtisans([classeSure(a.classe)]);
    if (!reserve.has(cleDe(a, !!o.dos, o.echelle ?? 1))) await new Promise(f => setTimeout(f));
    return dessinPret(a, o);
  });
  file = suite.catch(() => null);
  return suite;
}

// --- Dans le jeu ------------------------------------------------------------------------------------------------------
/** Hauteur moyenne des huit classes, dans les mesures de heros.json. */
const HAUT_MOYEN = 247, ECHELLE_JEU = .62, textures = new WeakMap<object, Map<string, Promise<Apparence | null>>>();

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
  const d = await dessinerArtisan(a, { echelle: ECHELLE_JEU }), o = await dessinerArtisan(a, { dos: true, echelle: ECHELLE_JEU });
  if (!d || !o) return null;
  // face et dos côte à côte, pieds sur la même ligne, dans une seule texture en puissances de deux (pour les réductions douces)
  const M = 2, haut = Math.max(d.corps.y + d.corps.h, o.corps.y + o.corps.h) + 2 * M, large = d.toile.width + o.toile.width + 4 * M;
  const [c, g] = toile(2 ** Math.ceil(Math.log2(large)), 2 ** Math.ceil(Math.log2(haut)));
  const vue = (e: DessinArtisan, x: number): Vue => {
    const y = haut - M - e.corps.y - e.corps.h;
    g.drawImage(e.toile, x, y);
    return { cle, x: x - M, y: 0, w: e.toile.width + 2 * M, h: haut, tl: c.width, th: c.height, piedX: e.corps.x + e.pied.x + M, base: e.pied.base };
  };
  const avant = vue(d, M), arriere = vue(o, d.toile.width + 3 * M);
  if (!scene.textures.exists(cle)) scene.textures.addCanvas(cle, c);
  return { avant, arriere, dosVers: 'NO', hauteur: TAILLE_ARTISAN * PLAN[classeSure(a.classe)].haut / HAUT_MOYEN * haut / d.corps.h };
}
/** Libère les textures des artisans, sauf ceux qu'on garde. À appeler quand plus aucun `Corps` ne s'en sert. */
export function oublierArtisans(scene: Scene, garder: readonly ArtisanVu[] = []): void {
  const deja = textures.get(scene.textures), g = new Set(garder.map(signature));
  for (const s of [...(deja?.keys() ?? [])]) if (!g.has(s)) { deja!.delete(s); if (scene.textures.exists(`artisan:${s}`)) scene.textures.remove(`artisan:${s}`); }
}

/** Un habitant au corps de classe, vu comme un artisan. */
export const artisanDePnj = (d: DessinPnj): ArtisanVu => ({
  classe: d.classe ?? CLASSES[0]!, tenue: d.tenue ?? [],
  apparence: { sexe: d.sexe ?? 'h', peau: d.peau ?? '#E3BC94', cheveux: d.cheveux ?? '#6B4A2E', yeux: '#4A3222', tenue: ['#F4EBDD', '#FFFDF8', '#FFFFFF'] }
});

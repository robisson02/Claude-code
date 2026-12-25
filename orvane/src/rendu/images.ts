// Les images peintes : où elles sont dans les atlas, et leur chargement à la demande.
import type { Scene } from 'phaser';
import plan from './atlas.json';

/** [x, y, largeur, hauteur, milieu de l'appui, largeur de l'appui], en pixels de l'atlas. */
type Place = [number, number, number, number, number, number];
interface Atlas { l: number; h: number; i: Record<string, Place> }
const ATLAS = plan as unknown as Record<string, Atlas>;

export interface Image {
  nom: string;
  /** Clé de la texture Phaser. */
  cle: string;
  x: number; y: number; w: number; h: number;
  /** Taille de la texture entière. */
  tl: number; th: number;
  /** Milieu et largeur de ce qui touche le sol. */
  piedX: number; base: number;
}

const index = new Map<string, Image>();
for (const [atlas, a] of Object.entries(ATLAS)) {
  for (const [nom, p] of Object.entries(a.i)) {
    if (!index.has(nom)) index.set(nom, { nom, cle: `atlas:${atlas}`, x: p[0], y: p[1], w: p[2], h: p[3], tl: a.l, th: a.h, piedX: p[4], base: p[5] });
  }
}

export const image = (nom: string): Image | undefined => index.get(nom);
export const atlasDe = (nom: string): string | undefined => index.get(nom)?.cle.slice(6);
export const atlasExiste = (atlas: string): boolean => atlas in ATLAS;
export const imagesDe = (atlas: string): string[] => Object.keys(ATLAS[atlas]?.i ?? {});

const RACINE = './ressources/';
const enCours = new Map<string, Promise<boolean>>();

// Les grandes images d'un pays (décors, créatures, matières du sol) pèsent une vingtaine de mégaoctets : on ne garde que celles des deux derniers pays.
const servi = new Map<string, number>();
let pays = 0;
const noter = (cle: string): void => { servi.set(cle, pays); };
/** On entre dans un autre pays : ce qu'il demande est noté à son tour. */
export const changerDePays = (): void => { pays++; };
/** Le pays d'avant reste prêt, car on revient souvent sur ses pas ; les plus anciens rendent leur mémoire au téléphone. À appeler une fois la nouvelle carte chargée. Rend les images oubliées. */
export function oublierImages(scene: Scene): string[] {
  const vieux = [...servi].filter(([cle, quand]) => pays - quand >= 2 && !enCours.has(cle)).map(([cle]) => cle);
  for (const cle of vieux) { servi.delete(cle); if (scene.textures.exists(cle)) scene.textures.remove(cle); }
  return vieux;
}

/** Charge une image isolée ; faux si elle manque (le jeu continue sans elle). */
export function chargerImage(scene: Scene, cle: string, chemin: string): Promise<boolean> {
  if (scene.textures.exists(cle)) return Promise.resolve(true);
  const deja = enCours.get(cle);
  if (deja) return deja;
  const p = new Promise<boolean>(fini => {
    const img = new Image_();
    img.decoding = 'async';
    img.onload = () => {
      const poser = () => { if (!scene.textures.exists(cle)) scene.textures.addImage(cle, img); fini(true); };
      img.decode ? img.decode().then(poser, poser) : poser();
    };
    img.onerror = () => { console.warn(`Image absente : ${chemin}`); fini(false); };
    img.src = RACINE + chemin;
  }).finally(() => enCours.delete(cle));
  enCours.set(cle, p);
  return p;
}
const Image_ = globalThis.Image as unknown as new () => HTMLImageElement;

/** Charge des atlas entiers et y découpe leurs images (frames Phaser du même nom). */
export async function chargerAtlas(scene: Scene, noms: readonly string[]): Promise<void> {
  await Promise.all(noms.filter(atlasExiste).map(async nom => {
    const cle = `atlas:${nom}`, neuf = !scene.textures.exists(cle);
    if (/^([cd]|curiosites)-/.test(nom)) noter(cle);
    if (!await chargerImage(scene, cle, `atlas/${nom}.webp`) || !neuf) return;
    const t = scene.textures.get(cle);
    for (const [n, p] of Object.entries(ATLAS[nom]!.i)) if (!t.has(n)) t.add(n, 0, p[0], p[1], p[2], p[3]);
  }));
}

export const chargerSols = (scene: Scene, ids: readonly string[]): Promise<boolean[]> =>
  Promise.all([...new Set(ids)].map(id => { noter(`sol:${id}`); return chargerImage(scene, `sol:${id}`, `sols/${id}.webp`); }));

// Les matières de sol : quelle texture peinte, à quelle échelle, avec quelle teinte. Les identifiants viennent des biomes.
import liste from './matieres.json';

export interface Matiere {
  id: string;
  /** public/ressources/sols/<texture>.webp, répétable, 512 × 512. */
  texture: string;
  /** Côté de la texture, en cases. */
  periode: number;
  /** Alignée sur les cases (pavés, planches) plutôt que tournée vers l'écran (herbe, terre). */
  droite: boolean;
  /** Un carreau par case : chaque case reçoit sa propre nuance. */
  aligne: boolean;
  teinte: [number, number, number];
  /** Irrégularité du bord quand elle en recouvre une autre (0 à 1). */
  bord: number;
  /** Part de ses creux et bosses dans le fondu (0 à 1). */
  grain: number;
  /** Un liquide qui n'a pas la couleur de l'eau : celle de ses reflets, celle de ses creux, et la force des deux (0 à 1). */
  liquide?: { reflet: string; creux: string; force: number };
  /** Un plancher : au-dessus du vide ou de l'eau, il tient sur des pilotis. */
  pilotis?: boolean;
}
/** `joint`, `degrade` et `grains` ne servent qu'à l'atelier (outils/art/sols.py). */
type Fiche = { texture?: string; periode?: number; droite?: boolean; aligne?: boolean; joint?: number[]; degrade?: string[]; grains?: number; teinte?: string; bord?: number; grain?: number; liquide?: Matiere['liquide']; pilotis?: boolean };
const FICHES = liste as Record<string, Fiche>;

// Une matière inconnue se rapproche d'une connue par son nom.
const MOTS: readonly [RegExp, string][] = [
  [/eau|mer|lac|riviere|vague|lait|bassin/, 'eau'], [/neige|farine|sucre/, 'neige'], [/glace|givre/, 'glace'], [/planche|bois|ponton/, 'planches'],
  [/tapis/, 'massif-centrale-tapis-roulant'], [/pave/, 'paves'], [/dalle|carrelage/, 'dalles'], [/tomette/, 'tomettes'], [/brique/, 'briques'], [/ardoise/, 'ardoise'], [/beton|bitume|asphalte|goudron/, 'beton'],
  [/acier|metal|tole/, 'acier'], [/sable|dune|plage/, 'sable'], [/vase|boue|tourbe|marais/, 'boue'], [/mousse/, 'mousse'], [/feuille|sous-bois/, 'feuilles'],
  [/paille|foin|chaume/, 'paille'], [/creme|mousse-lait|meringue/, 'creme'], [/roche|pierre|craie|calcaire|craquel/, 'craquele'], [/terre|chemin|labour/, 'terre'], [/herbe|pre|lande|steppe|prairie/, 'herbe']
];

const cache = new Map<string, Matiere>();
export function matiere(id: string): Matiere {
  let m = cache.get(id);
  if (m) return m;
  const proche = MOTS.find(([r]) => r.test(id))?.[1] ?? 'terre';
  const f: Fiche = FICHES[id] ?? FICHES[proche] ?? {}, base: Fiche = f.texture && FICHES[f.texture] ? FICHES[f.texture]! : {};
  const h = parseInt((f.teinte ?? '#ffffff').slice(1), 16);
  m = {
    id, texture: base.texture ?? f.texture ?? (FICHES[id] ? id : proche), periode: f.periode ?? base.periode ?? 6, droite: f.droite ?? base.droite ?? false, aligne: f.aligne ?? base.aligne ?? false,
    teinte: [((h >> 16) & 255) / 255, ((h >> 8) & 255) / 255, (h & 255) / 255], bord: f.bord ?? base.bord ?? 0.5, grain: f.grain ?? base.grain ?? 0.5, liquide: f.liquide ?? base.liquide, pilotis: f.pilotis ?? base.pilotis
  };
  cache.set(id, m);
  return m;
}

// Les montures et les mascottes : leur taille, où l'on s'assied, ce qui passe devant les jambes. Sans Phaser : ces mesures servent aussi aux essais.
import type { Direction } from '../types/commun';

type Point = readonly [number, number];
/** Une selle, en parts de l'image (0,0 en haut à gauche). */
export interface Selle {
  /** Où posent les hanches. */
  x: number; y: number;
  /** Ce qui passe devant qui la monte : tout ce qui est plus bas que cette ligne brisée ([abscisse, hauteur], de gauche à droite). À la hauteur 1, rien : les jambes pendent par-dessus la selle. */
  ligne: readonly Point[];
}
export interface Monture { /** Hauteur dans le monde (un artisan : 84 environ). */ hauteur: number; selle: Selle; vif?: number; /** Ne touche pas le sol. */ flotte?: number; /** Des roues : elle tressaute au lieu de marcher. */ roule?: boolean }

export const MONTURES: Readonly<Record<string, Monture>> = {
  // Assis sur la couverture, derrière le cou
  'cerf-ise': { hauteur: 106, selle: { x: 0.62, y: 0.44, ligne: [[0, 0.27], [0.36, 0.3], [0.45, 0.45], [0.47, 1], [1, 1]] } },
  // Entre les deux ailes : celle de devant cache les jambes
  'veau-l-au-vent': { hauteur: 90, selle: { x: 0.53, y: 0.45, ligne: [[0, 0.1], [0.3, 0.12], [0.42, 0.36], [0.5, 0.4], [0.58, 0.36], [0.64, 0.2], [0.78, 0.1], [1, 0.02]] } },
  'bouquetin-garni': { hauteur: 100, selle: { x: 0.62, y: 0.42, ligne: [[0, 0.3], [0.36, 0.3], [0.47, 0.41], [0.49, 1], [1, 1]] } },
  'clou-de-girafe': { hauteur: 132, selle: { x: 0.75, y: 0.57, ligne: [[0, 0], [0.4, 0.02], [0.47, 0.25], [0.61, 0.52], [0.64, 1], [1, 1]] }, vif: 0.85 },
  'taco-tacot': { hauteur: 70, selle: { x: 0.57, y: 0.13, ligne: [[0, 1], [1, 1]] }, roule: true, vif: 1.2 },
  'hippo-campagne': { hauteur: 104, selle: { x: 0.72, y: 0.45, ligne: [[0, 0.05], [0.4, 0.05], [0.55, 0.2], [0.6, 0.42], [0.62, 1], [1, 1]] }, flotte: 9 },
  yackourt: { hauteur: 78, selle: { x: 0.75, y: 0.18, ligne: [[0, 0], [0.5, 0.02], [0.52, 1], [1, 1]] }, vif: 0.75 },
  tubermule: { hauteur: 96, selle: { x: 0.66, y: 0.38, ligne: [[0, 0], [0.5, 0], [0.505, 0.44], [0.53, 1], [1, 1]] } },
  'charolais-a-voile': { hauteur: 114, selle: { x: 0.6, y: 0.57, ligne: [[0, 0.24], [0.48, 0.3], [0.485, 0.5], [0.5, 1], [1, 1]] }, vif: 0.9 },
  // Dans la pelle, entre les brancards : celui de droite passe devant
  'bon-petit-diable': { hauteur: 96, selle: { x: 0.36, y: 0.71, ligne: [[0, 0.66], [0.09, 0.65], [0.47, 0.72], [0.545, 0.69], [0.61, 0.2], [0.66, 0.08], [0.74, 0], [1, 0]] }, roule: true, vif: 1.15 },
  // Celles de l'Éleveur
  'ane-anis': { hauteur: 90, selle: { x: 0.66, y: 0.38, ligne: [[0, 0], [0.5, 0], [0.505, 0.44], [0.53, 1], [1, 1]] } },
  'cheval-de-trevise': { hauteur: 108, selle: { x: 0.6, y: 0.4, ligne: [[0, 0], [0.4, 0.04], [0.47, 0.36], [0.49, 1], [1, 1]] } },
  // Entre les deux bosses
  chamoka: { hauteur: 102, selle: { x: 0.7, y: 0.3, ligne: [[0, 0], [0.6, 0.02], [0.66, 0.24], [0.68, 1], [1, 1]] }, vif: 0.85 },
  // À califourchon sur la coquille
  'escargot-de-bourgogne': { hauteur: 76, selle: { x: 0.6, y: 0.06, ligne: [[0, 0], [0.26, 0], [0.3, 1], [1, 1]] }, vif: 0.8 },
  'elephant-de-porcelaine': { hauteur: 100, selle: { x: 0.56, y: 0.12, ligne: [[0, 0], [0.4, 0], [0.45, 0.2], [0.47, 1], [1, 1]] }, vif: 0.8 },
  cygnature: { hauteur: 104, selle: { x: 0.52, y: 0.5, ligne: [[0, 0], [0.34, 0.05], [0.38, 0.5], [0.5, 0.5], [0.6, 0.46], [0.7, 0.32], [1, 0.1]] } },
  // Chez Ella Trouvé : derrière la crête, les mollets sur les flancs
  'groin-de-folie': { hauteur: 92, selle: { x: 0.64, y: 0.36, ligne: [[0, 0], [0.5, 0], [0.56, 0.24], [0.58, 0.42], [0.6, 1], [1, 1]] }, vif: 1.15 }
};
/** Une monture qu'on ne connaît pas encore : une bête ordinaire, sellée au milieu du dos. */
export const MONTURE_ORDINAIRE: Monture = { hauteur: 96, selle: { x: 0.64, y: 0.42, ligne: [[0, 0.2], [0.4, 0.3], [0.45, 1], [1, 1]] } };

/** La barque-saucière : sur l'eau, chacun a la sienne, et les montures restent à quai. Le bord le plus proche de nous passe devant les jambes. */
export const NEF = {
  dessin: 'sauciere', hauteur: 80, vogue: 0.384,
  selle: { x: 0.5, y: 0.47, ligne: [[0, 0.5], [0.19, 0.52], [0.34, 0.58], [0.46, 0.605], [0.56, 0.59], [0.64, 0.55], [0.7, 0.485], [0.745, 0.4], [0.77, 0.28], [1, 0.08]] }
} as const satisfies { dessin: string; vogue: number } & Monture;

/** Hauteur de la ligne d'une selle à cette abscisse. */
export function hauteurLigne(l: readonly Point[], x: number): number {
  let i = 1; while (i < l.length - 1 && l[i]![0] < x) i++;
  const [x0, y0] = l[i - 1]!, [x1, y1] = l[i]!;
  return y0 + (y1 - y0) * Math.max(0, Math.min(1, (x - x0) / (x1 - x0 || 1)));
}

/** Hauteur de chaque mascotte dans le monde. */
export const MASCOTTES: Readonly<Record<string, number>> = {
  'poussin-d-etoile': 34, 'chaton-gateau': 40, 'agneau-pascal': 43, 'cocotte-en-fonte': 41, 'petit-morse-ceau': 38, fennectar: 44, 'lapain-nain': 43, 'oeuf-a-la-coq': 40, 'rouge-gorge-des-gorges': 36, 'chou-cas': 43,
  'patou-petit': 42, 'blanc-bec': 40, 'ra-thon-laveur': 38, 'phoque-accia': 31, 'penny-cilline': 38, 'chat-riot': 44, salamande: 32,
  'poussin-sable': 33, 'chat-colat': 40, souricotta: 37, 'lapain-d-epices': 43, 'chou-ette': 41, 'geai-nievre': 42, labradore: 43, 'porc-epice': 32, salamenthe: 32, 'fin-limonier': 42, 'merle-ingue': 36, 'fennec-plus-ultra': 45
};
export const TAILLE_MASCOTTE = 38;

/** Une bête n'est peinte que de face : qui la monte regarde du même côté qu'elle. */
export const deFace = (d: Direction): Direction => (d === 'NO' ? 'SO' : d === 'NE' ? 'SE' : d);

const AVANT: Record<Direction, readonly [number, number]> = { SE: [1, 0], NO: [-1, 0], SO: [0, 1], NE: [0, -1] };
/** Les places d'une mascotte autour de son artisan, en cases, de la meilleure à la moins bonne : au pied, du côté où on la voit ; de l'autre côté ; derrière ; tout contre. */
export function placesAuPied(d: Direction, ecart = 1): [number, number][] {
  const [x, y] = AVANT[d], cotes = [[-y, x], [y, -x]].map(([a, b]): [number, number] => [-0.42 * x + 0.62 * a! * ecart, -0.42 * y + 0.62 * b! * ecart]);
  // À l'écran, l'abscisse est x - y : on préfère la place qui s'écarte le plus de l'artisan, l'autre est cachée par lui
  cotes.sort((p, q) => Math.abs(q[0] - q[1]) - Math.abs(p[0] - p[1]));
  return [...cotes, [-0.8 * x * ecart, -0.8 * y * ecart], [cotes[0]![0] * 0.5, cotes[0]![1] * 0.5]];
}

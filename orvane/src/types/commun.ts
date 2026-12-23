// Types communs à tout le jeu.

/** Éléments de dégâts : Flambée, Eaudace, Terroir, Soufflé, Éclair. */
export type Element = 'F' | 'E' | 'T' | 'S' | 'C';
/** Un sort peut aussi être neutre (N) : il ne fait alors jamais de dégâts. */
export type ElementSort = Element | 'N';

export const ELEMENTS: readonly Element[] = ['F', 'E', 'T', 'S', 'C'];

export type ClasseId =
  | 'levainqueur' | 'patissorcier' | 'bouchevalier' | 'pateladin'
  | 'fromagicien' | 'merlanceur' | 'traitreur' | 'legumancien';

export const CLASSES: readonly ClasseId[] = [
  'levainqueur', 'patissorcier', 'bouchevalier', 'pateladin', 'fromagicien', 'merlanceur', 'traitreur', 'legumancien'
];

export type Sexe = 'h' | 'f';

/** Une case de la grille : [x, y] ; x croît vers le bas à droite de l'écran, y vers le bas à gauche (vue 3/4). */
export type Case = [number, number];

/** Les quatre directions de la grille, nommées comme on les voit à l'écran :
 *  +x va en bas à droite (SE), +y en bas à gauche (SO), −x en haut à gauche (NO), −y en haut à droite (NE). */
export type Direction = 'NE' | 'SE' | 'SO' | 'NO';

/** Bords d'une carte. Une carte est un rectangle d'écran vu de trois quarts : N = haut de l'écran, E = droite,
 *  S = bas, O = gauche. Le bord N mène à la carte du nord (y monde − 1), E à l'est (x monde + 1), etc. */
export type Bord = 'N' | 'E' | 'S' | 'O';

/** Fourchette [min, max] incluse. */
export type Plage = [number, number];

/** Générateur aléatoire reproductible (voir src/noyau/alea.ts). */
export interface Alea {
  /** Nombre dans [0, 1[. */
  suivant(): number;
  /** Entier dans [min, max] inclus. */
  entier(min: number, max: number): number;
  /** Un élément au hasard, ou undefined si la liste est vide. */
  choix<T>(liste: readonly T[]): T | undefined;
  /** Vrai avec la probabilité p (0 à 1). */
  chance(p: number): boolean;
  /** Copie mélangée. */
  melange<T>(liste: readonly T[]): T[];
  /** Choix pondéré : poids > 0. */
  pondere<T>(liste: readonly { poids: number; valeur: T }[]): T | undefined;
}

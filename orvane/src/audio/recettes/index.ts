// Toutes les recettes de bruitages, une par nom du manifeste (vérifié à la compilation).
import type { Atelier } from '../atelier';
import type { EFFETS, Famille, NomEffet } from '../manifeste';
import { ARTISANAT } from './artisanat';
import { BOSS } from './boss';
import { COMBAT } from './combat';
import { EXPLORATION } from './exploration';
import { INTERFACE } from './interface';
import { JINGLES } from './jingles';

export interface Recette {
  /** Durée du rendu, avant la coupe (secondes). */
  d: number;
  stereo?: true;
  /** `variante` : 0 à n − 1, pour les sons qui ont plusieurs versions. */
  faire(a: Atelier, variante: number): void;
}
type DeFamille<F extends Famille> = { [N in NomEffet]: (typeof EFFETS)[N]['famille'] extends F ? N : never }[NomEffet];
export type Recettes<F extends Famille> = Record<DeFamille<F>, Recette>;

export const RECETTES: Record<NomEffet, Recette> = { ...INTERFACE, ...EXPLORATION, ...COMBAT, ...JINGLES, ...ARTISANAT, ...BOSS };

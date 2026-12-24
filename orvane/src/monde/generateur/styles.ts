// Les réglages de chaque style de pays (BiomeDef.style) : quel squelette, quelles masses, combien d'air.
import type { Plage } from '../../types/commun';
import type { Genre } from './catalogue';

export type Squelette = 'nature' | 'ville' | 'iles' | 'caverne' | 'canaux' | 'hall';

export interface ReglageStyle {
  squelette: Squelette;
  /** Rayon de la clairière principale, et des clairières secondaires. */
  clairiere: Plage;
  /** Demi-largeur des chemins. */
  chemin: number;
  /** Force du dessin des chemins, 0 (à peine tracés) à 1. */
  trace: number;
  /** Épaisseur des masses du bord : dans les coins légers, dans les coins lourds. */
  cadre: Plage;
  /** Genres préférés pour remplir les masses. */
  masses: readonly Genre[];
  /** Part de grands sujets (4 cases) dans les masses. */
  grands: number;
  /** Bosquets isolés dans les espaces ouverts. */
  grappes: Plage;
  /** Obstacles de la clairière. */
  abris: Plage;
  /** Densité des petits décors. */
  ambiance: number;
  /** Taches de la matière secondaire : part de la carte, taille. */
  taches: number;
  tailleTaches: number;
  /** Matière secondaire sous les masses. */
  sousMasse: number;
  /** Relief : les bords fermés tombent dans le vide, montent en paroi… */
  bordFerme: 'masse' | 'vide' | 'eau' | 'paroi';
  sombre?: boolean;
  /** La rivière coule entre deux berges franches (canal, canyon) et se passe sur un pont. */
  bergesFranches?: boolean;
  /** Toute l'eau du pays se traverse en barque. */
  navigable?: boolean;
  /** Traits que le style ajoute de lui-même, avec leur probabilité. */
  habitudes: readonly [string, number][];
}

const nature: ReglageStyle = {
  squelette: 'nature', clairiere: [7.2, 8.6], chemin: 1.7, trace: 0.95, cadre: [1.5, 9], masses: ['arbre', 'roche', 'meule', 'haie'], grands: 0.5,
  grappes: [1, 2], abris: [4, 6], ambiance: 1, taches: 0.3, tailleTaches: 8, sousMasse: 0.9, bordFerme: 'masse', habitudes: []
};
const avec = (o: Partial<ReglageStyle>): ReglageStyle => ({ ...nature, ...o });

export const STYLES: Record<string, ReglageStyle> = {
  champs: avec({ cadre: [-1, 6.5], grappes: [0, 1], abris: [4, 5], taches: 0.22, habitudes: [['champs', 0.7]] }),
  ville: avec({ squelette: 'ville', clairiere: [7, 8.5], chemin: 1.35, trace: 1, abris: [4, 6], ambiance: 0.5, taches: 0.2, bergesFranches: true }),
  cote: avec({ cadre: [-1.5, 5.5], masses: ['roche', 'arbre', 'haie'], bordFerme: 'eau', taches: 0.25, habitudes: [['rochers', 0.4]] }),
  desert: avec({ cadre: [-2.6, 4.6], masses: ['roche', 'meule', 'colonne'], grands: 0.4, grappes: [1, 2], trace: 0.55, ambiance: 0.55, taches: 0.45, tailleTaches: 11, sousMasse: 0.6 }),
  plateau: avec({ cadre: [-2, 5], masses: ['roche', 'arbre', 'mur'], bordFerme: 'vide', ambiance: 0.9, habitudes: [['mur', 0.35]] }),
  landes: avec({ cadre: [-2, 5], masses: ['roche', 'arbre', 'haie'], grappes: [2, 3], trace: 0.7, ambiance: 1.3, taches: 0.45 }),
  foret: avec({ clairiere: [6.8, 8], cadre: [3.5, 10], masses: ['arbre'], grands: 0.62, grappes: [1, 2], abris: [4, 6], ambiance: 1.25, taches: 0.3, sousMasse: 1 }),
  lac: avec({ cadre: [-1, 6], masses: ['arbre', 'roche', 'meule'], bordFerme: 'eau', ambiance: 1, habitudes: [['lac', 0.9]] }),
  montagne: avec({ cadre: [-0.5, 6.5], masses: ['roche', 'arbre'], bordFerme: 'vide' }),
  canyon: avec({ cadre: [-0.5, 4], masses: ['roche', 'arbre'], bordFerme: 'paroi', ambiance: 0.7, bergesFranches: true }),
  savane: avec({ clairiere: [8, 9.5], cadre: [-3, 3.6], masses: ['arbre'], grands: 1, grappes: [0, 1], abris: [3, 5], trace: 0.6, ambiance: 1.5, taches: 0.4 }),
  marais: avec({ squelette: 'canaux', cadre: [0.5, 4], grappes: [0, 1], ambiance: 1.2, bergesFranches: true, taches: 0.2 }),
  neige: avec({ cadre: [0, 7.5], masses: ['arbre', 'roche'], bordFerme: 'vide', ambiance: 0.8, taches: 0.35, tailleTaches: 10, habitudes: [['lac', 0.3]] }),
  route: avec({ cadre: [-1.5, 5], masses: ['arbre', 'haie', 'roche'], grappes: [1, 1], ambiance: 0.9 }),
  archipel: avec({ squelette: 'iles', clairiere: [8, 9.2], cadre: [0, 3], grappes: [0, 1], bordFerme: 'eau', ambiance: 0.9 }),
  mer: avec({ squelette: 'iles', clairiere: [8.4, 9.6], cadre: [0, 2.2], masses: ['roche'], grappes: [0, 1], abris: [3, 5], bordFerme: 'eau', ambiance: 0.6, taches: 0, navigable: true }),
  abysses: avec({ cadre: [1, 8], masses: ['arbre', 'roche'], bordFerme: 'vide', trace: 0.4, ambiance: 1.3, taches: 0.45, tailleTaches: 6, sombre: true }),
  mangrove: avec({ squelette: 'iles', clairiere: [7.4, 8.6], chemin: 2.4, cadre: [0, 3], masses: ['arbre'], bordFerme: 'eau', ambiance: 1.1 }),
  steppe: avec({ clairiere: [8.5, 10], cadre: [-3, 3], masses: ['roche', 'haie', 'meule'], grappes: [1, 2], abris: [3, 5], trace: 0.6, ambiance: 1.6, taches: 0.5, tailleTaches: 9 }),
  baie: avec({ cadre: [-2, 4], masses: ['roche', 'meule', 'arbre'], bordFerme: 'eau', grappes: [1, 1], ambiance: 0.8, taches: 0.45 }),
  caves: avec({ squelette: 'caverne', clairiere: [7, 8.4], chemin: 2.3, cadre: [0, 0], ambiance: 0.6, taches: 0.35, sombre: true }),
  catacombes: avec({ squelette: 'caverne', clairiere: [6.5, 7.5], chemin: 2, cadre: [0, 0], ambiance: 0.4, taches: 0.25, sombre: true, habitudes: [['cimetiere', 0.5]] }),
  falaises: avec({ bergesFranches: true, cadre: [-2, 5], masses: ['roche', 'haie', 'arbre'], bordFerme: 'vide', ambiance: 1.1 }),
  friches: avec({ cadre: [-1, 5], masses: ['caisse', 'mur', 'roche', 'arbre'], grands: 0.3, trace: 1, ambiance: 1.2, taches: 0.4, tailleTaches: 6 }),
  beton: avec({ cadre: [-1.5, 4], masses: ['caisse', 'roche', 'mur'], grands: 0.3, trace: 1, ambiance: 0.5, taches: 0.3 }),
  fournil: avec({ squelette: 'hall', clairiere: [7.5, 8.5], chemin: 2.2, cadre: [0, 0], ambiance: 0.4, taches: 0.3, sombre: true }),
  ile: avec({ squelette: 'iles', clairiere: [9, 10.5], cadre: [0, 2], grappes: [0, 1], abris: [4, 5], bordFerme: 'vide', ambiance: 0.7 })
};

export const styleDe = (nom: string): ReglageStyle => STYLES[nom] ?? nature;

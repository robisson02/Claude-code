// L'Arrière-boutique : la même pièce partout, habillée comme le pays que l'on choisit. Elle n'est sur aucune carte du monde : on y entre de n'importe où.
import type { Case } from '../types/commun';
import type { CarteDef, PassageDef, ZoneDef } from '../types/contenu';

const PREFIXE = 'chez-soi.';
export const estChezSoi = (carte: string): boolean => carte.startsWith(PREFIXE);
export const pieceDe = (pays: string): string => PREFIXE + pays;
/** Le pays dont la pièce porte les couleurs. */
export const paysDeLaPiece = (carte: string): string => carte.slice(PREFIXE.length);

/** Les cases de la pièce qui comptent, dans le repère du plan : x le long du mur de droite, y le long du mur de gauche. */
export const PIECE = {
  /** Cases de sol le long de chaque mur du fond. */
  large: 12, long: 11,
  porte: [0, 9] as Case, four: [5, 2] as Case, etabli: [7, 1] as Case, coffre: [10, 1] as Case, vitrine: [1, 1] as Case, pinceaux: [1, 5] as Case,
  /** Où se tiennent les artisans qui ne sont pas de la brigade. */
  amis: [[2, 7], [9, 3], [11, 6], [6, 10]] as Case[]
};
//  #  mur    p  planches    t  tapis    F  four (2 × 2)    E  établi    C  garde-manger    D  la porte    V  la vitrine    O  les pots de peinture    B  banc    L  lanterne    S  sacs    T  tonneau
const PLAN: readonly string[] = [
  '##############',
  '#VppFFpEppCpL#',
  '#pppFFppppppp#',
  '#pppppppppppp#',
  '#ppptttttttpp#',
  '#Opptttttttpp#',
  '#ppptttttttpp#',
  '#ppptttttttpp#',
  '#pppppppppppp#',
  'Dpppppppppppp#',
  '#pppppppppppB#',
  '#LppppppSTppp#',
  '##############'
];

export const chezSoiDe = (z: ZoneDef): CarteDef => ({
  id: pieceDe(z.id), nom: 'L’Arrière-boutique', pos: null, role: 'interieur', traits: [], plan: [...PLAN],
  legende: {
    p: ':planches', t: `:${z.biome.sols.chemin ?? z.biome.sols.secondaires[0] ?? z.biome.sols.base}`, F: 'four-banal:planches', E: 'etabli:planches', C: 'coffre:planches', D: 'porte-salle:planches',
    V: 'colonne:planches', O: 'tonneau:planches', B: 'banc:planches', L: 'lanterne:planches', S: 'sacs:planches', T: 'tonneau:planches'
  }
});
/** Sa porte, et son four. La porte rend à l'endroit d'où l'on vient : `vers` n'est là que pour le contrat (voir systeme/chez-soi.ts). */
export const passagesChezSoi = (carte: string, village: string): PassageDef[] => [
  { id: `${carte}.sortie`, moyen: 'porte', carte, case: [...PIECE.porte], vers: village, texte: 'Ressortir', sensUnique: true },
  { id: `${carte}.four`, moyen: 'four-banal', carte, case: [...PIECE.four], vers: carte, texte: 'Le Four de la boutique' }
];

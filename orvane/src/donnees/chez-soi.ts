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
  porte: [0, 9] as Case, four: [5, 2] as Case,
  /** Là où l'on expose la dernière curiosité trouvée. */
  vitrine: [12, 5] as Case,
  /** Le tapis : sa première case, et combien il en couvre de chaque côté. */
  tapis: { case: [4, 4] as Case, long: 6, large: 4 },
  /** Où se tiennent les artisans qui ne sont pas de la brigade. */
  amis: [[3, 3], [9, 3], [10, 7], [6, 10]] as Case[]
};
//  #  mur    p  planches    F  four (2 × 2)    E  établi    C  garde-manger    D  la porte    O  de quoi repeindre    M  le lit de salade (2 × 2)    L  lanterne    S  sacs    T  tonneau
const PLAN: readonly string[] = [
  '##############',
  '#pppFFpEppCpL#',
  '#pppFFppppppp#',
  '#pppppppppppp#',
  '#pppppppppppp#',
  '#Oppppppppppp#',
  '#pppppppppppp#',
  '#pppppppppppp#',
  '#pppppppppppp#',
  'Dpppppppppppp#',
  '#ppppppppppMM#',
  '#pppppppSTLMM#',
  '##############'
];

export const chezSoiDe = (z: ZoneDef): CarteDef => ({
  id: pieceDe(z.id), nom: 'L’Arrière-boutique', pos: null, role: 'interieur', traits: [], plan: [...PLAN],
  legende: {
    p: ':planches', F: 'four-banal:planches', E: 'etabli:planches', C: 'coffre:planches', D: 'porte-salle:planches',
    O: 'pots-de-peinture:planches', M: 'lit-de-salade:planches', L: 'lanterne:planches', S: 'sacs:planches', T: 'tonneau:planches'
  }
});
/** Sa porte, et son four. La porte rend à l'endroit d'où l'on vient : `vers` n'est là que pour le contrat (voir systeme/chez-soi.ts). */
export const passagesChezSoi = (carte: string, village: string): PassageDef[] => [
  { id: `${carte}.sortie`, moyen: 'porte', carte, case: [...PIECE.porte], vers: village, texte: 'Ressortir', sensUnique: true },
  { id: `${carte}.four`, moyen: 'four-banal', carte, case: [...PIECE.four], vers: carte, texte: 'Le Four de la boutique' }
];

// Où se joue un match du Concours : là où l'on se trouve, sauf si l'endroit ne s'y prête pas.
import { estChezSoi } from '../donnees/chez-soi';
import { monde } from '../monde';
import type { CarteJouable } from '../types/api';
import type { Case } from '../types/commun';

/** Là où se jouent les matchs que l'on ne peut pas jouer sur place. */
const ARENE = 'grand-etal.arene';
/** Le terrain, l'endroit où l'on se fait face, et ce qu'on dit quand il a fallu en changer. */
export function placeDuMatch(position: { carte: string; case: Case }): { carte: CarteJouable; autour: Case; ailleurs?: string } {
  const ici = monde.carte(position.carte), chezSoi = estChezSoi(ici.id);
  if (!ici.flot && !chezSoi) return { carte: ici, autour: position.case };
  const carte = monde.carte(ARENE);
  return { carte, autour: carte.depart, ailleurs: `${chezSoi ? 'On casserait la vaisselle' : 'Personne ne se bat en barque'} : le match se joue à l’arène de Grand-Étal.` };
}

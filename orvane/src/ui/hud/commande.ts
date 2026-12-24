// La Commande que le combat retiendra si l'on envoie maintenant. Sans écran : comparée au moteur dans tests/ui.
import type { EtatCombat } from '../../combat/types';

/** Sans choix ni refus du joueur, le moteur prend la première proposée : la mise en place la montre donc déjà prise. */
export const commandePrise = (k: EtatCombat['commande']): string | null => (k ? k.choisie ?? (k.refusee ? null : k.proposees[0] ?? null) : null);

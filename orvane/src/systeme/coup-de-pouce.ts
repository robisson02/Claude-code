// Le coup de pouce : un donjon, un boss ou un maître qui vient de nous battre revient un peu moins fort. L'histoire passe par eux :
// personne ne doit y rester coincé. Il s'éteint dans les Réglages, et ne joue pas au Service du soir, fait pour ceux qui cherchent plus dur.
import type { ContexteCombat } from '../types/api';
import type { Compte } from '../types/etat';
import { COUP_DE_POUCE } from './constantes';
import { borner, entier } from './outils';

/** Ce que l'on affronte, si c'est un passage de l'histoire : une salle de donjon, un boss, un maître. */
function cle(c: Pick<ContexteCombat, 'donjon' | 'special' | 'groupe' | 'boss'>): string | null {
  if (c.special === 'duel') return c.groupe ? `echecs:duel/${c.groupe}` : null;
  if (c.special || c.donjon?.difficulte) return null;
  return c.donjon ? `echecs:${c.donjon.id}/${c.donjon.salle}` : c.boss ? `echecs:${c.boss}` : null;
}
const perdus = (compte: Compte, k: string | null): number => (k ? borner(entier(compte.compteurs[k] ?? 0, 0), 0, COUP_DE_POUCE.max) : 0);

/** De combien l'adversaire s'est affaibli, en %. */
export const coupDePouce = (compte: Compte, c: Parameters<typeof cle>[0]): number => (compte.options.coupDePouce ? perdus(compte, cle(c)) * COUP_DE_POUCE.pct : 0);
/** Les Victuailles et les coups de l'adversaire, une fois le coup de pouce compté. À étaler dans OptionsCombat.options, après la difficulté choisie. */
export function avecCoupDePouce(compte: Compte, c: Parameters<typeof cle>[0], base: { echelleVictuailles?: number; echelleDegats?: number } = {}): { echelleVictuailles: number; echelleDegats: number } {
  const k = 1 - coupDePouce(compte, c) / 100;
  return { echelleVictuailles: (base.echelleVictuailles ?? 1) * k, echelleDegats: (base.echelleDegats ?? 1) * k };
}
/** Un combat vient de finir : perdu, l'adversaire en garde des traces ; gagné, on repart à zéro. */
export function noterEssai(compte: Compte, c: ContexteCombat, victoire: boolean): void {
  const k = cle(c);
  if (!k) return;
  if (victoire) delete compte.compteurs[k]; else compte.compteurs[k] = Math.min(COUP_DE_POUCE.max, perdus(compte, k) + 1);
}

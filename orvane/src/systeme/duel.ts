// Le duel : un artisan défie un maître du métier, seul à seul. Le maître a son niveau et connaît les vrais sorts de sa classe, chef-d'œuvre compris.
import type { ArtisanCombat, MonstreCombat, OptionsCombat } from '../combat/types';
import { D } from '../donnees';
import type { ContexteCombat } from '../types/api';
import type { ClasseId } from '../types/commun';
import type { Compte } from '../types/etat';
import { artisanActif } from './compte';
import { DUEL } from './constantes';
import { avecCoupDePouce } from './coup-de-pouce';
import { borner } from './outils';
import { preparerCombat } from './preparation';
import { enMonstre } from './simules';

/** La force du maître suit le niveau de celui qui le défie. */
const entreDeux = ([bas, haut]: [number, number], niveau: number): number => { const [n0, n1] = DUEL.niveaux; return bas + (haut - bas) * borner((niveau - n0) / (n1 - n0), 0, 1); };
export const forceDuMaitre = (classe: ClasseId, niveau: number): number => entreDeux(DUEL.force[classe], niveau);
export const mordantDuMaitre = (classe: ClasseId, niveau: number): number => entreDeux(DUEL.mordant[classe] ?? [1, 1], niveau);
/** De quoi lancer le duel ; il ne manque que la carte et l'allure du maître. Celui qui défie vient le ventre plein, et perdre ne coûte rien. */
export function combatDuel(compte: Compte, pnj: string): { artisans: ArtisanCombat[]; monstres: MonstreCombat[]; options: OptionsCombat['options']; contexte: ContexteCombat } | null {
  const a = artisanActif(compte), maitre = D.existe('pnj', pnj) ? D.pnj(pnj) : null, classe = maitre?.dessin.classe;
  if (!maitre || !classe) return null;
  const c = preparerCombat(a, a.aide ? 'ia' : 'joueur'), aide = avecCoupDePouce(compte, { special: 'duel', groupe: pnj });
  return {
    artisans: [{ ...c, victuailles: c.victuaillesMax }], monstres: [enMonstre({ nom: maitre.nom, classe, niveau: a.niveau }, `duel-${pnj}`, forceDuMaitre(classe, a.niveau), mordantDuMaitre(classe, a.niveau), aide.echelleVictuailles)],
    options: { minuteur: compte.options.minuteur, ...aide },
    contexte: { carteId: a.position.carte, groupe: pnj, special: 'duel', arrivage: 0, bonusCommande: { [a.id]: compte.options.bonusCommande } }
  };
}

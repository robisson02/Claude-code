// Des combats entiers, joués par l'ordinateur des deux côtés, et ce qu'on en retient.
import { combat } from '../../src/combat';
import type { EtatCombat, OptionsCombat } from '../../src/combat/types';

export interface Issue { manches: number; gagne: boolean; /** Part des Victuailles perdues par la brigade, de 0 à 1 ; un combat perdu compte 1. */ perdu: number; tombes: number; avertissements: string[] }
export interface Bilan { n: number; manches: number; defaites: number; perdu: number; tombes: number }
export interface Cible { manches: [number, number]; perdu: [number, number]; defaites: number }

/** BIBLE §5 : ce que doit coûter un groupe ordinaire, à niveau égal, à un artisan seul. */
export const CIBLE_GROUPE: Cible = { manches: [4, 6], perdu: [0.25, 0.4], defaites: 0.05 };
/** src/combat/boss/GUIDE.md : l'ordinateur gagne presque toujours, et finit entamé. */
export const CIBLE_BOSS: Cible = { manches: [7, 14], perdu: [0.7, 0.95], defaites: 0.1 };
const TOURS_MAX = 4000;

export function jouer(o: OptionsCombat): Issue {
  const e: EtatCombat = combat.creerCombat({ ...o, options: { minuteur: false, commande: 'aucune', ...o.options } });
  for (const c of e.combattants) if (c.genre === 'artisan') combat.iaPlace(e, c.id);
  const r = combat.commencer(e);
  if (!r.ok) throw new Error(r.raison);
  for (let tour = 0, id = combat.actif(e); id !== null; id = combat.actif(e)) {
    if (++tour > TOURS_MAX) throw new Error(`combat sans fin (${e.manche} manches)`);
    combat.iaJoue(e, id);
  }
  const A = e.combattants.filter(c => c.genre === 'artisan'), gagne = combat.resultat(e).vainqueur === 'artisans';
  return {
    manches: e.manche, gagne, tombes: A.filter(c => !c.vivant).length, avertissements: [...new Set(e.avertissements)],
    perdu: gagne ? 1 - A.reduce((s, c) => s + (c.vivant ? c.victuailles : 0) / c.victuaillesMax, 0) / A.length : 1
  };
}

const moyenne = (l: number[]): number => l.reduce((s, x) => s + x, 0) / Math.max(1, l.length);
export const bilan = (l: readonly Issue[]): Bilan => ({
  n: l.length, manches: moyenne(l.map(x => x.manches)), defaites: moyenne(l.map(x => (x.gagne ? 0 : 1))), perdu: moyenne(l.map(x => x.perdu)), tombes: moyenne(l.map(x => x.tombes))
});

/** « trop long », « trop dur »… : ce qui sort de la cible ; une petite série hésite, on lui laisse de la marge. */
export function juger(b: Bilan, c: Cible): string[] {
  const marge = 1 / Math.sqrt(Math.max(1, b.n)), dit: string[] = [];
  if (b.manches > c.manches[1] + marge) dit.push('trop long'); else if (b.manches < c.manches[0] - marge) dit.push('trop court');
  if (b.defaites > c.defaites + marge * 0.6) dit.push('trop de défaites');
  if (b.perdu > c.perdu[1] + marge * 0.3) dit.push('trop dur'); else if (b.perdu < c.perdu[0] - marge * 0.3) dit.push('trop facile');
  return dit;
}

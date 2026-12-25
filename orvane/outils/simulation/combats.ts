// Des combats entiers, joués par l'ordinateur des deux côtés, et ce qu'on en retient.
import { combat } from '../../src/combat';
import type { EtatCombat, OptionsCombat } from '../../src/combat/types';

/**
 * `perdu` : part des Victuailles perdues par la brigade, de 0 à 1 ; un combat perdu compte 1. `restes` : ce qu'il en reste à chaque artisan.
 * `bloque` : personne ne s'approche plus, on arrête là.
 */
export interface Issue { manches: number; gagne: boolean; bloque: boolean; perdu: number; restes: number[]; tombes: number; avertissements: string[] }
/** Les combats bloqués ne comptent pas dans les moyennes. */
export interface Bilan { n: number; manches: number; defaites: number; perdu: number; tombes: number; bloques: number }
export interface Cible { manches: [number, number]; perdu: [number, number]; defaites: number }

/** BIBLE §5 : ce que doit coûter un groupe ordinaire, à niveau égal, à un artisan seul, en pièces ordinaires d'un pays plus tôt. */
export const CIBLE_GROUPE: Cible = { manches: [4, 7], perdu: [0.2, 0.4], defaites: 0.05 };
/** Le même groupe pour qui porte ce qui se fait de mieux, ou huit pièces faites pour lui : il s'en sort mieux, et c'est normal. */
export const CIBLE_REFERENCE: Cible = { manches: [4, 7], perdu: [0.15, 0.35], defaites: 0.05 };
/** Les vingt premiers niveaux, où l'on apprend : plus court et plus doux. */
export const CIBLE_DEBUT: Cible = { manches: [2.5, 5.5], perdu: [0.12, 0.35], defaites: 0.05 };
const FIN_DU_DEBUT = 20;
export const cibleDe = (niveau: number, bienHabille: boolean): Cible => (niveau <= FIN_DU_DEBUT ? CIBLE_DEBUT : bienHabille ? CIBLE_REFERENCE : CIBLE_GROUPE);
/** Un boss, seul, toutes classes confondues, avec les pièces ordinaires de celui qui arrive par l'histoire (docs/BIBLE.md §5, « Difficulté des boss »). */
export const CIBLE_BOSS: Cible = { manches: [7, 15], perdu: [0.4, 0.95], defaites: 0.15 };
const MANCHES_MAX = 60;

export function jouer(o: OptionsCombat): Issue {
  const e: EtatCombat = combat.creerCombat({ ...o, options: { minuteur: false, commande: 'aucune', ...o.options } });
  for (const c of e.combattants) if (c.genre === 'artisan') combat.iaPlace(e, c.id);
  const r = combat.commencer(e);
  if (!r.ok) throw new Error(r.raison);
  let id = combat.actif(e);
  for (; id !== null && e.manche <= MANCHES_MAX; id = combat.actif(e)) combat.iaJoue(e, id);
  const A = e.combattants.filter(c => c.genre === 'artisan'), bloque = id !== null, gagne = !bloque && combat.resultat(e).vainqueur === 'artisans';
  const restes = A.map(c => (c.vivant ? c.victuailles : 0) / c.victuaillesMax);
  return { manches: e.manche, gagne, bloque, restes, tombes: A.filter(c => !c.vivant).length, avertissements: [...new Set(e.avertissements)], perdu: gagne || bloque ? 1 - moyenne(restes) : 1 };
}

export const moyenne = (l: number[]): number => l.reduce((s, x) => s + x, 0) / Math.max(1, l.length);
export function bilan(tous: readonly Issue[]): Bilan {
  const l = tous.filter(x => !x.bloque);
  return { n: l.length, bloques: tous.length - l.length, manches: moyenne(l.map(x => x.manches)), defaites: moyenne(l.map(x => (x.gagne ? 0 : 1))), perdu: moyenne(l.map(x => x.perdu)), tombes: moyenne(l.map(x => x.tombes)) };
}

/** « trop long », « trop dur »… : ce qui sort de la cible ; une petite série hésite, on lui laisse de la marge. */
export function juger(b: Bilan, c: Cible): string[] {
  const marge = 1 / Math.sqrt(Math.max(1, b.n)), dit: string[] = [];
  if (!b.n) return dit;
  if (b.manches > c.manches[1] + 3 * marge) dit.push('trop long'); else if (b.manches < c.manches[0] - 3 * marge) dit.push('trop court');
  if (b.defaites > c.defaites + marge * 0.6) dit.push('trop de défaites');
  if (b.perdu > c.perdu[1] + marge * 0.3) dit.push('trop dur'); else if (b.perdu < c.perdu[0] - marge * 0.3) dit.push('trop facile');
  return dit;
}

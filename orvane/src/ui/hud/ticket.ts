// Les petits calculs du ticket de fin de combat, sans écran.
import type { EtatCombat } from '../../combat/types';
import type { Element } from '../../types/commun';
import { pluriel } from '../../noyau/textes';

/** Où en était la jauge d'XP avant le combat (0 à 1). */
export function partAvant(xp: number, gain: number, niveauAvant: number, xpNiveau: (n: number) => number): number {
  const debut = xpNiveau(niveauAvant), total = xpNiveau(niveauAvant + 1) - debut;
  return total > 0 ? Math.min(1, Math.max(0, (xp - gain - debut) / total)) : 1;
}

/** Le plus coriace des ennemis encore debout et ce qu'il craint le plus : le conseil d'après défaite. Null si rien ne le gêne vraiment. */
export function pointFaible(etat: Pick<EtatCombat, 'combattants'>): { nom: string; element: Element } | null {
  const c = etat.combattants.filter(x => x.genre === 'monstre' && x.camp === 'monstres' && x.vivant).sort((a, b) => b.victuaillesMax - a.victuaillesMax)[0];
  if (!c) return null;
  const element = (['F', 'E', 'T', 'S', 'C'] as const).reduce((a, b) => ((c.conservation[b] ?? 0) < (c.conservation[a] ?? 0) ? b : a));
  return (c.conservation[element] ?? 0) <= -5 ? { nom: c.nom, element } : null;
}

/** « 4 ennemis servis en 6 manches », « 2 ennemis servis sur 4 ». */
export function resumeCombat(etat: Pick<EtatCombat, 'combattants' | 'resultat' | 'manche'>, victoire: boolean): string {
  const l = etat.combattants.filter(c => c.genre === 'monstre' && c.camp === 'monstres'), tombes = l.filter(c => !c.vivant).length;
  return victoire ? `${pluriel(tombes, 'ennemi')} ${tombes > 1 ? 'servis' : 'servi'} en ${pluriel(etat.resultat?.manche ?? etat.manche, 'manche')}` : `${pluriel(tombes, 'ennemi')} ${tombes > 1 ? 'servis' : 'servi'} sur ${l.length}`;
}

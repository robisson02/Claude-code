// Le repère : une carte choisie sur la carte du monde. La boussole y mène avant la quête suivie, et il s'enlève dès qu'on arrive.
import { D } from '../donnees';
import { monde } from '../monde';
import type { EtapeRoute, Resultat } from '../types/api';
import type { Compte } from '../types/etat';
import { artisanActif } from './compte';
import { refus } from './outils';
import { annoncer, changement } from './signaux';

export const repere = (compte: Compte): string | null => { const { repere: r } = compte.monde; return r && D.existe('carte', r) ? r : null; };
/** Le premier pas vers une carte, et ce qu'il reste à parcourir ; null si l'on y est, ou si rien n'y mène encore. */
export const routeVers = (compte: Compte, carte: string): EtapeRoute | null => monde.route(compte, artisanActif(compte).position.carte, [carte]);
/** On vient de choisir autre chose à suivre : le repère s'efface, sinon la boussole continuerait de le montrer. */
export function laisserLeRepere(compte: Compte): void {
  if (!repere(compte)) return;
  delete compte.monde.repere;
  changement('repere');
  annoncer('Ton repère est enlevé de la carte.', 'info');
}
/** Pose le repère, ou l'enlève. */
export function poserRepere(compte: Compte, carte: string | null): Resultat {
  if (carte === null) { delete compte.monde.repere; changement('repere'); return { ok: true }; }
  if (!D.existe('carte', carte)) return refus('Ce chemin ne mène encore nulle part.');
  if (artisanActif(compte).position.carte === carte) return refus('Tu y es déjà.');
  if (!routeVers(compte, carte)) return refus('Aucun chemin n\'y mène pour le moment.');
  compte.monde.repere = carte;
  changement('repere');
  return { ok: true };
}

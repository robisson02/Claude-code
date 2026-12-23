// Petits outils partagés par les systèmes : nombres sûrs, refus polis, listes en français, hasard du compte.
import { creerAlea } from '../noyau/alea';
import { jeu } from '../noyau/jeu';
import { espaces } from '../noyau/textes';
import type { Alea } from '../types/commun';
import type { Artisan, Compte } from '../types/etat';
import { PILE_MAX } from './constantes';

export const borner = (v: number, min: number, max: number): number => Math.min(max, Math.max(min, v));

/** Entier sûr : NaN, texte illisible, valeur négative ou démesurée ne passent pas. */
export function entier(v: unknown, defaut: number, min = 0, max = Number.MAX_SAFE_INTEGER): number {
  const n = typeof v === 'string' && v.trim() !== '' ? Number(v) : v;
  return typeof n === 'number' && Number.isFinite(n) ? borner(Math.round(n), min, max) : defaut;
}
/** Une quantité demandée par le joueur : un entier d'au moins 1, sinon null. */
export const quantite = (n: unknown): number | null => (typeof n === 'number' && Number.isInteger(n) && n >= 1 && n <= PILE_MAX ? n : null);

export const estObjet = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
/** Object.entries en gardant le type des clés. */
export const entrees = <K extends string, V>(o: Partial<Record<K, V>> | undefined): [K, V][] =>
  Object.entries(o ?? {}).filter(([, v]) => v !== undefined) as [K, V][];

export const refus = (raison: string): { ok: false; raison: string } => ({ ok: false, raison: espaces(raison) });
export const QUANTITE_INVALIDE = 'Cette quantité ne va pas : il faut un nombre entier, à partir de 1.';

/** « a, b et c ». */
export const enumerer = (l: readonly string[], lien = 'et'): string =>
  (l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} ${lien} ${l[l.length - 1]}`);

export const compteCourant = (): Compte | null => (jeu.charge ? jeu.compte : null);
/** Le compte chargé, si cet artisan en fait partie. */
export function compteDe(artisan: Artisan): Compte | null {
  const c = compteCourant();
  return c?.artisans.includes(artisan) ? c : null;
}

let sansCompte = 0;
/** Graine neuve à chaque appel mais rejouable : elle ne dépend que du compte et du nombre de tirages déjà faits. */
export function graineNeuve(compte: Compte | null, sujet: string): string {
  const n = compte ? (compte.compteurs['tirages'] = entier(compte.compteurs['tirages'], 0) + 1) : ++sansCompte;
  return `${compte?.creeLe ?? 'essai'}/${n}/${sujet}`;
}
export const aleaNeuf = (compte: Compte | null, sujet: string): Alea => creerAlea(graineNeuve(compte, sujet));

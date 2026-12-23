// Petits outils du moteur : arrondis, cases, refus, et le hasard (la graine vit dans etat.alea).
import { graineDe } from '../noyau/alea';
import { espaces } from '../noyau/textes';
import type { Alea, Case } from '../types/commun';
import type { Evenement, ResultatAction } from './types';
import type { Etat } from './interne';

export const DIRS: readonly Case[] = [[1, 0], [0, 1], [-1, 0], [0, -1]];
/** Écart entre deux nombres trop proches pour être différents (erreurs de virgule flottante). */
const MARGE = 1e-9;

export const bas = (x: number): number => Math.floor(x + MARGE);
export const arrondi = (x: number): number => Math.floor(x + 0.5 + MARGE);
export const signe = (v: number): number => (v > 0 ? 1 : v < 0 ? -1 : 0);
export const borne = (v: number, min: number, max: number): number => Math.max(min, Math.min(max, v));
export const distance = (a: Case, b: Case): number => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]);
export const meme = (a: Case | null | undefined, b: Case | null | undefined): boolean => !!a && !!b && a[0] === b[0] && a[1] === b[1];
export const cle = (c: Case): string => c[0] + ',' + c[1];
export const copieCase = (c: Case): Case => [c[0], c[1]];
export const copie = <T>(o: T): T => (o === undefined ? o : JSON.parse(JSON.stringify(o)) as T);
export const pluriel = (n: number, mot: string): string => n + ' ' + mot + (Math.abs(n) > 1 ? 's' : '');

/** Une case est un couple d'entiers : [2.5, 0] ou ['2', '0'] n'existe pas. */
export const estCase = (c: unknown): c is Case => Array.isArray(c) && c.length === 2 && Number.isInteger(c[0]) && Number.isInteger(c[1]);

const composes = new Map<string, string>();
/** Un texte prêt à afficher : espaces insécables devant : ; ! ? % ». Le moteur compare ses raisons avant ce passage, jamais après. */
export function typo(t: string): string {
  let x = composes.get(t);
  if (x === undefined) { if (composes.size > 800) composes.clear(); composes.set(t, x = espaces(t)); }
  return x;
}
export const refus = (raison: string): { ok: false; raison: string } => ({ ok: false, raison: typo(raison) });
export const reussite = (evenements: Evenement[]): ResultatAction => ({ ok: true, evenements });

export function prochainId(etat: Etat): number { return ++etat.interne.compteur; }

export const graine32 = (g: unknown): number => graineDe(typeof g === 'number' && Number.isFinite(g) ? g : String(g ?? 'orvane'));

/** Nombre dans [0, 1[ (mulberry32). */
export function hasard(etat: { alea: number }): number {
  let t = (etat.alea = ((etat.alea || 0) + 0x6D2B79F5) >>> 0);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
export const entier = (etat: { alea: number }, a: number, b: number): number => a + Math.floor(hasard(etat) * (b - a + 1));
export function melanger<T>(etat: { alea: number }, liste: readonly T[]): T[] {
  const l = liste.slice();
  for (let i = l.length - 1; i > 0; i--) {
    const j = Math.floor(hasard(etat) * (i + 1)), t = l[i]!;
    l[i] = l[j]!; l[j] = t;
  }
  return l;
}

/** Le hasard du combat sous la forme commune du jeu (pour les mécaniques de boss). */
export function aleaDe(etat: { alea: number }): Alea {
  const suivant = () => hasard(etat);
  return {
    suivant,
    entier: (min, max) => entier(etat, min, max),
    chance: p => suivant() < p,
    choix: liste => (liste.length ? liste[Math.floor(suivant() * liste.length)] : undefined),
    melange: liste => melanger(etat, liste),
    pondere: liste => {
      const total = liste.reduce((s, e) => s + Math.max(0, e.poids), 0);
      if (total <= 0) return undefined;
      let r = suivant() * total;
      for (const e of liste) { r -= Math.max(0, e.poids); if (r < 0) return e.valeur; }
      return liste[liste.length - 1]?.valeur;
    }
  };
}

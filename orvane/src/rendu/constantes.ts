// Mesures du rendu, en unités monde (avant zoom). Une case est un losange de 64 × 32.
import type { CarteJouable } from '../types/api';

export const DEMI_L = 32;
export const DEMI_H = 16;
/** Hauteur d'une case debout : l'unité des hauteurs de décors (docs/CASTING.md). */
export const CASE = 64;
/** Hauteur d'un palier de relief. */
export const PALIER = 14;
/** L'eau est peinte un peu plus bas que le sol. */
export const CREUX = PALIER * 0.55;
/** Hauteur d'une case : son relief ; et l'eau où l'on navigue est un peu sous la rive. */
export const hauteurDe = (c: Pick<CarteJouable, 'relief' | 'matieres' | 'flot'>, x: number, y: number): number => (c.relief[y]?.[x] ?? 0) * PALIER - (c.flot && c.matieres[y]?.[x] === c.flot ? CREUX : 0);
/** Hauteur moyenne d'un artisan. */
export const TAILLE_ARTISAN = 84;

export const pointX = (x: number, y: number): number => (x - y) * DEMI_L;
export const pointY = (x: number, y: number): number => (x + y) * DEMI_H;
/** Case qui contient le point (sans relief). */
export const caseEn = (X: number, Y: number): [number, number] => [Math.round((X / DEMI_L + Y / DEMI_H) / 2), Math.round((Y / DEMI_H - X / DEMI_L) / 2)];

/** Ordre d'affichage : les plans fixes, puis les choses debout triées par profondeur (x + y). */
export const PLAN = { fond: -1000, sol: -900, eau: -880, calques: -800, debout: 0, dessus: 5000, lumiere: 6000, meteo: 6100, textes: 7000 } as const;
export const profondeur = (x: number, y: number, k = 0): number => PLAN.debout + (x + y) * 10 + k;

// Lecture des courbes de référence (donnees/communs/courbes.json), avec les mêmes formules que outils/courbes.ts si la table manque.
import { D } from '../donnees';
import type { Courbes } from '../types/contenu';
import { NIVEAU_MAX } from './constantes';
import { borner } from './outils';

const niveauSur = (niveau: number, max = NIVEAU_MAX): number => borner(Math.round(niveau) || 1, 1, max);
function lire(table: readonly number[] | undefined, niveau: number, secours: (n: number) => number): number {
  const n = niveauSur(niveau), v = table?.[n];
  return typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : secours(n);
}

/** XP et Blé d'un monstre normal de ce niveau. */
export const xpCombat = (niveau: number): number => lire(D.courbes.XP, niveau, L => Math.round(10 + 7 * L + 0.3 * L * L));
export const bleCombat = (niveau: number): number => lire(D.courbes.BLE, niveau, L => Math.round(2 + 1.1 * L + 0.01 * L * L));
/** XP à gagner à ce niveau pour passer au suivant : 1 + 0,006 × n^1,6 combats de référence. */
export const xpPourMonter = (niveau: number): number => lire(D.courbes.NIVEAU, niveau, n => Math.round((1 + 0.006 * n ** 1.6) * xpCombat(n)));

let memo: { courbes: Courbes; totaux: number[] } | null = null;
function totaux(): number[] {
  if (memo?.courbes !== D.courbes) {
    const t = [0, 0];
    for (let n = 1; n <= NIVEAU_MAX; n++) t[n + 1] = t[n]! + xpPourMonter(n);
    memo = { courbes: D.courbes, totaux: t };
  }
  return memo.totaux;
}
/** XP totale (depuis le niveau 1) qu'il faut pour être de ce niveau. Accepte 201, pour la fin de la barre au niveau 200. */
export const xpNiveau = (niveau: number): number => totaux()[niveauSur(niveau, NIVEAU_MAX + 1)]!;
export function niveauPourXp(xp: number): number {
  let n = 1;
  while (n < NIVEAU_MAX && xp >= xpNiveau(n + 1)) n++;
  return n;
}

// L'heure de pointe : un combat qui traîne finit par chauffer, des deux côtés.
import { describe, expect, it } from 'vitest';
import { CONST, heureDePointe } from '../../src/combat/constantes';
import type { Evenement } from '../../src/combat/types';
import { C, D, L, Sp, de, jusqua, mk, passer } from './fiches';

const { manche: DEBUT, pct } = CONST.HEURE_DE_POINTE;

describe('l\'heure de pointe', () => {
  it('ne compte pas avant l\'heure, puis s\'ajoute à elle-même', () => {
    expect([1, DEBUT - 1, DEBUT, DEBUT + 1, DEBUT + 2].map(heureDePointe)).toEqual([0, 0, pct, 21, 33]);
    expect(heureDePointe(DEBUT + 20)).toBeGreaterThan(500);
  });
  it('fait frapper plus fort les deux camps, à chaque manche', () => {
    const coup = Sp({ id: 'coup', cm: 1, effets: [D(100, 'N')] });
    const e = mk({ artisans: [{ id: 'a', case: [2, 2], sorts: [coup] }], monstres: [{ id: 'm', case: [8, 8], victuailles: 50000, sorts: [coup] }] });
    const a = C(e, 'a'), m = C(e, 'm');
    a.victuailles = a.victuaillesMax = 50000;
    const frappe = (qui: string, cible: string): number => { jusqua(e, qui); const avant = C(e, cible).victuailles; L(e, qui, 'coup', C(e, cible).case!); return avant - C(e, cible).victuailles; };
    expect([frappe('a', 'm'), frappe('m', 'a')]).toEqual([100, 100]);
    const vus: Extract<Evenement, { type: 'heure-de-pointe' }>[] = [];
    while (e.manche < DEBUT + 4) vus.push(...de(passer(e), 'heure-de-pointe'));
    expect(vus.map(v => v.debut)).toEqual([true, false, false, false, false]);
    expect(vus.map(v => v.pct)).toEqual([0, 1, 2, 3, 4].map(i => heureDePointe(DEBUT + i)));
    // Cinq manches d'heure de pointe : 1,1 multiplié cinq fois.
    expect([frappe('a', 'm'), frappe('m', 'a')]).toEqual([161, 161]);
    expect([a, m].every(c => c.interne.multDegats > 1.6)).toBe(true);
  });
});

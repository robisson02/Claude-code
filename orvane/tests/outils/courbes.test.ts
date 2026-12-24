import { describe, expect, it } from 'vitest';
import { join } from 'node:path';
import { calculerCourbes, verifierCourbes, H, D, T, NIVEAU_MAX } from '../../outils/courbes';
import { DONNEES, joliJson, lireJson } from '../../outils/lib/json';
import type { Courbes } from '../../src/types/contenu';

const c = calculerCourbes();

describe('courbes de référence', () => {
  it('ont 201 valeurs et montent toujours', () => {
    expect(c.H).toHaveLength(NIVEAU_MAX + 1);
    expect(verifierCourbes(c)).toEqual([]);
  });

  it('signalent une courbe qui redescend', () => {
    const cassee = structuredClone(c);
    cassee.H[50] = 1;
    cassee.EQUIPEMENT[80]!.affinite = 0;
    const pb = verifierCourbes(cassee);
    expect(pb.some(p => p.startsWith('H ') && p.includes('49 et 50'))).toBe(true);
    expect(pb.some(p => p.startsWith('EQUIPEMENT.affinite'))).toBe(true);
  });

  it('gardent les monstres du début proches de ceux du prototype', () => {
    // [niveau, Victuailles, dégâts moyens d'un coup] du Grumeau, du Mie-tron et du Grumeau chef.
    for (const [niveau, victuailles, coup] of [[2, 34, 9.5], [3, 26, 7.5], [4, 43, 10.5]] as const) {
      expect(victuailles / H(niveau)).toBeGreaterThan(0.7);
      expect(victuailles / H(niveau)).toBeLessThan(1.5);
      expect(coup / D(niveau)).toBeGreaterThan(0.7);
      expect(coup / D(niveau)).toBeLessThan(1.5);
    }
  });

  it('suivent les formules de la BIBLE', () => {
    expect(c.BUDGET[13]).toBeCloseTo(17.7);
    expect(c.BUDGET[200]).toBeCloseTo(186);
    for (const n of [1, 13, 100, 199]) expect(c.NIVEAU[n]).toBe(Math.round(2 * T(n) * (10 + 7 * n + 0.3 * n * n)));
    const combats = Array.from({ length: 199 }, (_, i) => T(i + 1)).reduce((s, x) => s + x, 0);
    expect(combats).toBeGreaterThan(1800);
    expect(combats).toBeLessThan(2600);
  });

  it('déduisent l\'équipement du budget, sans CM ni Pas avant le niveau 40', () => {
    expect(c.EQUIPEMENT[39]).toMatchObject({ cm: 0, pas: 0 });
    expect(c.EQUIPEMENT[40]!.cm).toBe(1);
    for (const L of [20, 60, 120, 200]) {
      const e = c.EQUIPEMENT[L]!;
      const poids = e.affinite + e.victuailles * 0.2 + e.levure * 2 + e.rideau * 6 + e.cm * 90 + e.pas * 80;
      // 8 emplacements, mascotte, monture, panoplies : entre 6 et 11 budgets d'objet.
      expect(poids / c.BUDGET[L]!).toBeGreaterThan(6);
      expect(poids / c.BUDGET[L]!).toBeLessThan(11);
    }
  });

  it('sont à jour dans donnees/communs/courbes.json (sinon : npm run courbes)', () => {
    const fichier = lireJson<Courbes>(join(DONNEES, 'communs', 'courbes.json'));
    expect(joliJson(fichier)).toBe(joliJson(c));
  });
});

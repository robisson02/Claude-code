// Le simulateur : de vrais combats, toujours les mêmes pour une même graine, et un verdict qui suit les cibles.
import { beforeAll, describe, expect, it } from 'vitest';
import { chargerDisque } from '../../outils/charge-disque';
import { CLASSES } from '../../outils/simulation/artisans';
import { bilan, cibleDe, juger, type Issue } from '../../outils/simulation/combats';
import { mesurerGroupe, mesurerZone, traverserDonjon, type Reglages } from '../../outils/simuler';
import { D } from '../../src/donnees';

const r: Reglages = { combats: 8, brigade: 1, equipement: 'reference', graine: 'essai' };
const issue = (x: Partial<Issue>): Issue => ({ manches: 5, gagne: true, bloque: false, perdu: 0.3, restes: [0.7], tombes: 0, avertissements: [], ...x });
const serie = (n: number, x: Partial<Issue>): Issue[] => Array.from({ length: n }, () => issue(x));
beforeAll(() => { chargerDisque(); });

describe('le verdict', () => {
  const cible = cibleDe(40, false);
  it('dit ce qui sort de la cible, et rien quand tout va bien', () => {
    expect(juger(bilan(serie(100, {})), cible)).toEqual([]);
    expect(juger(bilan([...serie(80, { manches: 9, perdu: 0.6 }), ...serie(20, { manches: 9, perdu: 1, gagne: false })]), cible)).toEqual(['trop long', 'trop de défaites', 'trop dur']);
    expect(juger(bilan(serie(100, { manches: 2, perdu: 0.05 })), cible)).toEqual(['trop court', 'trop facile']);
  });
  it('laisse de la marge à une petite série', () => {
    expect(juger(bilan(serie(100, { manches: 8 })), cible)).toEqual(['trop long']);
    expect(juger(bilan(serie(4, { manches: 8 })), cible)).toEqual([]);
  });
  it('est plus doux au début du jeu, et attend moins de pertes d\'un artisan bien habillé', () => {
    const b = bilan(serie(100, { perdu: 0.16 }));
    expect([cibleDe(10, false), cibleDe(40, true), cibleDe(40, false)].map(c => juger(b, c))).toEqual([[], [], ['trop facile']]);
  });
  it('met de côté les combats où plus personne ne bouge', () => {
    expect(bilan([...serie(3, {}), issue({ bloque: true, gagne: false, manches: 61, perdu: 0 })])).toMatchObject({ n: 3, bloques: 1, manches: 5, defaites: 0 });
  });
});

describe('les combats', () => {
  it('une zone : les huit classes, au niveau de ses monstres, et deux fois la même chose pour une même graine', () => {
    const z = D.zone('sables-d-olonne'), l = mesurerZone(z, r);
    expect(new Set(l.map(m => m.classe))).toEqual(new Set(CLASSES));
    expect(l.every(m => m.niveau >= z.niveaux![0] && m.niveau <= z.niveaux![1])).toBe(true);
    expect(mesurerZone(z, r)).toEqual(l);
    expect(mesurerZone(z, { ...r, graine: 'autre' })).not.toEqual(l);
  });
  it('à deux, on y laisse moins de plumes que seul ; sans équipement, bien plus', () => {
    const groupe = ['scarabeignet', 'sucricate'], perdu = (x: Partial<Reglages>) => bilan(mesurerGroupe(groupe, { ...r, combats: 16, ...x })).perdu;
    expect(perdu({ brigade: 2 })).toBeLessThan(perdu({}));
    expect(perdu({ equipement: 'aucun' })).toBeGreaterThan(perdu({}) * 1.5);
  });
  it('un donjon entier se traverse, trois salles et le boss', () => {
    const t = traverserDonjon(D.donjon(D.zone('sables-d-olonne').donjons[0]!), { ...r, combats: 4, brigade: 4 });
    expect(t.reussite + Object.values(t.echecs).reduce((s, n) => s + n, 0) / 4).toBe(1);
    expect(t.reussite).toBeGreaterThan(0);
  }, 30_000);
  it('chaque zone écrite se joue seul, à son niveau, avec des combats courts', () => {
    for (const z of D.tout.zones.filter(x => x.niveaux)) {
      const l = mesurerZone(z, r), b = bilan(l);
      if (!l.length) continue;
      expect.soft(b.manches, `${z.id} : manches`).toBeLessThan(9);
      expect.soft(b.defaites, `${z.id} : défaites`).toBeLessThan(0.4);
    }
  }, 90_000);
});

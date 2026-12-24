// Les gestes de voyage : chaque moyen du monde a le sien, on part en disparaissant, et l'on arrive sur sa case.
import { describe, expect, it } from 'vitest';
import { ficheEffet } from '../../src/audio/manifeste';
import { D } from '../../src/donnees';
import { courbe, GESTES } from '../../src/scenes/voyages';
import { chargerDisque } from '../../outils/charge-disque';

chargerDisque();
/** On les traverse à pied : rien à montrer. */
const A_PIED = new Set(['marche', 'pont']);

describe('les gestes de voyage', () => {
  it('chaque moyen employé dans le monde a son geste, ou se fait à pied', () => {
    const moyens = [...new Set(D.tout.zones.flatMap(z => z.passages.map(p => p.moyen)))];
    expect(moyens.length).toBeGreaterThan(8);
    expect(moyens.filter(m => !A_PIED.has(m) && !GESTES[m])).toEqual([]);
  });
  it.each(Object.entries(GESTES))('%s : on part de la case, on finit invisible, sans à-coup, en moins d\'une seconde', (_, g) => {
    const debut = g.va(0), fin = g.va(1);
    expect(debut.alpha ?? 1).toBe(1);
    expect(fin.alpha).toBe(0);
    expect(g.duree).toBeLessThanOrEqual(1000);
    for (const [nom] of g.sons) expect(ficheEffet(nom), nom).toBeTruthy();
    let avant = debut;
    for (let i = 1; i <= 60; i++) {
      const p = g.va(i / 60);
      expect(Math.hypot((p.x ?? 0) - (avant.x ?? 0), (p.y ?? 0) - (avant.y ?? 0), (p.z ?? 0) - (avant.z ?? 0)), `image ${i}`).toBeLessThan(20);
      expect(p.taille ?? 1).toBeGreaterThan(0.2);
      avant = p;
    }
    // L'engin et ceux qui sont dedans avancent ensemble
    if (g.engin) for (const p of [0, 0.4, 1]) { const m = g.engin(p), q = g.va(p); expect([q.x, q.y]).toEqual([m.x, m.y]); }
  });
  it('la glissière passe par tous ses points', () => {
    const pts = [[0, 10], [4, 6], [-3, 2], [8, 0]] as const;
    pts.forEach((q, i) => { const [x, y] = courbe(pts, i / 3); expect(x).toBeCloseTo(q[0], 6); expect(y).toBeCloseTo(q[1], 6); });
  });
});

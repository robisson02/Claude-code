// À pied sur une carte : le plus court chemin, comparé à un parcours en largeur écrit ici, et la case libre la plus proche.
import { beforeAll, describe, expect, it } from 'vitest';
import { monde } from '../../src/monde';
import { creerAlea } from '../../src/noyau/alea';
import type { CarteJouable } from '../../src/types/api';
import type { Case } from '../../src/types/commun';
import { PAS, cle, installerEssai, terrain, toutesLesCases } from './outils';

/** Nombre de pas jusqu'à chaque case, par le parcours le plus simple qui soit. */
function pas(c: CarteJouable, de: Case, prises: ReadonlySet<string> = new Set()): Map<string, number> {
  const d = new Map([[cle(de), 0]]), file = [de];
  for (let k = 0; k < file.length; k++) for (const [dx, dy] of PAS) {
    const q: Case = [file[k]![0] + dx, file[k]![1] + dy];
    if (terrain(c, q) === 'sol' && !d.has(cle(q)) && !prises.has(cle(q))) { d.set(cle(q), d.get(cle(file[k]!))! + 1); file.push(q); }
  }
  return d;
}
/** Une plaine sans rien, pour voir la forme du chemin. */
const plaine = (n: number): CarteJouable => ({ largeur: n, hauteur: n, terrain: Array.from({ length: n }, () => new Array(n).fill('sol')) }) as unknown as CarteJouable;

describe('le chemin à pied', () => {
  beforeAll(() => { installerEssai(['pres', 'etal', 'foret', 'gorges', 'caves', 'monts']); });

  it('est le plus court, va de case en case, et reste sur le sol', () => {
    const alea = creerAlea('essai/chemins');
    let longs = 0;
    for (const id of ['pres.carte-2', 'etal.carte-5', 'foret.carte-1', 'gorges.carte-3', 'caves.salle-2', 'monts.carte-4']) {
      const c = monde.carte(id), sol = toutesLesCases(c, 'sol');
      for (let k = 0; k < 60; k++) {
        const de = alea.choix(sol)!, vers = alea.choix(sol)!, ch = monde.chemin(c, de, vers);
        expect(ch, `${id} ${cle(de)} → ${cle(vers)}`).not.toBeNull();
        expect(ch![0]).toEqual(de); expect(ch!.at(-1)).toEqual(vers);
        expect(ch!.length - 1).toBe(pas(c, de).get(cle(vers)));
        for (let j = 1; j < ch!.length; j++) { expect(Math.abs(ch![j]![0] - ch![j - 1]![0]) + Math.abs(ch![j]![1] - ch![j - 1]![1])).toBe(1); expect(terrain(c, ch![j]!)).toBe('sol'); }
        if (ch!.length > 15) longs++;
      }
    }
    expect(longs).toBeGreaterThan(50);
  });

  it('contourne ce qui est occupé, et n\'invente pas de passage', () => {
    const c = monde.carte('foret.carte-1'), sol = toutesLesCases(c, 'sol'), alea = creerAlea('essai/occupees');
    for (let k = 0; k < 60; k++) {
      const de = alea.choix(sol)!, vers = alea.choix(sol)!, prises = new Set(alea.melange(sol).slice(0, 60).map(cle)); prises.delete(cle(vers)); prises.delete(cle(de));
      const ch = monde.chemin(c, de, vers, q => prises.has(cle(q))), attendu = pas(c, de, prises).get(cle(vers));
      expect(ch === null ? undefined : ch.length - 1).toBe(attendu);
      for (const q of ch ?? []) expect(prises.has(cle(q))).toBe(false);
    }
  });

  it('part d\'une case occupée (on y est), mais n\'arrive pas sur une autre', () => {
    const c = plaine(9), occupees = (q: Case) => cle(q) === '2,2' || cle(q) === '6,6';
    expect(monde.chemin(c, [2, 2], [5, 2], occupees)).toHaveLength(4);
    expect(monde.chemin(c, [2, 2], [6, 6], occupees)).toBeNull();
    expect(monde.chemin(c, [2, 2], [2, 2], occupees)).toEqual([[2, 2]]);
  });

  it('refuse l\'eau, les murs, le vide et le dehors', () => {
    const c = monde.carte('pres.carte-2'), de = c.depart;
    for (const quoi of ['eau', 'plein', 'vide']) expect(monde.chemin(c, de, toutesLesCases(c, quoi)[0]!), quoi).toBeNull();
    expect(monde.chemin(c, de, [-1, 3])).toBeNull();
    expect(monde.chemin(c, de, [400, 400])).toBeNull();
  });

  it('suit la ligne droite quand rien ne gêne', () => {
    const c = plaine(20);
    expect(monde.chemin(c, [3, 7], [12, 7])!.every(q => q[1] === 7)).toBe(true);
    // En biais, il ne s'écarte jamais de plus d'une case de la ligne à vol d'oiseau
    for (const [x, y] of monde.chemin(c, [2, 2], [14, 8])!) expect(Math.abs((x - 2) * 6 - (y - 2) * 12) / Math.hypot(12, 6)).toBeLessThanOrEqual(1);
  });

  it('se calcule assez vite pour suivre un doigt', () => {
    const c = monde.carte('foret.carte-1'), sol = toutesLesCases(c, 'sol'), alea = creerAlea('essai/vitesse'), t0 = performance.now();
    for (let k = 0; k < 400; k++) monde.chemin(c, alea.choix(sol)!, alea.choix(sol)!);
    expect((performance.now() - t0) / 400).toBeLessThan(4);
  });
});

describe('la case libre la plus proche', () => {
  beforeAll(() => { installerEssai(['pres']); });

  it('est la case demandée si elle est libre, sinon la plus proche', () => {
    const c = plaine(9);
    expect(monde.caseLibre(c, [4, 4])).toEqual([4, 4]);
    const [x, y] = monde.caseLibre(c, [4, 4], q => cle(q) === '4,4')!;
    expect(Math.abs(x - 4) + Math.abs(y - 4)).toBe(1);
  });

  it('sort de l\'eau, d\'un mur ou du dehors, au plus près', () => {
    const c = monde.carte('pres.carte-2'), sol = toutesLesCases(c, 'sol');
    for (const de of [...toutesLesCases(c, 'eau').slice(0, 40), ...toutesLesCases(c, 'plein').slice(0, 40), [0, 0] as Case, [-3, 12] as Case]) {
      const q = monde.caseLibre(c, de)!, loin = ([a, b]: Case) => Math.abs(a - de[0]) + Math.abs(b - de[1]);
      expect(terrain(c, q)).toBe('sol');
      expect(loin(q)).toBe(Math.min(...sol.map(loin)));
    }
  });

  it('dit null quand tout est pris', () => { expect(monde.caseLibre(plaine(4), [1, 1], () => true)).toBeNull(); });
});

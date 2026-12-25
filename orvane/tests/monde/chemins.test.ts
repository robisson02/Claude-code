// À pied sur une carte : le plus court chemin en huit directions, comparé à un calcul tout simple écrit ici, et la case libre la plus proche.
import { beforeAll, describe, expect, it } from 'vitest';
import { monde } from '../../src/monde';
import { creerAlea } from '../../src/noyau/alea';
import type { CarteJouable } from '../../src/types/api';
import type { Case } from '../../src/types/commun';
import { cle, installerEssai, terrain, toutesLesCases } from './outils';

/** Longueur jusqu'à chaque case (12 tout droit, 17 en biais), en corrigeant tant que ça raccourcit : le calcul le plus simple qui soit. */
function longueurs(c: CarteJouable, de: Case, prises: ReadonlySet<string> = new Set()): Map<string, number> {
  const d = new Map([[cle(de), 0]]), file = [de], libre = (q: Case) => terrain(c, q) === 'sol' && !prises.has(cle(q));
  for (let k = 0; k < file.length; k++) for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
    if (!dx && !dy) continue;
    const [x, y] = file[k]!, q: Case = [x + dx, y + dy], l = d.get(cle([x, y]))! + (dx && dy ? 17 : 12);
    if (!libre(q) || (dx && dy && !(libre([x + dx, y]) && libre([x, y + dy]))) || l >= (d.get(cle(q)) ?? Infinity)) continue;
    d.set(cle(q), l); file.push(q);
  }
  return d;
}
/** Longueur d'un chemin, en vérifiant qu'il va de case en case sans couper un coin. */
function longueur(c: CarteJouable, ch: readonly Case[], prises: ReadonlySet<string> = new Set()): number {
  let l = 0;
  for (let j = 1; j < ch.length; j++) {
    const [a, b] = ch[j - 1]!, [x, y] = ch[j]!, biais = a !== x && b !== y;
    expect(Math.max(Math.abs(a - x), Math.abs(b - y))).toBe(1); expect(terrain(c, ch[j]!)).toBe('sol');
    if (biais) for (const q of [[x, b], [a, y]] as Case[]) { expect(terrain(c, q)).toBe('sol'); expect(prises.has(cle(q))).toBe(false); }
    l += biais ? 17 : 12;
  }
  return l;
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
        expect(longueur(c, ch!)).toBe(longueurs(c, de).get(cle(vers)));
        if (ch!.length > 11) longs++;
      }
    }
    expect(longs).toBeGreaterThan(50);
  });

  it('contourne ce qui est occupé, et n\'invente pas de passage', () => {
    const c = monde.carte('foret.carte-1'), sol = toutesLesCases(c, 'sol'), alea = creerAlea('essai/occupees');
    for (let k = 0; k < 60; k++) {
      const de = alea.choix(sol)!, vers = alea.choix(sol)!, prises = new Set(alea.melange(sol).slice(0, 60).map(cle)); prises.delete(cle(vers)); prises.delete(cle(de));
      const ch = monde.chemin(c, de, vers, q => prises.has(cle(q))), attendu = longueurs(c, de, prises).get(cle(vers));
      expect(ch === null ? undefined : longueur(c, ch, prises)).toBe(attendu);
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
    // Tout droit à l'écran, de haut en bas ou de gauche à droite : une seule diagonale, sans escalier
    expect(monde.chemin(c, [3, 3], [9, 9])).toEqual([3, 4, 5, 6, 7, 8, 9].map(k => [k, k]));
    expect(monde.chemin(c, [3, 9], [9, 3])).toEqual([3, 4, 5, 6, 7, 8, 9].map(k => [k, 12 - k]));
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

// Le geste de chaque métier se compte dans de vrais combats, avec les vrais sorts.
import { beforeAll, describe, expect, it } from 'vitest';
import { combat } from '../../src/combat';
import { compterGestes } from '../../src/combat/gestes';
import { E, type Etat } from '../../src/combat/interne';
import type { Evenement } from '../../src/combat/types';
import { D } from '../../src/donnees';
import { CLASSES, type ClasseId } from '../../src/types/commun';
import { artisanType, salle, toutInstaller } from './brigade';
import { artisan, C, jouer, jusqua, L } from './fiches';

beforeAll(() => { toutInstaller(); });

/** Un combat de cette classe contre trois bêtes du premier pays, joué par l'ordinateur. */
function partie(classe: ClasseId, graine: number): Etat {
  const bete = D.tout.monstres.find(m => m.zone === 'astrelier' && !m.rare)!;
  const etat = combat.creerCombat({ carte: salle(), artisans: [artisan(artisanType(classe, 12))], monstres: [0, 1, 2].map(i => combat.instancierMonstre(bete, 12, `m-${i}`)), graine, options: { commande: 'aucune' } });
  combat.commencer(etat);
  jouer(E(etat));
  return E(etat);
}
const gestes = (e: Etat): Record<string, number> => e.interne.gestes ?? {};

describe('le geste du métier', () => {
  it.each(CLASSES)('%s le fait en se battant, dès le niveau 12', classe => {
    let n = 0;
    for (let g = 1; g <= 40 && !n; g++) {
      const e = partie(classe, g);
      expect(Object.keys(gestes(e)).filter(id => id !== classe), 'personne d\'autre ne le fait').toEqual([]);
      n += gestes(e)[classe] ?? 0;
    }
    expect(n).toBeGreaterThan(0);
  });
  it('regarder un coup avant de le jouer ne compte pas', () => {
    const e = E(combat.creerCombat({ carte: salle(), artisans: [artisan(artisanType('patissorcier', 12, { controle: 'joueur' }))], monstres: [combat.instancierMonstre(D.tout.monstres.find(m => m.zone === 'astrelier')!, 12, 'm')], graine: 1, options: { commande: 'aucune' } }));
    combat.commencer(e as never);
    jusqua(e, 'patissorcier');
    const moi = C(e, 'patissorcier'), glacage = moi.sorts.find(s => s.effets.some(b => b.type === 'bouclier'))!;
    combat.apercuSort(e as never, moi.id, glacage.id, moi.case!);
    expect(gestes(e)).toEqual({});
    L(e, moi.id, glacage.id, moi.case!);
    expect(gestes(e)).toEqual({ patissorcier: 1 });
  });
  it('chaque métier a son signe, et rien d\'autre ne le remplace', () => {
    const e = partie('levainqueur', 1);
    e.interne.gestes = {};
    const dit = (x: object): number => { compterGestes(e, [x as Evenement]); return gestes(e).levainqueur ?? 0; };
    expect(dit({ type: 'disparait', quoi: 'fournee', raison: 'eclate', poseur: 'levainqueur' })).toBe(1);
    expect(dit({ type: 'disparait', quoi: 'fournee', raison: 'fini', poseur: 'levainqueur' })).toBe(1);
    expect(dit({ type: 'disparait', quoi: 'piege', raison: 'declenche', poseur: 'levainqueur' })).toBe(1);
    expect(dit({ type: 'bouclier', valeur: 12, source: 'levainqueur' })).toBe(1);
  });
});

// Quatre sorts du vrai grimoire font ce que dit leur texte : l'Étal royal, la Grande Fournée, le Glaçage et le Pâté en croûte.
import { beforeAll, describe, expect, it } from 'vitest';
import type { Etat } from '../../src/combat/interne';
import { E } from '../../src/combat/interne';
import { combat } from '../../src/combat';
import type { Case, ClasseId } from '../../src/types/commun';
import type { SortDef } from '../../src/types/contenu';
import { D } from '../../src/donnees';
import { toutInstaller } from './brigade';
import { actif, artisan, C, de, grille, jusqua, L, monstre, passer, Sp, D as degats } from './fiches';

beforeAll(() => { toutInstaller(); });

const sortDe = (id: string): SortDef => D.sort(id)!;
/** L'artisan en [7, 7], une cible à toute épreuve à côté, qui frappe fort et ne bouge pas. */
function scene(classe: ClasseId, sorts: string[], o: { coup?: number; ami?: boolean; graine?: number } = {}): Etat {
  const un = (id: string, c: ClasseId, ou: Case, s: SortDef[]) => artisan({ id, nom: id, classe: c, niveau: 200, controle: 'joueur', case: ou, affinites: {}, capital: { victuailles: 0 }, equipement: { cm: 6 }, sorts: s });
  const e = E(combat.creerCombat({
    carte: { nom: 'essai', lignes: grille(16, 16), departs: [{ artisans: [[7, 7], [6, 7]], monstres: [[9, 7]] }] }, graine: o.graine ?? 1, options: { commande: 'aucune' },
    artisans: [un('moi', classe, [7, 7], sorts.map(sortDe)), ...(o.ami ? [un('ami', 'fromagicien', [6, 7], [])] : [])],
    monstres: [monstre({ id: 'm', niveau: 200, victuailles: 90000, pas: 0, sorts: [Sp({ id: 'coup', cible: 'ennemi', cm: 1, effets: [degats(o.coup ?? 1, 'T')] })] })]
  } as never));
  const r = combat.commencer(e as never);
  if (!r.ok) throw new Error(r.raison);
  jusqua(e, 'moi');
  for (const c of e.combattants) c.relances = {};
  return e;
}
const bouclier = (e: Etat, id: string): number => C(e, id).boucliers.reduce((t, b) => t + b.restant, 0);
const etat = (e: Etat, id: string, nom: string) => C(e, id).etats.find(x => x.etat === nom);

describe('les promesses du grimoire', () => {
  it('l\'Étal royal couvre tout de suite celui qui le lance, puis ses alliés au début de leur tour', () => {
    const e = scene('bouchevalier', ['bouchevalier.chef-d-oeuvre-l-etal-royal'], { ami: true });
    L(e, 'moi', 'bouchevalier.chef-d-oeuvre-l-etal-royal', C(e, 'moi').case!);
    const givre = bouclier(e, 'moi');
    expect(givre).toBe(Math.round(40 * 1.3));   // au rang 3
    expect(bouclier(e, 'ami')).toBe(0);
    // Le reste de la manche : l'ami reçoit le sien en commençant son tour, et l'ennemi trouve le givre en place
    const vus: string[] = [];
    for (passer(e); actif(e)!.id !== 'moi'; passer(e)) {
      const id = actif(e)!.id;
      vus.push(id);
      expect(bouclier(e, id === 'm' ? 'moi' : id)).toBe(givre);
    }
    expect(vus.sort()).toEqual(['ami', 'm']);
  });

  it('la Grande Fournée renforce aussi ce qui cuit déjà, et une seule fois', () => {
    const G = 'levainqueur.chef-d-oeuvre-la-grande-fournee', F = 'levainqueur.fournee';
    const eclat = (ordre: string[]): number => {
      const e = scene('levainqueur', [F, G]);
      for (const s of ordre) L(e, 'moi', s, s === G ? C(e, 'moi').case! : [8, 7]);
      expect(e.sol.filter(o => o.quoi === 'fournee').map(o => o.renfort)).toEqual([ordre.length > 1 ? 1.5 : 1]);
      let total = 0;
      for (let i = 0; i < 6 && !total; i++) total = de(passer(e), 'degats').filter(x => x.cible === 'm').reduce((t, x) => t + x.perdu, 0);
      return total;
    };
    const seule = eclat([F]), avant = eclat([F, G]), apres = eclat([G, F]);
    expect(seule).toBeGreaterThan(0);
    for (const x of [avant, apres]) { expect(x / seule).toBeGreaterThan(1.2); expect(x / seule).toBeLessThan(1.85); }
  });

  it('le Glaçage tient en trois couches pendant le tour des ennemis, et son compte suit ses boucliers', () => {
    const e = scene('patissorcier', ['patissorcier.glacage'], { coup: 20 }), couches: [number, number][] = [];
    for (let tour = 0; tour < 4; tour++) {
      L(e, 'moi', 'patissorcier.glacage', C(e, 'moi').case!);
      passer(e);
      couches.push([C(e, 'moi').boucliers.length, etat(e, 'moi', 'nappe')!.couches]);
      if (tour < 3) passer(e);
    }
    expect(couches).toEqual([[1, 1], [2, 2], [3, 3], [3, 3]]);
    // Deux coups emportent deux couches ; le compte affiché descend avec elles
    L(e, 'm', 'coup', C(e, 'moi').case!);
    const plein = C(e, 'moi').boucliers.length;
    expect(etat(e, 'moi', 'nappe')!.couches).toBe(plein);
    expect(plein).toBeLessThan(4);
  });

  it('rien ne déplace celui qui s\'est mis en croûte, même pendant le tour des ennemis', () => {
    const e = scene('pateladin', ['pateladin.pate-en-croute']);
    L(e, 'moi', 'pateladin.pate-en-croute', C(e, 'moi').case!);
    passer(e);
    expect(etat(e, 'moi', 'plante')).toBeTruthy();
    expect(bouclier(e, 'moi')).toBeGreaterThan(0);
    passer(e); passer(e);
    expect(etat(e, 'moi', 'plante')).toBeFalsy();
  });
});

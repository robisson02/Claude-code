// Les pièces de métier : portées, elles changent un sort de la classe et sa déclinaison, partout où on le lit et où on le lance.
import { beforeEach, describe, expect, it } from 'vitest';
import { systeme } from '../../src/systeme';
import { combat } from '../../src/combat';
import { contenuCourant } from '../../src/donnees';
import { aiguiser } from '../../src/systeme/sorts';
import type { ObjetDef, SortDef } from '../../src/types/contenu';
import type { Artisan, Compte } from '../../src/types/etat';
import { combattre, creer, donner, ok, preparer, refus } from './contenu';

const SORT = 'levainqueur.sort-1', AUTRE = 'levainqueur.autre-1';
const piece = (id: string, emplacement: 'toque' | 'ceinture', sorts: NonNullable<ObjetDef['equipement']>['sorts'], o: Partial<ObjetDef> = {}): ObjetDef => ({
  id, nom: id, type: 'equipement', niveau: 1, prix: 0, texte: 'Essai.', icone: { forme: 'essai', couleurs: ['#888888'] },
  equipement: { emplacement, stats: { T: [5, 5] }, qualite: 'boss', condition: { classe: ['levainqueur'] }, sorts }, ...o
});
let compte: Compte, a: Artisan;
beforeEach(() => {
  compte = preparer(f => {
    (f['communs/objets.json'] as ObjetDef[]).push(
      piece('toque-du-metier', 'toque', [{ sort: SORT, cm: -1 }]), piece('ceinture-du-metier', 'ceinture', [{ sort: SORT, force: 50 }, { sort: 'levainqueur.sort-2', rayon: 2 }]),
      { ...piece('toque-ordinaire', 'toque', undefined), equipement: { emplacement: 'toque', stats: { T: [5, 5] }, qualite: 'boss' } }
    );
  });
  a = creer(compte, { niveau: 12 });
});
const porter = (ref: string, qui = a) => systeme.equiper(qui, donner(qui, ref)[0]!);
const connu = (emplacement = 1) => systeme.sortsConnus(a).find(s => s.emplacement === emplacement)!;

describe('ce qu\'une pièce change', () => {
  it('au sort de base et à sa déclinaison, et rien au grimoire commun', () => {
    const avant = structuredClone([contenuCourant().sorts.get(SORT), contenuCourant().sorts.get(AUTRE)]);
    expect([connu().base.cm, connu().declinaison!.cm, connu().aiguise]).toEqual([3, 3, []]);
    ok(porter('toque-du-metier'));
    expect([connu().base.cm, connu().declinaison!.cm]).toEqual([2, 2]);
    expect(connu().aiguise.map(x => [x.objet.id, x.bonus.cm])).toEqual([['toque-du-metier', -1]]);
    expect(connu(2).base.cm).toBe(3);
    expect([contenuCourant().sorts.get(SORT), contenuCourant().sorts.get(AUTRE)]).toEqual(avant);
    ok(systeme.desequiper(a, 'toque'));
    expect(connu().base.cm).toBe(3);
  });
  it('les bonus de plusieurs pièces s\'ajoutent, chacun sur son sort', () => {
    ok(porter('toque-du-metier')); ok(porter('ceinture-du-metier'));
    const [b] = connu().base.effets;
    expect([connu().base.cm, b!.min, b!.max]).toEqual([2, 12, 15]);
    expect([connu(2).base.rayon.max, connu(2).declinaison!.rayon.max, connu(3).base.rayon.max]).toEqual([8, 8, 6]);
  });
  it('en combat aussi', () => {
    ok(porter('toque-du-metier')); ok(porter('ceinture-du-metier'));
    const { etat } = combattre(compte, { jouer: false, monstres: ['mulot'] });
    ok(combat.commencer(etat));
    const s = etat.combattants.find(c => c.id === a.id)!.sorts.find(x => x.id === SORT)!;
    expect([s.cm, s.effets[0]!.min, combat.barre(etat, a.id).find(x => x.id === SORT)!.cm]).toEqual([2, 12, 2]);
  });
  it('seulement pour sa classe', () => {
    const autre = creer(compte, { nom: 'Paul', classe: 'patissorcier' });
    expect(refus(porter('toque-du-metier', autre))).toMatch(/réservé/);
  });
});

describe('les limites du bon sens', () => {
  const sort = (o: Partial<SortDef>): SortDef => ({ ...structuredClone(contenuCourant().sorts.get(SORT)!), ...o });
  it('jamais moins d\'un CM, ni de relance négative', () => {
    expect(aiguiser(sort({ cm: 1 }), [{ sort: SORT, cm: -1 }]).cm).toBe(1);
    expect(aiguiser(sort({ relance: 1 }), [{ sort: SORT, relance: -2 }]).relance).toBe(0);
    expect(aiguiser(sort({ relance: 3 }), [{ sort: SORT, relance: -1 }]).relance).toBe(2);
  });
  it('un sort qui revient déjà à chaque tour se lance une fois de plus, au lieu de rien', () => {
    const avec = (relance: number, coupe: number, parTour = 1) => { const s = aiguiser(sort({ relance, parTour }), [{ sort: SORT, relance: coupe }]); return [s.relance, s.parTour]; };
    expect(avec(3, -1)).toEqual([2, 1]);
    expect(avec(2, -1)).toEqual([1, 1]);
    expect(avec(1, -1)).toEqual([0, 2]);
    expect(avec(3, -2)).toEqual([1, 1]);
    expect(avec(2, -2)).toEqual([0, 2]);
    expect(avec(1, -1, 0)).toEqual([0, 0]);
    // Seul face à une seule cible, la fois de plus doit servir aussi
    const cibles = (parCible: number, relance: number) => aiguiser(sort({ relance, parTour: 1, parCible }), [{ sort: SORT, relance: -1 }]).parCible;
    expect([cibles(1, 1), cibles(0, 1), cibles(1, 3)]).toEqual([2, 0, 1]);
  });
  it('un sort lancé sur soi reste sur soi, un sort sans limite par tour n\'en gagne pas', () => {
    expect(aiguiser(sort({ cible: 'soi', rayon: { min: 0, max: 0, modifiable: false } }), [{ sort: SORT, rayon: 2 }]).rayon.max).toBe(0);
    expect(aiguiser(sort({ parTour: 0 }), [{ sort: SORT, parTour: 1 }]).parTour).toBe(0);
    expect(aiguiser(sort({ parTour: 2 }), [{ sort: SORT, parTour: 1 }]).parTour).toBe(3);
  });
  it('sans la vue, et le même sort rendu deux fois est le même objet', () => {
    const s = sort({ vue: true }), bonus = [{ sort: SORT, sansVue: true }];
    expect(aiguiser(s, bonus).vue).toBe(false);
    expect(s.vue).toBe(true);
    expect(aiguiser(s, bonus)).toBe(aiguiser(s, bonus));
    expect(aiguiser(s, [])).toBe(s);
  });
});

it('« Équiper le meilleur » choisit la pièce de métier plutôt que la même sans elle', () => {
  donner(a, 'toque-ordinaire'); donner(a, 'toque-du-metier');
  systeme.equiperMeilleur(a);
  expect(a.equipement.toque?.ref).toBe('toque-du-metier');
});

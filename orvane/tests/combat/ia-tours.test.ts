// L'ordinateur se sert de ses tours : bondir pour s'échapper, changer de place, ramener, attirer, passer dans le dos, poser un Ustensile, clouer sur place.
import assert from 'node:assert/strict';
import { beforeAll, describe, test } from 'vitest';
import { combat } from '../../src/combat';
import type { Etat } from '../../src/combat/interne';
import type { Case } from '../../src/types/commun';
import type { SortDef } from '../../src/types/contenu';
import { C, contenuEssai, D, de, eq, grille, jusqua, L, mk, ok, Sp, type ArtisanBrut, type MonstreBrut } from './fiches';

beforeAll(() => contenuEssai());

const rayon = (min: number, max: number) => ({ min, max, modifiable: false });
const griffe = (o: object = {}): SortDef => Sp({ id: 'griffe', cm: 3, parTour: 2, cible: 'ennemi', vue: true, rayon: rayon(1, 1), effets: [D(6)], ...o });
const fleche = (o: object = {}): SortDef => griffe({ id: 'fleche', rayon: rayon(1, 6), ...o });
/** Un artisan solide, qui frappe de près et bien plus fort qu'une bête : à peu près les forces du jeu au niveau 1. */
const cuisinier = (ou: Case, o: Partial<ArtisanBrut> = {}): ArtisanBrut => ({ id: 'a', case: ou, sorts: [griffe({ id: 'coup', effets: [D(16)] })], equipement: { victuailles: 500 }, ...o });
const bete = (id: string, ou: Case, o: Partial<MonstreBrut> = {}): MonstreBrut => ({ id, case: ou, victuailles: 400, cm: 6, pas: 3, ouverture: 0, sorts: [griffe()], ...o });
const scene = (artisans: ArtisanBrut[], monstres: MonstreBrut[], lignes = grille(16, 16)): Etat => mk({ lignes, artisans, monstres });
const joue = (e: Etat, id = 'm') => { jusqua(e, id); return ok(combat.iaJoue(e as never, id)); };
const lances = (evs: ReturnType<typeof joue>): string[] => de(evs, 'lancer').map(l => l.sortId!);
const ecart = (e: Etat, a = 'a', b = 'm'): number => combat.distance(C(e, a).case!, C(e, b).case!);

describe('s\'échapper', () => {
  const bond = Sp({ id: 'bond', cm: 2, parTour: 1, relance: 2, cible: 'caseLibre', touche: 'allies', rayon: rayon(1, 4), effets: [{ type: 'bond' }] });
  test('un tireur serré de près tire, puis bondit hors d\'atteinte', () => {
    const e = scene([cuisinier([8, 8])], [bete('m', [8, 7], { comportement: 'tire', sorts: [fleche(), bond] })]), evs = joue(e);
    assert.deepEqual(lances(evs), ['fleche', 'bond']);
    assert.ok(ecart(e) > 4, 'à ' + ecart(e) + ' cases');
  });
  test('loin de tous, il garde son bond', () => {
    const e = scene([cuisinier([8, 13])], [bete('m', [8, 7], { comportement: 'tire', sorts: [fleche(), bond] })]);
    assert.ok(!lances(joue(e)).includes('bond'));
  });
  test('trop loin pour tirer, il bondit vers sa cible', () => {
    const e = scene([cuisinier([8, 15], { sorts: [] })], [bete('m', [8, 1], { comportement: 'tire', pas: 1, sorts: [fleche({ rayon: rayon(1, 4) }), bond] })]), avant = ecart(e);
    assert.ok(lances(joue(e)).includes('bond'));
    assert.ok(ecart(e) < avant - 2);
  });
  test('un combattant de mêlée bondit vers l\'ennemi, puis frappe', () => {
    const e = scene([cuisinier([8, 14])], [bete('m', [8, 7], { comportement: 'colle', pas: 2, sorts: [griffe(), bond] })]);
    assert.deepEqual(lances(joue(e)).slice(0, 1), ['bond']);
    const f = scene([cuisinier([8, 12])], [bete('m', [8, 7], { comportement: 'colle', pas: 2, sorts: [griffe(), bond] })]);
    assert.deepEqual(lances(joue(f)), ['bond', 'griffe']);
  });
});

describe('changer de place', () => {
  const echange = (cible: 'allie' | 'ennemi') => Sp({ id: 'echange', cm: 2, parTour: 1, relance: 2, cible, touche: 'allies', rayon: rayon(1, 6), effets: [{ type: 'echange' }] });
  test('un tireur au contact prend la place d\'un ami solide', () => {
    const e = scene([cuisinier([8, 8])], [bete('m', [8, 7], { comportement: 'tire', sorts: [fleche(), echange('allie')] }), bete('gros', [8, 3], { pas: 1 })]);
    assert.ok(lances(joue(e)).includes('echange'));
    assert.equal(ecart(e, 'a', 'gros'), 1);
    assert.ok(ecart(e) >= 5);
  });
  test('un combattant de mêlée ne quitte pas l\'ennemi qu\'il tient', () => {
    const e = scene([cuisinier([8, 8])], [bete('m', [8, 7], { comportement: 'colle', sorts: [griffe(), echange('allie')] }), bete('autre', [8, 3], { comportement: 'tire', sorts: [fleche()] })]);
    assert.ok(!lances(joue(e)).includes('echange'));
  });
  test('un ennemi se retrouve au milieu des siens', () => {
    const e = scene([cuisinier([8, 12], { sorts: [fleche({ id: 'coup' })], comportement: 'tire' })], [bete('m', [8, 7], { comportement: 'soutien', sorts: [griffe(), echange('ennemi')] }), bete('b', [7, 7]), bete('c', [9, 7]), bete('d', [8, 6])]);
    assert.ok(lances(joue(e)).includes('echange'));
    assert.ok(eq(C(e, 'a').case, [8, 7]));
  });
});

describe('ramener et attirer', () => {
  const ramene = Sp({ id: 'ramene', cm: 2, parTour: 1, relance: 2, cible: 'allie', touche: 'allies', rayon: rayon(2, 8), effets: [{ type: 'ramene', cases: 6 }] });
  const attire = (o: object = {}) => Sp({ id: 'attire', cm: 2, parTour: 1, relance: 2, cible: 'ennemi', rayon: rayon(2, 7), effets: [{ type: 'attire', cases: 3 }], ...o });
  test('un ami mal en point revient à l\'abri, un ami solide reste au combat', () => {
    for (const [vie, attendu] of [[40, true], [400, false]] as const) {
      const e = scene([cuisinier([8, 13])], [bete('m', [8, 4], { comportement: 'soutien', pas: 0, sorts: [ramene] }), bete('b', [8, 12], { pas: 1 })]);
      jusqua(e, 'm');
      C(e, 'b').victuailles = vie;
      assert.equal(lances(joue(e)).includes('ramene'), attendu, vie + ' Victuailles');
    }
  });
  test('un combattant de mêlée tire l\'ennemi à lui, puis frappe', () => {
    const e = scene([cuisinier([8, 11])], [bete('m', [8, 7], { comportement: 'colle', pas: 0, sorts: [griffe(), attire()] })]);
    assert.deepEqual(lances(joue(e)), ['attire', 'griffe']);
  });
  test('un tireur n\'attire personne contre lui, sauf dans un piège', () => {
    const piege = Sp({ id: 'piege', cm: 1, cible: 'caseLibre', rayon: rayon(1, 9), effets: [{ type: 'pose', quoi: 'piege', tours: 0, zone: { forme: 'case', taille: 0 }, touche: 'ennemis', maitre: 0, effets: [D(60)] }] } as never);
    for (const avec of [false, true]) {
      const e = scene([cuisinier([8, 13], { id: 'moi', controle: 'ia', comportement: 'tire', sorts: [fleche({ cm: 5, parTour: 1 }), attire(), piege], equipement: { pas: 0 } })], [bete('m', [8, 7], { pas: 0, sorts: [] })]);
      jusqua(e, 'moi');
      if (avec) { L(e, 'moi', 'piege', [8, 9]); C(e, 'moi').cm = 2; }
      C(e, 'moi').sorts = C(e, 'moi').sorts.filter(s => s.id !== 'piege');
      const evs = joue(e, 'moi');
      assert.equal(lances(evs).includes('attire'), avec, avec ? 'avec un piège' : 'sans piège');
      if (avec) assert.ok(de(evs, 'degats').some(d => d.cible === 'm' && d.valeur! >= 60));
    }
  });
  test('attirer celui qui ne bougerait pas ne sert à rien', () => {
    const e = scene([cuisinier([8, 9])], [bete('m', [8, 8], { comportement: 'colle', pas: 0, sorts: [griffe(), attire({ rayon: rayon(1, 7) })] })]);
    assert.ok(!lances(joue(e)).includes('attire'));
  });
});

test('passer dans le dos d\'un ennemi hors d\'atteinte, puis le frapper', () => {
  const dos = Sp({ id: 'dos', cm: 2, parTour: 1, relance: 2, cible: 'ennemi', touche: 'allies', rayon: rayon(1, 6), effets: [{ type: 'dans-le-dos' }] });
  const e = scene([cuisinier([8, 13])], [bete('m', [8, 7], { comportement: 'embusque', pas: 1, sorts: [griffe(), dos] })]);
  const evs = joue(e);
  assert.deepEqual(lances(evs), ['dos', 'griffe']);
  assert.equal(de(evs, 'dans-le-dos').length, 1);
});

describe('clouer sur place', () => {
  // Trois CM : la flèche, ou la racine. Pas les deux.
  const racine = Sp({ id: 'racine', cm: 3, relance: 3, cible: 'ennemi', rayon: rayon(1, 6), effets: [{ type: 'etat', etat: 'enracine', tours: 1 }] });
  const duel = (loin: number, o: Partial<ArtisanBrut> = {}): Etat => scene([cuisinier([8, 1 + loin], o)], [bete('m', [8, 1], { comportement: 'tire', cm: 3, pas: 0, sorts: [fleche(), racine] })]);
  test('celui qui arriverait au contact au prochain tour', () => {
    assert.deepEqual(lances(joue(duel(4))), ['racine']);
  });
  test('celui qui est déjà là frapperait quand même : autant le blesser', () => {
    assert.deepEqual(lances(joue(duel(1))), ['fleche']);
  });
  test('celui qui tire de loin n\'a pas besoin de marcher non plus', () => {
    assert.deepEqual(lances(joue(duel(4, { sorts: [fleche({ id: 'arc', effets: [D(16)] })] }))), ['fleche']);
  });
});

describe('poser un Ustensile', () => {
  const pose = (touche: 'ennemis' | 'allies', effets: SortDef['effets']) => Sp({
    id: 'pose', cm: 3, parTour: 1, relance: 4, cible: 'caseLibre', touche, rayon: rayon(1, 3),
    effets: [{ type: 'pose', quoi: 'ustensile', victuailles: 80, tours: 3, zone: { forme: 'rond', taille: 1, tailleMin: 1 }, touche, maitre: 0, effets }]
  } as never);
  test('celui qui frappe, à côté d\'un ennemi', () => {
    const e = scene([cuisinier([8, 9], { id: 'moi', controle: 'ia', sorts: [fleche({ parTour: 1 }), pose('ennemis', [D(8)])], equipement: { pas: 0 } })], [bete('m', [8, 7], { pas: 0 })]), evs = joue(e, 'moi');
    const p = de(evs, 'pose')[0];
    assert.ok(p, 'rien de posé : ' + lances(evs));
    assert.equal(combat.distance(p.case, [8, 7]), 1);
  });
  test('celui qui protège, à côté des siens', () => {
    const e = scene([cuisinier([8, 10], { id: 'moi', controle: 'ia', comportement: 'soutien', sorts: [pose('allies', [{ type: 'bouclier', valeur: 60, tours: 2 }])] }), cuisinier([8, 8], { id: 'ami' })], [bete('m', [8, 7], { sorts: [griffe({ effets: [D(60)] })] })]), evs = joue(e, 'moi');
    const p = de(evs, 'pose')[0];
    assert.ok(p, 'rien de posé : ' + lances(evs));
    assert.ok(combat.distance(p.case, [8, 8]) === 1 || combat.distance(p.case, C(e, 'moi').case!) === 1);
  });
});

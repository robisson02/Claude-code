// La Hyène-Bric-à-Brac : les coups de cœur, la meute qui partage les coups, le fou rire, et des combats entiers de 1 à 4 artisans.
import assert from 'node:assert/strict';
import { beforeAll, describe, test } from 'vitest';
import { combat } from '../../src/combat';
import { distance } from '../../src/combat/base';
import type { Etat } from '../../src/combat/interne';
import type { Case } from '../../src/types/commun';
import type { BossDef } from '../../src/types/contenu';
import { combatDeBoss, toutInstaller } from './brigade';
import { actif, C, clair, D, de, grille, jouer, jusqua, L, mk, ok, passer, Sp, verifierEtat } from './fiches';

let FICHE: BossDef;
beforeAll(() => { FICHE = toutInstaller().boss.get('hyene-bric-a-brac')!; });

interface Memoire { coeurs: { case: Case; objet: string; fin: number }[]; achats: Record<string, number>; total: number; prochain: number; charge: number; defis: Record<string, boolean> }
const memoire = (e: Etat) => e.boss!.memoire as unknown as Memoire;
const HYENE = 'hyene-bric-a-brac', loin = { min: 0, max: 40, modifiable: false };
const petits = (e: Etat) => e.combattants.filter(c => c.vivant && c.monstre === 'rit-quiqui');
/** Une hyène paisible (sans sort ni Pas) et `n` artisans solides, loin d'elle. */
const face = (n = 1): Etat => {
  const g = combat.groupeBoss({ ...FICHE, sorts: [], pas: 0, gardes: [] } as BossDef, 1);
  g[0]!.case = [8, 3];
  return mk({
    lignes: grille(18, 18), departsA: [[3, 16], [13, 16], [9, 16], [10, 16]], graine: 4, boss: HYENE, prets: g,
    artisans: Array.from({ length: n }, (_, i) => ({
      id: 'abcd'[i]!, niveau: 89, case: ([[3, 16], [13, 16], [9, 16], [10, 16]] as Case[])[i]!, equipement: { victuailles: 9000, ouverture: 900 - 100 * i }, sorts: [
        Sp({ id: 'coup', cm: 1, rayon: loin, element: 'T', effets: [D(100, 'T')] }), Sp({ id: 'braise', cm: 1, rayon: loin, effets: [{ type: 'etat', etat: 'brule', tours: 2, valeur: 50 }] as never })
      ]
    }))
  });
};
const manche = (e: Etat, n: number) => { const evs = []; while (e.manche < n && e.phase === 'combat') evs.push(...passer(e)); return evs; };
/** Va à la manche `n` sans que personne ne craque. */
const sage = (e: Etat, n: number): void => { while (e.manche < n && e.phase === 'combat') { memoire(e).coeurs = []; passer(e); } };
/** Met un coup de cœur juste à côté de cet artisan (ou à deux cases), et finit son tour. */
const tenter = (e: Etat, id: string, d = 1) => {
  const m = memoire(e), a = C(e, id);
  jusqua(e, id);
  m.coeurs = [{ case: [a.case![0] + d, a.case![1]], objet: 'aucun', fin: 99 }];
  return passer(e);
};
/** Serre les petits contre leur mère, ou les envoie au loin. */
const ranger = (e: Etat, pres: number): void => petits(e).forEach((p, i) => { p.case = i < pres ? ([[8, 4], [9, 3], [7, 3], [8, 2]] as Case[])[i]! : [16 - i, 9]; });

describe('les coups de cœur', () => {
  test('un tas apparaît à deux cases au plus d\'un artisan, et s\'en va deux manches après', () => {
    const e = face();
    manche(e, 2);
    const k = memoire(e).coeurs[0]!;
    assert.ok(distance(k.case, C(e, 'a').case!) <= 2);
    assert.ok(e.sol.some(o => o.id === k.objet && o.aspect === 'coup-de-coeur'));
    assert.ok(e.boss!.annonces.some(x => x.id === 'tentation' && x.type === 'info' && x.cases.length > 1));
    C(e, 'a').case = [16, 1];
    manche(e, 4);
    assert.ok(!e.sol.some(o => o.id === k.objet));
  });
  test('finir son tour à côté : on craque ; à deux cases, on résiste', () => {
    for (const d of [1, 2]) {
      const e = face(), a = C(e, 'a'), base = a.cmBase;
      a.victuailles = 5000;
      tenter(e, 'a', d);
      assert.equal(memoire(e).total, d === 1 ? 1 : 0);
      assert.equal(a.victuailles > 5000, d === 1);
      jusqua(e, 'a');
      assert.equal(a.cm, d === 1 ? base - 1 : base);
      assert.equal(a.bonus.filter(b => b.carac === 'degatsPct').reduce((s, b) => s + b.valeur, 0), d === 1 ? 30 : 0);
      memoire(e).coeurs = [];
      passer(e); jusqua(e, 'a');
      assert.equal(a.cm, base, 'un seul tour');
      assert.equal(a.bonus.filter(b => b.carac === 'degatsPct').length, 0);
    }
  });
  test('un petit de plus tous les deux achats, et à chaque achat en phase 2', () => {
    const e = face(), n = petits(e).length;
    tenter(e, 'a');
    assert.equal(petits(e).length, n);
    tenter(e, 'a');
    assert.equal(petits(e).length, n + 1);
    petits(e).slice(1).forEach(p => { p.vivant = false; p.case = null; });
    e.boss!.phase = 2;
    tenter(e, 'a');
    assert.equal(petits(e).length, 2);
  });
});

describe('la meute', () => {
  test('20 % des coups par petit serré contre elle, trois au plus ; l\'aperçu le dit', () => {
    const plein = (() => { const e = face(); ranger(e, 0); jusqua(e, 'a'); return de(L(e, 'a', 'coup', C(e, HYENE).case!), 'degats')[0]!.valeur; })();
    for (const pres of [1, 2]) {
      const e = face();
      ranger(e, pres);
      jusqua(e, 'a');
      const a = combat.apercuSort(e as never, 'a', 'coup', C(e, HYENE).case!), d = de(L(e, 'a', 'coup', C(e, HYENE).case!), 'degats');
      assert.ok(a.ok);
      assert.equal(d[0]!.valeur, a.cibles[0]!.degats!.max);
      assert.equal(clair(d[0]!.raison!), 'La meute partage');
      assert.ok(Math.abs(d[0]!.valeur / plein - (1 - 0.2 * pres)) < 0.02);
      const parts = d.filter(x => clair(x.raison ?? '') === 'Sa part du coup');
      assert.equal(parts.length, pres);
      assert.ok(parts.every(x => x.valeur > 0 && x.cible !== HYENE));
    }
  });
  test('un Brûlé ne se partage pas', () => {
    const e = face();
    ranger(e, 2);
    jusqua(e, 'a');
    L(e, 'a', 'braise', C(e, HYENE).case!);
    assert.equal(de(manche(e, 2), 'degats').filter(x => clair(x.raison ?? '') === 'Sa part du coup').length, 0);
  });
  test('les petits reviennent se serrer contre leur mère', () => {
    const e = face();
    petits(e).forEach((p, i) => { p.case = [11 + i, 6]; });
    sage(e, 2);
    assert.ok(petits(e).every(p => distance(p.case!, C(e, HYENE).case!) <= 3), petits(e).map(p => p.case).join(' '));
  });
});

describe('le fou rire', () => {
  test('annoncé à la manche 2, il jette la meute sur celui qui a le plus craqué, et la mère reste seule', () => {
    const e = face(2);
    tenter(e, 'b');
    manche(e, 2);
    const a = e.boss!.annonces.find(x => x.id === 'rire')!;
    assert.deepEqual([a.type, a.tour, a.cases[0]], ['cible', 3, C(e, 'b').case]);
    memoire(e).coeurs = [];
    ranger(e, 0);
    petits(e).forEach((p, i) => { p.case = [11 + i, 11]; p.pas = 0; p.pasBase = 0; });
    const d = de(manche(e, 3), 'degats').filter(x => clair(x.raison ?? '') === 'La meute charge');
    assert.ok(d.length >= 1 && d.every(x => x.cible === 'b'));
    assert.ok(petits(e).every(p => distance(p.case!, C(e, 'b').case!) <= 3));
    assert.match(clair(e.boss!.consigne), /toute seule/);
    assert.equal(Object.keys(memoire(e).achats).length, 0, 'on repart de zéro');
  });
  test('si personne n\'a craqué, elle s\'étrangle et perd son tour', () => {
    const e = face();
    sage(e, 3);
    assert.ok(C(e, HYENE).etats.some(x => x.etat === 'etourdi'));
    assert.equal(memoire(e).charge, 0);
  });
  test('à la moitié de ses Victuailles : toutes les deux manches', () => {
    const e = face(), h = C(e, HYENE);
    ranger(e, 0);
    jusqua(e, 'a');
    h.victuailles = Math.floor(h.victuaillesMax / 2) + 1;
    assert.ok(de(L(e, 'a', 'coup', h.case!), 'boss-phase').some(x => x.phase === 2));
    manche(e, 3);
    assert.equal(memoire(e).prochain, 5);
  });
});

describe('les défis', () => {
  test('« Juste pour les yeux » casse au premier achat, « Allez, un dernier » vient au sixième', () => {
    const e = face(), m = memoire(e);
    assert.deepEqual([m.defis['juste-pour-les-yeux'], m.defis['allez-un-dernier']], [true, false]);
    for (let n = 1; n <= 6; n++) {
      tenter(e, 'a');
      assert.deepEqual([m.defis['juste-pour-les-yeux'], m.defis['allez-un-dernier']], [false, n >= 6]);
    }
  });
  test('« Rire jaune » : plus un petit près d\'elle quand le premier fou rire éclate', () => {
    for (const seule of [true, false]) {
      const e = face();
      sage(e, 2);
      petits(e).forEach((p, i) => { if (seule) { p.vivant = false; p.case = null; } else p.case = [8 + i, 4]; });
      sage(e, 3);
      assert.equal(memoire(e).defis['rire-jaune'], seule);
    }
  });
});

describe('des combats entiers', () => {
  for (const n of [1, 2, 3, 4]) test(n + (n > 1 ? ' artisans' : ' artisan') + ' : l\'IA finit le combat, sans avertissement ni état incohérent', () => {
    for (let g = 1; g <= 6; g++) {
      const e = combatDeBoss(FICHE, n, { graine: g });
      jouer(e, { surveiller: x => verifierEtat(x, n + ' artisans, graine ' + g + ', manche ' + x.manche) });
      assert.deepEqual(e.avertissements, []);
    }
  });
  test('reprise depuis le JSON à n\'importe quel tour : le même combat', () => {
    const e = combatDeBoss(FICHE, 3, { graine: 7 });
    let copie = JSON.parse(JSON.stringify(e)) as Etat;
    for (let i = 0; i < 80 && e.phase === 'combat'; i++) {
      ok(combat.iaJoue(e as never, actif(e)!.id));
      ok(combat.iaJoue(copie as never, actif(copie)!.id));
      assert.equal(JSON.stringify(copie), JSON.stringify(e));
      copie = JSON.parse(JSON.stringify(copie)) as Etat;
    }
  });
});

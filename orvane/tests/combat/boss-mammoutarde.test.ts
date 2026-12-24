// Le Mammoutarde : la moutarde au nez, l'éternuement et son recul, le mouchoir, le nuage qui aveugle, les croûtes de sel, et des combats entiers.
import assert from 'node:assert/strict';
import { beforeAll, describe, test } from 'vitest';
import { combat, combatPlus } from '../../src/combat';
import type { Etat } from '../../src/combat/interne';
import type { Case } from '../../src/types/commun';
import type { BossDef } from '../../src/types/contenu';
import { combatDeBoss, toutInstaller } from './brigade';
import { actif, C, clair, D, de, eq, grille, jouer, jusqua, L, mk, ok, passer, raison, Sp, verifierEtat } from './fiches';

let FICHE: BossDef;
beforeAll(() => { FICHE = toutInstaller().boss.get('mammoutarde')!; });

interface Memoire { nez: number; sel: number; sens: Case | null; second: boolean; atchoums: number; nuages: { cases: Case[] }[]; defis: Record<string, boolean> }
const memoire = (e: Etat) => e.boss!.memoire as unknown as Memoire;
const BOSS = 'mammoutarde', loin = { min: 0, max: 40, modifiable: false };
/** Le Mammoutarde en [9, 9], sans sort ni Pas à lui, et des artisans solides qui jouent avant lui. */
const face = (...cases: Case[]): Etat => {
  const g = combat.groupeBoss({ ...FICHE, sorts: [], gardes: [], pas: 0 } as BossDef, 1);
  g[0]!.case = [9, 9];
  return mk({
    lignes: grille(19, 19), departsA: cases, graine: 4, boss: BOSS, prets: g,
    artisans: cases.map((c, i) => ({
      id: 'abcd'[i]!, niveau: 176, case: c, equipement: { victuailles: 90000, ouverture: 900 - 100 * i }, sorts: [
        Sp({ id: 'coup', cm: 0, parTour: 0, rayon: loin, element: 'C', effets: [D(100, 'C')] }), Sp({ id: 'terre', cm: 0, parTour: 0, rayon: loin, element: 'T', effets: [D(10, 'T')] }),
        Sp({ id: 'rince', cm: 0, parTour: 0, rayon: loin, element: 'E', effets: [D(10, 'E')] }), Sp({ id: 'pousse', cm: 0, rayon: loin, element: 'C', effets: [{ type: 'pousse', cases: 1 }] })
      ]
    }))
  });
};
const boss = (e: Etat) => C(e, BOSS);
const manche = (e: Etat, n: number) => { const evs = []; while (e.manche < n && e.phase === 'combat') evs.push(...passer(e)); return evs; };
const annonce = (e: Etat, id: string) => e.boss!.annonces.find(a => a.id === id);
const agir = (e: Etat, id: string, quoi: string) => combat.actionBoss(e as never, id, quoi);
const aveugle = (e: Etat, id: string) => C(e, id).etats.some(x => x.etat === 'aveugle');
/** La jauge à un cran du bord, puis un sort : pleine. */
const max = (e: Etat) => e.boss!.jauges.find(j => j.id === 'nez')!.max;
const remplir = (e: Etat, id = 'a') => { memoire(e).nez = max(e) - 1; L(e, id, 'coup', boss(e).case!); assert.equal(memoire(e).nez, max(e)); };
const dans = (cases: readonly Case[], c: Case) => cases.some(k => eq(k, c));

describe('la moutarde au nez', () => {
  test('un cran par sort qui le blesse, jamais plus que pleine ; un sort sans dégâts ne compte pas', () => {
    const e = face([9, 12]);
    L(e, 'a', 'coup', [9, 9]); L(e, 'a', 'coup', [9, 9]);
    assert.equal(memoire(e).nez, 2);
    L(e, 'a', 'pousse', [9, 9]);
    assert.equal(memoire(e).nez, 2);
    for (let i = 0; i < 8; i++) L(e, 'a', 'coup', boss(e).case!);
    assert.equal(memoire(e).nez, 6);
    assert.equal(e.boss!.jauges.find(j => j.id === 'nez')!.valeur, 6);
  });
  test('pleine : une manche pour réagir, il ne bouge plus ; puis il éternue devant lui, et la jauge se vide', () => {
    const e = face([9, 12], [12, 9]);
    remplir(e);
    assert.equal(annonce(e, 'atchoum'), undefined);
    manche(e, 2);
    const a = annonce(e, 'atchoum')!;
    assert.equal(a.tour, 3);
    assert.equal(a.type, 'danger');
    assert.ok(dans(a.cases, [9, 12]) && dans(a.cases, [13, 13]) && !dans(a.cases, [12, 9]) && !dans(a.cases, [9, 9]), 'devant, pas sur le côté');
    jusqua(e, BOSS);
    assert.equal(boss(e).pas, 0);
    const avant = boss(e).victuailles = Math.round(boss(e).victuaillesMax / 1.5), evs = manche(e, 3);
    assert.deepEqual(de(evs, 'degats').map(d => [d.cible, clair(d.raison!)]), [['a', 'En plein nuage']]);
    assert.equal(boss(e).victuailles - avant, Math.round(boss(e).victuaillesMax * 0.05), 'ça soulage');
    assert.deepEqual([memoire(e).nez, memoire(e).atchoums, e.boss!.annonces.length], [0, 1, 0]);
    verifierEtat(e);
  });
  test('il recule de 2 cases par croûte perdue, heurte qui est derrière, et regarde toujours devant', () => {
    const e = face([9, 11], [9, 6]);
    memoire(e).sel = 3;
    remplir(e);
    manche(e, 2);
    assert.deepEqual(annonce(e, 'recul')!.cases, [[9, 8], [9, 7], [9, 6], [9, 5]]);
    const evs = manche(e, 3);
    assert.ok(de(evs, 'degats').some(d => d.cible === 'b' && clair(d.raison!) === 'Il recule'));
    assert.deepEqual(boss(e).case, [9, 5]);
    assert.deepEqual(boss(e).orientation, [0, 1]);
    assert.ok(!aveugle(e, 'b'));
    verifierEtat(e);
  });
  test('poussé ou salé pendant qu\'il retient son souffle : l\'annonce suit', () => {
    const e = face([9, 12]);
    memoire(e).sel = 3;
    remplir(e);
    manche(e, 2);
    assert.equal(annonce(e, 'recul')!.cases.length, 4);
    ok(agir(e, 'a', 'saler'));
    assert.equal(annonce(e, 'recul')!.cases.length, 2);
    C(e, 'a').case = [6, 9];
    L(e, 'a', 'pousse', [9, 9]);
    assert.deepEqual(boss(e).case, [10, 9]);
    assert.ok(dans(annonce(e, 'atchoum')!.cases, [10, 13]) && !dans(annonce(e, 'atchoum')!.cases, [5, 13]));
    assert.equal(annonce(e, 'atchoum')!.tour, 3);
  });
});

describe('le mouchoir', () => {
  test('juste à côté, 2 CM : quatre crans de moins, l\'éternuement est annulé, et le mouchoir sèche 3 manches', () => {
    const e = face([9, 12]);
    remplir(e);
    manche(e, 2);
    assert.equal(raison(agir(e, 'a', 'moucher')), 'Va juste à côté de lui');
    C(e, 'a').case = [9, 10];
    const cm = C(e, 'a').cm;
    ok(agir(e, 'a', 'moucher'));
    assert.deepEqual([cm - C(e, 'a').cm, memoire(e).nez, e.boss!.annonces.length], [2, 2, 0]);
    assert.equal(raison(agir(e, 'a', 'moucher')), 'Ton mouchoir sèche encore 3 manches');
    assert.equal(de(manche(e, 4), 'degats').length, 0);
    assert.equal(memoire(e).atchoums, 0);
    assert.equal(raison(agir(e, 'a', 'moucher')), 'Ton mouchoir sèche encore 1 manche');
    manche(e, 5);
    assert.ok(combatPlus.actionsDuBoss(e as never, 'a').find(x => x.id === 'moucher')!.disponible);
  });
  test('phase 2 : il éternue deux fois de suite, sauf si on le mouche entre les deux', () => {
    for (const parade of [false, true]) {
      const e = face([9, 12]);
      boss(e).victuailles = Math.floor(boss(e).victuaillesMax / 2);
      remplir(e);
      assert.equal(e.boss!.phase, 2);
      manche(e, 3);
      assert.deepEqual([memoire(e).atchoums, memoire(e).second, annonce(e, 'atchoum')!.tour], [1, true, 4]);
      if (parade) { C(e, 'a').case = [boss(e).case![0], boss(e).case![1] + 1]; ok(agir(e, 'a', 'moucher')); }
      manche(e, 4);
      assert.equal(memoire(e).atchoums, parade ? 1 : 2);
      assert.equal(memoire(e).nez, parade ? 2 : 0);
      manche(e, 5);
      assert.equal(memoire(e).atchoums, parade ? 1 : 2, 'pas de troisième');
    }
  });
});

describe('le nuage', () => {
  test('il aveugle ; la moutarde reste une manche de plus et aveugle qui y commence son tour ; le défi est perdu', () => {
    const e = face([9, 12], [15, 9]);
    remplir(e);
    manche(e, 2);
    assert.equal(memoire(e).defis['sans-aveugle'], true);
    manche(e, 3);
    assert.ok(aveugle(e, 'a') && !aveugle(e, 'b'));
    assert.equal(memoire(e).defis['sans-aveugle'], false);
    assert.equal(e.sol.filter(o => o.aspect === 'danger-moutarde').length, 1);
    C(e, 'a').case = [3, 3];
    C(e, 'b').case = [9, 11];
    manche(e, 4);
    if (actif(e)!.id !== 'b') jusqua(e, 'b');
    assert.ok(aveugle(e, 'b') && !aveugle(e, 'a'));
    manche(e, 5);
    assert.equal(e.sol.filter(o => o.aspect === 'danger-moutarde').length, 0);
  });
  test('sur le côté, on ne risque rien : les deux défis tiennent, et le troisième éternuement perd le premier', () => {
    const e = face([12, 9], [9, 16]);
    for (let n = 1; n <= 3; n++) {
      C(e, 'a').case = [n % 2 ? 12 : 6, 9];
      C(e, 'b').case = [9, 18];
      memoire(e).nez = max(e);
      memoire(e).sel = 4;
      const m = e.manche;
      manche(e, m + 1);
      // Il s'est tourné vers le plus proche, qui passe sur son côté.
      C(e, 'a').case = [9, 8];
      manche(e, m + 2);
      assert.equal(memoire(e).atchoums, n);
      assert.equal(memoire(e).defis['avant-trois'], n < 3);
    }
    assert.equal(memoire(e).defis['sans-aveugle'], true);
  });
});

describe('les croûtes de sel', () => {
  test('à la fin de son tour, une vague en emporte une, sauf s\'il retient son souffle ; il gagne 1 Pas et 2 CM à chaque fois', () => {
    const e = face([9, 14]), { cmBase } = boss(e);
    for (const sel of [4, 3, 2, 1, 0, 0]) {
      jusqua(e, BOSS);
      assert.equal(memoire(e).sel, sel);
      assert.deepEqual([boss(e).cm, boss(e).pas], [cmBase + 2 * (4 - sel), 4 - sel]);
      passer(e);
    }
    const f = face([9, 14]);
    remplir(f);
    manche(f, 2);
    assert.equal(memoire(f).sel, 3);
    const { length } = annonce(f, 'recul')!.cases;
    jusqua(f, BOSS); passer(f);
    assert.deepEqual([memoire(f).sel, memoire(f).atchoums, length], [3, 1, 2]);
  });
  test('chacune lui épargne 8 % : l\'aperçu dit la même chose que le coup', () => {
    const e = face([9, 12]), prises = [4, 2, 0].map(sel => {
      memoire(e).sel = sel;
      const a = combat.apercuSort(e as never, 'a', 'coup', [9, 9]);
      assert.ok(a.ok);
      const d = de(L(e, 'a', 'coup', [9, 9]), 'degats')[0]!;
      assert.equal(d.valeur, a.cibles.find(c => c.id === BOSS)!.degats!.max);
      assert.equal(clair(d.raison ?? ''), sel ? 'Pris dans le sel' : '');
      return d.valeur;
    });
    assert.ok(Math.abs(prises[0]! - prises[2]! * 0.68) <= 1 && Math.abs(prises[1]! - prises[2]! * 0.84) <= 1, prises.join());
  });
  test('Terroir ou « Le saler » en remettent une, Eaudace en retire une : une fois par artisan et par manche', () => {
    const e = face([9, 14], [9, 16]);
    assert.equal(raison(agir(e, 'a', 'saler')), 'Il a déjà ses 4 croûtes de sel');
    memoire(e).sel = 2;
    L(e, 'a', 'terre', [9, 9]); L(e, 'a', 'terre', [9, 9]);
    assert.equal(memoire(e).sel, 3);
    assert.equal(raison(agir(e, 'a', 'saler')), 'Tu as déjà touché à son sel à cette manche');
    jusqua(e, 'b');
    memoire(e).sel = 3;
    L(e, 'b', 'rince', [9, 9]); L(e, 'b', 'rince', [9, 9]);
    assert.equal(memoire(e).sel, 2);
    manche(e, 2);
    const cm = C(e, 'a').cm;
    memoire(e).sel = 1;
    ok(agir(e, 'a', 'saler'));
    assert.deepEqual([memoire(e).sel, cm - C(e, 'a').cm], [2, 1]);
  });
});

describe('le combat entier', () => {
  for (const n of [1, 2, 3, 4]) test(n + (n > 1 ? ' artisans' : ' artisan') + ' : l\'IA finit le combat, sans avertissement ni état incohérent', () => {
    for (let g = 1; g <= 4; g++) {
      const e = combatDeBoss(FICHE, n, { graine: g });
      jouer(e, { surveiller: x => verifierEtat(x, n + ' artisans, graine ' + g + ', manche ' + x.manche) });
      assert.deepEqual(e.avertissements, []);
    }
  });
  test('reprise depuis le JSON à n\'importe quel tour : le même combat', () => {
    const e = combatDeBoss(FICHE, 3, { graine: 7 });
    let copie = JSON.parse(JSON.stringify(e)) as Etat;
    for (let i = 0; i < 70 && e.phase === 'combat'; i++) {
      ok(combat.iaJoue(e as never, actif(e)!.id));
      ok(combat.iaJoue(copie as never, actif(copie)!.id));
      assert.equal(JSON.stringify(copie), JSON.stringify(e));
      copie = JSON.parse(JSON.stringify(copie)) as Etat;
    }
  });
});

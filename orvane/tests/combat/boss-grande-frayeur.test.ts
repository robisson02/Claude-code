// La Grande Frayeur : planté quand il fait clair, le cri, la brume qu'on dissipe, les légumes qu'on apaise, et des combats entiers.
import assert from 'node:assert/strict';
import { beforeAll, describe, test } from 'vitest';
import { combat, combatPlus } from '../../src/combat';
import { distance } from '../../src/combat/base';
import type { Etat } from '../../src/combat/interne';
import type { Case } from '../../src/types/commun';
import type { BossDef } from '../../src/types/contenu';
import { combatDeBoss, toutInstaller } from './brigade';
import { actif, C, clair, D, de, eq, grille, jouer, jusqua, L, mk, ok, passer, raison, Sp, verifierEtat } from './fiches';

let FICHE: BossDef;
beforeAll(() => { FICHE = toutInstaller().boss.get('grande-frayeur')!; });

interface Memoire { lanternes: { case: Case; objet: string }[]; brume: boolean; flambees: number; apaises: number; bouches: string[]; defis: Record<string, boolean> }
const memoire = (e: Etat) => e.boss!.memoire as unknown as Memoire;
const EPOUVANTAIL = 'grande-frayeur', loin = { min: 0, max: 40, modifiable: false };
const legumes = (e: Etat) => e.combattants.filter(c => c.vivant && c.camp === 'monstres' && c.id !== EPOUVANTAIL);
const etat = (e: Etat, id: string, nom: string) => C(e, id).etats.some(x => x.etat === nom);
/** Un épouvantail sans sort et `n` artisans solides, qui jouent avant lui (`ouverture: 0` : après lui). */
const face = (n = 1, plus: Partial<BossDef> = {}, ouverture = 900): Etat => {
  const g = combat.groupeBoss({ ...FICHE, sorts: [], gardes: [], ...plus } as BossDef, 1);
  g[0]!.case = [8, 3];
  return mk({
    lignes: grille(18, 18), departsA: [[2, 16], [15, 16], [9, 16], [10, 16]], graine: 5, boss: EPOUVANTAIL, prets: g,
    artisans: Array.from({ length: n }, (_, i) => ({
      id: 'abcd'[i]!, niveau: 96, case: ([[2, 16], [15, 16], [9, 16], [10, 16]] as Case[])[i]!, equipement: { victuailles: 9000, ouverture: ouverture - 100 * i }, sorts: [
        Sp({ id: 'coup', cm: 1, rayon: loin, element: 'T', effets: [D(100, 'T')] }), Sp({ id: 'flamme', cm: 1, rayon: { min: 0, max: 40, modifiable: true }, element: 'F', effets: [D(10, 'F')] }),
        Sp({ id: 'pichet', cm: 1, rayon: { min: 0, max: 40, modifiable: true }, element: 'E', effets: [D(10, 'E')] })
      ]
    }))
  });
};
const manche = (e: Etat, n: number) => { const evs = []; while (e.manche < n && e.phase === 'combat') evs.push(...passer(e)); return evs; };
/** Pareil, mais les monstres jouent pour de bon. */
const mancheVive = (e: Etat, n: number) => { while (e.manche < n && e.phase === 'combat') { const q = actif(e)!; if (q.camp === 'monstres') ok(combat.iaJoue(e as never, q.id)); else passer(e); } };
/** Une case libre à côté d'une lanterne. */
const presDeLanterne = (e: Etat): Case => { const [x, y] = memoire(e).lanternes[0]!.case; return [x, y + 1]; };

describe('quand il fait clair', () => {
  test('il ne bouge pas d\'un pouce, même poussé', () => {
    const e = face(1, { sorts: FICHE.sorts });
    assert.ok(etat(e, EPOUVANTAIL, 'plante'));
    C(e, 'a').case = [8, 9];
    const avant = [...C(e, EPOUVANTAIL).case!];
    mancheVive(e, 2);
    assert.deepEqual(C(e, EPOUVANTAIL).case, avant);
  });
  test('son cri est annoncé une manche avant ; il touche et fait reculer de 2 cases ceux qui restent', () => {
    for (const pres of [true, false]) {
      const e = face(), a = e.boss!.annonces.find(x => x.id === 'cri')!;
      assert.deepEqual([a.type, a.tour, a.cases.length], ['danger', 2, 13]);
      C(e, 'a').case = pres ? [8, 5] : [8, 6];
      const d = de(manche(e, 2), 'degats').filter(x => x.cible === 'a');
      assert.equal(d.length, pres ? 1 : 0);
      assert.deepEqual(C(e, 'a').case, pres ? [8, 7] : [8, 6]);
      assert.equal(memoire(e).defis['meme-pas-peur'], !pres);
    }
  });
  test('oreilles bouchées : on ne recule pas, et on a bien moins mal', () => {
    const coups = [false, true].map(bouche => {
      const e = face();
      C(e, 'a').case = [8, 5];
      jusqua(e, 'a');
      if (bouche) { const cm = C(e, 'a').cm; ok(combat.actionBoss(e as never, 'a', 'boucher')); assert.equal(C(e, 'a').cm, cm - 1); assert.match(clair(raison(combat.actionBoss(e as never, 'a', 'boucher'))), /Hein/); }
      const d = de(manche(e, 2), 'degats').find(x => x.cible === 'a')!;
      assert.equal(eq(C(e, 'a').case, [8, 5]), bouche);
      assert.equal(memoire(e).defis['meme-pas-peur'], bouche);
      return d.valeur;
    });
    assert.ok(coups[1]! < coups[0]! * 0.6);
  });
});

describe('dans la brume', () => {
  test('manche 2 : il disparaît, tout le monde a 2 de Rayon, un légume sort de terre', () => {
    const e = face();
    manche(e, 2);
    assert.ok(memoire(e).brume && etat(e, EPOUVANTAIL, 'derobe') && etat(e, 'a', 'aveugle'));
    assert.equal(legumes(e).length, 1);
    assert.ok(e.sol.filter(o => o.aspect === 'lanterne-eteinte').length === 3 && !e.sol.some(o => o.aspect === 'lanterne-allumee'));
    legumes(e)[0]!.case = [2, 12];
    jusqua(e, 'a');
    assert.equal(combat.lancer(e as never, 'a', 'flamme', [2, 12]).ok, false, 'à quatre cases, c\'est trop loin');
    assert.ok(e.boss!.annonces.some(x => x.id === 'lanternes' && x.type === 'sur'));
  });
  test('un sort Flambée la dissipe et le fige ; un sort d\'Eaudace n\'y fait rien', () => {
    for (const sort of ['flamme', 'pichet']) {
      const e = face();
      manche(e, 2);
      jusqua(e, 'a');
      legumes(e)[0]!.case = [2, 15];
      L(e, 'a', sort, [2, 15]);
      const f = sort === 'flamme';
      assert.equal(memoire(e).brume, !f);
      assert.equal(etat(e, EPOUVANTAIL, 'etourdi'), f);
      assert.equal(etat(e, 'a', 'aveugle'), !f);
      assert.equal(etat(e, EPOUVANTAIL, 'derobe'), !f);
    }
  });
  test('rallumer une lanterne : 2 CM, à côté seulement, et une seule fois', () => {
    const e = face();
    manche(e, 2);
    jusqua(e, 'a');
    assert.match(clair(raison(combat.actionBoss(e as never, 'a', 'rallumer'))), /lanterne/);
    C(e, 'a').case = presDeLanterne(e);
    const cm = C(e, 'a').cm;
    ok(combat.actionBoss(e as never, 'a', 'rallumer'));
    assert.equal(C(e, 'a').cm, cm - 2);
    assert.ok(!memoire(e).brume && etat(e, EPOUVANTAIL, 'etourdi'));
    assert.ok(!combatPlus.actionsDuBoss(e as never, 'a').some(x => x.id === 'rallumer'));
  });
  test('figé : 30 % de dégâts en plus, son tour perdu, et pas de cri', () => {
    const e = face(1, {}, 0), i = C(e, EPOUVANTAIL);
    jusqua(e, 'a');
    const avant = de(L(e, 'a', 'coup', i.case!), 'degats')[0]!.valeur;
    manche(e, 2);
    jusqua(e, 'a');
    C(e, 'a').case = presDeLanterne(e);
    ok(combat.actionBoss(e as never, 'a', 'rallumer'));
    const a = combat.apercuSort(e as never, 'a', 'coup', i.case!), d = de(L(e, 'a', 'coup', i.case!), 'degats')[0]!;
    assert.ok(a.ok);
    assert.equal(d.valeur, a.cibles[0]!.degats!.max);
    assert.equal(clair(d.raison!), 'Figé en plein pas');
    assert.ok(Math.abs(d.valeur / avant - 1.3) < 0.03);
    manche(e, 3);
    assert.ok(!e.boss!.annonces.some(x => x.id === 'cri'));
  });
  test('personne ne la dissipe : elle se lève seule, et il reprend son souffle', () => {
    const e = face();
    manche(e, 3);
    assert.ok(!memoire(e).brume && !etat(e, EPOUVANTAIL, 'derobe') && !etat(e, 'a', 'aveugle'));
    assert.ok(e.boss!.annonces.some(x => x.id === 'cri' && x.tour === 4));
  });
  test('dans la brume il chasse : il finit au contact', () => {
    const e = face(1, { sorts: FICHE.sorts });
    C(e, 'a').case = [8, 7];
    mancheVive(e, 2);
    jusqua(e, EPOUVANTAIL);
    ok(combat.iaJoue(e as never, EPOUVANTAIL));
    assert.equal(distance(C(e, EPOUVANTAIL).case!, C(e, 'a').case!), 1);
  });
});

describe('les légumes', () => {
  test('entamé de moitié et à côté, il change de camp ; sinon le bouton reste gris', () => {
    const e = face();
    manche(e, 2);
    jusqua(e, 'a');
    const l = legumes(e)[0]!;
    l.case = [3, 16];
    assert.equal(combat.actionBoss(e as never, 'a', 'apaiser').ok, false);
    l.victuailles = Math.floor(l.victuaillesMax / 2);
    ok(combat.actionBoss(e as never, 'a', 'apaiser'));
    assert.deepEqual([l.camp, l.vivant, memoire(e).apaises], ['artisans', true, 1]);
    assert.equal(memoire(e).defis['retourner-sa-veste'], false);
  });
  test('un Légumancien y arrive à quatre cases', () => {
    for (const classe of ['legumancien', 'bouchevalier'] as const) {
      const e = face();
      manche(e, 2);
      jusqua(e, 'a');
      const l = legumes(e)[0]!;
      C(e, 'a').classe = classe;
      l.case = [6, 16];
      l.victuailles = 1;
      assert.equal(combat.actionBoss(e as never, 'a', 'apaiser').ok, classe === 'legumancien');
    }
  });
});

describe('les défis', () => {
  test('« Éclaircies » : trois brumes dissipées à la Flambée, pas à la lanterne', () => {
    for (const comment of ['flamme', 'lanterne']) {
      const e = face();
      for (let k = 1; k <= 3; k++) {
        manche(e, 2 * k);
        jusqua(e, 'a');
        if (comment === 'flamme') L(e, 'a', 'flamme', C(e, 'a').case!);
        else { C(e, 'a').case = presDeLanterne(e); ok(combat.actionBoss(e as never, 'a', 'rallumer')); }
        assert.equal(memoire(e).defis['eclaircies'], comment === 'flamme' && k === 3);
      }
    }
  });
  test('« Retourner sa veste » : au deuxième légume', () => {
    const e = face();
    for (let k = 1; k <= 2; k++) {
      manche(e, 2 * k);
      jusqua(e, 'a');
      const l = legumes(e)[0]!;
      l.case = [C(e, 'a').case![0] + 1, C(e, 'a').case![1]];
      l.victuailles = 1;
      ok(combat.actionBoss(e as never, 'a', 'apaiser'));
      assert.equal(memoire(e).defis['retourner-sa-veste'], k === 2);
    }
  });
});

describe('des combats entiers', () => {
  test('l\'ordinateur dissipe la brume', () => {
    let n = 0;
    for (let g = 1; g <= 4; g++) {
      const e = combatDeBoss(FICHE, 2, { graine: g });
      while (e.phase === 'combat') n += de(ok(combat.iaJoue(e as never, actif(e)!.id)), 'boss-effet').filter(x => x.effet === 'brume-dissipee').length;
    }
    assert.ok(n >= 8, String(n));
  });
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

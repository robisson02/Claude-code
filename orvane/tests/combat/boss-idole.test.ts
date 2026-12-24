// L'Idole : les arrivages et la course contre les Fidèles, les têtes de gondole à cautériser, et des combats entiers de 1 à 4 artisans.
import assert from 'node:assert/strict';
import { beforeAll, describe, test } from 'vitest';
import { combat, combatPlus } from '../../src/combat';
import type { Etat } from '../../src/combat/interne';
import type { Case } from '../../src/types/commun';
import type { BossDef } from '../../src/types/contenu';
import { combatDeBoss, toutInstaller } from './brigade';
import { actif, C, clair, D, de, eq, grille, jouer, jusqua, L, mk, ok, passer, raison, Sp, verifierEtat } from './fiches';

let FICHE: BossDef;
beforeAll(() => { FICHE = toutInstaller().boss.get('idole')!; });

interface Memoire { ombres: Case[]; sol: { case: Case; quoi: string; objet: string }[]; sac: string[]; pris: number; tetes: number; cous: number[]; entaille: number; defis: Record<string, boolean> }
const memoire = (e: Etat) => e.boss!.memoire as unknown as Memoire;
const IDOLE = 'idole', loin = { min: 0, max: 40, modifiable: false };
const fideles = (e: Etat) => e.combattants.filter(c => c.vivant && c.monstre === 'fidele-au-poste');
/** Une idole muette (sans sort) et `n` artisans solides au sud ; `fidele: false` renvoie les Fidèles chez eux. */
const face = (n = 1, fidele = false): Etat => {
  const g = combat.groupeBoss({ ...FICHE, sorts: [], gardes: [] } as BossDef, 1);
  g[0]!.case = [8, 3];
  const e = mk({
    lignes: grille(18, 18), departsA: [[7, 16], [8, 16], [9, 16], [10, 16]], graine: 3, boss: IDOLE, prets: g,
    artisans: Array.from({ length: n }, (_, i) => ({
      id: 'abcd'[i]!, niveau: 75, case: [7 + i, 16] as Case, equipement: { victuailles: 9000, ouverture: 900 - 100 * i }, sorts: [
        Sp({ id: 'coup', cm: 1, rayon: loin, element: 'T', effets: [D(100, 'T')] }), Sp({ id: 'flamme', cm: 1, rayon: loin, element: 'F', effets: [D(10, 'F')] })
      ]
    }))
  });
  if (!fidele) renvoyer(e);
  return e;
};
const renvoyer = (e: Etat): void => { for (const f of fideles(e)) { f.vivant = false; f.case = null; } };
const manche = (e: Etat, n: number) => { const evs = []; while (e.manche < n && e.phase === 'combat') evs.push(...passer(e)); return evs; };
/** Une case libre à côté. */
const acote = (e: Etat, c: Case): Case => ([[1, 0], [-1, 0], [0, 1], [0, -1]].map(d => [c[0] + d[0]!, c[1] + d[1]!] as Case)).find(k => !e.combattants.some(x => x.vivant && eq(x.case, k)))!;
/** Passe en phase 2 : deux têtes. */
const mivie = (e: Etat) => { const i = C(e, IDOLE); jusqua(e, 'a'); i.victuailles = Math.floor(i.victuaillesMax / 2) + 1; return L(e, 'a', 'coup', i.case!); };
/** Fait tomber une tête, d'un coup franc sur l'Idole. */
const couper = (e: Etat) => { memoire(e).entaille = C(e, IDOLE).victuaillesMax; return L(e, 'a', 'coup', C(e, IDOLE).case!); };

describe('les arrivages', () => {
  test('une ombre annonce l\'article, qui tombe à la manche suivante, au même endroit', () => {
    const e = face();
    const a = e.boss!.annonces.find(x => x.id === 'ombres')!, ombre = a.cases[0]!;
    assert.deepEqual([a.type, a.tour, a.cases.length], ['info', 2, 1]);
    manche(e, 2);
    assert.ok(eq(memoire(e).sol[0]!.case, ombre));
    assert.ok(e.sol.some(o => o.id === memoire(e).sol[0]!.objet && o.aspect === 'arrivage-' + memoire(e).sol[0]!.quoi));
  });
  test('chaque article sert une fois, dès qu\'on marche dessus', () => {
    for (const quoi of ['perceuse', 'palme', 'raclette', 'tapis']) {
      const e = face(), a = C(e, 'a');
      manche(e, 2);
      const m = memoire(e), s = m.sol[0]!;
      s.quoi = quoi;
      a.case = acote(e, s.case);
      a.victuailles = 5000;
      jusqua(e, 'a');
      const pas = a.pas, evs = ok(combat.deplacer(e as never, 'a', s.case));
      assert.equal(de(evs, 'soin').length, quoi === 'raclette' ? 2 : 1, 'le petit remontant est toujours là');
      if (quoi === 'perceuse') assert.ok(a.bonus.some(b => b.carac === 'degatsPct' && b.valeur === 50));
      if (quoi === 'palme') assert.equal(a.pas, pas - 1 + 2);
      if (quoi === 'tapis') assert.ok(a.boucliers.length > 0);
      assert.deepEqual([m.sol.length, m.pris], [0, 1]);
      assert.ok(!e.sol.some(o => o.id === s.objet));
    }
  });
  test('dessous, c\'est une bosse et l\'article ; à côté, ni l\'un ni l\'autre', () => {
    for (const dessous of [true, false]) {
      const e = face(), ombre = memoire(e).ombres[0]!;
      C(e, 'a').case = dessous ? ombre : acote(e, ombre);
      const evs = manche(e, 2);
      assert.equal(de(evs, 'degats').filter(d => d.cible === 'a' && clair(d.raison ?? '') === 'Reçu sur la tête').length, dessous ? 1 : 0);
      assert.equal(memoire(e).pris, dessous ? 1 : 0);
      assert.equal(memoire(e).sol.length, dessous ? 0 : 1);
    }
  });
  test('un Fidèle court au plus proche, l\'offre à l\'Idole et rentre chez lui', () => {
    const e = face(1, true), i = C(e, IDOLE), f = fideles(e)[0]!;
    manche(e, 2);
    const s = memoire(e).sol[0]!;
    f.case = acote(e, s.case);
    i.victuailles = Math.floor(i.victuaillesMax * 0.8);
    const avant = i.victuailles, evs = manche(e, 3);
    assert.ok(de(evs, 'soin').some(x => x.cible === IDOLE) && de(evs, 'boss-effet').some(x => clair(x.texte ?? '') === 'Une offrande !'));
    assert.ok(i.victuailles > avant && !memoire(e).sol.some(x => x.objet === s.objet));
    assert.equal(f.vivant, false);
    assert.equal(memoire(e).defis['rien-a-declarer'], true, 'ce que prend un Fidèle ne compte pas');
  });
  test('la statue ne bouge pas, même poussée', () => {
    const e = face(), i = C(e, IDOLE);
    assert.ok(i.etats.some(x => x.etat === 'plante'));
    manche(e, 4);
    assert.ok(eq(i.case, [8, 3]));
  });
});

describe('les têtes de gondole', () => {
  test('à la moitié, deux têtes poussent, puis chaque tête annonce une pierre', () => {
    const e = face(2);
    assert.ok(de(mivie(e), 'boss-phase').some(x => x.phase === 2));
    assert.equal(memoire(e).tetes, 2);
    const n = e.manche;
    manche(e, n + 1);
    const a = e.boss!.annonces.find(x => x.id === 'pierres')!;
    assert.deepEqual([a.type, a.tour], ['danger', n + 2]);
    for (const id of ['a', 'b']) assert.ok(a.cases.some(c => eq(c, C(e, id).case)));
    C(e, 'a').case = [1, 16];
    const touches = de(manche(e, n + 2), 'degats').filter(d => clair(d.raison ?? '') === 'Une pierre de gondole').map(d => d.cible);
    assert.deepEqual(touches, ['b'], 'qui a bougé n\'a rien');
  });
  test('un cou laissé à vif : deux têtes repoussent, après une manche entière pour réagir', () => {
    const e = face();
    mivie(e); couper(e);
    const n = e.manche;
    assert.deepEqual([memoire(e).tetes, memoire(e).cous.length], [1, 1]);
    manche(e, n + 1);
    assert.equal(memoire(e).tetes, 1);
    assert.match(clair(e.boss!.consigne), /fin de la manche/);
    manche(e, n + 2);
    assert.deepEqual([memoire(e).tetes, memoire(e).cous.length], [3, 0]);
    assert.equal(memoire(e).defis['une-seule-fois'], false);
  });
  test('cautériser, par un sort Flambée ou au chalumeau : rien ne repousse', () => {
    for (const comment of ['flamme', 'chalumeau']) {
      const e = face(), i = C(e, IDOLE);
      mivie(e); couper(e);
      const n = e.manche;
      if (comment === 'flamme') L(e, 'a', 'flamme', i.case!);
      else {
        assert.match(clair(combatPlus.actionsDuBoss(e as never, 'a')[0]!.raison!), /Approche-toi/);
        C(e, 'a').case = [8, 7];
        const cm = C(e, 'a').cm;
        ok(combat.actionBoss(e as never, 'a', 'cauteriser'));
        assert.equal(C(e, 'a').cm, cm - 2);
      }
      assert.equal(memoire(e).cous.length, 0);
      manche(e, n + 2);
      assert.equal(memoire(e).tetes, 1);
      assert.equal(memoire(e).defis['une-seule-fois'], true);
    }
  });
  test('le chalumeau n\'existe pas avant la phase 2, et reste gris sans cou à vif', () => {
    const e = face();
    jusqua(e, 'a');
    assert.equal(combatPlus.actionsDuBoss(e as never, 'a').length, 0);
    mivie(e);
    C(e, 'a').case = [8, 6];
    assert.match(clair(raison(combat.actionBoss(e as never, 'a', 'cauteriser'))), /Aucune tête/);
  });
  test('cinq têtes au plus, et le coup qui coupe ne cautérise pas', () => {
    const e = face();
    mivie(e);
    memoire(e).tetes = 5; memoire(e).entaille = C(e, IDOLE).victuaillesMax;
    L(e, 'a', 'flamme', C(e, IDOLE).case!);
    assert.equal(memoire(e).cous.length, 1);
    manche(e, e.manche + 2);
    assert.equal(memoire(e).tetes, 5);
  });
});

describe('les défis', () => {
  test('« Rien à déclarer » tombe au premier article, « Premier servi » vient au cinquième', () => {
    const e = face(), m = memoire(e);
    assert.deepEqual([m.defis['rien-a-declarer'], m.defis['premier-servi']], [true, false]);
    for (let n = 1; n <= 5; n++) {
      manche(e, n + 1);
      m.ombres = [];
      const s = m.sol[0]!;
      C(e, 'a').case = acote(e, s.case);
      jusqua(e, 'a');
      ok(combat.deplacer(e as never, 'a', s.case));
      assert.equal(m.defis['rien-a-declarer'], false);
      assert.equal(m.defis['premier-servi'], n >= 5);
      C(e, 'a').case = [1, 16];
      m.ombres = [[3 + n, 11]];
      renvoyer(e);
    }
  });
});

describe('des combats entiers', () => {
  test('l\'aperçu d\'un coup sur l\'Idole est le coup réel', () => {
    const e = face(), i = C(e, IDOLE), avant = i.victuailles;
    jusqua(e, 'a');
    const a = combat.apercuSort(e as never, 'a', 'coup', i.case!);
    L(e, 'a', 'coup', i.case!);
    assert.ok(a.ok);
    assert.equal(avant - i.victuailles, a.cibles[0]!.degats!.max);
  });
  test('l\'ordinateur cautérise et se sert au passage', () => {
    let pris = 0, brules = 0;
    for (let g = 1; g <= 4; g++) {
      const e = combatDeBoss(FICHE, 3, { graine: g });
      while (e.phase === 'combat') brules += de(ok(combat.iaJoue(e as never, actif(e)!.id)), 'boss-effet').filter(x => x.effet === 'feu-cauterise').length;
      pris += memoire(e).pris;
    }
    assert.ok(pris >= 4 && brules >= 2, pris + ' arrivages, ' + brules + ' cous');
  });
  for (const n of [1, 2, 3, 4]) test(n + (n > 1 ? ' artisans' : ' artisan') + ' : l\'IA finit le combat, sans avertissement ni état incohérent', () => {
    for (let g = 1; g <= 6; g++) {
      const e = combatDeBoss(FICHE, n, { graine: g });
      jouer(e, { surveiller: x => verifierEtat(x, n + ' artisans, graine ' + g + ', manche ' + x.manche) });
      assert.deepEqual(e.avertissements, []);
      assert.ok(e.manche < 40);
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

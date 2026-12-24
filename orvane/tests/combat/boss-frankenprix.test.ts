// Le Frankenprix : la foudre et les plaques, la place à prendre, les greffes, la livraison, et des combats entiers de 1 à 4 artisans.
import assert from 'node:assert/strict';
import { beforeAll, describe, test } from 'vitest';
import { combat, combatPlus } from '../../src/combat';
import { distance } from '../../src/combat/base';
import type { Etat } from '../../src/combat/interne';
import type { Evenement } from '../../src/combat/types';
import type { Case } from '../../src/types/commun';
import type { BossDef } from '../../src/types/contenu';
import { combatDeBoss, toutInstaller } from './brigade';
import { actif, C, clair, D, de, eq, grille, jouer, L, mk, ok, passer, raison, Sp, verifierEtat } from './fiches';

let FICHE: BossDef;
beforeAll(() => { FICHE = toutInstaller().boss.get('frankenprix')!; });

interface Memoire { tonneaux: { id: string; plaque: Case }[]; vise: number; foudre: number; prises: number; defis: Record<string, boolean> }
const memoire = (e: Etat) => e.boss!.memoire as unknown as Memoire;
const lui = (e: Etat) => C(e, 'frankenprix');
const plaque = (e: Etat): Case => memoire(e).tonneaux[memoire(e).vise]!.plaque;
const annonce = (e: Etat, id: string) => e.boss!.annonces.find(a => a.id === id);
/** Un Frankenprix sans sort, un artisan solide qui joue avant lui ; `garde` : un monstre de plus, en [2, 2]. */
const face = (o: { garde?: boolean; pas?: number; coup?: number } = {}): Etat => {
  const g = combat.groupeBoss({ ...FICHE, sorts: [], pas: o.pas ?? 5, gardes: o.garde ? FICHE.gardes.slice(0, 1) : [] }, 1);
  g.forEach((m, i) => { m.case = i ? [2, 2] : [8, 5]; });
  return mk({
    lignes: grille(18, 18), departsA: [[8, 14], [9, 14], [7, 14]], graine: 3, boss: 'frankenprix', prets: g,
    artisans: [{ id: 'a', niveau: 26, case: [8, 14], sorts: [Sp({ id: 'coup', cm: 1, effets: [D(o.coup ?? 10)] })], equipement: { victuailles: 9000, ouverture: 900 } }]
  });
};
const manche = (e: Etat, n: number): Evenement[] => { const evs: Evenement[] = []; while (e.manche < n && e.phase === 'combat') evs.push(...passer(e)); return evs; };
const aLui = (e: Etat): void => { while (actif(e)!.id !== 'frankenprix') passer(e); };
const jauger = (e: Etat, part: number) => { lui(e).victuailles = Math.floor(lui(e).victuaillesMax * part); };

describe('la foudre', () => {
  test('trois Para-Tonneaux plantés, une plaque dégagée au pied de chacun, et la première foudre annoncée d\'emblée', () => {
    for (let g = 1; g <= 6; g++) {
      const e = combatDeBoss(FICHE, 2, { graine: g }), m = memoire(e);
      assert.equal(m.tonneaux.length, 3);
      for (const t of m.tonneaux) {
        const c = C(e, t.id);
        assert.equal(distance(c.case!, t.plaque), 1);
        assert.ok(c.etats.some(x => x.etat === 'plante') && !e.frise.includes(c.id));
        assert.ok(e.sol.some(o => o.aspect === 'plaque' && eq(o.case, t.plaque)));
      }
      assert.equal(annonce(e, 'foudre')!.tour, 4);
      assert.deepEqual(annonce(e, 'foudre')!.cases, [plaque(e)]);
    }
  });
  test('juste avant, il court sur la plaque libre ; la foudre le soigne d\'un dixième', () => {
    const e = face(), p = plaque(e);
    manche(e, 3);
    assert.match(clair(e.boss!.consigne), /mets-toi sur la plaque avant lui/);
    assert.deepEqual(annonce(e, 'place')!.cases, [p]);
    lui(e).case = [p[0], p[1] - 4];
    jauger(e, 0.6);
    aLui(e);
    ok(combat.iaJoue(e as never, 'frankenprix'));
    // Dernier à jouer : la manche suivante a commencé, la foudre est tombée.
    assert.equal(e.manche, 4);
    assert.ok(eq(lui(e).case, p));
    assert.equal(lui(e).victuailles, Math.floor(lui(e).victuaillesMax * 0.6) + Math.round(lui(e).victuaillesMax * 0.1));
    assert.equal(annonce(e, 'foudre')!.tour, 7, 'la suivante est déjà annoncée');
    assert.ok(!eq(plaque(e), p), 'sur une autre plaque');
  });
  test('un artisan sur la plaque la prend à sa place, puis frappe moitié plus fort pendant un tour', () => {
    const e = face({ coup: 100 }), p = plaque(e), force = () => { const a = combat.apercuSort(e as never, 'a', 'coup', lui(e).case!); return a.ok ? a.cibles[0]!.degats!.max : 0; };
    const avant = force();
    manche(e, 3);
    C(e, 'a').case = p;
    passer(e);
    assert.equal(annonce(e, 'place'), undefined, 'la place est tenue');
    aLui(e);
    ok(combat.iaJoue(e as never, 'frankenprix'));
    assert.ok(!eq(lui(e).case, p));
    assert.equal(memoire(e).prises, 1);
    assert.ok(C(e, 'a').victuailles < C(e, 'a').victuaillesMax);
    while (actif(e)!.id !== 'a') passer(e);
    assert.ok(Math.abs(force() - avant * 1.5) <= 2, force() + ' au lieu de ' + avant);
    passer(e);
    while (actif(e)!.id !== 'a') passer(e);
    assert.equal(force(), avant);
  });
  test('personne sur la plaque : rien', () => {
    const e = face({ pas: 0 });
    jauger(e, 0.6);
    const v = lui(e).victuailles, evs = manche(e, 4);
    assert.ok(de(evs, 'boss-effet').some(x => x.effet === 'foudre' && clair(x.texte ?? '') === 'Crac ! Personne'));
    assert.equal(lui(e).victuailles, v);
    assert.equal(memoire(e).prises, 0);
  });
  test('Para-Tonneau abattu : la foudre reste chez elle, puis en vise un autre ; plus aucun, plus de foudre', () => {
    const e = face({ coup: 9000, pas: 0 }), abattre = (rang: number) => { while (actif(e)!.id !== 'a') passer(e); return L(e, 'a', 'coup', C(e, memoire(e).tonneaux[rang]!.id).case!); };
    const premier = memoire(e).vise;
    abattre(premier);
    assert.equal(annonce(e, 'foudre'), undefined);
    assert.equal(de(manche(e, 4), 'boss-effet').some(x => x.effet === 'foudre'), false);
    assert.ok(memoire(e).vise >= 0 && memoire(e).vise !== premier);
    assert.equal(annonce(e, 'foudre')!.tour, 7);
    for (const i of [0, 1, 2]) if (C(e, memoire(e).tonneaux[i]!.id).vivant) abattre(i);
    assert.match(clair(e.boss!.consigne), /plus de foudre/);
    assert.equal(e.boss!.jauges.some(j => j.id === 'orage'), false);
    assert.equal(de(manche(e, 12), 'boss-effet').some(x => x.effet === 'foudre'), false);
    verifierEtat(e);
  });
});

describe('prendre sa place', () => {
  const bouton = (e: Etat) => combatPlus.actionsDuBoss(e as never, 'a')[0];
  /** À `n` cases de la plaque, du côté opposé au Para-Tonneau. */
  const devant = (e: Etat, n: number): Case => { const p = plaque(e), t = C(e, memoire(e).tonneaux[memoire(e).vise]!.id).case!; return [p[0] + (p[0] - t[0]) * n, p[1] + (p[1] - t[1]) * n]; };
  test('le bouton : au contact, 2 CM, et la foudre change de cible', () => {
    const e = face(), p = plaque(e);
    assert.equal(bouton(e), undefined, 'pas de bouton tant qu\'il n\'y est pas');
    manche(e, 3);
    lui(e).case = p;
    C(e, 'a').case = devant(e, 2);
    assert.equal(bouton(e)!.disponible, false);
    assert.match(raison(combat.actionBoss(e as never, 'a', 'place')), /à côté du Frankenprix/);
    C(e, 'a').case = devant(e, 1);
    assert.equal(bouton(e)!.disponible, true);
    const cm = C(e, 'a').cm, evs = ok(combat.actionBoss(e as never, 'a', 'place'));
    assert.equal(de(evs, 'echange').length, 1);
    assert.equal(C(e, 'a').cm, cm - 2);
    assert.ok(eq(C(e, 'a').case, p) && eq(lui(e).case, devant(e, 1)));
    manche(e, 4);
    assert.equal(memoire(e).prises, 1);
    verifierEtat(e);
  });
  test('trois foudres prises : le défi « Coup de foudre »', () => {
    const e = face();
    for (const m of [3, 6, 9]) {
      assert.equal(memoire(e).defis['trois-foudres'], false);
      manche(e, m);
      C(e, 'a').case = plaque(e);
      manche(e, m + 1);
    }
    assert.equal(memoire(e).defis['trois-foudres'], true);
  });
  test('l\'ordinateur s\'y met tout seul : à pied, ou en prenant sa place', () => {
    const e = face(), p = plaque(e);
    manche(e, 3);
    C(e, 'a').case = devant(e, 3);
    ok(combat.iaJoue(e as never, 'a'));
    assert.ok(eq(C(e, 'a').case, p));
    const f = face(), q = plaque(f);
    manche(f, 2);
    aLui(f);
    lui(f).case = q;
    C(f, 'a').case = devant(f, 3);
    passer(f);
    assert.equal(de(ok(combat.iaJoue(f as never, 'a')), 'echange').length, 1);
    assert.ok(eq(C(f, 'a').case, q));
  });
});

describe('les greffes', () => {
  test('un monstre qui tombe à trois cases ou moins : il se soigne et garde un de ses sorts', () => {
    const e = face({ garde: true, coup: 9000 }), chat = e.combattants.find(c => c.monstre === 'chat-teaubriand')!;
    jauger(e, 0.6);
    chat.case = [8, 8];
    const v = lui(e).victuailles, evs = L(e, 'a', 'coup', [8, 8]);
    assert.ok(de(evs, 'boss-effet').some(x => x.effet === 'greffe-eclair'));
    assert.ok(lui(e).victuailles > v);
    assert.deepEqual(lui(e).sorts.map(s => s.id), [chat.sorts[0]!.id]);
    assert.equal(memoire(e).defis['sans-greffe'], false);
  });
  test('plus loin, ou un simple Para-Tonneau : aucune greffe', () => {
    const e = face({ garde: true, coup: 9000 }), chat = e.combattants.find(c => c.monstre === 'chat-teaubriand')!;
    chat.case = [8, 9];
    L(e, 'a', 'coup', [8, 9]);
    lui(e).case = plaque(e);
    L(e, 'a', 'coup', C(e, memoire(e).tonneaux[memoire(e).vise]!.id).case!);
    assert.equal(memoire(e).defis['sans-greffe'], true);
    assert.equal(lui(e).sorts.length, 0);
  });
  test('à la moitié, le Docteur livre une pièce hors de sa portée ; elle repart avec lui, et la brigade gagne', () => {
    const e = face({ coup: 20 });
    jauger(e, 0.5);
    const evs = L(e, 'a', 'coup', lui(e).case!), piece = C(e, de(evs, 'invoque')[0]!.id);
    assert.equal(de(evs, 'boss-phase')[0]!.phase, 2);
    assert.ok(distance(piece.case!, lui(e).case!) > 3);
    L(e, 'a', 'coup', lui(e).case!);
    assert.equal(e.combattants.filter(c => c.monstre === 'chat-teaubriand').length, 1, 'une seule livraison');
    lui(e).victuailles = 1;
    assert.equal(de(L(e, 'a', 'coup', lui(e).case!), 'fin')[0]!.vainqueur, 'artisans');
    verifierEtat(e);
  });
});

describe('des combats entiers', () => {
  for (const n of [1, 2, 3, 4]) test(n + (n > 1 ? ' artisans' : ' artisan') + ' : l\'IA finit le combat, sans avertissement ni état incohérent', () => {
    for (let g = 1; g <= 3; g++) {
      const e = combatDeBoss(FICHE, n, { graine: g });
      jouer(e, { surveiller: x => verifierEtat(x, n + ' artisans, graine ' + g + ', manche ' + x.manche) });
      assert.deepEqual(e.avertissements, []);
    }
  });
  test('reprise depuis le JSON à n\'importe quel tour : le même combat', () => {
    const e = combatDeBoss(FICHE, 3, { graine: 7 });
    let copie = JSON.parse(JSON.stringify(e)) as Etat;
    for (let i = 0; i < 50 && e.phase === 'combat'; i++) {
      ok(combat.iaJoue(e as never, actif(e)!.id));
      ok(combat.iaJoue(copie as never, actif(copie)!.id));
      assert.equal(JSON.stringify(copie), JSON.stringify(e));
      copie = JSON.parse(JSON.stringify(copie)) as Etat;
    }
  });
});

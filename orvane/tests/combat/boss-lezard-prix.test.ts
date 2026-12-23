// Le Lézard-Prix : l'ombre et le soleil, les queues, la tête et le dos, le Coup de soldes, et des combats entiers de 1 à 4 artisans.
import assert from 'node:assert/strict';
import { beforeAll, describe, test } from 'vitest';
import { combat } from '../../src/combat';
import type { Etat } from '../../src/combat/interne';
import type { Case } from '../../src/types/commun';
import { combatDeBoss } from './brigade';
import { actif, C, clair, contenuEssai, D, de, eq, grille, jouer, L, mk, ok, passer, Sp, verifierEtat } from './fiches';
import { BREBIS, LEZARD, QUEUE } from './fiches-boss';

beforeAll(() => contenuEssai({ monstres: [QUEUE, BREBIS], boss: [LEZARD], courbes: true }));

const queues = (e: Etat) => e.combattants.filter(c => c.vivant && c.monstre === 'queue-leurre-leurre');
const defis = (e: Etat) => e.boss!.memoire.defis as Record<string, boolean>;
const ombres = (e: Etat) => (e.boss!.memoire as { ombres: Case[] }).ombres;
/** Un artisan solide, un lézard paisible (sans sort), un muret en [8, 6] dont l'ombre couvre [9, 6] et [10, 6]. */
const face = (o: { lignes?: string[]; graine?: number; a?: Case; coup?: number } = {}): Etat => {
  const g = combat.groupeBoss({ ...LEZARD, sorts: [], pas: 0 }, 1);
  g[0]!.case = [8, 9];
  return mk({
    lignes: o.lignes ?? grille(18, 18).map((l, y) => (y === 6 ? l.slice(0, 8) + '#' + l.slice(9) : l)), departsA: [[8, 14], [9, 14], [7, 14]], graine: o.graine ?? 1, boss: 'lezard-prix', prets: g,
    artisans: [{ id: 'a', niveau: 47, case: o.a ?? [8, 14], sorts: [Sp({ id: 'coup', cm: 1, effets: [D(o.coup ?? 10)] })], equipement: { victuailles: 9000, ouverture: 900 } }]
  });
};
/** Fait perdre au lézard juste assez pour passer sous `reste` (part de ses Victuailles). */
const entamer = (e: Etat, reste: number) => { C(e, 'lezard-prix').victuailles = Math.floor(C(e, 'lezard-prix').victuaillesMax * reste) + 1; };
const auTourDuLezard = (e: Etat) => { const evs = []; for (let i = 0; i < 9; i++) { const x = passer(e); evs.push(...x); if (x.some(k => k.type === 'tour' && k.id === 'lezard-prix')) return evs; } throw new Error('le lézard ne joue pas'); };

describe('soleil et ombre', () => {
  test('l\'ombre tombe à droite des murets, et se voit au sol', () => {
    const e = face(), o = e.sol.find(x => x.aspect === 'ombre')!;
    for (const k of [[9, 6], [10, 6]] as Case[]) assert.ok(ombres(e).some(c => eq(c, k)));
    assert.equal(ombres(e).some(c => eq(c, [7, 6])), false);
    assert.equal(o.cases.length, ombres(e).length);
    assert.ok(o.texte);
  });
  test('une salle nue reçoit des murets isolés, loin des départs', () => {
    const e = face({ lignes: grille(18, 18) }), murs = Object.keys(e.carte.decors);
    assert.ok(murs.length >= 2 && ombres(e).length >= 8, murs.length + ' murets, ' + ombres(e).length + ' cases d\'ombre');
    for (const k of ombres(e)) assert.equal(e.carte.lignes[k[1]]![k[0]], '.');
    verifierEtat(e);
  });
  test('au soleil il gagne 1 CM ; à l\'ombre il perd 2 Pas et ne bronze pas', () => {
    const e = face(), cm = C(e, 'lezard-prix').cmBase;
    auTourDuLezard(e);
    if (actif(e)?.id !== 'lezard-prix') assert.fail();
    assert.equal(C(e, 'lezard-prix').cm, cm + 1);
    const f = face();
    C(f, 'lezard-prix').case = [9, 6];
    C(f, 'lezard-prix').pasBase = 4;
    const evs = auTourDuLezard(f);
    assert.equal(C(f, 'lezard-prix').cm, cm);
    assert.equal(C(f, 'lezard-prix').pas, 2);
    assert.ok(de(evs, 'boss-effet').some(x => x.effet === 'engourdi'));
  });
  test('à la fin de son tour il quitte l\'ombre, sauf si un artisan le serre', () => {
    const e = face();
    C(e, 'lezard-prix').case = [9, 6];
    auTourDuLezard(e); passer(e);
    assert.equal(ombres(e).some(c => eq(c, C(e, 'lezard-prix').case)), false);
    const f = face();
    C(f, 'lezard-prix').case = [9, 6];
    C(f, 'a').case = [9, 7];
    auTourDuLezard(f); passer(f);
    assert.ok(eq(C(f, 'lezard-prix').case, [9, 6]));
  });
});

describe('prix cassé', () => {
  test('sous 75 %, il file et laisse sa queue sur place ; la phase change', () => {
    const e = face(), lezard = C(e, 'lezard-prix');
    entamer(e, 0.75);
    const evs = L(e, 'a', 'coup', lezard.case!);
    assert.equal(queues(e).length, 1);
    assert.ok(eq(queues(e)[0]!.case, [8, 9]));
    assert.ok(!eq(lezard.case, [8, 9]));
    assert.equal(clair(de(evs, 'boss-phase')[0]!.nom), 'Prix cassé : −25 %');
    assert.equal(e.frise.includes(queues(e)[0]!.id), false, 'un leurre ne joue pas');
    verifierEtat(e);
  });
  test('un coup qui passe trois paliers laisse trois queues ; chaque palier ne sert qu\'une fois', () => {
    const e = face(), lezard = C(e, 'lezard-prix');
    entamer(e, 0.25);
    L(e, 'a', 'coup', lezard.case!);
    assert.equal(queues(e).length, 3);
    assert.equal(e.boss!.phase, 4);
    lezard.case = [8, 9];
    entamer(e, 0.5);
    L(e, 'a', 'coup', lezard.case!);
    assert.equal(queues(e).length, 3);
  });
  test('avec une queue, il reprend 3 % au soleil ; touché de face, rien', () => {
    const e = face(), lezard = C(e, 'lezard-prix');
    entamer(e, 0.6);
    L(e, 'a', 'coup', lezard.case!);
    (e.boss!.memoire as { tete: boolean }).tete = false;
    const soin = de(auTourDuLezard(e), 'soin').find(s => s.cible === 'lezard-prix')!;
    assert.equal(soin.brut, Math.round(lezard.victuaillesMax * 0.03));
    passer(e);
    const f = face();
    entamer(f, 0.6);
    L(f, 'a', 'coup', C(f, 'lezard-prix').case!);
    C(f, 'lezard-prix').orientation = [0, 1];
    C(f, 'lezard-prix').case = [8, 9]; queues(f)[0]!.case = [3, 3];
    L(f, 'a', 'coup', [8, 9]);
    assert.equal((f.boss!.memoire as { tete: boolean }).tete, true);
    assert.equal(de(auTourDuLezard(f), 'soin').length, 0);
    assert.equal((f.boss!.memoire as { tete: boolean }).tete, false, 'à refaire à chaque tour');
  });
  test('frapper une queue nourrit le lézard de la moitié et rate le défi', () => {
    const e = face(), lezard = C(e, 'lezard-prix');
    entamer(e, 0.6);
    L(e, 'a', 'coup', lezard.case!);
    assert.equal(defis(e)['sans-queue'], true);
    const avant = lezard.victuailles, evs = L(e, 'a', 'coup', queues(e)[0]!.case!);
    assert.equal(lezard.victuailles, avant + Math.round(de(evs, 'degats')[0]!.perdu / 2));
    assert.equal(defis(e)['sans-queue'], false);
    // Même quand la queue tombe.
    queues(e)[0]!.victuailles = 6;
    const avant2 = lezard.victuailles;
    L(e, 'a', 'coup', queues(e)[0]!.case!);
    assert.equal(queues(e).length, 0);
    assert.equal(lezard.victuailles, avant2 + 3);
    verifierEtat(e);
  });
  test('une queue se dessèche au bout de 3 manches', () => {
    const e = face();
    entamer(e, 0.6);
    L(e, 'a', 'coup', C(e, 'lezard-prix').case!);
    const m = e.manche;
    while (e.manche < m + 2) passer(e);
    assert.equal(queues(e).length, 1);
    while (e.manche < m + 3) passer(e);
    assert.equal(queues(e).length, 0);
  });
});

describe('la tête et le dos', () => {
  test('+25 % de face, la moitié de dos : dégâts, aperçu et raison', () => {
    const e = face({ coup: 100 }), lezard = C(e, 'lezard-prix'), frapper = (vers: Case) => {
      lezard.orientation = vers;
      const a = combat.apercuSort(e as never, 'a', 'coup', lezard.case!);
      assert.ok(a.ok);
      const prevu = a.cibles.find(c => c.id === 'lezard-prix')!, fait = de(L(e, 'a', 'coup', lezard.case!), 'degats')[0]!;
      assert.equal(fait.valeur, prevu.degats!.max);
      return fait;
    };
    const flanc = frapper([1, 0]), dos = frapper([0, -1]), tete = frapper([0, 1]);
    assert.equal(flanc.raison, undefined);
    assert.equal(clair(dos.raison!), 'Dos couvert d\'étiquettes');
    assert.equal(clair(tete.raison!), 'En pleine tête');
    assert.equal(dos.valeur, Math.floor(flanc.valeur / 2));
    assert.equal(tete.valeur, Math.floor(flanc.valeur * 1.25));
  });
  test('l\'IA fait le tour pour frapper à la tête', () => {
    const e = face({ a: [10, 9] });
    C(e, 'lezard-prix').orientation = [0, 1];
    C(e, 'a').sorts = [Sp({ id: 'coup', cm: 3, parTour: 1, vue: true, cible: 'ennemi', rayon: { min: 1, max: 1, modifiable: false }, effets: [D(400)] })] as never;
    C(e, 'a').pas = 6;
    const evs = ok(combat.iaJoue(e as never, 'a')), coup = de(evs, 'degats').find(d => d.cible === 'lezard-prix')!;
    assert.equal(clair(coup.raison!), 'En pleine tête');
  });
});

describe('le Coup de soldes', () => {
  const jusquaManche = (e: Etat, n: number) => { const evs = []; while (e.manche < n && e.phase === 'combat') evs.push(...passer(e)); return evs; };
  test('annoncé à la manche 3 avec les cases sûres ; à la 4, il brûle qui est au soleil', () => {
    const e = face();
    jusquaManche(e, 3);
    const a = e.boss!.annonces.find(x => x.id === 'soleil')!;
    assert.equal(a.type, 'sur');
    assert.equal(a.tour, 4);
    assert.equal(a.cases.length, ombres(e).length);
    const evs = jusquaManche(e, 4), d = de(evs, 'degats').find(x => x.cible === 'a' && x.raison === 'En plein soleil')!;
    assert.ok(d && d.perdu > 0);
    assert.ok(C(e, 'a').etats.some(x => x.etat === 'brule' && x.valeur === Math.round(C(e, 'lezard-prix').interne.reference!.degats / 4)), 'un Brûlé à l\'échelle du boss');
    assert.equal(e.boss!.annonces.length, 0);
  });
  test('à l\'ombre, rien', () => {
    const e = face();
    jusquaManche(e, 3);
    C(e, 'a').case = [9, 6];
    assert.equal(de(jusquaManche(e, 4), 'degats').filter(x => x.cible === 'a').length, 0);
  });
});

describe('la fin', () => {
  test('vaincu à l\'ombre sans frapper une queue : les défis sont notés, les queues s\'en vont', () => {
    const e = face(), lezard = C(e, 'lezard-prix');
    entamer(e, 0.5);
    L(e, 'a', 'coup', lezard.case!);
    lezard.case = [9, 6];
    lezard.victuailles = 1;
    const evs = L(e, 'a', 'coup', [9, 6]);
    assert.equal(de(evs, 'fin')[0]!.vainqueur, 'artisans');
    assert.deepEqual(defis(e), { 'sans-pain': true, 'sans-queue': true, 'a-l-ombre': true });
    verifierEtat(e);
  });
  for (const n of [1, 2, 3, 4]) test(n + (n > 1 ? ' artisans' : ' artisan') + ' : l\'IA finit le combat, sans avertissement ni état incohérent', () => {
    for (let g = 1; g <= 6; g++) {
      const e = combatDeBoss(LEZARD, n, { graine: g });
      jouer(e, { surveiller: x => verifierEtat(x, n + ' artisans, graine ' + g + ', manche ' + x.manche) });
      assert.deepEqual(e.avertissements, []);
    }
  });
  test('reprise depuis le JSON à n\'importe quel tour : le même combat', () => {
    const e = combatDeBoss(LEZARD, 3, { graine: 7 });
    let copie = JSON.parse(JSON.stringify(e)) as Etat;
    for (let i = 0; i < 80 && e.phase === 'combat'; i++) {
      ok(combat.iaJoue(e as never, actif(e)!.id));
      ok(combat.iaJoue(copie as never, actif(copie)!.id));
      assert.equal(JSON.stringify(copie), JSON.stringify(e));
      copie = JSON.parse(JSON.stringify(copie)) as Etat;
    }
  });
});

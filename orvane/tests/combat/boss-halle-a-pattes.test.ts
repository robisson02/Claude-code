// La Halle-à-Pattes : les empreintes et la marche, le parking et les étals, les pattes, et des combats entiers.
import assert from 'node:assert/strict';
import { beforeAll, describe, test } from 'vitest';
import { combat, combatPlus } from '../../src/combat';
import type { Etat } from '../../src/combat/interne';
import type { Case } from '../../src/types/commun';
import type { BossDef } from '../../src/types/contenu';
import { combatDeBoss, toutInstaller } from './brigade';
import { actif, C, clair, D, de, eq, grille, jouer, jusqua, L, mk, ok, passer, raison, refusIntact, Sp, V, verifierEtat } from './fiches';

let FICHE: BossDef;
beforeAll(() => { FICHE = toutInstaller().boss.get('halle-a-pattes')!; });

interface Pose { case: Case; objet: string }
interface Memoire { route: Case[]; sens: Case; parking: Pose[]; etals: Pose[]; pattes: [number, number]; releve: number; genoux: number; defis: Record<string, boolean> }
const memoire = (e: Etat) => e.boss!.memoire as unknown as Memoire;
const HALLE = 'halle-a-pattes', loin = { min: 0, max: 40, modifiable: false };
/** Une Halle sans sort au milieu de la salle, qui regarde vers le sud, et des artisans solides qui jouent avant elle. */
const face = (...cases: Case[]): Etat => {
  const g = combat.groupeBoss({ ...FICHE, sorts: [], gardes: [] } as BossDef, 1);
  g[0]!.case = [8, 8];
  const e = mk({
    lignes: grille(18, 18), departsA: cases, graine: 4, boss: HALLE, prets: g,
    artisans: cases.map((c, i) => ({
      id: 'abcd'[i]!, niveau: 112, case: c, equipement: { victuailles: 9000, ouverture: 900 - 100 * i }, sorts: [
        Sp({ id: 'outil', cm: 1, emplacement: 0, rayon: loin, element: 'E', effets: [D(100, 'E')] }), Sp({ id: 'coup', cm: 1, rayon: loin, element: 'E', effets: [D(100, 'E')] }),
        Sp({ id: 'pelle', cm: 1, rayon: loin, element: 'T', zone: { forme: 'croix', taille: 1 }, effets: [D(100, 'T')] })
      ]
    }))
  });
  tourner(e, [0, 1]);
  return e;
};
/** Elle regarde de ce côté-là, sans empreintes : elle ne marchera pas à la prochaine manche. */
const tourner = (e: Etat, sens: Case): void => { memoire(e).sens = sens; memoire(e).route = []; e.boss!.annonces = []; };
const manche = (e: Etat, n: number) => { const evs = []; while (e.manche < n && e.phase === 'combat') evs.push(...passer(e)); return evs; };
const parking = (e: Etat, ...cases: Case[]): void => {
  const modele = { ...JSON.parse(JSON.stringify(e.sol[0] ?? {})) };
  for (const c of cases) {
    const id = 'essai-' + c.join('-');
    e.sol.push({ ...modele, id, quoi: 'case-speciale', aspect: 'danger-parking', texte: 'Parking', poseur: HALLE, camp: 'monstres', case: c, cases: [c], effets: [], declenche: null, touche: 'ennemis', tours: 0, reste: 0, declenches: {}, sortId: null, nom: 'Parking', element: 'N', zone: { forme: 'case', taille: 0 }, cache: false, entite: null, origine: c, maitre: 0, emplacement: null, commis: null, renfort: null, bloque: false });
    memoire(e).parking.push({ case: c, objet: id });
  }
};
const silence = (e: Etat, id: string) => C(e, id).etats.some(x => x.etat === 'silence');

describe('la marche', () => {
  test('les empreintes sont annoncées une manche avant : trois cases tout droit, puis elle y va, et laisse du parking', () => {
    const e = face([8, 16]);
    manche(e, 2);
    const a = e.boss!.annonces.find(x => x.id === 'empreintes')!, route = memoire(e).route.map(c => [...c] as Case);
    assert.deepEqual([a.type, a.tour, a.cases.length], ['danger', 3, 3]);
    assert.deepEqual(route, [[8, 9], [8, 10], [8, 11]]);
    assert.deepEqual(C(e, HALLE).orientation, [0, 1]);
    manche(e, 3);
    assert.ok(eq(C(e, HALLE).case, [8, 11]));
    assert.deepEqual(memoire(e).parking.map(p => p.case), [[8, 8], [8, 9], [8, 10]]);
    assert.equal(e.sol.filter(o => o.aspect === 'danger-parking').length, 3);
  });
  test('qui reste sur sa route est piétiné et écarté ; à côté, rien', () => {
    const e = face([8, 10], [9, 9]);
    memoire(e).route = [[8, 9], [8, 10], [8, 11]];
    const evs = manche(e, 2), d = de(evs, 'degats').filter(x => x.source === HALLE);
    assert.deepEqual(d.map(x => [x.cible, clair(x.raison!)]), [['a', 'Piétiné']]);
    assert.ok(eq(C(e, HALLE).case, [8, 11]));
    assert.ok(![[8, 8], [8, 9], [8, 10], [8, 11]].some(c => eq(C(e, 'a').case, c as Case)));
    assert.ok(eq(C(e, 'b').case, [9, 9]));
  });
  test('à la moitié de ses Victuailles, elle tourne au bout et refait trois cases', () => {
    const e = face([14, 14]), h = C(e, HALLE);
    jusqua(e, 'a');
    h.victuailles = Math.floor(h.victuaillesMax / 2) + 1;
    assert.ok(de(L(e, 'a', 'coup', h.case!), 'boss-phase').some(x => x.phase === 2));
    manche(e, 2);
    const r = memoire(e).route;
    assert.equal(r.length, 6);
    assert.ok(r.slice(0, 3).every(c => c[0] === 8) !== r.slice(3).every(c => c[0] === r[2]![0]), 'un coude au bout de trois cases');
    assert.equal(new Set(r.map(c => c.join())).size, 6);
  });
  test('trop lourde : on ne la pousse pas', () => {
    const e = face([8, 10]);
    C(e, 'a').sorts.push({ ...C(e, 'a').sorts[1]!, id: 'pousse', effets: [{ type: 'pousse', cases: 3 }] } as never);
    L(e, 'a', 'pousse', [8, 8]);
    assert.ok(eq(C(e, HALLE).case, [8, 8]));
  });
});

describe('le parking et les étals', () => {
  test('debout dessus, il ne reste que le Coup d\'outil ; un pas plus loin, tout revient', () => {
    const e = face([5, 14]);
    parking(e, [6, 14], [7, 14]);
    V(e, 'a', [7, 14]);
    assert.ok(silence(e, 'a'));
    assert.match(refusIntact(e, () => combat.lancer(e as never, 'a', 'coup', [8, 8])), /Silence/);
    L(e, 'a', 'outil', [8, 8]);
    V(e, 'a', [7, 15]);
    assert.ok(!silence(e, 'a'));
    L(e, 'a', 'coup', [8, 8]);
  });
  test('un silence venu d\'ailleurs ne part pas en marchant', () => {
    const e = face([5, 14]);
    C(e, 'a').etats.push({ etat: 'silence', tours: 1, couches: 1, source: 'autre' } as never);
    V(e, 'a', [6, 14]);
    assert.ok(silence(e, 'a'));
  });
  test('garé au début de son tour : muet jusqu\'à ce qu\'il rouvre l\'étal, pour 2 CM', () => {
    const e = face([5, 14]);
    parking(e, [5, 14]);
    manche(e, 2);
    tourner(e, [0, 1]);
    assert.ok(silence(e, 'a'));
    const cm = C(e, 'a').cm;
    ok(combat.actionBoss(e as never, 'a', 'etal'));
    assert.deepEqual([silence(e, 'a'), cm - C(e, 'a').cm, memoire(e).parking.length, memoire(e).etals.length], [false, 2, 0, 1]);
    L(e, 'a', 'coup', [8, 8]);
  });
  test('à côté, ça marche aussi ; trop loin, le bouton dit pourquoi ; sans parking, pas de bouton', () => {
    const e = face([5, 14]);
    assert.deepEqual(combatPlus.actionsDuBoss(e as never, 'a'), []);
    parking(e, [6, 14], [9, 14]);
    ok(combat.actionBoss(e as never, 'a', 'etal'));
    assert.deepEqual(memoire(e).etals.map(p => p.case), [[6, 14]]);
    assert.match(clair(raison(combat.actionBoss(e as never, 'a', 'etal'))), /Pas de parking/);
  });
  test('un sort Terroir rouvre toutes les cases de sa zone ; un autre élément, non', () => {
    const e = face([5, 14]);
    parking(e, [10, 14], [11, 14], [10, 15], [13, 14]);
    L(e, 'a', 'coup', [10, 14]);
    assert.equal(memoire(e).etals.length, 0);
    L(e, 'a', 'pelle', [10, 14]);
    assert.deepEqual([memoire(e).etals.length, memoire(e).parking.map(p => p.case)], [3, [[13, 14]]]);
    assert.equal(e.sol.filter(o => o.aspect === 'etal-rouvert').length, 3);
  });
  test('finir son tour sur un étal rend des Victuailles ; elle repasse, et l\'étal est écrasé', () => {
    const e = face([8, 10]);
    parking(e, [8, 10]);
    ok(combat.actionBoss(e as never, 'a', 'etal'));
    C(e, 'a').victuailles -= 1000;
    memoire(e).route = [[8, 9], [8, 10], [8, 11]];
    const evs = passer(e);
    assert.ok(de(evs, 'soin').some(x => x.cible === 'a' && x.valeur > 0));
    manche(e, 2);
    assert.equal(memoire(e).etals.length, 0);
    assert.ok(memoire(e).parking.some(p => eq(p.case, [8, 10])));
  });
});

describe('les pattes', () => {
  test('debout, 40 % de dégâts en moins, comme l\'aperçu le dit ; à genoux, tout porte', () => {
    const e = face([14, 8]), h = C(e, HALLE), coup = () => de(L(e, 'a', 'coup', h.case!), 'degats')[0]!;
    const a = combat.apercuSort(e as never, 'a', 'coup', h.case!), debout = coup();
    assert.ok(a.ok);
    assert.equal(debout.valeur, a.cibles[0]!.degats!.max);
    assert.equal(clair(debout.raison!), 'Trop haute');
    coup(); coup();
    assert.ok(memoire(e).releve > 0);
    const genoux = coup();
    assert.ok(Math.abs(debout.valeur / genoux.valeur - 0.6) < 0.02);
    assert.equal(genoux.raison, undefined);
  });
  test('trois coups du même côté : à genoux ; deux de chaque côté, ou de face, rien', () => {
    const cote = (c: Case) => { const e = face(c); for (let i = 0; i < 3; i++) L(e, 'a', 'coup', [8, 8]); return e; };
    // Elle regarde au sud : l'est est à sa gauche, l'ouest à sa droite.
    assert.ok(memoire(cote([14, 8])).genoux === 1 && memoire(cote([2, 8])).genoux === 1);
    for (const c of [[8, 16], [8, 1]] as Case[]) assert.deepEqual([memoire(cote(c)).genoux, memoire(cote(c)).pattes], [0, [0, 0]]);
    const e = face([14, 8], [2, 8]);
    for (const id of ['a', 'b']) { jusqua(e, id); L(e, id, 'coup', [8, 8]); L(e, id, 'coup', [8, 8]); }
    assert.deepEqual([memoire(e).genoux, memoire(e).pattes], [0, [2, 2]]);
    assert.deepEqual(e.boss!.jauges.filter(j => j.id.startsWith('patte')).map(j => j.valeur), [2, 2]);
  });
  test('à genoux, elle perd son tour et ne marche plus ; elle se relève deux manches après', () => {
    const e = face([14, 8]);
    memoire(e).route = [[8, 9], [8, 10], [8, 11]];
    for (let i = 0; i < 3; i++) L(e, 'a', 'coup', [8, 8]);
    assert.ok(C(e, HALLE).etats.some(x => x.etat === 'etourdi'));
    assert.deepEqual([memoire(e).route.length, e.boss!.annonces.length], [0, 0]);
    manche(e, 2);
    assert.ok(eq(C(e, HALLE).case, [8, 8]) && memoire(e).releve === 3);
    manche(e, 3);
    assert.equal(memoire(e).releve, 0);
    assert.equal(memoire(e).route.length, 3, 'elle montre aussitôt sa prochaine route');
  });
});

describe('les défis', () => {
  test('« À genoux, la halle ! » au troisième agenouillement, pas avant', () => {
    const e = face([14, 8]);
    for (let n = 1; n <= 3; n++) {
      jusqua(e, 'a');
      memoire(e).releve = 0;
      const h = C(e, HALLE).case!;
      C(e, 'a').case = [h[0] + 5 > 17 ? h[0] - 5 : h[0] + 5, h[1]];
      tourner(e, [0, 1]);
      for (let i = 0; i < 3; i++) L(e, 'a', 'coup', h);
      assert.equal(memoire(e).genoux, n);
      assert.equal(memoire(e).defis['trois-genoux'], n === 3);
      passer(e);
    }
  });
  test('« Jamais garé » et « Jour de marché »', () => {
    const e = face([5, 14]);
    parking(e, [6, 14], [4, 14], [5, 13], [5, 15], [5, 14], [7, 14]);
    assert.equal(memoire(e).defis['jamais-gare'], true);
    L(e, 'a', 'pelle', [5, 14]);
    assert.deepEqual([memoire(e).etals.length, memoire(e).defis['cinq-etals']], [5, true]);
    V(e, 'a', [7, 14]);
    passer(e);
    assert.equal(memoire(e).defis['jamais-gare'], false);
  });
});

describe('des combats entiers', () => {
  test('garé, l\'ordinateur rouvre l\'étal avant de frapper', () => {
    const e = face([5, 14]);
    C(e, 'a').controle = 'ia';
    parking(e, [5, 14]);
    manche(e, 2);
    const evs = ok(combat.iaJoue(e as never, 'a'));
    assert.ok(de(evs, 'boss-effet').some(x => x.effet === 'promo-etal'));
    assert.ok(de(evs, 'degats').some(x => x.cible === HALLE));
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

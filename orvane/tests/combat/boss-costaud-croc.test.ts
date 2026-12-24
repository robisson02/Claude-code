// Le Costaud-Croc : la carte de membre, les écailles et le menton, le lot de trois, le bidon offert, les défis, et des combats entiers.
import assert from 'node:assert/strict';
import { beforeAll, describe, test } from 'vitest';
import { combat, combatPlus } from '../../src/combat';
import type { Etat } from '../../src/combat/interne';
import type { Evenement } from '../../src/combat/types';
import type { Case } from '../../src/types/commun';
import type { BossDef } from '../../src/types/contenu';
import { artisanType, combatDeBoss, toutInstaller } from './brigade';
import { actif, C, clair, D, de, eq, grille, jouer, jusqua, L, mk, ok, passer, raison, refusIntact, Sp, V, verifierEtat } from './fiches';

let FICHE: BossDef;
beforeAll(() => { FICHE = toutInstaller().boss.get('costaud-croc')!; });

interface Memoire { porteur: string | null; sol: string | null; sens: Case; menton: Case[]; defis: Record<string, boolean> }
const memoire = (e: Etat) => e.boss!.memoire as unknown as Memoire;
const CROC = 'costaud-croc', loin = { min: 0, max: 40, modifiable: false };
/** Un croco sans sort au milieu de la salle, tourné vers des artisans solides ; la carte attend à mi-chemin entre eux et lui. */
const face = (...cases: Case[]): Etat => {
  const g = combat.groupeBoss({ ...FICHE, sorts: [], gardes: [], pas: 0 } as BossDef, 1);
  g[0]!.case = [8, 8];
  return mk({
    lignes: grille(18, 18), departsA: cases, graine: 4, boss: CROC, prets: g,
    artisans: cases.map((c, i) => ({
      id: 'abcd'[i]!, niveau: 136, case: c, equipement: { victuailles: 9000, ouverture: 900 - 100 * i, pas: 3 }, sorts: [
        Sp({ id: 'coup', cm: 1, rayon: loin, element: 'E', effets: [D(100, 'E')] }), Sp({ id: 'zone', cm: 1, rayon: loin, element: 'E', zone: { forme: 'croix', taille: 1 }, effets: [D(100, 'E')] }),
        Sp({ id: 'braise', cm: 1, rayon: loin, element: 'F', effets: [{ type: 'etat', etat: 'brule', tours: 3, valeur: 50 }] as never })
      ]
    }))
  });
};
const manche = (e: Etat, n: number): Evenement[] => { const evs: Evenement[] = []; while (e.manche < n && e.phase === 'combat') evs.push(...passer(e)); return evs; };
const carte = (e: Etat, id: string) => ok(combat.actionBoss(e as never, id, 'carte'));
const bouton = (e: Etat, id: string) => combatPlus.actionsDuBoss(e as never, id)[0]!;
const coup = (e: Etat, id: string, sort = 'coup') => de(L(e, id, sort, C(e, CROC).case!), 'degats').find(x => x.cible === CROC)!;
const morsures = (evs: Evenement[], id: string) => de(evs, 'degats').filter(x => x.cible === id && /morsure/.test(clair(x.raison ?? ''))).length;
/** Poser quelqu'un sans passer par les règles. */
const mettre = (e: Etat, id: string, c: Case): void => { C(e, id).case = [...c] as Case; };
/** La case à `n` cases derrière lui, à l'opposé du menton. */
const derriere = (e: Etat, n: number): Case => [8 - memoire(e).sens[0] * n, 8 - memoire(e).sens[1] * n];

describe('la carte de membre', () => {
  test('sans elle, rien ne passe, comme l\'aperçu le dit ; avec elle, le croco le sent', () => {
    const e = face([2, 8]), h = C(e, CROC).case!, a = combat.apercuSort(e as never, 'a', 'zone', h), sans = coup(e, 'a', 'zone');
    assert.ok(a.ok);
    assert.deepEqual([a.cibles.find(x => x.id === CROC)!.degats?.max ?? 0, sans.perdu, clair(sans.raison!)], [0, 0, 'Réservé aux membres']);
    carte(e, 'a');
    assert.ok(coup(e, 'a', 'zone').perdu > 0);
  });
  test('la siffler coûte 2 CM, où qu\'elle soit ; elle quitte alors la salle', () => {
    const e = face([1, 1]), id = memoire(e).sol!, cm = C(e, 'a').cm;
    assert.deepEqual([clair(bouton(e, 'a').nom), bouton(e, 'a').cm], ['Siffler la carte', 2]);
    carte(e, 'a');
    assert.deepEqual([cm - C(e, 'a').cm, memoire(e).porteur, memoire(e).sol, C(e, id).vivant], [2, 'a', null, false]);
    assert.match(clair(bouton(e, 'a').raison!), /déjà dans ta poche/);
    assert.match(refusIntact(e, () => combat.actionBoss(e as never, 'a', 'carte')), /déjà dans ta poche/);
  });
  test('passer juste à côté d\'elle suffit, sans rien payer ; on ne la frappe pas', () => {
    const e = face([8, 16]), k = C(e, memoire(e).sol!);
    k.case = [5, 15];
    const evs = L(e, 'a', 'zone', k.case!), cm = C(e, 'a').cm;
    assert.deepEqual(de(evs, 'degats').map(x => [x.cible, x.perdu]), [[k.id, 0]]);
    V(e, 'a', [6, 16]);
    assert.equal(memoire(e).porteur, null);
    V(e, 'a', [6, 15]);
    assert.deepEqual([memoire(e).porteur, C(e, 'a').cm], ['a', cm]);
  });
  test('dans la poche d\'un ami, elle se prend pour 1 CM : lui ne peut plus rien, mais son Brûlé continue', () => {
    const e = face([2, 8], [14, 8]);
    carte(e, 'a');
    L(e, 'a', 'braise', [8, 8]);
    assert.equal(C(e, 'a').interne.interet, 1.5, 'toute la bande vise le porteur');
    jusqua(e, 'b');
    const cm = C(e, 'b').cm;
    assert.deepEqual([clair(bouton(e, 'b').nom), coup(e, 'b').perdu], ['Prendre la carte', 0]);
    carte(e, 'b');
    assert.deepEqual([cm - C(e, 'b').cm, memoire(e).porteur, C(e, 'a').interne.interet], [2, 'b', 1]);
    assert.ok(coup(e, 'b').perdu > 0);
    assert.ok(de(manche(e, 3), 'degats').some(x => x.cible === CROC && x.source === 'a' && x.perdu > 0), 'le Brûlé mord encore');
    jusqua(e, 'a');
    assert.equal(coup(e, 'a').perdu, 0);
  });
  test('par terre, elle trottine vers son maître, sans prendre une place sous le menton ; le porteur tombé la lâche', () => {
    const e = face([1, 16], [2, 16]), avant = C(e, memoire(e).sol!).case!;
    manche(e, 2);
    const apres = C(e, memoire(e).sol!).case!, d = (c: Case) => Math.abs(c[0] - 8) + Math.abs(c[1] - 8);
    assert.ok(d(apres) < d(avant));
    manche(e, 6);
    assert.ok(!memoire(e).menton.some(c => eq(c, C(e, memoire(e).sol!).case)));
    jusqua(e, 'a');
    carte(e, 'a');
    mettre(e, 'a', memoire(e).menton[3]!);
    C(e, 'a').victuailles = 1;
    e.boss!.annonces = [{ id: 'bidon', texte: '', type: 'danger', cases: [memoire(e).menton[3]!], tour: e.manche + 1 }];
    manche(e, 7);
    assert.ok(!C(e, 'a').vivant);
    assert.deepEqual([memoire(e).porteur, C(e, memoire(e).sol!).vivant], [null, true]);
  });
});

describe('le format géant', () => {
  test('un coup simple rebondit de moitié, un sort de zone passe ; sous le menton, tout passe, comme l\'aperçu', () => {
    const e = face([2, 8]);
    carte(e, 'a');
    const a = combat.apercuSort(e as never, 'a', 'coup', [8, 8]), simple = coup(e, 'a'), zone = coup(e, 'a', 'zone');
    assert.ok(a.ok);
    assert.deepEqual([a.cibles[0]!.degats!.max, clair(simple.raison!), zone.raison], [simple.valeur, 'Ça rebondit', undefined]);
    assert.ok(Math.abs(simple.valeur / zone.valeur - 0.5) < 0.02);
    for (const c of memoire(e).menton) {
      mettre(e, 'a', c);
      C(e, 'a').cm = 9;
      assert.equal(coup(e, 'a').valeur, zone.valeur);
    }
  });
  test('le menton : quatre cases devant lui, montrées au sol ; dos au mur, il se tourne vers la place libre', () => {
    const e = face([14, 8]);
    assert.deepEqual(memoire(e).menton, [[9, 8], [9, 9], [9, 7], [10, 8]]);
    assert.deepEqual(e.sol.filter(o => o.aspect === 'abri-menton').map(o => o.cases.length), [4]);
    C(e, CROC).case = [17, 8];
    manche(e, 2);
    assert.ok(memoire(e).menton.length === 4 && memoire(e).menton.every(c => c[0] <= 17));
    assert.equal(e.sol.filter(o => o.aspect === 'abri-menton').length, 1);
  });
});

describe('le lot de trois et le bidon offert', () => {
  test('annoncé à la manche 2, exécuté à la 3 : trois, deux, une ou aucune morsure selon la distance, et rien sous le menton', () => {
    const e = face([1, 1], [1, 2], [1, 3], [1, 4]);
    manche(e, 2);
    const A = e.boss!.annonces.filter(a => a.id.startsWith('lot'));
    assert.deepEqual(A.map(a => [a.type, a.tour]), [['danger', 3], ['danger', 3], ['danger', 3]]);
    assert.ok(A[0]!.cases.length > A[1]!.cases.length && A[1]!.cases.length > A[2]!.cases.length);
    assert.ok(!A.some(a => a.cases.some(c => memoire(e).menton.some(k => eq(k, c)))));
    ([derriere(e, 2), derriere(e, 4), memoire(e).menton[0]!, derriere(e, 6)] as Case[]).forEach((c, i) => mettre(e, 'abcd'[i]!, c));
    const evs = manche(e, 3);
    assert.deepEqual([...'abcd'].map(id => morsures(evs, id)), [3, 2, 0, 1]);
    assert.ok(eq(C(e, CROC).case, [8, 8]), 'il n\'a pas bougé');
    assert.equal(e.boss!.annonces.length, 0);
    assert.equal(manche(e, 5).filter(x => x.type === 'boss-annonce').length, 3, 'de nouveau à la manche 5');
  });
  test('le porteur mordu perd la carte, à trois cases au moins ; sous le menton, il la garde', () => {
    for (const garde of [false, true]) {
      const e = face([1, 1]);
      carte(e, 'a');
      manche(e, 2);
      mettre(e, 'a', garde ? memoire(e).menton[3]! : derriere(e, 4));
      const evs = manche(e, 3);
      assert.equal(memoire(e).porteur, garde ? 'a' : null);
      assert.equal(de(evs, 'boss-effet').some(x => x.effet === 'carte-envolee'), !garde);
    }
  });
  test('dans la seconde moitié, un bidon tombe sous le menton juste après les morsures ; avant, non', () => {
    const e = face([1, 1]), k = C(e, CROC);
    carte(e, 'a');
    manche(e, 3);
    assert.equal(e.boss!.annonces.length, 0);
    k.victuailles = Math.floor(k.victuaillesMax / 2) + 1;
    jusqua(e, 'a');
    assert.ok(de(L(e, 'a', 'zone', k.case!), 'boss-phase').some(x => x.phase === 2));
    manche(e, 6);
    const b = e.boss!.annonces;
    assert.deepEqual([b.map(a => a.id), b[0]!.cases], [['bidon'], memoire(e).menton]);
    mettre(e, 'a', memoire(e).menton[0]!);
    assert.deepEqual(de(manche(e, 7), 'degats').filter(x => x.cible === 'a').map(x => clair(x.raison ?? '')), ['Bidon offert']);
  });
});

describe('les défis', () => {
  test('« Toujours sur soi » : la carte par terre à la fin d\'une manche le fait rater', () => {
    const e = face([1, 1]), f = face([1, 1]);
    carte(e, 'a');
    manche(e, 2);
    manche(f, 2);
    assert.deepEqual([memoire(e).defis['carte-en-main'], memoire(f).defis['carte-en-main']], [true, false]);
  });
  test('« Tous au menton » : toute la brigade dessous à la fin d\'un tour, pas un de moins', () => {
    const e = face([1, 1], [1, 2]);
    jusqua(e, 'a');
    mettre(e, 'a', memoire(e).menton[0]!);
    passer(e);
    assert.equal(memoire(e).defis['sous-le-menton'], false);
    jusqua(e, 'b');
    mettre(e, 'a', memoire(e).menton[0]!);
    mettre(e, 'b', memoire(e).menton[3]!);
    passer(e);
    assert.equal(memoire(e).defis['sous-le-menton'], true);
  });
  test('« Pas de lot pour moi » : deux morsures passent, la troisième le fait rater', () => {
    for (const [n, tenu] of [[3, true], [2, false]] as [number, boolean][]) {
      const e = face([1, 1]);
      manche(e, 2);
      mettre(e, 'a', derriere(e, n));
      manche(e, 3);
      assert.equal(memoire(e).defis['sans-lot'], tenu);
    }
  });
});

describe('des combats entiers', () => {
  for (const n of [1, 2, 3, 4]) test(n + (n > 1 ? ' artisans' : ' artisan') + ' : l\'IA finit le combat, sans avertissement ni état incohérent', () => {
    for (let g = 1; g <= 5; g++) {
      const e = combatDeBoss(FICHE, n, { graine: g });
      jouer(e, { surveiller: x => verifierEtat(x, n + ' artisans, graine ' + g + ', manche ' + x.manche) });
      assert.deepEqual(e.avertissements, []);
      assert.ok(!e.combattants.some(c => c.vivant && c.monstre === 'carte-de-membre') || e.resultat!.vainqueur === 'monstres', 'la carte part avec son maître');
    }
  });
  // Le Fromagicien manque à l'appel : seul et joué par l'ordinateur, il perd contre lui le plus souvent, comme contre d'autres boss.
  test('seul, sept métiers sur huit le battent sous la main de l\'ordinateur', () => {
    const gagne = (classe: Parameters<typeof artisanType>[0]) => [1, 2, 3].some(g => {
      const e = combatDeBoss(FICHE, 1, { graine: g, brigade: [artisanType(classe, 136)] });
      jouer(e);
      return e.resultat!.vainqueur === 'artisans';
    });
    for (const c of ['bouchevalier', 'merlanceur', 'patissorcier', 'levainqueur', 'traitreur', 'legumancien', 'pateladin'] as const) assert.ok(gagne(c), c);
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

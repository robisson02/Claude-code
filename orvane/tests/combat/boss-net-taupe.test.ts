// La Net-Taupe : les taupinières, la plongée, le bouchon et la bosse, Prix nets, et des combats entiers de 1 à 4 artisans.
import assert from 'node:assert/strict';
import { beforeAll, describe, test } from 'vitest';
import { combat } from '../../src/combat';
import { distance, meme } from '../../src/combat/base';
import type { Etat } from '../../src/combat/interne';
import type { Case } from '../../src/types/commun';
import type { BossDef } from '../../src/types/contenu';
import { combatDeBoss, toutInstaller } from './brigade';
import { actif, C, clair, D, de, eq, grille, jouer, L, mk, ok, passer, Sp, verifierEtat } from './fiches';

let FICHE: BossDef;
beforeAll(() => { FICHE = toutInstaller().boss.get('net-taupe')!; });

interface Memoire { trous: { case: Case; sorties: number }[]; tremblent: Case[]; bouchons: number; defis: Record<string, boolean> }
const memoire = (e: Etat) => e.boss!.memoire as unknown as Memoire;
const TAUPE = 'net-taupe';
/** Une taupe paisible (sans sort) et `n` artisans solides, côte à côte au sud. */
const face = (n = 1, graine = 1): Etat => {
  const g = combat.groupeBoss({ ...FICHE, sorts: [], pas: 0, gardes: [] } as BossDef, 1);
  g[0]!.case = [8, 5];
  return mk({
    lignes: grille(18, 18), departsA: [[7, 13], [8, 13], [9, 13], [10, 13]], graine, boss: TAUPE, prets: g,
    artisans: Array.from({ length: n }, (_, i) => ({
      id: 'abcd'[i]!, niveau: 82, case: [7 + i, 13] as Case, equipement: { victuailles: 9000, ouverture: 900 - i * 100 },
      sorts: [Sp({ id: 'coup', cm: 1, rayon: { min: 0, max: 40, modifiable: false }, effets: [D(10)] }), Sp({ id: 'entrain', cm: 1, cible: 'soi', touche: 'allies', effets: [{ type: 'bonus', carac: 'degatsPct', valeur: 20, tours: 5 }] as never })]
    }))
  });
};
const manche = (e: Etat, n: number) => { const evs = []; while (e.manche < n && e.phase === 'combat') evs.push(...passer(e)); return evs; };

describe('les taupinières et la plongée', () => {
  test('six taupinières sont là dès la Mise en place, espacées et lisibles', () => {
    const e = face(), poses = e.sol.filter(o => o.aspect === 'taupiniere-marchande');
    assert.equal(poses.length, 6);
    for (const a of poses) for (const b of poses) assert.ok(a === b || distance(a.case, b.case) >= 4);
    assert.ok(poses.every(o => o.texte));
    assert.equal(e.boss!.jauges[0]!.id, 'prix-nets');
  });
  test('à la manche 2 elle plonge : invisible, intouchable, et la taupinière la plus proche tremble', () => {
    const e = face();
    manche(e, 2);
    const { tremblent, trous } = memoire(e), taupe = C(e, TAUPE);
    assert.equal(tremblent.length, 1);
    const loin = (c: Case) => distance(c, C(e, 'a').case!);
    assert.equal(loin(tremblent[0]!), Math.min(...trous.map(t => loin(t.case))));
    assert.equal(combat.vuePour(e as never, 'artisans').combattants.find(c => c.id === TAUPE)!.case, null);
    const [sortie, bouchon] = ['sortie', 'bouchon'].map(id => e.boss!.annonces.find(a => a.id === id)!);
    assert.deepEqual([sortie!.type, sortie!.tour, sortie!.cases.length], ['danger', 3, 4]);
    assert.deepEqual([bouchon!.type, bouchon!.tour, bouchon!.cases.length], ['sur', 3, 1]);
    const avant = taupe.victuailles;
    if (actif(e)!.id === 'a') { L(e, 'a', 'coup', taupe.case!); passer(e); }
    assert.equal(actif(e)!.id, TAUPE);
    assert.equal(taupe.victuailles, avant, 'sous terre, rien ne la touche');
    assert.equal(de(ok(combat.iaJoue(e as never, TAUPE)), 'lancer').length, 0, 'et elle ne lance rien');
  });
});

describe('la sortie', () => {
  test('taupinière libre : elle surgit et frappe les cases voisines, rien ailleurs', () => {
    for (const [dx, touche] of [[1, true], [2, false]] as const) {
      const e = face();
      manche(e, 2);
      const trou = memoire(e).tremblent[0]!, a = C(e, 'a');
      a.case = [trou[0] + dx, trou[1]];
      const evs = manche(e, 3), coup = de(evs, 'degats').find(d => d.cible === 'a');
      assert.equal(!!coup, touche);
      if (coup) assert.equal(clair(coup.raison!), 'Sortie de terre');
      assert.ok(eq(C(e, TAUPE).case, trou));
      assert.equal(e.sol.find(o => meme(o.case, trou))!.aspect, 'taupiniere-marchande-ouverte');
      assert.equal(C(e, TAUPE).etats.length, 0);
      assert.equal(e.boss!.annonces.length, 0);
      verifierEtat(e);
    }
  });
  test('taupinière bouchée : elle se cogne, perd 6 % et passe son tour, juste à côté', () => {
    const e = face();
    manche(e, 2);
    const trou = memoire(e).tremblent[0]!, taupe = C(e, TAUPE), avant = taupe.victuailles;
    C(e, 'a').case = [...trou];
    const evs = manche(e, 3);
    assert.equal(de(evs, 'degats').some(d => d.cible === 'a'), false);
    const bosse = de(evs, 'degats').find(d => d.cible === TAUPE)!;
    assert.equal(clair(bosse.raison!), 'Elle s\'est cognée');
    const reste = avant - taupe.victuailles, prevu = taupe.victuaillesMax * 0.06;
    assert.ok(Math.abs(reste - prevu) < prevu * 0.25, reste + ' pour ' + Math.round(prevu));
    assert.ok(taupe.etats.some(x => x.etat === 'etourdi'));
    assert.equal(distance(taupe.case!, trou), 1);
    assert.equal(memoire(e).bouchons, 1);
    const suite = manche(e, 4);
    assert.ok(de(suite, 'tour').every(t => t.id !== TAUPE) || de(suite, 'lancer').every(l => l.id !== TAUPE));
  });
  test('un monstre poussé sur le trou le bouche aussi, sans compter pour le défi', () => {
    const e = face(2);
    manche(e, 2);
    const trou = memoire(e).tremblent[0]!;
    C(e, 'b').genre = 'commis';
    C(e, 'b').case = [...trou];
    const evs = manche(e, 3);
    assert.ok(de(evs, 'boss-effet').some(x => x.effet === 'choc-bosse'));
    assert.equal(memoire(e).bouchons, 0);
  });
  test('à trois, deux taupinières tremblent : une seule bouchée, elle sort par l\'autre ; les deux, elle se cogne', () => {
    for (const bouches of [1, 2]) {
      const e = face(3);
      manche(e, 2);
      const t = memoire(e).tremblent;
      assert.equal(t.length, 2);
      const [un, deux] = [[...t[0]!], [...t[1]!]] as [Case, Case];
      C(e, 'a').case = un;
      if (bouches === 2) C(e, 'b').case = deux;
      const evs = manche(e, 3);
      assert.equal(de(evs, 'boss-effet').some(x => x.effet === 'choc-bosse'), bouches === 2);
      if (bouches === 1) assert.ok(eq(C(e, TAUPE).case, deux));
    }
  });
  test('à la moitié de ses Victuailles, la sortie frappe à deux cases', () => {
    const e = face(), taupe = C(e, TAUPE);
    taupe.victuailles = Math.floor(taupe.victuaillesMax / 2) + 1;
    const evs = L(e, 'a', 'coup', taupe.case!);
    assert.equal(de(evs, 'boss-phase')[0]!.phase, 2);
    manche(e, 2);
    const trou = memoire(e).tremblent[0]!;
    assert.ok(e.boss!.annonces.find(a => a.id === 'sortie')!.cases.length > 4);
    C(e, 'a').case = [trou[0] + (trou[0] > 8 ? -2 : 2), trou[1]];
    assert.ok(de(manche(e, 3), 'degats').some(d => d.cible === 'a'));
  });
});

describe('Prix nets', () => {
  test('en remontant elle efface bonus, boucliers, états, nappes et pièges des deux camps', () => {
    const e = face();
    manche(e, 2);
    const a = C(e, 'a'), taupe = C(e, TAUPE);
    while (actif(e)!.id !== 'a') passer(e);
    L(e, 'a', 'entrain', a.case!);
    for (const c of [a, taupe]) c.boucliers.push({ valeur: 50, reste: 5 } as never);
    a.etats.push({ etat: 'brule', reste: 5, valeur: 1, couches: 1 } as never);
    assert.ok(a.bonus.length && a.boucliers.length);
    manche(e, 3);
    for (const c of [a, taupe]) assert.deepEqual([c.bonus.length, c.boucliers.length, c.etats.length], [0, 0, 0], c.id);
  });
});

describe('les défis', () => {
  test('« Jamais deux fois la même sortie » : raté à la deuxième sortie par le même trou', () => {
    const e = face();
    manche(e, 2);
    const trou = memoire(e).trous.find(t => eq(t.case, memoire(e).tremblent[0]!))!;
    manche(e, 3);
    assert.deepEqual([trou.sorties, memoire(e).defis['jamais-deux-fois']], [1, true]);
    manche(e, 4);
    C(e, TAUPE).case = [0, 0];
    C(e, 'a').case = [trou.case[0], trou.case[1] + (trou.case[1] > 8 ? -1 : 1)];
    manche(e, 6);
    assert.deepEqual([trou.sorties, memoire(e).defis['jamais-deux-fois']], [2, false]);
  });
  test('« Rien qui dépasse » : un bonus lancé le rate, un coup non', () => {
    const e = face();
    while (actif(e)!.id !== 'a') passer(e);
    L(e, 'a', 'coup', C(e, TAUPE).case!);
    assert.equal(memoire(e).defis['rien-qui-depasse'], true);
    L(e, 'a', 'entrain', C(e, 'a').case!);
    assert.equal(memoire(e).defis['rien-qui-depasse'], false);
  });
  test('« Les pieds sur terre » : au troisième bouchon', () => {
    const e = face();
    for (const [plonge, sort] of [[2, 3], [5, 6], [8, 9]] as const) {
      assert.equal(memoire(e).defis['pieds-sur-terre'], false);
      manche(e, plonge);
      C(e, 'a').case = [...memoire(e).tremblent[0]!];
      manche(e, sort);
    }
    assert.equal(memoire(e).defis['pieds-sur-terre'], true);
  });
});

describe('des combats entiers', () => {
  test('sans ennemi en vue, l\'artisan de l\'ordinateur court se mettre sur la taupinière qui tremble', () => {
    const e = face();
    manche(e, 2);
    while (actif(e)!.id !== 'a') passer(e);
    const trou = memoire(e).tremblent[0]!;
    C(e, 'a').case = [trou[0] + (trou[0] > 8 ? -2 : 2), trou[1]];
    ok(combat.iaJoue(e as never, 'a'));
    assert.ok(e.manche > 2 || eq(C(e, 'a').case, trou), 'il est en ' + C(e, 'a').case);
    assert.equal(memoire(e).bouchons, e.manche > 2 ? 1 : 0);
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

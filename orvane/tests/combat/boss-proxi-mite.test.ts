// La Proxi-Mite : la lumière et les portes, le grignotage, les cocons, les défis, et des combats entiers de 1 à 4 artisans.
import assert from 'node:assert/strict';
import { beforeAll, describe, test } from 'vitest';
import { combat } from '../../src/combat';
import { distance } from '../../src/combat/base';
import type { Etat } from '../../src/combat/interne';
import type { Evenement } from '../../src/combat/types';
import type { Case } from '../../src/types/commun';
import type { BossDef } from '../../src/types/contenu';
import { combatDeBoss, salle, toutInstaller } from './brigade';
import { actif, C, clair, D, de, eq, grille, jouer, L, mk, ok, passer, Sp, verifierEtat } from './fiches';

let MITE: BossDef;
beforeAll(() => { MITE = toutInstaller().boss.get('proxi-mite')!; });

interface Memoire { portes: Case[]; rang: number; lumiere: Case[]; cocons: { id: string; reste: number }[]; defis: Record<string, boolean> }
const memoire = (e: Etat) => e.boss!.memoire as unknown as Memoire;
const mite = (e: Etat) => C(e, 'proxi-mite');
const debout = (e: Etat, monstre: string) => e.combattants.filter(c => c.vivant && c.monstre === monstre);
const dedans = (cases: readonly Case[], c: Case | null) => cases.some(k => eq(k, c));
/** Une mite sans dents (aucun sort) en [8, 9], un artisan solide qui joue avant elle, une salle nue. */
const face = (o: { a?: Case; b?: boolean; graine?: number } = {}): Etat => {
  const g = combat.groupeBoss({ ...MITE, sorts: [] }, 1), sorts = [Sp({ id: 'coup', cm: 1, effets: [D(10)] })];
  g[0]!.case = [8, 9];
  return mk({
    lignes: grille(18, 18), departsA: [[8, 14], [9, 14], [7, 14]], graine: o.graine ?? 1, boss: 'proxi-mite', prets: g,
    artisans: [{ id: 'a', niveau: 12, case: o.a ?? [8, 14], sorts, equipement: { victuailles: 5000, ouverture: 900 } }, ...(o.b ? [{ id: 'b', niveau: 12, case: [2, 2] as Case, sorts, equipement: { victuailles: 5000, ouverture: 900 } }] : [])]
  });
};
/** L'artisan finit son tour sur `c`, puis la mite joue le sien, par l'IA. */
const attendre = (e: Etat, c: Case): Evenement[] => {
  while (actif(e)!.id !== 'a') passer(e);
  C(e, 'a').case = c;
  const evs = passer(e);
  while (actif(e)!.id !== 'proxi-mite') evs.push(...passer(e));
  evs.push(...ok(combat.iaJoue(e as never, 'proxi-mite')));
  return evs;
};
const manche = (e: Etat, n: number): Evenement[] => { const evs: Evenement[] = []; while (e.manche < n && e.phase === 'combat') evs.push(...passer(e)); return evs; };
/** Une case dans le noir, loin de tout. */
const noir = (e: Etat): Case => { for (let y = 1; y < 17; y++) for (let x = 1; x < 17; x++) if (memoire(e).portes.every(p => distance(p, [x, y]) > 4) && distance(mite(e).case!, [x, y]) <= 6) return [x, y]; throw new Error('pas de noir'); };

describe('les portes de la penderie', () => {
  test('trois portes en triangle, sur du sol dégagé, la première devant la brigade', () => {
    for (let g = 1; g <= 8; g++) {
      const e = combatDeBoss(MITE, 2, { graine: g }), { portes } = memoire(e), departs = salle().departs[0]!.artisans;
      assert.equal(portes.length, 3);
      assert.ok(Math.min(...departs.map(d => distance(d, portes[0]!))) <= 5);
      for (const [i, p] of portes.entries()) {
        assert.equal(distance(p, portes[(i + 1) % 3]!), 4);
        // Au milieu, la mite n'a que des cases éclairées où se coller.
        for (const v of [[0, 0], [0, 1], [1, 0], [0, -1], [-1, 0]]) assert.equal(e.carte.lignes[p[1] + v[1]!]![p[0] + v[0]!], '.');
      }
    }
  });
  test('la lumière change de porte toutes les trois manches, et la nouvelle s\'allume avant que l\'ancienne s\'éteigne', () => {
    const e = face(), [une, deux] = memoire(e).portes as [Case, Case], lampes = () => e.sol.filter(o => o.aspect?.startsWith('lumiere')).map(o => o.aspect);
    assert.deepEqual(lampes(), ['lumiere']);
    assert.ok(dedans(memoire(e).lumiere, une) && !dedans(memoire(e).lumiere, deux));
    manche(e, 4);
    assert.deepEqual(lampes().sort(), ['lumiere', 'lumiere-basse']);
    assert.ok(dedans(memoire(e).lumiere, une) && dedans(memoire(e).lumiere, deux));
    assert.equal(e.boss!.annonces.find(a => a.id === 'lumiere')!.cases.length, 10, 'les deux milieux sont sûrs');
    assert.match(clair(e.boss!.consigne), /La lumière change de porte/);
    manche(e, 5);
    assert.deepEqual(lampes(), ['lumiere']);
    assert.ok(!dedans(memoire(e).lumiere, une) && dedans(memoire(e).lumiere, deux));
    assert.deepEqual([5, 6, 7].map(m => { manche(e, m); return e.boss!.jauges.find(j => j.id === 'lumiere')!.valeur; }), [2, 1, 3]);
  });
});

describe('la mite', () => {
  test('dans la lumière, elle se brûle les ailes et ne grignote pas', () => {
    const e = face(), avant = mite(e).victuailles, evs = attendre(e, memoire(e).portes[0]!);
    assert.equal(distance(mite(e).case!, C(e, 'a').case!), 1);
    const d = de(evs, 'degats').find(x => x.cible === 'proxi-mite')!;
    assert.equal(clair(d.raison!), 'Ailes brûlées');
    assert.ok(Math.abs(d.perdu - mite(e).victuaillesMax * 0.1) <= mite(e).victuaillesMax * 0.015, d.perdu + ' sur ' + mite(e).victuaillesMax);
    assert.equal(mite(e).victuailles, avant - d.perdu);
    assert.equal(de(evs, 'retrait').length, 0);
  });
  test('dans le noir, elle grignote 1 CM à qui elle touche, 2 sous la moitié de ses Victuailles', () => {
    const e = face(), evs = attendre(e, noir(e));
    assert.equal(distance(mite(e).case!, C(e, 'a').case!), 1);
    assert.equal(de(evs, 'degats').length, 0);
    assert.deepEqual(de(evs, 'retrait').map(r => [r.cible, r.quoi, r.n]), [['a', 'cm', 1]]);
    mite(e).victuailles = Math.floor(mite(e).victuaillesMax / 2) + 1;
    while (actif(e)!.id !== 'a') passer(e);
    assert.equal(C(e, 'a').cm, C(e, 'a').cmBase - 1);
    assert.equal(de(L(e, 'a', 'coup', mite(e).case!), 'boss-phase')[0]!.phase, 2);
    assert.deepEqual(de(attendre(e, C(e, 'a').case!), 'retrait').map(r => r.n), [2]);
  });
  test('elle suit le plus fatigué de la brigade, même plus loin', () => {
    const e = face({ b: true });
    C(e, 'b').victuailles = Math.floor(C(e, 'b').victuaillesMax / 2);
    manche(e, 2);
    assert.match(clair(e.boss!.consigne), /^Elle suit b, à bout de forces/);
    const avant = distance(mite(e).case!, [2, 2]);
    attendre(e, [8, 12]);
    assert.ok(distance(mite(e).case!, [2, 2]) < avant);
    attendre(e, [8, 12]);
    assert.equal(distance(mite(e).case!, [2, 2]), 1);
  });
});

describe('les cocons', () => {
  test('pondu à la manche 2, montré du doigt à la 3, il éclot à la 4 et le défi est raté', () => {
    const e = face();
    manche(e, 2);
    const [cocon] = debout(e, 'cocon-tinu');
    assert.ok(cocon && distance(cocon.case!, mite(e).case!) <= 2);
    assert.equal(e.frise.includes(cocon.id), false, 'un cocon ne joue pas');
    manche(e, 3);
    const a = e.boss!.annonces.find(x => x.id === 'eclosion')!;
    assert.ok(a.type === 'cible' && dedans(a.cases, cocon.case));
    assert.match(clair(e.boss!.consigne), /Écrase le Cocon-tinu/);
    assert.equal(memoire(e).defis['aucun-eclos'], true);
    manche(e, 4);
    assert.equal(debout(e, 'cocon-tinu').length, 0);
    assert.equal(debout(e, 'mite-a-jour').length, 1);
    assert.equal(memoire(e).defis['aucun-eclos'], false);
    verifierEtat(e);
  });
  test('écrasé à temps, rien n\'éclot, l\'annonce et la jauge disparaissent', () => {
    const e = face();
    manche(e, 3);
    while (actif(e)!.id !== 'a') passer(e);
    const cocon = debout(e, 'cocon-tinu')[0]!;
    while (cocon.vivant) { C(e, 'a').cm = 6; L(e, 'a', 'coup', cocon.case!); }
    assert.equal(e.boss!.annonces.some(x => x.id === 'eclosion'), false);
    assert.equal(e.boss!.jauges.some(j => j.id === 'cocon'), false);
    manche(e, 4);
    assert.equal(debout(e, 'mite-a-jour').length, 0);
    assert.equal(memoire(e).defis['aucun-eclos'], true);
  });
  test('à la chute de la mite, sa famille s\'en va et la brigade gagne', () => {
    const e = face();
    manche(e, 5);
    while (actif(e)!.id !== 'a') passer(e);
    assert.equal(debout(e, 'mite-a-jour').length + debout(e, 'cocon-tinu').length, 2);
    mite(e).victuailles = 1;
    assert.equal(de(L(e, 'a', 'coup', mite(e).case!), 'fin')[0]!.vainqueur, 'artisans');
    verifierEtat(e);
  });
});

describe('des combats entiers', () => {
  test('l\'ordinateur marche vers la lumière, même trop lointaine pour ce tour', () => {
    const e = face({ a: [1, 1] }), coeur = e.boss!.annonces.find(a => a.id === 'lumiere')!.cases, ecart = () => Math.min(...coeur.map(c => distance(c, C(e, 'a').case!))), avant = ecart();
    assert.ok(avant > 6);
    ok(combat.iaJoue(e as never, 'a'));
    assert.equal(ecart(), avant - 3);
  });
  for (const n of [1, 2, 3, 4]) test(n + (n > 1 ? ' artisans' : ' artisan') + ' : l\'IA finit le combat, sans avertissement ni état incohérent', () => {
    for (let g = 1; g <= 5; g++) {
      const e = combatDeBoss(MITE, n, { graine: g });
      jouer(e, { surveiller: x => verifierEtat(x, n + ' artisans, graine ' + g + ', manche ' + x.manche) });
      assert.deepEqual(e.avertissements, []);
    }
  });
  test('reprise depuis le JSON à n\'importe quel tour : le même combat', () => {
    const e = combatDeBoss(MITE, 3, { graine: 7 });
    let copie = JSON.parse(JSON.stringify(e)) as Etat;
    for (let i = 0; i < 60 && e.phase === 'combat'; i++) {
      ok(combat.iaJoue(e as never, actif(e)!.id));
      ok(combat.iaJoue(copie as never, actif(copie)!.id));
      assert.equal(JSON.stringify(copie), JSON.stringify(e));
      copie = JSON.parse(JSON.stringify(copie)) as Etat;
    }
  });
});

// Le Promo-Cachalot : la plongée et la pression, le ventre et ses palettes, les soldes, et des combats entiers.
import assert from 'node:assert/strict';
import { beforeAll, describe, test } from 'vitest';
import { combat } from '../../src/combat';
import type { Etat } from '../../src/combat/interne';
import type { Case } from '../../src/types/commun';
import type { BossDef, Brique } from '../../src/types/contenu';
import { combatDeBoss, toutInstaller } from './brigade';
import { actif, C, clair, D, de, eq, grille, jouer, jusqua, L, mk, ok, passer, Sp, verifierEtat } from './fiches';

let FICHE: BossDef;
beforeAll(() => { FICHE = toutInstaller().boss.get('promo-cachalot')!; });

interface Memoire { coupons: Case[]; soldes: { cases: Case[]; objet: string; fin: number } | null; avale: string | null; ventre: Case; palettes: string[]; tours: number; nausee: number; defis: Record<string, boolean> }
const memoire = (e: Etat) => e.boss!.memoire as unknown as Memoire;
const CACHALOT = 'promo-cachalot', loin = { min: 0, max: 40, modifiable: false }, DEPARTS: Case[] = [[8, 12], [12, 14], [3, 14], [15, 15]];
/** Un cachalot sans sort ni Pas au milieu, et des artisans solides qui jouent avant lui ; « a » est le plus proche. */
const face = (n = 1): Etat => {
  const g = combat.groupeBoss({ ...FICHE, sorts: [], pas: 0, gardes: [] } as BossDef, 1);
  g[0]!.case = [8, 8];
  return mk({
    lignes: grille(18, 18), departsA: DEPARTS, graine: 4, boss: CACHALOT, prets: g,
    artisans: Array.from({ length: n }, (_, i) => ({
      id: 'abcd'[i]!, niveau: 128, case: DEPARTS[i]!, equipement: { victuailles: 9000, ouverture: 900 - 100 * i }, sorts: [
        Sp({ id: 'coup', cm: 1, rayon: loin, element: 'T', effets: [D(100, 'T')] }), Sp({ id: 'marteau', cm: 1, rayon: loin, element: 'T', effets: [D(90000, 'T')] }),
        Sp({ id: 'bond', cm: 1, rayon: loin, effets: [{ type: 'bond' } as Brique] })
      ]
    }))
  });
};
const manche = (e: Etat, n: number) => { const evs = []; while (e.manche < n && e.phase === 'combat') evs.push(...passer(e)); return evs; };
/** Pas de soldes qui traînent : elles diviseraient les coups. */
const sansSoldes = (e: Etat): void => { const m = memoire(e); if (m.soldes) e.sol = e.sol.filter(o => o.id !== m.soldes!.objet); m.soldes = null; m.coupons = []; };
const avale = (n = 1): Etat => { const e = face(n); manche(e, 4); jusqua(e, 'a'); sansSoldes(e); return e; };
const voisins = (e: Etat, c: Case) => e.combattants.filter(k => k.vivant && k.case && Math.abs(k.case[0] - c[0]) + Math.abs(k.case[1] - c[1]) === 1).map(k => k.monstre).sort();

describe('la plongée', () => {
  test('la cible se voit une manche avant : c\'est l\'artisan le plus proche, et elle change quand on bouge', () => {
    const e = face(2), cible = () => e.boss!.annonces.find(x => x.id === 'gueule')!;
    manche(e, 2);
    assert.equal(cible(), undefined);
    manche(e, 3);
    assert.deepEqual([cible().type, cible().tour, cible().cases], ['cible', 4, [[8, 12]]]);
    jusqua(e, 'b');
    C(e, 'b').pas = 20;
    ok(combat.deplacer(e as never, 'b', [8, 10]));
    assert.deepEqual(cible().cases, [[8, 10]]);
    manche(e, 4);
    assert.equal(memoire(e).avale, 'b');
  });
  test('la pression : chacun a 1 CM de moins à cette manche, puis tout revient', () => {
    const e = face(2), cm = C(e, 'a').cmBase;
    for (const [n, moins] of [[3, 0], [4, 1], [5, 0]] as const) for (const id of ['a', 'b']) { if (e.manche < n) manche(e, n); jusqua(e, id); assert.equal(C(e, id).cm, cm - moins); }
  });
});

describe('le ventre', () => {
  test('l\'avalé est coincé entre le cachalot et trois palettes, et il digère à chaque tour', () => {
    const e = face();
    const evs = manche(e, 4), a = C(e, 'a');
    assert.deepEqual(voisins(e, a.case!), ['palette-a-la-diable', 'palette-a-la-diable', 'palette-a-la-diable', CACHALOT]);
    assert.equal(memoire(e).palettes.length, 3);
    assert.ok(a.etats.some(x => x.etat === 'enracine'));
    assert.equal(de(evs, 'degats').filter(x => x.cible === 'a' && clair(x.raison ?? '') === 'Digestion').length, 1);
    assert.equal(e.boss!.jauges.find(j => j.id === 'palettes')!.valeur, 3);
  });
  test('lui seul atteint les palettes ; et dehors, seul le cachalot peut encore le blesser', () => {
    const e = avale(2), [p] = memoire(e).palettes;
    jusqua(e, 'b');
    const d = de(L(e, 'b', 'marteau', C(e, p!).case!), 'degats');
    assert.ok(d.every(x => x.valeur === 0) && C(e, p!).vivant);
    jusqua(e, 'a');
    L(e, 'a', 'marteau', C(e, p!).case!);
    assert.ok(!C(e, p!).vivant);
  });
  test('les trois cassées : le cachalot perd son tour et prend 30 % de plus, jusqu\'à la manche suivante', () => {
    const e = avale(), h = C(e, CACHALOT), coup = () => de(L(e, 'a', 'coup', h.case!), 'degats')[0]!.valeur, avant = coup();
    for (const id of [...memoire(e).palettes]) L(e, 'a', 'marteau', C(e, id).case!);
    assert.equal(memoire(e).avale, null);
    assert.ok(h.etats.some(x => x.etat === 'etourdi') && !C(e, 'a').etats.some(x => x.etat === 'enracine'));
    assert.equal(memoire(e).defis['trois-palettes'], true);
    assert.ok(Math.abs(coup() / avant - 1.3) < 0.03);
    manche(e, 5); jusqua(e, 'a'); sansSoldes(e);
    assert.ok(Math.abs(coup() / avant - 1.3) < 0.03);
    manche(e, 6); jusqua(e, 'a'); sansSoldes(e);
    assert.ok(Math.abs(coup() / avant - 1) < 0.03);
  });
  test('pas assez vite : au bout de deux tours il recrache, et chaque palette restante le nourrit', () => {
    const e = avale(), h = C(e, CACHALOT);
    h.victuailles = Math.round(h.victuaillesMax / 1.5);
    L(e, 'a', 'marteau', C(e, memoire(e).palettes[0]!).case!);
    passer(e);
    jusqua(e, 'a');
    assert.equal(memoire(e).tours, 1);
    const s = de(passer(e), 'soin').find(x => x.cible === CACHALOT)!;
    assert.ok(Math.abs(s.valeur - h.victuaillesMax * 0.08) < 3, 'deux palettes, deux fois 4 %');
    assert.equal(memoire(e).avale, null);
    assert.equal(e.combattants.filter(c => c.vivant && c.monstre === 'palette-a-la-diable').length, 0);
    assert.equal(memoire(e).defis['trois-palettes'], false);
  });
  test('qui bondit dehors s\'échappe : ni repas, ni nausée', () => {
    const e = avale();
    const evs = L(e, 'a', 'bond', [2, 2]);
    assert.ok(eq(C(e, 'a').case, [2, 2]));
    assert.deepEqual([memoire(e).avale, memoire(e).palettes.length, memoire(e).nausee, de(evs, 'soin').length], [null, 0, 0, 0]);
    assert.ok(!C(e, 'a').etats.some(x => x.etat === 'enracine'));
  });
  test('si le cachalot tombe pendant ce temps, les palettes partent avec lui : c\'est gagné', () => {
    const e = avale();
    L(e, 'a', 'marteau', C(e, CACHALOT).case!);
    assert.equal(e.phase, 'fin');
    assert.equal(e.resultat!.vainqueur, 'artisans');
  });
});

describe('les soldes', () => {
  test('douze coupons, puis douze cases en soldes à la manche suivante, pendant deux manches', () => {
    const e = face(2), sol = () => e.sol.filter(o => o.aspect === 'danger-soldes').flatMap(o => o.cases);
    const a = e.boss!.annonces.find(x => x.id === 'coupons')!;
    assert.deepEqual([a.tour, a.cases.length, new Set(a.cases.map(c => c.join())).size], [2, 12, 12]);
    manche(e, 2);
    assert.deepEqual(sol(), a.cases);
    manche(e, 3);
    assert.equal(sol().length, 12);
    manche(e, 4);
    assert.equal(sol().length, 0);
  });
  test('dessus, on donne et on prend moitié moins, comme l\'aperçu le dit', () => {
    const e = face(), h = C(e, CACHALOT), coup = () => { const p = combat.apercuSort(e as never, 'a', 'coup', h.case!), d = de(L(e, 'a', 'coup', h.case!), 'degats')[0]!; assert.ok(p.ok); assert.equal(p.cibles[0]!.degats!.max, d.valeur); return d; };
    manche(e, 3); jusqua(e, 'a');
    memoire(e).defis['hors-soldes'] = true;
    memoire(e).soldes!.cases = [[1, 1]];
    const plein = coup();
    memoire(e).soldes!.cases = [[8, 12]];
    const solde = coup();
    assert.ok(Math.abs(solde.valeur / plein.valeur - 0.5) < 0.02);
    assert.equal(clair(solde.raison!), 'En soldes');
    assert.equal(memoire(e).defis['hors-soldes'], true);
    passer(e);
    assert.equal(memoire(e).defis['hors-soldes'], false);
  });
  test('en phase 2, il souffle une manche sur deux', () => {
    for (const phase of [1, 2]) {
      const e = face();
      e.boss!.phase = phase;
      manche(e, 3);
      assert.equal(e.boss!.annonces.some(x => x.id === 'coupons'), phase === 2);
    }
  });
});

describe('des combats entiers', () => {
  test('tout arrive par trois : chacun de ses sorts frappe trois fois', () => {
    for (const s of FICHE.sorts) assert.equal(s.effets.filter(b => b.type === 'degats').length, 3, s.nom);
  });
  test('dans le ventre, l\'ordinateur s\'attaque aux palettes', () => {
    const e = avale(), a = C(e, 'a');
    // Sans son marteau : il tuerait le cachalot d'un coup, et il aurait raison.
    a.sorts = a.sorts.filter(s => s.id === 'coup');
    a.controle = 'ia';
    const evs = ok(combat.iaJoue(e as never, 'a'));
    assert.ok(de(evs, 'degats').some(x => C(e, x.cible).monstre === 'palette-a-la-diable'));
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

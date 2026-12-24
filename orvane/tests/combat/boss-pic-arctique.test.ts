// Le Pic-Arctique : l'armure et le feu, le givre qui saute, la chaîne qui éclate, les pains de glace, et des combats entiers.
import assert from 'node:assert/strict';
import { beforeAll, describe, test } from 'vitest';
import { combat, combatPlus } from '../../src/combat';
import type { Etat } from '../../src/combat/interne';
import type { Case } from '../../src/types/commun';
import type { BossDef } from '../../src/types/contenu';
import { combatDeBoss, toutInstaller } from './brigade';
import { actif, C, clair, D, de, grille, jouer, jusqua, L, mk, ok, passer, raison, Sp, verifierEtat } from './fiches';

let FICHE: BossDef;
beforeAll(() => { FICHE = toutInstaller().boss.get('pic-arctique')!; });

interface Memoire { armure: number; braseros: { case: Case; objet: string }[]; givres: string[]; geles: string[]; pains: { id: string; manche: number }[]; eclos: boolean; defis: Record<string, boolean> }
const memoire = (e: Etat) => e.boss!.memoire as unknown as Memoire;
const PIC = 'pic-arctique', loin = { min: 0, max: 40, modifiable: false }, COINS: Case[] = [[1, 16], [16, 16], [1, 9], [16, 9]];
const pains = (e: Etat) => e.combattants.filter(c => c.vivant && c.monstre === 'pain-de-glace');
const etourdi = (e: Etat, id: string) => C(e, id).etats.some(x => x.etat === 'etourdi');
/** Un Pic paisible (sans sort ni Pas) et `n` artisans solides, un par coin ; les braseros sont repoussés tout au nord. `ouverture` : à partir de 0, ils jouent après lui. */
const face = (n = 1, ouverture = 900): Etat => {
  const g = combat.groupeBoss({ ...FICHE, sorts: [], pas: 0, gardes: [] } as BossDef, 1);
  g[0]!.case = [8, 5];
  const e = mk({
    lignes: grille(18, 18), departsA: COINS, graine: 6, boss: PIC, prets: g,
    artisans: Array.from({ length: n }, (_, i) => ({
      id: 'abcd'[i]!, niveau: 104, case: COINS[i]!, equipement: { victuailles: 9000, ouverture: ouverture ? ouverture - 100 * i : 0 }, sorts: [
        Sp({ id: 'coup', cm: 1, rayon: loin, element: 'T', effets: [D(100, 'T')] }), Sp({ id: 'flamme', cm: 1, rayon: loin, element: 'F', effets: [D(100, 'F')] })
      ]
    }))
  });
  memoire(e).braseros.forEach((b, i) => { b.case = [i * 8, 0]; const o = e.sol.find(x => x.id === b.objet)!; o.case = b.case; o.cases = [b.case]; });
  return e;
};
const manche = (e: Etat, n: number) => { const evs = []; while (e.manche < n && e.phase === 'combat') evs.push(...passer(e)); return evs; };
const placer = (e: Etat, places: Record<string, Case>): void => { for (const [id, c] of Object.entries(places)) C(e, id).case = c; };
/** Ajoute un pain de glace tout prêt. */
const pain = (e: Etat, id: string, c: Case): void => {
  const modele = JSON.parse(JSON.stringify(C(e, PIC)));
  e.combattants.push({ ...modele, id, monstre: 'pain-de-glace', genre: 'monstre', boss: false, nom: 'Pain de glace', case: c, victuailles: 100, victuaillesMax: 100 });
  memoire(e).pains.push({ id, manche: 99 });
};

describe('l\'armure de givre', () => {
  test('20 % de dégâts en moins par pièce ; un sort Flambée en fait fondre une, une seule fois par manche et par artisan', () => {
    const e = face(2), i = C(e, PIC), coup = () => de(L(e, 'a', 'coup', i.case!), 'degats')[0]!;
    jusqua(e, 'a');
    const a = combat.apercuSort(e as never, 'a', 'coup', i.case!), trois = coup();
    assert.ok(a.ok);
    assert.equal(trois.valeur, a.cibles[0]!.degats!.max);
    assert.equal(clair(trois.raison!), 'Armure de givre');
    assert.equal(memoire(e).armure, 3);
    L(e, 'a', 'flamme', i.case!);
    L(e, 'a', 'flamme', i.case!);
    assert.equal(memoire(e).armure, 2);
    const deux = coup();
    assert.ok(Math.abs(trois.valeur / deux.valeur - 0.4 / 0.6) < 0.03);
    jusqua(e, 'b');
    L(e, 'b', 'flamme', i.case!);
    assert.equal(memoire(e).armure, 1);
    manche(e, 5);
    assert.equal(memoire(e).armure, 1, 'elle ne regèle jamais');
  });
  test('un brasero à deux cases de lui en fin de tour aussi ; à trois cases, non', () => {
    for (const d of [2, 3]) {
      const e = face();
      memoire(e).braseros[0]!.case = [8 + d, 5];
      manche(e, 2);
      assert.equal(memoire(e).armure, d === 2 ? 2 : 3);
    }
  });
  test('à la moitié de ses Victuailles, il souffle un brasero', () => {
    const e = face(), i = C(e, PIC);
    jusqua(e, 'a');
    i.victuailles = Math.floor(i.victuaillesMax / 2) + 1;
    assert.ok(de(L(e, 'a', 'coup', i.case!), 'boss-phase').some(x => x.phase === 2));
    assert.equal(memoire(e).braseros.length, 2);
    assert.equal(e.sol.filter(o => o.aspect === 'brasero').length, 2);
  });
});

describe('le givre', () => {
  test('à la manche 2, il saute d\'artisan en artisan à trois cases ou moins, pas à quatre', () => {
    for (const [d, n] of [[3, 3], [4, 1]] as const) {
      const e = face(3);
      placer(e, { a: [2, 16], b: [2 + d, 16], c: [2 + 2 * d, 16] });
      manche(e, 2);
      assert.equal(memoire(e).givres.length, n);
      assert.equal(e.boss!.annonces.find(x => x.id === 'givre')!.cases.length, n);
    }
  });
  test('qui ne fait rien gèle et perd un tour, jamais deux de suite', () => {
    const e = face(1, 0);
    manche(e, 3);
    assert.ok(etourdi(e, 'a'));
    assert.equal(memoire(e).defis['service-minute'], false);
    manche(e, 4);
    jusqua(e, 'a');
    assert.ok(C(e, 'a').cm > 0, 'le givre revient, mais il a tout ce tour pour s\'en défaire');
  });
  test('se réchauffer, ou finir son tour près d\'un brasero : rien ne gèle', () => {
    for (const comment of ['mains', 'brasero']) {
      const e = face();
      manche(e, 2);
      jusqua(e, 'a');
      if (comment === 'mains') { const cm = C(e, 'a').cm; ok(combat.actionBoss(e as never, 'a', 'rechauffer')); assert.equal(C(e, 'a').cm, cm - 3); }
      else memoire(e).braseros[0]!.case = [3, 16];
      manche(e, 3);
      assert.ok(!etourdi(e, 'a'));
      assert.equal(memoire(e).defis['service-minute'], true);
    }
  });
  test('un ami dégèle d\'un sort Flambée toute la chaîne, ou de ses mains un seul voisin', () => {
    for (const comment of ['flamme', 'mains']) {
      const e = face(3);
      placer(e, { a: [6, 10], b: [2, 16], c: [5, 16] });
      manche(e, 2);
      memoire(e).givres = ['b', 'c'];
      manche(e, 3);
      jusqua(e, 'a');
      assert.ok(etourdi(e, 'b') && etourdi(e, 'c'));
      if (comment === 'flamme') L(e, 'a', 'flamme', [2, 16]);
      else { C(e, 'a').case = [5, 15]; ok(combat.actionBoss(e as never, 'a', 'rechauffer')); }
      assert.equal(etourdi(e, 'b'), comment === 'mains');
      assert.equal(etourdi(e, 'c'), false);
    }
  });
  test('personne à réchauffer : le bouton le dit', () => {
    const e = face(2);
    manche(e, 2);
    memoire(e).givres = ['b'];
    jusqua(e, 'a');
    assert.match(clair(raison(combat.actionBoss(e as never, 'a', 'rechauffer'))), /Personne/);
  });
});

describe('la chaîne du froid', () => {
  test('trois maillons gelés, pains compris : elle éclate et blesse ; à deux, non', () => {
    for (const n of [2, 1]) {
      const e = face();
      placer(e, { a: [8, 12] });
      manche(e, 2);
      for (let k = 0; k < n; k++) pain(e, 'pain-' + k, [8 + 3 * (k + 1), 12]);
      memoire(e).givres = ['a'];
      const d = de(manche(e, 3), 'degats').filter(x => x.cible === 'a' && clair(x.raison ?? '') === 'La chaîne éclate');
      assert.equal(d.length, n === 2 ? 1 : 0);
      assert.equal(memoire(e).defis['maillon-fort'], n !== 2);
      if (n === 2) assert.equal(['pain-0', 'pain-1'].filter(id => C(e, id).vivant).length, 0);
    }
  });
  test('la menace est annoncée une manche avant, et disparaît quand un pain casse', () => {
    const e = face();
    placer(e, { a: [8, 12] });
    manche(e, 2);
    pain(e, 'pain-0', [11, 12]); pain(e, 'pain-1', [14, 12]);
    jusqua(e, 'a');
    ok(combat.deplacer(e as never, 'a', [9, 12]));
    assert.ok(e.boss!.annonces.some(x => x.id === 'chaine' && x.type === 'danger' && x.tour === 3));
    L(e, 'a', 'coup', [11, 12]);
    assert.ok(!e.boss!.annonces.some(x => x.id === 'chaine'));
  });
});

describe('les pains de glace', () => {
  test('ils arrivent à la manche 3 et s\'ouvrent à la 5 ; cassés avant, rien ne sort', () => {
    for (const casse of [false, true]) {
      const e = face(1, 0);
      manche(e, 3);
      const p = pains(e)[0]!, ou = p.case!;
      assert.equal(pains(e).length, 1);
      if (casse) { memoire(e).geles = []; C(e, 'a').etats = []; jusqua(e, 'a'); p.victuailles = 1; L(e, 'a', 'flamme', ou); assert.ok(!p.vivant); }
      manche(e, 4);
      assert.equal(e.boss!.annonces.some(x => x.id === 'pains'), !casse);
      manche(e, 5);
      assert.equal(e.combattants.filter(c => c.vivant && c.camp === 'monstres' && c.id !== PIC && c.monstre !== 'pain-de-glace').length, casse ? 0 : 1);
      assert.equal(memoire(e).eclos, !casse);
    }
  });
});

describe('les défis', () => {
  test('« À découvert » : les trois pièces fondues avant la première éclosion', () => {
    for (const temps of [true, false]) {
      const e = face(), i = C(e, PIC);
      if (!temps) { manche(e, 5); assert.ok(memoire(e).eclos); }
      for (let k = 0; k < 3; k++) {
        jusqua(e, 'a');
        if (memoire(e).givres.includes('a')) ok(combat.actionBoss(e as never, 'a', 'rechauffer'));
        L(e, 'a', 'flamme', i.case!);
        passer(e);
      }
      assert.equal(memoire(e).armure, 0);
      assert.equal(memoire(e).defis['a-decouvert'], temps);
    }
  });
});

describe('des combats entiers', () => {
  test('l\'ordinateur se réchauffe quand il est givré', () => {
    const e = face();
    C(e, 'a').controle = 'ia';
    manche(e, 2);
    jusqua(e, 'a');
    assert.ok(combatPlus.actionsDuBoss(e as never, 'a')[0]!.disponible);
    ok(combat.iaJoue(e as never, 'a'));
    assert.equal(memoire(e).givres.length, 0);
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

// Le Brochet-Doré : le circuit et le courant, les écailles d'or, les trois attaques, le barrage, le court-circuit, et des combats entiers.
import assert from 'node:assert/strict';
import { beforeAll, describe, test } from 'vitest';
import { combat } from '../../src/combat';
import type { Etat } from '../../src/combat/interne';
import type { Evenement } from '../../src/combat/types';
import type { Case } from '../../src/types/commun';
import type { BossDef } from '../../src/types/contenu';
import { combatDeBoss, toutInstaller } from './brigade';
import { actif, C, clair, D, de, eq, grille, jouer, jusqua, L, mk, ok, passer, refusIntact, Sp, verifierEtat } from './fiches';

let FICHE: BossDef;
beforeAll(() => { FICHE = toutInstaller().boss.get('brochet-dore')!; });

interface Memoire { circuit: Case[]; etape: number; barrage: { case: Case } | null; bloque: boolean; bloques: number; defis: Record<string, boolean> }
const B = 'brochet-dore', memoire = (e: Etat) => e.boss!.memoire as unknown as Memoire, loin = { min: 0, max: 40, modifiable: false };
const DEPARTS: Case[] = [[2, 16], [15, 16], [8, 16], [9, 16]];
/** Un brochet sans sort, et des artisans solides, dans un coin à l'abri, qui jouent avant lui. */
const face = (n = 1, lignes = grille(18, 18)): Etat => {
  const g = combat.groupeBoss({ ...FICHE, sorts: [], gardes: [] } as BossDef, 1);
  g[0]!.case = [8, 4];
  return mk({
    lignes, departsA: DEPARTS, graine: 4, boss: B, prets: g,
    artisans: Array.from({ length: n }, (_, i) => ({
      id: 'abcd'[i]!, niveau: 168, case: DEPARTS[i]!, equipement: { victuailles: 9000, ouverture: 900 - 100 * i }, sorts: [
        Sp({ id: 'coup', cm: 1, rayon: loin, element: 'F', effets: [D(100, 'F')] }), Sp({ id: 'terre', cm: 1, rayon: loin, element: 'T', effets: [D(10, 'T')] }),
        Sp({ id: 'eclair', cm: 1, rayon: loin, element: 'C', effets: [D(10, 'C')] })
      ]
    }))
  });
};
const manche = (e: Etat, n: number): Evenement[] => { const evs: Evenement[] = []; while (e.manche < n && e.phase === 'combat') evs.push(...passer(e)); return evs; };
/** La case du circuit à `n` places devant lui (ou derrière, si n est négatif). */
const devant = (e: Etat, n: number): Case => { const { circuit } = memoire(e), i = circuit.findIndex(c => eq(c, C(e, B).case)), l = circuit.length; return circuit[(i + n + l) % l]!; };
/** À `n` cases droit devant (ou derrière) lui, et `t` cases sur sa gauche. */
const autourDeLui = (e: Etat, n: number, t = 0): Case => { const b = C(e, B), [x, y] = b.orientation; return [b.case![0] + x * n + y * t, b.case![1] + y * n - x * t]; };
const annonces = (e: Etat) => e.boss!.annonces.map(a => a.id);
const prises = (evs: Evenement[], cible: string) => de(evs, 'degats').filter(d => d.cible === cible).map(d => clair(d.raison ?? ''));
const effets = (evs: Evenement[], nom: string) => de(evs, 'boss-effet').filter(x => x.effet === nom);

describe('le circuit', () => {
  test('un anneau d\'eau fermé ; il y nage quatre cases par manche, dans le même sens, et regarde devant lui', () => {
    const e = face(), { circuit } = memoire(e);
    circuit.forEach((c, i) => { const s = circuit[(i + 1) % circuit.length]!; assert.equal(Math.abs(c[0] - s[0]) + Math.abs(c[1] - s[1]), 1); });
    assert.equal(e.sol.filter(o => o.aspect?.startsWith('eau-du-circuit')).reduce((n, o) => n + o.cases.length, 0), circuit.length);
    for (let i = 2; i < 9; i++) {
      const prevue = devant(e, 4);
      manche(e, i);
      assert.ok(eq(C(e, B).case, prevue));
      assert.ok(eq(autourDeLui(e, 1), devant(e, 1)), 'il regarde sa route');
    }
    verifierEtat(e);
  });
  test('une salle pleine de murs : ce qui coupe le circuit est ouvert', () => {
    const e = face(1, grille(18, 18).map((l, y) => [...l].map((c, x) => (y < 15 && x % 3 === 1 && y % 3 === 1 ? '#' : c)).join('')));
    for (const c of memoire(e).circuit) assert.equal(e.carte.lignes[c[1]]![c[0]], '.');
    manche(e, 8);
    verifierEtat(e);
  });
  test('qui se trouve sur sa route est posé sur la berge, sans dégâts', () => {
    const e = face(), a = C(e, 'a');
    jusqua(e, B);
    a.case = devant(e, 2);
    const prevue = devant(e, 4), evs = manche(e, 2);
    assert.ok(eq(C(e, B).case, prevue));
    assert.equal(memoire(e).circuit.some(c => eq(c, a.case)), false);
    assert.deepEqual(prises(evs, 'a').filter(r => !r), []);
  });
  test('finir son tour dans l\'eau : le courant pousse d\'une case et rate le défi ; un barrage le coupe', () => {
    const e = face(), a = C(e, 'a');
    jusqua(e, 'a');
    a.case = devant(e, 10);
    const vers = devant(e, 11);
    assert.equal(memoire(e).defis['sans-courant'], true);
    assert.equal(effets(passer(e), 'courant').length, 1);
    assert.ok(eq(a.case, vers));
    assert.equal(memoire(e).defis['sans-courant'], false);
    const f = face(), b = C(f, 'a');
    jusqua(f, 'a');
    const ici = devant(f, 10);
    b.case = ici;
    ok(combat.actionBoss(f as never, 'a', 'barrage'));
    passer(f);
    assert.ok(eq(b.case, ici));
    assert.equal(memoire(f).defis['sans-courant'], true);
  });
});

describe('les écailles d\'or', () => {
  test('rien de face, le double de dos, le compte juste de côté ; l\'aperçu dit la même chose', () => {
    const e = face();
    jusqua(e, 'a');
    const frapper = (ou: Case): { valeur: number; raison: string } => {
      C(e, 'a').case = ou;
      const vu = combat.apercuSort(e as never, 'a', 'coup', C(e, B).case!);
      assert.ok(vu.ok);
      const fait = de(L(e, 'a', 'coup', C(e, B).case!), 'degats').find(d => d.cible === B);
      assert.equal(fait?.valeur ?? 0, vu.cibles.find(c => c.id === B)?.degats?.max ?? 0);
      return { valeur: fait?.valeur ?? 0, raison: clair(fait?.raison ?? '') };
    };
    const flanc = frapper(autourDeLui(e, 0, 2)), dos = frapper(autourDeLui(e, -2)), museau = frapper(autourDeLui(e, 2));
    assert.ok(flanc.valeur > 0);
    assert.equal(museau.valeur, 0);
    assert.ok(Math.abs(dos.valeur - 2 * flanc.valeur) <= 1);
    assert.equal(dos.raison, 'De dos : coup double');
  });
});

describe('partout pareil', () => {
  test('la queue, la vague, le reflet, toujours dans cet ordre ; deux par manche sous la moitié', () => {
    const e = face(), vues: string[][] = [annonces(e)];
    for (let i = 2; i < 6; i++) { manche(e, i); vues.push(annonces(e)); }
    assert.deepEqual(vues, [['queue'], ['vague'], ['reflet'], ['queue'], ['vague']]);
    jusqua(e, 'a');
    C(e, B).victuailles = Math.floor(C(e, B).victuaillesMax / 2) + 1;
    C(e, 'a').case = autourDeLui(e, 0, 2);
    L(e, 'a', 'coup', C(e, B).case!);
    assert.equal(e.boss!.phase, 2);
    manche(e, 6);
    assert.deepEqual(annonces(e), ['reflet', 'queue']);
    manche(e, 7);
    assert.deepEqual(annonces(e), ['vague', 'reflet']);
  });
  test('chaque attaque tombe sur les cases annoncées, et nulle part ailleurs', () => {
    for (const [n, id, raison] of [[1, 'queue', 'Coup de queue'], [2, 'vague', 'Vague'], [3, 'reflet', 'Ébloui']] as const) for (const reste of [true, false]) {
      const e = face(2);
      manche(e, n);
      jusqua(e, B);
      const a = e.boss!.annonces.find(x => x.id === id)!;
      assert.deepEqual([a.type, a.tour], ['danger', n + 1]);
      if (reste) C(e, 'a').case = a.cases.find(c => !e.combattants.some(k => eq(k.case, c)))!;
      const evs = manche(e, n + 1);
      assert.deepEqual(prises(evs, 'a'), reste ? [raison] : [], id);
      assert.equal(C(e, 'a').etats.some(x => x.etat === 'aveugle'), reste && id === 'reflet');
    }
  });
  test('la vague vise la berge où ils sont le plus nombreux, et l\'eau reste sûre', () => {
    const e = face(2), sec = (c: Case) => !memoire(e).circuit.some(k => eq(k, c));
    jusqua(e, B);
    const plusTard = devant(e, 4), dehors: Case = [plusTard[0], plusTard[1]];
    C(e, 'a').case = [9, 9];
    manche(e, 2);
    const ilot = e.boss!.annonces[0]!.cases;
    assert.ok(ilot.some(c => eq(c, [9, 9])) && ilot.every(sec));
    assert.equal(ilot.some(c => eq(c, dehors)), false);
    const f = face(1);
    jusqua(f, B);
    const k = devant(f, 4), xs = memoire(f).circuit.map(c => c[0]), ys = memoire(f).circuit.map(c => c[1]);
    C(f, 'a').case = k[0] === Math.max(...xs) ? [k[0] + 2, k[1]] : k[1] === Math.min(...ys) ? [k[0], k[1] - 2] : k[0] === Math.min(...xs) ? [k[0] - 2, k[1]] : [k[0], k[1] + 2];
    manche(f, 2);
    assert.ok(f.boss!.annonces[0]!.cases.some(c => eq(c, C(f, 'a').case)));
  });
});

describe('le barrage', () => {
  test('sur sa route, il s\'y coince : tour perdu, rien d\'annoncé, coups doublés même de face ; puis il repart', () => {
    const e = face(), a = C(e, 'a');
    jusqua(e, 'a');
    a.case = devant(e, 3);
    const cm = a.cm;
    ok(combat.actionBoss(e as never, 'a', 'barrage'));
    assert.equal(a.cm, cm - 2);
    const barrage = memoire(e).barrage!.case;
    a.case = [2, 16];
    const evs = manche(e, 2);
    assert.equal(effets(evs, 'boum-barrage').length, 1);
    assert.ok(eq(devant(e, 1), barrage));
    assert.deepEqual(annonces(e), []);
    assert.ok(C(e, B).etats.some(x => x.etat === 'etourdi'));
    jusqua(e, 'a');
    a.case = autourDeLui(e, 3);
    const d = de(L(e, 'a', 'coup', C(e, B).case!), 'degats')[0]!;
    assert.equal(clair(d.raison!), 'Coincé : coup double');
    assert.ok(d.valeur > 0);
    a.case = [2, 16];
    manche(e, 3);
    assert.equal(memoire(e).barrage, null);
    assert.deepEqual(annonces(e), ['vague'], 'le programme reprend où il en était');
    jusqua(e, 'a');
    a.case = devant(e, 3);
    assert.equal(refusIntact(e, () => combat.actionBoss(e as never, 'a', 'barrage')), 'Plus de pommes de terre : encore 1 manche');
    a.case = [2, 16];
    manche(e, 4); jusqua(e, 'a');
    a.case = devant(e, 3);
    ok(combat.actionBoss(e as never, 'a', 'barrage'));
    verifierEtat(e);
  });
  test('un sort Terroir sur l\'eau en roule un ; loin de l\'eau, rien, et le bouton est grisé', () => {
    const e = face();
    jusqua(e, 'a');
    assert.equal(refusIntact(e, () => combat.actionBoss(e as never, 'a', 'barrage')), 'Approche-toi de l\'eau');
    L(e, 'a', 'terre', [2, 14]);
    assert.equal(memoire(e).barrage, null);
    L(e, 'a', 'coup', devant(e, 2));
    assert.equal(memoire(e).barrage, null);
    const ou = devant(e, 2);
    L(e, 'a', 'terre', ou);
    assert.ok(eq(memoire(e).barrage!.case, ou));
  });
  test('trois blocages : le défi est réussi', () => {
    const e = face();
    for (let i = 0; i < 40 && memoire(e).bloques < 3; i++) {
      assert.equal(memoire(e).defis['trois-barrages'], false);
      if (actif(e)!.id === 'a' && !memoire(e).barrage) L(e, 'a', 'terre', devant(e, 2));
      passer(e);
    }
    assert.equal(memoire(e).defis['trois-barrages'], true);
    assert.equal(e.manche, 8, 'une manche sur trois');
  });
});

describe('le court-circuit', () => {
  test('un sort Éclair sur l\'eau lui coûte un tour, jamais deux de suite, et secoue qui est dans l\'eau', () => {
    const e = face(2), sonne = () => C(e, B).etats.some(x => x.etat === 'etourdi');
    jusqua(e, 'a');
    L(e, 'a', 'eclair', [2, 14]);
    assert.equal(sonne(), false);
    C(e, 'b').case = devant(e, 12);
    const evs = L(e, 'a', 'eclair', devant(e, 8));
    assert.equal(sonne(), true);
    assert.deepEqual(prises(evs, 'b'), ['Les pieds dans l\'eau']);
    assert.deepEqual(prises(evs, 'a'), []);
    C(e, 'b').case = [15, 16];
    manche(e, 2); jusqua(e, 'a');
    L(e, 'a', 'eclair', devant(e, 8));
    assert.equal(sonne(), false);
    manche(e, 3); jusqua(e, 'a');
    L(e, 'a', 'eclair', devant(e, 8));
    assert.equal(sonne(), true);
  });
});

describe('des combats entiers', () => {
  for (const n of [1, 2, 3, 4]) test(n + (n > 1 ? ' artisans' : ' artisan') + ' : l\'ordinateur finit le combat, sans avertissement ni état incohérent', () => {
    for (let g = 1; g <= 4; g++) {
      const e = combatDeBoss(FICHE, n, { graine: g });
      jouer(e, { surveiller: x => verifierEtat(x, n + ' artisans, graine ' + g + ', manche ' + x.manche) });
      assert.deepEqual(e.avertissements, []);
    }
  });
  test('reprise depuis le JSON à n\'importe quel tour : le même combat', () => {
    const e = combatDeBoss(FICHE, 3, { graine: 7 });
    let copie = JSON.parse(JSON.stringify(e)) as Etat;
    for (let i = 0; i < 60 && e.phase === 'combat'; i++) {
      ok(combat.iaJoue(e as never, actif(e)!.id));
      ok(combat.iaJoue(copie as never, actif(copie)!.id));
      assert.equal(JSON.stringify(copie), JSON.stringify(e));
      copie = JSON.parse(JSON.stringify(copie)) as Etat;
    }
  });
});

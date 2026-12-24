// Le Métrognome : le tic et le tac, le balancier, les fours, la cadence, et des combats entiers.
import assert from 'node:assert/strict';
import { beforeAll, describe, test } from 'vitest';
import { combat, combatPlus } from '../../src/combat';
import type { Etat } from '../../src/combat/interne';
import type { Case } from '../../src/types/commun';
import type { BossDef } from '../../src/types/contenu';
import { combatDeBoss, toutInstaller } from './brigade';
import { actif, C, clair, D, de, eq, grille, jouer, jusqua, L, mk, ok, passer, raison, Sp, V, verifierEtat } from './fiches';

let FICHE: BossDef;
beforeAll(() => { FICHE = toutInstaller().boss.get('metrognome')!; });

interface Memoire { tac: boolean; prochain: number; tenu: string[]; repart: number; blocages: number; fours: { case: Case; objet: string; allume: boolean }[]; defis: Record<string, boolean> }
const memoire = (e: Etat) => e.boss!.memoire as unknown as Memoire;
const GNOME = 'metrognome', loin = { min: 0, max: 40, modifiable: false };
/** Le Métrognome sans sort ni Pas au milieu de la salle, et des artisans solides qui jouent avant lui. */
const face = (...cases: Case[]): Etat => {
  const g = combat.groupeBoss({ ...FICHE, sorts: [], gardes: [], pas: 0 } as BossDef, 1);
  g[0]!.case = [8, 4];
  return mk({
    lignes: grille(18, 18), departsA: cases, graine: 4, boss: GNOME, prets: g,
    artisans: cases.map((c, i) => ({
      id: 'abcd'[i]!, niveau: 196, case: c, equipement: { victuailles: 9000, ouverture: 5000 - 100 * i }, sorts: [
        Sp({ id: 'coup', cm: 1, rayon: loin, element: 'E', effets: [D(100, 'E')] }), Sp({ id: 'braise', cm: 1, rayon: loin, element: 'F', zone: { forme: 'croix', taille: 1 }, effets: [D(100, 'F')] }),
        Sp({ id: 'aide', cm: 1, rayon: loin, element: 'N', touche: 'allies', effets: [{ type: 'soin', min: 100, max: 100 }] as never })
      ]
    }))
  });
};
const manche = (e: Etat, n: number) => { const evs = []; while (e.manche < n && e.phase === 'combat') evs.push(...passer(e)); return evs; };
const coup = (e: Etat, id = 'a') => de(L(e, id, 'coup', C(e, GNOME).case!), 'degats')[0]!;
const agir = (e: Etat, id: string, action: string) => combat.actionBoss(e as never, id, action);
const bande = (e: Etat) => e.boss!.annonces.find(a => a.id === 'balancier')?.cases ?? [];
const deuxiemePhase = (e: Etat): void => { e.boss!.phase = 2; memoire(e).tac = true; };

describe('le tic et le tac', () => {
  test('double, moitié, double : comme l\'aperçu le dit', () => {
    const e = face([8, 12]), vus: [number, string][] = [];
    for (let i = 0; i < 3; i++) {
      const a = combat.apercuSort(e as never, 'a', 'coup', [8, 4]), d = coup(e);
      assert.ok(a.ok);
      assert.equal(d.valeur, a.cibles[0]!.degats!.max);
      vus.push([d.valeur, clair(d.raison!)]);
    }
    assert.ok(Math.abs(vus[0]![0] / vus[1]![0] - 4) < 0.05, vus.join(' ; '));
    assert.equal(vus[2]![0], vus[0]![0]);
    assert.deepEqual(vus.map(v => v[1]), ['Sur le tic : coup double', 'Sur le tac : demi-coup', 'Sur le tic : coup double']);
  });
  test('un sort d\'aide fait passer un temps, et rend autant sur le tac', () => {
    const e = face([8, 12]), soin = () => { C(e, 'a').victuailles = 5000; return de(L(e, 'a', 'aide', [8, 12]), 'soin')[0]!.valeur; };
    const tic = soin();
    assert.equal(memoire(e).tac, true);
    assert.equal(soin(), tic);
    assert.equal(memoire(e).tac, false);
  });
  test('taper du pied (1 CM) laisse passer le tac ; sur le tic, le bouton dit pourquoi non', () => {
    const e = face([8, 12]);
    assert.match(clair(raison(agir(e, 'a', 'pied'))), /déjà le tic/);
    const fort = coup(e).valeur, cm = C(e, 'a').cm;
    ok(agir(e, 'a', 'pied'));
    assert.equal(cm - C(e, 'a').cm, 1);
    assert.equal(coup(e).valeur, fort);
  });
  test('chaque artisan a sa mesure : le tour du suivant repart sur le tic', () => {
    const e = face([8, 12], [10, 12]);
    coup(e);
    assert.equal(memoire(e).tac, true);
    passer(e);
    jusqua(e, 'b');
    assert.equal(clair(coup(e, 'b').raison!), 'Sur le tic : coup double');
  });
  test('à la moitié de ses Victuailles, à contretemps : le tour commence sur le tac', () => {
    const e = face([8, 12]), g = C(e, GNOME);
    g.victuailles = Math.floor(g.victuaillesMax / 2) + 1;
    assert.ok(de(L(e, 'a', 'coup', g.case!), 'boss-phase').some(x => x.phase === 2));
    manche(e, 2);
    assert.equal(memoire(e).tac, true);
    assert.equal(clair(coup(e).raison!), 'Sur le tac : demi-coup');
  });
});

describe('le balancier', () => {
  test('annoncé à la manche 2, il passe à la manche 3 : qui est dessus le prend, qui s\'écarte non', () => {
    const e = face([8, 12], [9, 12]);
    manche(e, 2);
    const cases = bande(e).map(c => [...c] as Case);
    assert.deepEqual([e.boss!.annonces[0]!.type, e.boss!.annonces[0]!.tour, cases.length], ['danger', 3, 27]);
    assert.ok([[8, 11], [8, 13], [4, 12], [12, 12]].every(c => cases.some(k => eq(k, c as Case))));
    jusqua(e, 'b');
    V(e, 'b', [9, 14]);
    const d = de(manche(e, 3), 'degats').filter(x => x.source === GNOME);
    assert.deepEqual(d.map(x => [x.cible, clair(x.raison!)]), [['a', 'Coup de balancier']]);
    assert.deepEqual([memoire(e).blocages, bande(e).length], [0, 0]);
  });
  test('seul, on le bloque : pas de dégâts, plus un Pas ce tour-là, et tout compte double deux manches', () => {
    const e = face([8, 12]);
    manche(e, 2);
    ok(agir(e, 'a', 'retenir'));
    assert.equal(C(e, 'a').pas, 0);
    assert.match(clair(raison(agir(e, 'a', 'retenir'))), /déjà/);
    const evs = manche(e, 3);
    assert.equal(de(evs, 'degats').filter(x => x.cible === 'a').length, 0);
    for (const n of [3, 4]) {
      manche(e, n);
      const v = [coup(e), coup(e)];
      assert.equal(v[0]!.valeur, v[1]!.valeur);
      assert.equal(clair(v[1]!.raison!), 'Balancier coincé : coup double');
    }
    manche(e, 5);
    assert.equal(memoire(e).repart, 0);
    coup(e);
    assert.equal(clair(coup(e).raison!), 'Sur le tac : demi-coup');
  });
  test('à deux, un seul ne suffit pas ; à deux dessus, il se coince', () => {
    for (const tiennent of [['a'], ['a', 'b']]) {
      const e = face([8, 12], [9, 12]);
      manche(e, 2);
      for (const id of tiennent) { jusqua(e, id); ok(agir(e, id, 'retenir')); }
      const d = de(manche(e, 3), 'degats').filter(x => x.source === GNOME);
      assert.deepEqual([memoire(e).blocages, d.length], tiennent.length === 2 ? [1, 0] : [0, 2]);
    }
  });
  test('poussé hors des cases rouges, on ne le retient plus ; hors des cases, le bouton est gris', () => {
    const e = face([8, 12]);
    manche(e, 2);
    ok(agir(e, 'a', 'retenir'));
    C(e, 'a').case = [8, 15];
    manche(e, 3);
    assert.equal(memoire(e).blocages, 0);
    const f = face([8, 12]);
    manche(f, 2);
    V(f, 'a', [8, 14]);
    assert.match(clair(raison(agir(f, 'a', 'retenir'))), /cases rouges/);
  });
  test('en phase 2, il revient une manche plus tôt', () => {
    const suivante = (deux: boolean): number => { const e = face([8, 12]); if (deux) deuxiemePhase(e); manche(e, 3); return memoire(e).prochain; };
    assert.deepEqual([suivante(false), suivante(true)], [5, 4]);
  });
});

describe('les fours et la cadence', () => {
  test('trois fours éteints ; à côté, 2 CM en rallument un, et sa chaleur nourrit qui y finit son tour', () => {
    const e = face([8, 12]), m = memoire(e), f = m.fours[0]!;
    assert.equal(m.fours.length, 3);
    if (f.case[0] !== 8 || f.case[1] !== 12) C(e, 'a').case = [f.case[0] + 1, f.case[1]];
    C(e, 'a').victuailles -= 3000;
    const cm = C(e, 'a').cm;
    ok(agir(e, 'a', 'four'));
    assert.deepEqual([cm - C(e, 'a').cm, m.fours.filter(x => x.allume).length], [2, 1]);
    assert.ok(de(passer(e), 'soin').some(x => x.cible === 'a' && x.valeur > 0));
  });
  test('un sort Flambée en rallume un de loin, un autre élément non ; les trois : « Tous au four »', () => {
    const e = face([8, 12]), m = memoire(e);
    L(e, 'a', 'coup', m.fours[0]!.case);
    assert.equal(m.fours[0]!.allume, false);
    m.fours.forEach((f, i) => { assert.equal(m.defis['tous-les-fours'], false); L(e, 'a', 'braise', f.case); assert.equal(m.fours[i]!.allume, true); });
    assert.equal(m.defis['tous-les-fours'], true);
    assert.ok(!combatPlus.actionsDuBoss(e as never, 'a').some(x => x.id === 'four'));
  });
  test('le Minuteur raccourcit, jamais sous 25 secondes ; bloquer le balancier le remet à neuf', () => {
    const e = face([8, 12]), depart = e.minuteur.duree;
    manche(e, 2);
    assert.equal(e.minuteur.duree, depart - 3);
    ok(agir(e, 'a', 'retenir'));
    manche(e, 3);
    assert.equal(e.minuteur.duree, depart);
    manche(e, 14);
    assert.equal(e.minuteur.duree, 25);
  });
});

describe('les défis', () => {
  test('« Le sens du rythme » : perdu au premier coup sur le tac, pas pour un sort d\'aide', () => {
    const e = face([8, 12]);
    coup(e);
    L(e, 'a', 'aide', [8, 12]);
    coup(e);
    assert.equal(memoire(e).defis['sens-du-rythme'], true);
    coup(e);
    assert.equal(memoire(e).defis['sens-du-rythme'], false);
  });
  test('« Arrêt du balancier » : au deuxième blocage, pas avant', () => {
    const e = face([8, 12]);
    for (const n of [1, 2]) {
      while (!bande(e).length) passer(e);
      jusqua(e, 'a');
      ok(agir(e, 'a', 'retenir'));
      manche(e, e.manche + 1);
      assert.deepEqual([memoire(e).blocages, memoire(e).defis['deux-blocages']], [n, n === 2]);
    }
  });
});

describe('des combats entiers', () => {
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

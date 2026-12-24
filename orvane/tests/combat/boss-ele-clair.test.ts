// L'Élé-Clair : les relais et leurs câbles, les trois étincelles, le court-circuit et la ruée, puis des combats entiers.
import assert from 'node:assert/strict';
import { beforeAll, describe, test } from 'vitest';
import { combat, combatPlus } from '../../src/combat';
import type { Etat } from '../../src/combat/interne';
import type { Case } from '../../src/types/commun';
import type { BossDef } from '../../src/types/contenu';
import { combatDeBoss, toutInstaller } from './brigade';
import { actif, C, clair, D, de, eq, grille, jouer, jusqua, L, mk, ok, passer, Sp, V, verifierEtat } from './fiches';

let FICHE: BossDef;
beforeAll(() => { FICHE = toutInstaller().boss.get('ele-clair')!; });

interface Memoire {
  foyer: Case; cases: Case[]; relais: string[]; cables: Record<string, Case[]>; auSol: string[]; portees: Record<string, number>; avalees: number[]; rendues: number;
  gloutonnerie: number; frein: number; barrages: number; allume: number; defis: Record<string, boolean>;
}
const memoire = (e: Etat) => e.boss!.memoire as unknown as Memoire;
const DRAGON = 'ele-clair', FOYER: Case = [8, 9], loin = { min: 0, max: 40, modifiable: false };
/** Le dragon sans sort en haut de la salle, le foyer au milieu, et des artisans solides qui jouent avant lui. */
function face(...cases: Case[]): Etat {
  const g = combat.groupeBoss({ ...FICHE, sorts: [], gardes: [] } as BossDef, 1);
  g[0]!.case = [8, 3];
  const e = mk({
    lignes: grille(18, 18), departsA: [[8, 15]], graine: 4, boss: DRAGON, prets: g,
    artisans: cases.map((c, i) => ({
      id: 'abcd'[i]!, niveau: 112, case: c, equipement: { victuailles: 9000, ouverture: 900 - 100 * i, pas: 3 }, sorts: [
        Sp({ id: 'coup', cm: 1, rayon: loin, element: 'E', effets: [D(100, 'E')] }), Sp({ id: 'eclair', cm: 1, rayon: loin, element: 'C', effets: [D(100, 'C')] }),
        Sp({ id: 'pousse', cm: 1, rayon: loin, element: 'N', effets: [{ type: 'pousse', cases: 3 }] })
      ]
    }))
  });
  assert.deepEqual(memoire(e).foyer, FOYER);
  return e;
}
/** Les artisans passent, le dragon joue vraiment son tour. */
const suivant = (e: Etat) => (actif(e)!.id === DRAGON ? ok(combat.iaJoue(e as never, DRAGON)) : passer(e));
const manche = (e: Etat, n: number) => { const evs = []; while (e.manche < n && e.phase === 'combat') evs.push(...suivant(e)); return evs; };
const action = (e: Etat, id: string, nom: string) => ok(combat.actionBoss(e as never, id, nom));
const bouton = (e: Etat, id: string, nom: string) => combatPlus.actionsDuBoss(e as never, id).find(a => a.id === nom);
/** Les dégâts du premier coup reçu, après avoir vérifié que l'aperçu disait vrai. */
function coup(e: Etat, id: string, sort: string, cible: string) {
  const cs = C(e, cible).case!, a = combat.apercuSort(e as never, id, sort, cs), d = de(L(e, id, sort, cs), 'degats').find(x => x.cible === cible)!;
  assert.ok(a.ok);
  assert.equal(d.valeur, a.cibles.find(x => x.id === cible)!.degats?.max ?? 0);
  return { valeur: d.valeur, raison: clair(d.raison ?? '') };
}
const griller = (e: Etat, id = 'a'): void => { for (const r of memoire(e).relais.slice()) L(e, id, 'eclair', C(e, r).case!); };
/** Droit à la phase 2 : il ne lui manque qu'un coup. Les étincelles sont posées où l'on veut. */
function phase2(e: Etat, ...cases: Case[]): void {
  griller(e);
  const b = C(e, DRAGON);
  C(e, 'a').cm = 9;
  b.victuailles = Math.round(b.victuaillesMax * 0.75) + 1;
  L(e, 'a', 'coup', b.case!);
  assert.equal(e.boss!.phase, 2);
  C(e, 'a').cm = 9;
  memoire(e).auSol.forEach((id, i) => { if (cases[i]) C(e, id).case = cases[i]!; });
}
/** Droit à la phase 3, à la manche en cours. */
function phase3(e: Etat): void {
  phase2(e, [2, 9], [3, 9], [8, 12]);
  memoire(e).rendues = 2;
  for (const id of memoire(e).auSol.splice(0, 2)) { const c = C(e, id); c.vivant = false; c.case = null; }
  const a = C(e, 'a'), avant = a.case!;
  a.case = [8, 13];
  a.pas = 9;
  V(e, 'a', [8, 11]);
  V(e, 'a', [8, 10]);
  assert.equal(e.boss!.phase, 3);
  a.case = avant;
  a.cm = 9;
}

describe('1. Haute tension', () => {
  test('un relais debout : moitié des dégâts ; plus un seul : tout porte, et l\'Éclair ne fait que la moitié', () => {
    const e = face([8, 14]), b = C(e, DRAGON);
    assert.equal(memoire(e).relais.length, 3);
    b.victuailles -= 500;
    const protege = coup(e, 'a', 'coup', DRAGON);
    assert.match(protege.raison, /relais/);
    C(e, 'a').cm = 9;
    griller(e);
    const plein = coup(e, 'a', 'coup', DRAGON), eclair = coup(e, 'a', 'eclair', DRAGON);
    assert.ok(Math.abs(protege.valeur * 2 - plein.valeur) <= 1 && Math.abs(eclair.valeur * 2 - plein.valeur) <= 1);
  });
  test('tant qu\'un relais tient, l\'Éclair soigne le dragon', () => {
    const e = face([8, 14]), b = C(e, DRAGON);
    b.victuailles -= 500;
    const avant = b.victuailles;
    assert.deepEqual(coup(e, 'a', 'eclair', DRAGON), { valeur: 0, raison: 'L\'Éclair le nourrit' });
    const rendu = b.victuailles - avant;
    griller(e);
    // Il boit la moitié du coup : ce que ce même coup fera, une fois les relais grillés.
    assert.ok(rendu > 0 && Math.abs(rendu - coup(e, 'a', 'eclair', DRAGON).valeur) <= 1);
  });
  test('l\'Éclair grille un relais d\'un coup, le reste en trois ; et le défi des plombs', () => {
    const e = face([8, 14]), [r1, r2] = memoire(e).relais as [string, string];
    coup(e, 'a', 'eclair', r1);
    assert.ok(!C(e, r1).vivant);
    coup(e, 'a', 'coup', r2); coup(e, 'a', 'coup', r2);
    assert.ok(C(e, r2).vivant);
    coup(e, 'a', 'coup', r2);
    assert.ok(!C(e, r2).vivant);
    griller(e);
    assert.deepEqual([memoire(e).relais.length, memoire(e).defis['trois-plombs']], [0, false]);
    const f = face([8, 14]);
    griller(f);
    assert.equal(memoire(f).defis['trois-plombs'], true);
  });
  test('la foudre est annoncée une manche avant ; griller un relais éteint son câble ; qui s\'écarte n\'a rien', () => {
    const e = face([8, 14], [15, 15]), m = memoire(e), a = () => e.boss!.annonces.find(x => x.id === 'foudre')!, r = m.relais[0]!;
    assert.deepEqual([a().type, a().tour, Object.keys(m.cables).length], ['danger', 2, 3]);
    const sienne = m.cables[r]!.filter(c => !m.relais.slice(1).some(x => m.cables[x]!.some(k => eq(k, c))));
    assert.ok(sienne.length);
    L(e, 'a', 'eclair', C(e, r).case!);
    assert.ok(a().tour === 2 && sienne.every(c => !a().cases.some(k => eq(k, c))));
    // L'un sur une case qui clignote, l'autre à côté.
    const cible = a().cases[0]!, sur = Array.from({ length: 324 }, (_, i): Case => [i % 18, Math.floor(i / 18)]).find(c => !e.combattants.some(k => eq(k.case, c)) && !a().cases.some(k => eq(k, c)))!;
    C(e, 'a').case = sur;
    C(e, 'b').case = cible;
    assert.deepEqual(de(manche(e, 2), 'degats').filter(x => x.source === DRAGON).map(x => [x.cible, clair(x.raison!)]), [['b', 'Le jus est passé']]);
    assert.ok(!a());
  });
});

describe('2. Reprendre l\'Éclair', () => {
  test('aux trois quarts, il lâche trois étincelles et reste sonné ; il ne descend pas plus bas que 65 %', () => {
    const e = face([8, 14]), b = C(e, DRAGON);
    phase2(e);
    assert.deepEqual([memoire(e).auSol.length, memoire(e).relais.length, b.etats.some(x => x.etat === 'etourdi')], [3, 0, true]);
    for (const id of memoire(e).auSol) assert.equal(coup(e, 'a', 'coup', id).valeur, 0);
    b.victuailles = Math.round(b.victuaillesMax * 0.65) + 10;
    assert.deepEqual(coup(e, 'a', 'coup', DRAGON), { valeur: 10, raison: 'Il s\'accroche' });
    assert.equal(coup(e, 'a', 'coup', DRAGON).valeur, 0);
  });
  test('on la prend en passant à côté, elle pèse 1 Pas, on la rend en passant sur le foyer', () => {
    const e = face([8, 15]), m = memoire(e);
    phase2(e, [9, 14], [2, 9], [14, 9]);
    V(e, 'a', [8, 14]);
    assert.deepEqual([m.portees, m.auSol.length], [{ a: 1 }, 2]);
    const base = C(e, 'a').pasBase;
    manche(e, 2);
    jusqua(e, 'a');
    assert.equal(C(e, 'a').pas, base - 1);
    V(e, 'a', [8, 10]);
    assert.deepEqual([m.portees, m.rendues], [{}, 1]);
  });
  test('poussée jusqu\'au foyer, elle y saute ; poussée vers un artisan, il l\'attrape', () => {
    const e = face([8, 16], [12, 9]), m = memoire(e);
    phase2(e, [8, 12], [2, 9], [14, 14]);
    L(e, 'a', 'pousse', [8, 12]);
    assert.deepEqual([m.rendues, m.auSol.length], [1, 2]);
    C(e, 'a').case = [0, 9];
    L(e, 'a', 'pousse', [2, 9]);
    C(e, 'a').case = [5, 6];
    C(e, 'b').case = [5, 13];
    L(e, 'a', 'pousse', [5, 9]);
    assert.deepEqual(m.portees, { b: 1 });
  });
  test('le dragon file vers la plus proche ; chaque sort qui le touche lui coupe 1 Pas', () => {
    const course = (coups: number) => {
      const e = face([16, 16]);
      phase2(e, [2, 3], [2, 16], [14, 14]);
      manche(e, 2);
      assert.deepEqual(e.boss!.annonces.find(x => x.id === 'proie')!.cases, [[2, 3]]);
      jusqua(e, 'a');
      for (let i = 0; i < coups; i++) L(e, 'a', 'coup', C(e, DRAGON).case!);
      manche(e, 3);
      return { m: memoire(e), x: C(e, DRAGON).case![0] };
    };
    assert.deepEqual([course(0).x, course(2).x, course(6).x], [4, 6, 7]);
  });
  test('avalée : un relais se rallume, le défi est raté, et il la recrache deux manches après', () => {
    const e = face([16, 16]), m = memoire(e);
    phase2(e, [6, 3], [2, 16], [14, 14]);
    assert.equal(m.defis['aucune-avalee'], true);
    manche(e, 3);
    assert.deepEqual([m.auSol.length, m.avalees, m.relais.length, m.gloutonnerie, m.defis['aucune-avalee']], [2, [1], 1, 1, false]);
    const evs = manche(e, 4);
    assert.ok(de(evs, 'boss-effet').some(x => x.effet === 'eclair-recrache'));
  });
  test('le porteur tombe : l\'étincelle tombe avec lui, aucune ne se perd', () => {
    const e = face([8, 15], [12, 15]), m = memoire(e);
    phase2(e, [9, 14], [2, 9], [14, 9]);
    V(e, 'a', [8, 14]);
    C(e, 'a').victuailles = 1;
    C(e, 'a').etats.push({ etat: 'brule', tours: 3, couches: 1, source: DRAGON, valeur: 100 } as never);
    manche(e, 2);
    if (C(e, 'a').vivant) jusqua(e, 'a');
    assert.ok(!C(e, 'a').vivant);
    assert.deepEqual([m.portees, m.auSol.length], [{}, 3]);
  });
});

describe('3. Court-circuit', () => {
  test('l\'Éclair fait double dégâts ; « Se brancher » change un seul sort par tour', () => {
    const e = face([16, 16]);
    phase3(e);
    const normal = coup(e, 'a', 'coup', DRAGON), eclair = coup(e, 'a', 'eclair', DRAGON);
    assert.equal(eclair.valeur, 2 * normal.valeur);
    action(e, 'a', 'brancher');
    assert.equal(bouton(e, 'a', 'brancher')!.disponible, false);
    assert.deepEqual(coup(e, 'a', 'coup', DRAGON), { valeur: 2 * normal.valeur, raison: 'Court-circuit' });
    assert.equal(coup(e, 'a', 'coup', DRAGON).valeur, normal.valeur);
    assert.match(clair(bouton(e, 'a', 'brancher')!.raison!), /Une fois par tour/);
  });
  test('la ruée est annoncée ; un artisan posté l\'arrête net, deux fois pour le défi', () => {
    const e = face([13, 9]), m = memoire(e);
    phase3(e);
    for (let n = 1; n <= 2; n++) {
      while (!e.boss!.annonces.some(a => a.id === 'ruee')) manche(e, e.manche + 1);
      jusqua(e, 'a');
      C(e, 'a').case = [10, 9];
      action(e, 'a', 'tenir');
      assert.ok(eq(C(e, 'a').case, FOYER) && C(e, 'a').pas === 0);
      const b = C(e, DRAGON), avant = b.victuailles;
      manche(e, e.manche + 1);
      assert.ok(b.etats.some(x => x.etat === 'etourdi') && b.victuailles === avant);
      assert.deepEqual([m.barrages, m.defis['deux-barrages']], [n, n === 2]);
    }
  });
  test('personne au foyer : il se rebranche, reprend des Victuailles et rallume un relais ; enraciné, il vient quand même', () => {
    const e = face([16, 16]), m = memoire(e), b = C(e, DRAGON);
    phase3(e);
    while (!e.boss!.annonces.some(a => a.id === 'ruee')) manche(e, e.manche + 1);
    b.etats.push({ etat: 'enracine', tours: 5, couches: 1, source: 'a' } as never);
    const avant = b.victuailles;
    manche(e, e.manche + 1);
    assert.ok(eq(b.case, FOYER));
    assert.ok(Math.abs(b.victuailles - avant - b.victuaillesMax * 0.08) <= 1);
    assert.deepEqual([m.relais.length, m.barrages], [1, 0]);
  });
  test('à court de jus, il rétrécit en petit néon, et tout le monde rentre chez soi', () => {
    const e = face([16, 16]);
    phase3(e);
    C(e, DRAGON).victuailles = 1;
    const evs = L(e, 'a', 'coup', C(e, DRAGON).case!);
    assert.ok(de(evs, 'boss-effet').some(x => x.effet === 'neon-qui-gresille'));
    assert.deepEqual([e.phase, e.resultat!.vainqueur], ['fin', 'artisans']);
  });
});

describe('des combats entiers', () => {
  for (const n of [1, 2, 3, 4]) test(n + (n > 1 ? ' artisans' : ' artisan') + ' : l\'IA finit le combat, sans avertissement ni état incohérent, et aucune étincelle ne se perd', () => {
    for (let g = 1; g <= 6; g++) {
      const e = combatDeBoss(FICHE, n, { graine: g }), m = memoire(e);
      jouer(e, {
        surveiller: x => {
          verifierEtat(x, n + ' artisans, graine ' + g + ', manche ' + x.manche);
          if (x.boss!.phase === 2 && x.phase === 'combat') assert.equal(m.auSol.length + m.avalees.length + m.rendues + Object.values(m.portees).reduce((s, k) => s + k, 0), 3);
        }
      });
      assert.deepEqual(e.avertissements, []);
    }
  });
  test('reprise depuis le JSON à n\'importe quel tour : le même combat', () => {
    const e = combatDeBoss(FICHE, 3, { graine: 7 });
    let copie = JSON.parse(JSON.stringify(e)) as Etat;
    for (let i = 0; i < 90 && e.phase === 'combat'; i++) {
      ok(combat.iaJoue(e as never, actif(e)!.id));
      ok(combat.iaJoue(copie as never, actif(copie)!.id));
      assert.equal(JSON.stringify(copie), JSON.stringify(e));
      copie = JSON.parse(JSON.stringify(copie)) as Etat;
    }
  });
});

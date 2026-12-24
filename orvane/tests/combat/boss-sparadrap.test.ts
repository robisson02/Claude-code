// Le Sparadrap : les bandes, l'élastique, le coup sec, les trois façons de se décoller, le déballage et sa tempête, et des combats entiers de 1 à 4 artisans.
import assert from 'node:assert/strict';
import { beforeAll, describe, test } from 'vitest';
import { combat, combatPlus } from '../../src/combat';
import { distance } from '../../src/combat/base';
import type { Etat } from '../../src/combat/interne';
import type { Evenement } from '../../src/combat/types';
import type { Case } from '../../src/types/commun';
import type { BossDef } from '../../src/types/contenu';
import { combatDeBoss, toutInstaller } from './brigade';
import { actif, C, clair, D, de, eq, grille, jouer, L, mk, ok, passer, raison, Sp, verifierEtat } from './fiches';

let FICHE: BossDef;
beforeAll(() => { FICHE = toutInstaller().boss.get('sparadrap')!; });

interface Memoire { bandes: Record<string, number>; prevenus: string[]; deballe: number; defis: Record<string, boolean> }
const memoire = (e: Etat) => e.boss!.memoire as unknown as Memoire;
const lui = (e: Etat) => C(e, 'sparadrap');
/** Un Sparadrap sans garde, au milieu de la salle ; `n` artisans solides, qui jouent avant lui. `sorts` : ceux qu'il garde. */
const face = (o: { n?: number; sorts?: number; coup?: number; ou?: Case[] } = {}): Etat => {
  const g = combat.groupeBoss({ ...FICHE, sorts: FICHE.sorts.slice(0, o.sorts ?? 0), gardes: [] }, 1), ou = o.ou ?? [[9, 10], [2, 2]];
  g[0]!.case = [9, 9];
  return mk({
    lignes: grille(19, 19), departsA: ou, graine: 5, boss: 'sparadrap', prets: g,
    artisans: ['a', 'b'].slice(0, o.n ?? 1).map((id, i) => ({
      id, niveau: 40, case: ou[i]!, equipement: { victuailles: 9000, ouverture: 900 - i, pas: 6 },
      sorts: [Sp({ id: 'coup', cm: 1, effets: [D(o.coup ?? 10)] }), Sp({ id: 'braise', cm: 1, element: 'F', cible: 'case', rayon: { min: 0, max: 9, modifiable: false }, zone: { forme: 'croix', taille: 1 }, effets: [D(5)] })]
    }))
  });
};
const manche = (e: Etat, n: number): Evenement[] => { const evs: Evenement[] = []; while (e.manche < n && e.phase === 'combat') evs.push(...passer(e)); return evs; };
const aLui = (e: Etat): void => { while (actif(e)!.id !== 'sparadrap') passer(e); };
const effets = (evs: Evenement[]) => de(evs, 'boss-effet').map(x => x.effet);
const raisons = (evs: Evenement[], id: string) => de(evs, 'degats').filter(x => x.cible === id).map(x => clair(x.raison ?? ''));
const boutons = (e: Etat, id = 'a') => combatPlus.actionsDuBoss(e as never, id);
const pc = (e: Etat, id: string, n: number) => Math.round(C(e, id).victuaillesMax * n / 100);

describe('les bandes', () => {
  test('chacun de ses coups en colle une, trois au plus ; à la troisième, le défi est raté', () => {
    const e = face({ sorts: 1 });
    assert.equal(memoire(e).defis['aucun-adherent'], true);
    for (let coups = 0; coups < 4;) {
      aLui(e);
      memoire(e).prevenus = []; // pas de coup sec ici
      coups += de(ok(combat.iaJoue(e as never, 'sparadrap')), 'degats').filter(x => x.cible === 'a').length;
      assert.equal(memoire(e).bandes.a, Math.min(3, coups));
      assert.equal(memoire(e).defis['aucun-adherent'], coups < 3);
    }
    const j = e.boss!.jauges.find(x => x.id === 'bandes-a')!;
    assert.deepEqual([clair(j.nom), j.valeur, j.max], ['Tes bandes', 3, 3]);
  });
  test('l\'élastique ramène un Adhérent à deux cases ; avec deux bandes, on va où on veut', () => {
    for (const n of [2, 3]) {
      const e = face({ ou: [[9, 11]] });
      memoire(e).bandes.a = n;
      ok(combat.deplacer(e as never, 'a', [10, 10]));
      assert.ok(eq(C(e, 'a').case, [10, 10]), 'à deux cases, l\'élastique ne tire pas');
      const evs = ok(combat.deplacer(e as never, 'a', [10, 12]));
      assert.equal(effets(evs).includes('elastique-bond'), n === 3);
      assert.equal(distance(C(e, 'a').case!, lui(e).case!), n === 3 ? 2 : 4);
      verifierEtat(e);
    }
  });
  test('quand il s\'en va, il traîne ses Adhérents derrière lui ; un artisan planté ne bouge pas', () => {
    for (const plante of [false, true]) {
      const e = face({ ou: [[9, 11]] });
      memoire(e).bandes.a = 3;
      if (plante) C(e, 'a').etats.push({ etat: 'plante', tours: 9, couches: 1, source: 'a' } as never);
      aLui(e);
      ok(combat.deplacer(e as never, 'sparadrap', [9, 5]));
      assert.equal(distance(C(e, 'a').case!, lui(e).case!), plante ? 6 : 2);
    }
  });
  test('Adhérent une manche entière : il arrache tout d\'un coup sec ; une bande de moins suffit à l\'éviter', () => {
    for (const pare of [false, true]) {
      const e = face();
      memoire(e).bandes.a = 3;
      assert.deepEqual(raisons(manche(e, 2), 'a'), [], 'd\'abord, il prévient');
      assert.match(clair(e.boss!.consigne), /Te voilà Adhérent ! Arrache au moins une bande avant la prochaine manche/);
      if (pare) ok(combat.actionBoss(e as never, 'a', 'arracher'));
      const v = C(e, 'a').victuailles, evs = manche(e, 3);
      assert.deepEqual(raisons(evs, 'a'), pare ? [] : ['Arraché d\'un coup sec']);
      assert.equal(memoire(e).bandes.a, pare ? 2 : 0);
      if (!pare) assert.equal(v - C(e, 'a').victuailles, pc(e, 'a', 16));
    }
  });
});

describe('se décoller', () => {
  test('arracher ses bandes, une par une : 1 CM, et ça pique', () => {
    const e = face();
    assert.deepEqual(boutons(e), [], 'aucune bande, aucun bouton');
    memoire(e).bandes.a = 2;
    const { cm, victuailles } = C(e, 'a');
    assert.deepEqual(boutons(e).map(b => [b.id, b.cm, b.disponible]), [['arracher', 1, true]]);
    ok(combat.actionBoss(e as never, 'a', 'arracher'));
    assert.equal(memoire(e).bandes.a, 1);
    assert.equal(C(e, 'a').cm, cm - 1);
    assert.equal(victuailles - C(e, 'a').victuailles, pc(e, 'a', 1));
  });
  test('un ami au contact enlève tout d\'un coup ; de loin, il ne peut rien', () => {
    const e = face({ n: 2 });
    memoire(e).bandes.b = 3;
    assert.equal(boutons(e).length, 1);
    assert.equal(boutons(e)[0]!.disponible, false);
    assert.match(raison(combat.actionBoss(e as never, 'a', 'decoller')), /à côté d'un ami/);
    C(e, 'b').case = [9, 11];
    assert.match(clair(boutons(e)[0]!.nom), /^Décoller /);
    const cm = C(e, 'a').cm;
    ok(combat.actionBoss(e as never, 'a', 'decoller'));
    assert.equal(memoire(e).bandes.b, 0);
    assert.equal(C(e, 'a').cm, cm - 1);
    assert.deepEqual(boutons(e), []);
  });
  test('un sort de Flambée fait fondre les bandes des artisans qu\'il couvre, et d\'eux seuls', () => {
    const e = face({ n: 2, ou: [[9, 13], [2, 2]] });
    memoire(e).bandes = { a: 2, b: 3 };
    L(e, 'a', 'coup', [9, 9]);
    L(e, 'a', 'braise', [9, 9]);
    assert.deepEqual(memoire(e).bandes, { a: 2, b: 3 }, 'ni un autre élément, ni une flamme trop loin');
    const v = C(e, 'a').victuailles, evs = L(e, 'a', 'braise', [9, 12]);
    assert.ok(effets(evs).includes('flambee-bandes'));
    assert.deepEqual(memoire(e).bandes, { a: 0, b: 3 });
    assert.equal(C(e, 'a').victuailles, v, 'elle ne brûle pas les amis');
  });
  test('l\'ordinateur ne reste jamais Adhérent, et décolle ses amis', () => {
    const e = face({ n: 2 });
    memoire(e).bandes = { a: 3, b: 3 };
    C(e, 'b').case = [9, 11];
    const evs = ok(combat.iaJoue(e as never, 'a'));
    assert.ok(effets(evs).filter(x => x === 'papier-arrache').length >= 2);
    assert.ok(memoire(e).bandes.a! < 3);
    assert.equal(memoire(e).bandes.b, 0);
  });
});

describe('le déballage', () => {
  /** Déballé à la manche 1, sans sort. */
  const deballe = (ou?: Case[]): Etat => { const e = face({ coup: 100, n: ou?.length ?? 1, ...(ou ? { ou } : {}) }); lui(e).victuailles = Math.floor(lui(e).victuaillesMax / 2); L(e, 'a', 'coup', [9, 9]); return e; };
  test('à la moitié : une case de portée en plus, et il encaisse un quart de plus', () => {
    const e = face({ coup: 100 }), avant = lui(e).victuailles;
    L(e, 'a', 'coup', [9, 9]);
    const simple = avant - lui(e).victuailles;
    lui(e).victuailles = Math.floor(lui(e).victuaillesMax / 2);
    assert.equal(de(L(e, 'a', 'coup', [9, 9]), 'boss-phase')[0]!.phase, 2);
    assert.ok(lui(e).bonus.some(b => b.carac === 'rayon' && b.valeur === 1 && b.tours === 0));
    const v = lui(e).victuailles;
    L(e, 'a', 'coup', [9, 9]);
    assert.ok(Math.abs(v - lui(e).victuailles - simple * 1.25) <= 1);
  });
  test('une manche sur deux, la tempête annoncée couvre tout un côté : on n\'y voit plus rien, sauf de l\'autre côté', () => {
    for (const reste of [true, false]) {
      const e = deballe();
      assert.equal(e.boss!.annonces.length, 0);
      manche(e, 2);
      const a = e.boss!.annonces.find(x => x.id === 'tempete')!;
      assert.equal(a.tour, 3);
      assert.ok(a.cases.length > 100 && a.cases.every(c => c[1] > 9), 'le côté où il se tient');
      assert.match(clair(e.boss!.consigne), /passe de l'autre côté/);
      C(e, 'a').case = reste ? [9, 11] : [8, 9];
      const evs = manche(e, 3);
      assert.deepEqual(raisons(evs, 'a'), reste ? ['Du sablé plein les yeux'] : []);
      assert.equal(C(e, 'a').etats.some(x => x.etat === 'aveugle'), reste);
      assert.equal(e.boss!.annonces.length, 0);
      manche(e, 4);
      assert.equal(e.boss!.annonces.find(x => x.id === 'tempete')!.tour, 5);
    }
  });
  test('elle choisit le côté d\'où l\'on peut sortir', () => {
    const e = deballe([[9, 11], [16, 9]]);
    manche(e, 2);
    assert.ok(e.boss!.annonces.find(x => x.id === 'tempete')!.cases.every(c => c[1] > 9));
  });
});

describe('des combats entiers', () => {
  for (const n of [1, 2, 3, 4]) test(n + (n > 1 ? ' artisans' : ' artisan') + ' : l\'IA finit le combat, sans avertissement ni état incohérent', () => {
    for (let g = 1; g <= 3; g++) {
      const e = combatDeBoss(FICHE, n, { graine: g });
      jouer(e, { surveiller: x => verifierEtat(x, n + ' artisans, graine ' + g + ', manche ' + x.manche) });
      assert.deepEqual(e.avertissements, []);
    }
  });
  test('reprise depuis le JSON à n\'importe quel tour : le même combat', () => {
    const e = combatDeBoss(FICHE, 3, { graine: 7 });
    let copie = JSON.parse(JSON.stringify(e)) as Etat;
    for (let i = 0; i < 50 && e.phase === 'combat'; i++) {
      ok(combat.iaJoue(e as never, actif(e)!.id));
      ok(combat.iaJoue(copie as never, actif(copie)!.id));
      assert.equal(JSON.stringify(copie), JSON.stringify(e));
      copie = JSON.parse(JSON.stringify(copie)) as Etat;
    }
  });
});

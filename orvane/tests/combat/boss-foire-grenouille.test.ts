// La Foire-Grenouille : les tas et leurs cachettes, la langue qui vole, les têtards pressés, le grenier, et des combats entiers de 1 à 4 artisans.
import assert from 'node:assert/strict';
import { beforeAll, describe, test } from 'vitest';
import { combat, combatPlus } from '../../src/combat';
import { distance } from '../../src/combat/base';
import type { Etat } from '../../src/combat/interne';
import type { Evenement } from '../../src/combat/types';
import type { Case } from '../../src/types/commun';
import type { BossDef } from '../../src/types/contenu';
import { combatDeBoss, toutInstaller } from './brigade';
import { actif, C, clair, D, de, grille, jouer, L, mk, ok, passer, raison, Sp, verifierEtat } from './fiches';

let FICHE: BossDef;
beforeAll(() => { FICHE = toutInstaller().boss.get('foire-grenouille')!; });

interface Memoire { tas: Record<string, 'affaire' | 'piege' | 'tetard'>; poses: number; tetards: Record<string, number>; poche: { de: string; ref: string | null; perdu: number } | null; defis: Record<string, boolean> }
const memoire = (e: Etat) => e.boss!.memoire as unknown as Memoire;
const elle = (e: Etat) => C(e, 'foire-grenouille');
const tas = (e: Etat) => Object.keys(memoire(e).tas);
/** Une grenouille sans garde ; un artisan solide, qui joue avant elle. `sorts` : ceux qu'elle garde (le premier est sa langue). */
const face = (o: { sorts?: number; coup?: number } = {}): Etat => {
  const g = combat.groupeBoss({ ...FICHE, sorts: FICHE.sorts.slice(0, o.sorts ?? 0), gardes: [] }, 1);
  g[0]!.case = [9, 4];
  return mk({
    lignes: grille(19, 19), departsA: [[9, 16], [8, 16]], graine: 6, boss: 'foire-grenouille', prets: g,
    artisans: [{ id: 'a', niveau: 54, case: [9, 16], sorts: [Sp({ id: 'coup', cm: 1, effets: [D(o.coup ?? 10)] })], equipement: { victuailles: 9000, ouverture: 900 } }]
  });
};
const manche = (e: Etat, n: number): Evenement[] => { const evs: Evenement[] = []; while (e.manche < n && e.phase === 'combat') evs.push(...passer(e)); return evs; };
const aMoi = (e: Etat): void => { while (actif(e)!.id !== 'a') passer(e); C(e, 'a').cm = 6; };
const sonTour = (e: Etat): Evenement[] => { while (actif(e)!.id !== 'foire-grenouille') passer(e); return ok(combat.iaJoue(e as never, 'foire-grenouille')); };
const effets = (evs: Evenement[]) => de(evs, 'boss-effet').map(x => x.effet);
const bouton = (e: Etat) => combatPlus.actionsDuBoss(e as never, 'a')[0];
/** Pose l'artisan sur la case libre la plus proche de celle-ci. */
const aCote = (e: Etat, c: Case): void => {
  C(e, 'a').case = null;
  const pris = new Set(e.combattants.filter(k => k.vivant && k.case).map(k => k.case!.join())), libres: Case[] = [];
  for (let y = 0; y < 19; y++) for (let x = 0; x < 19; x++) if (!pris.has(x + ',' + y)) libres.push([x, y]);
  C(e, 'a').case = libres.sort((a, b) => distance(a, c) - distance(b, c))[0]!;
};
/** Loin de tous les tas. */
const isoler = (e: Etat): void => { elle(e).case = [9, 1]; };

describe('les tas', () => {
  test('cinq tas écartés, hors du tour, et elle déjà cachée derrière l\'un d\'eux', () => {
    for (let g = 1; g <= 6; g++) for (const n of [1, 3]) {
      const e = combatDeBoss(FICHE, n, { graine: g }), cases = tas(e).map(id => C(e, id).case!);
      assert.equal(cases.length, 5);
      assert.equal(Object.values(memoire(e).tas).filter(x => x === 'tetard').length, n > 1 ? 2 : 1);
      for (const id of tas(e)) assert.ok(!e.frise.includes(id) && C(e, id).etats.some(x => x.etat === 'plante'));
      for (const a of cases) for (const b of cases) assert.ok(a === b || distance(a, b) >= 2);
      assert.ok(cases.some(c => distance(c, elle(e).case!) === 1));
    }
  });
  test('collée à un tas, elle n\'encaisse que la moitié des coups, et l\'aperçu le sait', () => {
    const e = face({ coup: 100 }), vise = () => { const a = combat.apercuSort(e as never, 'a', 'coup', elle(e).case!); assert.ok(a.ok); return a.cibles[0]!; };
    const cachee = vise(), v = elle(e).victuailles;
    assert.equal(clair(cachee.raison!), 'Cachée derrière son fourbi');
    L(e, 'a', 'coup', elle(e).case!);
    const demi = v - elle(e).victuailles;
    assert.ok(demi >= cachee.degats!.min && demi <= cachee.degats!.max);
    isoler(e);
    aCote(e, [9, 4]);
    const w = elle(e).victuailles;
    L(e, 'a', 'coup', elle(e).case!);
    assert.ok(Math.abs(w - elle(e).victuailles - 2 * demi) <= 2);
  });
  test('elle saute à chaque tour, d\'un tas à un autre, ou droit sur l\'artisan s\'il n\'en reste plus', () => {
    const e = face();
    C(e, 'a').case = [9, 10];
    for (let i = 0; i < 3; i++) {
      const avant = tas(e).filter(id => distance(C(e, id).case!, elle(e).case!) === 1);
      assert.ok(effets(sonTour(e)).includes('bond-tas'));
      assert.ok(tas(e).some(id => !avant.includes(id) && distance(C(e, id).case!, elle(e).case!) === 1));
    }
    for (const id of tas(e)) { C(e, id).vivant = false; C(e, id).case = null; }
    memoire(e).tas = {};
    isoler(e);
    const loin = distance(elle(e).case!, C(e, 'a').case!);
    sonTour(e);
    assert.ok(distance(elle(e).case!, C(e, 'a').case!) <= loin - 5);
  });
  test('fouiller, au contact et pour 1 CM : bonne affaire, piège ou têtard ; le dernier tas vidé, le défi', () => {
    const e = face(), vu = { affaire: 0, piege: 0, tetard: 0 };
    assert.equal(bouton(e)!.disponible, false);
    assert.match(raison(combat.actionBoss(e as never, 'a', 'fouiller')), /à côté d'un tas/);
    isoler(e);
    for (const id of tas(e)) {
      aMoi(e);
      isoler(e);
      aCote(e, C(e, id).case!);
      C(e, 'a').victuailles = Math.round(C(e, 'a').victuaillesMax / 2);
      const quoi = memoire(e).tas[id]!, cm = C(e, 'a').cm, evs = ok(combat.actionBoss(e as never, 'a', 'fouiller'));
      vu[quoi]++;
      assert.equal(C(e, 'a').cm, cm - 1);
      assert.equal(C(e, id).vivant, false);
      assert.equal(de(evs, 'invoque').length, quoi === 'tetard' ? 1 : 0);
      assert.equal(de(evs, 'degats').some(x => clair(x.raison ?? '') === 'Piège à souris'), quoi === 'piege');
      assert.equal(effets(evs).includes('papier-trouvaille'), quoi === 'affaire');
      if (quoi === 'affaire') assert.ok(de(evs, 'soin').length + de(evs, 'bouclier').length + de(evs, 'bonus').length === 1);
      assert.equal(memoire(e).defis['range-ta-chambre'], !tas(e).length);
    }
    assert.deepEqual(vu, { affaire: 3, piege: 1, tetard: 1 });
    assert.equal(bouton(e), undefined);
    verifierEtat(e);
  });
  test('casser un tas de loin : ni piège ni affaire, mais le têtard sort quand même', () => {
    const e = face({ coup: 9000 });
    for (const id of tas(e)) {
      aMoi(e);
      const quoi = memoire(e).tas[id], v = C(e, 'a').victuailles, evs = L(e, 'a', 'coup', C(e, id).case!);
      assert.equal(de(evs, 'invoque').length, quoi === 'tetard' ? 1 : 0);
      assert.equal(C(e, 'a').victuailles, v);
      assert.equal(effets(evs).includes('papier-trouvaille'), false);
    }
    assert.equal(tas(e).length, 0);
  });
});

describe('la langue et les têtards', () => {
  const voler = (e: Etat): Evenement[] => { manche(e, 2); isoler(e); aCote(e, [9, 6]); return sonTour(e); };
  test('elle gobe un objet du sac ; sans riposte, elle s\'en sert à son tour suivant', () => {
    const e = face({ sorts: 1 }), pains = C(e, 'a').objets['pain-de-route']!;
    assert.ok(effets(voler(e)).includes('langue-gobe'));
    assert.equal(C(e, 'a').objets['pain-de-route'], pains - 1);
    assert.match(clair(e.boss!.consigne), /Elle a gobé : Pain de route\. Fais-lui perdre \d+ Victuailles/);
    elle(e).victuailles = Math.round(elle(e).victuaillesMax * 0.8);
    const v = elle(e).victuailles, evs = sonTour(e);
    assert.ok(effets(evs).includes('repas-vole'));
    assert.equal(elle(e).victuailles - v, Math.round(elle(e).victuaillesMax * 0.09));
    assert.equal(memoire(e).defis['rien-dans-les-poches'], false);
  });
  test('assez de coups avant son tour : elle le recrache dans le sac', () => {
    const e = face({ sorts: 1, coup: 9000 }), pains = C(e, 'a').objets['pain-de-route']!;
    voler(e);
    elle(e).victuaillesMax *= 1000;
    elle(e).victuailles = elle(e).victuaillesMax;
    memoire(e).poche!.perdu = Math.round(elle(e).victuaillesMax * 0.06) - 5;
    aMoi(e);
    const evs = L(e, 'a', 'coup', elle(e).case!);
    assert.ok(effets(evs).includes('chute-objet'));
    assert.equal(C(e, 'a').objets['pain-de-route'], pains);
    assert.equal(memoire(e).poche, null);
    assert.equal(effets(sonTour(e)).includes('repas-vole'), false);
    assert.equal(memoire(e).defis['rien-dans-les-poches'], true);
  });
  test('sac vide : elle gobe le goûter, et la règle reste la même', () => {
    const e = face({ sorts: 1 });
    C(e, 'a').objets = {};
    voler(e);
    assert.match(clair(e.boss!.consigne), /Elle a gobé : le goûter de /);
    assert.ok(effets(sonTour(e)).includes('repas-vole'));
  });
  test('un têtard qui passe trois manches debout devient grenouille ; battu avant, non', () => {
    for (const battu of [false, true]) {
      const e = face({ coup: 9000 }), id = tas(e).find(x => memoire(e).tas[x] === 'tetard')!;
      const petit = C(e, de(L(e, 'a', 'coup', C(e, id).case!), 'invoque')[0]!.id);
      assert.equal(e.boss!.jauges.find(j => j.id === 'tetards')!.max, 3);
      petit.case = [18, 18];
      if (battu) L(e, 'a', 'coup', petit.case);
      assert.equal(effets(manche(e, 3)).includes('mue-grenouille'), false);
      const evs = manche(e, 4);
      assert.equal(effets(evs).includes('mue-grenouille'), !battu);
      assert.equal(memoire(e).defis['aucune-grenouille'], battu);
      if (battu) { assert.equal(e.boss!.jauges.some(j => j.id === 'tetards'), false); continue; }
      const grande = C(e, de(evs, 'invoque')[0]!.id);
      assert.equal(grande.victuaillesMax, petit.victuaillesMax * 2);
      assert.ok(grande.bonus.some(b => b.carac === 'degatsPct' && b.valeur === 60 && b.tours === 0));
      assert.equal(petit.vivant, false);
    }
  });
});

describe('le grenier', () => {
  test('à la moitié, trois tas de plus, une seule fois ; à sa chute, le fourbi part avec elle', () => {
    const e = face({ coup: 100 });
    elle(e).victuailles = Math.floor(elle(e).victuaillesMax / 2);
    const evs = L(e, 'a', 'coup', elle(e).case!);
    assert.equal(de(evs, 'boss-phase')[0]!.phase, 2);
    assert.equal(tas(e).length, 8);
    L(e, 'a', 'coup', elle(e).case!);
    assert.equal(tas(e).length, 8);
    elle(e).victuailles = 1;
    assert.equal(de(L(e, 'a', 'coup', elle(e).case!), 'fin')[0]!.vainqueur, 'artisans');
    assert.equal(e.combattants.some(c => c.vivant && c.camp === 'monstres'), false);
    assert.equal(memoire(e).defis['range-ta-chambre'], false);
    verifierEtat(e);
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

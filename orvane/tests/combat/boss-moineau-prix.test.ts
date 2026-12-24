// Le Moineau-Prix : le nid qui monte, les miettes qui le détournent, la sieste, l'achat en gros, et des combats entiers à plusieurs niveaux.
import assert from 'node:assert/strict';
import { beforeAll, describe, test } from 'vitest';
import { combat, combatPlus } from '../../src/combat';
import { distance } from '../../src/combat/base';
import { praticable } from '../../src/combat/grille';
import type { Etat } from '../../src/combat/interne';
import type { Evenement } from '../../src/combat/types';
import type { Case } from '../../src/types/commun';
import type { BossDef } from '../../src/types/contenu';
import { combatDeBoss, toutInstaller } from './brigade';
import { actif, C, clair, D, de, grille, jouer, L, mk, ok, passer, raison, Sp, verifierEtat } from './fiches';

let FICHE: BossDef;
beforeAll(() => { FICHE = toutInstaller().boss.get('moineau-prix')!; });

interface Memoire { nid: Case; brindilles: number; miettes: { ou: Case } | null; prochaine: number; jabot: number; plein: boolean; defis: Record<string, boolean> }
const memoire = (e: Etat) => e.boss!.memoire as unknown as Memoire;
const lui = (e: Etat) => C(e, 'moineau-prix');
/** Un moineau sans garde ; des artisans solides, qui jouent avant lui. */
const face = (o: { artisans?: number; sorts?: BossDef['sorts']; coup?: number } = {}): Etat => {
  const g = combat.groupeBoss({ ...FICHE, sorts: o.sorts ?? [], gardes: [] }, 1, { niveau: 50 });
  g[0]!.case = [9, 4];
  return mk({
    lignes: grille(19, 19), departsA: [[9, 16], [8, 16], [7, 16], [6, 16]], graine: 4, boss: 'moineau-prix', prets: g,
    artisans: Array.from({ length: o.artisans ?? 1 }, (_, i) => ({ id: 'abcd'[i]!, niveau: 50, case: [9 - i, 16] as Case, sorts: [Sp({ id: 'coup', cm: 1, rayon: { min: 0, max: 30, modifiable: false }, effets: [D(o.coup ?? 10)] })], equipement: { victuailles: 9000, ouverture: 900 } }))
  });
};
const aMoi = (e: Etat): void => { while (actif(e)!.id !== 'a') passer(e); C(e, 'a').cm = 6; };
const sonTour = (e: Etat): Evenement[] => { while (actif(e)!.id !== 'moineau-prix') passer(e); return ok(combat.iaJoue(e as never, 'moineau-prix')); };
const effets = (evs: Evenement[]) => de(evs, 'boss-effet').map(x => x.effet);
const bouton = (e: Etat, id: string) => combatPlus.actionsDuBoss(e as never, 'a').find(x => x.id === id)!;
const agir = (e: Etat, id: string) => combat.actionBoss(e as never, 'a', id);
/** Attend de pouvoir semer, sème depuis cette case, puis s'écarte. */
const semer = (e: Etat, ou: Case, apres: Case): Evenement[] => {
  do aMoi(e); while (!bouton(e, 'semer').disponible && passer(e));
  C(e, 'a').case = ou;
  const evs = ok(agir(e, 'semer'));
  C(e, 'a').case = apres;
  return evs;
};

describe('le nid', () => {
  test('au milieu de la salle, infranchissable, et lui juste à côté', () => {
    for (let g = 1; g <= 5; g++) for (const n of [1, 4]) {
      const e = combatDeBoss({ ...FICHE, niveaux: [40, 40] }, n, { graine: g }), [x, y] = memoire(e).nid;
      assert.equal(praticable(e, x, y), false);
      assert.equal(distance(lui(e).case!, [x, y]), 1);
      assert.equal(e.boss!.jauges.find(j => j.id === 'nid')!.valeur, 0);
    }
  });
  test('une brindille par tour, d\'où qu\'il soit ; chacune ajoute 8 % à ses coups', () => {
    const e = face({ sorts: [Sp({ id: 'pique', cm: 9, rayon: { min: 0, max: 30, modifiable: false }, effets: [D(100)] })] });
    for (const n of [1, 2, 3]) {
      lui(e).case = [0, n];
      assert.ok(effets(sonTour(e)).includes('chute-brindille'));
      assert.equal(memoire(e).brindilles, n);
    }
    while (actif(e)!.id !== 'moineau-prix') passer(e);
    const coup = (n: number): number => { const x = JSON.parse(JSON.stringify(e)) as Etat; memoire(x).brindilles = n; return de(L(x, 'moineau-prix', 'pique', C(x, 'a').case!), 'degats')[0]!.valeur; }, nu = coup(0);
    assert.ok(Math.abs(coup(5) - nu * 1.4) <= 1 && Math.abs(coup(8) - nu * 1.64) <= 1);
  });
  test('au contact, on le défait : 1 CM la brindille ; trop loin ou vide, non', () => {
    const e = face();
    sonTour(e);
    sonTour(e);
    aMoi(e);
    assert.match(raison(agir(e, 'defaire')), /à côté du nid/);
    const [x, y] = memoire(e).nid;
    lui(e).case = [0, 0];
    C(e, 'a').case = [x, y + 1];
    for (const reste of [1, 0]) {
      const cm = C(e, 'a').cm;
      ok(agir(e, 'defaire'));
      assert.equal(C(e, 'a').cm, cm - 1);
      assert.equal(memoire(e).brindilles, reste);
      assert.equal(memoire(e).defis['nid-vide'], !reste);
    }
    assert.match(raison(agir(e, 'defaire')), /vide/);
  });
  test('quatre artisans autour du nid : pas une brindille', () => {
    const e = face({ artisans: 4 }), [x, y] = memoire(e).nid, places: Case[] = [[x, y + 1], [x, y - 1], [x - 1, y], [x + 1, y]];
    lui(e).case = [0, 0];
    places.forEach((c, i) => { C(e, 'abcd'[i]!).case = c; });
    assert.ok(effets(sonTour(e)).includes('colere-nid'));
    assert.equal(memoire(e).brindilles, 0);
    assert.ok(distance(lui(e).case!, [x, y]) > 1);
  });
});

describe('les miettes', () => {
  test('annoncées, puis il s\'y pose : les ailes touchent la case et ses voisines, et il ne fait rien d\'autre', () => {
    for (const reste of [true, false]) {
      const e = face({ sorts: [Sp({ id: 'pique', cm: 3, rayon: { min: 0, max: 30, modifiable: false }, effets: [D(100)] })] }), ou: Case = [5, 14], evs = semer(e, ou, reste ? [5, 13] : [5, 12]), v = C(e, 'a').victuailles;
      const annonce = de(evs, 'boss-annonce')[0]!.annonce;
      assert.equal(annonce.type, 'danger');
      assert.equal(annonce.cases.length, 5);
      const tour = sonTour(e);
      assert.deepEqual(lui(e).case, ou);
      assert.equal(de(tour, 'lancer').length, 0);
      assert.equal(memoire(e).brindilles, 0);
      assert.equal(C(e, 'a').victuailles < v, reste);
      assert.equal(e.sol.some(o => o.aspect === 'miettes-par-terre'), false);
      assert.equal(e.boss!.annonces.length, 0);
    }
  });
  test('le bec plein, il encaisse 40 % de plus jusqu\'à son tour suivant, et l\'aperçu le sait', () => {
    const e = face({ coup: 100 }), frappe = (): number => { const v = lui(e).victuailles; aMoi(e); L(e, 'a', 'coup', lui(e).case!); return v - lui(e).victuailles; }, normal = frappe();
    semer(e, [5, 14], [5, 10]);
    sonTour(e);
    aMoi(e);
    const a = combat.apercuSort(e as never, 'a', 'coup', lui(e).case!);
    assert.ok(a.ok);
    assert.equal(clair(a.cibles[0]!.raison!), 'Bec plein');
    const plein = frappe();
    assert.ok(plein >= a.cibles[0]!.degats!.min && plein <= a.cibles[0]!.degats!.max && Math.abs(plein - normal * 1.4) <= 2);
    sonTour(e);
    assert.ok(Math.abs(frappe() - normal) <= 1);
  });
  test('2 CM, une seule poignée au sol, et la suivante trois manches plus tard', () => {
    const e = face(), cm = C(e, 'a').cm;
    ok(agir(e, 'semer'));
    assert.equal(C(e, 'a').cm, cm - 2);
    assert.match(raison(agir(e, 'semer')), /déjà des miettes/);
    sonTour(e);
    for (const m of [2, 3]) { aMoi(e); assert.equal(e.manche, m); assert.match(raison(agir(e, 'semer')), /avant la manche 4/); passer(e); }
    aMoi(e);
    assert.equal(e.manche, 4);
    ok(agir(e, 'semer'));
  });
  test('deux poignées : il dort tout son tour suivant, puis reprend ; deux siestes, le défi', () => {
    const e = face();
    for (const n of [1, 2]) {
      semer(e, [5, 14], [5, 10]);
      assert.equal(effets(sonTour(e)).includes('festin-sieste'), false);
      semer(e, [5, 14], [5, 10]);
      assert.ok(effets(sonTour(e)).includes('festin-sieste'));
      // Son tour fini, la manche de la sieste vient de commencer.
      const dort = e.manche, nid = memoire(e).brindilles;
      aMoi(e);
      assert.ok(lui(e).etats.some(x => x.etat === 'etourdi'));
      assert.match(clair(e.boss!.consigne), /sieste/);
      passer(e);
      aMoi(e);
      assert.equal(e.manche, dort + 1);
      assert.equal(memoire(e).brindilles, nid);
      assert.equal(memoire(e).plein, true);
      assert.equal(memoire(e).defis['deux-siestes'], n === 2);
    }
    // Plus de miettes au sol : il se réveille et retourne bâtir.
    memoire(e).prochaine = 99;
    const nid = memoire(e).brindilles;
    sonTour(e);
    assert.ok(memoire(e).brindilles > nid);
  });
});

describe('la fin', () => {
  test('à la moitié, il achète en gros : deux brindilles par tour, huit au plus', () => {
    const e = face();
    lui(e).victuailles = Math.floor(lui(e).victuaillesMax / 2);
    assert.equal(de(L(e, 'a', 'coup', lui(e).case!), 'boss-phase')[0]!.phase, 2);
    for (const n of [2, 4, 6, 8, 8]) { sonTour(e); assert.equal(memoire(e).brindilles, n); }
    assert.equal(de(L(e, 'a', 'coup', (aMoi(e), lui(e).case!)), 'boss-phase').length, 0);
  });
  test('vaincu, il s\'envole', () => {
    const e = face();
    lui(e).victuailles = 1;
    const evs = L(e, 'a', 'coup', lui(e).case!);
    assert.ok(effets(evs).includes('envol-moineau'));
    assert.equal(de(evs, 'fin')[0]!.vainqueur, 'artisans');
    assert.equal(memoire(e).defis['nid-vide'], true);
    verifierEtat(e);
  });
});

describe('des combats entiers', () => {
  for (const n of [1, 2, 3, 4]) test(n + (n > 1 ? ' artisans' : ' artisan') + ', du niveau 5 au niveau 200 : l\'IA finit le combat, sans avertissement ni état incohérent', () => {
    for (const niveau of [5, 60, 200]) {
      const e = combatDeBoss({ ...FICHE, niveaux: [niveau, niveau] }, n, { graine: niveau });
      assert.ok(e.combattants.filter(c => c.genre === 'monstre').every(c => c.niveau === niveau));
      jouer(e, { surveiller: x => verifierEtat(x, n + ' artisans, niveau ' + niveau + ', manche ' + x.manche) });
      assert.deepEqual(e.avertissements, []);
    }
  });
  test('reprise depuis le JSON à n\'importe quel tour : le même combat', () => {
    const e = combatDeBoss({ ...FICHE, niveaux: [40, 40] }, 3, { graine: 7 });
    let copie = JSON.parse(JSON.stringify(e)) as Etat;
    for (let i = 0; i < 50 && e.phase === 'combat'; i++) {
      ok(combat.iaJoue(e as never, actif(e)!.id));
      ok(combat.iaJoue(copie as never, actif(copie)!.id));
      assert.equal(JSON.stringify(copie), JSON.stringify(e));
      copie = JSON.parse(JSON.stringify(copie)) as Etat;
    }
  });
});

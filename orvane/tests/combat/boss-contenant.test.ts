// Le Contenant : les sept couches et leur parade, les bulles, le sachet, le colis, le Biscourt, les défis, et des combats entiers.
import assert from 'node:assert/strict';
import { beforeAll, describe, test } from 'vitest';
import { combat, combatPlus } from '../../src/combat';
import type { Etat } from '../../src/combat/interne';
import type { Evenement } from '../../src/combat/types';
import type { Case } from '../../src/types/commun';
import type { BossDef } from '../../src/types/contenu';
import { artisanType, combatDeBoss, toutInstaller } from './brigade';
import { actif, C, clair, D, de, eq, grille, jouer, jusqua, L, mk, ok, passer, refusIntact, Sp, V, verifierEtat } from './fiches';

let FICHE: BossDef;
beforeAll(() => { FICHE = toutInstaller().boss.get('contenant')!; });

interface Memoire { couche: number; fentes: number; bulles: { case: Case }[]; biscuit: { id: string; tours: number } | null; defis: Record<string, boolean> }
const memoire = (e: Etat) => e.boss!.memoire as unknown as Memoire;
const BOITE = 'contenant', loin = { min: 0, max: 40, modifiable: false }, ORDRE = ['carton', 'film', 'blister', 'polystyrene', 'bulle', 'sachet', 'etiquette'];
/** Un Contenant sans sort au milieu d'une salle nue, et des artisans solides. */
const face = (...cases: Case[]): Etat => {
  const g = combat.groupeBoss({ ...FICHE, sorts: [], gardes: [], pas: 0 } as BossDef, 1);
  g[0]!.case = [8, 8];
  return mk({
    lignes: grille(18, 18), departsA: cases, graine: 4, boss: BOITE, prets: g,
    artisans: cases.map((c, i) => ({
      id: 'abcd'[i]!, niveau: 184, case: c, equipement: { victuailles: 9000, ouverture: 900 - 100 * i, pas: 3 }, sorts: [
        Sp({ id: 'coup', cm: 1, rayon: loin, element: 'E', effets: [D(20, 'E')] }), Sp({ id: 'feu', cm: 1, rayon: loin, element: 'F', effets: [D(20, 'F')] }),
        Sp({ id: 'double', cm: 1, rayon: loin, element: 'E', effets: [D(20, 'E'), D(20, 'E')] }), Sp({ id: 'enorme', cm: 1, rayon: loin, element: 'E', effets: [D(9000, 'E')] })
      ]
    }))
  });
};
const mettre = (e: Etat, id: string, c: Case): void => { C(e, id).case = [...c] as Case; };
const coup = (e: Etat, id = 'a', sort = 'coup'): Evenement[] => { C(e, id).cm = 9; return L(e, id, sort, C(e, BOITE).case!); };
const recu = (evs: Evenement[], id = BOITE) => de(evs, 'degats').filter(x => x.cible === id);
/** Déchire les couches jusqu'à celle-ci. Le film se passe au contact. */
const jusquaCouche = (e: Etat, nom: string): Evenement[] => {
  const but = ORDRE.indexOf(nom), ici = [...C(e, 'a').case!] as Case, evs: Evenement[] = [], b = C(e, BOITE);
  mettre(e, 'a', [b.case![0] - 1, b.case![1]]);
  for (let i = 0; i < 40 && memoire(e).couche < but; i++) evs.push(...coup(e, 'a', 'enorme'));
  assert.equal(memoire(e).couche, but);
  mettre(e, 'a', ici);
  return evs;
};
const sortir = (e: Etat): Evenement[] => { jusquaCouche(e, 'etiquette'); return coup(e, 'a', 'enorme'); };
const manche = (e: Etat, n: number): Evenement[] => { const evs: Evenement[] = []; while (e.manche < n && e.phase === 'combat') evs.push(...passer(e)); return evs; };
const attraper = (e: Etat, id = 'a') => combat.actionBoss(e as never, id, 'attraper');
const fini = (evs: Evenement[]) => de(evs, 'fin')[0]?.vainqueur;

describe('les sept couches', () => {
  test('une couche arrête le coup qui la déchire, sort double compris ; il rapetisse et la consigne change', () => {
    const e = face([2, 8]), b = C(e, BOITE), taille = b.taille, avant = clair(e.boss!.consigne);
    coup(e, 'a', 'enorme');
    assert.equal(memoire(e).couche, 1);
    assert.equal(b.victuailles, Math.round(b.victuaillesMax * 6 / 7));
    assert.ok(b.taille < taille);
    assert.notEqual(clair(e.boss!.consigne), avant);
    const f = face([2, 8]), k = C(f, BOITE);
    k.victuailles = Math.round(k.victuaillesMax * 6 / 7) + 1;
    const evs = coup(f, 'a', 'double');
    assert.deepEqual([memoire(f).couche, recu(evs).map(x => x.perdu), recu(evs, 'a').length], [1, [1, 0], 0], 'le second coup ne revient pas');
    assert.equal(memoire(f).defis['film-muet'], true);
  });
  test('le carton : la Flambée fait 30 % de plus', () => {
    const e = face([2, 8]), eau = recu(coup(e)), feu = recu(coup(e, 'a', 'feu'));
    assert.deepEqual([eau[0]!.raison, clair(feu[0]!.raison!)], [undefined, 'Le carton brûle bien']);
    assert.ok(feu[0]!.valeur > eau[0]!.valeur * 1.3);
  });
  test('le film : de loin, le sort revient, une fois ; au contact, il passe ; l\'aperçu le dit', () => {
    const e = face([2, 8]);
    jusquaCouche(e, 'film');
    const a = combat.apercuSort(e as never, 'a', 'coup', [8, 8]), evs = coup(e, 'a', 'double');
    assert.ok(a.ok);
    assert.equal(a.cibles.find(x => x.id === BOITE)!.degats?.max ?? 0, 0);
    assert.deepEqual([recu(evs).map(x => x.perdu), recu(evs, 'a').length, clair(recu(evs)[0]!.raison!)], [[0, 0], 1, 'Renvoyé par le film']);
    assert.ok(recu(evs, 'a')[0]!.perdu > 0);
    assert.equal(memoire(e).defis['film-muet'], false);
    mettre(e, 'a', [7, 8]);
    const pres = coup(e);
    assert.deepEqual([recu(pres)[0]!.perdu > 0, recu(pres, 'a').length], [true, 0]);
  });
  test('le blister : trois coups glissent, le quatrième passe', () => {
    const e = face([2, 8]);
    jusquaCouche(e, 'blister');
    const v = [1, 2, 3, 4].map(() => recu(coup(e))[0]!);
    assert.deepEqual(v.map(x => !!x.raison), [true, true, true, false]);
    assert.ok(Math.abs(v[0]!.valeur / v[3]!.valeur - 0.4) < 0.05);
  });
  test('le polystyrène : au contact, 60 % de moins ; à deux cases, tout passe ; aperçu égal au coup', () => {
    const e = face([2, 8]);
    jusquaCouche(e, 'polystyrene');
    const v = ([[7, 8], [6, 8]] as Case[]).map(c => {
      mettre(e, 'a', c);
      const a = combat.apercuSort(e as never, 'a', 'coup', [8, 8]), x = recu(coup(e))[0]!;
      assert.ok(a.ok);
      assert.equal(a.cibles.find(k => k.id === BOITE)!.degats!.max, x.valeur);
      return x.valeur;
    });
    assert.ok(Math.abs(v[0]! / v[1]! - 0.4) < 0.05);
  });
  test('le papier bulle : marcher sur une bulle donne 1 CM et la couche protège moins ; toutes éclatées, le défi est tenu', () => {
    const e = face([2, 8]);
    jusquaCouche(e, 'bulle');
    const n = memoire(e).bulles.length, dur = recu(coup(e))[0]!.valeur;
    assert.equal(n, 6);
    for (let i = n; i > 0; i--) {
      const k = memoire(e).bulles[0]!.case, cote = ([[k[0] - 1, k[1]], [k[0] + 1, k[1]], [k[0], k[1] - 1], [k[0], k[1] + 1]] as Case[]).find(c => !eq(c, [8, 8]) && !memoire(e).bulles.some(b => eq(b.case, c)))!;
      assert.equal(memoire(e).defis['toutes-les-bulles'], false);
      mettre(e, 'a', cote);
      C(e, 'a').pas = 3;
      const cm = (C(e, 'a').cm = 5);
      V(e, 'a', k);
      assert.deepEqual([memoire(e).bulles.length, C(e, 'a').cm], [i - 1, cm + 1]);
    }
    assert.equal(memoire(e).defis['toutes-les-bulles'], true);
    assert.equal(e.sol.length, 0);
    const mou = recu(coup(e))[0]!;
    assert.deepEqual([mou.raison, mou.valeur > dur], [undefined, true]);
  });
  test('la couche de bulles déchirée trop tôt remballe les bulles : défi raté', () => {
    const e = face([2, 8]);
    jusquaCouche(e, 'sachet');
    assert.deepEqual([memoire(e).bulles.length, e.sol.length, memoire(e).defis['toutes-les-bulles']], [0, 0, false]);
  });
  test('le sachet s\'envole de deux cases à chaque coup ; dos au mur, il est coincé et prend 30 % de plus', () => {
    const e = face([2, 8]);
    jusquaCouche(e, 'sachet');
    const b = C(e, BOITE);
    b.case = [15, 8];
    const libre = recu(coup(e))[0]!;
    assert.deepEqual([b.case, libre.raison], [[17, 8], undefined]);
    const mur = recu(coup(e))[0]!;
    assert.deepEqual([b.case, clair(mur.raison!)], [[17, 8], 'Coincé']);
    assert.ok(Math.abs(mur.valeur / libre.valeur - 1.3) < 0.05);
  });
});

describe('le colis', () => {
  test('annoncé à la manche 2, il tombe à la 3 : Enraciné, sauf si l\'on a quitté les cases', () => {
    for (const part of [false, true]) {
      const e = face([2, 8]);
      manche(e, 2);
      const a = e.boss!.annonces.find(x => x.id === 'colis')!;
      assert.deepEqual([a.type, a.tour, a.cases.length], ['danger', 3, 5]);
      if (part) mettre(e, 'a', [2, 12]);
      const evs = manche(e, 3);
      assert.equal(recu(evs, 'a').length, part ? 0 : 1);
      assert.equal(C(e, 'a').etats.some(x => x.etat === 'enracine'), !part);
      assert.equal(manche(e, 5).some(x => x.type === 'boss-annonce'), true);
    }
  });
});

describe('le Biscourt', () => {
  test('l\'étiquette déchirée, il tombe du côté du coup ; la boîte vide ne craint plus rien et ne joue plus', () => {
    const e = face([2, 8]), evs = sortir(e), id = memoire(e).biscuit!.id;
    assert.deepEqual([de(evs, 'boss-phase')[0]!.phase, C(e, id).case], [2, [6, 8]]);
    const x = recu(coup(e))[0]!;
    assert.deepEqual([x.perdu, clair(x.raison!), C(e, BOITE).vivant], [0, 'La boîte est vide', true]);
    assert.equal(e.boss!.annonces.length, 0);
    verifierEtat(e);
  });
  test('l\'attraper demande d\'être à côté et 2 CM ; avant son premier pas, le défi est tenu ; la bande se plie avec la boîte', () => {
    const e = face([2, 8]);
    sortir(e);
    assert.match(refusIntact(e, () => attraper(e)), /juste à côté/);
    mettre(e, 'a', [5, 8]);
    C(e, 'a').cm = 2;
    // Même quand un malus réduit à zéro les dégâts du boss, la boîte se plie.
    C(e, BOITE).bonus.push({ carac: 'degatsPct', valeur: -100, tours: 5, source: 'a' } as never);
    const evs = ok(attraper(e));
    assert.deepEqual([fini(evs), C(e, 'a').cm, memoire(e).defis['biscuit-chaud'], C(e, BOITE).vivant], ['artisans', 0, true, false]);
  });
  test('il fuit deux tours, revient au pied de sa boîte, puis s\'y remballe avec une étiquette neuve', () => {
    const e = face([2, 8]);
    sortir(e);
    const m = e.manche, id = memoire(e).biscuit!.id, d = () => { const c = C(e, id).case!, b = C(e, BOITE).case!; return Math.abs(c[0] - b[0]) + Math.abs(c[1] - b[1]); };
    manche(e, m + 1);
    assert.deepEqual([memoire(e).biscuit!.tours, d() > 1], [1, true]);
    manche(e, m + 3);
    assert.deepEqual([memoire(e).biscuit!.tours, d()], [3, 1]);
    // Au pied de la boîte, on l'attrape encore, mais il a couru : pas de défi.
    const f = JSON.parse(JSON.stringify(e)) as Etat, c = C(f, id).case!;
    mettre(f, 'a', [c[0] - 1, c[1]].join() === C(f, BOITE).case!.join() ? [c[0] + 1, c[1]] : [c[0] - 1, c[1]]);
    assert.equal(fini(ok(attraper(f))), 'artisans');
    assert.equal(memoire(f).defis['biscuit-chaud'], false);
    manche(e, m + 4);
    assert.deepEqual([memoire(e).biscuit, memoire(e).couche, C(e, id).vivant], [null, 6, false]);
    assert.ok(C(e, BOITE).victuailles > C(e, BOITE).victuaillesMax / 8);
    coup(e, 'a', 'enorme');
    assert.ok(memoire(e).biscuit, 'il ressort');
  });
  test('battu à coups d\'outil plutôt qu\'attrapé : gagné quand même, sans le défi', () => {
    const e = face([2, 8]);
    sortir(e);
    C(e, 'a').cm = 9;
    assert.equal(fini(L(e, 'a', 'enorme', C(e, memoire(e).biscuit!.id).case!)), 'artisans');
    assert.equal(memoire(e).defis['biscuit-chaud'], false);
  });
  test('en brigade, la boîte et le Biscourt jouent après tout le monde : un ami l\'attrape encore tiède', () => {
    for (const n of [2, 3, 4]) {
      const x = combatDeBoss(FICHE, n, { graine: 3 });
      assert.equal(x.frise[x.frise.length - 1], BOITE);
    }
    const e = combatDeBoss(FICHE, 2, { graine: 3, controle: 'joueur' }), [a, b] = e.combattants.filter(c => c.genre === 'artisan').map(c => c.id);
    jusqua(e, a!);
    memoire(e).couche = 6;
    C(e, BOITE).victuailles = 2;
    C(e, BOITE).case = [6, 8];
    mettre(e, a!, [6, 9]);
    L(e, a!, C(e, a!).sorts.find(s => s.rayon.min <= 1 && s.effets.some(x => x.type === 'degats'))!.id, [6, 8]);
    const biscuit = memoire(e).biscuit!.id;
    assert.deepEqual(e.frise.slice(-2), [BOITE, biscuit]);
    jusqua(e, b!);
    const c = C(e, biscuit).case!;
    mettre(e, b!, ([[c[0] + 1, c[1]], [c[0] - 1, c[1]], [c[0], c[1] + 1]] as Case[]).find(k => !e.combattants.some(x => eq(x.case, k)))!);
    assert.equal(combatPlus.actionsDuBoss(e as never, b!)[0]!.disponible, true);
    assert.equal(fini(ok(attraper(e, b!))), 'artisans');
    assert.equal(memoire(e).defis['biscuit-chaud'], true);
  });
});

describe('des combats entiers', () => {
  for (const n of [1, 2, 3, 4]) test(n + (n > 1 ? ' artisans' : ' artisan') + ' : l\'IA finit le combat, sans avertissement ni état incohérent', () => {
    for (let g = 1; g <= 5; g++) {
      const e = combatDeBoss(FICHE, n, { graine: g });
      jouer(e, { surveiller: x => verifierEtat(x, n + ' artisans, graine ' + g + ', manche ' + x.manche) });
      assert.deepEqual(e.avertissements, []);
    }
  });
  test('seul, les huit métiers peuvent le battre sous la main de l\'ordinateur', () => {
    for (const c of ['bouchevalier', 'fromagicien', 'merlanceur', 'patissorcier', 'levainqueur', 'traitreur', 'legumancien', 'pateladin'] as const) {
      assert.ok([1, 2, 3, 4, 5, 6].some(g => {
        const e = combatDeBoss(FICHE, 1, { graine: g, brigade: [artisanType(c, 184)] });
        jouer(e);
        return e.resultat!.vainqueur === 'artisans';
      }), c);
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

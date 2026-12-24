// De la carte d'exploration à la carte de combat : terrain fidèle, départs accessibles, assez grands et à bonne distance.
import assert from 'node:assert/strict';
import { beforeAll, describe, test } from 'vitest';
import { combat } from '../../src/combat';
import { distance } from '../../src/combat/base';
import { E } from '../../src/combat/interne';
import type { CarteCombat } from '../../src/combat/types';
import { monde } from '../../src/monde';
import { creerAlea } from '../../src/noyau/alea';
import type { CarteJouable } from '../../src/types/api';
import type { Case } from '../../src/types/commun';
import { installerEssai } from '../monde/outils';
import { artisan, contenuEssai, D, jouer, monstre, Sp, verifierEtat } from './fiches';

const TERRAIN = { '.': 'sol', '#': 'plein', '~': 'vide', 'e': 'eau' } as const;
/** Une carte jouable réduite à ce que la conversion regarde. */
const carte = (lignes: string[], o: Partial<CarteJouable> = {}): CarteJouable =>
  ({ id: 'essai', nom: 'Essai', role: 'sauvage', largeur: lignes[0]!.length, hauteur: lignes.length, terrain: lignes.map(l => [...l].map(c => TERRAIN[c as '.'])), departs: [], ...o }) as CarteJouable;

/** Les cases atteintes à pied depuis `d` sur la carte de combat. */
function atteintes(k: CarteCombat, d: Case): Set<string> {
  const vues = new Set([d.join()]), file: Case[] = [d];
  for (const [x, y] of file) for (const n of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]] as Case[]) if (k.lignes[n[1]]?.[n[0]] === '.' && !vues.has(n.join())) { vues.add(n.join()); file.push(n); }
  return vues;
}
/** Règles communes à toutes les conversions. */
function verifier(c: CarteJouable, k: CarteCombat, quand: string): void {
  assert.equal(k.lignes.length, c.hauteur);
  for (let y = 0; y < c.hauteur; y++) for (let x = 0; x < c.largeur; x++) {
    const t = c.terrain[y]![x]!, ch = k.lignes[y]![x], barque = !!c.flot && c.matieres[y]![x] === c.flot;   // personne ne se bat en barque
    assert.equal(ch, t === 'sol' && !barque ? '.' : t === 'plein' ? '#' : '~', quand);
  }
  assert.ok(k.departs.length >= 1 && k.departs.length <= 4, quand);
  const zone = atteintes(k, k.departs[0]!.monstres[0]!);
  for (const d of k.departs) {
    const toutes = [...d.artisans, ...d.monstres].map(String);
    assert.equal(new Set(toutes).size, toutes.length, quand + ' : une case en double');
    for (const p of toutes) assert.ok(zone.has(p), quand + ' : départ inaccessible en ' + p);
  }
}
const ecart = (d: CarteCombat['departs'][number]): number => Math.min(...d.artisans.flatMap(a => d.monstres.map(m => distance(a, m))));

describe('cartes ordinaires', () => {
  test('une plaine : quatre jeux de départs, 8 cases par camp, ni au contact ni trop loin', () => {
    const c = carte(Array.from({ length: 30 }, () => '.'.repeat(30))), k = combat.carteDeCombat(c, [15, 15]);
    verifier(c, k, 'plaine');
    assert.equal(k.departs.length, 4);
    for (const d of k.departs) {
      assert.deepEqual([d.artisans.length, d.monstres.length], [8, 8]);
      assert.ok(ecart(d) >= 5);
      for (const m of d.monstres) assert.ok(distance(m, [15, 15]) <= 3, 'le groupe reste chez lui');
      for (const a of d.artisans) assert.ok(distance(a, [15, 15]) <= 9);
    }
  });
  test('même carte, même groupe : les mêmes départs', () => {
    const c = carte(Array.from({ length: 24 }, (_, y) => (y % 5 ? '.' : '.#').repeat(24).slice(0, 24)));
    assert.deepEqual(combat.carteDeCombat(c, [12, 11]), combat.carteDeCombat(c, [12, 11]));
  });
  test('l\'eau ne se traverse pas et laisse passer la vue', () => {
    const c = carte(Array.from({ length: 16 }, (_, y) => (y === 8 ? 'e'.repeat(16) : '.'.repeat(16)))), k = combat.carteDeCombat(c, [8, 3]);
    verifier(c, k, 'rivière');
    for (const d of k.departs) for (const p of [...d.artisans, ...d.monstres]) assert.ok(p[1] < 8, 'tous du même côté de la rivière');
  });
  test('un groupe signalé sur un mur part de la case de sol la plus proche', () => {
    const c = carte(Array.from({ length: 16 }, (_, y) => (y < 4 ? '#'.repeat(16) : '.'.repeat(16)))), k = combat.carteDeCombat(c, [8, 1]);
    verifier(c, k, 'mur');
    assert.ok(k.departs[0]!.monstres.some(m => m[0] === 8 && m[1] === 4));
  });
  test('cartes tirées au sort, trouées, avec eau et murs : jamais un départ inaccessible', () => {
    const alea = creerAlea('cartes');
    for (let g = 0; g < 80; g++) {
      const w = alea.entier(8, 34), h = alea.entier(8, 34), plein = alea.suivant() * 0.35, vide = alea.suivant() * 0.25;
      const c = carte(Array.from({ length: h }, () => Array.from({ length: w }, () => { const x = alea.suivant(); return x < plein ? '#' : x < plein + vide ? (alea.chance(0.5) ? 'e' : '~') : '.'; }).join('')));
      if (!c.terrain.flat().includes('sol')) continue;
      const pres: Case = [alea.entier(0, w - 1), alea.entier(0, h - 1)], k = combat.carteDeCombat(c, pres), n = atteintes(k, k.departs[0]!.monstres[0]!).size;
      if (n < 2) continue;
      verifier(c, k, 'carte ' + g);
      if (n >= 60) for (const d of k.departs) assert.ok(d.artisans.length >= 6 && d.monstres.length >= 6, 'carte ' + g + ' : ' + d.artisans.length + ' contre ' + d.monstres.length);
    }
  });
});

describe('salles de donjon', () => {
  const lignes = Array.from({ length: 16 }, () => '.'.repeat(16)), rang = (y: number): Case[] => Array.from({ length: 8 }, (_, i) => [4 + i, y] as Case);
  test('elles gardent leurs départs', () => {
    const c = carte(lignes, { role: 'boss', departs: [{ artisans: rang(13), monstres: rang(2) }] });
    assert.deepEqual(combat.carteDeCombat(c, [8, 8]).departs, c.departs);
  });
  test('un départ prévu dans un mur ou hors d\'atteinte est écarté ; sans départ valable, on en calcule', () => {
    const mure = lignes.map((l, y) => (y === 13 ? '#'.repeat(16) : l)), c = carte(mure, { role: 'salle', departs: [{ artisans: rang(13), monstres: rang(2) }, { artisans: rang(10), monstres: rang(2) }] });
    assert.deepEqual(combat.carteDeCombat(c, [8, 8]).departs, [c.departs[1]]);
    const d = carte(mure, { role: 'salle', departs: [{ artisans: rang(15), monstres: rang(2) }] }), k = combat.carteDeCombat(d, [8, 5]);
    verifier(d, k, 'salle');
    assert.ok(k.departs[0]!.artisans.length >= 6);
  });
});

describe('cartes minuscules', () => {
  for (const [nom, lignes] of [['deux cases', ['..']], ['un couloir', ['#..........#']], ['une chambre', ['#####', '#...#', '#...#', '#...#', '#####']]] as [string, string[]][]) {
    test(nom + ' : le combat a lieu quand même', () => {
      contenuEssai({ monstres: [], courbes: true });
      const c = carte(lignes), k = combat.carteDeCombat(c, [1, 0]);
      verifier(c, k, nom);
      const e = E(combat.creerCombat({ carte: k, graine: 1, artisans: [artisan({ id: 'a', sorts: [Sp({ id: 'coup', cm: 2, parTour: 2, effets: [D(9)] })], controle: 'ia' })], monstres: [monstre({ id: 'm', victuailles: 30, sorts: [Sp({ id: 'griffe', cm: 3, cible: 'ennemi', effets: [D(2)] })] })], options: { commande: 'aucune' } }));
      assert.ok(combat.commencer(e as never).ok);
      jouer(e, { surveiller: x => verifierEtat(x) });
      assert.equal(e.resultat!.vainqueur, 'artisans');
    });
  }
});

describe('cartes produites par le monde', () => {
  let ids: string[] = [];
  beforeAll(() => { installerEssai(); ids = monde.toutesLesCartes().map(c => c.id); });
  test('une carte sur trois, tous rôles confondus : au moins 6 cases par camp, toutes accessibles', { timeout: 60000 }, () => {
    const vus = new Set<string>();
    let pire = 0;
    // La pleine mer : ni terre, ni monstres, ni combat
    const large = (c: CarteJouable): boolean => !!c.flot && !c.groupes.length && c.terrain.every((l, y) => l.every((t, x) => t !== 'sol' || c.matieres[y]![x] === c.flot));
    for (let i = 0; i < ids.length; i += 3) {
      if (large(monde.carte(ids[i]!))) continue;
      const c = monde.carte(ids[i]!), debut = performance.now(), k = combat.carteDeCombat(c, c.groupes[0]?.maison ?? c.depart);
      pire = Math.max(pire, performance.now() - debut);
      vus.add(c.role);
      verifier(c, k, c.id);
      for (const d of k.departs) assert.ok(d.artisans.length >= 6 && d.monstres.length >= 6 && ecart(d) >= 2, c.id + ' : ' + d.artisans.length + ' contre ' + d.monstres.length + ', écart ' + ecart(d));
      if ((c.role === 'boss' || c.role === 'salle') && c.departs.length) assert.deepEqual(k.departs[0], c.departs[0], c.id + ' : les départs de la salle sont gardés');
    }
    assert.ok(vus.has('sauvage') && vus.has('boss') && vus.has('salle'));
    assert.ok(pire < 60, 'conversion en ' + Math.round(pire) + ' ms');
  });
});

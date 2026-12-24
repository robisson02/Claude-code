// Le Géant Casse-Rhino : le tirage, la charge et ses rochers, le torchon, le prix surprise, et des combats entiers.
import assert from 'node:assert/strict';
import { beforeAll, describe, test } from 'vitest';
import { combat, combatPlus } from '../../src/combat';
import type { Etat } from '../../src/combat/interne';
import type { Evenement } from '../../src/combat/types';
import type { Case } from '../../src/types/commun';
import type { BossDef } from '../../src/types/contenu';
import { combatDeBoss, toutInstaller } from './brigade';
import { actif, avec, C, clair, D, de, eq, grille, jouer, jusqua, L, mk, ok, passer, raison, Sp, V, verifierEtat } from './fiches';

let FICHE: BossDef;
beforeAll(() => { FICHE = toutInstaller().boss.get('casse-rhino')!; });

interface Obstacle { case: Case; objet: string; lot: boolean; mur: boolean }
interface Memoire { obstacles: Obstacle[]; tirage: string[]; sac: string[]; sens: Case; lots: Case[]; pochettes: string[]; chocs: number; sonne: boolean; defis: Record<string, boolean> }
const memoire = (e: Etat) => e.boss!.memoire as unknown as Memoire;
const RHINO = 'casse-rhino', loin = { min: 0, max: 40, modifiable: false }, DEPARTS: Case[] = [[8, 13], [12, 16], [3, 16], [15, 16]];
/** Un rhinocéros sans sort ni Pas en [8, 8], un seul rocher en `rocher` (ou aucun), et des artisans solides qui jouent avant lui ; « a » est le plus proche. */
const face = (rocher: Case | null, n = 1, lignes = grille(18, 18)): Etat => {
  const g = combat.groupeBoss({ ...FICHE, sorts: [], pas: 0, gardes: [] } as BossDef, 1);
  g[0]!.case = [8, 8];
  const e = mk({
    lignes, departsA: DEPARTS, graine: 4, boss: RHINO, prets: g,
    artisans: Array.from({ length: n }, (_, i) => ({
      id: 'abcd'[i]!, niveau: 144, case: DEPARTS[i]!, equipement: { victuailles: 9000, ouverture: 900 - 100 * i, pas: 20 }, sorts: [
        Sp({ id: 'coup', cm: 1, rayon: loin, element: 'T', effets: [D(100, 'T')] }), Sp({ id: 'marteau', cm: 1, rayon: loin, element: 'T', effets: [D(90000, 'T')] }),
        Sp({ id: 'pousse', cm: 1, rayon: loin, effets: [{ type: 'pousse', cases: 2 } as never] })
      ]
    }))
  });
  garder(e, rocher ? [rocher] : []);
  return e;
};
/** Ne laisse debout que des rochers sur ces cases. */
function garder(e: Etat, cases: Case[]): void {
  const m = memoire(e);
  for (const o of m.obstacles.splice(cases.length)) e.sol = e.sol.filter(s => s.id !== o.objet);
  m.obstacles.forEach((o, i) => { o.case = cases[i]!; const s = e.sol.find(x => x.id === o.objet)!; s.case = cases[i]!; s.cases = [cases[i]!]; });
}
/** Joue jusqu'à la fin du prochain tour du rhinocéros, et rend ce qui s'y passe. */
const tourDuRhino = (e: Etat): Evenement[] => {
  const evs: Evenement[] = [], tours = C(e, RHINO).interne.toursJoues;
  while (e.phase === 'combat' && (C(e, RHINO).interne.toursJoues === tours || actif(e)?.id === RHINO)) evs.push(...passer(e));
  return evs;
};
/** La prochaine attaque sera celle-là. */
const forcer = (e: Etat, ...figures: string[]) => { memoire(e).sac = figures; };
const annonce = (e: Etat, id: string) => e.boss!.annonces.find(a => a.id === id);
const chargeSur = (evs: Evenement[], id: string) => de(evs, 'degats').some(d => d.cible === id && d.raison === 'Chargé');
const torchon = (e: Etat, id: string) => combatPlus.actionsDuBoss(e as never, id).find(a => a.id === 'torchon')!;
const aller = (e: Etat, id: string, c: Case) => { jusqua(e, id); C(e, id).pas = 60; V(e, id, c); };
const agiter = (e: Etat, id: string) => ok(combat.actionBoss(e as never, id, 'torchon'));

describe('la charge', () => {
  test('tirée à la fin de son tour, du côté du plus proche ; la ligne se voit jusqu\'au rocher, et chacun a un tour pour la quitter', () => {
    const e = face([8, 15], 2);
    assert.equal(e.boss!.annonces.length, 0);
    const evs = tourDuRhino(e), a = annonce(e, 'charge')!;
    assert.ok(de(evs, 'boss-effet').some(x => clair(x.texte ?? '') === 'Ding ! Charge !'));
    assert.deepEqual([a.type, a.tour, a.cases], ['danger', 2, [[8, 9], [8, 10], [8, 11], [8, 12], [8, 13], [8, 14], [8, 15]]]);
    assert.equal(de(evs, 'degats').length, 0);
  });
  test('personne sur la ligne : il finit dans le rocher, le casse, et y laisse 8 % de ses Victuailles et son tour', () => {
    const e = face([8, 15]), r = C(e, RHINO);
    tourDuRhino(e);
    aller(e, 'a', [10, 13]);
    const evs = tourDuRhino(e);
    assert.ok(eq(r.case, [8, 14]));
    assert.ok(de(evs, 'etat').some(x => x.cible === RHINO && x.etat === 'etourdi' && x.action === 'pose'));
    const nez = de(evs, 'degats').find(d => d.cible === RHINO)!;
    assert.ok(Math.abs(nez.perdu / r.victuaillesMax - 0.08) < 0.015, 'perdu ' + nez.perdu + ' sur ' + r.victuaillesMax);
    assert.equal(memoire(e).chocs, 1);
    assert.equal(memoire(e).obstacles.length, 0);
    assert.equal(e.boss!.annonces.length, 0, 'assommé, il ne prépare rien');
    assert.match(clair(e.boss!.consigne), /assommé/);
    tourDuRhino(e);
    assert.equal(memoire(e).sonne, false);
    assert.equal(memoire(e).tirage.length, 1);
    verifierEtat(e);
  });
  test('un artisan sur la ligne : il est touché et écarté, le rocher casse, mais le rhinocéros n\'a rien', () => {
    const e = face([8, 15]);
    tourDuRhino(e);
    const evs = tourDuRhino(e);
    assert.ok(chargeSur(evs, 'a'));
    assert.ok(C(e, 'a').case![0] !== 8);
    assert.deepEqual([memoire(e).chocs, memoire(e).sonne, memoire(e).obstacles.length, memoire(e).defis['jamais-charge']], [0, false, 0, false]);
    assert.equal(memoire(e).tirage.length, 1);
  });
  test('sans rocher, il court jusqu\'au bord et ne s\'assomme pas', () => {
    const e = face(null);
    tourDuRhino(e);
    aller(e, 'a', [10, 13]);
    tourDuRhino(e);
    assert.ok(eq(C(e, RHINO).case, [8, 17]));
    assert.equal(memoire(e).chocs, 0);
    assert.equal(memoire(e).defis['jamais-charge'], true);
  });
  test('poussé pendant qu\'il se prépare, il part d\'où il est : la ligne le suit', () => {
    const e = face([10, 15]);
    tourDuRhino(e);
    aller(e, 'a', [5, 8]);
    L(e, 'a', 'pousse', [8, 8]);
    assert.ok(eq(C(e, RHINO).case, [10, 8]));
    assert.ok(annonce(e, 'charge')!.cases.every(c => c[0] === 10));
    tourDuRhino(e);
    assert.equal(memoire(e).chocs, 1);
  });
  test('un petit décor de la salle est un rocher : il casse et devient du sol ; un mur n\'en est pas un', () => {
    let l = avec(avec(grille(18, 18), 8, 15, '#'), 9, 15, '#');
    for (let y = 2; y < 8; y++) l = avec(l, 3, y, '#');
    const e = face(null, 1, l);
    assert.equal(memoire(e).obstacles.length, 0);
    const f = combatDeBoss(FICHE, 1, { carte: { nom: 'Essai', lignes: l, departs: [{ artisans: DEPARTS, monstres: [[8, 8]] }] } }), murs = memoire(f).obstacles.filter(o => o.mur);
    assert.deepEqual(murs.map(o => o.case), [[8, 15], [9, 15]]);
    assert.equal(memoire(f).obstacles.length, 8);
    const g = face([8, 15], 1);
    g.carte.lignes[15] = g.carte.lignes[15]!.slice(0, 8) + '#' + g.carte.lignes[15]!.slice(9);
    memoire(g).obstacles[0]!.mur = true;
    tourDuRhino(g); aller(g, 'a', [10, 13]); tourDuRhino(g);
    assert.equal(g.carte.lignes[15]![8], '.');
    assert.equal(memoire(g).chocs, 1);
  });
});

describe('le torchon', () => {
  test('pour 1 CM, la charge part du côté de qui l\'agite ; le bouton dit s\'il y a un rocher par là', () => {
    const e = face([14, 8]);
    assert.equal(torchon(e, 'a').disponible, false);
    tourDuRhino(e);
    assert.equal(clair(torchon(e, 'a').raison!), 'Il regarde déjà de ton côté');
    aller(e, 'a', [13, 10]);
    const b = torchon(e, 'a'), cm = C(e, 'a').cm;
    assert.ok(b.disponible);
    assert.match(clair(b.texte), /un rocher l'y attend/);
    agiter(e, 'a');
    assert.equal(C(e, 'a').cm, cm - 1);
    assert.deepEqual(annonce(e, 'charge')!.cases.at(-1), [14, 8]);
    tourDuRhino(e);
    assert.equal(memoire(e).chocs, 1);
    assert.ok(eq(C(e, RHINO).case, [13, 8]));
  });
  test('un artisan joué par l\'ordinateur y pense tout seul', () => {
    const e = face([14, 8]);
    tourDuRhino(e);
    aller(e, 'a', [13, 10]);
    const evs = ok(combat.iaJoue(e as never, 'a'));
    assert.ok(de(evs, 'boss-effet').some(x => x.effet === 'ole-torchon'));
  });
  test('il refuse d\'envoyer la charge sur un autre artisan', () => {
    const e = face([14, 8], 2);
    tourDuRhino(e);
    C(e, 'b').case = [11, 8];
    jusqua(e, 'a');
    aller(e, 'a', [13, 10]);
    assert.equal(raison(combat.actionBoss(e as never, 'a', 'torchon')), 'Un autre artisan serait sur sa route');
  });
});

describe('piétinement et prix surprise', () => {
  test('le piétinement frappe à deux cases et broie les rochers ; à trois cases, rien', () => {
    for (const [ou, touche] of [[[8, 10], true], [[8, 11], false]] as [Case, boolean][]) {
      const e = face([9, 9]);
      forcer(e, 'sabots');
      tourDuRhino(e);
      assert.equal(annonce(e, 'sabots')!.cases.length, 12);
      aller(e, 'a', ou);
      const evs = tourDuRhino(e);
      assert.equal(de(evs, 'degats').some(d => d.cible === 'a' && d.raison === 'Piétiné'), touche);
      assert.equal(memoire(e).obstacles.length, 0);
    }
  });
  test('le gros lot tombe où se tenait l\'artisan : il blesse qui y reste, fait un nouvel obstacle, et une pochette en sort', () => {
    for (const reste of [true, false]) {
      const e = face(null);
      forcer(e, 'lot');
      tourDuRhino(e);
      assert.ok(annonce(e, 'lot')!.cases.some(c => eq(c, [8, 13])));
      if (!reste) aller(e, 'a', [8, 16]);
      const evs = tourDuRhino(e), m = memoire(e);
      assert.equal(de(evs, 'degats').some(d => d.cible === 'a'), reste);
      assert.deepEqual([m.obstacles.length, m.obstacles[0]!.lot, m.pochettes.length], [1, true, 1]);
      verifierEtat(e);
    }
  });
  test('battre une pochette rend 8 % de Victuailles à qui l\'a battue', () => {
    const e = face(null);
    forcer(e, 'lot');
    tourDuRhino(e); tourDuRhino(e);
    jusqua(e, 'a');
    const a = C(e, 'a');
    a.victuailles = Math.round(a.victuaillesMax / 2);
    const soin = de(L(e, 'a', 'marteau', C(e, memoire(e).pochettes[0]!).case!), 'soin').find(s => s.cible === 'a')!;
    assert.equal(soin.brut, Math.round(a.victuaillesMax * 0.08));
    assert.equal(memoire(e).pochettes.length, 0);
  });
  test('à la moitié de ses Victuailles, il tire deux attaques différentes à la fois', () => {
    const e = face(null), r = C(e, RHINO);
    r.victuailles = Math.floor(r.victuaillesMax / 2) + 1;
    const evs = L(e, 'a', 'coup', [8, 8]);
    assert.equal(clair(de(evs, 'boss-phase')[0]!.nom), 'Double tirage');
    for (let i = 0; i < 4; i++) { tourDuRhino(e); garder(e, []); const t = memoire(e).tirage; assert.equal(new Set(t).size, 2); assert.equal(e.boss!.annonces.length, 2); }
  });
  test('étourdi par un artisan, il perd aussi l\'attaque qu\'il préparait', () => {
    const e = face([8, 15]);
    tourDuRhino(e);
    C(e, RHINO).etats.push({ etat: 'etourdi', tours: 1, couches: 1, source: 'a', sortId: null } as never);
    const evs = tourDuRhino(e);
    assert.equal(chargeSur(evs, 'a'), false);
    assert.equal(memoire(e).tirage.length, 1, 'il en prépare une autre');
  });
});

describe('la fin', () => {
  test('les défis : trois chocs réussis, mais trois rochers cassés ; les gros lots, eux, ne comptent pas', () => {
    for (const lot of [false, true]) {
      const e = face(null), m = memoire(e);
      assert.deepEqual([m.defis['trois-chocs'], m.defis['jamais-charge'], m.defis['rochers-debout']], [false, true, true]);
      const modele = memoire(face([8, 15])).obstacles[0]!;
      for (let i = 0; i < 3; i++) {
        C(e, RHINO).case = [8, 8]; C(e, 'a').case = [8, 12];
        forcer(e, 'charge');
        m.obstacles = [];
        tourDuRhino(e);
        m.obstacles = [{ ...modele, case: [8, 15], lot }];
        aller(e, 'a', [12, 13]);
        tourDuRhino(e);
      }
      assert.deepEqual([m.chocs, m.defis['trois-chocs'], m.defis['jamais-charge'], m.defis['rochers-debout']], [3, true, true, lot]);
    }
  });
  test('il tombe : les pochettes s\'en vont et le combat est gagné ; le choc peut l\'achever', () => {
    const e = face([8, 15]);
    tourDuRhino(e);
    aller(e, 'a', [10, 13]);
    C(e, RHINO).victuailles = 5;
    const evs = tourDuRhino(e);
    assert.equal(de(evs, 'fin')[0]!.vainqueur, 'artisans');
    const f = face(null);
    forcer(f, 'lot');
    tourDuRhino(f); tourDuRhino(f);
    jusqua(f, 'a');
    assert.equal(de(L(f, 'a', 'marteau', C(f, RHINO).case!), 'fin')[0]!.vainqueur, 'artisans');
    verifierEtat(f);
  });
  for (const n of [1, 2, 3, 4]) test(n + (n > 1 ? ' artisans' : ' artisan') + ' : l\'IA finit le combat, sans avertissement ni état incohérent', () => {
    for (let g = 1; g <= 4; g++) {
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

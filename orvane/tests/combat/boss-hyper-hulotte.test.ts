// L'Hyper-Hulotte : les îles et leurs ponts, le vol, le tampon et ses points, et des combats entiers.
import assert from 'node:assert/strict';
import { beforeAll, describe, test } from 'vitest';
import { combat } from '../../src/combat';
import type { Etat } from '../../src/combat/interne';
import type { Case } from '../../src/types/commun';
import type { BossDef } from '../../src/types/contenu';
import { combatDeBoss, toutInstaller } from './brigade';
import { actif, C, clair, D, de, debut, eq, grille, jouer, jusqua, L, mk, ok, passer, Sp, V, verifierEtat } from './fiches';

let FICHE: BossDef;
beforeAll(() => { FICHE = toutInstaller().boss.get('hyper-hulotte')!; });

interface Pont { case: Case; objet: string; passages: number; reprend: number }
interface Memoire { porteur: string | null; points: number; centre: Case; ponts: Pont[]; vol: Case | null; defis: Record<string, boolean> }
const memoire = (e: Etat) => e.boss!.memoire as unknown as Memoire;
const HULOTTE = 'hyper-hulotte', loin = { min: 0, max: 40, modifiable: false }, DEPARTS: Case[] = [[3, 14], [3, 15], [13, 14], [13, 15]];
/** Une Hulotte sans sort ni Pas au nord, et des artisans solides au sud, qui jouent avant elle. Le premier est tamponné. */
const face = (n = 1): Etat => {
  const g = combat.groupeBoss({ ...FICHE, sorts: [], pas: 0, gardes: [] } as BossDef, 1);
  g[0]!.case = [4, 3];
  const e = mk({
    lignes: grille(18, 18), departsA: DEPARTS, graine: 4, boss: HULOTTE, prets: g,
    artisans: Array.from({ length: n }, (_, i) => ({
      id: 'abcd'[i]!, niveau: 120, case: DEPARTS[i]!, equipement: { victuailles: 9000, ouverture: 900 - 100 * i }, sorts: [
        Sp({ id: 'un', cm: 1, rayon: loin, element: 'E', effets: [D(100, 'E')] }), Sp({ id: 'deux', cm: 1, rayon: loin, element: 'E', effets: [D(100, 'E')] }),
        Sp({ id: 'eponge', cm: 1, rayon: loin, cible: 'allie', touche: 'allies', effets: [{ type: 'dissipe', quoi: 'etats' }] })
      ]
    }))
  });
  tampon(e, 'a');
  return e;
};
/** Met le tampon sur cet artisan, et lui seul. */
const tampon = (e: Etat, id: string): void => {
  for (const c of e.combattants) c.etats = c.etats.filter(x => x.etat !== 'marque');
  C(e, id).etats.push({ etat: 'marque', tours: 0, couches: 1, source: HULOTTE } as never);
  memoire(e).porteur = id;
};
const manche = (e: Etat, n: number) => { const evs = []; while (e.manche < n && e.phase === 'combat') evs.push(...passer(e)); return evs; };
const marques = (e: Etat) => e.combattants.filter(c => c.vivant && c.etats.some(x => x.etat === 'marque')).map(c => c.id);
const sol = (e: Etat, c: Case) => e.carte.lignes[c[1]]![c[0]] === '.';
/** Cases de sol atteignables à pied depuis celle-là. */
const region = (e: Etat, d: Case): number => {
  const vus = new Set([d.join()]), file = [d];
  for (const c of file) for (const [x, y] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as Case[]) { const k: Case = [c[0] + x, c[1] + y]; if (k[0] >= 0 && k[1] >= 0 && k[0] < 18 && k[1] < 18 && sol(e, k) && !vus.has(k.join())) { vus.add(k.join()); file.push(k); } }
  return vus.size;
};
const dehors = (e: Etat, id: string): Case => { const p = memoire(e).ponts[0]!; C(e, id).case = [p.case[0], p.case[1] + 1]; return p.case; };

describe('les îles et leurs ponts', () => {
  test('à la première manche, quatre îles et quatre ponts : on peut aller partout, et seulement par les ponts', () => {
    const e = face(), total = e.carte.lignes.join('').split('.').length - 1;
    assert.equal(memoire(e).ponts.length, 4);
    assert.equal(e.sol.filter(o => o.aspect === 'pont-de-caramel').length, 4);
    assert.equal(region(e, [3, 14]), total);
    for (const p of memoire(e).ponts) e.carte.lignes[p.case[1]] = e.carte.lignes[p.case[1]]!.slice(0, p.case[0]) + '~' + e.carte.lignes[p.case[1]]!.slice(p.case[0] + 1);
    assert.ok(region(e, [3, 14]) < total / 3);
  });
  test('un pont se fend au premier passage, casse au deuxième, et reprend trois manches plus tard', () => {
    const e = face(), p = memoire(e).ponts[0]!, [x, y] = p.case;
    C(e, 'a').case = [x, y + 1];
    C(e, 'a').pas = 9;
    V(e, 'a', [x, y - 1]);
    assert.deepEqual([p.passages, sol(e, [x, y]), e.sol.filter(o => o.aspect === 'pont-de-caramel-fendu').length], [1, true, 1]);
    V(e, 'a', [x, y + 1]);
    assert.deepEqual([sol(e, [x, y]), p.reprend], [false, 4]);
    assert.ok(eq(C(e, 'a').case, [x, y + 1]), 'il était déjà passé');
    manche(e, 3);
    assert.equal(sol(e, [x, y]), false);
    manche(e, 4);
    assert.deepEqual([sol(e, [x, y]), p.passages, p.reprend], [true, 0, 0]);
  });
  test('qui s\'arrête dessus au deuxième passage tombe dans la crème, et ressort sur une rive', () => {
    const e = face(), [x, y] = dehors(e, 'a');
    C(e, 'a').pas = 9;
    V(e, 'a', [x, y]);
    V(e, 'a', [x, y - 1]);
    const evs = V(e, 'a', [x, y]);
    assert.deepEqual(de(evs, 'degats').map(d => clair(d.raison!)), ['Tombé dans la crème']);
    assert.ok(sol(e, C(e, 'a').case!) && !eq(C(e, 'a').case, [x, y]));
  });
  test('« Ça tient, le caramel » : au moins deux ponts debout', () => {
    const e = face();
    assert.equal(memoire(e).defis['deux-ponts'], true);
    C(e, 'a').pas = 60;
    memoire(e).ponts.forEach((p, i) => {
      const travers: Case = i < 2 ? [0, 1] : [1, 0];
      C(e, 'a').case = [p.case[0] - travers[0], p.case[1] - travers[1]];
      if (i > 2) return;
      V(e, 'a', [p.case[0] + travers[0], p.case[1] + travers[1]]);
      V(e, 'a', [p.case[0] - travers[0], p.case[1] - travers[1]]);
    });
    assert.equal(memoire(e).defis['deux-ponts'], false);
  });
});

describe('le vol', () => {
  test('annoncé une manche avant : elle se pose sur une autre île, et souffle qui l\'attend sous ses ailes', () => {
    for (const dessous of [true, false]) {
      const e = face(), depart = [...C(e, HULOTTE).case!];
      manche(e, 2);
      const a = e.boss!.annonces.find(x => x.id === 'vol')!, ou = memoire(e).vol!;
      assert.deepEqual([a.type, a.tour], ['danger', 3]);
      assert.ok(!eq(ou, depart as Case));
      C(e, 'a').case = dessous ? [ou[0], ou[1] + 1] : [ou[0], ou[1] + 3];
      const evs = manche(e, 3);
      assert.ok(eq(C(e, HULOTTE).case, ou));
      assert.equal(de(evs, 'degats').filter(d => d.cible === 'a' && clair(d.raison ?? '') === 'Soufflé par ses ailes').length, dessous ? 1 : 0);
      if (dessous) assert.ok(C(e, 'a').case![1] > ou[1] + 1, 'et repoussé');
    }
  });
  test('Enracinée, elle ne décolle pas', () => {
    const e = face(), depart = [...C(e, HULOTTE).case!] as Case;
    manche(e, 2);
    C(e, HULOTTE).etats.push({ etat: 'enracine', tours: 3, couches: 1, source: 'a' } as never);
    manche(e, 3);
    assert.ok(eq(C(e, HULOTTE).case, depart));
    assert.equal(memoire(e).vol, null);
  });
});

describe('la carte de fidélité', () => {
  test('dès le début, un artisan est tamponné, et un seul', () => {
    const g = combat.groupeBoss({ ...FICHE, sorts: [], gardes: [] } as BossDef, 3);
    g[0]!.case = [4, 3];
    const e = mk({ lignes: grille(18, 18), departsA: DEPARTS, graine: 9, boss: HULOTTE, prets: g, artisans: ['a', 'b', 'c'].map((id, i) => ({ id, niveau: 120, case: DEPARTS[i]! })) });
    assert.deepEqual(marques(e), [memoire(e).porteur]);
  });
  test('le même sort deux fois de suite : un point, deux en phase 2 ; en alternant, rien ; un autre artisan, rien', () => {
    const e = face(2), h = C(e, HULOTTE).case!;
    L(e, 'a', 'un', h); L(e, 'a', 'deux', h); L(e, 'a', 'un', h);
    assert.deepEqual([memoire(e).points, memoire(e).defis['toujours-varier']], [0, true]);
    L(e, 'a', 'un', h);
    assert.deepEqual([memoire(e).points, memoire(e).defis['toujours-varier']], [1, false]);
    jusqua(e, 'b');
    tampon(e, 'a');
    L(e, 'b', 'un', h); L(e, 'b', 'un', h);
    assert.equal(memoire(e).points, 1);
    e.boss!.phase = 2;
    jusqua(e, 'a');
    tampon(e, 'a');
    L(e, 'a', 'un', C(e, HULOTTE).case!);
    assert.equal(memoire(e).points, 3, 'le dernier sort du tour d\'avant compte aussi');
  });
  test('à dix points, le bon d\'achat soigne toute la troupe, et on repart de zéro', () => {
    const e = face(), h = C(e, HULOTTE);
    h.victuailles = Math.round(h.victuaillesMax * 0.7);
    memoire(e).points = 9;
    L(e, 'a', 'un', h.case!);
    assert.equal(memoire(e).defis['jamais-dix'], true);
    const evs = L(e, 'a', 'un', h.case!), s = de(evs, 'soin').find(x => x.cible === HULOTTE)!;
    assert.ok(Math.abs(s.valeur - h.victuaillesMax * 0.1) < 2);
    assert.deepEqual([memoire(e).points, memoire(e).defis['jamais-dix']], [0, false]);
  });
  test('finir son tour à côté d\'un autre artisan lui passe le tampon ; plus loin, non', () => {
    for (const pres of [true, false]) {
      const e = face(2);
      C(e, 'b').case = pres ? [4, 14] : [5, 14];
      passer(e);
      assert.deepEqual(marques(e), [pres ? 'b' : 'a']);
    }
  });
  test('un sort qui retire les états efface le tampon ; elle retamponne à la manche suivante', () => {
    const e = face(2), h = C(e, HULOTTE).case!;
    L(e, 'a', 'eponge', C(e, 'a').case!);
    assert.deepEqual(marques(e), []);
    L(e, 'a', 'un', h); L(e, 'a', 'un', h);
    assert.equal(memoire(e).points, 0);
    manche(e, 2);
    assert.equal(marques(e).length, 1);
  });
  test('si le client tamponné tombe, un autre le devient', () => {
    const e = face(2);
    C(e, 'a').victuailles = 1;
    C(e, 'a').etats.push({ etat: 'brule', tours: 3, couches: 1, valeur: 500, source: HULOTTE } as never);
    manche(e, 2);
    if (C(e, 'a').vivant) manche(e, 3);
    assert.ok(!C(e, 'a').vivant);
    manche(e, e.manche + 1);
    assert.deepEqual(marques(e), ['b']);
  });
});

describe('ce que l\'écran reçoit', () => {
  test('la crème monte d\'un seul coup, pas case par case', () => {
    face();
    const vides = de(debut.evenements, 'boss-effet').filter(x => x.effet === 'terrain:vide');
    assert.equal(vides.length, 1);
    assert.ok(vides[0]!.vers!.length > 20);
  });
  test('une annonce inchangée n\'est pas répétée : l\'écran s\'arrêterait à chaque fois', () => {
    const e = combatDeBoss(toutInstaller().boss.get('pic-arctique')!, 2, { graine: 3 }), vues = new Set<string>();
    jouer(e, {
      surveiller: (_, evs) => {
        for (const x of evs) {
          if (x.type !== 'boss-annonce') continue;
          const k = JSON.stringify(x.annonce);
          assert.ok(!vues.has(k), 'répétée : ' + x.annonce.texte);
          vues.add(k);
        }
      }
    });
    assert.ok(vues.size > 2);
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

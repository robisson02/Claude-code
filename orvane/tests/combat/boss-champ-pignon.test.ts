// Le Champ-Pignon : les spore-boutiques et leur fil, le tapis, le Champi-Gnon et la garde, et des combats entiers de 1 à 4 artisans.
import assert from 'node:assert/strict';
import { beforeAll, describe, test } from 'vitest';
import { combat, combatPlus } from '../../src/combat';
import type { Etat } from '../../src/combat/interne';
import type { Evenement } from '../../src/combat/types';
import type { Case } from '../../src/types/commun';
import type { BossDef } from '../../src/types/contenu';
import { combatDeBoss, toutInstaller } from './brigade';
import { actif, C, clair, D, de, eq, grille, jouer, jusqua, L, mk, ok, passer, refusIntact, Sp, verifierEtat } from './fiches';

let FICHE: BossDef;
beforeAll(() => { FICHE = toutInstaller().boss.get('champ-pignon')!; });

interface Boutique { id: string; fil: Case[]; objet: string; ouverte: boolean }
interface Memoire { boutiques: Boutique[]; gerants: string[]; nettes: Case[]; zone: Case[]; gardes: string[]; defis: Record<string, boolean> }
const memoire = (e: Etat) => e.boss!.memoire as unknown as Memoire;
const BOSS = 'champ-pignon', loin = { min: 0, max: 40, modifiable: false };
/** Un Champ-Pignon sans sort au milieu d'une grande salle, et des artisans solides qui jouent avant lui. */
const face = (...cases: Case[]): Etat => {
  const g = combat.groupeBoss({ ...FICHE, sorts: [], gardes: [], pas: 0 } as BossDef, 1);
  g[0]!.case = [10, 8];
  return mk({
    lignes: grille(22, 22), departsA: cases, graine: 3, boss: BOSS, prets: g,
    artisans: cases.map((c, i) => ({
      id: 'abcd'[i]!, niveau: 160, case: c, equipement: { victuailles: 90000, ouverture: 900 - 100 * i }, sorts: [
        Sp({ id: 'coup', cm: 1, rayon: loin, element: 'F', effets: [D(100)] }), Sp({ id: 'masse', cm: 1, rayon: loin, element: 'F', effets: [D(900000)] }),
        Sp({ id: 'pelle', cm: 1, rayon: loin, element: 'T', effets: [D(1, 'T')] }), Sp({ id: 'beche', cm: 1, rayon: loin, element: 'T', effets: [D(900000, 'T')] })
      ]
    }))
  });
};
const manche = (e: Etat, n: number): Evenement[] => { const evs: Evenement[] = []; while (e.manche < n && e.phase === 'combat') evs.push(...passer(e)); return evs; };
const poussent = (e: Etat) => memoire(e).boutiques.filter(b => !b.ouverte), ouvertes = (e: Etat) => memoire(e).boutiques.filter(b => b.ouverte);
const boutons = (e: Etat, id: string) => combatPlus.actionsDuBoss(e as never, id);
const coups = (evs: Evenement[], id: string) => de(evs, 'degats').filter(d => d.cible === id && d.source === BOSS);
/** Casse la boutique du début : le boss n'a plus de quoi se relever. */
const fermerLaPremiere = (e: Etat) => L(e, 'a', 'masse', C(e, ouvertes(e)[0]!.id).case!);

describe('les spore-boutiques', () => {
  test('une boutique est ouverte au début, avec un fil qui va vers lui ; elle ne joue pas', () => {
    const e = face([10, 18]), b = ouvertes(e)[0]!;
    assert.equal(memoire(e).boutiques.length, 1);
    assert.equal(clair(C(e, b.id).nom), 'Boutique ouverte');
    assert.ok(!e.frise.includes(b.id));
    assert.ok(b.fil.length >= 2 && b.fil.length <= 4);
    assert.ok(e.sol.some(o => o.aspect === 'fil-mycelium' && o.cases.length === b.fil.length));
    assert.equal(memoire(e).defis['aucune-ouverture'], true);
  });
  test('plantée et annoncée à la manche 2 ; à la 3, elle ouvre, un Franchignon en sort, le défi est raté', () => {
    const e = face([10, 18]);
    manche(e, 2);
    assert.equal(poussent(e).length, 1);
    const ou = [...C(e, poussent(e)[0]!.id).case!] as Case, a = e.boss!.annonces.find(x => x.id === 'ouverture')!;
    assert.deepEqual([a.type, a.tour, a.cases], ['cible', 3, [ou]]);
    manche(e, 3);
    assert.deepEqual([poussent(e).length, ouvertes(e).length, memoire(e).gerants.length], [0, 2, 1]);
    assert.ok(ouvertes(e).some(b => eq(C(e, b.id).case, ou)));
    assert.equal(memoire(e).defis['aucune-ouverture'], false);
    assert.equal(e.boss!.annonces.some(x => x.id === 'ouverture'), false);
    verifierEtat(e);
  });
  test('cassée à temps, elle n\'ouvre pas et son fil disparaît', () => {
    const e = face([10, 18]);
    manche(e, 2);
    const b = poussent(e)[0]!;
    L(e, 'a', 'masse', C(e, b.id).case!);
    assert.ok(!e.sol.some(o => o.id === b.objet));
    assert.equal(memoire(e).nettes.length, 0);
    manche(e, 3);
    assert.deepEqual([ouvertes(e).length, memoire(e).gerants.length, memoire(e).defis['aucune-ouverture']], [1, 0, true]);
  });
  test('chaque boutique ouverte lui rend 1 % par manche ; sans boutique, rien', () => {
    const recette = (fermee: boolean) => {
      const e = face([10, 18]), c = C(e, BOSS);
      if (fermee) fermerLaPremiere(e);
      c.victuailles = Math.round(c.victuaillesMax * 0.8);
      return [de(manche(e, 2), 'soin').filter(s => s.cible === BOSS).map(s => s.brut), Math.round(c.victuaillesMax / 100)] as const;
    };
    const [soins, attendu] = recette(false);
    assert.deepEqual(soins, [attendu]);
    assert.deepEqual(recette(true)[0], []);
  });
});

describe('le fil', () => {
  test('à côté du fil, on le coupe pour 2 CM : elle disparaît, et plus rien ne pousse dans ce coin', () => {
    const e = face([10, 18]), b = ouvertes(e)[0]!, ou = [...C(e, b.id).case!] as Case;
    assert.equal(boutons(e, 'a').find(x => x.id === 'fil')!.disponible, false);
    refusIntact(e, () => combat.actionBoss(e as never, 'a', 'fil'));
    const bout = b.fil[b.fil.length - 1]!;
    C(e, 'a').case = ([[0, 1], [1, 0], [-1, 0], [0, -1]] as Case[]).map(d => [bout[0] + d[0], bout[1] + d[1]] as Case).find(c => !e.combattants.some(k => eq(k.case, c)))!;
    const cm = C(e, 'a').cm;
    ok(combat.actionBoss(e as never, 'a', 'fil'));
    assert.deepEqual([cm - C(e, 'a').cm, memoire(e).boutiques.length, memoire(e).nettes], [2, 0, [ou]]);
    assert.ok(e.sol.some(o => o.aspect === 'terre-nette'));
    for (let m = 2; m <= 8; m += 3) {
      manche(e, m);
      for (const p of poussent(e)) { const c = C(e, p.id).case!; assert.ok(Math.abs(c[0] - ou[0]) + Math.abs(c[1] - ou[1]) > 2); }
    }
  });
  test('un sort Terroir coupe le fil de loin ; un autre élément, non', () => {
    const e = face([10, 18]), fil = ouvertes(e)[0]!.fil;
    L(e, 'a', 'coup', fil[0]!);
    assert.equal(memoire(e).boutiques.length, 1);
    L(e, 'a', 'pelle', fil[0]!);
    assert.deepEqual([memoire(e).boutiques.length, memoire(e).nettes.length], [0, 1]);
  });
  test('cassée d\'un coup de Terroir, elle est déracinée aussi, une seule fois', () => {
    const e = face([10, 18]);
    L(e, 'a', 'beche', C(e, ouvertes(e)[0]!.id).case!);
    assert.deepEqual([memoire(e).boutiques.length, memoire(e).nettes.length], [0, 1]);
  });
});

describe('le tapis', () => {
  test('avec une boutique ouverte, il se relève à 10 % et la boutique ferme ; sans, il y reste', () => {
    const e = face([10, 18]), c = C(e, BOSS);
    const evs = L(e, 'a', 'masse', c.case!);
    assert.ok(c.vivant && de(evs, 'boss-effet').some(x => x.effet === 'compte'));
    assert.ok(Math.abs(c.victuailles - c.victuaillesMax * 0.1) <= 2);
    assert.equal(memoire(e).boutiques.length, 0);
    assert.equal(de(L(e, 'a', 'masse', c.case!), 'fin')[0]!.vainqueur, 'artisans');
  });
  test('une spore-boutique encore fermée ne le relève pas ; vaincu, tout son réseau s\'en va', () => {
    const e = face([10, 18]);
    fermerLaPremiere(e);
    manche(e, 2);
    assert.equal(poussent(e).length, 1);
    assert.equal(de(L(e, 'a', 'masse', C(e, BOSS).case!), 'fin').length, 1);
    assert.equal(e.combattants.filter(c => c.vivant && c.camp === 'monstres').length, 0);
    assert.deepEqual([memoire(e).defis['aucune-ouverture'], memoire(e).defis['sans-gnon']], [true, true]);
  });
});

describe('le Champi-Gnon', () => {
  test('annoncé à la manche 3 : il ne bouge plus ; à la 4, trois coups sur qui est resté seul, et le défi est raté', () => {
    const e = face([10, 10]);
    manche(e, 3);
    const a = e.boss!.annonces.find(x => x.id === 'gnon')!;
    assert.deepEqual([a.type, a.tour, a.cases.length], ['danger', 4, memoire(e).zone.length]);
    assert.ok(C(e, BOSS).etats.some(x => x.etat === 'plante'));
    const d = coups(manche(e, 4), 'a');
    assert.equal(d.length, 3);
    assert.ok(d[2]!.valeur > d[0]!.valeur);
    assert.equal(memoire(e).defis['sans-gnon'], false);
    assert.ok(!C(e, BOSS).etats.some(x => x.etat === 'plante'));
  });
  test('à trois cases, rien ; à deux dans la zone, les coups se partagent et le défi tient', () => {
    const e = face([10, 11]);
    manche(e, 3);
    assert.equal(coups(manche(e, 4), 'a').length, 0);
    const f = face([10, 10], [10, 7]);
    manche(f, 3);
    const evs = manche(f, 4);
    assert.deepEqual([coups(evs, 'a').length, coups(evs, 'b').length], [1, 2], 'le plus proche prend le premier et le troisième');
    assert.equal(memoire(f).defis['sans-gnon'], true);
  });
  test('la garde coûte 2 CM : deux coups à moitié, le troisième à côté', () => {
    const e = face([10, 10]), f = face([10, 10]);
    assert.ok(!boutons(e, 'a').some(x => x.id === 'garde'), 'pas de bouton tant qu\'il n\'arme pas');
    for (const x of [e, f]) { manche(x, 3); jusqua(x, 'a'); }
    const cm = C(e, 'a').cm;
    ok(combat.actionBoss(e as never, 'a', 'garde'));
    assert.equal(cm - C(e, 'a').cm, 2);
    assert.equal(boutons(e, 'a').find(x => x.id === 'garde')!.disponible, false);
    refusIntact(e, () => combat.actionBoss(e as never, 'a', 'garde'));
    const avec = coups(manche(e, 4), 'a'), sans = coups(manche(f, 4), 'a');
    assert.equal(avec.length, 2);
    assert.ok(Math.abs(avec[0]!.valeur / sans[0]!.valeur - 0.5) < 0.02);
    assert.equal(memoire(e).defis['sans-gnon'], true);
    assert.equal(memoire(e).gardes.length, 0);
  });
  test('une boutique dans la zone est démolie par ses propres coups', () => {
    const e = face([10, 18]), b = ouvertes(e)[0]!;
    manche(e, 3);
    C(e, b.id).case = [11, 8];
    manche(e, 4);
    assert.ok(!memoire(e).boutiques.some(x => x.id === b.id));
    assert.equal(e.combattants.find(c => c.id === b.id)?.vivant ?? false, false);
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

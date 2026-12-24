// Le Huit-à-Huître : ses horaires, la coquille qui renvoie, la porte qui claque, la marée, les huit bras, et des combats entiers de 1 à 4 artisans.
import assert from 'node:assert/strict';
import { beforeAll, describe, test } from 'vitest';
import { combat } from '../../src/combat';
import { distance } from '../../src/combat/base';
import type { Etat } from '../../src/combat/interne';
import type { Evenement } from '../../src/combat/types';
import type { Case } from '../../src/types/commun';
import type { BossDef } from '../../src/types/contenu';
import { combatDeBoss, toutInstaller } from './brigade';
import { actif, C, clair, D, de, eq, grille, jouer, L, mk, ok, passer, Sp, verifierEtat } from './fiches';

let FICHE: BossDef;
beforeAll(() => { FICHE = toutInstaller().boss.get('huit-a-huitre')!; });

interface Memoire { ouverte: boolean; bras: string[]; coupes: number; basses: Case[]; noyees: Case[]; defis: Record<string, boolean> }
const memoire = (e: Etat) => e.boss!.memoire as unknown as Memoire;
const elle = (e: Etat) => C(e, 'huit-a-huitre');
/** La case à `n` pas d'elle, vers le bas. */
const pres = (e: Etat, n: number): Case => [elle(e).case![0], elle(e).case![1] + n];
const annonce = (e: Etat, id: string) => e.boss!.annonces.find(a => a.id === id);
/** Une huître sans sort, un artisan solide qui joue avant elle. */
const face = (o: { coup?: number; sorts?: boolean } = {}): Etat => {
  const g = combat.groupeBoss({ ...FICHE, sorts: o.sorts ? FICHE.sorts : [] }, 1);
  g[0]!.case = [9, 8];
  return mk({
    lignes: grille(18, 18), departsA: [[8, 16], [9, 16], [7, 16]], graine: 4, boss: 'huit-a-huitre', prets: g,
    artisans: [{ id: 'a', niveau: 33, case: [8, 16], sorts: [Sp({ id: 'coup', cm: 1, effets: [D(o.coup ?? 10)] })], equipement: { victuailles: 9000, ouverture: 900 } }]
  });
};
const manche = (e: Etat, n: number): Evenement[] => { const evs: Evenement[] = []; while (e.manche < n && e.phase === 'combat') evs.push(...passer(e)); return evs; };
const aMoi = (e: Etat): Evenement[] => { const evs: Evenement[] = []; while (actif(e)!.id !== 'a') evs.push(...passer(e)); return evs; };
const effets = (evs: Evenement[]) => de(evs, 'boss-effet').map(x => x.effet);
const raisons = (evs: Evenement[], id: string) => de(evs, 'degats').filter(x => x.cible === id && x.valeur > 0).map(x => clair(x.raison ?? ''));
/** Coupe un bras debout. */
const couper = (e: Etat): Evenement[] => { aMoi(e); C(e, 'a').cm = 6; return L(e, 'a', 'coup', C(e, memoire(e).bras[0]!).case!); };
/** Coupe les huit bras, sans toucher le cœur. */
const toutCouper = (e: Etat): Evenement[] => { let evs: Evenement[] = []; while (memoire(e).coupes < 8) { if (memoire(e).bras.length) evs = couper(e); else passer(e); } return evs; };

describe('les horaires', () => {
  test('plantée au milieu de la salle, quatre flaques autour, et tout annoncé d\'emblée', () => {
    for (let g = 1; g <= 6; g++) {
      const e = combatDeBoss(FICHE, 2, { graine: g }), ici = elle(e).case!, { largeur, hauteur } = e.carte;
      assert.ok(elle(e).etats.some(x => x.etat === 'plante'));
      assert.ok(distance(ici, [Math.floor(largeur / 2), Math.floor(hauteur / 2)]) <= 5);
      assert.equal(e.sol.filter(o => o.aspect === 'case-basse').length, 4);
      for (const c of memoire(e).basses) assert.ok(e.carte.lignes[c[1]]![c[0]] === '.' && distance(c, ici) > 1);
      assert.equal(annonce(e, 'clac')!.tour, 2);
      assert.deepEqual(e.boss!.jauges.map(j => j.id).sort(), ['bras', 'horaires']);
    }
  });
  test('ouverte une manche sur trois ; fermée, elle dort', () => {
    const e = face({ sorts: true });
    for (const [n, ouvert] of [[1, true], [2, false], [3, false], [4, true], [5, false], [6, false], [7, true]] as const) {
      manche(e, n);
      assert.equal(memoire(e).ouverte, ouvert, 'manche ' + n);
      assert.equal(clair(e.boss!.jauges.find(j => j.id === 'horaires')!.nom), ouvert ? 'Ouvert' : 'Fermé');
      C(e, 'a').case = pres(e, 1);
      while (actif(e)!.id !== 'huit-a-huitre') passer(e);
      assert.equal(de(ok(combat.iaJoue(e as never, 'huit-a-huitre')), 'lancer').some(x => x.id === 'huit-a-huitre'), ouvert, 'manche ' + n);
    }
  });
  test('fermée, elle ne sent rien et renvoie la moitié du coup ; l\'aperçu le dit', () => {
    const e = face({ coup: 100 }), vise = () => { const a = combat.apercuSort(e as never, 'a', 'coup', elle(e).case!); assert.ok(a.ok); return a.cibles[0]!; };
    assert.ok(vise().degats!.max > 0);
    L(e, 'a', 'coup', elle(e).case!);
    assert.ok(elle(e).victuailles < elle(e).victuaillesMax);
    assert.equal(memoire(e).defis['sans-renvoi'], true);
    manche(e, 2);
    aMoi(e);
    assert.equal(vise().degats, null);
    assert.equal(clair(vise().raison!), 'Fermé : la moitié te revient');
    const v = elle(e).victuailles, moi = C(e, 'a').victuailles, evs = L(e, 'a', 'coup', elle(e).case!);
    assert.equal(elle(e).victuailles, v);
    assert.deepEqual(raisons(evs, 'a'), ['Renvoyé par la coquille']);
    assert.ok(moi - C(e, 'a').victuailles >= 40 && moi - C(e, 'a').victuailles <= 60);
    assert.equal(memoire(e).defis['sans-renvoi'], false);
  });
});

describe('la porte et la marée', () => {
  test('elle claque sur qui reste collé, pas sur qui s\'écarte d\'une case', () => {
    for (const [n, pince] of [[1, true], [2, false]] as const) {
      const e = face(), ou = pres(e, n);
      C(e, 'a').case = ou;
      assert.equal(annonce(e, 'clac')!.cases.some(c => eq(c, ou)), pince);
      assert.deepEqual(raisons(manche(e, 2), 'a'), pince ? ['Pincé dans la porte'] : []);
    }
  });
  test('en s\'ouvrant, elle aspire l\'artisan le plus proche ; un artisan planté ne bouge pas', () => {
    for (const plante of [false, true]) {
      const e = face();
      manche(e, 3);
      C(e, 'a').case = pres(e, 5);
      if (plante) C(e, 'a').etats.push({ etat: 'plante', tours: 9, couches: 1, source: 'a' } as never);
      const evs = manche(e, 4);
      assert.equal(effets(evs).includes('vent-aspire'), !plante);
      const d = distance(C(e, 'a').case!, elle(e).case!);
      assert.ok(plante ? d === 5 : d <= 2, 'à ' + d + ' cases');
    }
  });
  test('la marée, annoncée une manche avant, noie les cases basses et repousse au sec ceux qui y sont', () => {
    for (const surpris of [true, false]) {
      const e = face();
      assert.equal(annonce(e, 'maree'), undefined);
      manche(e, 3);
      const basse = memoire(e).basses.find(c => distance(c, elle(e).case!) >= 3)!;
      assert.match(clair(e.boss!.consigne), /quitte les cases basses/);
      assert.deepEqual(annonce(e, 'maree')!.cases, memoire(e).basses);
      C(e, 'a').case = surpris ? [...basse] : [1, 1];
      const evs = manche(e, 4);
      assert.deepEqual(raisons(evs, 'a'), surpris ? ['Surpris par la marée'] : []);
      assert.equal(memoire(e).defis['pieds-au-sec'], !surpris);
      assert.ok(memoire(e).noyees.length > 0);
      for (const c of memoire(e).noyees) assert.equal(e.carte.lignes[c[1]]![c[0]], '~');
      verifierEtat(e);
      const noyees = memoire(e).noyees.map(c => [...c] as Case);
      manche(e, 5);
      for (const c of noyees) assert.equal(e.carte.lignes[c[1]]![c[0]], '.');
    }
  });
});

describe('les huit bras', () => {
  test('trois bras à chaque fermeture, jamais collés à leur cible ; chacun coupé coûte cher à l\'huître, même fermée', () => {
    const e = face({ coup: 9000 });
    assert.equal(memoire(e).bras.length, 0);
    manche(e, 2);
    assert.equal(memoire(e).bras.length, 3);
    for (const id of memoire(e).bras) assert.ok(distance(C(e, id).case!, C(e, 'a').case!) >= 2 && C(e, id).etats.some(x => x.etat === 'plante'));
    const v = elle(e).victuailles, evs = couper(e);
    assert.deepEqual(raisons(evs, 'huit-a-huitre'), ['Un bras en moins']);
    assert.equal(v - elle(e).victuailles, Math.round(elle(e).victuaillesMax * 0.07));
    assert.equal(e.boss!.jauges.find(j => j.id === 'bras')!.valeur, 1);
    manche(e, 5);
    assert.equal(memoire(e).bras.length, 3, 'un seul est revenu');
  });
  test('ils frappent tout seuls, jusqu\'à cinq cases', () => {
    const e = face();
    manche(e, 2);
    const id = memoire(e).bras[0]!;
    C(e, id).case = [3, 3];
    C(e, 'a').case = [3, 8];
    while (actif(e)!.id !== id) passer(e);
    assert.ok(de(ok(combat.iaJoue(e as never, id)), 'degats').some(x => x.cible === 'a' && x.valeur > 0));
  });
  test('au huitième, elle ne ferme plus : le cœur encaisse le double, elle aspire et claque à chaque manche', () => {
    const e = face({ coup: 100 });
    L(e, 'a', 'coup', elle(e).case!);
    const simple = elle(e).victuaillesMax - elle(e).victuailles;
    C(e, 'a').sorts[0]!.effets = [D(9000)] as never;
    const evs = toutCouper(e);
    assert.equal(de(evs, 'boss-phase')[0]!.phase, 2);
    assert.equal(memoire(e).defis['huit-bras'], false, 'le cœur avait déjà pris un coup');
    assert.equal(annonce(e, 'maree'), undefined);
    C(e, 'a').sorts[0]!.effets = [D(100)] as never;
    const v = elle(e).victuailles;
    L(e, 'a', 'coup', elle(e).case!);
    assert.ok(Math.abs(v - elle(e).victuailles - 2 * simple) <= 2);
    for (let n = e.manche + 1; n <= 14; n++) {
      C(e, 'a').case = pres(e, 3);
      const tour = effets(manche(e, n));
      assert.ok(tour.includes('vent-aspire') && !tour.includes('porte-fermee'), 'manche ' + n);
      assert.equal(annonce(e, 'clac')!.tour, n + 1);
      assert.equal(memoire(e).bras.length, 0);
    }
  });
  test('huit bras coupés sans toucher le cœur : le défi, et la victoire', () => {
    const e = face({ coup: 9000 });
    toutCouper(e);
    assert.equal(memoire(e).defis['huit-bras'], true);
    const evs = L(e, 'a', 'coup', elle(e).case!);
    assert.equal(de(evs, 'fin')[0]!.vainqueur, 'artisans');
    assert.equal(memoire(e).defis['huit-bras'], true);
    verifierEtat(e);
  });
  test('elle tombe : ses bras repartent avec elle', () => {
    const e = face({ coup: 9000 });
    manche(e, 4);
    aMoi(e);
    assert.equal(memoire(e).bras.length, 3);
    assert.equal(de(L(e, 'a', 'coup', elle(e).case!), 'fin')[0]!.vainqueur, 'artisans');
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

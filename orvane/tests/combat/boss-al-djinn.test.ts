// L'Al-Djinn : les vœux et leur retour, les bouchons qui se dévissent, la brique, la giclée, et des combats entiers de 1 à 4 artisans.
import assert from 'node:assert/strict';
import { beforeAll, describe, test } from 'vitest';
import { combat, combatPlus } from '../../src/combat';
import { distance } from '../../src/combat/base';
import type { Etat } from '../../src/combat/interne';
import type { Case } from '../../src/types/commun';
import type { BossDef } from '../../src/types/contenu';
import { combatDeBoss, toutInstaller } from './brigade';
import { actif, C, clair, D, de, eq, grille, jouer, jusqua, L, mk, ok, passer, Sp, verifierEtat } from './fiches';

let FICHE: BossDef;
beforeAll(() => { FICHE = toutInstaller().boss.get('al-djinn')!; });

interface Memoire { brique: Case; bouchons: string[]; ressort: number; defis: Record<string, boolean> }
const memoire = (e: Etat) => e.boss!.memoire as unknown as Memoire;
const DJINN = 'al-djinn', loin = { min: 0, max: 40, modifiable: false };
const bouchons = (e: Etat) => e.combattants.filter(c => c.vivant && c.monstre === 'bouchon-a-vice');
/** Un génie paisible (sans sort ni Pas) et `n` artisans solides au sud, hors de portée des bouchons. */
const face = (n = 1): Etat => {
  const g = combat.groupeBoss({ ...FICHE, sorts: [], pas: 0, gardes: [] } as BossDef, 1);
  g[0]!.case = [8, 3];
  return mk({
    lignes: grille(18, 18), departsA: [[7, 16], [8, 16], [9, 16], [10, 16]], graine: 2, boss: DJINN, prets: g,
    artisans: Array.from({ length: n }, (_, i) => ({
      id: 'abcd'[i]!, niveau: 68, case: [7 + i, 16] as Case, equipement: { victuailles: 9000, ouverture: 900 - 100 * i }, sorts: [
        Sp({ id: 'coup', cm: 1, rayon: loin, element: 'T', effets: [D(100, 'T')] }), Sp({ id: 'pichenette', cm: 1, rayon: loin, element: 'T', effets: [D(1, 'T')] }),
        Sp({ id: 'triple', cm: 1, rayon: loin, element: 'T', effets: [D(1, 'T'), D(1, 'T'), D(1, 'T')] }), Sp({ id: 'braise', cm: 1, rayon: loin, effets: [{ type: 'etat', etat: 'brule', tours: 2, valeur: 50 }] as never })
      ]
    }))
  });
};
const manche = (e: Etat, n: number) => { const evs = []; while (e.manche < n && e.phase === 'combat') evs.push(...passer(e)); return evs; };
const signer = (e: Etat, id: string, voeu: string) => { jusqua(e, id); return ok(combat.actionBoss(e as never, id, voeu)); };
/** Fait sauter un bouchon ; `n` crans. */
const ouvrir = (e: Etat, n = 2) => { const evs = [], b = bouchons(e)[0]!, ou = b.case!; for (let i = 0; i < n; i++) evs.push(...L(e, 'a', 'pichenette', ou)); return evs; };

describe('les vœux', () => {
  test('trois vœux et un refus, sans piège : le retour est écrit sur chaque bouton', () => {
    const e = face();
    jusqua(e, 'a');
    const l = combatPlus.actionsDuBoss(e as never, 'a');
    assert.deepEqual(l.map(x => x.id), ['costaud', 'rab', 'conserve', 'non-merci']);
    assert.ok(l.every(x => x.disponible && x.cm === 0));
    for (const x of l.slice(0, 3)) assert.match(clair(x.texte), /pendant 4 tours, puis .* pendant 2 tours/);
  });
  test('un vœu : quatre tours de bonus, puis deux tours du même en moins, puis plus rien', () => {
    const e = face(), dégâts = () => C(e, 'a').bonus.filter(b => b.carac === 'degatsPct').reduce((s, b) => s + b.valeur, 0), vus: number[] = [];
    signer(e, 'a', 'costaud');
    assert.equal(combatPlus.actionsDuBoss(e as never, 'a').length, 0, 'un seul vœu par tournée');
    for (let t = 0; t < 7; t++) { jusqua(e, 'a'); vus.push(dégâts()); passer(e); }
    assert.deepEqual(vus, [40, 40, 40, 40, -40, -40, 0]);
    assert.equal(memoire(e).defis['sans-facon'], false);
  });
  test('« Vœu de rab » : les CM changent tout de suite, dans les deux sens', () => {
    const e = face(), base = C(e, 'a').cmBase;
    signer(e, 'a', 'rab');
    assert.equal(C(e, 'a').cm, base + 2);
    manche(e, 5);
    jusqua(e, 'a');
    assert.equal(C(e, 'a').cm, base - 2);
  });
  test('refuser, ou ne rien choisir, donne un bouclier de Lucidité', () => {
    for (const dit of [true, false]) {
      const e = face();
      jusqua(e, 'a');
      if (dit) ok(combat.actionBoss(e as never, 'a', 'non-merci')); else passer(e);
      assert.ok(C(e, 'a').boucliers.some(b => b.valeur > 0));
      assert.equal(memoire(e).defis['sans-facon'], true);
    }
  });
  test('il repasse à la manche 8, pas avant', () => {
    const e = face();
    manche(e, 2); jusqua(e, 'a');
    assert.equal(combatPlus.actionsDuBoss(e as never, 'a').length, 0);
    manche(e, 8); jusqua(e, 'a');
    assert.equal(combatPlus.actionsDuBoss(e as never, 'a').length, 4);
  });
});

describe('les bouchons', () => {
  test('chaque coup compte pour un cran, gros ou petit ; un Brûlé ne dévisse rien', () => {
    for (const [sort, crans] of [['coup', 2], ['pichenette', 2], ['triple', 1]] as const) {
      const e = face(), ou = bouchons(e)[0]!.case!;
      jusqua(e, 'a');
      for (let i = 1; i <= crans; i++) {
        assert.equal(bouchons(e).length, 3, sort);
        const a = combat.apercuSort(e as never, 'a', sort, ou), evs = L(e, 'a', sort, ou);
        assert.ok(a.ok);
        if (sort !== 'triple') assert.equal(de(evs, 'degats')[0]!.valeur, a.cibles[0]!.degats!.max);
      }
      assert.equal(bouchons(e).length, 2, sort);
    }
    const e = face(), b = bouchons(e)[0]!;
    jusqua(e, 'a');
    L(e, 'a', 'braise', b.case!);
    manche(e, 3);
    assert.equal(b.victuailles, b.victuaillesMax);
  });
  test('à trois artisans, il faut trois crans', () => {
    const e = face(3);
    jusqua(e, 'a');
    ouvrir(e, 2);
    assert.equal(bouchons(e).length, 3);
    L(e, 'a', 'pichenette', bouchons(e)[0]!.case!);
    assert.equal(bouchons(e).length, 2);
  });
  test('20 % de dégâts en moins par bouchon ; celui qui saute lui revient dans le nez', () => {
    const e = face(), coup = () => de(L(e, 'a', 'coup', C(e, DJINN).case!), 'degats')[0]!;
    jusqua(e, 'a');
    C(e, 'a').cm = 30;
    const trois = coup();
    assert.equal(clair(trois.raison!), 'Ce n\'est que de la fumée');
    const nez = de(ouvrir(e), 'degats').find(d => d.cible === DJINN)!;
    assert.equal(clair(nez.raison!), 'Un bouchon dans le nez');
    const deux = coup();
    ouvrir(e);
    const un = coup();
    assert.ok(Math.abs(trois.valeur / un.valeur - 0.4 / 0.8) < 0.03 && Math.abs(deux.valeur / un.valeur - 0.6 / 0.8) < 0.03, [trois.valeur, deux.valeur, un.valeur].join(' '));
  });
  test('au dernier, il est aspiré dans sa brique : sonné, coups plus forts, puis trois bouchons neufs', () => {
    const e = face();
    jusqua(e, 'a');
    C(e, 'a').cm = 30;
    for (let i = 0; i < 3; i++) ouvrir(e);
    const djinn = C(e, DJINN);
    assert.ok(eq(djinn.case, memoire(e).brique));
    assert.ok(djinn.etats.some(x => x.etat === 'etourdi'));
    assert.equal(clair(de(L(e, 'a', 'coup', djinn.case!), 'degats')[0]!.raison!), 'Coincé dans sa brique');
    manche(e, 2);
    assert.match(clair(e.boss!.consigne), /coincé/);
    assert.equal(bouchons(e).length, 0);
    manche(e, 3);
    assert.equal(bouchons(e).length, 3);
    verifierEtat(e);
  });
});

describe('bien agiter', () => {
  test('annoncée à la manche 3, la giclée arrose à la 4 les voisins des bouchons restants', () => {
    for (const pres of [true, false]) {
      const e = face();
      manche(e, 3);
      const a = e.boss!.annonces.find(x => x.id === 'giclee')!, [x, y] = bouchons(e)[0]!.case!;
      assert.deepEqual([a.type, a.tour], ['danger', 4]);
      assert.ok(a.cases.some(c => eq(c, [x, y + 1])));
      if (pres) C(e, 'a').case = [x, y + 1];
      const d = de(manche(e, 4), 'degats').filter(k => k.cible === 'a');
      assert.equal(d.length, pres ? 1 : 0);
      if (pres) assert.equal(clair(d[0]!.raison!), 'Bouchon mal vissé');
    }
  });
  test('un bouchon sauté ne gicle plus, et ses cases s\'effacent', () => {
    const e = face();
    manche(e, 3); jusqua(e, 'a');
    const [x, y] = bouchons(e)[0]!.case!, avant = e.boss!.annonces.find(k => k.id === 'giclee')!.cases.length;
    ouvrir(e);
    assert.ok(e.boss!.annonces.find(k => k.id === 'giclee')!.cases.length < avant);
    C(e, 'a').case = [x, y + 1];
    assert.equal(de(manche(e, 4), 'degats').filter(k => k.cible === 'a').length, 0);
  });
  test('à la moitié de ses Victuailles, les bouchons giclent à deux cases', () => {
    const e = face(), djinn = C(e, DJINN);
    manche(e, 3); jusqua(e, 'a');
    const avant = e.boss!.annonces.find(k => k.id === 'giclee')!.cases.length;
    djinn.victuailles = Math.floor(djinn.victuaillesMax / 2) + 1;
    assert.equal(de(L(e, 'a', 'coup', djinn.case!), 'boss-phase')[0]!.phase, 2);
    assert.ok(e.boss!.annonces.find(k => k.id === 'giclee')!.cases.length > avant);
  });
});

describe('les défis', () => {
  test('« Ça se fête » : trois bouchons dans la même manche, pas dans deux', () => {
    for (const ensemble of [true, false]) {
      const e = face();
      jusqua(e, 'a');
      C(e, 'a').cm = 30;
      ouvrir(e); ouvrir(e);
      if (!ensemble) { manche(e, 2); jusqua(e, 'a'); }
      ouvrir(e);
      assert.equal(memoire(e).defis['ca-se-fete'], ensemble);
    }
  });
  test('« Promesse tenue » : le vœu se paie sans que personne tombe', () => {
    for (const chute of [true, false]) {
      const e = face(2);
      signer(e, 'a', 'costaud');
      manche(e, 5); jusqua(e, 'a');
      assert.equal(memoire(e).defis['promesse-tenue'], true);
      if (chute) { C(e, 'b').victuailles = 1; C(e, 'b').etats.push({ etat: 'brule', reste: 2, valeur: 50, couches: 1, source: DJINN } as never); }
      manche(e, 6);
      assert.equal(C(e, 'b').vivant, !chute);
      assert.equal(memoire(e).defis['promesse-tenue'], !chute);
    }
  });
});

describe('des combats entiers', () => {
  test('l\'artisan de l\'ordinateur signe un vœu et dévisse d\'abord', () => {
    const e = combatDeBoss(FICHE, 1, { graine: 2 });
    const evs = [];
    for (let i = 0; i < 12 && bouchons(e).length === 3; i++) evs.push(...ok(combat.iaJoue(e as never, actif(e)!.id)));
    assert.ok(de(evs, 'boss-effet').some(x => x.effet === 'contrat-signe'));
    assert.ok(bouchons(e).length < 3);
    assert.ok(distance(memoire(e).brique, bouchons(e)[0]!.case!) <= 4);
  });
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

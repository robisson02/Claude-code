// Le Rat-Co : le prix cassé et les Rats-bais, les sacs de Blé, la claque sur la joue, la Rat-fle, le trône, et des combats entiers.
import assert from 'node:assert/strict';
import { beforeAll, describe, test } from 'vitest';
import { combat } from '../../src/combat';
import type { Etat } from '../../src/combat/interne';
import type { Evenement } from '../../src/combat/types';
import type { Case } from '../../src/types/commun';
import type { BossDef } from '../../src/types/contenu';
import { combatDeBoss, toutInstaller } from './brigade';
import { actif, C, clair, D, de, eq, grille, jouer, jusqua, L, mk, ok, passer, Sp, verifierEtat } from './fiches';

let FICHE: BossDef;
beforeAll(() => { FICHE = toutInstaller().boss.get('rat-co')!; });

interface Memoire { porteurs: Record<string, string>; joues: string[]; sac: number; bleVole: Record<string, number>; defis: Record<string, boolean> }
const memoire = (e: Etat) => e.boss!.memoire as unknown as Memoire;
const ROI = 'rat-co', loin = { min: 0, max: 40, modifiable: false };
const rats = (e: Etat) => e.combattants.filter(c => c.monstre === 'rat-bais' && c.vivant);
const effets = (evs: Evenement[], nom: string) => de(evs, 'boss-effet').filter(x => x.effet === nom);
const annonce = (e: Etat) => e.boss!.annonces.find(a => a.id === 'rat-fle');
/** Un roi sans sort au milieu de la salle, qui regarde vers le sud, et des artisans solides qui jouent avant lui. */
const face = (...cases: Case[]): Etat => {
  const g = combat.groupeBoss({ ...FICHE, sorts: [], gardes: [] } as BossDef, 1);
  g[0]!.case = [10, 10];
  const e = mk({
    lignes: grille(21, 21), departsA: cases, graine: 4, boss: ROI, prets: g,
    artisans: cases.map((c, i) => ({
      id: 'abcd'[i]!, niveau: 192, case: c, equipement: { victuailles: 90000, ouverture: 9000 - 100 * i },
      sorts: [Sp({ id: 'coup', cm: 1, rayon: loin, element: 'E', effets: [D(100, 'E')] }), Sp({ id: 'massue', cm: 1, rayon: loin, element: 'E', effets: [D(90000, 'E')] })]
    }))
  });
  C(e, ROI).orientation = [0, 1];
  return e;
};
const manche = (e: Etat, n: number) => { const evs: Evenement[] = []; while (e.manche < n && e.phase === 'combat') evs.push(...passer(e)); return evs; };
/** Tous les tours jusqu'au prochain tour de `a`, monstres joués par l'ordinateur. */
const tourDesMonstres = (e: Etat): Evenement[] => {
  const evs = [...passer(e)];
  while (e.phase === 'combat' && actif(e)!.genre !== 'artisan') evs.push(...ok(combat.iaJoue(e as never, actif(e)!.id)));
  return evs;
};
const tuer = (e: Etat, id: string) => L(e, 'a', 'massue', C(e, id).case!);

describe('le prix cassé', () => {
  test('à son tour, il perd 3 % de ses Victuailles et appelle un Rat-bais ; deux dès la seconde phase, sauf devant un artisan seul', () => {
    const e = face([10, 20]), roi = C(e, ROI), avant = roi.victuailles;
    memoire(e).joues = [];
    const evs = manche(e, 2), d = de(evs, 'degats').filter(x => x.cible === ROI);
    assert.deepEqual(d.map(x => clair(x.raison!)), ['Prix cassé']);
    assert.ok(Math.abs((avant - roi.victuailles) / roi.victuaillesMax - 0.03) < 0.001);
    assert.equal(rats(e).length, 1);
    e.boss!.phase = 2;
    manche(e, 3);
    assert.equal(rats(e).length, 2);
    const duo = face([10, 20], [12, 20]);
    manche(duo, 2);
    assert.equal(rats(duo).length, 1);
    duo.boss!.phase = 2;
    manche(duo, 3);
    assert.equal(rats(duo).length, 3);
  });
  test('presque à terre, il ne se fait plus tomber tout seul', () => {
    const e = face([10, 20]), roi = C(e, ROI);
    memoire(e).joues = [];
    e.boss!.phase = 2;
    roi.victuailles = 10;
    manche(e, 2);
    assert.equal(roi.victuailles, 10);
  });
});

describe('les sacs de Blé', () => {
  test('un Rat-bais mord, prend un sac et recule ; à son tour suivant, il le met dans la joue du roi', () => {
    const e = face([10, 13]);
    memoire(e).joues = [];
    const evs = tourDesMonstres(e), rat = rats(e)[0]!;
    assert.equal(effets(evs, 'sac-vole').length, 1);
    assert.deepEqual(memoire(e).porteurs, { [rat.id]: 'a' });
    assert.ok(!eq(rat.case, [10, 12]) && rat.taille > 0.6);
    assert.deepEqual([memoire(e).joues, memoire(e).bleVole], [[], {}], 'en route, rien n\'est encore perdu');
    const suite = tourDesMonstres(e);
    assert.ok(effets(suite, 'sac-en-joue').length >= 1);
    assert.ok(memoire(e).joues.includes('a'));
    assert.ok(memoire(e).sac > 1 && memoire(e).bleVole.a === memoire(e).sac * memoire(e).joues.length);
  });
  test('rattrapé en route, il rend le sac, et l\'artisan gagne 2 CM', () => {
    const e = face([10, 13]);
    memoire(e).joues = [];
    tourDesMonstres(e);
    const cm = C(e, 'a').cm, evs = tuer(e, rats(e)[0]!.id);
    assert.equal(effets(evs, 'sac-rendu').length, 1);
    assert.equal(C(e, 'a').cm, cm - 1 + 2);
    assert.deepEqual([memoire(e).porteurs, memoire(e).joues], [{}, []]);
  });
  test('un Rat-bais sans sac ne rapporte rien', () => {
    const e = face([10, 20]);
    manche(e, 2);
    const cm = C(e, 'a').cm;
    tuer(e, rats(e)[0]!.id);
    assert.equal(C(e, 'a').cm, cm - 1);
  });
  test('il grignote 1 % de Victuailles par sac au début de son tour ; les joues vides, rien', () => {
    const soin = (sacs: number) => {
      const e = face([10, 20]), roi = C(e, ROI);
      memoire(e).joues = Array.from({ length: sacs }, () => '');
      roi.victuailles = Math.round(roi.victuaillesMax * 0.8);
      return de(manche(e, 2), 'soin').filter(x => x.cible === ROI).reduce((s, x) => s + x.valeur, 0) / roi.victuaillesMax;
    };
    assert.ok(Math.abs(soin(3) - 0.03) < 0.001);
    assert.equal(soin(0), 0);
  });
});

describe('la claque', () => {
  test('de côté : 10 % de plus par sac comme l\'aperçu le dit, et il recrache tout ; ensuite, un coup ordinaire', () => {
    const e = face([15, 10]), roi = C(e, ROI);
    assert.equal(memoire(e).joues.length, 3, 'il commence avec trois sacs');
    const a = combat.apercuSort(e as never, 'a', 'coup', roi.case!), evs = L(e, 'a', 'coup', roi.case!), claque = de(evs, 'degats')[0]!;
    assert.ok(a.ok);
    assert.equal(claque.valeur, a.cibles[0]!.degats!.max);
    assert.equal(clair(claque.raison!), 'En pleine joue');
    assert.equal(effets(evs, 'recrache').length, 1);
    assert.equal(memoire(e).joues.length, 0);
    assert.deepEqual(de(evs, 'retrait').map(x => [x.cible, x.quoi, x.n]), [[ROI, 'cm', 2]]);
    const simple = de(L(e, 'a', 'coup', roi.case!), 'degats')[0]!;
    assert.equal(simple.raison, undefined);
    assert.ok(Math.abs(claque.valeur / simple.valeur - 1.3) < 0.03);
  });
  test('de face ou de dos, les joues restent pleines', () => {
    for (const c of [[10, 15], [10, 5]] as Case[]) {
      const e = face(c), evs = L(e, 'a', 'coup', [10, 10]);
      assert.equal(de(evs, 'degats')[0]!.raison, undefined);
      assert.equal(memoire(e).joues.length, 3);
    }
  });
});

describe('la Rat-fle', () => {
  /** Cinq rats debout, et l'annonce qui vient d'arriver. */
  const cinq = (): Etat => {
    const e = face([10, 20], [12, 20]);
    memoire(e).joues = [];
    manche(e, 6);
    assert.equal(rats(e).length, 5);
    assert.equal(annonce(e)?.tour, 7);
    return e;
  };
  test('annoncée à cinq rats ; une manche plus tard, elle frappe, vole deux sacs à chacun, soigne le roi, et les rats rentrent', () => {
    const e = cinq(), roi = C(e, ROI);
    assert.match(clair(e.boss!.consigne), /Fais tomber 1 Rat-bais/);
    roi.victuailles = Math.round(roi.victuaillesMax * 0.6);
    const avant = roi.victuailles, evs = manche(e, 7);
    assert.equal(effets(evs, 'rat-fle').length, 1);
    assert.equal(effets(evs, 'prix-casse').length, 0, 'une Rat-fle annoncée, il n\'appelle plus personne');
    assert.deepEqual(de(evs, 'degats').map(x => [x.cible, clair(x.raison!)]), [['a', 'Rat-fle'], ['b', 'Rat-fle']]);
    assert.ok(Math.abs((roi.victuailles - avant) / roi.victuaillesMax - 0.25) < 0.001);
    assert.deepEqual(memoire(e).joues, ['a', 'b', 'a', 'b']);
    assert.equal(rats(e).length, 0);
    assert.equal(memoire(e).defis['sans-rafle'], false);
  });
  test('un seul rat de moins, et elle est annulée', () => {
    const e = cinq();
    jusqua(e, 'a');
    tuer(e, rats(e)[0]!.id);
    assert.match(clair(e.boss!.consigne), /annulée/);
    const evs = manche(e, 7);
    assert.deepEqual([effets(evs, 'rat-fle').length, effets(evs, 'rat-fle-ratee').length], [0, 1]);
    assert.deepEqual([memoire(e).defis['sans-rafle'], annonce(e), rats(e).length], [true, undefined, 4]);
  });
});

describe('le trône et les défis', () => {
  test('sur le trône, il ne marche pas ; à la moitié, il reprend trois sacs, descend et court', () => {
    const e = face([10, 20]), roi = C(e, ROI);
    memoire(e).joues = [];
    tourDesMonstres(e);
    assert.ok(eq(roi.case, [10, 10]));
    roi.victuailles = Math.floor(roi.victuaillesMax / 2) + 1;
    assert.ok(de(L(e, 'a', 'coup', roi.case!), 'boss-phase').some(x => x.phase === 2));
    assert.equal(memoire(e).joues.length, 3);
    tourDesMonstres(e);
    assert.ok(!eq(roi.case, [10, 10]));
  });
  test('« Deux, ça va » : tenu à deux rats, raté au troisième', () => {
    const e = face([10, 20]);
    manche(e, 3);
    assert.deepEqual([rats(e).length, memoire(e).defis['jamais-trois']], [2, true]);
    manche(e, 4);
    assert.deepEqual([rats(e).length, memoire(e).defis['jamais-trois']], [3, false]);
  });
  test('« Jusqu\'au dernier grain » : le dernier coup sur la joue compte ; de face, le Blé gardé manque à l\'Addition', () => {
    const finir = (c: Case) => {
      const e = face(c);
      e.boss!.phase = 2;
      memoire(e).joues = ['a', 'a'];
      memoire(e).bleVole = { a: 2 * memoire(e).sac };
      C(e, ROI).victuailles = 1;
      L(e, 'a', 'coup', [10, 10]);
      assert.equal(e.resultat!.vainqueur, 'artisans');
      return { joues: memoire(e).defis['joues-vides'], ble: e.resultat!.addition.ble.a!, sac: memoire(e).sac };
    };
    const cote = finir([15, 10]), devant = finir([10, 15]);
    assert.deepEqual([cote.joues, devant.joues], [true, false]);
    assert.equal(cote.ble - devant.ble, 2 * cote.sac);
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

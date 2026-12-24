// Le Haut-Chant : le tube et les oreilles bouchées, les haut-parleurs cassés ou retournés, l'aphonie, la marée de levain, et des combats entiers.
import assert from 'node:assert/strict';
import { beforeAll, describe, test } from 'vitest';
import { combat, combatPlus } from '../../src/combat';
import type { Etat } from '../../src/combat/interne';
import type { Case } from '../../src/types/commun';
import type { BossDef } from '../../src/types/contenu';
import { combatDeBoss, toutInstaller } from './brigade';
import { actif, C, clair, D, de, eq, grille, jouer, jusqua, L, mk, ok, passer, raison, Sp, verifierEtat } from './fiches';

let FICHE: BossDef;
beforeAll(() => { FICHE = toutInstaller().boss.get('haut-chant')!; });

interface Memoire { places: Case[]; basses: Case[]; noyees: Case[]; cornets: { id: string; place: number; tourne: boolean }[]; bouches: string[]; retour: number; defis: Record<string, boolean> }
const memoire = (e: Etat) => e.boss!.memoire as unknown as Memoire;
const CHANT = 'haut-chant', PLACES: Case[] = [[4, 10], [9, 10], [14, 10]], loin = { min: 0, max: 40, modifiable: false };
/** Un clocher sans sort ni Pas au nord, trois haut-parleurs alignés, et des artisans solides qui jouent avant lui. */
const face = (...cases: Case[]): Etat => {
  const g = combat.groupeBoss({ ...FICHE, sorts: [], gardes: [], pas: 0 } as BossDef, 1);
  g[0]!.case = [9, 3];
  const e = mk({
    lignes: grille(19, 19), departsA: cases, graine: 4, boss: CHANT, prets: g,
    artisans: cases.map((c, i) => ({
      id: 'abcd'[i]!, niveau: 152, case: c, equipement: { victuailles: 9000, ouverture: 900 - 100 * i }, sorts: [
        Sp({ id: 'coup', cm: 1, rayon: loin, element: 'E', effets: [D(100, 'E')] }), Sp({ id: 'masse', cm: 1, rayon: loin, element: 'E', effets: [D(90000, 'E')] }),
        Sp({ id: 'souffle', cm: 1, rayon: loin, element: 'S', effets: [D(90000, 'S')] })
      ]
    }))
  });
  // Les places sont tirées au sort : on les range pour l'essai.
  const m = memoire(e);
  m.places = PLACES.map(c => [...c] as Case);
  for (const k of m.cornets) C(e, k.id).case = [...PLACES[k.place]!] as Case;
  m.basses = PLACES.flatMap(p => [[p[0], p[1] - 1], [p[0] - 1, p[1]], [p[0] + 1, p[1]], [p[0], p[1] + 1]] as Case[]);
  return e;
};
const manche = (e: Etat, n: number) => { const evs = []; while (e.manche < n && e.phase === 'combat') evs.push(...passer(e)); return evs; };
const cornet = (e: Etat, place: number) => memoire(e).cornets.find(k => k.place === place)!;
const annonce = (e: Etat, id: string) => e.boss!.annonces.find(a => a.id === id);
const agir = (e: Etat, id: string, quoi: string) => ok(combat.actionBoss(e as never, id, quoi));
const tubes = (evs: ReturnType<typeof passer>) => de(evs, 'degats').filter(d => clair(d.raison ?? '') === 'Le tube en pleine figure').map(d => d.cible);
const aphone = (e: Etat) => C(e, CHANT).etats.some(x => x.etat === 'silence');

describe('le tube', () => {
  test('annoncé à la manche 2, chanté à la 3 : deux pas vers le haut-parleur le plus proche, et mal à qui finit à côté', () => {
    const e = face([9, 13], [9, 16]);
    assert.equal(annonce(e, 'tube'), undefined);
    manche(e, 2);
    const a = annonce(e, 'tube')!;
    assert.equal(a.tour, 3);
    assert.ok(a.cases.some(c => eq(c, [9, 13])) && !a.cases.some(c => eq(c, [9, 16])));
    const evs = manche(e, 3);
    assert.deepEqual([C(e, 'a').case, C(e, 'b').case], [[9, 11], [9, 14]]);
    assert.deepEqual(tubes(evs), ['a']);
  });
  test('oreilles bouchées pour 1 CM : ni pas, ni mal, pour un seul tube ; le défi est perdu', () => {
    const e = face([9, 13]);
    assert.ok(!combatPlus.actionsDuBoss(e as never, 'a').some(x => x.id === 'boucher'), 'pas de bouton sans annonce');
    manche(e, 2);
    const cm = C(e, 'a').cm;
    assert.equal(memoire(e).defis['sans-boucher'], true);
    agir(e, 'a', 'boucher');
    assert.equal(cm - C(e, 'a').cm, 1);
    assert.equal(memoire(e).defis['sans-boucher'], false);
    assert.equal(combat.actionBoss(e as never, 'a', 'boucher').ok, false);
    assert.deepEqual(tubes(manche(e, 3)), []);
    assert.deepEqual(C(e, 'a').case, [9, 13]);
    manche(e, 4);
    assert.deepEqual(tubes(manche(e, 5)), ['a']);
  });
  test('Enraciné, on ne marche pas ; en phase 2, on fait trois pas', () => {
    const e = face([9, 13]);
    manche(e, 2);
    C(e, 'a').etats.push({ etat: 'enracine', tours: 5, couches: 1, source: 'x' } as never);
    assert.deepEqual(tubes(manche(e, 3)), []);
    assert.deepEqual(C(e, 'a').case, [9, 13]);
    const f = face([9, 14]);
    manche(f, 2);
    f.boss!.phase = 2;
    assert.deepEqual(tubes(manche(f, 3)), ['a']);
  });
});

describe('les haut-parleurs', () => {
  test('retourné pour 2 CM : il n\'attire plus, et au tube suivant le clocher encaisse, avance et le haut-parleur grille', () => {
    const e = face([9, 11]), b = C(e, CHANT);
    manche(e, 2);
    const cm = C(e, 'a').cm, id = cornet(e, 1).id;
    agir(e, 'a', 'retourner');
    assert.equal(cm - C(e, 'a').cm, 2);
    assert.ok(!annonce(e, 'tube')!.cases.some(c => eq(c, [9, 11])), 'sa zone s\'éteint');
    assert.match(raison(combat.actionBoss(e as never, 'a', 'retourner')), /côté d'un haut-parleur/);
    const evs = manche(e, 3), l = de(evs, 'degats').filter(d => d.cible === CHANT);
    assert.deepEqual(tubes(evs), []);
    assert.equal(l.length, 1);
    assert.ok(l[0]!.perdu >= b.victuaillesMax * 0.04 && l[0]!.perdu <= b.victuaillesMax * 0.07, l[0]!.perdu + ' sur ' + b.victuaillesMax);
    assert.ok(eq(b.case, [9, 5]), 'il marche vers sa réclame');
    assert.ok(!C(e, id).vivant);
    assert.equal(memoire(e).cornets.length, 2);
  });
  test('un sort Soufflé le retourne de loin sans l\'abîmer, comme l\'aperçu le dit ; un autre élément le casse', () => {
    const e = face([9, 16]), k = cornet(e, 0), c = C(e, k.id), pleines = c.victuailles;
    const a = combat.apercuSort(e as never, 'a', 'souffle', [4, 10]);
    assert.ok(a.ok);
    assert.equal(a.cibles.find(x => x.id === k.id)?.degats?.max ?? 0, 0);
    assert.equal(k.tourne, false, 'l\'aperçu ne touche à rien');
    L(e, 'a', 'souffle', [4, 10]);
    assert.deepEqual([cornet(e, 0).tourne, c.victuailles], [true, pleines]);
    L(e, 'a', 'masse', [14, 10]);
    assert.equal(memoire(e).cornets.length, 2);
  });
  test('tous cassés avant l\'échéance : plus de tube, il est aphone, encaisse 30 % de plus, puis en revisse trois', () => {
    const e = face([9, 13]), coup = () => de(L(e, 'a', 'coup', C(e, CHANT).case!), 'degats')[0]!;
    manche(e, 2);
    const avant = coup();
    for (const p of PLACES) L(e, 'a', 'masse', p);
    assert.equal(annonce(e, 'tube'), undefined);
    assert.ok(aphone(e));
    assert.equal(memoire(e).defis['trois-cornets'], true);
    const a = combat.apercuSort(e as never, 'a', 'coup', C(e, CHANT).case!), apres = coup();
    assert.ok(a.ok);
    assert.equal(a.cibles[0]!.degats!.max, apres.valeur);
    assert.equal(clair(apres.raison!), 'Aphone');
    assert.ok(Math.abs(apres.valeur / avant.valeur - 1.3) < 0.03);
    assert.deepEqual(tubes(manche(e, 3)), []);
    assert.ok(aphone(e));
    manche(e, 4);
    assert.equal(aphone(e), false);
    assert.equal(memoire(e).cornets.length, 3);
    assert.ok(annonce(e, 'tube'));
    verifierEtat(e);
  });
  test('« Coupez le son ! » : cassés sur deux manches, raté ; retournés tous les trois, ils grillent ensemble', () => {
    const e = face([9, 16]);
    L(e, 'a', 'masse', PLACES[0]!);
    manche(e, 2);
    for (const p of PLACES.slice(1)) L(e, 'a', 'masse', p);
    assert.ok(aphone(e));
    assert.equal(memoire(e).defis['trois-cornets'], false);
    const f = face([9, 16]);
    manche(f, 2);
    for (const p of PLACES) L(f, 'a', 'souffle', p);
    manche(f, 3);
    assert.equal(memoire(f).defis['trois-cornets'], true);
    assert.ok(aphone(f));
  });
  test('à la moitié de ses Victuailles, il revisse ceux qui manquent', () => {
    const e = face([9, 16]), b = C(e, CHANT);
    L(e, 'a', 'masse', PLACES[0]!);
    b.victuailles = Math.floor(b.victuaillesMax / 2) + 1;
    assert.ok(de(L(e, 'a', 'coup', b.case!), 'boss-phase').some(x => x.phase === 2));
    assert.equal(memoire(e).cornets.length, 3);
  });
});

describe('la marée de levain', () => {
  test('annoncée à la manche 3, elle noie les cases basses à la 4 et redescend à la 5 ; au sec, rien', () => {
    const e = face([9, 11], [9, 16]);
    manche(e, 3);
    const a = annonce(e, 'maree')!;
    assert.deepEqual([a.type, a.tour, a.cases.length], ['danger', 4, 12]);
    // Au nord du haut-parleur : la case du sud, elle, reste au sec (la salle n'est jamais coupée).
    C(e, 'a').case = [9, 9];
    C(e, 'b').case = [9, 16];
    const evs = manche(e, 4), d = de(evs, 'degats').filter(x => clair(x.raison ?? '') === 'Noyé dans le levain');
    assert.deepEqual(d.map(x => x.cible), ['a']);
    assert.equal(memoire(e).defis['au-sec'], false);
    assert.ok(memoire(e).noyees.length >= 9);
    verifierEtat(e);
    manche(e, 5);
    assert.equal(memoire(e).noyees.length, 0);
    assert.ok(e.carte.lignes.every(l => !l.includes('~')));
  });
  test('parti à temps : le défi tient', () => {
    const e = face([9, 16]);
    manche(e, 3);
    C(e, 'a').case = [9, 17];
    manche(e, 4);
    assert.equal(memoire(e).defis['au-sec'], true);
  });
});

describe('des combats entiers', () => {
  test('l\'ordinateur retourne le haut-parleur d\'à côté, ou se bouche les oreilles', () => {
    const e = face([9, 11]);
    C(e, 'a').controle = 'ia';
    manche(e, 2);
    const evs = ok(combat.iaJoue(e as never, 'a'));
    assert.ok(de(evs, 'boss-effet').some(x => x.effet === 'vent-retourne'));
    const f = face([9, 13]);
    C(f, 'a').controle = 'ia';
    C(f, 'a').sorts = [];
    C(f, 'a').etats.push({ etat: 'enracine', tours: 5, couches: 1, source: 'x' } as never);
    manche(f, 2);
    assert.ok(de(ok(combat.iaJoue(f as never, 'a')), 'boss-effet').some(x => x.effet === 'oreilles'));
  });
  test('le clocher tombe : ses haut-parleurs s\'en vont avec lui', () => {
    const e = face([9, 16]);
    jusqua(e, 'a');
    C(e, CHANT).victuailles = 1;
    assert.equal(de(L(e, 'a', 'coup', C(e, CHANT).case!), 'fin')[0]!.vainqueur, 'artisans');
    assert.ok(e.combattants.filter(c => c.monstre === 'cornet-a-reclame').every(c => !c.vivant));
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

// Le Nozfératu : les volets et la lumière qu'il ne franchit pas, les invendus, le carton surprise, et des combats entiers de 1 à 4 artisans.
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
beforeAll(() => { FICHE = toutInstaller().boss.get('nozferatu')!; });

interface Volet { cordon: Case; ligne: Case[]; objet: string; ouvert: boolean; deja: boolean }
interface Memoire { volets: Volet[]; retours: unknown[]; invendus: string[]; carton: string; sac: string[]; enferme: number; repos: number; defis: Record<string, boolean> }
const memoire = (e: Etat) => e.boss!.memoire as unknown as Memoire;
const NOZ = 'nozferatu', GARDE = 'citrouille-garou';
const rang = (y: number): Case[] => Array.from({ length: 18 }, (_, x) => [x, y]), colonne = (x: number): Case[] => Array.from({ length: 18 }, (_, y) => [x, y]);
const loin = { min: 0, max: 40, modifiable: false };
/** Un vampire à jeun (sans sort) en [8, 5], un artisan solide en [8, 13], et un seul volet : le rang 9, cordon en [8, 9]. */
const face = (o: { garde?: Case; sorts?: BossDef['sorts']; pas?: number; coup?: number } = {}): Etat => {
  const g = combat.groupeBoss({ ...FICHE, sorts: o.sorts ?? [], pas: o.pas ?? FICHE.pas, gardes: o.garde ? FICHE.gardes : [] } as BossDef, 1);
  g[0]!.case = [8, 5];
  if (o.garde) g[1]!.case = o.garde;
  const e = mk({
    lignes: grille(18, 18), departsA: [[8, 13]], graine: 1, boss: NOZ, prets: g,
    artisans: [{
      id: 'a', niveau: 61, case: [8, 13], equipement: { victuailles: 9000, ouverture: 900 }, sorts: [
        Sp({ id: 'coup', cm: 1, rayon: loin, element: 'T', effets: [D(o.coup ?? 100, 'T')] }), Sp({ id: 'eclair', cm: 1, rayon: loin, element: 'C', effets: [D(o.coup ?? 100, 'C')] }),
        Sp({ id: 'pousse', cm: 1, rayon: loin, effets: [{ type: 'pousse', cases: 1 }] as never })
      ]
    }]
  });
  // Le garde ne bouge pas de sa case.
  for (const c of e.combattants) if (c.monstre === GARDE) { c.pasBase = 0; c.sorts = []; }
  const m = memoire(e);
  m.volets.forEach((v, i) => { v.ligne = i ? [] : rang(9); v.cordon = i ? [17, 17] : [8, 9]; });
  return e;
};
const manche = (e: Etat, n: number) => { const evs = []; while (e.manche < n && e.phase === 'combat') evs.push(...passer(e)); return evs; };
/** L'artisan va au cordon et le tire. */
const tirer = (e: Etat, ou: Case = [8, 10]) => { C(e, 'a').case = ou; jusqua(e, 'a'); return ok(combat.actionBoss(e as never, 'a', 'volet')); };
const invendus = (e: Etat) => e.combattants.filter(c => c.vivant && clair(c.nom).startsWith('Invendu'));

describe('les volets', () => {
  test('quatre cordons, deux lignes dans chaque sens, d\'un mur à l\'autre et bien séparées', () => {
    const e = combatDeBoss(FICHE, 1, { graine: 3 }), { volets } = memoire(e);
    assert.equal(volets.length, 4);
    volets.forEach((v, i) => {
      assert.ok(v.ligne.some(c => eq(c, v.cordon)) && v.ligne.length >= 6);
      assert.ok(v.ligne.every(c => c[i % 2 ? 0 : 1] === v.cordon[i % 2 ? 0 : 1]));
      assert.equal(e.carte.lignes[v.cordon[1]]![v.cordon[0]], '.');
    });
    assert.ok(Math.abs(volets[0]!.cordon[1] - volets[2]!.cordon[1]) >= 3 && Math.abs(volets[1]!.cordon[0] - volets[3]!.cordon[0]) >= 3);
    assert.equal(e.sol.filter(o => o.aspect === 'cordon-de-volet').length, 4);
    assert.ok(e.sol.filter(o => o.aspect === 'volet-ferme').every(o => o.texte && o.cases.length > 1));
  });
  test('le bouton : gris loin du cordon, 2 CM à côté, puis le soleil est au sol', () => {
    const e = face();
    jusqua(e, 'a');
    const [loinDuCordon] = combatPlus.actionsDuBoss(e as never, 'a');
    assert.equal(loinDuCordon!.disponible, false);
    assert.ok(loinDuCordon!.raison);
    const cm = C(e, 'a').cm;
    tirer(e);
    assert.equal(C(e, 'a').cm, cm - 2);
    assert.equal(e.sol.find(o => o.aspect === 'rayon-de-soleil')!.cases.length, 18);
    assert.equal(e.boss!.jauges.find(j => j.id === 'volets')!.valeur, 1);
  });
  test('il ne franchit jamais la lumière ; sans volet ouvert, il vient au contact', () => {
    const libre = face();
    manche(libre, 3);
    assert.equal(distance(C(libre, NOZ).case!, C(libre, 'a').case!), 1);
    const e = face();
    tirer(e);
    C(e, 'a').case = [8, 13];
    passer(e); passer(e);
    assert.ok(C(e, NOZ).case![1] < 9, 'il est en ' + C(e, NOZ).case);
  });
  test('enfermé deux tours de suite, il referme le volet et repart en chasse', () => {
    const e = face();
    tirer(e);
    C(e, 'a').case = [8, 14];
    jusqua(e, NOZ);
    assert.equal(memoire(e).enferme, 1);
    passer(e); jusqua(e, NOZ);
    assert.equal(memoire(e).volets[0]!.ouvert, false);
    manche(e, 5);
    assert.equal(distance(C(e, NOZ).case!, C(e, 'a').case!), 1);
  });
  test('ouvert pile sur lui : 6 % de moins et un tour perdu, mais pas deux fois de suite', () => {
    const e = face(), noz = C(e, NOZ);
    noz.case = [4, 9];
    const avant = noz.victuailles, evs = tirer(e);
    assert.equal(clair(de(evs, 'degats')[0]!.raison!), 'Ébloui');
    assert.ok(avant - noz.victuailles >= Math.round(noz.victuaillesMax * 0.06));
    assert.ok(noz.etats.some(x => x.etat === 'etourdi'));
    const v = memoire(e).volets[0]!, reste = noz.victuailles;
    v.ouvert = false;
    ok(combat.actionBoss(e as never, 'a', 'volet'));
    assert.equal(noz.victuailles, reste);
  });
  test('quand il est sur la ligne d\'un volet fermé, les cases du cordon s\'affichent', () => {
    const e = face({ pas: 0 });
    C(e, NOZ).case = [4, 9];
    C(e, 'a').case = [8, 11];
    manche(e, 2);
    const a = e.boss!.annonces.find(x => x.id === 'cordon')!;
    assert.equal(a.type, 'sur');
    assert.ok(a.cases.some(c => eq(c, [8, 9])) && a.cases.some(c => eq(c, [8, 10])));
  });
  test('poussé dans la lumière, il est ébloui aussi', () => {
    const e = face(), noz = C(e, NOZ);
    tirer(e, [7, 9]);
    noz.case = [8, 10];
    C(e, 'a').case = [8, 12];
    const evs = L(e, 'a', 'pousse', [8, 10]);
    assert.ok(eq(noz.case, [8, 9]));
    assert.ok(de(evs, 'degats').some(d => clair(d.raison ?? '') === 'Ébloui'));
  });
  test('au soleil +50 %, un sort Éclair aussi, sans cumul ; l\'aperçu dit la même chose', () => {
    const e = face(), noz = C(e, NOZ);
    const frapper = (sort: string) => {
      const a = combat.apercuSort(e as never, 'a', sort, noz.case!);
      assert.ok(a.ok);
      const fait = de(L(e, 'a', sort, noz.case!), 'degats')[0]!;
      assert.equal(fait.valeur, a.cibles.find(c => c.id === NOZ)!.degats!.max);
      return fait;
    };
    tirer(e);
    const ombre = frapper('coup'), eclair = frapper('eclair');
    noz.case = [12, 9];
    const soleil = frapper('coup'), deux = frapper('eclair');
    assert.equal(ombre.raison, undefined);
    assert.equal(soleil.valeur, Math.floor(ombre.valeur * 1.5));
    assert.equal(clair(soleil.raison!), 'En plein soleil');
    assert.equal(clair(eclair.raison!), 'Quel éclair !');
    assert.equal(deux.valeur, eclair.valeur);
  });
  test('à la moitié de ses Victuailles, il claque tous les volets', () => {
    const e = face(), noz = C(e, NOZ);
    tirer(e);
    noz.victuailles = Math.floor(noz.victuaillesMax / 2) + 1;
    const evs = L(e, 'a', 'coup', noz.case!);
    assert.equal(de(evs, 'boss-phase')[0]!.phase, 2);
    assert.equal(memoire(e).volets.some(v => v.ouvert), false);
    assert.equal(e.sol.some(o => o.aspect === 'rayon-de-soleil'), false);
  });
});

describe('le déstockage', () => {
  const battre = (e: Etat) => { const g = e.combattants.find(c => c.vivant && (c.monstre === GARDE))!; g.victuailles = 1; return L(e, 'a', 'coup', g.case!); };
  test('vaincu à l\'ombre, un monstre se relève une fois, avec moitié moins de Victuailles', () => {
    const e = face({ garde: [3, 4] }), max = e.combattants.find(c => c.monstre === GARDE)!.victuaillesMax;
    jusqua(e, 'a');
    battre(e);
    assert.ok(e.sol.some(o => o.aspect === 'etiquette-invendu' && eq(o.case, [3, 4])));
    manche(e, 2);
    const [i] = invendus(e);
    assert.ok(i && Math.abs(i.victuaillesMax - max / 2) <= max * 0.05, i?.victuaillesMax + ' pour ' + max);
    jusqua(e, 'a');
    battre(e);
    manche(e, 3);
    assert.equal(invendus(e).length, 0);
    assert.equal(memoire(e).retours.length, 0);
    verifierEtat(e);
  });
  test('au soleil, jamais ; un volet ouvert après coup suffit', () => {
    const e = face({ garde: [3, 9] });
    tirer(e);
    battre(e);
    assert.equal(memoire(e).retours.length, 0);
    const f = face({ garde: [3, 9] });
    jusqua(f, 'a');
    battre(f);
    assert.equal(memoire(f).retours.length, 1);
    tirer(f);
    manche(f, 2);
    assert.equal(invendus(f).length, 0);
  });
});

describe('le carton surprise', () => {
  /** Un carton est là, avec ce contenu ; l'artisan l'ouvre, ou personne. */
  const ouvrirAvec = (contenu: string, artisan: boolean) => {
    const e = face();
    manche(e, 2);
    const carton = C(e, memoire(e).carton), a = C(e, 'a');
    assert.ok(distance(carton.case!, a.case!) <= 3);
    memoire(e).sac = [contenu];
    a.victuailles -= 2000;
    C(e, NOZ).victuailles -= 300;
    const avant = [a.victuailles, C(e, NOZ).victuailles];
    jusqua(e, 'a');
    carton.victuailles = 1;
    if (artisan) L(e, 'a', 'coup', carton.case!); else manche(e, 3);
    assert.equal(debout(e, carton.id), false);
    return { e, a: a.victuailles - avant[0]!, noz: C(e, NOZ).victuailles - avant[1]! };
  };
  const debout = (e: Etat, id: string) => e.combattants.some(c => c.id === id && c.vivant);
  test('ce qu\'il y a dedans est pour celui qui l\'ouvre', () => {
    for (const artisan of [true, false]) {
      const biscuit = ouvrirAvec('zombiscuit', artisan).e.combattants.find(c => c.monstre === 'zombiscuit')!;
      assert.equal(biscuit.camp, artisan ? 'artisans' : 'monstres');
      const pain = ouvrirAvec('pain', artisan);
      assert.equal(pain.a > 0, artisan);
      assert.equal(pain.noz > 0, !artisan);
      const piment = ouvrirAvec('piment', artisan).e, pique = (id: string) => C(piment, id).bonus.some(b => b.carac === 'degatsPct' && b.valeur > 0);
      assert.deepEqual([pique('a'), pique(NOZ)], [artisan, !artisan]);
      assert.ok(ouvrirAvec('ail', artisan).noz < 0, 'l\'ail lui pique le nez dans les deux cas');
    }
  });
});

describe('les défis', () => {
  test('« Au grand jour » : chaque volet ouvert au moins une fois', () => {
    const e = face();
    memoire(e).volets.forEach((v, i) => { v.cordon = [8 + i, 9]; v.ligne = i % 2 ? colonne(8 + i) : rang(9 + i); });
    for (let i = 0; i < 4; i++) { assert.equal(memoire(e).defis['au-grand-jour'], false); tirer(e, [8 + i, 9]); passer(e); }
    assert.equal(memoire(e).defis['au-grand-jour'], true);
  });
  test('« Liquidation totale » : raté tant qu\'un invendu est debout ; ils s\'écroulent avec lui', () => {
    for (const reste of [true, false]) {
      const e = face({ garde: [3, 4] }), noz = C(e, NOZ);
      jusqua(e, 'a');
      const g = e.combattants.find(c => c.monstre === GARDE)!;
      g.victuailles = 1;
      L(e, 'a', 'coup', g.case!);
      manche(e, 2);
      jusqua(e, 'a');
      if (!reste) { const [i] = invendus(e); i!.victuailles = 1; L(e, 'a', 'coup', i!.case!); }
      noz.victuailles = 1;
      const evs = L(e, 'a', 'coup', noz.case!);
      assert.equal(memoire(e).defis['liquidation-totale'], !reste);
      assert.equal(de(evs, 'fin')[0]!.vainqueur, 'artisans');
    }
  });
});

describe('des combats entiers', () => {
  for (const n of [1, 2, 3, 4]) test(n + (n > 1 ? ' artisans' : ' artisan') + ' : l\'IA finit le combat, sans avertissement ni état incohérent', () => {
    for (let g = 1; g <= 6; g++) {
      const e = combatDeBoss(FICHE, n, { graine: g });
      jouer(e, { surveiller: x => {
        verifierEtat(x, n + ' artisans, graine ' + g + ', manche ' + x.manche);
        const noz = x.combattants.find(c => c.id === NOZ)!, eclaire = memoire(x).volets.some(v => v.ouvert && v.ligne.some(c => eq(c, noz.case)));
        assert.ok(!eclaire || actif(x)?.id !== 'a', 'au soleil sans y avoir été mis');
      } });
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

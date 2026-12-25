// Le portemanteau : garder une tenue entière, l'enfiler d'un toucher, et ne rien perdre en route.
import { beforeEach, describe, expect, it } from 'vitest';
import { systeme } from '../../src/systeme';
import { PATERES, portemanteauSur } from '../../src/systeme/portemanteau';
import type { Artisan, Compte } from '../../src/types/etat';
import { clair, creer, donner, entendu, messages, ok, preparer, refus } from './contenu';

let compte: Compte, a: Artisan;
const porte = (): Record<string, string> => Object.fromEntries(Object.entries(a.equipement).map(([p, o]) => [p, o!.ref])), uid = (ref: string): string => a.sac.find(o => o.ref === ref)!.uid;
const mettre = (...refs: string[]): void => { for (const r of refs) { if (!a.sac.some(o => o.ref === r)) donner(a, r); ok(systeme.equiper(a, uid(r))); } };
beforeEach(() => { compte = preparer(); a = creer(compte, { niveau: 30 }); a.equipement = {}; systeme.reprendrePoints(a); });

describe('le portemanteau', () => {
  it('a quatre patères vides au départ', () => {
    expect(systeme.portemanteau(a)).toEqual(Array.from({ length: PATERES }, () => ({ tenue: null, portee: false, manque: [] })));
    expect(clair(refus(systeme.enfiler(a, 0)))).toContain('vide'); refus(systeme.decrocher(a, 2)); refus(systeme.accrocher(a, 4)); refus(systeme.accrocher(a, 0.5));
  });

  it('remet les pièces, les points et les sorts, dans les deux sens', () => {
    const v = systeme.sortsConnus(a).find(s => s.declinaisonDebloquee)!.emplacement;
    mettre('toque-paille', 'bague-paille'); ok(systeme.placerPoint(a, 'T', 40)); ok(systeme.accrocher(a, 0));
    expect(systeme.portemanteau(a)[0]).toMatchObject({ portee: true, manque: [] });
    systeme.reprendrePoints(a); ok(systeme.placerPoint(a, 'F', 60)); ok(systeme.desequiper(a, 'toque')); mettre('anneau-sel', 'sabots-paille'); ok(systeme.choisirSort(a, v, 'declinaison'));
    expect(systeme.portemanteau(a)[0]!.portee).toBe(false);
    ok(systeme.accrocher(a, 1));
    const un = { toque: 'toque-paille', bague1: 'bague-paille' }, deux = { sabots: 'sabots-paille', bague1: 'bague-paille', bague2: 'anneau-sel' };
    expect(porte()).toEqual(deux);
    const sac = a.sac.length;
    expect(ok(systeme.enfiler(a, 0)).manque).toEqual([]);
    expect(porte()).toEqual(un); expect(a.capital.affinites).toMatchObject({ T: 40, F: 0 }); expect(systeme.sortsConnus(a).find(s => s.emplacement === v)!.choisi).toBe('base');
    expect(systeme.portemanteau(a).map(p => p.portee)).toEqual([true, false, false, false]);
    ok(systeme.enfiler(a, 1));
    expect(porte()).toEqual(deux); expect(a.capital.affinites).toMatchObject({ T: 0, F: 60 }); expect(systeme.sortsConnus(a).find(s => s.emplacement === v)!.choisi).toBe('declinaison');
    expect(a.sac.length, 'rien ne se perd ni ne se double').toBe(sac);
  });

  it('met la pièce qui demande des points gagnés avec la tenue, et la rend au sac quand on en change', () => {
    ok(systeme.accrocher(a, 1));
    ok(systeme.placerPoint(a, 'T', 45)); mettre('ceinture-exigeante'); ok(systeme.accrocher(a, 0));
    ok(systeme.enfiler(a, 1)); expect(porte()).toEqual({}); expect(a.sac.some(o => o.ref === 'ceinture-exigeante')).toBe(true);
    ok(systeme.enfiler(a, 0)); expect(porte()).toEqual({ ceinture: 'ceinture-exigeante' });
  });

  it('dit ce qui manque, et prend le même modèle si l\'exemplaire a changé', () => {
    mettre('toque-paille', 'bague-paille'); ok(systeme.accrocher(a, 0));
    ok(systeme.desequiper(a, 'toque')); ok(systeme.desequiper(a, 'bague1'));
    systeme.retirerObjet(a, uid('toque-paille'), 1); systeme.retirerObjet(a, uid('bague-paille'), 1); donner(a, 'bague-paille', 1, 'une autre');
    expect(systeme.portemanteau(a)[0]!.manque.map(clair)).toEqual([clair(systeme.objet('toque-paille').nom)]);
    expect(ok(systeme.enfiler(a, 0)).manque).toHaveLength(1);
    expect(porte()).toEqual({ bague1: 'bague-paille' });
    // Tout ce qui en reste est porté : on peut la garder telle quelle, ou vider la patère
    expect(systeme.portemanteau(a)[0]).toMatchObject({ portee: true, manque: [expect.any(String)] });
    ok(systeme.accrocher(a, 0)); expect(systeme.portemanteau(a)[0]).toMatchObject({ portee: true, manque: [] });
  });

  it('laisse à placer les points gagnés depuis', () => {
    ok(systeme.placerPoint(a, 'S', systeme.pointsPossibles(a, 'S'))); ok(systeme.accrocher(a, 0));
    const { reste } = systeme.caracteristiques(a).capital;
    systeme.gagnerXp(compte, a, systeme.xpNiveau(32) - a.xp); systeme.repartir(a);
    ok(systeme.enfiler(a, 0));
    expect(systeme.caracteristiques(a).capital.reste).toBe(reste + 10);
  });

  it('se dit toujours portée quand un sort s\'est appris depuis, quel que soit celui que l\'on préfère', () => {
    mettre('toque-paille'); ok(systeme.accrocher(a, 0));
    const v = systeme.sortsConnus(a).find(s => s.declinaisonDebloquee)!.emplacement; ok(systeme.choisirSort(a, v, 'declinaison'));
    delete a.portemanteau![0]!.sorts[v];
    expect(systeme.portemanteau(a)[0]!.portee).toBe(true);
  });

  it('sait quelles pièces y pendent, et se vide', () => {
    mettre('toque-paille'); ok(systeme.accrocher(a, 2)); const u = a.equipement.toque!.uid;
    expect(systeme.pateresDe(a, u)).toEqual([3]);
    ok(systeme.decrocher(a, 2)); expect(systeme.pateresDe(a, u)).toEqual([]); expect(a.portemanteau).toBeUndefined();
  });

  it('fait compter une pièce mise ainsi pour une quête', () => {
    mettre('toque-paille', 'sabots-paille', 'bague-paille'); ok(systeme.accrocher(a, 0)); ok(systeme.accrocher(a, 1));
    for (const p of ['toque', 'sabots', 'bague1'] as const) ok(systeme.desequiper(a, p));
    a.quetes['q-equiper'] = { etat: 'encours', etape: 'seule', compteurs: [0] };
    ok(systeme.enfiler(a, 0));
    expect(systeme.progression(a, 'q-equiper')?.complete ?? a.quetes['q-equiper']!.etat === 'faite').toBe(true);
  });

  it('traverse une sauvegarde, même abîmée', () => {
    mettre('toque-paille'); ok(systeme.placerPoint(a, 'T', 12)); ok(systeme.accrocher(a, 0));
    const relu = systeme.chargerCompte(JSON.parse(JSON.stringify(compte)))!.compte.artisans[0]!;
    expect(relu.portemanteau).toEqual(a.portemanteau);
    expect(portemanteauSur('rien')).toBeUndefined(); expect(portemanteauSur([null, 3])).toBeUndefined();
    const l = portemanteauSur([{ pieces: { toque: { uid: 'u', ref: 'toque-paille' }, genou: { uid: 'x', ref: 'y' }, tablier: 4 }, capital: { affinites: { F: -3, T: 'x', E: 5 } }, sorts: { 1: 'base', deux: 'base', 3: 'autre' }, barre: ['a', 7] }])!;
    expect(l).toEqual([{ pieces: { toque: { uid: 'u', ref: 'toque-paille' } }, capital: { affinites: { F: 0, E: 5, T: 0, S: 0, C: 0 }, victuailles: 0 }, sorts: { 1: 'base' }, barre: ['a', ''] }, null, null, null]);
  });

  it('n\'annonce rien d\'autre que ce qui revient au sac', () => {
    mettre('toque-paille'); ok(systeme.accrocher(a, 0)); ok(systeme.desequiper(a, 'toque')); entendu.message = [];
    ok(systeme.enfiler(a, 0)); expect(messages()).toEqual([]);
  });
});

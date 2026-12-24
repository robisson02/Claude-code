// Les tenues de métier : une par métier, qui aide dès qu'on l'a sur soi. Avec le vrai contenu.
import { join } from 'node:path';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { chargerDisque } from '../../outils/charge-disque';
import { DONNEES, lireJson, RACINE } from '../../outils/lib/json';
import { monterTenues } from '../../outils/monter-tenues';
import { D } from '../../src/donnees';
import { jeu } from '../../src/noyau/jeu';
import { systeme } from '../../src/systeme';
import { METIERS } from '../../src/systeme/constantes';
import type { MetierId } from '../../src/types/contenu';
import type { Artisan, Compte } from '../../src/types/etat';

const TOUS = Object.keys(METIERS) as MetierId[];
let compte: Compte, a: Artisan;
beforeAll(() => { chargerDisque(); jeu.sansSauvegarde(); });
beforeEach(() => {
  compte = systeme.nouveauCompte();
  jeu.installer(compte);
  systeme.creerArtisan(compte, { nom: 'Mie', classe: 'levainqueur', apparence: { sexe: 'f' } as Artisan['apparence'], niveau: 60 });
  a = compte.artisans[0]!;
  for (const m of TOUS) a.metiers[m] = { niveau: 60, xp: 0 };
});
const pieces = (m: MetierId): string[] => D.tout.panoplies.find(p => p.metier === m)!.pieces;
const donner = (ref: string, n = 1): void => { for (const o of systeme.creerObjets(ref, n, 'essai')) systeme.ajouterObjet(a, o); };
const ligne = () => D.tout.recoltes.find(r => r.metier === 'pecheur' && r.niveau === 1)!;

describe('les tenues de métier', () => {
  it('une par métier, à quatre pièces, que l\'on sait fabriquer', () => {
    for (const m of TOUS) {
      expect(D.tout.panoplies.filter(p => p.metier === m), m).toHaveLength(1);
      expect(pieces(m).map(id => D.objet(id).equipement!.emplacement).sort(), m).toEqual(['ceinture', 'sabots', 'tablier', 'toque']);
      for (const id of pieces(m)) expect(D.tout.recettes.filter(r => r.objet === id), id).toHaveLength(1);
    }
  });
  it('sont à jour avec leur fiche (npx tsx outils/monter-tenues.ts)', () => {
    const fait = monterTenues(lireJson(join(RACINE, 'docs', 'tenues-de-metier.json')), id => D.objet(id).prix);
    for (const [nom, l] of Object.entries(fait)) expect(JSON.parse(JSON.stringify(l)), nom).toEqual(lireJson(join(DONNEES, 'communs', 'tenues', `${nom}.json`)));
  });
  it('aident dès qu\'elles sont dans le sac, pièce par pièce, portées ou non', () => {
    const base = systeme.coupDoeil(a, ligne()), [p1, p2, p3, p4] = pieces('pecheur');
    expect(systeme.tenue(a, 'pecheur')).toMatchObject({ aSoi: [], xp: 0, double: 0 });
    donner(p1!, 2);
    expect(systeme.tenue(a, 'pecheur')).toMatchObject({ aSoi: [p1], xp: 5, double: 3 });
    expect(systeme.coupDoeil(a, ligne()) - base).toBeCloseTo(0.03);
    donner(p2!); donner(p3!); donner(p4!);
    expect(systeme.equiper(a, a.sac.find(o => o.ref === p2)!.uid).ok).toBe(true);
    expect(systeme.tenue(a, 'pecheur')).toMatchObject({ xp: 30, double: 20 });
    expect(systeme.coupDoeil(a, ligne()) - base).toBeCloseTo(0.2);
    expect(systeme.tenue(a, 'cueilleur')!.aSoi).toEqual([]);
  });
  it('à l\'établi : plus d\'XP, et le tour de main offre des fabrications', () => {
    const id = 'recette.ficelle-de-cuisine', r = D.recette(id);
    donner('avoine-folle', 9000); donner('sel-gris', 3000);
    const sans = systeme.fabriquer(compte, a, id, 500);
    expect(sans).toMatchObject({ ok: true, tours: 0 });
    expect(sans.objets![0]!.n).toBe(500 * r.quantite);
    for (const p of pieces('couturier')) donner(p);
    expect(systeme.xpFabrication(compte, a, r)).toBe(Math.round(systeme.xpRecette(r) * 1.3));
    const avec = systeme.fabriquer(compte, a, id, 500);
    expect(avec.tours).toBeGreaterThan(60);
    expect(avec.tours).toBeLessThan(140);
    expect(avec.objets![0]!.n).toBe((500 + avec.tours!) * r.quantite);
    expect(avec.xp).toBe(systeme.xpFabrication(compte, a, r) * 500);
  });
  it('une pièce au tour de main garde le meilleur de deux jets, sans sortir de sa fourchette', () => {
    const ref = pieces('pecheur')[0]!, r = D.tout.recettes.find(x => x.objet === ref)!, plages = D.objet(ref).equipement!.stats;
    for (const p of pieces('couturier')) donner(p);
    for (const i of r.ingredients) donner(i.objet, i.n * 200);
    const f = systeme.fabriquer(compte, a, r.id, 200), q = (l: typeof f.objets) => l!.reduce((s, o) => s + systeme.qualiteJet(o), 0) / l!.length;
    expect(f.objets).toHaveLength(200);
    expect(f.tours).toBeGreaterThan(20);
    expect(q(f.objets!.slice(0, f.tours))).toBeGreaterThan(q(f.objets!.slice(f.tours)) + 0.05);
    for (const o of f.objets!) for (const [k, v] of Object.entries(o.stats!)) { const [bas, haut] = plages[k as keyof typeof plages]!; expect(v).toBeGreaterThanOrEqual(bas); expect(v).toBeLessThanOrEqual(haut); }
  });
  it('un succès compte les tenues entières', () => {
    const ou = (id: string) => systeme.succes(compte).find(s => s.def.id === id)!;
    for (const p of pieces('bucheron').slice(0, 3)) donner(p);
    expect(ou('communs.tenues-1').progres).toBe(0);
    donner(pieces('bucheron')[3]!);
    expect(ou('communs.tenues-1')).toMatchObject({ progres: 1, total: 1 });
    expect(ou('communs.tenues-3')).toMatchObject({ progres: 1, total: 11 });
  });
});

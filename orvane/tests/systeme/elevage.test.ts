// L'élevage : les bêtes mangent des friandises, grandissent cinq fois et donnent un peu plus chaque fois. Avec le vrai contenu.
import { join } from 'node:path';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { chargerDisque } from '../../outils/charge-disque';
import { DONNEES, lireJson, RACINE } from '../../outils/lib/json';
import { monterElevage } from '../../outils/monter-elevage';
import { D } from '../../src/donnees';
import { bus } from '../../src/noyau/bus';
import { jeu } from '../../src/noyau/jeu';
import { systeme } from '../../src/systeme';
import { ELEVAGE } from '../../src/systeme/constantes';
import type { Artisan, Compte, InstanceObjet } from '../../src/types/etat';
import type { CaracObjet } from '../../src/types/contenu';

let compte: Compte, a: Artisan;
beforeAll(() => { chargerDisque(); jeu.sansSauvegarde(); });
beforeEach(() => {
  compte = systeme.nouveauCompte(); jeu.installer(compte);
  systeme.creerArtisan(compte, { nom: 'Mie', classe: 'levainqueur', apparence: { sexe: 'f' } as Artisan['apparence'], niveau: 200 });
  a = compte.artisans[0]!;
});
const donner = (ref: string, n = 1): InstanceObjet => { for (const o of systeme.creerObjets(ref, n, 'essai')) systeme.ajouterObjet(a, o); return a.sac.find(o => o.ref === ref)!; };
const betes = () => D.tout.objets.filter(o => o.equipement?.mascotte || o.equipement?.monture), plats = () => D.tout.objets.filter(o => o.repas);

describe('les friandises et les bêtes de l\'Éleveur', () => {
  it('sont à jour avec leur fiche (npx tsx outils/monter-elevage.ts)', () => {
    const fait = monterElevage(lireJson(join(RACINE, 'docs', 'elevage.json')), id => D.objet(id).prix);
    for (const [nom, l] of Object.entries(fait)) expect(JSON.parse(JSON.stringify(l)), nom).toEqual(lireJson(join(DONNEES, 'communs', 'elevage', `${nom}.json`)));
  });
  it('chaque bête du jeu a une friandise à son goût, qu\'on sait fabriquer à son niveau', () => {
    expect(betes().length).toBe(44);
    for (const b of betes()) {
      const bon = plats().filter(p => p.repas!.jusqua >= b.niveau).sort((x, y) => x.niveau - y.niveau)[0];
      expect(bon, b.id).toBeDefined(); expect(bon!.niveau, b.id).toBeLessThanOrEqual(b.niveau + 5);
      expect(D.tout.recettes.some(r => r.objet === bon!.id && r.metier === 'eleveur'), bon!.id).toBe(true);
    }
  });
  it('le métier s\'apprend du niveau 1 au niveau 192, sans trou de plus de vingt niveaux', () => {
    const l = D.tout.recettes.filter(r => r.metier === 'eleveur').map(r => r.niveau).sort((x, y) => x - y);
    expect(l[0]).toBe(1); expect(l.at(-1)).toBe(192);
    expect(Math.max(...l.slice(1).map((n, i) => n - l[i]!))).toBeLessThanOrEqual(20);
  });
});

describe('nourrir une bête', () => {
  it('compte ses repas, et la fait grandir aux bons moments', () => {
    const b = donner('chat-colat'), f = donner('croquette-monsieur', 30), tailles: number[] = [];
    const dit: string[] = [], fini = bus.sur('message', m => dit.push(m.texte));
    for (let i = 1; i <= 20; i++) { const r = systeme.nourrir(compte, a, b.uid, f.uid); expect(r).toMatchObject({ ok: true, mange: 1 }); if (r.grandi) tailles.push(i); }
    fini();
    expect(tailles).toEqual(ELEVAGE.repas); expect(b.repas).toBe(20); expect(systeme.compter(a, 'croquette-monsieur')).toBe(10);
    expect(dit.filter(x => x.includes('a grandi'))).toHaveLength(4); expect(dit.filter(x => x.includes('a fini de grandir'))).toHaveLength(1);
    expect(systeme.nourrir(compte, a, b.uid, f.uid)).toMatchObject({ ok: false }); expect(systeme.compter(a, 'croquette-monsieur')).toBe(10);
    expect(compte.compteurs['repas-donnes']).toBe(20); expect(compte.compteurs['betes-grandies']).toBe(1);
  });
  it('donne chaque fois un peu plus : 6 % de son jet, 30 % à la fin', () => {
    for (const { id } of betes()) {
      const b = donner(id), avant = { ...systeme.statsObjet(b) }, [c, v] = Object.entries(avant).sort((x, y) => y[1]! - x[1]!)[0] as [CaracObjet, number];
      let dernier = v;
      for (const n of ELEVAGE.repas) { b.repas = n; const x = systeme.statsObjet(b)[c]!; expect(x, id).toBeGreaterThanOrEqual(dernier); dernier = x; }
      expect(dernier, id).toBeGreaterThan(v); expect(Math.abs(dernier - v * 1.3), id).toBeLessThanOrEqual(1);
      for (const fixe of ['cm', 'pas', 'rayon', 'commis'] as const) expect(systeme.statsObjet(b)[fixe], id).toBe(avant[fixe]);
    }
  });
  it('n\'en prend jamais plus qu\'il n\'en faut', () => {
    const b = donner('poussin-sable'), f = donner('patee-maison', 50);
    expect(systeme.nourrir(compte, a, b.uid, f.uid, 999)).toMatchObject({ ok: true, mange: 20, grandi: true });
    expect(systeme.compter(a, 'patee-maison')).toBe(30);
  });
  it('refuse une friandise trop simple, une ressource quelconque, un objet qui n\'est pas une bête', () => {
    const b = donner('fennec-plus-ultra'), simple = donner('crouton-de-recompense', 3), avoine = donner('avoine-folle', 3), toque = donner('toque-d-apprenti');
    for (const [qui, quoi] of [[b, simple], [b, avoine], [toque, simple]] as const) { const r = systeme.nourrir(compte, a, qui.uid, quoi.uid); expect(r.ok).toBe(false); expect(r.raison).toBeTruthy(); }
    expect(systeme.compter(a, 'crouton-de-recompense')).toBe(3); expect(b.repas).toBeUndefined();
    expect(systeme.friandisesPour(a, b)).toEqual([]); expect(systeme.betesPour(a, 'crouton-de-recompense')).toEqual([]);
  });
  it('propose d\'abord la friandise la plus simple, et d\'abord la bête qu\'on porte', () => {
    donner('gueuleton-royal'); donner('croquette-monsieur'); donner('os-a-moelleux');
    const portee = donner('chat-colat'); expect(systeme.equiper(a, portee.uid).ok).toBe(true); donner('chaton-gateau');
    expect(systeme.friandisesPour(a, portee).map(o => o.ref)).toEqual(['croquette-monsieur', 'os-a-moelleux', 'gueuleton-royal']);
    expect(systeme.betesPour(a, 'croquette-monsieur').map(o => o.ref)).toEqual(['chat-colat', 'chaton-gateau']);
  });
  it('se voit tout de suite sur qui la porte, et des Victuailles pleines le restent', () => {
    const v = betes().find(o => o.equipement!.stats.victuailles)!, b = donner(v.id), f = donner('gueuleton-royal', 20);
    expect(systeme.equiper(a, b.uid).ok).toBe(true);
    const avant = systeme.caracteristiques(a).victuaillesMax; a.victuailles = avant;
    systeme.nourrir(compte, a, b.uid, f.uid, 20);
    expect(systeme.caracteristiques(a).victuaillesMax).toBeGreaterThan(avant); expect(a.victuailles).toBe(systeme.caracteristiques(a).victuaillesMax);
  });
  it('une bête bien nourrie vaut plus cher, et ses repas n\'encombrent pas l\'assaisonnement', () => {
    const b = donner('chat-colat'), prix = systeme.prixObjet(b); b.repas = 20;
    expect(systeme.prixObjet(b)).toBeGreaterThan(prix * 1.25);
    const sans = donner('chaton-gateau'), epice = D.tout.objets.find(o => o.epice?.carac === 'victuailles')!, e = donner(epice.id, 2);
    const chances = systeme.apercuAssaisonnement(a, sans.uid, e.uid); sans.repas = 20;
    expect(systeme.apercuAssaisonnement(a, sans.uid, e.uid)).toEqual(chances);
  });
});

describe('la sauvegarde', () => {
  it('garde les repas d\'une bête, et rejette ceux qui n\'ont pas de sens', () => {
    const b = donner('chat-colat'), t = donner('toque-d-apprenti'), trop = donner('souricotta'); b.repas = 7; t.repas = 7; trop.repas = 400;
    const { compte: c } = systeme.chargerCompte(JSON.parse(JSON.stringify(compte))), sac = c.artisans[0]!.sac;
    expect(sac.find(o => o.ref === 'chat-colat')!.repas).toBe(7);
    expect(sac.find(o => o.ref === 'toque-d-apprenti')!.repas).toBeUndefined();
    expect(sac.find(o => o.ref === 'souricotta')!.repas).toBe(20);
  });
});

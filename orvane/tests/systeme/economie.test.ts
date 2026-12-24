// Récolter, fabriquer, acheter, vendre : métiers, boutiques, Comptoir, garde-manger, Commande du jour.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { systeme } from '../../src/systeme';
import { D } from '../../src/donnees';
import { monde } from '../../src/monde';
import { gagnerXpMetier } from '../../src/systeme/metiers';
import type { Case } from '../../src/types/commun';
import type { Artisan, Compte } from '../../src/types/etat';
import { clair, creer, donner, entendu, messages, ok, preparer, refus } from './contenu';

let compte: Compte, a: Artisan;
beforeEach(() => { compte = preparer(); a = creer(compte, { niveau: 10 }); });
const JOURNEE = 1440;
const passer = (secondes: number) => { compte.monde.temps += secondes; };

describe('récolte', () => {
  const points = [{ uid: 'p1', ressource: 'ble-mur', case: [3, 4] as Case }, { uid: 'p2', ressource: 'sel-gris', case: [5, 5] as Case }];
  /** Le monde, comme il le fait : un point vidé attend l'instant noté dans le compte. */
  beforeEach(() => {
    vi.spyOn(monde, 'pointsDeRecolte').mockImplementation((c, carte) => points.map(p => ({ uid: p.uid, ressource: D.tout.recoltes.find(r => r.id === p.ressource)!, case: p.case, pleine: !((c.monde.recoltes[carte]?.[p.case.join(',')] ?? 0) > c.monde.temps) })));
  });
  const recolter = (uid = 'p1') => systeme.recolter(compte, a, 'prairie.champ', uid);

  it('donne la ressource et l\'expérience, puis le point se vide jusqu\'à la repousse', () => {
    const r = ok(recolter());
    expect(r.objets![0]).toMatchObject({ ref: 'farine' });
    expect(r.xp).toBe(11);
    expect(systeme.compter(a, 'farine')).toBe(r.objets![0]!.n);
    expect(compte.monde.recoltes['prairie.champ']).toEqual({ '3,4': compte.monde.temps + 300 });
    expect(refus(recolter())).toMatch(/repousse/);
    passer(299);
    refus(recolter());
    passer(1);
    ok(recolter());
    expect(compte.compteurs['recoltes:moissonneur']).toBeGreaterThanOrEqual(2);
  });
  it('demande le bon niveau de métier et un point qui existe', () => {
    expect(refus(recolter('p2'))).toMatch(/Saunier au niveau 20 \(tu es au niveau 1\)/);
    expect(refus(recolter('p9'))).toMatch(/rien à récolter/);
    expect(refus(systeme.recolter(compte, a, 'carte.perdue', 'p1'))).toMatch(/rien à récolter/);
    gagnerXpMetier(compte, a, 'saunier', 1e9);
    ok(recolter('p2'));
  });
  it('le coup d\'œil double parfois la récolte, plus souvent avec l\'habitude ; de 1 à 3 au début', () => {
    expect(systeme.coupDoeil(a, D.tout.recoltes[0]!)).toBeCloseTo(0.05);
    let doubles = 0;
    for (let i = 0; i < 400; i++) {
      const r = ok(recolter());
      passer(300);
      if (r.doublon) doubles++; else if (systeme.niveauMetier(a, 'moissonneur') < 25) expect(r.objets![0]!.n).toBeLessThanOrEqual(4);
    }
    expect(doubles).toBeGreaterThan(15);
    expect(doubles).toBeLessThan(110);
    expect(systeme.coupDoeil(a, D.tout.recoltes[0]!)).toBeLessThanOrEqual(0.3);
  });
  it('le métier monte jusqu\'à 200, pas au-delà, et suit le rythme choisi', () => {
    compte.options.rythmeXp = 3;
    expect(ok(recolter()).xp).toBe(33);
    expect(gagnerXpMetier(compte, a, 'moissonneur', 1e12)).toBeGreaterThan(100);
    expect(a.metiers.moissonneur!.niveau).toBe(200);
    expect(gagnerXpMetier(compte, a, 'moissonneur', 500)).toBe(0);
    expect(systeme.progresMetier(a, 'moissonneur').part).toBe(1);
    for (const x of [NaN, -5]) expect(gagnerXpMetier(compte, a, 'cuisinier', x)).toBe(0);
  });
});

describe('fabrication', () => {
  it('dit ce qui est possible et ce qui manque', () => {
    donner(a, 'farine', 5);
    const l = systeme.recettes(a, 'cuisinier'), de = (id: string) => l.find(r => r.recette.id === id)!;
    expect(de('fournee')).toMatchObject({ possible: 2, niveauOk: true, manque: [] });
    expect(de('belle-pate')).toMatchObject({ possible: 0, niveauOk: true, manque: [{ objet: 'poil', n: 1 }] });
    expect(de('soupe-maison')).toMatchObject({ possible: 0, niveauOk: false });
    expect(systeme.recettes(a, 'saunier')).toEqual([]);
  });
  it('par lots, tout ou rien', () => {
    donner(a, 'farine', 9);
    const r = ok(systeme.fabriquer(compte, a, 'fournee', 4));
    expect(r.objets).toMatchObject([{ ref: 'pain-de-route', n: 8 }]);
    expect(r.xp).toBe(48);
    expect(systeme.compter(a, 'farine')).toBe(1);
    expect(systeme.compter(a, 'pain-de-route')).toBe(11);
    expect(clair(refus(systeme.fabriquer(compte, a, 'fournee', 3)))).toMatch(/5 × « farine »/);
    expect(systeme.compter(a, 'farine')).toBe(1);
  });
  it('chaque équipement fabriqué a son propre jet', () => {
    donner(a, 'poil', 40);
    const r = ok(systeme.fabriquer(compte, a, 'toque-cousue', 20));
    expect(new Set(r.objets!.map(o => o.uid)).size).toBe(20);
    expect(new Set(r.objets!.map(o => o.stats!.T)).size).toBeGreaterThan(3);
  });
  it('refuse les quantités folles, les recettes perdues, le niveau trop bas', () => {
    donner(a, 'farine', 9);
    for (const n of [0, -2, 1.5, NaN]) expect(refus(systeme.fabriquer(compte, a, 'fournee', n))).toMatch(/quantité/);
    refus(systeme.fabriquer(compte, a, 'fournee', 5000));
    expect(refus(systeme.fabriquer(compte, a, 'perdue', 1))).toMatch(/n'existe plus/);
    donner(a, 'pate'); donner(a, 'sel', 2);
    expect(refus(systeme.fabriquer(compte, a, 'soupe-maison', 1))).toMatch(/niveau 10/);
  });
});

describe('boutique', () => {
  it('montre prix, stock et raisons, sans les articles disparus', () => {
    a.ble = 50;
    const b = systeme.boutique('epicerie'), de = (id: string) => b.articles.find(x => x.objet.id === id)!;
    expect(b.nom).toBe('L\'Épicerie');
    expect(b.articles.map(x => x.objet.id)).toEqual(['pain-de-route', 'cle-moulin', 'farine', 'grande-toque']);
    expect(de('pain-de-route')).toMatchObject({ prix: 4, stock: null, possible: true });
    expect(de('farine').prix).toBe(12);
    expect(de('cle-moulin')).toMatchObject({ stock: 2, possible: false });
    expect(clair(de('cle-moulin').raison)).toMatch(/100 Blé.*50/);
    expect(clair(de('grande-toque').raison)).toMatch(/libérer cette zone : La Prairie/);
    expect(systeme.boutique('perdue').articles).toEqual([]);
  });
  it('achète, avec un stock par jour de jeu', () => {
    a.ble = 1000;
    ok(systeme.acheter(compte, a, 'epicerie', 'cle-moulin', 2));
    expect(a.ble).toBe(800);
    expect(systeme.compter(a, 'cle-moulin')).toBe(2);
    expect(refus(systeme.acheter(compte, a, 'epicerie', 'cle-moulin', 1))).toMatch(/demain/);
    passer(JOURNEE);
    expect(refus(systeme.acheter(compte, a, 'epicerie', 'cle-moulin', 3))).toMatch(/que 2/);
    ok(systeme.acheter(compte, a, 'epicerie', 'cle-moulin', 1));
  });
  it('refuse sans rien prendre : Blé, condition, quantité, article ou boutique inconnus', () => {
    a.ble = 30;
    const avant = JSON.stringify(a);
    expect(refus(systeme.acheter(compte, a, 'epicerie', 'farine', 3))).toMatch(/36 Blé/);
    expect(refus(systeme.acheter(compte, a, 'epicerie', 'grande-toque', 1))).toMatch(/libérer/);
    expect(refus(systeme.acheter(compte, a, 'epicerie', 'farine', -1))).toMatch(/quantité/);
    expect(refus(systeme.acheter(compte, a, 'epicerie', 'sel', 1))).toMatch(/ne vend pas/);
    expect(refus(systeme.acheter(compte, a, 'perdue', 'farine', 1))).toMatch(/fermée/);
    expect(JSON.stringify(a)).toBe(avant);
  });
  it('rachète à 20 %, jamais les objets de quête', () => {
    donner(a, 'farine', 10); donner(a, 'lettre'); donner(a, 'pain-de-route', 2);
    expect(ok(systeme.vendre(compte, a, 'farine', 4)).ble).toBe(8);
    expect(a.ble).toBe(8);
    expect(systeme.compter(a, 'farine')).toBe(6);
    expect(ok(systeme.vendre(compte, a, 'pain-de-route', 1)).ble, 'au moins 1 Blé').toBe(1);
    expect(refus(systeme.vendre(compte, a, 'lettre', 1))).toMatch(/quête/);
    expect(refus(systeme.vendre(compte, a, 'farine', 7))).toMatch(/que 6/);
    const [uid] = donner(a, 'grande-toque'), valeur = systeme.prixObjet(a.sac.find(o => o.uid === uid)!);
    expect(ok(systeme.vendre(compte, a, uid!, 1)).ble).toBe(Math.floor(valeur * 0.2));
    expect(compte.compteurs['ble-gagne']).toBe(9 + Math.floor(valeur * 0.2));
  });
  it('acheter pour revendre ne rapporte jamais', () => {
    for (const x of systeme.boutique('epicerie').articles) expect(systeme.prixDeRachat(systeme.tirerObjet(x.objet.id))).toBeLessThan(x.prix);
  });
});

describe('Comptoir', () => {
  it('le cours tourne autour du prix de référence et bouge avec les jours, sans hasard', () => {
    const cours = Array.from({ length: 60 }, (_, j) => { compte.monde.temps = 480 + j * JOURNEE; compte.monde.comptoir.dernierPassage = compte.monde.temps; return systeme.comptoir(compte).cours('meule'); });
    expect(Math.min(...cours)).toBeGreaterThanOrEqual(Math.floor(500 * 0.9 * 0.88));
    expect(Math.max(...cours)).toBeLessThanOrEqual(Math.ceil(500 * 0.9 * 1.12));
    expect(new Set(cours).size).toBeGreaterThan(20);
    compte.monde.temps = 480;
    expect(systeme.comptoir(compte).cours('meule')).toBe(cours[0]);
    expect(systeme.comptoir(compte).cours('lettre')).toBe(0);
    expect(systeme.comptoir(compte).cours('perdu')).toBe(0);
  });
  it('une annonce au cours se vend dans la journée ; le Blé, taxe de 2 % ôtée, attend au garde-manger', () => {
    donner(a, 'farine', 40);
    const prix = systeme.prixConseille(compte, a.sac.find(o => o.ref === 'farine')!, 40);
    ok(systeme.mettreEnVente(compte, a, 'farine', 40, prix));
    expect(systeme.compter(a, 'farine')).toBe(0);
    expect(systeme.comptoir(compte).annonces).toMatchObject([{ prix, net: prix - Math.ceil(prix * 0.02) }]);
    expect(systeme.tournerComptoir(compte), 'rien avant que le temps passe').toEqual([]);
    passer(5 * JOURNEE);
    expect(systeme.tournerComptoir(compte)).toEqual([{ uid: 'annonce-1', prix: prix - Math.ceil(prix * 0.02) }]);
    expect(compte.gardeManger.ble).toBe(prix - Math.ceil(prix * 0.02));
    expect(systeme.tournerComptoir(compte)).toEqual([]);
    expect(messages().some(m => /Comptoir.*garde-manger/.test(m))).toBe(true);
    expect(compte.compteurs.ventes).toBe(1);
  });
  it('une vente au Comptoir compte pour la quête, même faite pendant que l\'artisan se promène', () => {
    const b = creer(compte, { niveau: 10 });
    for (const x of [a, b]) ok(systeme.accepterQuete(compte, x, 'q-vendre'));
    for (const n of [20, 21]) { donner(a, 'farine', n); ok(systeme.mettreEnVente(compte, a, 'farine', n, systeme.prixConseille(compte, a.sac.find(o => o.ref === 'farine')!, n))); }
    passer(5 * JOURNEE);
    expect(systeme.tournerComptoir(compte)).toHaveLength(2);
    for (const x of [a, b]) expect(x.quetes['q-vendre']!.compteurs, 'l\'étal est à tout le compte').toEqual([2]);
  });
  it('bon marché part vite, cher traîne', () => {
    const duree = (part: number): number => {
      let total = 0;
      for (let i = 0; i < 25; i++) {
        compte = preparer(); a = creer(compte);
        compte.compteurs.annonces = i * 7;
        donner(a, 'farine', 20);
        ok(systeme.mettreEnVente(compte, a, 'farine', 20, Math.max(1, Math.round(systeme.prixConseille(compte, a.sac.find(o => o.ref === 'farine')!, 20) * part))));
        for (let t = 0; t < 400 && !systeme.tournerComptoir(compte).length; t++) { passer(60); total++; }
      }
      return total / 25;
    };
    const [bas, juste, haut] = [duree(0.6), duree(1), duree(1.4)];
    expect(bas).toBeLessThan(juste);
    expect(juste).toBeLessThan(haut);
  });
  it('une longue absence vend tout sans traîner, dans l\'ordre du temps', () => {
    for (let i = 0; i < 20; i++) { donner(a, 'poil', 5); ok(systeme.mettreEnVente(compte, a, 'poil', 5, 30 + i % 3)); }
    donner(a, 'poil');
    expect(refus(systeme.mettreEnVente(compte, a, 'poil', 1, 5))).toMatch(/20 annonces/);
    passer(300 * JOURNEE);
    const debut = performance.now(), ventes = systeme.tournerComptoir(compte);
    expect(performance.now() - debut).toBeLessThan(1500);
    expect(ventes).toHaveLength(20);
    expect(compte.gardeManger.ble).toBe(ventes.reduce((s, v) => s + v.prix, 0));
  });
  it('le découpage du temps ne change pas les ventes (souvent ou rarement)', () => {
    const vendre = (pas: number) => {
      compte = preparer(); a = creer(compte);
      donner(a, 'poil', 30);
      for (let i = 0; i < 6; i++) ok(systeme.mettreEnVente(compte, a, 'poil', 5, 34 + i));
      const l: string[] = [];
      for (let t = 0; t < 2400; t += pas) { passer(pas); l.push(...systeme.tournerComptoir(compte).map(v => v.uid)); }
      return l.sort();
    };
    expect(vendre(60)).toEqual(vendre(2400));
  });
  it('vendre beaucoup fait baisser le cours, qui remonte ensuite', () => {
    const avant = systeme.comptoir(compte).cours('poil');
    donner(a, 'poil', 400);
    ok(systeme.mettreEnVente(compte, a, 'poil', 400, 400));
    let t = 0;
    while (!systeme.tournerComptoir(compte).length && t++ < 100) passer(60);
    expect(systeme.comptoir(compte).cours('poil')).toBeLessThan(avant * 0.75);
    passer(8 * JOURNEE);
    systeme.tournerComptoir(compte);
    expect(compte.monde.comptoir.cours.poil).toBeUndefined();
  });
  it('acheter pour revendre au Comptoir ne rapporte rien', () => {
    a.ble = 1e6;
    for (const x of systeme.articlesDuComptoir(compte)) expect(systeme.prixConseille(compte, { uid: x.objet.id, ref: x.objet.id, n: 1 }), x.objet.id).toBeLessThanOrEqual(x.prix);
  });
  it('achète ce que d\'autres vendent, dans la limite du jour', () => {
    a.ble = 1e6;
    const farine = systeme.articlesDuComptoir(compte).find(x => x.objet.id === 'farine')!;
    expect(farine.stock).toBeGreaterThanOrEqual(15);
    ok(systeme.acheterAuComptoir(compte, a, 'farine', farine.stock));
    expect(a.ble).toBe(1e6 - farine.prix * farine.stock);
    expect(refus(systeme.acheterAuComptoir(compte, a, 'farine', 1))).toMatch(/aujourd'hui/);
    expect(systeme.comptoir(compte).cours('farine')).toBeGreaterThanOrEqual(9);
    passer(JOURNEE);
    ok(systeme.acheterAuComptoir(compte, a, 'farine', 1));
    for (const ref of ['toque-meunier', 'feve-terroir', 'lettre', 'perdu']) refus(systeme.acheterAuComptoir(compte, a, ref, 1));
    a.ble = 0;
    expect(refus(systeme.acheterAuComptoir(compte, a, 'farine', 1))).toMatch(/Blé/);
  });
  it('refuse les prix fous, les objets de quête, et rend une annonce retirée', () => {
    donner(a, 'farine', 10); donner(a, 'lettre'); donner(a, 'ticket');
    for (const p of [0, -5, 2.5, NaN, Infinity]) refus(systeme.mettreEnVente(compte, a, 'farine', 1, p));
    expect(refus(systeme.mettreEnVente(compte, a, 'farine', 1, 5000))).toMatch(/cours est de/);
    expect(refus(systeme.mettreEnVente(compte, a, 'lettre', 1, 10))).toMatch(/quête/);
    expect(refus(systeme.mettreEnVente(compte, a, 'ticket', 1, 10))).toMatch(/Personne/);
    const [uid] = donner(a, 'grande-toque'), jet = structuredClone(a.sac.find(o => o.uid === uid)!.stats);
    ok(systeme.mettreEnVente(compte, a, uid!, 1, 800));
    const annonce = compte.monde.comptoir.annonces[0]!;
    ok(systeme.retirerAnnonce(compte, a, annonce.uid));
    expect(a.sac.find(o => o.uid === uid)!.stats).toEqual(jet);
    expect(refus(systeme.retirerAnnonce(compte, a, annonce.uid))).toMatch(/n'existe plus/);
  });
  it('l\'horloge du téléphone n\'y change rien', () => {
    vi.useFakeTimers({ now: new Date(2030, 0, 1) });
    donner(a, 'farine', 5);
    ok(systeme.mettreEnVente(compte, a, 'farine', 5, 40));
    vi.setSystemTime(new Date(2045, 5, 5));
    expect(systeme.tournerComptoir(compte)).toEqual([]);
    vi.setSystemTime(new Date(1999, 5, 5));
    expect(systeme.tournerComptoir(compte)).toEqual([]);
    vi.useRealTimers();
  });
});

describe('garde-manger', () => {
  it('se partage entre les artisans du compte', () => {
    const b = creer(compte, { nom: 'Praline', classe: 'patissorcier' });
    donner(a, 'farine', 10);
    const [uid] = donner(a, 'anneau-sel'), jet = structuredClone(a.sac.find(o => o.uid === uid)!.stats);
    a.ble = 80;
    ok(systeme.deposer(compte, a, 'farine', 6)); ok(systeme.deposer(compte, a, uid!, 1)); ok(systeme.deposerBle(compte, a, 50));
    ok(systeme.reprendre(compte, b, 'farine', 4)); ok(systeme.reprendre(compte, b, uid!, 1)); ok(systeme.reprendreBle(compte, b, 20));
    expect([systeme.compter(a, 'farine'), systeme.compter(b, 'farine')]).toEqual([4, 4]);
    expect(b.sac.find(o => o.uid === uid)!.stats).toEqual(jet);
    expect(compte.gardeManger).toEqual({ ble: 30, objets: [{ uid: 'farine', ref: 'farine', n: 2 }] });
    expect([a.ble, b.ble]).toEqual([30, 20]);
  });
  it('refuse plus qu\'il n\'y a, et les quantités folles', () => {
    donner(a, 'farine', 3);
    a.ble = 5;
    for (const n of [4, 0, -1, 1.5, NaN]) { refus(systeme.deposer(compte, a, 'farine', n)); refus(systeme.deposerBle(compte, a, n === 4 ? 6 : n)); }
    ok(systeme.deposer(compte, a, 'farine', 3));
    for (const n of [4, 0, -1, NaN]) { refus(systeme.reprendre(compte, a, 'farine', n)); refus(systeme.reprendreBle(compte, a, n)); }
    refus(systeme.reprendre(compte, a, 'perdu', 1));
    expect(a.ble).toBe(5);
  });
});

describe('Commande du jour', () => {
  const premier = new Date(2026, 0, 1, 10), second = new Date(2026, 0, 2, 10), dix = new Date(2026, 0, 10, 10);
  it('suit le calendrier et la vraie date ; se livre une seule fois', () => {
    expect(systeme.commandeDuJour(compte, premier)).toMatchObject({ jour: 1, fete: 'Fête de la farine', n: 3, faite: false, objet: { id: 'farine' } });
    expect(clair(refus(systeme.livrerCommande(compte, a, premier)))).toMatch(/Il manque 3 × « farine »/);
    donner(a, 'farine', 8);
    const xp = a.xp, r = ok(systeme.livrerCommande(compte, a, premier));
    expect(r.ble).toBe(45);
    expect(a.ble).toBe(45);
    expect(a.xp - xp).toBe(r.xp);
    expect(systeme.compter(a, 'farine')).toBe(5);
    expect(systeme.commandeDuJour(compte, premier).faite).toBe(true);
    expect(refus(systeme.livrerCommande(compte, a, premier))).toMatch(/déjà livrée/);
    expect(systeme.compter(a, 'farine')).toBe(5);
  });
  it('changer l\'horloge du téléphone, en avant ou en arrière, ne double rien', () => {
    donner(a, 'farine', 9); donner(a, 'poil', 50); donner(a, 'pate', 50); donner(a, 'sel', 50); donner(a, 'soupe', 50); donner(a, 'pain-de-route', 50); donner(a, 'sirop', 50); donner(a, 'manuel', 50); donner(a, 'sonnette', 50);
    ok(systeme.livrerCommande(compte, a, premier));
    ok(systeme.livrerCommande(compte, a, dix));
    refus(systeme.livrerCommande(compte, a, premier));
    refus(systeme.livrerCommande(compte, a, dix));
    ok(systeme.livrerCommande(compte, a, second));
    expect(compte.compteurs['commandes-du-jour']).toBe(3);
  });
  it('donne son bonus jusqu\'au soir', () => {
    donner(a, 'farine', 3);
    expect(systeme.bonusDuJour(compte, premier)).toBeNull();
    ok(systeme.livrerCommande(compte, a, premier));
    expect(systeme.bonusDuJour(compte, premier)).toEqual({ type: 'xp', pct: 50 });
    expect(systeme.bonusDuJour(compte, second)).toBeNull();
  });
  it('un jour sans fiche, ou dont l\'objet a disparu, a quand même sa commande, toujours la même', () => {
    for (const d of [second, dix]) {
      const c = systeme.commandeDuJour(compte, d);
      expect(D.existe('objet', c.objet.id)).toBe(true);
      expect(c.n).toBeGreaterThan(0);
      expect(systeme.commandeDuJour(compte, d)).toEqual(c);
    }
    expect(systeme.commandeDuJour(compte, second).fete).toBe('Fête de l\'oubli');
  });
  it('avertit une seule fois par action', () => {
    donner(a, 'farine', 3);
    entendu['compte:change'] = [];
    ok(systeme.livrerCommande(compte, a, premier));
    expect(entendu['compte:change']).toHaveLength(1);
  });
});

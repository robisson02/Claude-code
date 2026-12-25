// Les Mises à prix, avec le vrai contenu : des affiches qui disent vrai, un monstre qu'on peut atteindre, une prime touchée une seule fois.
import { beforeAll, describe, expect, it } from 'vitest';
import { chargerDisque } from '../../outils/charge-disque';
import { combat } from '../../src/combat';
import { verifierFin } from '../../src/combat/chute';
import { E } from '../../src/combat/interne';
import { courbe } from '../../src/combat/monstres';
import { D } from '../../src/donnees';
import { monde } from '../../src/monde';
import { graphe } from '../../src/monde/graphe';
import { jeu } from '../../src/noyau/jeu';
import { systeme } from '../../src/systeme';
import { PRIME } from '../../src/systeme/constantes';
import type { ClasseId } from '../../src/types/commun';
import type { Artisan, Avis, Compte } from '../../src/types/etat';

beforeAll(() => { chargerDisque(); jeu.sansSauvegarde(); });

let compte: Compte;
const HIER = new Date(2026, 3, 1), AUJOURDHUI = new Date(2026, 3, 2);
const creer = (nom: string, niveau: number, classe: ClasseId = 'levainqueur') => systeme.creerArtisan(compte, { nom, classe, apparence: { sexe: 'f' } as Artisan['apparence'], niveau });
/** Tous les villages vus : tous les pays peuvent avoir une affiche. */
const voyager = () => { compte.monde.cartesVues = D.tout.zones.flatMap(z => z.cartes.filter(c => c.role === 'village').map(c => c.id)); };
const demarrer = (niveau: number, nb = 1): Artisan => {
  compte = systeme.nouveauCompte(); jeu.installer(compte);
  const l = Array.from({ length: nb }, (_, k) => creer(`Artisan ${k}`, niveau, (['levainqueur', 'patissorcier', 'merlanceur', 'legumancien'] as const)[k]!));
  systeme.definirBrigade(compte, l.map(a => a.id)); voyager();
  expect(systeme.arriver(compte, { carte: 'grand-etal.place' }).ok).toBe(true);
  return l[0]!;
};
const groupe = (a: Avis) => monde.groupes(compte, a.carte).find(g => systeme.avisDuGroupe(compte, a.carte, g.uid) === a);
/** Le combat contre ce monstre, gagné ou perdu d'office. */
function battre(a: Avis, victoire = true) {
  systeme.arriver(compte, { carte: a.carte });
  const g = groupe(a)!, k = monde.carte(a.carte), tous = systeme.brigade(compte);
  const etat = combat.creerCombat({ carte: combat.carteDeCombat(k, g.case), graine: a.monstre, artisans: tous.map(x => systeme.preparerCombat(x, 'ia')), monstres: g.membres.map((m, i) => combat.instancierMonstre(D.monstre(m.monstre), m.niveau, `m${i}`)), options: { commande: 'auto' } });
  combat.commencer(etat);
  for (const x of E(etat).combattants) if ((x.genre === 'artisan') !== victoire) { x.vivant = false; x.victuailles = 0; }
  verifierFin(E(etat), []);
  return systeme.finDeCombat(compte, etat, { carteId: a.carte, groupe: g.uid, arrivage: 0, bonusCommande: {} });
}

describe('les affiches', () => {
  it('trois monstres rares, vus dans un pays déjà visité et pas trop rude, là où l\'on peut aller', () => {
    for (const niveau of [21, 60, 130, 200]) {
      demarrer(niveau).ble = 500;
      // À ce niveau, trois pays seulement : il faut pouvoir revenir à l'Astrelier par son Four
      systeme.allumerFour(compte, 'astrelier.halle-des-ebauches');
      const p = systeme.collerAffiches(compte, HIER)!;
      expect(p.avis).toHaveLength(PRIME.affiches);
      expect(new Set(p.avis.map(a => a.monstre)).size).toBe(PRIME.affiches);
      for (const a of p.avis) {
        const { zone, carte } = D.carte(a.carte), k = monde.carte(a.carte), g = groupe(a)!;
        expect(D.monstre(a.monstre)).toMatchObject({ rare: true, zone });
        expect(D.zone(zone).niveaux![0]).toBeLessThanOrEqual(niveau + PRIME.ecart);
        expect(['sauvage', 'remarquable']).toContain(carte.role);
        expect(carte.groupes?.envahie ?? false).toBe(false);
        expect(monde.route(compte, 'grand-etal.place', [a.carte])).not.toBeNull();
        expect(monde.chemin(k, k.depart, a.case)?.length).toBeGreaterThan(0);
        // Au niveau de qui le cherche, seul devant un artisan seul
        expect(g.membres).toEqual([{ monstre: a.monstre, niveau: Math.min(200, Math.max(niveau + 1, D.zone(zone).niveaux![0])) }]);
        expect(g.rare).toBe(true);
        // Loin des groupes ordinaires : on ne touche pas l'un pour l'autre
        for (const autre of monde.groupes(compte, a.carte)) if (autre !== g && autre.uid !== g.uid) expect(Math.abs(autre.case[0] - a.case[0]) + Math.abs(autre.case[1] - a.case[1])).toBeGreaterThanOrEqual(2);
      }
    }
  });
  it('rien dans un pays jamais vu, et moins de trois quand il n\'y en a pas trois', () => {
    demarrer(16); compte.monde.cartesVues = ['pres-sales.bele-ile-en-pres'];
    expect(systeme.collerAffiches(compte, HIER)!.avis.map(a => a.monstre)).toEqual(['mouton-a-cinq-pattes']);
    demarrer(16); compte.monde.cartesVues = ['grand-etal.place'];
    expect(systeme.collerAffiches(compte, HIER)!.avis).toEqual([]);
  });
  it('une place vide se remplit le jour même, dès qu\'on a vu un pays de plus', () => {
    demarrer(21); compte.monde.cartesVues = ['pres-sales.bele-ile-en-pres'];
    const [mouton] = systeme.collerAffiches(compte, HIER)!.avis;
    expect(systeme.affichesNeuves(compte, HIER)).toBe(false);
    systeme.suivrePrime(compte, mouton!.monstre); mouton!.fait = true;
    compte.monde.cartesVues.push('faubourguignons.place-du-petit-feu');
    expect(systeme.affichesNeuves(compte, HIER)).toBe(true);
    const { avis } = systeme.collerAffiches(compte, HIER)!;
    expect(avis.map(x => [x.monstre, !!x.fait])).toEqual([['mouton-a-cinq-pattes', true], ['bourge-oignon', false]]);
    expect(systeme.affichesNeuves(compte, HIER)).toBe(false);
  });
  it('chaque monstre rare du jeu a un coin où se cacher', () => {
    for (const z of D.tout.zones.filter(x => x.rares.length)) {
      demarrer(z.niveaux![0]).ble = 1e6;
      for (const [id, n] of graphe().noeuds) if (n.passages.some(q => q.moyen === 'four-banal')) systeme.allumerFour(compte, id);
      compte.monde.cartesVues = [z.cartes[0]!.id];
      expect([z.id, systeme.collerAffiches(compte, HIER)!.avis.map(x => x.monstre)]).toEqual([z.id, z.rares]);
    }
  });
  it('les mêmes toute la journée, d\'autres le lendemain ; celle que l\'on suit reste au mur', () => {
    demarrer(200);
    const p = systeme.collerAffiches(compte, HIER)!, avant = p.avis.map(a => a.monstre);
    expect(systeme.affichesNeuves(compte, HIER)).toBe(false);
    expect(systeme.collerAffiches(compte, HIER)).toBe(p);
    expect(systeme.suivrePrime(compte, avant[1]!).ok).toBe(true);
    expect(systeme.affichesNeuves(compte, AUJOURDHUI)).toBe(true);
    const q = systeme.collerAffiches(compte, AUJOURDHUI)!;
    expect(q.avis).toHaveLength(PRIME.affiches);
    expect(q.avis[0]!.monstre).toBe(avant[1]);
    expect(systeme.primeSuivie(compte)?.monstre).toBe(avant[1]);
  });
  it('devant une brigade, il vient accompagné de gens de son pays', () => {
    demarrer(60, 3);
    for (const a of systeme.collerAffiches(compte, HIER)!.avis) {
      const g = groupe(a)!;
      expect(g.membres.length).toBeGreaterThan(1);
      expect(g.membres[0]!.monstre).toBe(a.monstre);
      for (const m of g.membres.slice(1)) { expect(D.monstre(m.monstre).zone).toBe(D.carte(a.carte).zone); expect(D.monstre(m.monstre).rare).toBeFalsy(); expect(Math.abs(m.niveau - systeme.niveauDePrime(compte, a))).toBeLessThanOrEqual(1); }
    }
  });
});

describe('la prime', () => {
  it('battu, chacun touche sa prime, une seule fois ; la troisième de la journée ajoute une Tresse d\'or', () => {
    const [a, b] = [demarrer(60, 2), compte.artisans[1]!], { avis } = systeme.collerAffiches(compte, HIER)!, prime = Math.round(courbe('BLE', systeme.niveauDePrime(compte, avis[0]!)) * PRIME.ble);
    expect(systeme.primeDe(compte, avis[0]!)).toBe(prime);
    const uid = groupe(avis[0]!)!.uid, r = battre(avis[0]!);
    for (const x of [a, b]) expect(r.parArtisan[x.id]!.ble).toBeGreaterThanOrEqual(prime);
    expect(r.prime).toEqual({ monstre: avis[0]!.monstre, ble: prime, tresses: 0 });
    expect(avis[0]!.fait).toBe(true);
    expect(monde.groupes(compte, avis[0]!.carte).some(g => g.uid === uid)).toBe(false);
    expect(systeme.avisDuGroupe(compte, avis[0]!.carte, uid)).toBeNull();
    expect(compte.compteurs.primes).toBe(1);
    expect([a, b].map(x => systeme.compter(x, 'tresse-d-or'))).toEqual([0, 0]);
    battre(avis[1]!);
    expect(battre(avis[2]!).prime!.tresses).toBe(1);
    expect([a, b].map(x => systeme.compter(x, 'tresse-d-or'))).toEqual([1, 1]);
    expect(compte.compteurs).toMatchObject({ primes: 3, 'primes-du-jour': 1 });
  });
  it('perdu, l\'affiche reste : il attend au même endroit', () => {
    demarrer(60);
    const { avis } = systeme.collerAffiches(compte, HIER)!, ou = [...avis[0]!.case];
    const r = battre(avis[0]!, false);
    expect(avis[0]!.fait).toBeUndefined();
    expect(r.prime).toBeUndefined();
    expect(groupe(avis[0]!)!.case).toEqual(ou);
    expect(compte.compteurs.primes).toBeUndefined();
  });
});

describe('la boussole', () => {
  it('mène à sa carte, puis à lui ; la chasse, la quête et la prime ne se marchent pas sur les pieds', () => {
    const a = demarrer(60), { avis } = systeme.collerAffiches(compte, HIER)!, [x] = avis as [Avis];
    expect(systeme.commencerChasse(compte, false).ok).toBe(true);
    expect(systeme.suivrePrime(compte, x.monstre).ok).toBe(true);
    expect(systeme.chasse(compte)!.suivie).toBe(false);
    expect(systeme.cap(compte, a)).toMatchObject({ etat: 'prime', quete: null, cible: { cartes: [x.carte], monstres: [x.monstre] }, route: { but: x.carte } });
    systeme.arriver(compte, { carte: x.carte });
    expect(systeme.cap(compte, a)).toMatchObject({ etat: 'prime', route: null });
    systeme.suivreChasse(compte, true);
    expect(systeme.primeSuivie(compte)).toBeNull();
    expect(systeme.cap(compte, a)?.etat).toBe('chasse');
    systeme.suivrePrime(compte, x.monstre);
    battre(x);
    expect(systeme.primeSuivie(compte)).toBeNull();
    expect(systeme.suivrePrime(compte, x.monstre).ok).toBe(false);
  });
});

describe('la partie enregistrée', () => {
  it('rend les affiches telles quelles, et décroche celles d\'un monstre ou d\'une carte qui n\'existe plus', () => {
    demarrer(60);
    const p = systeme.collerAffiches(compte, HIER)!; systeme.suivrePrime(compte, p.avis[1]!.monstre); p.avis[0]!.fait = true;
    const relu = systeme.chargerCompte(JSON.stringify(compte));
    expect(relu.reparations).toEqual([]);
    expect(relu.compte.monde.primes).toEqual(p);
    const abime = JSON.parse(JSON.stringify(compte)) as Compte;
    abime.monde.primes!.avis[2]!.monstre = 'monstre-perdu'; abime.monde.primes!.avis[1]!.case = [-4, 900];
    const { avis } = systeme.chargerCompte(JSON.stringify(abime)).compte.monde.primes!;
    expect(avis).toHaveLength(2);
    const k = monde.carte(avis[1]!.carte), [x, y] = avis[1]!.case;
    expect(k.terrain[y]?.[x]).toBe('sol');
  });
});

// Les objets : jets, qualité, prix, sac, équipement et ses conditions, panoplies, choix automatique, consommables, Assaisonnement.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { systeme } from '../../src/systeme';
import { D } from '../../src/donnees';
import * as hasard from '../../src/noyau/alea';
import { budgetObjet, consommer, poids } from '../../src/systeme/objets';
import type { Artisan, Compte, InstanceObjet } from '../../src/types/etat';
import { aller, creer, donner, entendu, messages, ok, preparer, refus } from './contenu';

let compte: Compte, a: Artisan;
beforeEach(() => { compte = preparer(); a = creer(compte, { niveau: 30 }); });
const jet = (ref: string, stats: InstanceObjet['stats']): InstanceObjet => { const o = { ...systeme.tirerObjet(ref, 1), stats }; systeme.ajouterObjet(a, o); return a.sac.at(-1)!; };

describe('jets', () => {
  it('même graine, même jet ; graines différentes, jets différents ; toujours dans la fourchette', () => {
    expect(systeme.tirerObjet('grande-toque', 5)).toEqual(systeme.tirerObjet('grande-toque', 5));
    const tirages = Array.from({ length: 300 }, (_, i) => systeme.tirerObjet('grande-toque', i)), T = tirages.map(o => o.stats!.T!);
    expect(new Set(tirages.map(o => o.uid)).size).toBe(300);
    expect(Math.min(...T)).toBe(30);
    expect(Math.max(...T)).toBe(46);
    for (const o of tirages) expect(o.stats!.levure).toBeGreaterThanOrEqual(6);
  });
  it('sans graine, deux objets de suite n\'ont pas le même numéro', () => {
    expect(systeme.tirerObjet('grande-toque').uid).not.toBe(systeme.tirerObjet('grande-toque').uid);
  });
  it('la qualité va de 0 à 1, et le prix de 85 à 115 %', () => {
    const bas = { ...systeme.tirerObjet('grande-toque', 1), stats: { T: 30, levure: 6 } }, haut = { ...bas, stats: { T: 46, levure: 9 } };
    expect(systeme.qualiteJet(bas)).toBe(0);
    expect(systeme.qualiteJet(haut)).toBe(1);
    expect(systeme.prixObjet(bas)).toBe(765);
    expect(systeme.prixObjet(haut)).toBe(1035);
    expect(systeme.prixObjet(systeme.tirerObjet('farine'))).toBe(10);
    expect(systeme.prixObjet(systeme.tirerObjet('ane')), 'rien à tirer : le prix de référence').toBe(200);
    expect(systeme.qualiteJet(systeme.tirerObjet('mulotin'))).toBe(1);
  });
  it('un objet sorti du jeu garde une fiche lisible', () => {
    expect(systeme.objet('licorne')).toMatchObject({ id: 'licorne', nom: 'Objet oublié', prix: 0 });
    expect(systeme.tirerObjet('licorne')).toEqual({ uid: 'licorne', ref: 'licorne', n: 1 });
    systeme.ajouterObjet(a, { uid: 'licorne', ref: 'licorne', n: 1 });
    expect(systeme.compter(a, 'licorne')).toBe(0);
  });
});

describe('sac', () => {
  it('les piles se fondent, l\'équipement reste séparé', () => {
    a.sac = [];
    donner(a, 'farine', 5); donner(a, 'farine', 7); donner(a, 'anneau-sel', 3);
    expect(a.sac).toHaveLength(4);
    expect(systeme.compter(a, 'farine')).toBe(12);
    expect(systeme.compter(a, 'anneau-sel')).toBe(3);
    expect(systeme.retirerObjet(a, 'farine', 13)).toBe(false);
    expect(systeme.retirerObjet(a, 'farine', -1)).toBe(false);
    expect(systeme.retirerObjet(a, 'farine', 12)).toBe(true);
    expect(a.sac.some(o => o.ref === 'farine')).toBe(false);
  });
  it('un sac plein de piles reste rapide et exact', () => {
    for (let i = 0; i < 400; i++) donner(a, 'anneau-sel', 1, `g${i}`);
    for (let i = 0; i < 400; i++) for (const ref of ['farine', 'poil', 'sel']) donner(a, ref, 3);
    expect(systeme.compter(a, 'farine')).toBe(1200);
    expect(new Set(a.sac.map(o => o.uid)).size).toBe(a.sac.length);
    const debut = performance.now();
    const choix = systeme.meilleurEquipement(a);
    expect(performance.now() - debut).toBeLessThan(2000);
    expect(choix.filter(c => c.emplacement.startsWith('bague'))).toHaveLength(2);
  });
  it('deux exemplaires au même numéro ne se confondent jamais', () => {
    const o = systeme.tirerObjet('anneau-sel', 9);
    systeme.ajouterObjet(a, structuredClone(o)); systeme.ajouterObjet(a, structuredClone(o));
    const [x, y] = a.sac.filter(z => z.ref === 'anneau-sel');
    expect(x!.uid).not.toBe(y!.uid);
    ok(systeme.equiper(a, x!.uid)); ok(systeme.equiper(a, y!.uid));
    systeme.ajouterObjet(a, structuredClone(o));
    expect(new Set([a.equipement.bague1!.uid, a.equipement.bague2!.uid, a.sac.find(z => z.ref === 'anneau-sel')!.uid]).size).toBe(3);
  });
  it('« nouveau » s\'efface une fois vu', () => {
    donner(a, 'farine');
    expect(a.sac.find(o => o.ref === 'farine')!.nouveau).toBe(true);
    systeme.marquerVus(a);
    expect(a.sac.some(o => o.nouveau)).toBe(false);
    expect(compte.objetsVus.farine).toBe(true);
  });
  it('consommer prend d\'abord les moins bons exemplaires, sans épice', () => {
    const bon = jet('anneau-sel', { victuailles: 30 }), moyen = jet('anneau-sel', { victuailles: 25 }), epice = jet('anneau-sel', { victuailles: 20 });
    epice.epices = [{ carac: 'T', valeur: 2 }];
    expect(consommer(a, 'anneau-sel', 2)).toBe(true);
    expect(a.sac.filter(o => o.ref === 'anneau-sel').map(o => o.uid)).toEqual([epice.uid]);
    expect([bon, moyen].every(o => !a.sac.includes(o))).toBe(true);
    expect(consommer(a, 'anneau-sel', 2)).toBe(false);
    expect(systeme.compter(a, 'anneau-sel')).toBe(1);
  });
});

describe('équiper', () => {
  it('échange avec la pièce portée, qui revient au sac telle quelle', () => {
    const [une] = donner(a, 'toque-paille'), [deux] = donner(a, 'grande-toque');
    ok(systeme.equiper(a, une!));
    const portee = structuredClone(a.equipement.toque);
    ok(systeme.equiper(a, deux!));
    expect(a.equipement.toque!.ref).toBe('grande-toque');
    const { nouveau: _, ...revenue } = a.sac.find(o => o.uid === une)!;
    expect(revenue).toEqual(portee);
    expect(a.sac.some(o => o.uid === deux)).toBe(false);
  });
  it('dit pourquoi non : niveau, classe, sexe, affinité, emplacement, absence', () => {
    a.niveau = 12;
    expect(refus(systeme.equiper(a, donner(a, 'grande-toque')[0]!))).toMatch(/niveau 20/);
    expect(refus(systeme.equiper(a, donner(a, 'rouleau')[0]!))).toMatch(/Pâtissorcier/);
    expect(refus(systeme.equiper(a, donner(a, 'toque-dame')[0]!))).toMatch(/une artisane/);
    expect(refus(systeme.equiper(a, donner(a, 'medaille-terroir')[0]!))).toMatch(/20 en Terroir \(tu as \d+ sans lui\)/);
    expect(refus(systeme.equiper(a, donner(a, 'toque-paille')[0]!, 'sabots'))).toMatch(/pas à cet endroit/);
    expect(refus(systeme.equiper(a, 'farine'))).toMatch(/pas dans ton sac/);
    donner(a, 'farine');
    expect(refus(systeme.equiper(a, 'farine'))).toMatch(/ne se porte pas/);
    expect(refus(systeme.desequiper(a, 'feve3'))).toMatch(/rien à retirer/);
    expect(systeme.conditionsPortees(a, a.sac.find(o => o.ref === 'grande-toque')!).ok).toBe(false);
  });
  it('deux bagues identiques se portent ensemble ; une troisième remplace la plus faible', () => {
    const [x, y] = [jet('anneau-sel', { victuailles: 22 }), jet('anneau-sel', { victuailles: 28 })];
    ok(systeme.equiper(a, x.uid)); ok(systeme.equiper(a, y.uid));
    expect([a.equipement.bague1!.stats!.victuailles, a.equipement.bague2!.stats!.victuailles]).toEqual([22, 28]);
    ok(systeme.equiper(a, jet('anneau-sel', { victuailles: 30 }).uid));
    expect([a.equipement.bague1!.stats!.victuailles, a.equipement.bague2!.stats!.victuailles]).toEqual([30, 28]);
    ok(systeme.equiper(a, a.equipement.bague1!.uid, 'bague2'));
    expect([a.equipement.bague1!.stats!.victuailles, a.equipement.bague2!.stats!.victuailles]).toEqual([28, 30]);
  });
  it('un second appui sur une pièce déjà portée ne change rien', () => {
    const [uid] = donner(a, 'toque-paille');
    ok(systeme.equiper(a, uid!));
    const avant = JSON.stringify(a);
    ok(systeme.equiper(a, uid!));
    expect(JSON.stringify(a)).toBe(avant);
  });
  it('plusieurs Fèves, mais jamais deux fois la même', () => {
    ok(systeme.equiper(a, donner(a, 'feve-terroir')[0]!)); ok(systeme.equiper(a, donner(a, 'feve-flambee')[0]!));
    expect(a.equipement.feve1?.ref).toBe('feve-terroir');
    expect(a.equipement.feve2?.ref).toBe('feve-flambee');
    expect(refus(systeme.equiper(a, donner(a, 'feve-terroir', 1, 'bis')[0]!))).toMatch(/déjà portée/);
  });
  it('un équipement retiré qui rend une condition fausse entraîne les autres, en cascade', () => {
    ok(systeme.equiper(a, jet('toque-paille', { T: 23, victuailles: 15 }).uid));
    ok(systeme.equiper(a, donner(a, 'medaille-terroir')[0]!));
    ok(systeme.equiper(a, jet('sabots-paille', { T: 15 }).uid));
    ok(systeme.equiper(a, donner(a, 'ceinture-exigeante')[0]!));
    ok(systeme.desequiper(a, 'toque'));
    // Sans la toque : plus assez de Terroir pour la ceinture (45), puis pour la médaille (20 sans elle : sabots 15 et pelle).
    expect(a.equipement.ceinture).toBeUndefined();
    const reste = systeme.statsObjet(a.equipement.outil!).T! + 15;
    expect(!!a.equipement.medaille).toBe(reste >= 20);
    ok(systeme.desequiper(a, 'sabots'));
    expect(a.equipement.medaille).toBeUndefined();
    expect(systeme.compter(a, 'medaille-terroir')).toBe(1);
    expect(systeme.compter(a, 'ceinture-exigeante')).toBe(1);
    expect(messages().filter(m => /Retour au sac/.test(m)).length).toBeGreaterThanOrEqual(2);
  });
  it('un objet ne se tient pas debout tout seul : ses propres affinités ne comptent pas', () => {
    a.niveau = 10;
    ok(systeme.placerPoint(a, 'T', 19 - systeme.statsObjet(a.equipement.outil!).T!));
    expect(refus(systeme.equiper(a, donner(a, 'medaille-terroir')[0]!))).toMatch(/tu as 19 sans lui/);
    ok(systeme.placerPoint(a, 'T', 1));
    ok(systeme.equiper(a, a.sac.find(o => o.ref === 'medaille-terroir')!.uid));
  });
  it('reprendre ses points met au sac ce qui ne tient plus ; les replacer le remet', () => {
    ok(systeme.placerPoint(a, 'T', 30));
    ok(systeme.equiper(a, donner(a, 'medaille-terroir')[0]!));
    systeme.reprendrePoints(a);
    expect(a.equipement.medaille).toBeUndefined();
    systeme.repartir(a);
    expect(a.equipement.medaille?.ref).toBe('medaille-terroir');
    expect(systeme.compter(a, 'medaille-terroir')).toBe(0);
  });
  it('les Victuailles suivent le maximum sans jamais tuer ni soigner', () => {
    expect(a.victuailles).toBe(systeme.caracteristiques(a).victuaillesMax);
    const [uid] = donner(a, 'anneau-sel');
    ok(systeme.equiper(a, uid!));
    expect(a.victuailles).toBe(systeme.caracteristiques(a).victuaillesMax);
    a.victuailles = 10;
    ok(systeme.desequiper(a, 'bague1'));
    expect(a.victuailles).toBe(10);
  });
  it('une action, un seul signal', () => {
    const [uid] = donner(a, 'toque-paille');
    entendu['compte:change'] = [];
    ok(systeme.equiper(a, uid!));
    expect(entendu['compte:change']).toEqual([{ raison: 'equipement' }]);
  });
});

describe('panoplies', () => {
  it('le bonus monte avec les pièces ; deux bagues identiques ne comptent qu\'une fois', () => {
    ok(systeme.equiper(a, donner(a, 'bague-paille', 1, 'x')[0]!)); ok(systeme.equiper(a, donner(a, 'bague-paille', 1, 'y')[0]!));
    expect(systeme.panoplies(a)).toEqual([{ id: 'paille', nom: 'Panoplie de paille', portees: 1, total: 3, bonus: {} }]);
    ok(systeme.equiper(a, donner(a, 'toque-paille')[0]!));
    expect(systeme.panoplies(a)[0]).toMatchObject({ portees: 2, bonus: { T: 10 } });
    const pas = systeme.caracteristiques(a).pas;
    ok(systeme.equiper(a, donner(a, 'sabots-paille')[0]!));
    expect(systeme.panoplies(a)[0]).toMatchObject({ portees: 3, bonus: { T: 20, pas: 1 } });
    expect(systeme.caracteristiques(a).pas).toBe(pas + 1);
  });
});

describe('meilleur équipement', () => {
  it('remplit les emplacements vides, préfère les meilleurs jets et compte les panoplies', () => {
    systeme.repartir(a);
    const faible = jet('toque-paille', { T: 15, victuailles: 15 }), forte = jet('toque-paille', { T: 23, victuailles: 23 });
    donner(a, 'sabots-paille'); donner(a, 'bague-paille'); donner(a, 'anneau-sel'); donner(a, 'rouleau'); donner(a, 'toque-dame');
    const choix = systeme.meilleurEquipement(a), uids = choix.map(c => c.uid);
    expect(uids).toContain(forte.uid);
    expect(uids).not.toContain(faible.uid);
    expect(choix.map(c => c.emplacement).sort()).toEqual(['bague1', 'bague2', 'outil', 'sabots', 'tablier', 'toque']);
    const r = systeme.equiperMeilleur(a);
    expect(r.changes).toBe(4);
    expect(systeme.panoplies(a)[0]!.portees).toBe(3);
    expect(systeme.equiperMeilleur(a).changes).toBe(0);
  });
  it('ne propose jamais un ensemble dont une condition est fausse', () => {
    donner(a, 'medaille-terroir'); donner(a, 'ceinture-exigeante'); donner(a, 'sabots-paille'); donner(a, 'toque-paille'); donner(a, 'bague-paille', 2);
    systeme.equiperMeilleur(a);
    for (const o of Object.values(a.equipement)) expect(systeme.conditionsPortees(a, o!).ok).toBe(true);
    expect(a.equipement.medaille?.ref).toBe('medaille-terroir');
  });
  it('suit les priorités qu\'on lui donne', () => {
    jet('anneau-sel', { victuailles: 30 }); jet('anneau-sel', { victuailles: 29 }); jet('bague-paille', { T: 12 });
    const refs = (p: Parameters<typeof systeme.meilleurEquipement>[1]) => systeme.meilleurEquipement(a, p).filter(c => c.emplacement.startsWith('bague')).map(c => a.sac.find(o => o.uid === c.uid)!.ref).sort();
    expect(refs({ victuailles: 1, T: 0 })).toEqual(['anneau-sel', 'anneau-sel']);
    expect(refs({ victuailles: 0.1, T: 1 })).toContain('bague-paille');
  });
});

describe('consommables', () => {
  it('le pain de route soigne ; à plein ventre il reste dans le sac', () => {
    expect(refus(systeme.utiliserObjet(compte, a, 'pain-de-route'))).toMatch(/plus faim/);
    expect(systeme.compter(a, 'pain-de-route')).toBe(3);
    a.victuailles = 20;
    ok(systeme.utiliserObjet(compte, a, 'pain-de-route'));
    expect(a.victuailles).toBe(32);
    expect(systeme.compter(a, 'pain-de-route')).toBe(2);
  });
  it('la soupe rend la moitié des Victuailles et donne un bonus', () => {
    a.victuailles = 1;
    donner(a, 'soupe');
    ok(systeme.utiliserObjet(compte, a, 'soupe'));
    expect(a.victuailles).toBe(1 + Math.floor(systeme.caracteristiques(a).victuaillesMax / 2));
    expect(systeme.repasDe(a)).toMatchObject([{ ref: 'soupe', carac: 'levure', valeur: 10 }]);
  });
  it('un manuel donne de l\'expérience de métier, une sonnette ramène au four', () => {
    donner(a, 'manuel'); donner(a, 'sonnette');
    ok(systeme.utiliserObjet(compte, a, 'manuel'));
    expect(systeme.niveauMetier(a, 'cuisinier')).toBeGreaterThan(1);
    expect(refus(systeme.utiliserObjet(compte, a, 'sonnette'))).toMatch(/déjà près du four/);
    aller(a, 'prairie.champ');
    ok(systeme.utiliserObjet(compte, a, 'sonnette'));
    expect(a.position.carte).toBe('prairie.village');
    expect(systeme.compter(a, 'sonnette')).toBe(0);
  });
  it('refuse poliment le reste', () => {
    donner(a, 'sirop'); donner(a, 'farine');
    expect(refus(systeme.utiliserObjet(compte, a, 'sirop'))).toMatch(/combat/);
    expect(refus(systeme.utiliserObjet(compte, a, 'farine'))).toMatch(/ne s'utilise pas/);
    expect(refus(systeme.utiliserObjet(compte, a, 'absent'))).toMatch(/pas dans ton sac/);
  });
});

describe('Assaisonnement', () => {
  /** Un hasard qui répond toujours pareil. */
  const forcer = (...suite: boolean[]) => vi.spyOn(hasard, 'creerAlea').mockImplementation(() => ({ suivant: () => 0, entier: (x: number) => x, chance: () => suite.shift() ?? false, choix: <T>(l: readonly T[]) => l[0]! }) as never);

  it('réussi : l\'épice s\'ajoute à l\'objet, au prix et aux caractéristiques', () => {
    const o = jet('toque-paille', { T: 15, victuailles: 15 }), prix = systeme.prixObjet(o);
    donner(a, 'poivre', 2);
    forcer(true);
    expect(systeme.assaisonner(a, o.uid, 'poivre')).toEqual({ ok: true, reussite: 'pleine' });
    expect(systeme.statsObjet(o)).toMatchObject({ T: 17 });
    expect(o.stats!.T).toBe(15);
    expect(systeme.prixObjet(o)).toBeGreaterThan(prix);
    expect(systeme.compter(a, 'poivre')).toBe(1);
    expect(compte.compteurs['assaisonnements-reussis']).toBe(1);
  });
  it('neutre : seule l\'épice est perdue ; raté : un point de moins', () => {
    const o = jet('toque-paille', { T: 15, victuailles: 15 });
    donner(a, 'poivre', 2);
    forcer(false, false, false, true);
    expect(systeme.assaisonner(a, o.uid, 'poivre').reussite).toBe('neutre');
    expect(systeme.statsObjet(o)).toEqual({ T: 15, victuailles: 15 });
    expect(systeme.assaisonner(a, o.uid, 'poivre')).toMatchObject({ ok: true, reussite: 'ratee', perdu: 'T' });
    expect(systeme.statsObjet(o)).toEqual({ T: 14, victuailles: 15 });
    expect(systeme.compter(a, 'poivre')).toBe(0);
  });
  it('les chances baissent hors du budget, et l\'objet n\'en sort jamais de plus de 15 %', () => {
    const o = jet('grande-toque', { T: 30, levure: 6 }), def = D.objet('grande-toque'), max = budgetObjet(def) * 1.15;
    donner(a, 'poivre', 500);
    const debut = systeme.apercuAssaisonnement(a, o.uid, 'poivre');
    expect(debut).toMatchObject({ ok: true, chance: 0.8, ratee: 0.25 });
    let essais = 0;
    while (systeme.assaisonner(a, o.uid, 'poivre').ok) { essais++; expect(poids(systeme.statsObjet(o))).toBeLessThanOrEqual(max + 1e-9); if (essais > 499) break; }
    expect(essais).toBeGreaterThan(5);
    expect(essais).toBeLessThan(500);
    expect(systeme.compter(a, 'poivre'), 'un refus ne consomme rien').toBe(500 - essais);
    expect(refus(systeme.assaisonner(a, o.uid, 'poivre'))).toMatch(/assez relevé/);
  });
  it('un raté peut faire tomber une pièce portée qui ne tient plus', () => {
    ok(systeme.placerPoint(a, 'T', 45 - 15 - systeme.statsObjet(a.equipement.outil!).T!));
    const sabots = jet('sabots-paille', { T: 15 });
    ok(systeme.equiper(a, sabots.uid)); ok(systeme.equiper(a, donner(a, 'ceinture-exigeante')[0]!));
    donner(a, 'poivre');
    forcer(false, true);
    expect(systeme.assaisonner(a, sabots.uid, 'poivre')).toMatchObject({ reussite: 'ratee' });
    expect(a.equipement.ceinture).toBeUndefined();
  });
  it('refuse : niveau, Fève, objet sans caractéristique, épice absente', () => {
    const feve = donner(a, 'feve-terroir')[0]!, ane = donner(a, 'ane')[0]!, toque = donner(a, 'toque-paille')[0]!;
    donner(a, 'poivre'); donner(a, 'farine');
    expect(refus(systeme.assaisonner(a, feve, 'poivre'))).toMatch(/Fève/);
    expect(refus(systeme.assaisonner(a, ane, 'poivre'))).toMatch(/caractéristiques/);
    expect(refus(systeme.assaisonner(a, 'farine', 'poivre'))).toMatch(/équipement/);
    expect(refus(systeme.assaisonner(a, toque, 'farine'))).toMatch(/épice/);
    a.niveau = 29;
    expect(refus(systeme.assaisonner(a, toque, 'poivre'))).toMatch(/niveau 30/);
    expect(systeme.compter(a, 'poivre')).toBe(1);
  });
});

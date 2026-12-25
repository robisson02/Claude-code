// Les sauvegardes : saines, anciennes, abîmées, venues du prototype. Rien de sain ne change, aucun artisan ne se perd.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { systeme } from '../../src/systeme';
import { installer } from '../../src/donnees';
import { construire } from '../../src/donnees/charge';
import { jeu } from '../../src/noyau/jeu';
import { stockage } from '../../src/noyau/stockage';
import { lireAbime } from '../../src/systeme/sauvegarde';
import type { Artisan, Compte } from '../../src/types/etat';
import { aller, clair, creer, donner, fichiers, ok, preparer } from './contenu';

let compte: Compte;
beforeEach(() => { compte = preparer(); });
const copie = <T>(x: T): T => JSON.parse(JSON.stringify(x)) as T;
const charger = (x: unknown) => { const r = systeme.chargerCompte(x); return { ...r, notes: r.reparations.map(clair) }; };

/** Un compte bien rempli : deux artisans équipés, des quêtes, des métiers, une annonce, un donjon commencé. */
function compteRempli(): Compte {
  const a = creer(compte, { niveau: 30 }), b = creer(compte, { nom: 'Praline', classe: 'patissorcier', niveau: 12, sexe: 'f' });
  ok(systeme.definirBrigade(compte, [a.id, b.id]));
  ok(systeme.placerPoint(a, 'T', 30));
  ok(systeme.placerPoint(a, 'victuailles', 12));
  systeme.repartir(b);
  donner(a, 'farine', 12); donner(a, 'poil', 3); donner(a, 'soupe', 2); donner(a, 'cle-moulin'); donner(a, 'poivre', 4); donner(a, 'meule');
  for (const ref of ['toque-paille', 'sabots-paille', 'bague-paille', 'feve-terroir']) ok(systeme.equiper(a, donner(a, ref)[0]!));
  donner(a, 'grande-toque', 1, 'autre');
  a.ble = 420;
  ok(systeme.assaisonner(a, a.sac.find(o => o.ref === 'grande-toque')!.uid, 'poivre'));
  for (const q of ['q-tuer', 'q-principale']) ok(systeme.accepterQuete(compte, a, q));
  systeme.signaler(compte, { type: 'monstre-vaincu', monstre: 'mulot', n: 2 });
  ok(systeme.fabriquer(compte, a, 'fournee', 2));
  ok(systeme.utiliserObjet(compte, a, 'soupe'));
  ok(systeme.deposer(compte, a, 'poil', 2));
  ok(systeme.deposerBle(compte, a, 50));
  ok(systeme.mettreEnVente(compte, a, 'meule', 1, 700));
  systeme.avancerTemps(compte, 90);
  ok(systeme.entrerDonjon(compte, 'moulin', 0));
  systeme.changerOptions(compte, { rythmeXp: 3, minuteur: false });
  return compte;
}

describe('sauvegarde saine', () => {
  it('se recharge telle quelle, sans réparation', () => {
    const avant = copie(compteRempli()), r = charger(copie(avant));
    expect(r.notes).toEqual([]);
    expect(copie(r.compte)).toEqual(avant);
  });
  it('en texte JSON aussi, et deux fois de suite', () => {
    const avant = copie(compteRempli()), un = charger(JSON.stringify(avant));
    expect(un.notes).toEqual([]);
    expect(copie(charger(JSON.stringify(un.compte)).compte)).toEqual(avant);
  });
  it('ne touche pas à l\'objet qu\'on lui donne', () => {
    const x = copie(compteRempli()) as unknown as { artisans: { niveau: unknown }[] };
    x.artisans[0]!.niveau = 'douze';
    const avant = JSON.stringify(x);
    systeme.chargerCompte(x);
    expect(JSON.stringify(x)).toBe(avant);
  });
  it('un compte neuf, encore sans artisan, est sain', () => {
    expect(charger(copie(systeme.nouveauCompte())).notes).toEqual([]);
  });
});

describe('sauvegarde illisible ou absente', () => {
  it.each([[null], [undefined], ['']])('rien (%s) : un compte neuf, sans bruit', x => {
    const r = charger(x);
    expect(r.notes).toEqual([]);
    expect(r.compte.artisans).toEqual([]);
    expect(r.compte.version).toBe(3);
  });
  it.each([['pas du json'], [42], [true], [[]], ['[1, 2'], [{}], ['"texte"']])('%j : une nouvelle partie, dite au joueur', x => {
    const r = charger(x);
    expect(r.compte.artisans).toEqual([]);
    expect(r.compte.options.rythmeXp).toBe(1);
    expect(r.notes.join()).toMatch(/illisible/);
  });
});

describe('sauvegarde coupée', () => {
  it('coupée n\'importe où après le premier artisan, elle garde cet artisan et reste jouable', () => {
    const texte = JSON.stringify(compteRempli()), debut = texte.indexOf('"artisans"');
    for (let k = 1; k <= 60; k++) {
      const coupe = texte.slice(0, debut + Math.floor((texte.length - debut) * k / 61)), r = charger(coupe);
      expect(r.notes.length, `coupure ${k}`).toBeGreaterThan(0);
      if (!/"artisans":\[\{"id":"[^"]+","nom":"[^"]+"/.test(coupe)) continue;
      expect(r.compte.artisans[0]!.nom).toBe('Mie');
      for (const a of r.compte.artisans) verifierArtisan(a);
      expect(charger(copie(r.compte)).notes, `coupure ${k} : la réparation tient`).toEqual([]);
    }
  });
  it('coupée en deux : les objets d\'avant la cassure sont là', () => {
    const texte = JSON.stringify(compteRempli()), r = charger(texte.slice(0, texte.indexOf('"uid":"poil"')));
    expect(r.notes[0]).toMatch(/abîmée/);
    expect(r.compte.artisans[0]).toMatchObject({ nom: 'Mie', niveau: 30, classe: 'levainqueur' });
    expect(systeme.compter(r.compte.artisans[0]!, 'farine')).toBe(8);
    expect(r.compte.brigade).toEqual([r.compte.artisans[0]!.id]);
  });
  it('le lecteur tolérant lit le JSON sain comme JSON.parse', () => {
    const x = compteRempli();
    expect(lireAbime(JSON.stringify(x))).toEqual(copie(x));
    expect(lireAbime('{"a":[1,2,{"b":"c\\"d"}],"e":-1.5e3,"f":nu')).toEqual({ a: [1, 2, { b: 'c"d' }], e: -1500 });
    expect(lireAbime('{"a":12')).toEqual({});
    expect(lireAbime('{"a":12,"__proto__":{"x":1}}')).toEqual({ a: 12 });
  });
});

function verifierArtisan(a: Artisan): void {
  expect(a.niveau).toBeGreaterThanOrEqual(1);
  expect(a.niveau).toBeLessThanOrEqual(200);
  expect(a.xp).toBeGreaterThanOrEqual(systeme.xpNiveau(a.niveau));
  const c = systeme.caracteristiques(a);
  expect(c.capital.reste).toBeGreaterThanOrEqual(0);
  expect(a.victuailles).toBeGreaterThanOrEqual(1);
  expect(a.victuailles).toBeLessThanOrEqual(c.victuaillesMax);
  expect(a.ble).toBeGreaterThanOrEqual(0);
  expect(JSON.stringify(c)).not.toMatch(/null|NaN/);
  expect(systeme.preparerCombat(a, 'ia').sorts.length).toBeGreaterThan(0);
  expect(new Set(a.sac.map(o => o.uid)).size).toBe(a.sac.length);
  for (const o of a.sac) expect(o.n).toBeGreaterThanOrEqual(1);
}

describe('valeurs folles', () => {
  type Fou = Record<string, unknown> & { niveau: unknown; sac: Record<string, unknown>[]; capital: { affinites: Record<string, unknown>; victuailles: unknown }; equipement: Record<string, Record<string, unknown>> };
  const abimer = (f: (a: Fou, c: Record<string, unknown> & { monde: Record<string, unknown> }) => void) => { const c = copie(compteRempli()) as unknown as { artisans: Fou[] } & Record<string, unknown> & { monde: Record<string, unknown> }; f(c.artisans[0]!, c); return charger(c); };

  it.each([['NaN', null], ['négatif', -50], ['texte', 'beaucoup'], ['objet', {}], ['infini', 1e999]])('chaque nombre de l\'artisan à %s : réparé, dit, et stable', (_, v) => {
    for (const champ of ['niveau', 'xp', 'ble', 'victuailles', 'tempsDeJeu']) {
      const r = abimer(a => { a[champ] = v; }), a = r.compte.artisans[0]!;
      verifierArtisan(a);
      expect(a.nom).toBe('Mie');
      if (champ === 'niveau' || champ === 'xp') expect(a.niveau).toBe(30);
      if (champ === 'niveau' || champ === 'ble') expect(r.notes.length, champ).toBeGreaterThan(0);
      expect(charger(copie(r.compte)).notes).toEqual([]);
      compte = preparer();
    }
  });
  it('des Victuailles négatives laissent 1 Victuaille, pas la mort', () => {
    expect(abimer(a => { a.victuailles = -8; }).compte.artisans[0]!.victuailles).toBe(1);
  });
  it('niveau et expérience perdus ensemble : le niveau se retrouve par les points et l\'équipement porté', () => {
    const r = abimer(a => { a.niveau = null; a.xp = null; });
    expect(r.compte.artisans[0]!.niveau).toBeGreaterThanOrEqual(9);
    expect(systeme.caracteristiques(r.compte.artisans[0]!).affinites.T).toBeGreaterThanOrEqual(30);
    expect(r.notes.join()).toMatch(/niveau était illisible/);
  });
  it('plus de points que le niveau n\'en donne : tous rendus', () => {
    const r = abimer(a => { a.capital.affinites.T = 999; });
    expect(systeme.caracteristiques(r.compte.artisans[0]!).capital).toMatchObject({ disponible: 145, utilise: 0, reste: 145 });
    expect(r.notes.join()).toMatch(/à replacer/);
  });
  it('quantités impossibles, piles en double, équipement en double, jets hors fourchette', () => {
    const r = abimer(a => {
      a.sac = [{ uid: 'farine', ref: 'farine', n: 5 }, { uid: 'x', ref: 'farine', n: 2 }, { uid: 'poil', ref: 'poil', n: -4 }, { uid: 'sel', ref: 'sel', n: null }, { uid: 'anneau-sel#1', ref: 'anneau-sel', n: 1, stats: { victuailles: 9999 } },
        { uid: 'anneau-sel#1', ref: 'anneau-sel', n: 3, stats: { victuailles: 24 } }, { n: 4 }, 'n\'importe quoi' as never];
    }), sac = r.compte.artisans[0]!.sac, anneaux = sac.filter(o => o.ref === 'anneau-sel');
    expect(sac.find(o => o.ref === 'farine')).toEqual({ uid: 'farine', ref: 'farine', n: 7 });
    expect(sac.some(o => o.ref === 'poil')).toBe(false);
    expect(sac.find(o => o.ref === 'sel')!.n).toBe(1);
    expect(anneaux.map(o => o.stats)).toEqual([{ victuailles: 30 }, { victuailles: 24 }]);
    expect(new Set(anneaux.map(o => o.uid)).size).toBe(2);
    expect(anneaux.every(o => o.n === 1)).toBe(true);
    expect(r.notes.join()).toMatch(/Sac de Mie/);
  });
  it('un équipement au mauvais endroit revient au sac', () => {
    const r = abimer(a => { a.equipement.ceinture = a.equipement.toque!; delete a.equipement.toque; }), a = r.compte.artisans[0]!;
    expect(a.equipement.ceinture).toBeUndefined();
    expect(a.sac.filter(o => o.ref === 'toque-paille')).toHaveLength(1);
    expect(r.notes.join()).toMatch(/mal rangé/);
  });
  it('des artisans au même numéro, une brigade et un meneur impossibles', () => {
    const r = abimer((a, c) => { (c.artisans as Fou[])[1]!.id = a.id; c.brigade = ['inconnu', a.id, a.id]; c.actif = 99; });
    expect(r.compte.artisans).toHaveLength(2);
    expect(new Set(r.compte.artisans.map(a => a.id)).size).toBe(2);
    expect(r.compte.brigade).toEqual([r.compte.artisans[0]!.id]);
    expect(systeme.artisanActif(r.compte)).toBe(r.compte.artisans[0]);
  });
  it('qui savait déjà son chef-d\'œuvre le garde ; après, il s\'apprend avec sa quête', () => {
    const chef = (r: Compte): boolean[] => r.artisans.map(a => systeme.sortsConnus(a).find(s => s.emplacement === 16)!.debloque), artisans = [{ nom: 'Mie', classe: 'levainqueur', niveau: 200 }, { nom: 'Croûton', classe: 'levainqueur', niveau: 199 }];
    const ancienne = charger({ version: 2, artisans });
    expect(ancienne.compte.artisans.map(a => a.chefDoeuvre)).toEqual([true, undefined]);
    expect(chef(ancienne.compte)).toEqual([true, false]);
    // Relu dans la version d'aujourd'hui, il le garde ; mais ni un compte neuf ni un champ inventé ne le donnent
    expect(chef(charger(copie(ancienne.compte)).compte)).toEqual([true, false]);
    expect(chef(charger({ version: 3, artisans }).compte)).toEqual([false, false]);
    expect(chef(charger({ version: 3, artisans: [{ ...artisans[0], chefDoeuvre: 'oui' }] }).compte)).toEqual([false]);
  });
  it('un artisan presque vide est gardé et complété', () => {
    const r = charger({ version: 2, artisans: [{ nom: 'Miette', classe: 'patissorcier' }, { niveau: 40 }] });
    expect(r.compte.artisans.map(a => [a.nom, a.classe, a.niveau])).toEqual([['Miette', 'patissorcier', 1], [expect.any(String), 'levainqueur', 40]]);
    for (const a of r.compte.artisans) verifierArtisan(a);
    expect(charger(copie(r.compte)).notes).toEqual([]);
  });
  it('un monde abîmé retrouve une forme sûre', () => {
    const r = abimer((_, c) => {
      Object.assign(c.monde, {
        temps: 'midi', fours: 'aucun', recoltes: { 'prairie.champ': { '1,1': 1e12, '2,2': 'jamais', '3,3': 100 } }, groupes: { 'prairie.champ': [{ uid: 'g' }, null, { uid: 'h', case: [1, 1], membres: [{ monstre: 'mulot', niveau: 2 }], depuis: 9e9 }] },
        concours: null, serviceSansFin: { meilleurEtage: -3, enCours: { etage: 'haut' } }, commandeDuJour: 7, donjonsFinis: { moulin: { fois: 'x' } }, moineau: 3
      });
      Object.assign(c, { options: { rythmeXp: 50, volumeSons: 9, qualite: 'basse' }, compteurs: { combats: 'x', victoires: -2 }, succes: { 's-zone': { obtenu: null } }, bestiaire: { mulot: null }, gardeManger: null, objetsVus: { farine: 1, sel: 0 } });
    }), m = r.compte.monde;
    expect(m.temps).toBeGreaterThan(0);
    expect(m.fours).toEqual([]);
    expect(m.recoltes).toEqual({ 'prairie.champ': { '3,3': 100 } });
    expect(m.groupes['prairie.champ']).toEqual([{ uid: 'h', case: [1, 1], membres: [{ monstre: 'mulot', niveau: 2 }], depuis: m.temps }]);
    expect(m.concours).toEqual({ cote: 1000, victoires: 0, defaites: 0, serie: 0 });
    expect(m.serviceSansFin).toEqual({ meilleurEtage: 0 });
    expect(m.donjonsFinis.moulin).toEqual({ fois: 1, meilleurDifficulte: 0, defis: [] });
    expect(m.moineau).toBeUndefined();
    expect(r.compte.options).toMatchObject({ rythmeXp: 1, volumeSons: systeme.nouveauCompte().options.volumeSons, qualite: 'basse' });
    expect(r.compte.compteurs).toEqual({ victoires: 0 });
    expect(r.compte.succes['s-zone']!.obtenu).toBe(m.temps);
    expect(r.compte.gardeManger).toEqual({ ble: 0, objets: [] });
    expect(r.compte.objetsVus).toEqual({ farine: true });
    expect(charger(copie(r.compte)).notes).toEqual([]);
  });
});

describe('contenu qui a changé', () => {
  const recharger = (changer: (f: ReturnType<typeof fichiers>) => void, x: unknown) => { const f = fichiers(); changer(f); installer(construire(f)); return charger(copie(x)); };
  const sans = (f: ReturnType<typeof fichiers>, chemin: string, ...ids: string[]) => { f[chemin] = (f[chemin] as { id: string }[]).filter(x => !ids.includes(x.id)); };

  it('objets et quêtes disparus : mis de côté, puis rendus s\'ils reviennent', () => {
    const avant = compteRempli(), a = avant.artisans[0]!;
    const r = recharger(f => { sans(f, 'communs/objets.json', 'farine', 'toque-paille'); sans(f, 'zones/prairie/quetes.json', 'q-tuer'); }, avant), b = r.compte.artisans[0]!;
    expect(b.sac.some(o => o.ref === 'farine')).toBe(false);
    expect(b.equipement.toque).toBeUndefined();
    expect(b.quetes['q-tuer']).toBeUndefined();
    expect(b.quetes['q-principale']).toEqual(a.quetes['q-principale']);
    expect(r.notes.join()).toMatch(/n'existe plus/);
    verifierArtisan(b);
    expect(charger(copie(r.compte)).notes, 'une seule fois').toEqual([]);

    const retour = recharger(() => {}, r.compte), c = retour.compte;
    expect(c.gardeManger.objets.find(o => o.ref === 'farine')!.n).toBe(8);
    expect(c.gardeManger.objets.find(o => o.ref === 'toque-paille')!.stats).toEqual(a.equipement.toque!.stats);
    expect(c.artisans[0]!.quetes['q-tuer']).toMatchObject({ etat: 'encours', compteurs: [0] });
    expect(c).not.toHaveProperty('misDeCote');
    expect(retour.notes.join()).toMatch(/existe de nouveau/);
  });
  it('une étape disparue : la quête reprend au début ; la fiche d\'un objet resserrée : le jet suit', () => {
    const avant = compteRempli(), a = avant.artisans[0]!;
    systeme.signaler(avant, { type: 'pnj-parle', pnj: 'marchande' });
    expect(a.quetes['q-principale']!.etape).toBe('chasser');
    const r = recharger(f => {
      const q = (f['zones/prairie/quetes.json'] as { id: string; etapes: { id: string }[] }[]).find(x => x.id === 'q-principale')!;
      q.etapes[1]!.id = 'traquer';
      (f['communs/objets.json'] as { id: string; equipement: { stats: Record<string, [number, number]> } }[]).find(o => o.id === 'sabots-paille')!.equipement.stats = { T: [2, 4], victuailles: [5, 5] };
    }, avant), b = r.compte.artisans[0]!;
    expect(b.quetes['q-principale']!.etape).toBe('dire');
    expect(b.equipement.sabots!.stats).toEqual({ T: 4, victuailles: 5 });
  });
  it('sans contenu chargé, rien n\'est mis de côté', () => {
    const avant = copie(compteRempli());
    installer(construire({}));
    const r = charger(copie(avant));
    expect(r.compte.artisans[0]!.sac.map(o => o.ref)).toEqual(avant.artisans[0]!.sac.map(o => o.ref));
    expect(Object.keys(r.compte.artisans[0]!.quetes)).toEqual(Object.keys(avant.artisans[0]!.quetes));
    expect(r.compte).not.toHaveProperty('misDeCote');
  });
  it('un lieu disparu ramène au début ; une salle sans visite, à la porte du donjon', () => {
    const avant = compteRempli();
    delete avant.monde.donjonEnCours;
    aller(avant.artisans[0]!, 'prairie.moulin-2');
    aller(avant.artisans[1]!, 'ile-perdue.plage');
    const r = charger(avant);
    expect(r.compte.artisans[0]!.position).toMatchObject({ carte: 'prairie.porte', case: [5, 5] });
    expect(r.compte.artisans[1]!.position.carte).toBe('prairie.village');
    expect(r.notes.join()).toMatch(/n'existe plus/);
  });
});

describe('ancien prototype', () => {
  const PROTO = {
    profil: {
      nom: 'Rémi', classe: 'patissorcier', sexe: 'f', peau: '#8d5a3a', poils: '#20160f', niveau: 7, xp: 40 * 21 + 20 * 91 + 700, ble: 315, sac: { 'pain-de-route': 9, 'sac.farine': 4, 'objet-perdu': 2 },
      carac: { affinites: { F: 0, E: 20, T: 0, S: 0, C: 0 }, victuailles: 6 }, choix: { 1: 'declinaison', 2: 'base', x: 'base' }, combats: 12, victoires: 10, monde: { ile: 'bac-farine', fours: { 'bac-farine': true }, visitees: {} }
    }, reglages: { minuteur: false, accelere: true, bonus: 'ristourne' }
  };

  it('garde le nom, la classe, le niveau, l\'avance, le Blé, les points, le sac et les réglages', () => {
    const { compte: c, notes } = charger(PROTO), a = c.artisans[0]!;
    expect(a).toMatchObject({ nom: 'Rémi', classe: 'patissorcier', niveau: 7, ble: 315, capital: { affinites: { E: 20 }, victuailles: 6 } });
    expect(a.apparence).toMatchObject({ sexe: 'f', peau: '#8d5a3a', cheveux: '#20160f' });
    const part = (a.xp - systeme.xpNiveau(7)) / (systeme.xpNiveau(8) - systeme.xpNiveau(7));
    expect(part).toBeGreaterThan(0.54);
    expect(part).toBeLessThan(0.58);
    expect(systeme.compter(a, 'pain-de-route')).toBe(9);
    expect(systeme.compter(a, 'farine')).toBe(4);
    expect(a.sorts[1]).toBe('declinaison');
    expect(c.compteurs).toMatchObject({ combats: 12, victoires: 10 });
    expect(c.options).toMatchObject({ minuteur: false, accelerer: true, bonusCommande: 'ristourne' });
    expect(notes.join()).toMatch(/Rémi/);
    expect(charger(copie(c)).notes).toEqual([]);
    verifierArtisan(a);
  });
  it('se retrouve par la clé de stockage, une fois demandé', () => {
    vi.spyOn(stockage, 'ancien').mockReturnValue(PROTO);
    expect(systeme.importerAncien()!.compte.artisans[0]!.nom).toBe('Rémi');
    vi.spyOn(stockage, 'ancien').mockReturnValue(null);
    expect(systeme.importerAncien()).toBeNull();
  });
  it('même presque vide ou fou, il donne un artisan', () => {
    for (const profil of [{}, { niveau: -3, xp: NaN, ble: 'x', carac: 4, sac: [], choix: null, monde: 0 }, { xp: 1e9 }, { niveau: 5000 }]) {
      const { compte: c } = charger({ profil });
      expect(c.artisans).toHaveLength(1);
      verifierArtisan(c.artisans[0]!);
    }
  });
});

describe('avec le jeu', () => {
  it('jeu.charger lit une sauvegarde abîmée et rend un compte jouable', () => {
    const x = copie(compteRempli()) as unknown as { artisans: { ble: unknown }[] };
    x.artisans[0]!.ble = 'riche';
    vi.spyOn(stockage, 'lire').mockReturnValue(x);
    expect(jeu.charger().map(clair).join()).toMatch(/Blé/);
    expect(jeu.artisan.nom).toBe('Mie');
    systeme.gagnerXp(jeu.compte, jeu.artisan, 10);
  });
  it('la copie de secours prend le relais quand la sauvegarde est illisible, ou quand elle n\'a plus personne', () => {
    const bonne = JSON.stringify(compteRempli()), vide = JSON.stringify({ ...JSON.parse(bonne), artisans: 'miettes' });
    const ouvrir = (principale: string | null, secours: string | null): string => {
      vi.restoreAllMocks(); vi.stubGlobal('localStorage', { getItem: (k: string) => (k === 'orvane.compte' ? principale : k === 'orvane.compte.secours' ? secours : null), setItem: () => {}, removeItem: () => {} });
      const dit = jeu.charger().map(clair).join('\n'); vi.unstubAllGlobals(); return dit;
    };
    for (const cassee of [bonne.slice(0, 40), vide]) { expect(ouvrir(cassee, bonne)).toMatch(/^Ta sauvegarde était abîmée\. Sa copie de secours/); expect(jeu.artisan.nom).toBe('Mie'); }
    // Une bonne sauvegarde ne regarde pas la copie ; une copie sans personne ne sert à rien ; une partie toute neuve ne se plaint pas
    expect(ouvrir(bonne, vide)).not.toMatch(/secours/); expect(jeu.artisan.nom).toBe('Mie');
    expect(ouvrir(vide, vide)).not.toMatch(/secours/); expect(jeu.compte.artisans).toEqual([]);
    expect(ouvrir(null, null)).toBe(''); expect(jeu.compte.artisans).toEqual([]);
  });
});

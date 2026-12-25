// L'Implantation : le nid du Moineau-Prix qui monte, les gestes qui font vivre le marché, l'étal aux volets baissés, et l'oiseau qu'on va défier.
import { beforeEach, describe, expect, it } from 'vitest';
import { systeme } from '../../src/systeme';
import { combat } from '../../src/combat';
import { E } from '../../src/combat/interne';
import { D } from '../../src/donnees';
import type { Fichiers } from '../../src/donnees/charge';
import { IMPLANTATION } from '../../src/systeme/constantes';
import type { BossDef, BoutiqueDef, ObjetDef, PnjDef, ZoneDef } from '../../src/types/contenu';
import type { Artisan, Compte } from '../../src/types/etat';
import { aller, clair, creer, donner, messages, ok, preparer, refus } from './contenu';

const JOURNEE = 1440, VILLE = 'grand-etal.place';
/** Grand-Étal, ses deux étals et son moineau, ajoutés au monde d'essai. L'Épicerie est une boutique commune : on la trouve aussi dans la Prairie. */
function grandEtal(f: Fichiers): void {
  const zone = f['zones/prairie/zone.json'] as ZoneDef, [meunier] = f['zones/prairie/boss.json'] as BossDef[], [badaud] = f['zones/caverne/pnj.json'] as PnjDef[];
  const marchand = (id: string, boutique: string): PnjDef => ({ ...badaud!, id, nom: id, carte: VILLE, role: 'marchand', boutique });
  f['zones/grand-etal/zone.json'] = { ...zone, id: 'grand-etal', nom: 'Grand-Étal', niveaux: null, cartes: [{ ...zone.cartes[0]!, id: VILLE }], donjons: [], monstres: [], rares: [] };
  f['zones/grand-etal/pnj.json'] = [marchand('henri', 'epicerie'), marchand('sacha', 'sucrerie'), { ...badaud!, id: 'badaud', carte: VILLE }];
  f['zones/grand-etal/boutiques.json'] = [{ id: 'sucrerie', nom: 'La Sucrerie', articles: [{ objet: 'pain-de-route' }], rachete: 'tout' } satisfies BoutiqueDef];
  f['zones/grand-etal/objets.json'] = [{ ...(f['communs/objets.json'] as ObjetDef[]).find(o => o.id === 'meule')!, id: 'brindille-d-embrouille' }];
  f['zones/grand-etal/boss.json'] = [{
    ...meunier!, id: 'moineau-prix', zone: 'grand-etal', niveaux: [1, 200], mecanique: 'moineau-prix', gardes: [], defis: [], butin: [{ objet: 'brindille-d-embrouille', taux: 100, n: [2, 3] }]
  } satisfies BossDef];
}

let compte: Compte, a: Artisan;
/** `battu` : le chapitre est fini, le Moineau-Prix s'est déjà envolé une fois. */
const poser = (changer: (f: Fichiers) => void = grandEtal, battu = true): void => {
  compte = preparer(changer);
  a = creer(compte, { niveau: 10 });
  a.ble = 5000;
  aller(a, VILLE);
  if (battu) systeme.signaler(compte, { type: 'boss-vaincu', boss: 'moineau-prix', zone: 'grand-etal' });
};
beforeEach(() => poser());
const jours = (n: number): void => { for (let i = 0; i < n; i++) systeme.avancerTemps(compte, JOURNEE); };
const vue = () => systeme.implantation(compte)!;
const finir = (): void => jours(IMPLANTATION.plein / IMPLANTATION.parJour);
const parler = (pnj: string) => { const d = systeme.dialogue(compte, a, D.pnj(pnj)), n = systeme.noeudDialogue(compte, a, d)!; return { d, reponses: n.reponses, nid: d.noeuds.find(x => x.id === 'implantation') }; };
/** Le combat, avec de quoi savoir d'avance qui gagne. */
function combattre(gagne: boolean) {
  const c = systeme.combatImplantation(compte)!, rang = (y: number) => [2, 3, 4, 5].map(x => [x, y] as [number, number]);
  const etat = combat.creerCombat({
    carte: { nom: 'Beffroi', lignes: Array<string>(12).fill('.'.repeat(12)), departs: [{ artisans: rang(9), monstres: rang(3) }] }, artisans: systeme.brigade(compte).map(x => systeme.preparerCombat(x, 'ia')),
    monstres: c.monstres, boss: D.boss(c.contexte.boss!).mecanique, graine: 3, options: { commande: 'aucune', ...c.options }
  });
  for (const x of E(etat).combattants) if (x.camp === 'artisans') x.victuailles = x.victuaillesMax = 9000; else x.victuailles = 1;
  ok(combat.commencer(etat));
  if (!gagne) for (const x of systeme.brigade(compte)) ok(combat.abandonner(etat, x.id));
  for (let i = 0; i < 400 && !etat.resultat; i++) combat.iaJoue(etat, combat.actif(etat)!);
  return systeme.finDeCombat(compte, etat, c.contexte);
}

describe('avant la fin du chapitre', () => {
  it('rien ne bouge : ni nid, ni volets, et l\'histoire peut lancer son combat', () => {
    poser(grandEtal, false);
    jours(30);
    expect(systeme.implantation(compte)).toBeNull();
    expect(compte.monde.moineau).toBeUndefined();
    ok(systeme.acheter(compte, a, 'sucrerie', 'pain-de-route', 1));
    expect(parler('sacha').nid).toBeUndefined();
    expect(systeme.combatImplantation(compte)!.monstres[0]).toMatchObject({ uid: 'moineau-prix', niveau: 10 });
    expect(messages().join()).not.toMatch(/Moineau/);
  });
  it('un monde sans Grand-Étal, ou sans marchand, n\'en souffre pas', () => {
    poser(() => {});
    jours(30);
    expect(systeme.implantation(compte)).toBeNull();
    expect(systeme.combatImplantation(compte)).toBeNull();
    poser(f => { grandEtal(f); f['zones/grand-etal/pnj.json'] = []; });
    finir();
    expect(vue()).toMatchObject({ fini: true, ferme: null });
    expect(systeme.combatImplantation(compte)).not.toBeNull();
  });
});

describe('le nid', () => {
  it('gagne dix brindilles par jour de jeu, prévient à la moitié, et s\'arrête à cent', () => {
    expect(vue()).toMatchObject({ nid: 0, plein: 100, fini: false, ferme: null });
    // Jusqu'à la dernière minute du jour, rien.
    systeme.avancerTemps(compte, JOURNEE - compte.monde.temps % JOURNEE - 60);
    expect(vue().nid).toBe(0);
    systeme.avancerTemps(compte, 60);
    expect(vue().nid).toBe(10);
    jours(3);
    expect(messages().filter(m => /moitié de son nid/.test(m))).toHaveLength(0);
    jours(1);
    expect(vue().nid).toBe(50);
    jours(5);
    expect(vue()).toMatchObject({ nid: 100, fini: true });
    jours(4);
    expect(vue().nid).toBe(100);
    expect(messages().filter(m => /moitié de son nid/.test(m))).toHaveLength(1);
    expect(messages().filter(m => /a fini son nid/.test(m))).toHaveLength(1);
  });
  it('chaque geste du marché lui en retire, une seule fois par jour', () => {
    jours(5);
    donner(a, 'farine', 60);
    const gestes: [string, () => unknown][] = [
      ['fabriquer', () => ok(systeme.fabriquer(compte, a, 'fournee', 1))], ['acheter', () => ok(systeme.acheter(compte, a, 'epicerie', 'farine', 1))],
      ['vendre', () => ok(systeme.vendre(compte, a, a.sac.find(o => o.ref === 'farine')!.uid, 1))], ['livrer', () => ok(systeme.livrerCommande(compte, a, new Date(2026, 0, 1)))]
    ];
    let reste = 50;
    for (const [id, geste] of gestes) {
      expect(vue().gestes.find(g => g.id === id)!.fait, id).toBe(false);
      geste();
      reste -= IMPLANTATION.gestes[id as keyof typeof IMPLANTATION.gestes];
      expect(vue().nid, id).toBe(reste);
      expect(vue().gestes.find(g => g.id === id)!.fait, id).toBe(true);
      if (id !== 'livrer') geste();
      expect(vue().nid, `${id}, deux fois`).toBe(reste);
    }
    expect(vue().texte).toMatch(/tout fait aujourd'hui/);
    // Le lendemain, tout recommence.
    jours(1);
    expect(vue().nid).toBe(reste + 10);
    expect(vue().gestes.some(g => g.fait)).toBe(false);
    gestes[0]![1]();
    expect(vue().nid).toBe(reste + 8);
  });
  it('compte aussi ce qui se vend et s\'achète au Comptoir, et ne descend pas sous zéro', () => {
    jours(1);
    const [uid] = donner(a, 'farine', 5), article = systeme.articlesDuComptoir(compte)[0]!;
    ok(systeme.acheterAuComptoir(compte, a, article.objet.id, 1));
    expect(vue().nid).toBe(8);
    ok(systeme.mettreEnVente(compte, a, uid!, 5, 1));
    expect(vue().gestes.find(g => g.id === 'vendre')!.fait).toBe(false);
    for (let i = 0; i < 20 && !vue().gestes.find(g => g.id === 'vendre')!.fait; i++) systeme.avancerTemps(compte, 60);
    expect(vue().nid).toBe(6);
    compte.monde.moineau!.progression = 1;
    donner(a, 'farine', 2);
    ok(systeme.fabriquer(compte, a, 'fournee', 1));
    expect(vue().nid).toBe(0);
  });
  it('même en faisant tout, chaque jour, il finit par revenir ; sans rien faire, en dix jours', () => {
    donner(a, 'farine', 400);
    let n = 0;
    for (; n < 60 && !vue().fini; n++) {
      ok(systeme.fabriquer(compte, a, 'fournee', 1));
      ok(systeme.acheter(compte, a, 'epicerie', 'pain-de-route', 1));
      ok(systeme.vendre(compte, a, a.sac.find(o => o.ref === 'farine')!.uid, 1));
      jours(1);
    }
    expect(n).toBeGreaterThan(20);
    expect(n).toBeLessThan(30);
  });
});

describe('le nid fini', () => {
  beforeEach(finir);
  it('un seul étal baisse ses volets : il ne vend plus, il rachète encore', () => {
    const ferme = vue().ferme!, autre = ferme.boutique === 'sucrerie' ? 'epicerie' : 'sucrerie';
    expect(messages().join()).toContain(`« ${ferme.nom} » baisse ses volets`);
    const etal = systeme.boutique(ferme.boutique);
    expect(etal.articles.every(x => !x.possible && /Volets baissés/.test(x.raison!))).toBe(true);
    expect(etal.rachete).toBe('tout');
    expect(refus(systeme.acheter(compte, a, ferme.boutique, 'pain-de-route', 1))).toMatch(/Volets baissés/);
    ok(systeme.vendre(compte, a, a.sac.find(o => o.ref === 'pain-de-route')!.uid, 1));
    ok(systeme.acheter(compte, a, autre, 'pain-de-route', 1));
  });
  it('chaque semaine de jeu, c\'est le tour d\'un autre ; une boutique commune reste ouverte ailleurs', () => {
    const premier = vue().ferme!.boutique;
    jours(7);
    expect(vue().ferme!.boutique).not.toBe(premier);
    expect(messages().filter(m => /change de serrure/.test(m))).toHaveLength(1);
    if (vue().ferme!.boutique !== 'epicerie') jours(7);
    expect(vue().ferme!.boutique).toBe('epicerie');
    refus(systeme.acheter(compte, a, 'epicerie', 'pain-de-route', 1));
    aller(a, 'prairie.village');
    ok(systeme.acheter(compte, a, 'epicerie', 'pain-de-route', 1));
  });
  it('les gestes n\'y changent plus rien', () => {
    donner(a, 'farine', 2);
    ok(systeme.fabriquer(compte, a, 'fournee', 1));
    expect(vue().nid).toBe(100);
  });
  it('le marchand gêné fait signe et propose le combat ; l\'autre envoie chez lui, le badaud ne sait rien', () => {
    const ferme = vue().ferme!, autre = ['henri', 'sacha'].find(p => p !== ferme.pnj)!, lui = parler(ferme.pnj);
    expect(systeme.marqueurPnj(compte, a, ferme.pnj)).toBe('etape');
    expect(systeme.marqueurPnj(compte, a, autre)).toBeNull();
    expect(lui.reponses[0]).toMatchObject({ texte: 'Des nouvelles du Moineau-Prix ?', vers: 'implantation' });
    const monter = lui.nid!.reponses[0]!;
    expect(systeme.executer(compte, a, monter.actions!).effets).toEqual([{ type: 'combat', groupe: ['moineau-prix'] }, { type: 'fin' }]);
    expect(lui.d.noeuds.some(n => n.id === lui.nid!.reponses[1]!.vers)).toBe(true);
    expect(clair(parler(autre).nid!.texte)).toContain(`« ${ferme.nom} » a les volets baissés`);
    expect(parler('badaud').nid).toBeUndefined();
  });
  it('le dernier étal de la ville ne ferme jamais, mais son marchand appelle quand même', () => {
    poser(f => { grandEtal(f); (f['zones/grand-etal/pnj.json'] as PnjDef[]).shift(); });
    finir();
    expect(vue()).toMatchObject({ fini: true, ferme: null });
    ok(systeme.acheter(compte, a, 'sucrerie', 'pain-de-route', 1));
    expect(parler('sacha').nid!.reponses[0]!.actions![0]).toMatchObject({ type: 'combat' });
  });
});

describe('le Moineau-Prix', () => {
  it('ne se laisse défier que le nid fini, au niveau de l\'artisan qui mène et à la taille de la brigade', () => {
    expect(systeme.combatImplantation(compte)).toBeNull();
    finir();
    const seul = systeme.combatImplantation(compte)!, b = creer(compte, { nom: 'Croûton', niveau: 30 });
    ok(systeme.definirBrigade(compte, [b.id, a.id]));
    const deux = systeme.combatImplantation(compte)!;
    expect(seul.monstres[0]!.niveau).toBe(10);
    expect(deux.monstres[0]!.niveau).toBe(systeme.brigade(compte)[0]!.niveau);
    const part = (m: { victuaillesMax: number; niveau: number }) => m.victuaillesMax / combat.instancierMonstre(D.boss('moineau-prix'), m.niveau, 'x').victuaillesMax;
    expect(part(seul.monstres[0]!)).toBeCloseTo(0.45, 1);
    expect(part(deux.monstres[0]!)).toBeCloseTo(0.7, 1);
    expect(seul.contexte).toMatchObject({ boss: 'moineau-prix', carteId: VILLE });
  });
  it('vaincu, il s\'envole : nid vide, étal rouvert, brindilles dans le sac ; et tout recommence', () => {
    finir();
    const ferme = vue().ferme!;
    expect(combattre(true).victoire).toBe(true);
    expect(vue()).toMatchObject({ nid: 0, fini: false, ferme: null });
    expect(messages().join()).toContain(`« ${ferme.nom} » relève ses volets`);
    ok(systeme.acheter(compte, a, ferme.boutique, 'pain-de-route', 1));
    expect(systeme.compter(a, 'brindille-d-embrouille')).toBeGreaterThanOrEqual(2);
    expect(systeme.combatImplantation(compte)).toBeNull();
    jours(1);
    expect(vue().nid).toBe(10);
  });
  it('perdu : le nid reste là, et on peut revenir', () => {
    finir();
    expect(combattre(false).victoire).toBe(false);
    expect(vue()).toMatchObject({ nid: 100, fini: true });
    expect(systeme.combatImplantation(compte)).not.toBeNull();
  });
});

describe('la sauvegarde', () => {
  it('garde le nid, et un nid illisible repart de zéro sans rien casser', () => {
    jours(4);
    const recharge = (abimer: (c: Compte) => void = () => {}): Compte => { const c = JSON.parse(JSON.stringify(compte)) as Compte; abimer(c); return systeme.chargerCompte(c).compte; };
    const c = recharge();
    expect(c.monde.moineau).toEqual(compte.monde.moineau);
    systeme.avancerTemps(c, JOURNEE);
    expect(systeme.implantation(c)!.nid).toBe(50);
    for (const faux of [3, { progression: 'x' }, { progression: -5, semaine: 0, jour: 'hier' }, { progression: 40, semaine: 1 }, { progression: 1e9, semaine: 1e9, jour: 1e9 }]) {
      const x = recharge(k => { k.monde.moineau = faux as never; }), avant = systeme.implantation(x)!.nid;
      expect(avant).toBeGreaterThanOrEqual(0);
      expect(avant).toBeLessThanOrEqual(100);
      for (let i = 0; i < 2; i++) systeme.avancerTemps(x, JOURNEE);
      expect(systeme.implantation(x)!.nid, JSON.stringify(faux)).toBeGreaterThanOrEqual(Math.min(100, avant + 10));
    }
  });
});

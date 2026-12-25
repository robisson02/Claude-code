// L'écran d'exploration, sans image : la marche au doigt, et les habitants qui arrivent ou s'en vont quand leur moment vient.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { CarteJouable } from '../../src/types/api';
import type { Case, Direction } from '../../src/types/commun';
import type { Artisan, Compte } from '../../src/types/etat';

vi.mock('phaser', () => {
  const vide = (): unknown => new Proxy(class {}, { get: (o, k) => (k === 'prototype' || typeof k === 'symbol' ? (o as never)[k] : vide()) });
  return { default: {}, Scene: class {}, ...Object.fromEntries(['GameObjects', 'Renderer', 'Textures', 'Scale', 'TintModes', 'Display', 'Math', 'Game', 'BlendModes', 'Types'].map(n => [n, vide()])), WEBGL: 1 };
});
vi.mock('../../src/ui', () => { const rien = () => undefined; return { ui: new Proxy({}, { get: () => () => Promise.resolve() }), montrerRepere: rien, retenirAnnonces: rien, suivreRepere: rien, entete: rien, zoneLibre: rien }; });
vi.mock('../../src/audio', () => ({ son: new Proxy({}, { get: () => () => undefined }), GESTES: {}, pasPour: () => '' }));
vi.mock('../../src/rendu/artisan', () => ({ apparenceArtisan: async () => ({ hauteur: 80 }), artisanDePnj: () => ({}), oublierArtisans: () => undefined }));
vi.mock('../../src/rendu/images', async origine => ({ ...(await origine<object>()), chargerAtlas: async () => undefined }));

const { chargerDisque } = await import('../../outils/charge-disque');
chargerDisque();
const { Exploration } = await import('../../src/scenes/exploration');
const { monde } = await import('../../src/monde');
const { systeme } = await import('../../src/systeme');
const { jeu } = await import('../../src/noyau/jeu');

let t = 0;
/** Un pion qui marche vraiment, case après case, au rythme de l'horloge d'essai. */
class Marcheur {
  route: Case[] = []; debut = 0; fin: (() => void) | null = null; detruit = false; opacite = 1; allure = 1; regard: Direction = 'SO'; hausse = 0; cartouche = null; case: Case; cx: number; cy: number;
  constructor(readonly id: string, c: Case) { this.case = c; [this.cx, this.cy] = c; }
  get enMarche() { return this.route.length > 0; }
  get pieds() { return { x: this.cx, y: this.cy }; }
  prochaineCase(): Case { return this.route[0] ?? this.case; }
  bifurquer(chemin: readonly Case[]): Promise<void> {
    this.fin?.(); this.fin = null;
    const de = this.prochaineCase(), suite = chemin.filter((c, i) => i > 0 || c[0] !== de[0] || c[1] !== de[1]);
    if (!this.route.length) this.debut = t;
    this.route = [...(this.route.length ? [this.route[0]!] : []), ...suite];
    if (!this.route.length) return Promise.resolve();
    this.case = this.route[this.route.length - 1]!;
    return new Promise(f => { this.fin = f; });
  }
  avancer(): void { while (this.route.length && t - this.debut >= 200) { [this.cx, this.cy] = this.route.shift()!; this.debut += 200; if (!this.route.length) { const f = this.fin; this.fin = null; f?.(); } } }
  emporter(f: (p: number) => { alpha?: number }): Promise<void> { this.opacite = f(1).alpha ?? 1; return Promise.resolve(); }
  atterrir(): void { this.opacite = 1; }
  arreter(): void { if (this.route.length > 1) { this.route = [this.route[0]!]; this.case = this.route[0]!; } }
  etiquette(): void {} signal(): void {} regarderVers(): void {} orienter(): void {} anneau(): void {}
}
interface Dedans {
  carte: CarteJouable | null; moi: Marcheur | null; occupe: boolean; habitants: Map<string, { pion: Marcheur; case: Case }>; but: Case | null;
  aller(vers: Case, puis?: (() => void) | null, contre?: boolean | 'face'): boolean; rafraichir(): void; halte(): void; rhabiller(): Promise<void>; sortie(c: Case): void;
}
const tour = () => new Promise(f => setImmediate(f));
const passer = async (ms: number, e: Dedans) => { for (const fin = t + ms; t < fin;) { t += 50; e.moi?.avancer(); await tour(); } };

function ouvrir(compte: Compte, id: string, ou?: Case): { e: Dedans; pions: Map<string, Marcheur> } {
  jeu.installer(compte);
  const carte = monde.carte(id), pions = new Map<string, Marcheur>(), scene = { time: { get now() { return t; } } }, c = ou ?? carte.depart;
  for (const a of systeme.brigade(compte)) a.position = { carte: id, case: [...c], regard: 'SO' };
  const vue = {
    scene, pions, terrain: (q: Case) => carte.terrain[q[1]]?.[q[0]] ?? 'vide', flots: () => false, cache: () => false, point: (q: Case) => ({ x: q[0], y: q[1] }), decors: [],
    calques: { poser() {} }, camera: { suivre() {}, versPage: () => ({ x: 0, y: 0 }) },
    ajouter: (nom: string, _a: unknown, o: { case: Case }) => { const p = new Marcheur(nom, o.case); pions.set(nom, p); return p; }, retirer: (nom: string) => { const p = pions.get(nom); if (p) p.detruit = true; pions.delete(nom); }
  };
  const e = new Exploration({ scene, reduit: false, tenir() {}, marges() {}, estTenuPar: () => false } as never) as unknown as Dedans & { vue: unknown; entree: number };
  const moi = new Marcheur(jeu.artisan.id, [...c]); pions.set(moi.id, moi);
  Object.assign(e, { carte, vue, moi, entree: 1, secrets: { obstacle: () => false, vider() {}, seconde() {}, pas() {} } });
  // Seuls les habitants nous intéressent ici : ni récoltes, ni monstres
  Object.assign(e, { poserRecoltes() {}, ajouterGroupeCharge() {} });
  return { e, pions };
}
let compte: Compte, a: Artisan;
beforeEach(() => {
  t = 0; compte = systeme.nouveauCompte(); jeu.installer(compte);
  systeme.creerArtisan(compte, { nom: 'Ana', classe: 'levainqueur', apparence: { sexe: 'f' } as Artisan['apparence'], niveau: 200 }); a = systeme.artisanActif(compte);
});

describe('marcher au doigt', () => {
  const PLACE = 'grand-etal.place';
  it.each([1, 2, 4])('%i toucher(s) sur une sortie : on y va, et l’on passe une seule fois, une fois arrivé', async fois => {
    const { e } = ouvrir(compte, PLACE), bord = e.carte!.sorties[0]!.cases, but = bord[bord.length >> 1]!, passages: { t: number; ou: Case }[] = [];
    e.sortie = () => { passages.push({ t, ou: [e.moi!.cx, e.moi!.cy] }); };
    expect(e.aller(but)).toBe(true);
    for (let i = 1; i < fois; i++) { await passer(200, e); expect(e.aller(but)).toBe(true); }
    expect(passages).toEqual([]);
    await passer(20000, e);
    expect(passages.map(p => p.ou)).toEqual([but]);
  });
  it('un nouveau but en route remplace l’ancien : seule la dernière intention compte', async () => {
    const { e } = ouvrir(compte, PLACE), fait: string[] = [], [s1, s2] = e.carte!.sorties;
    e.aller(s1!.cases[0]!, () => fait.push('premier')); await passer(600, e); e.aller(s2!.cases[0]!, () => fait.push('second'));
    await passer(20000, e);
    expect(fait).toEqual(['second']);
  });
  it('emporté par la mouette pendant qu’on marche : la nouvelle position n’est pas réécrite', async () => {
    const { e } = ouvrir(compte, PLACE), but = e.carte!.sorties[0]!.cases[0]!;
    e.aller(but); await passer(400, e);
    e.occupe = true; a.position = { carte: 'astrelier.halle-des-ebauches', case: [16, 20], regard: 'SO' };
    await passer(20000, e);
    expect(a.position.carte).toBe('astrelier.halle-des-ebauches');
  });
  it('changer de tenue en marchant : on repart d’où l’on est, et l’on arrive quand même', async () => {
    const { e } = ouvrir(compte, PLACE), but = e.carte!.sorties[0]!.cases[0]!, fait: Case[] = [];
    e.aller(but, () => fait.push([e.moi!.cx, e.moi!.cy])); await passer(1000, e);
    const ici = e.moi!.prochaineCase(), avant = e.moi!;
    await e.rhabiller();
    expect(e.moi).not.toBe(avant); expect([e.moi!.cx, e.moi!.cy]).toEqual(ici);
    await passer(20000, e);
    expect(fait).toEqual([but]);
  });
  it('une halte en pleine marche : la brigade s’arrête à la case suivante, et c’est là qu’on la retrouvera', async () => {
    const { e } = ouvrir(compte, PLACE), but = e.carte!.sorties[0]!.cases[0]!, fait: string[] = [], depart = [...a.position.case];
    e.aller(but, () => fait.push('arrivée')); await passer(1000, e);
    const ici = e.moi!.prochaineCase(); expect(ici).not.toEqual(depart); expect(ici).not.toEqual(but);
    e.halte(); expect(a.position).toMatchObject({ carte: PLACE, case: ici });
    await passer(20000, e);
    expect([e.moi!.cx, e.moi!.cy]).toEqual(ici); expect(fait).toEqual([]);
  });
});

describe('ceux qui restent à la maison', () => {
  const faire = (nom: string) => systeme.creerArtisan(compte, { nom, classe: 'merlanceur', apparence: { sexe: 'f' } as Artisan['apparence'], niveau: 20 });
  /** Note ce que l'écran décide de refaire. */
  const guetter = (e: Dedans): string[] => { const l: string[] = []; Object.assign(e, { entrer: async (o?: { arrivee?: boolean }) => { l.push(o?.arrivee === false ? 'refaire la pièce' : 'entrer'); }, rhabiller: async () => { l.push('rhabiller'); }, aRafraichir: true }); e.rafraichir(); l.length = 0; return l; };
  const changer = (e: Dedans): void => { Object.assign(e, { aRafraichir: true }); e.rafraichir(); };

  it('partir seul avec quelqu’un qui attend ailleurs mène là où il attend', async () => {
    const lila = faire('Lila'); lila.position = { carte: 'pres-sales.bele-ile-en-pres', case: [10, 11], regard: 'SE' };
    systeme.definirBrigade(compte, [a.id]);
    const { e } = ouvrir(compte, 'grand-etal.place'), l = guetter(e);
    // En pleine marche : l'arrivée de l'ancien meneur n'écrit rien sur sa position
    e.aller(e.carte!.sorties[0]!.cases[0]!); await passer(400, e); expect(systeme.mener(compte, lila.id).ok).toBe(true); await passer(20000, e);
    expect(lila.position).toEqual({ carte: 'pres-sales.bele-ile-en-pres', case: [10, 11], regard: 'SE' });
    changer(e); expect(l).toEqual(['entrer']);
    // Un équipier qui passe devant est déjà là : on ne change que les tenues
    systeme.mener(compte, a.id); systeme.definirBrigade(compte, [a.id, lila.id]); const f = ouvrir(compte, 'grand-etal.place').e, m = guetter(f);
    systeme.mener(compte, lila.id); changer(f); expect(m).toEqual(['rhabiller']);
  });
  it('dans l’Arrière-boutique, qui s’en va ne reste pas debout, et une bête que l’on emmène ne s’y promène plus', async () => {
    const come = faire('Come'); systeme.definirBrigade(compte, [a.id]);
    for (const o of systeme.creerObjets('fin-limonier', 1, 'essai')) systeme.ajouterObjet(a, o);
    const { e } = ouvrir(compte, 'chez-soi.grand-etal'), chez = (e as unknown as { chezSoi: { vue: unknown; maisonnee: string; recenser(): string } }).chezSoi, l = guetter(e);
    Object.assign(chez, { vue: {}, maisonnee: chez.recenser() }); changer(e); expect(l).toEqual([]);
    systeme.supprimerArtisan(compte, come.id); changer(e); expect(l).toEqual(['refaire la pièce']);
    l.length = 0; chez.maisonnee = chez.recenser(); systeme.equiper(a, a.sac.find(o => o.ref === 'fin-limonier')!.uid); changer(e); expect(l).toEqual(['refaire la pièce']);
  });
});

describe('les habitants viennent à leur moment', () => {
  const la = (e: Dedans, id: string) => e.habitants.get(id);
  it('une quête prise sur place fait venir ceux qu’elle attend, et repartir ceux qui n’ont plus rien à y faire', async () => {
    const id = 'bayou-baisse.nouvelle-aioleans', { e, pions } = ouvrir(compte, id);
    e.rafraichir(); await tour(); await tour();
    expect(la(e, 'bouton')).toBeUndefined();
    a.quetes['quand-ca-bout-tu-baisses'] = { etat: 'encours', etape: 'e1', compteurs: [0] };
    e.rafraichir(); await tour(); await tour();
    const b = la(e, 'bouton')!;
    expect(b).toBeTruthy(); expect(pions.get('pnj:bouton')!.opacite).toBe(1);
    expect(monde.chemin(e.carte!, e.carte!.depart, [b.case[0], b.case[1]])).toBeTruthy();
    // Un second passage n'en fait pas venir un deuxième
    e.rafraichir(); await tour(); await tour();
    expect(pions.get('pnj:bouton')).toBe(b.pion);
    delete a.quetes['quand-ca-bout-tu-baisses'];
    e.rafraichir(); await tour(); await tour();
    expect(la(e, 'bouton')).toBeUndefined(); expect(pions.has('pnj:bouton')).toBe(false);
  });
  it('s’il y a déjà quelqu’un sur sa case, le nouveau venu se met juste à côté', async () => {
    const id = 'bayou-baisse.nouvelle-aioleans', place = monde.carte(id).pnj.find(q => q.id === 'bouton')!.case, { e } = ouvrir(compte, id, place);
    a.quetes['quand-ca-bout-tu-baisses'] = { etat: 'encours', etape: 'e1', compteurs: [0] };
    e.rafraichir(); await tour(); await tour();
    const b = la(e, 'bouton')!.case;
    expect(b).not.toEqual(place); expect(Math.abs(b[0] - place[0]) + Math.abs(b[1] - place[1])).toBeLessThanOrEqual(2);
  });
  it('le grand banquet se met en place dès que la dernière quête est rendue', async () => {
    const { e } = ouvrir(compte, 'grand-fournil.mie-temps');
    e.rafraichir(); await tour(); await tour();
    const avant = e.habitants.size;
    a.quetes['pas-de-fumee-sans-four'] = { etat: 'faite', etape: '', compteurs: [] };
    e.rafraichir(); await tour(); await tour(); await tour();
    for (const q of ['mere-fournil-a-table', 'compagnon-arrive', 'metrognome-en-retard', 'petit-neon', 'grande-tablee']) expect(la(e, q), q).toBeTruthy();
    expect(e.habitants.size).toBeGreaterThan(avant);
  });
  it('les gens de la nuit arrivent à leur heure et repartent au matin', async () => {
    const id = systeme && monde.toutesLesCartes().map(c => c.id).find(c => monde.carte(c).pnj.some(q => q.id === 'loup'))!, { e } = ouvrir(compte, id);
    const heure = (h: number) => { compte.monde.temps = 1440 * 3; while (Math.abs(monde.heure(compte.monde.temps).heure - h) > 0.5) compte.monde.temps += 30; };
    const voir = async (h: number) => { heure(h); e.rafraichir(); await tour(); await tour(); return !!la(e, 'loup'); };
    expect(await voir(12)).toBe(false); expect(await voir(23)).toBe(true); expect(await voir(3)).toBe(true); expect(await voir(9)).toBe(false);
  });
});

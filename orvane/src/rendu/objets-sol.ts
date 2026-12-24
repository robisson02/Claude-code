// Ce qui est posé au sol pendant un combat : nappes, pièges, fournées, graines, zones des ustensiles, cases des boss.
// Trois dessins en tout, quel que soit le nombre d'objets : la matière et son contour, ce qui vit dessus, et les comptes à rebours.
import type { ObjetAuSol } from '../combat/types';
import type { Case, ElementSort } from '../types/commun';
import type { Objet, VueCarte } from './carte';
import { PLAN } from './constantes';
import { type Bibelot, Bibelots, type Compte, Comptes, type Dessin, type Etalage } from './fx/bibelots';
import { type Habit, type Pinceau, Region, Tapis } from './fx/cases';
import { type Foyer, type Lueurs, lueursDe } from './fx/lueurs';
import { mouvementReduit } from './fx/regie';
import { objetPeint } from './icones';
import { type Image, atlasDe, chargerAtlas, image } from './images';

type Semis = readonly { dessin: Dessin; /** Par case. */ part: number; taille: readonly [number, number]; teinte?: number }[];
interface Aspect { habit: Habit; semis?: Semis; /** Posé au milieu de la première case. */ objet?: { dessin: Dessin; taille: number; teinte?: number; /** Une case sur combien le porte (sinon, la première seulement). */ sur?: number }; foyer?: { teinte: number; force: number } }
/** Des images peintes, posées sur la case de derrière en devant : [image, hauteur en unités du monde, décalage]. « i: » : l'icône d'un objet, dans les couleurs de `COULEURS`. */
type Peinture = readonly (readonly [nom: string, hauteur: number, dx?: number, dy?: number])[];

// --- Les six matières ------------------------------------------------------------------------------------------------------
const MATIERES: Record<ElementSort, Aspect> = {
  F: { habit: { genre: 'feu', vif: 0xff7a22, sombre: 0x4a1206, alpha: 1, trait: 0xffd08a, alphaTrait: 1 }, semis: [{ dessin: 'flamme', part: 1.5, taille: [17, 27] }], foyer: { teinte: 0xff9040, force: 0.8 } },
  E: { habit: { genre: 'liquide', vif: 0x4fc4f2, sombre: 0x0d5f92, alpha: 1, trait: 0xc6f3ff, alphaTrait: 1 }, semis: [{ dessin: 'ride', part: 0.45, taille: [13, 20] }, { dessin: 'bulle', part: 0.8, taille: [7, 12], teinte: 0xd6f7ff }] },
  T: { habit: { genre: 'terre', vif: 0xd89a54, sombre: 0x4a2a12, alpha: 1, trait: 0xffdfae, alphaTrait: 1 }, semis: [{ dessin: 'motte', part: 1.6, taille: [5, 11] }, { dessin: 'bulle', part: 0.4, taille: [6, 10], teinte: 0xffe2b0 }] },
  S: { habit: { genre: 'vent', vif: 0xbff5da, sombre: 0x5f9c82, alpha: 1, trait: 0xe6fff2, alphaTrait: 1 }, semis: [{ dessin: 'plume', part: 0.4, taille: [15, 22] }] },
  C: { habit: { genre: 'sucre', vif: 0xffcf3a, sombre: 0xa85c08, alpha: 1, trait: 0xfff3b0, alphaTrait: 1 }, semis: [{ dessin: 'etincelle', part: 1.5, taille: [9, 17], teinte: 0xfff0a0 }], foyer: { teinte: 0xffe06a, force: 0.55 } },
  N: { habit: { genre: 'fumee', vif: 0xf3e9da, sombre: 0x8a7c6c, alpha: 1, trait: 0xfff6e2, alphaTrait: 1 }, semis: [{ dessin: 'fumerolle', part: 0.9, taille: [24, 38] }] }
};
const ROUGE = 0xff4a36, VERT = 0x9dffb8, TEINTES: Record<ElementSort, number> = { F: 0xffa05a, E: 0x7fd4ff, T: 0xe0aa6a, S: 0xc4f7dc, C: 0xffe25a, N: 0xf7ead2 };
/** La portée d'une chose qui attend son heure : un contour en tirets, à peine de couleur. */
const portee = (teinte: number, alpha = 1): Habit => ({ genre: 'zone', vif: teinte, sombre: 0x201008, alpha, trait: teinte, alphaTrait: 0.95 * alpha });

// --- Les cases des boss : leur aspect est un mot libre, on en cherche le sens --------------------------------------------------
const h = (genre: Habit['genre'], vif: number, sombre: number, trait: number, alphaTrait = 0.95, alpha = 1): Habit => ({ genre, vif, sombre, trait, alphaTrait, alpha });
const INFO = h('points', 0x9fd4ff, 0x20405a, 0xbfe0ff, 0.9);
/** Ce qu'un boss pose et qui a sa peinture : on montre l'image, avec la matière de la case dessous. La teinte assombrit ce qui a déjà servi. */
const COULEURS: Record<string, readonly [string, string?]> = { 'i:pomme-de-terre': ['#C89A55', '#8A6236'], 'i:branche': ['#7A4E2C', '#8FA34A'] };
const tas = (nom: string, h: number): Peinture => [[nom, h, -7, -15], [nom, h, 9, -14], [nom, h, -16, -5], [nom, h, 16, -4], [nom, h, 1, -6], [nom, h * 0.95, 1, -20]];
const PEINTS: readonly (readonly [RegExp, Peinture, number?])[] = [
  [/^taupini.*ouvert/, [['taupiniere-marchande', 44]], 0x9a8f86], [/^taupini/, [['taupiniere-marchande', 44]]], [/^coup-de-coeur/, [['coup-de-coeur', 42]]], [/^arrivage/, [['arrivage-tombe-du-ciel', 42]]], [/^etal-rouvert/, [['etal-rouvert', 66]]],
  [/^brasero/, [['torche', 74]]], [/^butte-rocher/, [['rochers', 58]]], [/^gros-lot/, [['caisses', 60]]], [/pommes-de-terre/, tas('i:pomme-de-terre', 25)], [/^nid-/, [['i:branche', 34, -8, -8], ['i:branche', 34, 9, -5], ['i:branche', 32, 0, 2]]]
];
const SENS: readonly (readonly [RegExp, Aspect])[] = [
  ...(['est', 'sud', 'ouest', 'nord'] as const).map(n => [new RegExp(`^eau-du-circuit-${n}`), { habit: { ...MATIERES.E.habit, alpha: 0.72 }, semis: MATIERES.E.semis, objet: { dessin: `courant-${n}`, taille: 40, sur: 1 } }] as const),
  [/caramel.*fendu/, { habit: { ...h('plaque', 0xb8621e, 0x4a1e06, 0xffd08a), variante: 'dents' } }], [/caramel/, { habit: h('plaque', 0xf2a23a, 0x8a3f0c, 0xffe6b0), semis: [{ dessin: 'etincelle', part: 1, taille: [8, 13], teinte: 0xfff0c0 }] }],
  [/moutarde/, { habit: { ...h('liquide', 0xf2c21e, 0x8a5a04, ROUGE, 1), variante: 'dents' }, semis: [{ dessin: 'bulle', part: 0.7, taille: [7, 12], teinte: 0xfff0a0 }] }],
  [/bulle/, { habit: h('points', 0xbfe8ff, 0x20405a, 0xe6f8ff, 0.9), semis: [{ dessin: 'bulle', part: 5, taille: [13, 22], teinte: 0xe6f8ff }] }],
  [/^brasero/, { habit: portee(0xffb060, 0.6), semis: [], foyer: { teinte: 0xff9a4a, force: 1 } }],
  [/^butte-rocher|^gros-lot|pommes-de-terre|^nid-/, { habit: portee(0xe8c79a, 0.55) }],
  [/rocher-de-la-salle/, { habit: portee(0xe8c79a, 0.8) }],
  [/fil-mycelium/, { habit: h('points', 0xf6efe2, 0x4a3a2c, 0xfff8ea, 0.9), semis: [{ dessin: 'poussiere', part: 0.8, taille: [3, 6], teinte: 0xfff6e0 }] }],
  [/terre-nette/, { habit: h('terre', 0xb98a5a, 0x4a2a12, VERT, 0.8) }],
  [/gueule-noire/, { habit: h('ombre', 0x3a302c, 0x0c0806, 0xc9a37a, 0.85) }],
  [/parking/, { habit: h('asphalte', 0x8f949c, 0x33373f, 0xf4f1e6), objet: { dessin: 'lettre', taille: 40, sur: 3 } }],
  [/cordon|levier|corde/, { habit: h('points', 0xffe08a, 0x4a3410, 0xffe9b0, 0.95), objet: { dessin: 'cordon', taille: 27 } }],
  [/volet|ferme/, { habit: portee(0xffe6a8, 0.75) }],
  [/lanterne.*eteint/, { habit: portee(0xc9d4ea, 0.8), objet: { dessin: 'lanterne-eteinte', taille: 30 } }],
  [/lanterne|lampe|torche|bougie/, { habit: h('lumiere', 0xffc46a, 0x000000, 0xffe0a4, 0.9), objet: { dessin: 'lanterne', taille: 30 }, foyer: { teinte: 0xffb858, force: 1 } }],
  [/coeur|envie|tentation/, { habit: h('points', 0xff8fb0, 0x5a1030, 0xffb6cb, 0.95), objet: { dessin: 'coeur', taille: 34 } }],
  [/arrivage|colis|caisse|cadeau|livraison/, { habit: h('points', 0x8ff0b0, 0x0d4a26, VERT, 0.95), objet: { dessin: 'colis', taille: 42 } }],
  [/etiquette|solde|prix|promo|boutique|invendu/, { habit: h('points', 0xffd34a, 0x5a3408, 0xffe28a, 0.95), objet: { dessin: 'prix', taille: 38 } }],
  [/taupini.*ouvert|trou|terrier.*ouvert/, { habit: h('zone', 0xe0b27c, 0x201008, 0xe8c79a, 0.7, 0.8), objet: { dessin: 'butte-ouverte', taille: 54 } }],
  [/taupini|terrier|butte|tas/, { habit: h('zone', 0xe0b27c, 0x201008, 0xe8c79a, 0.7, 0.8), objet: { dessin: 'butte', taille: 52 } }],
  [/brique|carton/, { habit: h('points', 0xbfe0ff, 0x20405a, 0xd8ecff, 0.9), objet: { dessin: 'brique', taille: 31 } }],
  [/plaque|cuivre/, { habit: h('plaque', 0xe08a4a, 0x5c2a12, 0xffd9b0), semis: [{ dessin: 'etincelle', part: 1.6, taille: [8, 13], teinte: 0xbfe6ff }] }],
  [/brul|brais|feu|four|chaud|lave/, { ...MATIERES.F, habit: { ...MATIERES.F.habit, trait: ROUGE, variante: 'dents' } }],
  [/glace|givre|gel|froid|verglas/, { habit: h('glace', 0xa6dcff, 0x3f7fb4, 0xe8f8ff), semis: [{ dessin: 'givre', part: 1.6, taille: [9, 15] }] }],
  [/basse.*eau|case-basse|maree|eau|flaque|mouill/, { habit: { ...MATIERES.E.habit, alpha: 0.72 }, semis: MATIERES.E.semis }],
  [/lumiere-basse|lueur|veilleuse/, { habit: { ...h('lumiere', 0xffd98a, 0x000000, 0xffe6ae, 0.75), variante: 'vacille' }, foyer: { teinte: 0xffd08a, force: 0.4 } }],
  [/lumiere|soleil|rayon|jour/, { habit: h('lumiere', 0xffdc8a, 0x000000, 0xfff0c0, 0.95), semis: [{ dessin: 'poussiere', part: 1.4, taille: [3, 6], teinte: 0xfff2c4 }], foyer: { teinte: 0xffe0a0, force: 0.9 } }],
  [/ombre|nuit|noir/, { habit: h('ombre', 0x4a4a86, 0x0b0d26, 0xa9b0f0, 0.8) }],
  [/fumee|brume|brouillard|vapeur/, MATIERES.N], [/vent|courant/, MATIERES.S], [/boue|terre|purin|colle/, MATIERES.T], [/sucre|electri|foudre/, MATIERES.C],
  [/^danger|piege|mine|sortie|mal/, { habit: h('danger', 0xff4b36, 0x7a0d06, ROUGE, 1) }],
  [/sur$|^sur|abri|refuge|bouchon|sain/, { habit: h('points', 0x7ff0a6, 0x0d4a26, VERT, 1) }]
];
const DANGER: Aspect = { habit: h('danger', 0xff4b36, 0x7a0d06, ROUGE, 1) };

/** Ce que l'on montre d'un objet, du mieux qu'on peut. */
function aspectDe(o: ObjetAuSol, pourAllies: boolean, pourEnnemis: boolean): Aspect {
  const chezNous = o.camp !== 'monstres', hostile = chezNous ? false : pourEnnemis;
  if (o.quoi === 'case-speciale') {
    const mots = (o.aspect ?? '').toLowerCase(), net = mots.replace(/^danger[:\s-]*/, ''), a = SENS.find(([r]) => r.test(net))?.[1] ?? SENS.find(([r]) => r.test(mots))?.[1];
    if (a) return mots.startsWith('danger') && a.habit.genre !== 'danger' ? { ...a, habit: { ...a.habit, trait: ROUGE, alphaTrait: 1, variante: 'dents' } } : a;
    return hostile && o.effets.length ? DANGER : { habit: INFO };
  }
  const teinte = hostile ? ROUGE : chezNous && pourAllies && !pourEnnemis ? VERT : TEINTES[o.element], dents = hostile ? { variante: 'dents' as const } : {};
  switch (o.quoi) {
    case 'nappe': { const m = MATIERES[o.element]; return { ...m, habit: { ...m.habit, ...dents, ...(hostile || teinte === VERT ? { trait: teinte } : {}), alpha: o.cases.length > 45 ? 0.6 : 1, alphaTrait: o.cases.length > 45 ? 0.75 : 1 } }; }
    case 'piege': return { habit: portee(teinte, 0.72), objet: { dessin: 'plat', taille: 37 } };
    case 'fournee': return { habit: { ...portee(teinte), ...dents }, ...(o.entite ? {} : { objet: { dessin: 'miche' as const, taille: 50, teinte: TEINTES[o.element] } }), foyer: { teinte: 0xff9a4a, force: 0.6 } };
    case 'graine': return { habit: portee(teinte), objet: { dessin: 'pousse', taille: 27, teinte: TEINTES[o.element] } };
    default: return { habit: { ...portee(teinte, 0.8), ...dents } };
  }
}

// --- Une chose à l'écran ----------------------------------------------------------------------------------------------------------
interface Chose extends Etalage, Compte { cle: string; /** Ce qui décide du dessin : s'il change, on redessine sur place. */ empreinte: string; region: Region; habit: Habit; foyer: Foyer | null; bibelots: Bibelot[]; chiffre: number; pop: number; presence: number; /** Où en est l'étalement, puis le retrait. */ etale: number; front: number; part: boolean; plein: number; vise: number; force: number; /** Ses images peintes, une fois chargées, et leur grandeur. */ peints: { o: Objet; s: number }[] }
class Cases extends Tapis {
  constructor(vue: VueCarte, private readonly choses: readonly Chose[]) { super(vue.scene, PLAN.calques + 0.6); }
  protected habiller(p: Pinceau): void { for (let i = 0; i < this.choses.length; i++) { const c = this.choses[i]!; p.region(c.region, c.habit, c.etale, c.plein); } }
}
const alea = (x: number, y: number): number => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
const SEMIS_MAX = { haute: 30, normale: 16, basse: 6 } as const;

export class ObjetsAuSol {
  private readonly choses: Chose[] = [];
  private readonly tapis: Cases; private readonly bibelots: Bibelots; private readonly comptes: Comptes;
  private readonly lueurs: Lueurs; private readonly reduit = mouvementReduit();
  private figee = false; private finie = false;
  private readonly tic = (_t: number, dt: number): void => { if (!this.figee) this.avancer(Math.min(dt, 60)); };

  constructor(readonly vue: VueCarte) {
    this.tapis = new Cases(vue, this.choses); this.bibelots = new Bibelots(vue.scene, PLAN.calques + 0.66, this.choses); this.comptes = new Comptes(vue.scene, PLAN.dessus - 1, this.choses);
    this.lueurs = lueursDe(vue); vue.suite.add(this.tic);
  }

  /** Met l'écran d'accord avec l'état (toujours l'état vu par les artisans : les pièges adverses n'y sont pas). */
  maj(objets: readonly ObjetAuSol[]): void {
    if (this.finie) return;
    // Une nappe qui soigne les uns et gêne les autres vient en deux objets jumeaux : un seul dessin
    const vus = new Map<string, { o: ObjetAuSol; allies: boolean; ennemis: boolean }>();
    for (const o of objets) {
      if (o.quoi === 'ustensile' && !o.zone?.taille) continue; // il est déjà là, en pion
      const cle = o.quoi === 'nappe' ? `${o.poseur}|${o.sortId}|${o.case}|${o.cases.length}` : o.id, d = vus.get(cle);
      if (d) { d.allies ||= o.touche === 'allies'; d.ennemis ||= o.touche !== 'allies'; if (o.reste > d.o.reste) d.o = o; } else vus.set(cle, { o, allies: o.touche === 'allies', ennemis: o.touche !== 'allies' });
    }
    for (const c of this.choses) if (!c.part && !vus.has(c.cle)) this.enlever(c);
    for (const [cle, { o, allies, ennemis }] of vus) {
      const i = this.choses.findIndex(q => q.cle === cle && !q.part), compte = o.quoi === 'fournee' || o.quoi === 'graine' ? Math.max(1, o.reste) : 0;
      const empreinte = `${o.case}|${o.cases.length}|${o.element}|${o.aspect}|${o.zone?.forme}${o.zone?.taille}|${allies}${ennemis}|${o.entite}`;
      let c = this.choses[i];
      if (c?.empreinte !== empreinte) {
        // Nouveau, ou mieux connu qu'à sa pose : on reprend le dessin là où il en est
        const avant = c; c = this.creer(cle, empreinte, o, aspectDe(o, allies, ennemis), compte);
        if (!avant) this.choses.push(c);
        else { if (avant.foyer) this.lueurs.foyers.delete(avant.foyer); for (const q of avant.peints) q.o.detruire(); c.presence = avant.presence; c.plein = avant.plein; c.pop = avant.pop; if (avant.region.n === c.region.n) { c.etale = avant.etale; c.front = avant.front; } this.choses[i] = c; }
      }
      if (c.chiffre !== compte) { c.chiffre = compte; c.pop = 1; }
      // À son dernier tour, une nappe se rétracte : elle s'épuise
      c.vise = o.quoi === 'nappe' && o.tours > 1 && o.reste <= 1 ? 0.76 : 1;
    }
    if (this.reduit) this.avancer(2000);
    this.montrer();
  }

  private creer(cle: string, empreinte: string, o: ObjetAuSol, a: Aspect, chiffre: number): Chose {
    const peinture = o.quoi === 'case-speciale' ? PEINTS.find(([r, l]) => r.test(o.aspect ?? '') && l.every(([n]) => image(n))) : undefined;
    const v = this.vue, cases = o.quoi === 'nappe' || o.quoi === 'case-speciale' ? (o.cases.length ? o.cases : [o.case]) : this.atteintes(o), p = v.point(o.case), region = new Region(cases, o.case, c => v.point(c));
    const bibelots: Bibelot[] = [], plus = SEMIS_MAX[this.reduit ? 'basse' : v.options.qualite], total = (a.semis ?? []).reduce((s, q) => s + q.part, 0) * cases.length, k = total > plus ? plus / total : 1;
    let g = o.case[0] * 7 + o.case[1] * 13;
    for (const q of a.semis ?? []) for (let i = 0, n = Math.max(1, Math.round(q.part * cases.length * k)); i < n; i++) {
      // Un par case d'abord, dans le désordre ; jamais sur le bord
      const c = cases[Math.floor((i + alea(++g, 3)) / n * cases.length) % cases.length]!, m = v.point(c), x = 0.2 + 0.6 * alea(g, 11), y = 0.2 + 0.6 * alea(g, 29);
      bibelots.push({ dessin: q.dessin, x: m.x + (x - y) * 32, y: m.y + (x + y - 1) * 16, taille: q.taille[0] + (q.taille[1] - q.taille[0]) * alea(g, 5), phase: alea(g, 17) * 6.28, teinte: q.teinte ?? 0xffffff, loin: Math.hypot(c[0] - o.case[0], c[1] - o.case[1]) });
    }
    bibelots.sort((b, c) => b.y - c.y);
    if (a.objet && !peinture) {
      const { sur } = a.objet, ou = sur ? cases.filter((_, i) => i % sur === 0) : [o.case];
      for (const c of ou) { const m = v.point(c); bibelots.push({ dessin: a.objet.dessin, x: m.x, y: m.y, taille: a.objet.taille, phase: alea(c[0], c[1]) * 6.28, teinte: a.objet.teinte ?? 0xffffff, loin: 0 }); }
    }
    const foyer: Foyer | null = a.foyer ? { x: p.x, y: p.y, rayon: 74 + 34 * (o.quoi === 'fournee' ? 0 : region.portee), teinte: a.foyer.teinte, force: 0 } : null;
    if (foyer) this.lueurs.foyers.add(foyer);
    const c: Chose = { cle, empreinte, region, habit: a.habit, foyer, bibelots, x: p.x + 17, y: p.y + 7, chiffre, teinte: a.habit.trait, pop: 0, presence: 0, etale: 0, front: 0, part: false, plein: 1, vise: 1, force: a.foyer?.force ?? 0, peints: [] };
    if (peinture) void this.peindre(c, o.case, peinture[1], peinture[2]);
    return c;
  }
  /** Pose les images d'une chose, dès que leur planche est là. */
  private async peindre(c: Chose, ou: Case, l: Peinture, teinte = 0xffffff): Promise<void> {
    const v = this.vue;
    const images = await Promise.all(l.map(([n]) => this.imagePrete(n)));
    if (this.finie || v.detruite || !this.choses.includes(c)) return;
    // Celles de derrière d'abord ; l'ombre d'un tas est celle de sa première image
    c.peints = l.flatMap(([, hauteur, dx = 0, dy = 0], i) => {
      const im = images[i];
      if (!im) return [];
      const o = v.poser(im, ou, { hauteur, k: 1 + i * 0.01, decalage: [dx, dy], ombre: true });
      o.image.setTint(teinte);
      return [{ o, s: o.image.scaleX }];
    });
    this.habillerPeints(c);
  }
  private async imagePrete(nom: string): Promise<Image | null> {
    const { scene } = this.vue, propre = COULEURS[nom];
    if (!propre) { await chargerAtlas(scene, [atlasDe(nom)!]); return scene.textures.exists(image(nom)!.cle) ? image(nom)! : null; }
    const cle = `peint:${nom}`, toile = await objetPeint(nom.slice(2), propre);
    if (!toile || this.finie) return null;
    if (!scene.textures.exists(cle)) scene.textures.addCanvas(cle, toile);
    return { nom: '__BASE', cle, x: 0, y: 0, w: toile.width, h: toile.height, tl: toile.width, th: toile.height, piedX: toile.width / 2, base: toile.width * 0.6 };
  }
  /** Un petit bond à l'arrivée, un fondu au départ. */
  private habillerPeints(c: Chose): void {
    const v = c.presence, k = c.part ? 1 : v < 1 ? v * (1 + 0.9 * Math.sin(v * 3.14) * (1 - v)) : 1;
    for (const { o, s } of c.peints) { o.image.setAlpha(c.part ? v : Math.min(1, v * 2)).setScale(Math.max(0.01, s * k)); o.ombre?.setAlpha(0.55 * v); }
  }
  /** Les cases que touchera une chose à retardement. Sa propre case compte toujours : on la voit d'un seul tenant. */
  private atteintes(o: ObjetAuSol): Case[] {
    const z = o.zone, n = z?.taille ?? 0, [cx, cy] = o.case, l: Case[] = [o.case];
    if (!z || n <= 0) return l;
    for (let y = -n; y <= n; y++) for (let x = -n; x <= n; x++) {
      const d = Math.abs(x) + Math.abs(y), dedans = z.forme === 'croix' ? !x || !y : z.forme === 'carre' ? true : z.forme === 'anneau' ? d === n : d <= n;
      if (d && dedans && this.vue.terrain([cx + x, cy + y]) === 'sol') l.push([cx + x, cy + y]);
    }
    return l;
  }

  private enlever(c: Chose): void { c.part = true; c.chiffre = 0; c.vise = 0; }
  private oublier(c: Chose): void { if (c.foyer) this.lueurs.foyers.delete(c.foyer); for (const { o } of c.peints) o.detruire(); c.peints = []; this.choses.splice(this.choses.indexOf(c), 1); }
  private montrer(): void { const n = this.choses.length > 0; this.tapis.montrer(n); this.bibelots.montrer(n); this.comptes.montrer(this.choses.some(c => c.chiffre > 0)); }

  /** Avance le temps, en millisecondes (les pages d'essai l'appellent à la main après `figer`). */
  avancer(dt: number): void {
    if (!this.choses.length) return;
    const t = this.reduit ? 0 : dt / 1000, vite = dt * this.vue.vitesse;
    this.tapis.temps += t; this.bibelots.temps += t; this.comptes.temps += t; this.comptes.echelle = Math.min(1.4, Math.max(1, 0.88 / this.vue.camera.zoom));
    let parti = false;
    for (let i = this.choses.length - 1; i >= 0; i--) {
      const c = this.choses[i]!;
      if (c.etale < 1) { c.etale = Math.min(1, c.etale + vite / (260 + 70 * c.region.portee)); c.front = c.etale < 1 ? c.etale * (c.region.portee + 1.4) : 999; }
      c.presence = c.part ? Math.max(0, c.presence - vite / 240) : Math.min(1, c.presence + vite / 320);
      c.plein += (c.vise - c.plein) * (1 - Math.exp(-vite / (c.part ? 90 : 260))); c.pop = Math.max(0, c.pop - vite / 420);
      if (c.foyer) c.foyer.force = c.force * c.presence;
      if (c.peints.length) this.habillerPeints(c);
      if (c.part && c.plein < 0.05) { this.oublier(c); parti = true; }
    }
    if (parti) this.montrer();
  }
  figer(oui: boolean): void { this.figee = oui; }
  /** Oublie tout d'un coup, sans attendre que cela s'efface. */
  vider(): void { while (this.choses.length) this.oublier(this.choses[0]!); this.montrer(); }

  detruire(): void {
    if (this.finie) return;
    this.finie = true; this.vue.suite.delete(this.tic);
    while (this.choses.length) this.oublier(this.choses[0]!);
    this.tapis.detruire(); this.bibelots.detruire(); this.comptes.detruire();
  }
}

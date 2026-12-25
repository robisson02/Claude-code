// Un personnage posé sur la carte : son corps, son anneau, sa barre de Victuailles, son étiquette, et ses trajets de case en case.
import * as Phaser from 'phaser';
import type { Case, Direction } from '../types/commun';
import { type Anim, type Apparence, Corps } from './creature';
import { PLAN, pointX, pointY, profondeur } from './constantes';
import { ecrire } from './glyphes';
import { image } from './images';
import type { Compagnon } from './compagnon';
import { deFace } from './montures';

/** Ce qu'un pion attend de la carte. */
export interface Terrain { readonly scene: Phaser.Scene; hauteurCase(c: Case): number; /** Accélération des animations (1 = normale). */ readonly vitesse: number; /** Une case d'eau que l'on traverse en barque. */ flots?(c: Case): boolean }
export type CampPion = 'ami' | 'ennemi' | 'neutre';
export interface OptionsPion { case: Case; camp?: CampPion; regard?: Direction; echelle?: number; nom?: string; /** Ce qu'il chevauche. */ monture?: Apparence | null; /** Sa barque, là où l'on navigue. */ nef?: Apparence | null }
export interface Marqueur { fx: string; teinte?: number }
/** Où l'emporte autre chose que ses jambes : décalage en unités monde, hauteur au-dessus du sol, taille, opacité ; `prof` : profondeur imposée. */
export interface Envol { x?: number; y?: number; z?: number; taille?: number; alpha?: number; prof?: number }

const UI = 'pion-ui', TEINTES: Record<CampPion, number> = { ami: 0x6cc4ff, ennemi: 0xff6a58, neutre: 0xffe6b0 };
const BARRE = { l: 46, h: 7.5 };
/** En barque, on va d'un bon train ; pour y monter ou en descendre, un petit saut ; et elle surgit en un clin d'œil. */
const ALLURE_NEF = 1.5, SAUT = 15, SURGIR = 240;

/** Côte à côte à l'écran, on se regarde de face plutôt que de dos. */
export const directionVers = (de: Case, vers: Case): Direction => {
  const dx = vers[0] - de[0], dy = vers[1] - de[1], a = Math.abs(dx), b = Math.abs(dy);
  return a > b || (a === b && (dx >= 0 || dy < 0)) ? (dx >= 0 ? 'SE' : 'NO') : dy > 0 ? 'SO' : 'NE';
};
export const directionDe = (v: Case): Direction => directionVers([0, 0], v);
/** Le sens d'un pas : en biais (tout droit à l'écran), on garde le côté qu'on montrait déjà, pour ne pas se retourner à chaque case. */
export const directionPas = (de: Case, vers: Case, avant: Direction): Direction => {
  const dx = vers[0] - de[0], dy = vers[1] - de[1], cote = dx - dy, face = dx + dy, n = 0.35 * Math.hypot(dx, dy);
  const droite = Math.abs(cote) > n ? cote > 0 : avant === 'SE' || avant === 'NE', bas = Math.abs(face) > n ? face > 0 : avant === 'SE' || avant === 'SO';
  return bas ? (droite ? 'SE' : 'SO') : droite ? 'NE' : 'NO';
};

function creerTextures(scene: Phaser.Scene): void {
  if (scene.textures.exists(UI)) return;
  const t = scene.textures.createCanvas(UI, 512, 256)!, g = t.context, cadre = (nom: string, x: number, y: number, w: number, h: number) => { t.add(nom, 0, x, y, w, h); };
  // Anneau au sol (ellipse 2:1)
  g.save(); g.translate(96, 52); g.scale(1, 0.5);
  const d = g.createRadialGradient(0, 0, 40, 0, 0, 92); d.addColorStop(0, 'rgba(255,255,255,0)'); d.addColorStop(0.5, 'rgba(255,255,255,.34)'); d.addColorStop(0.72, 'rgba(255,255,255,.12)'); d.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = d; g.beginPath(); g.arc(0, 0, 94, 0, 7); g.fill();
  g.strokeStyle = 'rgba(8,14,12,.65)'; g.lineWidth = 15; g.beginPath(); g.arc(0, 0, 72, 0, 7); g.stroke();
  g.strokeStyle = '#fff'; g.lineWidth = 8; g.beginPath(); g.arc(0, 0, 72, 0, 7); g.stroke();
  g.restore(); cadre('anneau', 0, 0, 192, 104);
  // Capsules de la barre : fond, plein, reflet
  const capsule = (x: number, y: number, w: number, h: number, c: string | CanvasGradient) => { g.fillStyle = c; g.beginPath(); g.roundRect(x, y, w, h, h / 2); g.fill(); };
  capsule(4, 112, 184, 30, '#140d08'); capsule(7, 115, 178, 24, '#4a3527'); capsule(10, 118, 172, 18, '#1d1410'); cadre('fond', 2, 110, 188, 34);
  g.fillStyle = '#fff'; g.fillRect(200, 112, 16, 18); g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(200, 123, 16, 7); g.fillStyle = 'rgba(255,255,255,1)'; g.fillRect(200, 112, 16, 6); cadre('plein', 202, 112, 12, 18);
  // Flèche du personnage actif
  g.save(); g.translate(260, 128); g.lineJoin = 'round';
  g.beginPath(); g.moveTo(-24, -20); g.lineTo(24, -20); g.lineTo(0, 16); g.closePath(); g.strokeStyle = 'rgba(14,10,8,.85)'; g.lineWidth = 12; g.stroke(); g.fillStyle = '#fff'; g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 3; g.stroke();
  g.restore(); cadre('fleche', 226, 98, 68, 56);
  // Pastille ronde (états, point d'exclamation)
  g.beginPath(); g.arc(330, 128, 24, 0, 7); g.fillStyle = 'rgba(14,10,8,.85)'; g.fill(); g.beginPath(); g.arc(330, 128, 20, 0, 7); g.fillStyle = '#fff'; g.fill(); cadre('pastille', 304, 102, 52, 52);
  // Étoile de rareté
  g.save(); g.translate(396, 128); g.beginPath();
  for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, r = i & 1 ? 9.5 : 22; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
  g.closePath(); g.lineJoin = 'round'; g.strokeStyle = 'rgba(14,10,8,.85)'; g.lineWidth = 9; g.stroke(); g.fillStyle = '#fff'; g.fill(); g.restore(); cadre('etoile', 366, 98, 60, 60);
  t.refresh();
}
export const texturePion = (scene: Phaser.Scene): string => { creerTextures(scene); return UI; };

interface Trajet { de: Case; vers: Case; debut: number; duree: number; genre: 'marche' | 'glisse' | 'bond'; haut: number }

export class Pion {
  readonly corps: Corps;
  /** La bête (ou l'engin) qui le porte à terre, et sa barque, sur l'eau. */
  private readonly bete: Corps | null = null;
  private readonly nef: Corps | null = null;
  /** En barque. */
  aFlot = false;
  private embarque = -SURGIR;
  /** Ce qui le porte en ce moment. */
  get monture(): Corps | null { return this.aFlot ? this.nef : this.bete; }
  /** La mascotte à ses pieds : elle vit et disparaît avec lui. */
  compagnon: Compagnon | null = null;
  /** Allure des trajets à pied : 1,6 va 1,6 fois plus vite. */
  allure = 1;
  /** Où il regarde. */
  regard: Direction = 'SO';
  /** Case logique, à jour dès le départ d'un trajet. */
  case: Case;
  /** Position continue, en cases. */
  cx: number; cy: number;
  camp: CampPion;
  private trajets: Trajet[] = [];
  private fin: (() => void) | null = null;
  private readonly anneauSol: Phaser.GameObjects.Image;
  private readonly fleche: Phaser.GameObjects.Image;
  private barreFond: Phaser.GameObjects.Image | null = null;
  private barreVie: Phaser.GameObjects.Image | null = null;
  private barreTrace: Phaser.GameObjects.Image | null = null;
  private barreGarde: Phaser.GameObjects.Image | null = null;
  private vie = { part: 1, trace: 1, garde: 0 };
  private marques: Phaser.GameObjects.Image[] = [];
  private etiquetteTexte: Phaser.GameObjects.BitmapText | null = null;
  private signe: Phaser.GameObjects.BitmapText | null = null;
  private actif = false;
  private anneauVisible = false;
  private alpha = 1;
  private barreMontree = true;
  detruit = false;

  constructor(readonly terrain: Terrain, readonly id: string, apparence: Apparence, o: OptionsPion) {
    const cle = texturePion(terrain.scene);
    if (o.monture) this.bete = new Corps(terrain.scene, o.monture);
    if (o.nef) { this.nef = new Corps(terrain.scene, o.nef); this.nef.montrer(false); }
    this.corps = new Corps(terrain.scene, apparence);
    this.corps.echelle = o.echelle ?? 1;
    this.case = o.case; [this.cx, this.cy] = o.case; this.camp = o.camp ?? 'neutre';
    this.anneauSol = terrain.scene.add.image(0, 0, cle, 'anneau').setDepth(PLAN.calques + 9).setVisible(false);
    this.fleche = terrain.scene.add.image(0, 0, cle, 'fleche').setDepth(PLAN.dessus + 2).setVisible(false).setTint(0xffd86b);
    this.tourner(o.regard ?? 'SO');
    this.caler();
    if (this.monture) { this.monture.maj(terrain.scene.time.now); this.seller(); }
  }

  // --- Place et trajets -------------------------------------------------------------------------------------------------
  /** Qui marche : la monture, sinon lui. */
  private get porteur(): Corps { return this.monture ?? this.corps; }
  private tourner(d: Direction): void { this.regard = d; this.bete?.regarder(deFace(d)); this.nef?.regarder(d); this.corps.regarder(this.monture && !this.aFlot ? deFace(d) : d); }
  /** Assis sur la selle, il en suit les mouvements ; en barque, il rame. */
  private seller(t = 0): void {
    const m = this.monture; if (!m) return;
    const sens = this.regard === 'SE' || this.regard === 'NE' ? 1 : -1;
    this.corps.assise = { ...m.siege, penche: m.enCours !== 'marche' ? 0 : this.aFlot ? 0.02 + 0.085 * Math.sin(t / 170) : 0.05 * sens };
  }
  /** Au bord de l'eau, on change de monture : la barque surgit sous lui, la sienne l'attend à quai. */
  private embarquer(oui: boolean): void {
    if (!this.nef || oui === this.aFlot) return;
    const marche = this.porteur.enCours === 'marche';
    if (marche) void this.porteur.jouer('repos');
    this.monture?.montrer(false); this.aFlot = oui; this.embarque = this.terrain.scene.time.now;
    if (this.monture) this.monture.montrer(true); else this.corps.assise = null;
    this.tourner(this.regard);
    if (marche) void this.porteur.jouer('marche', { duree: 0 });
  }
  private caler(): void {
    if (this.nef) this.embarquer(!!this.terrain.flots?.([Math.round(this.cx), Math.round(this.cy)]));
    const { cx, cy, corps, monture } = this, x0 = Math.floor(cx), y0 = Math.floor(cy), h = this.terrain.hauteurCase([Math.round(cx), Math.round(cy)]);
    corps.x = pointX(cx, cy);
    corps.y = pointY(cx, cy) + 5 - (cx === x0 && cy === y0 ? h : this.hauteurEntre());
    corps.profondeur(profondeur(cx, cy, monture ? 5.2 : 5));
    if (monture) { monture.x = corps.x; monture.y = corps.y; monture.z = corps.z; monture.profondeur(profondeur(cx, cy, 5)); }
  }
  private hauteurEntre(): number {
    const t = this.trajets[0];
    if (!t) return this.terrain.hauteurCase([Math.round(this.cx), Math.round(this.cy)]);
    const a = this.terrain.hauteurCase(t.de), b = this.terrain.hauteurCase(t.vers);
    if (a === b) return a;
    const n = Math.hypot(t.vers[0] - t.de[0], t.vers[1] - t.de[1]) || 1, k = Math.hypot(this.cx - t.de[0], this.cy - t.de[1]) / n, s = Math.min(1, Math.max(0, (k - 0.2) / 0.6));
    return a + (b - a) * s * s * (3 - 2 * s);
  }

  placer(c: Case): void { this.atterrir(); this.trajets = []; this.finir(); this.case = c; [this.cx, this.cy] = c; this.corps.z = 0; this.caler(); }
  orienter(d: Direction): void { this.tourner(d); }
  regarderVers(c: Case): void { if (c[0] !== this.case[0] || c[1] !== this.case[1]) this.orienter(directionVers(this.case, c)); }
  get enMarche(): boolean { return this.trajets.length > 0; }

  private finir(): void { const f = this.fin; this.fin = null; f?.(); }
  private lancer(trajets: Trajet[]): Promise<void> {
    this.finir(); this.atterrir();
    this.trajets = trajets;
    if (!trajets.length) return Promise.resolve();
    this.case = trajets[trajets.length - 1]!.vers;
    return new Promise(f => { this.fin = f; });
  }

  private envol: { f: (p: number) => Envol; debut: number; duree: number; fin: (() => void) | null } | null = null;
  private tailles: [number, number] = [1, 1];
  /** Emporté (chariot, toboggan, monte-plats…) : `f` dit où il est, de 0 à 1. Sa case ne change pas, et il reste où `f` le laisse jusqu'à `atterrir`. */
  emporter(f: (p: number) => Envol, duree: number): Promise<void> {
    if (this.envol) this.envol.fin?.(); else this.tailles = [this.corps.echelle, this.monture?.echelle ?? 1];
    return new Promise(fin => { this.envol = { f, debut: this.terrain.scene.time.now, duree, fin }; this.voler(this.envol.debut); });
  }
  /** Les pieds sur terre, à sa case. */
  atterrir(): void {
    const v = this.envol; if (!v) return;
    this.envol = null; this.corps.echelle = this.tailles[0]; if (this.monture) this.monture.echelle = this.tailles[1];
    this.corps.z = 0; this.transparence(1); this.caler(); v.fin?.();
  }
  private voler(t: number): void {
    const v = this.envol, { corps, monture } = this; if (!v) return;
    const p = Math.max(0, Math.min(1, (t - v.debut) / v.duree)), e = v.f(p), k = e.taille ?? 1;
    this.caler();
    corps.x += e.x ?? 0; corps.y += e.y ?? 0; corps.z = e.z ?? 0; corps.echelle = this.tailles[0] * k;
    if (e.prof !== undefined) corps.profondeur(e.prof + 0.2);
    if (monture) { monture.x = corps.x; monture.y = corps.y; monture.z = corps.z; monture.echelle = this.tailles[1] * k; if (e.prof !== undefined) monture.profondeur(e.prof); }
    this.transparence(e.alpha ?? 1);
    if (p >= 1 && v.fin) { const f = v.fin; v.fin = null; f(); }
  }

  private allureVers(v: Case): number { return this.nef && this.terrain.flots?.(v) ? ALLURE_NEF : this.allure; }
  /** D'une case à la suivante ; de la rive à la barque, on saute. */
  private pas(de: Case, vers: Case, debut: number, duree: number, n = 1): Trajet {
    const bord = !!this.nef && !!this.terrain.flots?.([Math.round(de[0]), Math.round(de[1])]) !== !!this.terrain.flots?.(vers);
    return { de, vers, debut, duree: duree * n / this.terrain.vitesse, genre: 'marche', haut: bord ? SAUT : 0 };
  }
  /** Marche le long d'un chemin (qui commence ou non par la case actuelle). `parCase` : millisecondes par case. */
  marcher(chemin: readonly Case[], parCase?: number): Promise<void> {
    const pts = chemin.filter((c, i) => i > 0 || c[0] !== this.case[0] || c[1] !== this.case[1]), T = this.terrain.scene.time.now;
    let de: Case = [this.cx, this.cy], quand = T;
    const o: Trajet[] = pts.map(v => { const n = Math.hypot(v[0] - de[0], v[1] - de[1]) || 1, t = this.pas(de, v, quand, parCase ?? (pts.length > 3 ? 175 : 235) / this.allureVers(v), n); quand += t.duree; de = v; return t; });
    if (o.length && this.porteur.enCours !== 'marche') void this.porteur.jouer('marche', { duree: 0 });
    return this.lancer(o);
  }
  /** Change de chemin en route : finit la case commencée, puis suit le nouveau. Rend la case d'où part le nouveau chemin. */
  prochaineCase(): Case { const t = this.trajets[0]; return t && t.genre === 'marche' ? t.vers : this.case; }
  bifurquer(chemin: readonly Case[], parCase?: number): Promise<void> {
    const t = this.trajets[0];
    if (!t || t.genre !== 'marche') return this.marcher(chemin, parCase);
    let de = t.vers, quand = t.debut + t.duree;
    const suite = chemin.filter((c, i) => i > 0 || c[0] !== de[0] || c[1] !== de[1]).map(v => { const s = this.pas(de, v, quand, parCase ?? 175 / this.allureVers(v), Math.hypot(v[0] - de[0], v[1] - de[1]) || 1); quand += s.duree; de = v; return s; });
    return this.lancer([t, ...suite]);
  }
  /** Finit la case en cours et s'arrête. */
  arreter(): void { const t = this.trajets[0]; if (t && this.trajets.length > 1) { this.trajets = [t]; this.case = t.vers; } }

  /** Poussé ou tiré : glisse sans marcher. */
  glisser(chemin: readonly Case[], parCase = 90): Promise<void> {
    const pts = chemin.filter((c, i) => i > 0 || c[0] !== this.case[0] || c[1] !== this.case[1]), d = parCase / this.terrain.vitesse;
    let de: Case = [this.cx, this.cy], quand = this.terrain.scene.time.now;
    return this.lancer(pts.map(v => { const t: Trajet = { de, vers: v, debut: quand, duree: d, genre: 'glisse', haut: 0 }; quand += d; de = v; return t; }));
  }
  bondir(vers: Case, o: { duree?: number; haut?: number } = {}): Promise<void> {
    const n = Math.hypot(vers[0] - this.cx, vers[1] - this.cy), duree = (o.duree ?? 260 + 45 * n) / this.terrain.vitesse;
    this.regarderVers(vers); void this.corps.jouer('saut', { duree }); void this.monture?.jouer('saut', { duree });
    return this.lancer([{ de: [this.cx, this.cy], vers, debut: this.terrain.scene.time.now, duree, genre: 'bond', haut: o.haut ?? 34 + 7 * n }]);
  }
  animer(a: Anim, o: { duree?: number; vers?: Case; garder?: boolean } = {}): Promise<void> {
    const v = o.vers;
    if (v) this.regarderVers(v);
    const d = v ? { x: pointX(v[0] - this.case[0], v[1] - this.case[1]), y: pointY(v[0] - this.case[0], v[1] - this.case[1]) } : undefined;
    return this.corps.jouer(a, { duree: o.duree !== undefined ? o.duree / this.terrain.vitesse : undefined, vers: d && (d.x || d.y) ? d : undefined, garder: o.garder });
  }

  // --- Marques ----------------------------------------------------------------------------------------------------------
  anneau(oui: boolean, actif = false): void { this.anneauVisible = oui; this.actif = actif; this.anneauSol.setVisible(oui || actif); this.fleche.setVisible(actif); }
  /** Part de Victuailles (0 à 1) et part de bouclier ; null enlève la barre. */
  barreDeVie(part: number | null, garde = 0): void {
    if (part === null) { for (const i of [this.barreFond, this.barreVie, this.barreTrace, this.barreGarde]) i?.destroy(); this.barreFond = this.barreVie = this.barreTrace = this.barreGarde = null; return; }
    if (!this.barreFond) {
      const s = this.terrain.scene, i = (n: string, k: number) => s.add.image(0, 0, UI, n).setDepth(PLAN.dessus + k);
      this.barreFond = i('fond', 0).setDisplaySize(BARRE.l, BARRE.h + 1); this.barreTrace = i('plein', 0.1).setOrigin(0, 0.5).setTint(0xfff0c2); this.barreVie = i('plein', 0.2).setOrigin(0, 0.5); this.barreGarde = i('plein', 0.3).setOrigin(0, 0.5).setTint(0x9fdcff);
      this.vie.trace = part;
    }
    this.vie.part = Math.max(0, Math.min(1, part)); this.vie.garde = Math.max(0, Math.min(1, garde));
  }
  montrerBarre(oui: boolean): void { this.barreMontree = oui; }

  /** Petits dessins au-dessus de la barre (altérations). */
  marqueurs(m: readonly Marqueur[]): void {
    for (const i of this.marques) i.destroy();
    this.marques = m.slice(0, 5).flatMap(q => {
      if (q.fx === 'etoile') return [this.terrain.scene.add.image(0, 0, UI, 'etoile').setDepth(PLAN.dessus + 0.6).setDisplaySize(13, 13).setTint(q.teinte ?? 0xffd86b)];
      const im = image(q.fx); if (!im || !this.terrain.scene.textures.exists(im.cle)) return [];
      const i = this.terrain.scene.add.image(0, 0, im.cle, im.nom).setDepth(PLAN.dessus + 0.6), k = 15 / Math.max(im.w, im.h);
      i.setScale(k); if (q.teinte !== undefined) i.setTint(q.teinte);
      return [i];
    });
  }
  /** De combien l'étiquette se hausse, pour ne pas couvrir celle d'un voisin. */
  hausse = 0;
  /** Place de l'étiquette sans hausse, en unités monde (pour les écarter). */
  get cartouche(): { x: number; y: number; l: number; h: number } | null { const e = this.etiquetteTexte; return e ? { x: this.corps.x, y: this.corps.boite.y - (this.marques.length ? 27 : 11), l: e.width, h: e.height } : null; }
  /** Le plus haut de ce qui se lit au-dessus de sa tête, étiquette comprise. */
  get dessus(): number { const e = this.cartouche; return e ? e.y - e.h / 2 - this.hausse : this.boite.y; }
  /** Étiquette au-dessus de la tête (nom, niveau) ; null l'enlève. */
  etiquette(texte: string | null, teinte = 0xfff2d6, corps = 13): void {
    this.etiquetteTexte?.destroy(); this.etiquetteTexte = null;
    if (texte) this.etiquetteTexte = ecrire(this.terrain.scene, texte, corps, teinte).setDepth(PLAN.textes);
  }

  /** Un signe flotte au-dessus de sa tête. */
  get signale(): boolean { return !!this.signe; }
  /** Grand signe qui flotte (« ! » : une quête à prendre) ; null l'enlève. */
  signal(texte: string | null, teinte = 0xffd23f): void {
    this.signe?.destroy(); this.signe = null;
    if (texte) this.signe = ecrire(this.terrain.scene, texte, 30, teinte).setDepth(PLAN.textes + 1);
  }

  /** Une cible du sort qu'on s'apprête à lancer. */
  viser(oui: boolean): void { this.corps.vise = oui; }
  transparence(a: number): void { this.alpha = a; for (const c of [this.corps, this.bete, this.nef, this.compagnon]) c?.transparence(a); }
  /** Tout le corps, en unités monde. */
  get boite(): { x: number; y: number; w: number; h: number } {
    const b = this.corps.boite, m = this.monture?.boite; if (!m) return b;
    const x = Math.min(b.x, m.x), y = Math.min(b.y, m.y); return { x, y, w: Math.max(b.x + b.w, m.x + m.w) - x, h: m.y + m.h - y };
  }
  /** Haut de la tête, en unités monde. */
  get tete(): { x: number; y: number } { const b = this.corps.boite; return { x: this.corps.x, y: b.y }; }
  get pieds(): { x: number; y: number } { return { x: this.corps.x, y: this.corps.y - this.corps.z }; }
  /** Milieu du corps, là où l'on vise. */
  get coeur(): { x: number; y: number } { const b = this.corps.boite; return { x: this.corps.x, y: b.y + b.h * 0.55 }; }
  contient(X: number, Y: number, marge = 0): boolean { const b = this.boite, r = b.w * 0.16; return X > b.x + r - marge && X < b.x + b.w - r + marge && Y > b.y - marge && Y < b.y + b.h + 4 + marge; }

  maj(t: number, dt: number): void {
    // Trajets
    let bouge = false;
    while (this.trajets.length) {
      const q = this.trajets[0]!, k = (t - q.debut) / q.duree;
      if (k < 0) break;
      bouge = true;
      if (q.genre === 'marche' && (this.cx !== q.vers[0] || this.cy !== q.vers[1])) this.tourner(directionPas(q.de, q.vers, this.regard));
      const p = Math.min(1, k);
      this.cx = q.de[0] + (q.vers[0] - q.de[0]) * p; this.cy = q.de[1] + (q.vers[1] - q.de[1]) * p;
      this.corps.z = q.haut ? Math.sin(Math.PI * p) * q.haut : 0;
      if (k < 1) break;
      this.cx = q.vers[0]; this.cy = q.vers[1]; this.corps.z = 0;
      const dernier = this.trajets.length === 1, marchait = q.genre === 'marche';
      if (dernier) this.caler();
      this.trajets.shift();
      if (dernier) { if (marchait && this.porteur.enCours === 'marche') void this.porteur.jouer('repos'); this.finir(); }
    }
    if (this.envol) this.voler(t); else if (bouge || this.trajets.length) this.caler();
    if (this.nef && this.aFlot && !this.envol) { const p = Math.min(1, (t - this.embarque) / SURGIR); this.nef.echelle = 0.55 + 0.45 * p * (2 - p); }
    if (this.monture) { this.monture.cadence = this.aFlot ? 1 : Math.sqrt(this.allure); this.monture.maj(t); this.seller(t); } else this.corps.cadence = this.allure > 1 ? 1 + (this.allure - 1) * 0.55 : 1;
    this.corps.maj(t);
    this.compagnon?.maj(t, dt);

    const { x, y } = this.corps, b = this.corps.boite, s = this.corps.echelle;
    if (this.anneauVisible || this.actif) {
      const k = this.actif ? 1 + 0.05 * Math.sin(t / 190) : 1, l = 62 * Math.max(0.8, Math.min(1.9, this.monture ? 1.35 : s * this.corps.apparence.hauteur / 84));
      this.anneauSol.setPosition(x, y - 3).setDisplaySize(l * k * 1.28, l * k * 0.69).setTint(this.actif ? 0xffd86b : TEINTES[this.camp]).setAlpha((this.actif ? 1 : 0.85) * this.alpha);
    }
    let haut = b.y - 7;
    if (this.barreFond) {
      const v = this.vie, g = BARRE.l * 0.915, gauche = x - g / 2, voir = this.barreMontree, h = BARRE.h * 0.56;
      v.trace += Math.max(-dt * 0.0011, Math.min(0, v.part - v.trace)); if (v.trace < v.part) v.trace = v.part;
      const c = v.part > 0.5 ? 0x74dd6a : v.part > 0.25 ? 0xffb13d : 0xff5a46;
      this.barreFond.setPosition(x, haut).setVisible(voir).setAlpha(this.alpha);
      this.barreTrace!.setPosition(gauche, haut).setDisplaySize(Math.max(0.01, g * v.trace), h).setVisible(voir && v.trace > v.part).setAlpha(this.alpha);
      this.barreVie!.setPosition(gauche, haut).setDisplaySize(Math.max(0.01, g * v.part), h).setTint(c).setVisible(voir && v.part > 0).setAlpha(this.alpha);
      this.barreGarde!.setPosition(gauche, haut - h * 0.28).setDisplaySize(Math.max(0.01, g * v.garde), h * 0.45).setVisible(voir && v.garde > 0).setAlpha(this.alpha);
      if (voir) haut -= 11;
    }
    if (this.marques.length) { const n = this.marques.length; this.marques.forEach((m, i) => m.setPosition(x + (i - (n - 1) / 2) * 16, haut - 2).setAlpha(this.alpha)); haut -= 16; }
    if (this.etiquetteTexte) { this.etiquetteTexte.setPosition(x, haut - 4 - this.hausse); haut -= 16 + this.hausse; }
    if (this.signe) { this.signe.setPosition(x, haut - 14 + Math.sin(t / 260) * 2.5); haut -= 30; }
    if (this.actif) this.fleche.setPosition(x, haut - 9 + Math.sin(t / 210) * 3).setDisplaySize(20, 16.5);
  }

  detruire(): void {
    if (this.detruit) return;
    this.detruit = true; this.trajets = []; this.finir(); this.envol?.fin?.(); this.envol = null; this.barreDeVie(null); this.marqueurs([]); this.etiquette(null); this.signal(null);
    this.anneauSol.destroy(); this.fleche.destroy(); this.corps.detruire(); this.bete?.detruire(); this.nef?.detruire(); this.compagnon?.detruire(); this.compagnon = null;
  }
}

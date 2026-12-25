// La vue d'une carte : sol peint, décors, personnages, cases colorées, caméra. Les scènes d'exploration et de combat la partagent.
import * as Phaser from 'phaser';
import type { CarteJouable } from '../types/api';
import type { Case } from '../types/commun';
import type { BiomeDef } from '../types/contenu';
import { D } from '../donnees';
import { CameraCarte, DEBORD } from './camera';
import { Calques } from './calques';
import { CREUX, PALIER, PLAN, caseEn, hauteurDe, pointX, pointY, profondeur } from './constantes';
import type { Apparence } from './creature';
import { type DecorPose, creerOmbreRonde, imageDecor, ombresDecors, poserDecors } from './decors';
import { creerPolice, ecrire } from './glyphes';
import { type Image, atlasDe, chargerAtlas } from './images';
import { type OptionsPion, Pion, type Terrain, texturePion } from './pion';
import { SolPeint } from './sol/peintre';
import { aFlot } from '../monde/chemins';

export type Qualite = 'haute' | 'normale' | 'basse';
export interface OptionsVue { qualite: Qualite; /** Pixels d'écran par pixel de page. */ densite: number }

export interface DecorVu { pose: DecorPose; image: Phaser.GameObjects.Image; haut: boolean; alpha: number; vise: number; souple: number; gene: boolean; /** Un boss l'a brisé : il n'est plus là jusqu'à la fin du combat. */ casse?: boolean }
interface Flottant { o: Phaser.GameObjects.BitmapText; x: number; y: number; debut: number; duree: number; taille: number; cible: string; pion: Pion | null }
export interface OptionsFlottant { teinte?: number; corps?: number; duree?: number; retard?: number }
/** Une chose posée sur la carte (récolte, passage, coffre…), avec son ombre. */
export interface Objet { image: Phaser.GameObjects.Image; ombre: Phaser.GameObjects.Image | null; case: Case; source: Image; detruire(): void }

const PLANTES = /herbe|fleur|touffe|arbre|roseau|buisson|pommier|palmier|pin\b|sapin|chou|ble\b|epi|feuill|fougere|haie|vigne|algue|plante|champi/;

export class VueCarte implements Terrain {
  readonly camera: CameraCarte;
  readonly calques: Calques;
  readonly pions = new Map<string, Pion>();
  readonly decors: DecorVu[] = [];
  readonly poses: DecorPose[];
  sol!: SolPeint;
  vitesse = 1;
  /** Appelés à chaque image, après les personnages (lumière, météo, effets). */
  readonly suite = new Set<(t: number, dt: number) => void>();
  /** Case montrée du doigt : les grands décors qui la cachent s'effacent. */
  pointee: Case | null = null;
  detruite = false;
  private readonly flottants: Flottant[] = [];
  private readonly objets = new Set<Objet>();
  private readonly noms: Phaser.GameObjects.BitmapText[] = [];
  private compteur = 0;

  private constructor(readonly scene: Phaser.Scene, readonly carte: CarteJouable, readonly biome: BiomeDef, readonly options: OptionsVue) {
    this.poses = poserDecors(carte);
    this.camera = new CameraCarte(scene, carte.boite, options.densite);
    creerOmbreRonde(scene); texturePion(scene);
    this.calques = new Calques(scene, c => this.point(c));
  }

  /** Charge ce qu'il faut et monte la carte. Null si l'on est déjà reparti ailleurs. */
  static async ouvrir(scene: Phaser.Scene, carte: CarteJouable, biome: BiomeDef, options: OptionsVue): Promise<VueCarte> {
    const v = new VueCarte(scene, carte, biome, options), q = options.qualite;
    const finesse = q === 'haute' ? 2 : q === 'normale' ? 1.6 : 1.15;
    const atlas = new Set(['communs', 'icones-ui', 'effets']);
    for (const d of carte.decors) { const a = imageDecor(d.id, carte.zone, d.variante); if (a) atlas.add(atlasDe(a.nom)!); }
    for (const r of carte.recoltes) { const a = atlasDe(D.recolte(r.ressource).dessin); if (a) atlas.add(a); atlas.add('recoltes'); }   // une récolte vient parfois d'un pays voisin, et ce qu'elle laisse est dans la planche commune
    await Promise.all([chargerAtlas(scene, [...atlas]), creerPolice(scene)]);
    if (v.detruite) return v;
    v.sol = await SolPeint.peindre(scene, carte, { finesse: Math.min(finesse, Math.max(1.15, options.densite)), flancs: biome.flancs, dessus: () => ombresDecors(scene, v.poses) });
    if (v.detruite) { v.sol.detruire(); return v; }
    v.poserDecorsVus();
    scene.cameras.main.setBackgroundColor(biome.style === 'mer' ? assombrir(biome.palette.dominante, 0.94) : assombrir(biome.palette.ombre, 0.42));   // au large, l'horizon se perd dans la clarté
    return v;
  }

  private poserDecorsVus(): void {
    for (const d of this.poses) {
      const i = this.scene.add.image(d.x, d.y, d.image.cle, d.image.nom).setOrigin(d.miroir ? 1 - d.piedX / d.w : d.piedX / d.w, 1).setScale(d.w / d.image.w, d.h / d.image.h).setFlipX(d.miroir).setDepth(d.prof);
      // Deux arbres pareils n'ont jamais tout à fait la même lumière
      const g = 1 - 0.09 * alea(d.case[0], d.case[1]), r = Math.round(255 * g), b = Math.round(255 * (g - 0.02 + 0.04 * alea(d.case[1], d.case[0])));
      i.setTint((r << 16) | (Math.round(255 * Math.min(1, g + 0.01)) << 8) | Math.min(255, b));
      this.decors.push({ pose: d, image: i, haut: d.h > 74, alpha: 1, vise: 1, souple: this.options.qualite === 'haute' && PLANTES.test(d.id) ? 0.006 + 0.5 / d.h : 0, gene: false });
    }
  }

  // --- Géométrie ---------------------------------------------------------------------------------------------------------
  relief(c: Case): number { return this.carte.relief[c[1]]?.[c[0]] ?? 0; }
  hauteurCase(c: Case): number { return hauteurDe(this.carte, c[0], c[1]); }
  /** Une case d'eau que l'on traverse en barque. */
  flots(c: Case): boolean { return aFlot(this.carte, c[0], c[1]); }
  /** Centre d'une case à l'écran du monde, relief compris. */
  point(c: Case): { x: number; y: number } { return { x: pointX(c[0], c[1]), y: pointY(c[0], c[1]) - this.hauteurCase(c) }; }
  /** Case sous un point du monde (la plus haute d'abord), ou null hors du terrain. */
  caseEn(X: number, Y: number): Case | null {
    const { flot, matieres } = this.carte, basse = flot ? caseEn(X, Y - CREUX) : null;
    if (basse && matieres[basse[1]]?.[basse[0]] === flot) return basse;
    for (let r = 3; r >= 0; r--) { const c = caseEn(X, Y + r * PALIER); if (this.relief(c) === r && (this.carte.terrain[c[1]]?.[c[0]] ?? 'vide') !== 'vide') return c; }
    return null;
  }
  terrain(c: Case): 'sol' | 'plein' | 'vide' | 'eau' { return this.carte.terrain[c[1]]?.[c[0]] ?? 'vide'; }

  // --- Personnages --------------------------------------------------------------------------------------------------------
  ajouter(id: string, a: Apparence, o: OptionsPion): Pion {
    this.pions.get(id)?.detruire();
    const p = new Pion(this, id, a, o);
    this.pions.set(id, p);
    return p;
  }
  retirer(id: string): void { this.pions.get(id)?.detruire(); this.pions.delete(id); }
  /** Le personnage touché : celui de devant l'emporte. */
  pionEn(X: number, Y: number, marge = 0, filtre: (p: Pion) => boolean = () => true): Pion | null {
    let m: Pion | null = null;
    for (const p of this.pions.values()) if (filtre(p) && p.contient(X, Y, marge) && (!m || p.cx + p.cy > m.cx + m.cy)) m = p;
    return m;
  }

  // --- Choses posées ------------------------------------------------------------------------------------------------------
  /** Pose une image peinte sur une case. `hauteur` en unités monde (sinon sa taille naturelle). */
  poser(source: Image, c: Case, o: { hauteur?: number; echelle?: number; k?: number; ombre?: boolean; decalage?: [number, number]; miroir?: boolean } = {}): Objet {
    const p = this.point(c), s = o.hauteur ? o.hauteur / source.h : (o.echelle ?? 1) / 3.2, x = p.x + (o.decalage?.[0] ?? 0), y = p.y + 6 + (o.decalage?.[1] ?? 0);
    const image = this.scene.add.image(x, y, source.cle, source.nom).setOrigin(o.miroir ? 1 - source.piedX / source.w : source.piedX / source.w, 0.98).setScale(s).setFlipX(!!o.miroir).setDepth(profondeur(c[0], c[1], o.k ?? 1));
    const ombre = o.ombre === false ? null : this.scene.add.image(x + 3, y - 2, 'ombre-ronde').setTint(0x10180f).setAlpha(0.55).setDisplaySize(Math.max(18, source.base * s * 1.7), Math.max(9, source.base * s * 0.85)).setDepth(-789);
    const objet: Objet = { image, ombre, case: c, source, detruire: () => { image.destroy(); ombre?.destroy(); this.objets.delete(objet); } };
    this.objets.add(objet);
    return objet;
  }

  /** Place des noms posés sur les décors, en unités monde (les habitants s'en écartent). */
  get cartouches(): { x: number; y: number; l: number; h: number }[] { return this.noms.map(n => ({ x: n.x, y: n.y, l: n.width, h: n.height })); }
  /** Un petit nom au-dessus d'un décor dont on peut se servir. */
  nommer(texte: string, decor: Phaser.GameObjects.Image): void {
    const b = decor.getBounds();
    this.noms.push(ecrire(this.scene, texte, 12.5, 0xffe9bd).setPosition(b.centerX, b.top - 6).setDepth(PLAN.textes));
  }

  // --- Textes qui montent -------------------------------------------------------------------------------------------------
  /** Bas des cadres posés en haut de l'écran, en pixels de page (le plateau le donne). */
  entete: () => number = () => 0;
  flotter(texte: string, ou: Pion | { x: number; y: number }, o: OptionsFlottant = {}): void {
    const pion = ou instanceof Pion ? ou : null, p = pion ? pion.tete : (ou as { x: number; y: number }), cible = pion ? pion.id : `${Math.round(p.x)},${Math.round(p.y)}`, t = this.scene.time.now;
    const recents = this.flottants.filter(f => f.cible === cible && t - f.debut < 520).length, debut = t + (o.retard ?? 0) + recents * 70, corps = (o.corps ?? 22) / Math.max(0.6, Math.min(1.15, this.camera.zoom / 0.85));
    const e = ecrire(this.scene, texte, corps, o.teinte ?? 0xffffff).setDepth(PLAN.textes + 10).setAlpha(0);
    // Il finit sa montée 48 unités plus haut : il doit rester lisible, donc sous les cadres du haut et entre les bords de l'écran
    const b = this.camera.bords(this.entete()), plafond = b.y + 50 + e.height / 2, x = e.width + 12 > b.w ? b.x + b.w / 2 : Math.min(Math.max(p.x, b.x + 6 + e.width / 2), b.x + b.w - 6 - e.width / 2);
    // Deux textes au même endroit au même moment : le nouveau se range au-dessus, ou dessous s'il n'y a plus de place
    let y = Math.max(plafond, p.y + 6), sens = -1;
    for (let i = 0; i < 6; i++) {
      const q = this.flottants.find(f => Math.abs(f.debut - debut) < 620 && Math.abs(f.x - x) < (f.o.width + e.width) * 0.46 && Math.abs(f.y - y) < (f.o.height + e.height) * 0.36); if (!q) break;
      // Parti plus tard, il monte en retard : au-dessus, on lui laisse l'avance que l'autre a prise, sinon ils se croisent
      const pas = (q.o.height + e.height) * 0.37, avance = 40 * (1 - (1 - Math.min(1, Math.max(0, debut - q.debut) / q.duree)) ** 2); if (q.y - pas - avance < plafond) sens = 1; y = q.y + (sens < 0 ? -pas - avance : pas);
    }
    this.flottants.push({ o: e, x, y, debut, duree: (o.duree ?? 1150) / Math.sqrt(this.vitesse), taille: e.scale, cible, pion });
  }
  private majFlottants(t: number): void {
    for (let i = this.flottants.length - 1; i >= 0; i--) {
      const f = this.flottants[i]!, k = (t - f.debut) / f.duree;
      if (k < 0) continue;
      if (k >= 1) { f.o.destroy(); this.flottants.splice(i, 1); continue; }
      const pop = k < 0.14 ? 0.5 + 0.75 * (k / 0.14) : k < 0.26 ? 1.25 - 0.25 * ((k - 0.14) / 0.12) : 1, monte = 1 - (1 - k) * (1 - k);
      f.o.setPosition(f.x, f.y - 8 - 40 * monte).setScale(f.taille * pop).setAlpha(k > 0.72 ? (1 - k) / 0.28 : 1);
    }
  }

  /** Un petit être posé là (position en cases) serait-il caché par un décor bas ? Les grands s'effacent d'eux-mêmes. */
  cache(cx: number, cy: number, l: number, h: number): boolean {
    const p = this.point([Math.round(cx), Math.round(cy)]), x = p.x + pointX(cx, cy) - pointX(Math.round(cx), Math.round(cy)), y = p.y + pointY(cx, cy) - pointY(Math.round(cx), Math.round(cy)) + 5, prof = profondeur(cx, cy, 4);
    return this.decors.some(({ haut, casse, pose: q }) => {
      if (haut || casse || q.prof <= prof) return false;
      const x0 = q.x - q.piedX, large = Math.min(x + l / 2, x0 + q.w * 0.9) - Math.max(x - l / 2, x0 + q.w * 0.1), haute = Math.min(y, q.y) - Math.max(y - h, q.y - q.h * 0.9);
      return large > l * 0.4 && haute > h * 0.4;
    });
  }

  /** Le décor peint sous ce point du monde, le plus proche de nous d'abord. Un dessin ne remplit pas les coins de son cadre. */
  decorSous(X: number, Y: number, filtre: (id: string) => boolean = () => true): DecorVu | null {
    for (let i = this.decors.length - 1; i >= 0; i--) {
      const d = this.decors[i]!, q = d.pose, x0 = q.x - q.piedX;
      if (!d.casse && X > x0 + q.w * 0.08 && X < x0 + q.w * 0.92 && Y > q.y - q.h * 0.96 && Y < q.y + 3 && filtre(q.id)) return d;
    }
    return null;
  }

  // --- Vie ----------------------------------------------------------------------------------------------------------------
  /** Ces cases doivent se voir (portée d'un sort, places de départ) : ce qui se dresse devant elles s'efface tant qu'on en a besoin. */
  degager(cases: readonly Case[]): void {
    const pts = cases.map(c => ({ ...this.point(c), prof: profondeur(c[0], c[1], 5) }));
    for (const d of this.decors) {
      if (!d.haut) continue;
      const q = d.pose, x0 = q.x - q.piedX + q.w * 0.1, x1 = x0 + q.w * 0.8, y0 = q.y - q.h * 0.94;
      d.gene = pts.some(p => p.prof < q.prof && p.x > x0 && p.x < x1 && p.y > y0 && p.y < q.y - 8);
    }
  }
  /** Un décor dont une case s'est ouverte n'est plus là : il s'efface. Rend les cases qu'il occupait. */
  casser(ouverte: (c: Case) => boolean): Case[] {
    const o: Case[] = [];
    for (const d of this.decors) {
      if (!d.pose.bloquant) continue;
      const [cx, cy] = d.pose.case, [ex, ey] = d.pose.emprise, l: Case[] = [];
      for (let y = 0; y < ey; y++) for (let x = 0; x < ex; x++) l.push([cx - x, cy - y]);
      if (d.casse ||= l.some(ouverte)) { d.vise = 0; o.push(...l); }
    }
    return o;
  }
  /** Les grands décors s'effacent devant les personnages, ce qu'on peut toucher (récolte, passage, signe) et la case pointée. */
  private majDecors(t: number, dt: number): void {
    if (++this.compteur % 4 === 0) {
      const pions = [...this.pions.values()].flatMap(p => [p, ...(p.compagnon ? [p.compagnon] : [])]).map(p => ({ b: p.boite, prof: profondeur(p.cx, p.cy, 5) }));
      for (const { image: i } of this.objets) if (i.visible) pions.push({ b: { x: i.x - i.displayWidth * i.originX, y: i.y - i.displayHeight * i.originY, w: i.displayWidth, h: i.displayHeight }, prof: i.depth });
      if (this.pointee) { const p = this.point(this.pointee); pions.push({ b: { x: p.x - 16, y: p.y - 22, w: 32, h: 26 }, prof: profondeur(this.pointee[0], this.pointee[1], 5) }); }
      for (const d of this.decors) {
        if (!d.haut || d.casse) continue;
        const q = d.pose, x0 = q.x - q.piedX + q.w * 0.14, x1 = x0 + q.w * 0.72, y0 = q.y - q.h * 0.94, y1 = q.y - 14;
        // Plus il cache, plus il s'efface : un bout de chaussure ne suffit pas à rendre une maison fantôme
        let cache = d.gene ? 1 : 0;
        for (const p of pions) if (p.prof < q.prof && p.b.x + p.b.w * 0.7 > x0 && p.b.x + p.b.w * 0.3 < x1 && p.b.y + p.b.h * 0.3 < y1) cache = Math.max(cache, (p.b.y + p.b.h - y0) / p.b.h);
        d.vise = cache <= 0.12 ? 1 : 1 - 0.64 * Math.min(1, (cache - 0.12) / 0.36);
      }
    }
    for (const d of this.decors) {
      if (d.alpha !== d.vise) { const k = 1 - Math.exp(-dt / 90); d.alpha += (d.vise - d.alpha) * k; if (Math.abs(d.alpha - d.vise) < 0.01) d.alpha = d.vise; d.image.setAlpha(d.alpha); }
      if (d.souple) d.image.setRotation(Math.sin(t / 900 + d.pose.x * 0.013) * d.souple + Math.sin(t / 430 + d.pose.y * 0.02) * d.souple * 0.35);
    }
  }

  maj(t: number, dt: number): void {
    if (this.detruite || !this.sol) return;
    for (const p of this.pions.values()) p.maj(t, dt);
    this.majDecors(t, dt); this.calques.maj(t); this.majFlottants(t);
    this.camera.maj(dt);
    for (const f of this.suite) f(t, dt);
  }

  /** Enlève tout ce qui n'est pas le décor : une autre scène reprend la même carte. */
  vider(): void {
    for (const p of this.pions.values()) p.detruire(); this.pions.clear();
    for (const o of [...this.objets]) o.detruire();
    for (const f of this.flottants) f.o.destroy(); this.flottants.length = 0;
    for (const n of this.noms) n.destroy(); this.noms.length = 0;
    for (const d of this.decors) if (d.casse) { d.casse = false; d.vise = 1; }
    this.calques.toutEffacer(); this.degager([]); this.pointee = null; this.vitesse = 1; this.camera.suivre(null); this.camera.debord = DEBORD;
  }
  detruire(): void {
    if (this.detruite) return;
    this.vider();
    this.detruite = true;
    for (const d of this.decors) d.image.destroy(); this.decors.length = 0;
    this.calques.detruire(); this.suite.clear(); this.sol?.detruire();
  }
}

const alea = (x: number, y: number): number => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
/** Couleur de fond : l'ombre de la zone, encore plus sombre. */
export function assombrir(hex: string, k: number): string {
  const n = parseInt(hex.slice(1), 16);
  return `rgb(${Math.round((n >> 16 & 255) * k)},${Math.round((n >> 8 & 255) * k)},${Math.round((n & 255) * k)})`;
}

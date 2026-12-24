// La lumière du moment : une petite texture peinte à l'échelle de la carte, tendue au-dessus du plateau et multipliée avec lui.
// On y garde la moitié de la lumière : 0,5 ne change rien, 1 double la clarté. Une lampe peut donc vraiment éclairer.
import * as Phaser from 'phaser';
import type { Qualite, VueCarte } from '../carte';
import { PLAN } from '../constantes';
import type { Pion } from '../pion';
import { type Pinceau, Tapis } from './cases';
import { cadre } from './formes';
import { type Moment, entier } from './heure';
import type { Lampe } from './lampes';
import { type Contexte, type Crayon, Feuille, LUEUR, Porteur, type Rendu, etendre } from './lot';
import type { Lueurs } from './lueurs';

const HALO = cadre('halo'), MARGE = 120;
/** Points de texture par unité du monde. */
const FINESSE: Record<Qualite, number> = { haute: 0.26, normale: 0.2, basse: 0.13 };
const { sin } = Math;

/** Comment brûle une lampe à cet instant, autour de 1. */
export function flamber(l: Lampe, t: number): number {
  const p = l.phase;
  switch (l.sorte) {
    case 'flamme': return 0.94 + 0.09 * sin(t * 9.1 + p) * sin(t * 5.3 + p * 2) + 0.06 * sin(t * 13.7 + p * 3);
    case 'neon': { const k = sin(t * 0.9 + p) * sin(t * 0.37 + p * 2); return k > 0.86 ? 0.35 + 0.65 * Math.abs(sin(t * 31)) : 1; }
    case 'fenetre': return 0.95 + 0.05 * sin(t * 1.7 + p);
    default: return 0.97 + 0.04 * sin(t * 2.3 + p) + 0.02 * sin(t * 7.1 + p * 2);
  }
}

/** Le fond : soleil et ombres de nuages. */
class Fond extends Tapis {
  constructor(scene: Phaser.Scene, private readonly m: Moment, private readonly b: { x: number; y: number; w: number; h: number }, private readonly nuages: boolean) { super(scene, 0, true); }
  protected habiller(p: Pinceau): void { const { m, b } = this; p.ciel(b.x, b.y, b.w, b.h, entier(m.vif, 0.5), entier(m.sombre, 0.5), this.nuages ? m.contraste : 0, this.nuages ? m.rais : 0, m.nuages); }
}
/** Les halos : lampes, feux au sol, éclairs des sorts, et un peu de lumière autour de chacun. */
class Halos extends Feuille {
  temps = 0;
  private crayon!: Crayon;
  constructor(private readonly vue: VueCarte, private readonly m: Moment, private readonly lampes: readonly Lampe[], private readonly lueurs: Lueurs) { super(vue.scene, 0, true); }
  private poser(x: number, y: number, r: number, teinte: number, force: number, aplat = 0.74): void { this.crayon.image(HALO, LUEUR, x, y, r, r * aplat, 1, 0, 1, teinte, Math.min(1, force), 0); }
  private readonly autour = (p: Pion): void => { this.poser(p.corps.x, p.corps.y - p.corps.z - 22, 88, 0xffe6c4, 0.15 * this.m.nuit); };
  protected tracer(c: Crayon): void {
    const { nuit } = this.m, t = this.temps;
    this.crayon = c;
    for (let i = 0; i < this.lampes.length; i++) {
      const l = this.lampes[i]!, k = (l.jour + (1 - l.jour) * nuit) * flamber(l, t);
      if (k < 0.02 || !l.rayon) continue;
      if (l.lueur) { this.poser(l.x, l.pied + (l.y - l.pied) * 0.4, l.rayon, l.teinte, 0.42 * k); this.poser(l.x, l.y, l.rayon * 0.46, l.teinte, 0.26 * k, 1); } else this.poser(l.x, l.pied, l.rayon, l.teinte, 0.2 * k);
    }
    if (nuit > 0.05) this.vue.pions.forEach(this.autour);
    for (const f of this.lueurs.foyers) this.poser(f.x, f.y, f.rayon, f.teinte, f.force * (0.1 + 0.32 * nuit) * (0.93 + 0.07 * sin(t * 7 + f.x)));
    for (let i = 0; i < this.lueurs.vives.length; i++) { const v = this.lueurs.vives[i]!, k = 1 - v.age / v.duree; if (v.duree > 0 && k > 0) this.poser(v.x, v.y, v.rayon * (1.15 - 0.15 * k), v.teinte, v.force * k * (0.22 + 0.4 * nuit)); }
  }
}
/** La texture tendue sur la vue. */
class Drap extends Porteur {
  constructor(scene: Phaser.Scene, private readonly source: () => Phaser.Textures.DynamicTexture | null, private readonly b: { x: number; y: number; w: number; h: number }) { super(scene, PLAN.lumiere); this.porteur.setBlendMode(fusion(scene)); }
  protected dessiner(r: Rendu, ctx: Contexte): void { const t = this.source(), { b } = this; if (t) etendre(r, ctx, t.source[0]!.glTexture!, b.x, b.y, b.w, b.h); }
}
const fusions = new WeakMap<Rendu, number>();
/** Deux fois le produit des couleurs : une fusion de plus pour Phaser, déclarée une seule fois par partie. */
function fusion(scene: Phaser.Scene): number {
  const r = scene.renderer as Rendu; let n = fusions.get(r);
  if (n === undefined) fusions.set(r, (n = r.addBlendMode([r.gl.DST_COLOR, r.gl.SRC_COLOR], r.gl.FUNC_ADD)));
  return n;
}

let serie = 0;
export class Lumiere {
  private readonly cle = `ciel:${++serie}`;
  private readonly b: { x: number; y: number; w: number; h: number };
  private readonly l: number; private readonly h: number;
  private dyn: Phaser.Textures.DynamicTexture | null = null;
  private readonly fond: Fond; private readonly halos: Halos; private readonly drap: Drap;

  constructor(private readonly vue: VueCarte, qualite: Qualite, m: Moment, lampes: readonly Lampe[], lueurs: Lueurs) {
    const { scene, carte: { boite: b } } = vue, f = FINESSE[qualite], pair = (v: number) => { const n = Math.ceil(v * f / 2) * 2; return (n & (n - 1)) === 0 ? n + 2 : n; };
    this.b = { x: b.x - MARGE, y: b.y - MARGE, w: b.w + MARGE * 2, h: b.h + MARGE * 2 }; this.l = pair(this.b.w); this.h = pair(this.b.h);
    this.fond = new Fond(scene, m, this.b, qualite === 'haute'); this.halos = new Halos(vue, m, lampes, lueurs);
    this.drap = new Drap(scene, () => this.dyn, this.b); this.drap.montrer(true);
    this.monter();
    scene.renderer.on(Phaser.Renderer.Events.RESTORE_WEBGL, this.monter, this);
  }
  /** (Re)crée la texture : au départ, et quand le téléphone l'a perdue. */
  private monter(): void {
    const t = this.vue.scene.textures, { b } = this;
    if (t.exists(this.cle)) t.remove(this.cle);
    this.dyn = t.addDynamicTexture(this.cle, this.l, this.h, true);
    if (!this.dyn) return;
    this.dyn.camera.setOrigin(0, 0).setZoom(this.l / b.w, this.h / b.h).setScroll(b.x, b.y);
    // Les ordres sont gardés : repeindre ne crée plus rien
    this.dyn.draw(this.fond.affiche).draw(this.halos.affiche).preserve(true);
    this.dyn.render();
  }
  repeindre(temps: number): void { this.fond.temps = temps; this.halos.temps = temps; this.dyn?.render(); }
  montrer(oui: boolean): void { this.drap.montrer(oui); }
  detruire(): void {
    this.vue.scene.renderer.off(Phaser.Renderer.Events.RESTORE_WEBGL, this.monter, this);
    this.fond.detruire(); this.halos.detruire(); this.drap.detruire(); this.dyn = null;
    if (this.vue.scene.textures.exists(this.cle)) this.vue.scene.textures.remove(this.cle);
  }
}

// Un corps peint qui bouge : l'image est posée sur un maillage souple que le code respire, penche, écrase, fait marcher.
import * as Phaser from 'phaser';
import type { Direction } from '../types/commun';
import { OMBRE, creerOmbreRonde } from './decors';

export type Anim = 'repos' | 'marche' | 'attaque' | 'incantation' | 'coup' | 'chute' | 'victoire' | 'saut' | 'apparition' | 'parade';

/** Une vue peinte : où elle est dans sa texture, et combien elle mesure dans le monde. */
export interface Vue { cle: string; x: number; y: number; w: number; h: number; tl: number; th: number; piedX: number; base: number }
export interface Apparence {
  /** De face (regarde en bas à gauche), et de dos si elle existe. */
  avant: Vue; arriere?: Vue;
  /** Où regarde le dos peint : en haut à droite (NE, par défaut) ou en haut à gauche (NO : les artisans). */
  dosVers?: 'NE' | 'NO';
  /** Hauteur dans le monde. */
  hauteur: number;
  /** Rythme : 1 = homme, plus petit = plus lourd. */
  vif?: number;
  /** Ne touche pas le sol : flotte à cette hauteur. */
  flotte?: number;
}

const NX = 4, NY = 6, NV = (NX + 1) * (NY + 1);
const DUREES: Record<Anim, number> = { repos: 0, marche: 0, attaque: 460, incantation: 620, coup: 380, chute: 620, victoire: 900, saut: 420, apparition: 460, parade: 420 };
const INDICES: number[] = [];
for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) { const a = j * (NX + 1) + i, b = a + 1, c = a + NX + 1, d = c + 1; INDICES.push(a, b, c, 0, b, d, c, 0); }

interface Pose { dx: number; dy: number; ex: number; ey: number; rot: number; cis: number; gonfle: number; jambe: number; alpha: number; eclat: number }
const P: Pose = { dx: 0, dy: 0, ex: 1, ey: 1, rot: 0, cis: 0, gonfle: 0, jambe: 0, alpha: 1, eclat: 0 };
const doux = (t: number) => t * t * (3 - 2 * t), borne = (t: number) => (t < 0 ? 0 : t > 1 ? 1 : t), part = (t: number, a: number, b: number) => borne((t - a) / (b - a));

export class Corps {
  readonly maille: Phaser.GameObjects.Mesh2D;
  readonly ombre: Phaser.GameObjects.Mesh2D;
  readonly contact: Phaser.GameObjects.Image;
  x = 0; y = 0;
  /** Hauteur au-dessus du sol (bond). */
  z = 0;
  direction: Direction = 'SO';
  echelle = 1;
  private vue: Vue;
  private miroir = false;
  private anim: Anim = 'repos';
  private debut = 0;
  private duree = 0;
  private vers = { x: -1, y: 0 };
  private fini: (() => void) | null = null;
  private readonly phase = Math.random() * 6.28;
  private alphaVoulu = 1;
  private teinte = 0xffffff;
  private figee = false;

  constructor(readonly scene: Phaser.Scene, public apparence: Apparence) {
    this.vue = apparence.avant;
    const v = new Array<number>(NV * 4).fill(0);
    this.ombre = new Phaser.GameObjects.Mesh2D(scene, 0, 0, this.vue.cle, new Array<number>(16).fill(0), [0, 1, 2, 0, 1, 3, 2, 0]);
    this.ombre.setTintMode(Phaser.TintModes.FILL).setTint(0x10180f);
    this.maille = new Phaser.GameObjects.Mesh2D(scene, 0, 0, this.vue.cle, v, INDICES.slice());
    creerOmbreRonde(scene);
    this.contact = scene.add.image(0, 0, 'ombre-ronde').setTint(0x10180f);
    scene.add.existing(this.ombre); scene.add.existing(this.maille);
    this.poserTexture();
  }

  /** Change d'apparence (équipement, transformation) sans interrompre l'animation. */
  habiller(a: Apparence): void { this.apparence = a; this.choisirVue(); }

  regarder(d: Direction): void { if (d !== this.direction) { this.direction = d; this.choisirVue(); } }

  private choisirVue(): void {
    const a = this.apparence, dos = (this.direction === 'NE' || this.direction === 'NO') && a.arriere;
    this.vue = dos ? a.arriere! : a.avant;
    // Face peinte vers SO ; dos peint vers NE ou NO.
    this.miroir = dos ? this.direction !== (a.dosVers ?? 'NE') : this.direction === 'SE' || this.direction === 'NE';
    if (this.maille.texture.key !== this.vue.cle) { this.maille.setTexture(this.vue.cle); this.ombre.setTexture(this.vue.cle); }
    this.poserTexture();
  }

  private poserTexture(): void {
    const { vue: q, maille, ombre } = this, v = maille.vertices, o = ombre.vertices;
    for (let j = 0, k = 0; j <= NY; j++) for (let i = 0; i <= NX; i++, k += 4) { v[k + 2] = (q.x + q.w * i / NX) / q.tl; v[k + 3] = 1 - (q.y + q.h * j / NY) / q.th; }
    for (let k = 0; k < 4; k++) { o[k * 4 + 2] = (q.x + q.w * (k & 1)) / q.tl; o[k * 4 + 3] = 1 - (q.y + q.h * (k >> 1)) / q.th; }
  }

  jouer(anim: Anim, o: { duree?: number; vers?: { x: number; y: number }; garder?: boolean } = {}): Promise<void> {
    this.fini?.(); this.fini = null;
    this.anim = anim; this.debut = this.scene.time.now; this.duree = o.duree ?? DUREES[anim] / (this.apparence.vif ?? 1); this.figee = !!o.garder;
    if (o.vers) { const n = Math.hypot(o.vers.x, o.vers.y) || 1; this.vers = { x: o.vers.x / n, y: o.vers.y / n }; } else this.vers = { x: this.miroir ? 1 : -1, y: this.direction[0] === 'N' ? -0.5 : 0.5 };
    if (!this.duree) return Promise.resolve();
    return new Promise(f => { this.fini = f; });
  }
  get enCours(): Anim { return this.anim; }

  transparence(a: number): void { this.alphaVoulu = a; }
  teinter(c: number): void { this.teinte = c; }
  /** Visé : le corps s'éclaire doucement, en cadence. */
  vise = false;

  /** À chaque image : pose du moment, puis déformation du maillage. */
  maj(t: number): void {
    const { vue: q, apparence: a, maille, ombre } = this, vif = a.vif ?? 1, s = a.hauteur / q.h * this.echelle, H = q.h * s, W = q.w * s, pied = q.piedX * s;
    let p = this.duree ? (t - this.debut) / this.duree : 0;
    if (this.duree && p >= 1) {
      p = 1;
      const f = this.fini; this.fini = null;
      if (!this.figee && this.anim !== 'chute') { this.anim = 'repos'; this.duree = 0; }
      f?.();
    }
    const w = t / 1000 * vif + this.phase, r = Math.sin(w * 2.6);
    P.dx = P.dy = P.rot = P.cis = P.jambe = P.eclat = 0; P.alpha = 1;
    P.ex = 1 - 0.010 * r; P.ey = 1 + 0.017 * r; P.gonfle = 0.016 * r; P.cis = 0.012 * Math.sin(w * 1.3);
    switch (this.anim) {
      case 'marche': {
        const c = (t - this.debut) / 1000 * vif * 5.6, saut = Math.abs(Math.sin(c * Math.PI / 2));
        P.dy = -H * 0.05 * saut; P.ey = 1 + 0.035 * saut - 0.02; P.ex = 1 - 0.02 * saut + 0.012; P.rot = 0.045 * Math.sin(c * Math.PI); P.jambe = Math.sin(c * Math.PI); P.cis = 0.05 * (this.miroir ? 1 : -1);
        break;
      }
      case 'attaque': {
        const elan = doux(part(p, 0, 0.36)) * (1 - doux(part(p, 0.36, 0.5))), coup = doux(part(p, 0.34, 0.5)) * (1 - doux(part(p, 0.56, 1)));
        P.dx = this.vers.x * H * (0.24 * coup - 0.08 * elan); P.dy = this.vers.y * H * (0.14 * coup - 0.05 * elan) - H * 0.05 * coup;
        P.cis = this.vers.x * (0.26 * coup - 0.16 * elan); P.ey *= 1 - 0.09 * elan + 0.06 * coup; P.ex *= 1 + 0.07 * elan - 0.03 * coup;
        break;
      }
      case 'incantation': {
        const m = doux(part(p, 0, 0.4)) * (1 - doux(part(p, 0.7, 1))), tr = Math.sin(p * 60) * m;
        P.dy = -H * 0.05 * m; P.ey *= 1 + 0.08 * m; P.ex *= 1 - 0.045 * m; P.dx = tr * 0.8; P.eclat = 0.22 * m; P.gonfle += 0.05 * m;
        break;
      }
      case 'parade': { const m = Math.sin(Math.PI * p); P.ey *= 1 - 0.1 * m; P.ex *= 1 + 0.09 * m; P.eclat = 0.18 * m; break; }
      case 'coup': {
        const m = Math.exp(-5 * p), v = Math.cos(p * 26) * m;
        P.dx = -this.vers.x * H * 0.10 * v; P.cis = -this.vers.x * 0.22 * v; P.ey *= 1 - 0.10 * m; P.ex *= 1 + 0.08 * m; P.eclat = 0.85 * (1 - part(p, 0, 0.42));
        break;
      }
      case 'chute': {
        const m = doux(part(p, 0.12, 0.7)); P.ey = 1 - 0.86 * m; P.ex = 1 + 0.34 * m - 0.1 * part(p, 0.7, 1); P.cis = this.vers.x * -0.25 * m; P.alpha = 1 - doux(part(p, 0.62, 1)); P.eclat = 0.6 * (1 - part(p, 0, 0.3));
        break;
      }
      case 'victoire': { const c = p * 3 % 1, saut = Math.sin(Math.PI * c); P.dy = -H * 0.16 * saut; P.ey *= 1 + 0.10 * saut - 0.10 * (1 - Math.min(1, saut * 3)); P.ex *= 1 - 0.05 * saut + 0.07 * (1 - Math.min(1, saut * 3)); break; }
      case 'saut': { const m = Math.sin(Math.PI * p); P.ey *= 1 + 0.12 * m; P.ex *= 1 - 0.07 * m; P.cis = this.vers.x * 0.12 * (1 - 2 * p); break; }
      case 'apparition': { const m = p < 1 ? 1 - Math.pow(2, -9 * p) * Math.cos(p * 9) : 1; P.ex = m * (1 + 0.3 * (1 - p)); P.ey = m; P.alpha = part(p, 0, 0.25); P.eclat = 0.8 * (1 - p); break; }
      default:
    }
    const flotte = a.flotte ? a.flotte + Math.sin(w * 1.9) * a.flotte * 0.25 : 0, haut = this.z + flotte - P.dy;
    const X = this.x + P.dx, Y = this.y - this.z - flotte + P.dy, m = this.miroir ? -1 : 1, cos = Math.cos(P.rot), sin = Math.sin(P.rot), v = maille.vertices;
    for (let j = 0, k = 0; j <= NY; j++) {
      const f = 1 - j / NY, y0 = -H * f * P.ey, g = 1 + P.gonfle * Math.sin(Math.PI * f), bas = f < 0.34 ? 1 - f / 0.34 : 0, cis = P.cis * f * f * H;
      for (let i = 0; i <= NX; i++, k += 4) {
        const ux = (W * i / NX - pied) * m, u = ux / (W * 0.5), pas = P.jambe > 0 ? Math.max(0, -u) * P.jambe : Math.max(0, u) * -P.jambe;
        const x = ux * P.ex * g + cis, y = y0 - bas * pas * H * 0.11;
        v[k] = X + x * cos - y * sin; v[k + 1] = Y + x * sin + y * cos;
      }
    }
    if (this.vise) P.eclat = Math.max(P.eclat, 0.13 + 0.12 * Math.sin(t / 115));
    const al = P.alpha * this.alphaVoulu;
    maille.setAlpha(al);
    if (P.eclat > 0.02) { const e = Math.round(255 * Math.min(1, P.eclat)); maille.setTintMode(Phaser.TintModes.ADD).setTint((e << 16) | (e << 8) | Math.round(e * 0.86)); }
    else maille.setTintMode(Phaser.TintModes.MULTIPLY).setTint(this.teinte);
    // L'ombre : la silhouette couchée ; elle s'éloigne et pâlit quand le corps s'élève.
    const o = ombre.vertices, hx = H * OMBRE.x * P.ey, hy = H * OMBRE.y * P.ey, sx = this.x + P.dx * 0.8 + haut * OMBRE.x, sy = this.y - 1 + haut * OMBRE.y, x0 = -pied * m * P.ex, x1 = (W - pied) * m * P.ex;
    o[0] = sx + x0 + hx; o[1] = sy + hy; o[4] = sx + x1 + hx; o[5] = sy + hy; o[8] = sx + x0; o[9] = sy; o[12] = sx + x1; o[13] = sy;
    const f = al * Math.max(0.3, 1 - haut / 150), rc = q.base * s * 0.58 + H * 0.06;
    ombre.setAlpha(0.42 * f);
    this.contact.setPosition(this.x + P.dx * 0.8 + haut * OMBRE.x * 0.6, this.y - rc * 0.18 + haut * OMBRE.y * 0.6).setDisplaySize(rc * 2.2, rc * 1.15).setAlpha(0.8 * f);
  }

  profondeur(p: number): void { this.maille.setDepth(p); this.ombre.setDepth(-790); this.contact.setDepth(-789); }
  /** Boîte approximative à l'écran, pour toucher et pour les étiquettes. */
  get boite(): { x: number; y: number; w: number; h: number } {
    const q = this.vue, s = this.apparence.hauteur / q.h * this.echelle, m = this.miroir ? q.w - q.piedX : q.piedX;
    return { x: this.x - m * s, y: this.y - this.z - (this.apparence.flotte ?? 0) - q.h * s, w: q.w * s, h: q.h * s };
  }
  detruire(): void { this.fini?.(); this.fini = null; this.maille.destroy(); this.ombre.destroy(); this.contact.destroy(); }
}

// Un corps peint qui bouge : l'image est posée sur un maillage souple que le code respire, penche, écrase, fait marcher.
import * as Phaser from 'phaser';
import type { Direction } from '../types/commun';
import { OMBRE, creerOmbreRonde } from './decors';
import { type Selle, hauteurLigne } from './montures';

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
  /** Une monture : où l'on s'assied. */
  selle?: Selle;
  /** Elle a des roues : elle tressaute au lieu de marcher. */
  roule?: boolean;
  /** Une barque : la part de l'image sous le milieu de la coque, au ras de l'eau. Elle ne respire pas, elle roule et tangue. */
  vogue?: number;
  /** Hauteur des hanches (part de l'image, depuis le bas), pour s'asseoir. */
  hanche?: number;
}

/** Un maillage : `nx` colonnes de carreaux sur `ny` rangs ; chaque sommet a sa place dans l'image (parts, 0,0 en haut à gauche). */
interface Grille { nx: number; ny: number; a: number[]; b: number[] }
const regulier = (n: number) => Array.from({ length: n + 1 }, (_, i) => i / n);
function grille(colonnes: number[], rangs: (x: number) => number[]): Grille {
  const r = colonnes.map(rangs), ny = r[0]!.length - 1, g: Grille = { nx: colonnes.length - 1, ny, a: [], b: [] };
  for (let j = 0; j <= ny; j++) for (let i = 0; i < colonnes.length; i++) { g.a.push(colonnes[i]!); g.b.push(r[i]![j]!); }
  return g;
}
const CORPS = grille(regulier(4), () => regulier(6));
/** Une monture : trois rangs au-dessus de la ligne de la selle, quatre en dessous. */
const AU_DESSUS = 3, AU_DESSOUS = 4;
const grilleSellee = (q: Selle): Grille => grille([...new Set([...regulier(4).filter(x => q.ligne.every(p => Math.abs(p[0] - x) > 0.05)), ...q.ligne.map(p => p[0])])].sort((a, b) => a - b),
  x => { const h = hauteurLigne(q.ligne, x); return [...Array.from({ length: AU_DESSUS }, (_, i) => h * i / AU_DESSUS), ...Array.from({ length: AU_DESSOUS + 1 }, (_, i) => h + (1 - h) * i / AU_DESSOUS)]; });
const DUREES: Record<Anim, number> = { repos: 0, marche: 0, attaque: 460, incantation: 620, coup: 380, chute: 620, victoire: 900, saut: 420, apparition: 460, parade: 420 };
/** Les triangles d'une grille, à partir d'un rang. */
function triangles({ nx, ny }: Grille, rang = 0): number[] {
  const o: number[] = [];
  for (let j = rang; j < ny; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i, b = a + 1, c = a + nx + 1, d = c + 1; o.push(a, b, c, 0, b, d, c, 0); }
  return o;
}
const INDICES = triangles(CORPS);
/** Assis, on plie les jambes. */
const JAMBES = 0.42;

interface Pose { dx: number; dy: number; ex: number; ey: number; rot: number; cis: number; gonfle: number; jambe: number; alpha: number; eclat: number }
const P: Pose = { dx: 0, dy: 0, ex: 1, ey: 1, rot: 0, cis: 0, gonfle: 0, jambe: 0, alpha: 1, eclat: 0 };
const PT = { x: 0, y: 0 };
const doux = (t: number) => t * t * (3 - 2 * t), borne = (t: number) => (t < 0 ? 0 : t > 1 ? 1 : t), part = (t: number, a: number, b: number) => borne((t - a) / (b - a));

export class Corps {
  readonly maille: Phaser.GameObjects.Mesh2D;
  readonly ombre: Phaser.GameObjects.Mesh2D;
  readonly contact: Phaser.GameObjects.Image;
  /** Ce qu'une monture montre devant les jambes de qui la monte (mêmes sommets que `maille`). */
  private readonly devant: Phaser.GameObjects.Mesh2D | null = null;
  private readonly grille: Grille;
  /** Où est la selle en ce moment, dans le monde : elle suit les mouvements de la bête. */
  readonly siege = { x: 0, y: 0 };
  /** Assis sur une monture : là où posent les hanches. Il ne touche plus le sol. */
  assise: { x: number; y: number; penche: number } | null = null;
  /** Rythme des pas : 1 = d'ordinaire. */
  cadence = 1;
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
    const q = apparence.selle;
    this.grille = q ? grilleSellee(q) : CORPS;
    const v = new Array<number>(this.grille.a.length * 4).fill(0);
    this.ombre = new Phaser.GameObjects.Mesh2D(scene, 0, 0, this.vue.cle, new Array<number>(16).fill(0), [0, 1, 2, 0, 1, 3, 2, 0]);
    this.ombre.setTintMode(Phaser.TintModes.FILL).setTint(0x10180f);
    this.maille = new Phaser.GameObjects.Mesh2D(scene, 0, 0, this.vue.cle, v, q ? triangles(this.grille) : INDICES.slice());
    if (q) {
      this.devant = new Phaser.GameObjects.Mesh2D(scene, 0, 0, this.vue.cle, v, triangles(this.grille, AU_DESSUS));
      this.devant.vertices = this.maille.vertices;
    }
    creerOmbreRonde(scene);
    this.contact = scene.add.image(0, 0, 'ombre-ronde').setTint(0x10180f);
    scene.add.existing(this.ombre); scene.add.existing(this.maille); if (this.devant) scene.add.existing(this.devant);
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
    if (this.maille.texture.key !== this.vue.cle) { this.maille.setTexture(this.vue.cle); this.ombre.setTexture(this.vue.cle); this.devant?.setTexture(this.vue.cle); }
    this.poserTexture();
  }

  private poserTexture(): void {
    const { vue: q, maille, ombre, grille: { a, b } } = this, v = maille.vertices, o = ombre.vertices;
    for (let n = 0; n < a.length; n++) { v[n * 4 + 2] = (q.x + q.w * a[n]!) / q.tl; v[n * 4 + 3] = 1 - (q.y + q.h * b[n]!) / q.th; }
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
  /** Sans son ombre : ce qui est posé dans une barque n'en jette pas sur l'eau. */
  ombrer(oui: boolean): void { this.ombre.setVisible(oui); this.contact.setVisible(oui); }
  montrer(oui: boolean): void { for (const o of [this.maille, this.devant, this.ombre, this.contact]) o?.setVisible(oui); }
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
        const c = (t - this.debut) / 1000 * vif * this.cadence * 5.6, saut = Math.abs(Math.sin(c * Math.PI / 2));
        // Des roues : de petits cahots, et la caisse qui se cabre un peu
        if (a.roule) { P.dy = -H * (0.012 * Math.abs(Math.sin(c * 4.7)) + 0.014 * saut); P.rot = 0.016 * Math.sin(c * 5.3) - 0.03 * (this.miroir ? 1 : -1); break; }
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
    if (a.vogue) {
      // La coque est raide : l'eau la berce, et elle lève un peu la proue quand on rame
      const rame = this.anim === 'marche', c = (t - this.debut) / 1000 * this.cadence;
      P.ex = P.ey = 1; P.gonfle = P.cis = P.jambe = 0; P.dy = H * (0.016 * Math.sin(w * 2.1) - (rame ? 0.03 * Math.abs(Math.sin(c * 5.2)) : 0));
      P.rot = 0.02 * Math.sin(w * 1.4) + (rame ? 0.022 * Math.sin(c * 5.2) + 0.028 * (this.miroir ? -1 : 1) : 0);
    }
    // Assis, le corps est posé par les hanches, les jambes pliées
    const s0 = this.assise, hanche = s0 ? a.hanche ?? 0.3 : 0;
    if (s0) P.rot += s0.penche;
    const flotte = a.flotte && !s0 ? a.flotte + Math.sin(w * 1.9) * a.flotte * 0.25 : a.vogue ? -a.vogue * H : 0, haut = this.z - P.dy + (a.vogue ? 0 : flotte);
    const X = (s0 ? s0.x : this.x) + P.dx, Y = (s0 ? s0.y : this.y - this.z - flotte) + P.dy, m = this.miroir ? -1 : 1, cos = Math.cos(P.rot), sin = Math.sin(P.rot), v = maille.vertices, { a: ga, b: gb } = this.grille;
    // Un point de l'image, déformé par la pose
    const poser = (u0: number, v0: number): void => {
      const f = 1 - v0, y0 = -H * (s0 ? (f - hanche) * (f < hanche ? JAMBES : 1) : f) * P.ey, g = 1 + P.gonfle * Math.sin(Math.PI * f), bas = f < 0.34 ? 1 - f / 0.34 : 0;
      const ux = (W * u0 - pied) * m, u = ux / (W * 0.5), pas = P.jambe > 0 ? Math.max(0, -u) * P.jambe : Math.max(0, u) * -P.jambe, x = ux * P.ex * g + P.cis * f * f * H, y = y0 - bas * pas * H * 0.11;
      PT.x = X + x * cos - y * sin; PT.y = Y + x * sin + y * cos;
    };
    for (let n = 0; n < ga.length; n++) { poser(ga[n]!, gb[n]!); v[n * 4] = PT.x; v[n * 4 + 1] = PT.y; }
    if (a.selle) { poser(a.selle.x, a.selle.y); this.siege.x = PT.x; this.siege.y = PT.y; }
    if (this.vise) P.eclat = Math.max(P.eclat, 0.13 + 0.12 * Math.sin(t / 115));
    const al = P.alpha * this.alphaVoulu;
    maille.setAlpha(al);
    if (P.eclat > 0.02) { const e = Math.round(255 * Math.min(1, P.eclat)); maille.setTintMode(Phaser.TintModes.ADD).setTint((e << 16) | (e << 8) | Math.round(e * 0.86)); }
    else maille.setTintMode(Phaser.TintModes.MULTIPLY).setTint(this.teinte);
    if (this.devant) { this.devant.vertices = maille.vertices; this.devant.setAlpha(al).setTintMode(maille.tintMode).setTint(maille.tint); }
    if (s0) { ombre.setAlpha(0); this.contact.setAlpha(0); return; }
    // L'ombre : la silhouette couchée ; elle s'éloigne et pâlit quand le corps s'élève.
    const o = ombre.vertices, hx = H * OMBRE.x * P.ey, hy = H * OMBRE.y * P.ey, sx = this.x + P.dx * 0.8 + haut * OMBRE.x, sy = this.y - 1 + haut * OMBRE.y, x0 = -pied * m * P.ex, x1 = (W - pied) * m * P.ex;
    o[0] = sx + x0 + hx; o[1] = sy + hy; o[4] = sx + x1 + hx; o[5] = sy + hy; o[8] = sx + x0; o[9] = sy; o[12] = sx + x1; o[13] = sy;
    const f = al * Math.max(0.3, 1 - haut / 150), rc = q.base * s * 0.58 + H * 0.06;
    ombre.setAlpha(0.42 * f);
    this.contact.setPosition(this.x + P.dx * 0.8 + haut * OMBRE.x * 0.6, this.y - rc * 0.18 + haut * OMBRE.y * 0.6).setDisplaySize(rc * 2.2, rc * 1.15).setAlpha(0.8 * f);
  }

  profondeur(p: number): void { this.maille.setDepth(p); this.devant?.setDepth(p + 0.4); this.ombre.setDepth(-790); this.contact.setDepth(-789); }
  /** Boîte approximative à l'écran, pour toucher et pour les étiquettes. */
  get boite(): { x: number; y: number; w: number; h: number } {
    const q = this.vue, s = this.apparence.hauteur / q.h * this.echelle, m = this.miroir ? q.w - q.piedX : q.piedX;
    if (this.assise) return { x: this.assise.x - m * s, y: this.assise.y - q.h * s * (1 - (this.apparence.hanche ?? 0.3)), w: q.w * s, h: q.h * s };
    return { x: this.x - m * s, y: this.y - this.z - (this.apparence.flotte ?? 0) - q.h * s * (1 - (this.apparence.vogue ?? 0)), w: q.w * s, h: q.h * s };
  }
  detruire(): void { this.fini?.(); this.fini = null; this.maille.destroy(); this.devant?.destroy(); this.ombre.destroy(); this.contact.destroy(); }
}

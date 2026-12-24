// La caméra d'une carte : suit, cadre, glisse, pince, sans jamais sortir du décor ni passer sous l'interface.
import type * as Phaser from 'phaser';

export interface Marges { haut: number; bas: number; gauche: number; droite: number }
export interface Cadre { x: number; y: number; w: number; h: number }
const borne = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
export const DEBORD = 46, DEBORD_COMBAT = 170;

export class CameraCarte {
  /** Centre voulu (monde) et zoom voulu, en pixels de page par unité monde. */
  private vx: number; private vy: number; private vz: number;
  private x: number; private y: number; private z: number;
  private marges: Marges = { haut: 0, bas: 0, gauche: 0, droite: 0 };
  private suivi: (() => { x: number; y: number } | null) | null = null;
  private elan = { x: 0, y: 0 };
  private secousse = { force: 0, t: 0 };
  /** Débord permis autour de la carte, en unités monde. En combat, il est plus large : un boss adossé au fond de sa salle doit tenir en entier. */
  debord = DEBORD;
  /** Hauteur (pixels de page) des petits cadres posés en haut de l'écran : au bord nord, on descend la vue d'autant pour ne rien y cacher. */
  survol = 0;

  constructor(private readonly scene: Phaser.Scene, private readonly cadre: Cadre, public densite: number) {
    this.vx = this.x = cadre.x + cadre.w / 2; this.vy = this.y = cadre.y + cadre.h / 2; this.vz = this.z = this.zoomNormal();
    this.appliquer();
  }

  /** Taille de la vue en pixels de page, interface déduite. */
  private get vue(): { l: number; h: number } {
    const { width, height } = this.scene.scale, m = this.marges;
    return { l: Math.max(80, width / this.densite - m.gauche - m.droite), h: Math.max(80, height / this.densite - m.haut - m.bas) };
  }
  /** Zoom confortable : sept à neuf cases en largeur sur un téléphone, plus sur un grand écran. */
  zoomNormal(): number { const { l, h } = this.vue, petit = Math.min(l, h); return borne(petit / 470, 0.72, 1.25); }
  /** Zoom où toute la carte tient. */
  zoomEntier(): number { const { l, h } = this.vue; return Math.min(l / (this.cadre.w + 24), h / (this.cadre.h + 40)); }
  private get zMin(): number { return Math.min(this.zoomEntier() * 0.96, 0.6); }
  get zoom(): number { return this.vz; }
  get centre(): { x: number; y: number } { return { x: this.vx, y: this.vy }; }

  reglerMarges(m: Partial<Marges>): void { Object.assign(this.marges, m); this.limiter(); }
  suivre(f: (() => { x: number; y: number } | null) | null): void { this.suivi = f; }

  private limiter(): void {
    const { l, h } = this.vue, c = this.cadre, D = this.debord, w = l / this.vz / 2, k = h / this.vz / 2;
    this.vz = borne(this.vz, this.zMin, 1.9);
    this.vx = w * 2 >= c.w + D * 2 ? c.x + c.w / 2 : borne(this.vx, c.x - D + w, c.x + c.w + D - w);
    this.vy = k * 2 >= c.h + D * 2 ? c.y + c.h / 2 : borne(this.vy, c.y - D * 1.6 - this.survol / this.vz + k, c.y + c.h + D - k);
  }

  /** Place la caméra tout de suite. */
  poser(x: number, y: number, zoom = this.vz): void { this.vx = x; this.vy = y; this.vz = zoom; this.limiter(); this.x = this.vx; this.y = this.vy; this.z = this.vz; this.elan.x = this.elan.y = 0; this.appliquer(); }
  /** Va en douceur vers un point. */
  aller(x: number, y: number, zoom = this.vz): void { this.vx = x; this.vy = y; this.vz = zoom; this.elan.x = this.elan.y = 0; this.limiter(); }
  /** Cadre un ensemble de points, sans zoomer plus que le zoom normal. */
  cadrer(points: readonly { x: number; y: number }[], o: { marge?: number; zoomMax?: number; tout?: boolean } = {}): void {
    if (!points.length) return;
    const m = o.marge ?? 70, xs = points.map(p => p.x), ys = points.map(p => p.y), x0 = Math.min(...xs) - m, x1 = Math.max(...xs) + m, y0 = Math.min(...ys) - m * 1.3, y1 = Math.max(...ys) + m * 0.7, { l, h } = this.vue;
    const z = Math.min(l / (x1 - x0), h / (y1 - y0), o.zoomMax ?? this.zoomNormal());
    this.aller((x0 + x1) / 2, (y0 + y1) / 2, o.tout ? z : Math.max(z, this.zMin));
  }
  /** Rapproche le point de la vue seulement s'il en sort (marge en pixels de page). */
  montrer(p: { x: number; y: number }, marge = 90): void {
    const { l, h } = this.vue, w = Math.max(20, l / 2 - marge) / this.vz, k = Math.max(20, h / 2 - marge) / this.vz, dx = p.x - this.vx, dy = p.y - this.vy;
    if (Math.abs(dx) > w || Math.abs(dy) > k) this.aller(this.vx + dx - borne(dx, -w, w), this.vy + dy - borne(dy, -k, k));
  }
  /** Fait entrer tout un cadre dans la vue. S'il est trop large, il est centré ; trop haut, on en garde le haut. */
  contenir(b: Cadre, marge = 14): void {
    const { l, h } = this.vue, w = Math.max(20, l / 2 - marge) / this.vz, k = Math.max(20, h / 2 - marge) / this.vz;
    const x = b.w > w * 2 ? b.x + b.w / 2 : borne(this.vx, b.x + b.w - w, b.x + w), y = b.h > k * 2 ? b.y + k : borne(this.vy, b.y + b.h - k, b.y + k);
    if (Math.abs(x - this.vx) + Math.abs(y - this.vy) > 0.5) this.aller(x, y);
  }

  glisser(dx: number, dy: number): void { this.vx -= dx / this.vz; this.vy -= dy / this.vz; this.limiter(); this.x = this.vx; this.y = this.vy; }
  lacher(vx: number, vy: number): void { this.elan = { x: borne(vx, -2.5, 2.5), y: borne(vy, -2.5, 2.5) }; }
  /** Zoome autour d'un point de la page. */
  pincer(f: number, px: number, py: number): void {
    const a = this.versMonde(px, py), z = this.vz;
    this.vz = borne(this.vz * f, this.zMin, 1.9); this.z = this.vz;
    const k = 1 - z / this.vz; this.vx += (a.x - this.vx) * k; this.vy += (a.y - this.vy) * k;
    this.limiter(); this.x = this.vx; this.y = this.vy; this.appliquer();
  }
  secouer(force: number): void { this.secousse = { force: Math.max(force, this.secousse.force), t: 0 }; }

  versMonde(px: number, py: number): { x: number; y: number } {
    const { width, height } = this.scene.scale, d = this.densite, m = this.marges;
    return { x: this.x + (px - width / d / 2 - (m.gauche - m.droite) / 2) / this.z, y: this.y + (py - height / d / 2 - (m.haut - m.bas) / 2) / this.z };
  }
  versPage(X: number, Y: number): { x: number; y: number } {
    const { width, height } = this.scene.scale, d = this.densite, m = this.marges;
    return { x: (X - this.x) * this.z + width / d / 2 + (m.gauche - m.droite) / 2, y: (Y - this.y) * this.z + height / d / 2 + (m.haut - m.bas) / 2 };
  }

  /** Ce que la vue montrera une fois arrivée, en unités monde. `haut` : pixels de page couverts par les cadres posés en haut de l'écran. */
  bords(haut = 0): Cadre {
    const { width, height } = this.scene.scale, m = this.marges, L = width / this.densite, H = height / this.densite, y0 = Math.max(haut, m.haut);
    return { x: this.vx + (m.gauche - L / 2 - (m.gauche - m.droite) / 2) / this.vz, y: this.vy + (y0 - H / 2 - (m.haut - m.bas) / 2) / this.vz, w: (L - m.gauche - m.droite) / this.vz, h: (H - m.bas - y0) / this.vz };
  }

  private appliquer(): void {
    const c = this.scene.cameras.main, m = this.marges, q = this.secousse, f = q.force * Math.max(0, 1 - q.t / 320), sx = Math.sin(q.t * 0.09) * f, sy = Math.cos(q.t * 0.117) * f * 0.7;
    c.setZoom(this.z * this.densite);
    c.centerOn(this.x - (m.gauche - m.droite) / 2 / this.z + sx, this.y - (m.haut - m.bas) / 2 / this.z + sy);
  }
  /** Vrai si l'image doit être redessinée (la caméra bouge encore). */
  maj(dt: number): boolean {
    const p = this.suivi?.();
    if (p) { this.vx = p.x; this.vy = p.y; this.limiter(); }
    if (this.elan.x || this.elan.y) {
      this.vx -= this.elan.x * dt / this.vz; this.vy -= this.elan.y * dt / this.vz; this.limiter(); this.x = this.vx; this.y = this.vy;
      const a = Math.exp(-dt / 190); this.elan.x *= a; this.elan.y *= a;
      if (Math.abs(this.elan.x) + Math.abs(this.elan.y) < 0.015) this.elan.x = this.elan.y = 0;
    }
    const k = 1 - Math.exp(-dt / 130), dx = this.vx - this.x, dy = this.vy - this.y, dz = this.vz - this.z;
    this.x += dx * k; this.y += dy * k; this.z += dz * k;
    if (Math.abs(dx) + Math.abs(dy) < 0.05) { this.x = this.vx; this.y = this.vy; }
    if (Math.abs(dz) < 0.0005) this.z = this.vz;
    if (this.secousse.force) { this.secousse.t += dt; if (this.secousse.t > 320) this.secousse.force = 0; }
    this.appliquer();
    return Math.abs(dx) + Math.abs(dy) > 0.05 || Math.abs(dz) > 0.0005 || this.secousse.force > 0;
  }
  /** L'écran a changé de taille ou d'orientation. */
  redimensionner(densite = this.densite): void { this.densite = densite; this.limiter(); this.x = this.vx; this.y = this.vy; this.z = this.vz; this.appliquer(); }
}

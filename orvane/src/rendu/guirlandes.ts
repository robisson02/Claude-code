// Un village en fête : de toit en toit, des fanions aux couleurs du pays, que le vent balance.
import type * as Phaser from 'phaser';
import type { Case } from '../types/commun';
import type { VueCarte } from './carte';
import { PLAN, pointX, pointY } from './constantes';
import { image } from './images';
import type { DecorPose } from './pose';

/** Longueur d'une guirlande, à l'écran, en unités du monde ; combien il y en a ; l'écart entre deux fanions ; ce qu'elle pend, en part de sa longueur. */
const COURTE = 110, LONGUE = 340, NOMBRE = 5, PAS = 22, MOU = 0.075;
/** Hauteur d'un fanion et épaisseur de la corde, en unités du monde. */
const FANION = 21, CORDE = 2.6;
/** Plus loin que cela du milieu du village, on ne tend plus rien. */
const AUTOUR = 620;

export interface Point { x: number; y: number }
export type Corde = readonly [Point, Point];

/** Où accrocher, en part de la hauteur du dessin : au front des maisons, en haut de ce qui est planté. */
const CROCHETS: Readonly<Record<string, number>> = { lanterne: 0.93, torche: 0.9, etal: 0.86 };
export function accroches(poses: readonly DecorPose[], maisons: ReadonlySet<string>): Point[] {
  return poses.flatMap(q => (maisons.has(q.id) ? [{ x: q.x - q.piedX + q.w / 2, y: q.y - q.h * 0.7 }] : CROCHETS[q.id] ? [{ x: q.x, y: q.y - q.h * CROCHETS[q.id]! }] : []));
}
/** Se croisent-elles ailleurs qu'à leurs bouts ? */
function croisent([a, b]: Corde, [c, d]: Corde): boolean {
  const cote = (p: Point, q: Point, r: Point) => Math.sign((q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x));
  if ([a, b].some(p => p === c || p === d)) return false;
  return cote(a, b, c) !== cote(a, b, d) && cote(c, d, a) !== cote(c, d, b);
}
/** Les plus belles paires, les plus proches du milieu d'abord : deux guirlandes au plus par accroche, et jamais croisées. */
export function tendre(points: readonly Point[], milieu: Point): Corde[] {
  const paires: { c: Corde; d: number }[] = [], prises = new Map<Point, number>(), o: Corde[] = [];
  points.forEach((a, i) => points.slice(i + 1).forEach(b => {
    const dx = Math.abs(a.x - b.x), dy = Math.abs(a.y - b.y), l = Math.hypot(dx, dy), d = Math.hypot((a.x + b.x) / 2 - milieu.x, (a.y + b.y) / 2 - milieu.y);
    // Trop raide, elle aurait l'air de tomber
    if (l >= COURTE && l <= LONGUE && dy < dx * 1.1 && d < AUTOUR) paires.push({ c: [a, b], d: d + l * 0.25 });
  }));
  for (const { c } of paires.sort((x, y) => x.d - y.d)) {
    if (o.length >= NOMBRE) break;
    if (c.some(p => (prises.get(p) ?? 0) >= 2) || o.some(q => croisent(c, q))) continue;
    o.push(c); for (const p of c) prises.set(p, (prises.get(p) ?? 0) + 1);
  }
  return o;
}

export class Guirlandes {
  private readonly fanions: { i: Phaser.GameObjects.Image; angle: number; phase: number }[] = [];
  private readonly cordes: Phaser.GameObjects.Image[] = [];
  private temps = 0;

  constructor(private readonly vue: VueCarte, maisons: ReadonlySet<string>, couleurs: readonly number[], milieu: Case, reduit: boolean) {
    const corde = image('corde'), toiles = ['fanion', 'fanion~2', 'fanion~3'].flatMap(n => image(n) ?? []);
    if (!corde || !toiles.length) return;
    tendre(accroches(vue.poses, maisons), { x: pointX(milieu[0], milieu[1]), y: pointY(milieu[0], milieu[1]) - 40 }).forEach(([a, b], g) => {
      const l = Math.hypot(a.x - b.x, a.y - b.y), n = Math.max(4, Math.round(l / PAS)), en = (t: number): Point => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t + l * MOU * 4 * t * (1 - t) });
      for (let k = 0; k < n; k++) {
        const p = en(k / n), q = en((k + 1) / n), angle = Math.atan2(q.y - p.y, q.x - p.x), long = Math.hypot(q.x - p.x, q.y - p.y);
        this.cordes.push(vue.scene.add.image(p.x, p.y, corde.cle, corde.nom).setOrigin(0, 0.5).setScale((long + 1.5) / corde.w, CORDE / corde.h).setRotation(angle).setDepth(PLAN.dessus - 11));
        const t = toiles[(k + g) % toiles.length]!, m = { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 }, a0 = b.x < a.x ? angle + Math.PI : angle;
        this.fanions.push({ i: vue.scene.add.image(m.x, m.y - 1, t.cle, t.nom).setOrigin(0.5, 0.04).setScale(FANION / t.h).setRotation(a0 * 0.6).setTint(couleurs[(k + g) % couleurs.length]!).setDepth(PLAN.dessus - 10), angle: a0 * 0.6, phase: k * 0.7 + g * 1.9 });
      }
    });
    if (!reduit && this.fanions.length) vue.suite.add(this.maj);
  }
  /** Le vent passe d'un fanion à l'autre, par bouffées. */
  private readonly maj = (_t: number, dt: number): void => {
    this.temps += Math.min(dt, 100) / 1000;
    const t = this.temps, force = 0.07 + 0.06 * Math.sin(t * 0.45);
    for (const f of this.fanions) f.i.rotation = f.angle + Math.sin(t * 2.3 - f.phase) * force;
  };
  detruire(): void { this.vue.suite.delete(this.maj); for (const f of this.fanions) f.i.destroy(); for (const c of this.cordes) c.destroy(); this.fanions.length = this.cordes.length = 0; }
}

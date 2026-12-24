// Les ombres des décors d'une carte, couchées au sol. Leur place et leur image : pose.ts.
import * as Phaser from 'phaser';
import type { DecorPose } from './pose';

export { FINESSE_DECOR, imageDecor, poserDecors, type DecorPose } from './pose';

/** Direction des ombres : le soleil est haut, en arrière à gauche. */
export const OMBRE = { x: 0.46, y: 0.21 };

/** Tache d'ombre douce, sous les pieds. */
export function creerOmbreRonde(scene: Phaser.Scene): void {
  if (scene.textures.exists('ombre-ronde')) return;
  const c = scene.textures.createCanvas('ombre-ronde', 64, 64)!, g = c.context.createRadialGradient(32, 32, 4, 32, 32, 31);
  g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(0.5, 'rgba(0,0,0,.7)'); g.addColorStop(1, 'rgba(0,0,0,0)');
  c.context.fillStyle = g; c.context.fillRect(0, 0, 64, 64); c.refresh();
}

/** Les ombres de tous les décors, en quelques maillages prêts à être figés dans le sol. */
export function ombresDecors(scene: Phaser.Scene, poses: readonly DecorPose[], force = 0.42): Phaser.GameObjects.GameObject[] {
  creerOmbreRonde(scene);
  const lots = new Map<string, { v: number[]; i: number[] }>(), quad = (cle: string, p: number[], u0: number, v0: number, u1: number, v1: number) => {
    let l = lots.get(cle); if (!l) lots.set(cle, (l = { v: [], i: [] }));
    const n = l.v.length / 4;
    // haut gauche, haut droite, bas gauche, bas droite
    l.v.push(p[0]!, p[1]!, u0, v0, p[2]!, p[3]!, u1, v0, p[4]!, p[5]!, u0, v1, p[6]!, p[7]!, u1, v1);
    l.i.push(n, n + 1, n + 2, 0, n + 1, n + 3, n + 2, 0);
  };
  for (const d of poses) {
    const im = d.image, h = d.h, x0 = d.x - d.piedX, x1 = x0 + d.w, yb = d.y - 1, tx = h * OMBRE.x, ty = h * OMBRE.y;
    let u0 = im.x / im.tl, u1 = (im.x + im.w) / im.tl; if (d.miroir) [u0, u1] = [u1, u0];
    const v0 = 1 - im.y / im.th, v1 = 1 - (im.y + im.h) / im.th;
    if (d.bloquant) quad(im.cle, [x0 + tx, yb + ty, x1 + tx, yb + ty, x0, yb, x1, yb], u0, v0, u1, v1);
    const r = d.base * (d.bloquant ? 0.86 : 0.7) + 4, ry = r * 0.5, cy = d.y - d.base * 0.2;
    quad('ombre-ronde', [d.x - r, cy - ry, d.x + r, cy - ry, d.x - r, cy + ry, d.x + r, cy + ry], 0, 1, 1, 0);
  }
  return [...lots].map(([cle, l]) => {
    const m = new Phaser.GameObjects.Mesh2D(scene, 0, 0, cle, l.v, l.i);
    m.setTintMode(Phaser.TintModes.FILL).setTint(0x10180f).setAlpha(cle === 'ombre-ronde' ? force * 0.9 : force);
    return m;
  });
}

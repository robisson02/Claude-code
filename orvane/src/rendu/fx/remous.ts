// Le grand tourbillon d'une mer : un disque peint vu de dessus, qui tourne dans un cadre écrasé de moitié, comme le sol. Deux images, deux vitesses.
import type { VueCarte } from '../carte';
import { PLAN } from '../constantes';
import { image } from '../images';

/** Côté d'une case, vue de dessus, en unités monde. */
const CASE = 32 * Math.SQRT2;
/** Radians par seconde : le large, puis le cœur, qui file plus vite. */
const TOURS = [0.32, 0.95] as const;

export class Remous {
  private readonly cadre: Phaser.GameObjects.Container; private readonly disques: readonly Phaser.GameObjects.Image[];
  static de(vue: VueCarte): Remous | null { return vue.carte.remous && image(`fx-${vue.carte.zone}-tourbillon`) ? new Remous(vue) : null; }
  private constructor(vue: VueCarte) {
    const { case: c, rayon } = vue.carte.remous!, im = image(`fx-${vue.carte.zone}-tourbillon`)!, p = vue.point(c);
    this.disques = [1, 0.5].map(k => vue.scene.add.image(0, 0, im.cle, im.nom).setScale((rayon * 2 * CASE * k) / im.w));
    this.cadre = vue.scene.add.container(p.x, p.y, [...this.disques]).setScale(1, 0.5).setDepth(PLAN.eau + 1);
  }
  /** `s` : secondes écoulées. */
  tourner(s: number): void { this.disques.forEach((d, i) => { d.rotation = -s * TOURS[i]!; }); }
  detruire(): void { this.cadre.destroy(true); }
}

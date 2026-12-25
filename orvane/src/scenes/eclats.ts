// De petits éclats au-dessus d'une chose à toucher : un signe de secret, un décor à fouiller.
import { PLAN } from '../rendu/constantes';
import type { VueCarte } from '../rendu/carte';
import { image } from '../rendu/images';

/** Trois éclats, l'un après l'autre, dans ce cadre du monde : on les voit même si un arbre passe devant. */
export function eclats(vue: VueCarte, b: { x: number; y: number; w: number; h: number }): void {
  const eclat = image('fx-impact');
  if (!eclat) return;
  for (let k = 0; k < 3; k++) {
    const taille = (40 - 9 * k) / eclat.w, o = vue.scene.add.image(b.x + b.w / 2 + (Math.random() - 0.5) * b.w * 0.6, b.y + b.h * (0.2 + 0.45 * Math.random()), eclat.cle, eclat.nom)
      .setDepth(PLAN.dessus).setAlpha(0).setScale(taille * 0.3).setAngle(45 * Math.random());
    vue.scene.tweens.add({ targets: o, alpha: { from: 0, to: 1 }, scale: taille, angle: o.angle + 50, duration: 340, hold: 130, delay: k * 230, yoyo: true, ease: 'Sine.out', onComplete: () => o.destroy() });
  }
}

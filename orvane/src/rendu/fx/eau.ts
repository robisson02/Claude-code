// L'eau qui bouge : un tapis sur les cases d'eau seulement, calé sur la rive peinte. Reflets qui se croisent, éclats, écume qui va et vient.
import type { VueCarte } from '../carte';
import { DEMI_H, PALIER, PLAN, pointX, pointY } from '../constantes';
import { COTE_DONNEES, DECALAGE_DONNEES } from '../sol/nuanceur';
import { type Pinceau, Rive, Tapis } from './cases';

/** L'eau est peinte un peu plus bas que le sol. */
const CREUX = PALIER * 0.55;

/** Relève les cases d'eau de la carte. Null s'il n'y en a pas. */
function relever(vue: VueCarte): Rive | null {
  const { carte, sol } = vue, d = sol.donnees;
  if (!d.aEau) return null;
  const N = COTE_DONNEES, DEC = DECALAGE_DONNEES, poids = (i: number, j: number) => d.poidsB[((Math.max(0, Math.min(N - 1, j + DEC))) * N + Math.max(0, Math.min(N - 1, i + DEC))) * 4 + 1]! / 255;
  /** Poids au point (x, y), en cases (les coins sont aux demis). */
  const lire = (x: number, y: number) => { const u = x + 0.5, v = y + 0.5, i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j; return (poids(i, j) * (1 - a) + poids(i + 1, j) * a) * (1 - b) + (poids(i, j + 1) * (1 - a) + poids(i + 1, j + 1) * a) * b; };
  const quatre = (x: number, y: number) => { let o = 0; [[-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5], [0.5, 0.5]].forEach(([a, b], k) => { o |= Math.round(255 * lire(x + a!, y + b!)) << (k * 8); }); return o >>> 0; };
  const lue = (x: number, y: number, canal: number) => d.cases[((Math.max(0, Math.min(N - 1, y + DEC))) * N + Math.max(0, Math.min(N - 1, x + DEC))) * 4 + canal]!;
  /** Planches et autres sols à bord net : l'eau ne passe jamais dessus. */
  const dur = (x: number, y: number) => lue(x, y, 2) > 127, eau = (x: number, y: number) => lue(x, y, 0) === 180, vide = (x: number, y: number) => lue(x, y, 0) === 0, haut = (x: number, y: number) => lue(x, y, 1) / 60;
  /** Une terre au-dessus de l'eau qui la touche : une falaise. */
  const falaise = (x: number, y: number) => { if (eau(x, y) || vide(x, y)) return false; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) if (eau(x + a, y + b) && haut(x + a, y + b) < haut(x, y)) return true; return false; };
  /** De combien la case (x, y) dépasse l'eau de niveau h, en parts de case (un palier fait 14 unités, une case 32). Une rive en pente douce ne cache rien. */
  const depasse = (x: number, y: number, h: number) => (eau(x, y) || vide(x, y) || (d.eauDouce && !dur(x, y) && haut(x, y) <= h) ? 0 : ((haut(x, y) - h + 0.55) * PALIER) / (2 * DEMI_H));
  /** Ce que cachent, du même côté, la case de devant et celle d'après, si elle est assez haute. */
  const cache = (x: number, y: number, h: number) => Math.round(255 * Math.max(0, Math.min(1, Math.max(depasse(x, y, h), depasse(x + 1, y + 1, h) - 1))));
  const cases: ConstructorParameters<typeof Rive>[0][number][] = [], M = 4;
  for (let y = -M; y < carte.hauteur + M; y++) for (let x = -M; x < carte.largeur + M; x++) {
    const h = haut(x, y), devant = (cache(x + 1, y, h) | (cache(x, y + 1, h) << 8) | (cache(x + 1, y + 1, h) << 16)) >>> 0;
    let cotes = devant;
    if (d.eauDouce) {
      if (vide(x, y) || dur(x, y) || falaise(x, y) || Math.max(lire(x - 0.5, y - 0.5), lire(x + 0.5, y - 0.5), lire(x - 0.5, y + 0.5), lire(x + 0.5, y + 0.5)) < 0.3) continue;
    } else {
      if (!eau(x, y)) continue;
      cotes = 0; [[0, -1], [1, 0], [0, 1], [-1, 0]].forEach(([a, b], k) => { if (!eau(x + a!, y + b!)) cotes |= 255 << (k * 8); });
    }
    // Hors du terrain, la carte se fond dans l'ombre : l'eau aussi
    const Y = pointY(x, y) - h * PALIER, dehors = Math.max(0, carte.boite.x + DEMI_H - pointX(x, y), pointX(x, y) - carte.boite.x - carte.boite.w + DEMI_H, carte.boite.y - Y, Y - carte.boite.y - carte.boite.h) / 90;
    if (dehors < 1) cases.push({ X: pointX(x, y), Y: Y + CREUX, cx: x, cy: y, plein: 1 - dehors, ici: d.eauDouce ? quatre(x, y) : 0, bas: d.eauDouce ? quatre(x + 0.24, y + 0.24) : devant, cotes: cotes >>> 0 });
  }
  return cases.length ? new Rive(cases, !d.eauDouce) : null;
}

export class Eau extends Tapis {
  alpha = 1; vif = 0xffffff; sombre = 0x10303a;
  private constructor(vue: VueCarte, private readonly rive: Rive) { super(vue.scene, PLAN.eau); this.montrer(true); }
  static de(vue: VueCarte): Eau | null { const r = relever(vue); return r && new Eau(vue, r); }
  get cases(): number { return this.rive.n; }
  protected habiller(p: Pinceau): void { p.eau(this.rive, this.vif, this.sombre, this.alpha); }
}

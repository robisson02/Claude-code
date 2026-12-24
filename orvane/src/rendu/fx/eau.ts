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
  /** Planches et autres sols à bord net : l'eau ne passe jamais dessus. */
  const dur = (x: number, y: number) => d.cases[((Math.max(0, Math.min(N - 1, y + DEC))) * N + Math.max(0, Math.min(N - 1, x + DEC))) * 4 + 2]! > 127;
  const eau = (x: number, y: number) => carte.terrain[y]?.[x] === 'eau', cases: ConstructorParameters<typeof Rive>[0][number][] = [], M = 4;
  for (let y = -M; y < carte.hauteur + M; y++) for (let x = -M; x < carte.largeur + M; x++) {
    let cotes = 0;
    if (d.eauDouce) {
      if (dur(x, y) || Math.max(lire(x - 0.5, y - 0.5), lire(x + 0.5, y - 0.5), lire(x - 0.5, y + 0.5), lire(x + 0.5, y + 0.5)) < 0.3) continue;
      cotes = (dur(x + 1, y) ? 255 : 0) | (dur(x, y + 1) ? 65280 : 0) | (dur(x + 1, y + 1) ? 255 << 16 : 0);
    }
    else { if (!eau(x, y)) continue; [[0, -1], [1, 0], [0, 1], [-1, 0]].forEach(([a, b], k) => { if (!eau(x + a!, y + b!)) cotes |= 255 << (k * 8); }); }
    // Hors du terrain, la carte se fond dans l'ombre : l'eau aussi
    const dehors = Math.max(0, carte.boite.x + DEMI_H - pointX(x, y), pointX(x, y) - carte.boite.x - carte.boite.w + DEMI_H, carte.boite.y - pointY(x, y), pointY(x, y) - carte.boite.y - carte.boite.h) / 90;
    if (dehors < 1) cases.push({ X: pointX(x, y), Y: pointY(x, y) + CREUX, cx: x, cy: y, plein: 1 - dehors, ici: d.eauDouce ? quatre(x, y) : 0, bas: d.eauDouce ? quatre(x + 0.24, y + 0.24) : 0, cotes: cotes >>> 0 });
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

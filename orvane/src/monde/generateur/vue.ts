// Ce que voit le joueur : un décor haut, un mur ou une butte cachent ce qui est derrière eux à l'écran. On évite d'y mettre un habitant,
// une récolte ou un passage : sur un téléphone, on ne touche que ce qu'on voit.
import type { Ebauche } from './ebauche';
import { CASES, CU, CV, N, indiceUV } from './geometrie';
import { VIDE } from './toile';

/** Mesures du rendu, en unités monde : une colonne et une rangée de l'écran, une case debout, un palier de relief. */
const COLONNE = 32, RANGEE = 16, DEBOUT = 64, PALIER = 14;
/** On juge sur une petite chose posée là : sa demi-largeur, ce qui dépasse au-dessous et au-dessus du milieu de la case. */
const DEMI = 20, DESSOUS = 4, DESSUS = 36;
/** Le pied d'un décor descend un peu sous le milieu de sa case. */
const PIED = 6;

const commun = (a0: number, a1: number, b0: number, b1: number): number => Math.max(0, Math.min(a1, b1) - Math.max(a0, b0));

export class Vue {
  /** Part cachée de ce qu'on poserait sur chaque case : 0, bien en vue ; 1, invisible. */
  readonly cache = new Float32Array(N);

  constructor(private readonly e: Ebauche) {
    const { t } = e;
    for (const p of t.poses) {
      if (!p) continue;
      const h = p.hauteur * p.echelle * DEBOUT, large = p.ex > 1 || p.ey > 1, u = CU[p.i]! - (p.ex - p.ey) / 2;
      if (h < 45) continue;
      // Un arbre cache par son feuillage, pas par son tronc
      if (p.genre === 'arbre' && !large) this.masquer(p.i, u, Math.max(44, h * 0.75), h * 0.3, h);
      else this.masquer(p.i, u, large ? (p.ex + p.ey) * 29 : Math.min(76, 58 * p.echelle), 0, h);
    }
    for (const i of CASES) if (t.relief[i]! > 0 && t.t[i] !== VIDE) this.masquer(i, CU[i]!, 56, -t.relief[i]! * PALIER, PIED + 8);
  }

  /** Une chose de cette largeur, de `bas` à `haut` au-dessus du sol, se dresse sur la case `i`, centrée sur la colonne `u`. */
  masquer(i: number, u: number, largeur: number, bas: number, haut: number): void {
    const { relief } = this.e.t, leve = relief[i]! * PALIER, cote = Math.ceil((largeur / 2 + DEMI) / COLONNE);
    for (let r = 1; r <= Math.ceil((haut + leve) / RANGEE); r++) for (let a = -cote; a <= cote; a++) {
      if ((a + r) & 1) continue;
      const q = indiceUV(CU[i]! + a, CV[i]! - r);
      if (q < 0) continue;
      const x = (CU[q]! - u) * COLONNE, y = -r * RANGEE - relief[q]! * PALIER;
      const part = commun(x - DEMI, x + DEMI, -largeur / 2, largeur / 2) * commun(y - DESSUS, y + DESSOUS, PIED - leve - haut, PIED - leve - bas) / (2 * DEMI * (DESSUS + DESSOUS));
      if (part > 0) this.cache[q] = Math.min(1, this.cache[q]! + part);
    }
  }
}

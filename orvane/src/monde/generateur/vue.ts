// Ce que voit le joueur : un décor haut, un mur ou une butte cachent ce qui est derrière eux à l'écran. On évite d'y mettre un habitant,
// une récolte ou un passage : sur un téléphone, on ne touche que ce qu'on voit.
import type { Genre } from './catalogue';
import type { Ebauche } from './ebauche';
import { CASES, CU, CV, N, indiceUV } from './geometrie';
import { type Pose, VIDE } from './toile';

/** Mesures du rendu, en unités monde : une colonne et une rangée de l'écran, une case debout, un palier de relief. */
const COLONNE = 32, RANGEE = 16, DEBOUT = 64, PALIER = 14;
/** On juge sur une petite chose posée là : sa demi-largeur, ce qui dépasse au-dessous et au-dessus du milieu de la case. */
const DEMI = 20, DESSOUS = 4, DESSUS = 36;
/** Le pied d'un décor descend un peu sous le milieu de sa case. */
const PIED = 6;
/** Ce qui est haut mais mince ne cache qu'une bande étroite. */
const MINCES: Partial<Record<Genre, number>> = { lampe: 20, colonne: 34 };

const commun = (a0: number, a1: number, b0: number, b1: number): number => Math.max(0, Math.min(a1, b1) - Math.max(a0, b0));

/** La case dessinée là où arrive la tête d'une personne debout sur `q` ; -1 hors de l'écran. */
export const tete = (q: number): number => indiceUV(CU[q]!, CV[q]! - 2);

/** Une chose dressée sur la case `i`, centrée sur la colonne `u` : elle cache de `bas` à `haut` au-dessus du sol. */
interface Ecran { i: number; u: number; largeur: number; bas: number; haut: number }

function ecranDe(p: Pose): Ecran | null {
  const haut = p.hauteur * p.echelle * DEBOUT, large = p.ex > 1 || p.ey > 1, u = CU[p.i]! - (p.ex - p.ey) / 2;
  if (haut < 45) return null;
  // Un arbre cache par son feuillage, pas par son tronc
  if (p.genre === 'arbre' && !large) return { i: p.i, u, largeur: Math.max(44, haut * 0.75), bas: haut * 0.3, haut };
  return { i: p.i, u, largeur: large ? (p.ex + p.ey) * 29 : (MINCES[p.genre] ?? Math.min(76, 58 * p.echelle)), bas: 0, haut };
}

export class Vue {
  /** Part cachée de ce qu'on poserait sur chaque case : 0, bien en vue ; 1, invisible. */
  readonly cache = new Float32Array(N);
  private readonly autres: Ecran[] = [];

  constructor(private readonly e: Ebauche) { this.relire(); }

  /** Part cachée d'une personne debout sur la case, sans oublier sa tête. */
  debout(q: number): number { const t = tete(q); return Math.max(this.cache[q]!, t < 0 ? 0 : (this.cache[q]! + this.cache[t]!) / 2); }

  /** À rappeler quand des décors ont été enlevés. */
  relire(): void {
    const { t } = this.e;
    this.cache.fill(0);
    for (const p of t.poses) { const c = p && ecranDe(p); if (c) this.masquer(c); }
    for (const i of CASES) if (t.relief[i]! > 0 && t.t[i] !== VIDE) this.masquer({ i, u: CU[i]!, largeur: 56, bas: -t.relief[i]! * PALIER, haut: PIED + 8 });
    for (const c of this.autres) this.masquer(c);
  }

  /** Une chose que le rendu dressera là sans qu'elle soit un décor : une barque, une cloche. */
  dresser(i: number, largeur: number, haut: number): void {
    const c = { i, u: CU[i]!, largeur, bas: 0, haut };
    this.autres.push(c); this.masquer(c);
  }

  /** Le décor qui cache le plus une case, parmi ceux que l'on accepte d'enlever ; -1 s'il n'y en a pas. */
  gene(q: number, enlevable: (p: Pose) => boolean): number {
    let m = -1, max = 0.1;
    for (const p of this.e.t.poses) {
      const c = p && ecranDe(p), n = c && CV[c.i]! > CV[q]! ? this.part(q, c) : 0;
      if (n > max && enlevable(p!)) { max = n; m = p!.i; }
    }
    return m;
  }

  private masquer(c: Ecran): void {
    const leve = this.e.t.relief[c.i]! * PALIER, cote = Math.ceil((c.largeur / 2 + DEMI) / COLONNE);
    for (let r = 1; r <= Math.ceil((c.haut + leve) / RANGEE); r++) for (let a = -cote; a <= cote; a++) {
      if ((a + r) & 1) continue;
      const q = indiceUV(CU[c.i]! + a, CV[c.i]! - r);
      if (q >= 0) this.cache[q] = Math.min(1, this.cache[q]! + this.part(q, c));
    }
  }
  private part(q: number, c: Ecran): number {
    const { relief } = this.e.t, sol = PIED - relief[c.i]! * PALIER, x = (CU[q]! - c.u) * COLONNE, y = (CV[q]! - CV[c.i]!) * RANGEE - relief[q]! * PALIER;
    return commun(x - DEMI, x + DEMI, -c.largeur / 2, c.largeur / 2) * commun(y - DESSUS, y + DESSOUS, sol - c.haut, sol - c.bas) / (2 * DEMI * (DESSUS + DESSOUS));
  }
}

// La toile : une carte en cours de composition (terrain, relief, matières, décors posés, cases réservées).
import type { Alea } from '../../types/commun';
import { type Genre, HAUT, type Modele } from './catalogue';
import { CASES, COINS, COTE, COTE_COINS, CU, CV, KU, KV, N, N_COINS, TOUR, VOISINES, indice, lisse, xDe, yDe } from './geometrie';

export const VIDE = 0;
export const SOL = 1;
export const PLEIN = 2;
export const EAU = 3;

/** Marques d'une case (bits). */
export const CHEMIN = 1;
export const SORTIE = 2;
export const ARENE = 4;
export const ACCES = 8;
export const STRUCTURE = 16;
export const PONT = 32;
export const MASSE = 64;
export const GUE = 128;
/** Cases qui touchent un chemin ou une sortie : on y marche, mais aucun décor bloquant ne s'y colle. */
export const BORDURE = 256;
/** De l'eau que l'on traverse en barque : du sol pour qui chemine, de l'eau pour qui regarde, et rien ne s'y pose sans flotter. */
export const MER = 512;
/** Cases où rien ne doit jamais bloquer. */
export const RESERVE = CHEMIN | SORTIE | ACCES | PONT | GUE;
const INTERDIT = RESERVE | BORDURE;
/** Rangs serrés de décors hauts qu'on accepte devant un endroit où l'on marche. */
export const RANGS_MAX = 2;

export interface Pose {
  id: string;
  genre: Genre;
  /** On ne l'enlève jamais pour dégager la vue ou un chemin : porte, four, merveille, décor imposé. */
  garde: boolean;
  i: number;
  bloquant: boolean;
  hauteur: number;
  echelle: number;
  miroir: boolean;
  dx: number;
  dy: number;
  variante: number;
  ex: number;
  ey: number;
}
export interface OptionsPose {
  echelle?: number;
  miroir?: boolean;
  /** Décalage maximal au hasard, en unités monde (0 pour ce qui s'aligne : maisons, murets). */
  flou?: number;
  dx?: number;
  dy?: number;
  variante?: number;
  /** Pose même sur une case réservée. */
  force?: boolean;
  garde?: boolean;
}

export class Toile {
  readonly t = new Uint8Array(N);
  readonly relief = new Uint8Array(N);
  readonly marque = new Uint16Array(N);
  /** Matière à bord franc de la case ('' = celle du fondu). */
  readonly franche: string[] = new Array<string>(N).fill('');
  /** Numéro + 1 du décor qui couvre la case. */
  readonly dessus = new Int16Array(N);
  /** Distance (repère u, v) au plus proche espace ouvert voulu : chemin, clairière… Négative dedans. */
  readonly ouvert = new Float32Array(N).fill(99);
  /** Nombre de demi-rangées jusqu'à l'espace ouvert le plus proche derrière la case : ce qui est haut le cacherait. */
  readonly recul = new Int16Array(N).fill(99);
  readonly couches = new Map<string, Float32Array>();
  poses: (Pose | null)[] = [];

  constructor(readonly alea: Alea) {
    for (const i of CASES) this.t[i] = SOL;
  }

  // ---------- Lectures ----------
  a(i: number, m: number): boolean { return i >= 0 && (this.marque[i]! & m) !== 0; }
  estSol(i: number): boolean { return i >= 0 && this.t[i] === SOL; }
  /** Sol nu où l'on peut poser quelque chose qui bloque. */
  libre(i: number): boolean { return i >= 0 && this.t[i] === SOL && this.dessus[i] === 0 && (this.marque[i]! & INTERDIT) === 0; }
  pose(i: number): Pose | null { const k = this.dessus[i]!; return k > 0 ? this.poses[k - 1]! : null; }

  // ---------- Marques et espaces ouverts ----------
  marquer(i: number, m: number): void { if (i >= 0) this.marque[i]! |= m; }
  /** Déclare un espace ouvert : met à jour la distance et marque les cases dedans. */
  ouvrir(distance: (u: number, v: number) => number, marque: number): void {
    for (const i of CASES) {
      const d = distance(CU[i]!, CV[i]!);
      if (d < this.ouvert[i]!) this.ouvert[i] = d;
      if (d <= 0) this.marque[i]! |= marque;
    }
  }

  /** À refaire dès que les espaces ouverts changent : bordure des chemins, recul des cases. */
  mesurerRecul(): void {
    for (const i of CASES) this.marque[i]! &= ~BORDURE;
    for (const i of CASES) {
      if ((this.marque[i]! & (CHEMIN | SORTIE)) === 0) continue;
      if (this.marque[i]! & SORTIE) { for (let k = i * 8; k < i * 8 + 8; k++) this.border(TOUR[k]!); } else for (let k = i * 4; k < i * 4 + 4; k++) this.border(VOISINES[k]!);
    }
    const derniere = new Int16Array(33).fill(-99);
    for (const i of CASES) {
      const u = CU[i]! + 16, v = CV[i]!;
      this.recul[i] = v - Math.max(derniere[u]!, derniere[u - 1]!, derniere[u + 1]!);
      if (this.t[i] !== VIDE && (this.marque[i]! & (CHEMIN | ARENE | SORTIE | ACCES)) !== 0) derniere[u] = v;
    }
  }
  private border(i: number): void { if (i >= 0 && (this.marque[i]! & (CHEMIN | SORTIE)) === 0) this.marque[i]! |= BORDURE; }
  /** Fait d'un bout de chemin une simple place : on tourne autour de ce qu'on y dresse. */
  dechemin(i: number): void { if (i >= 0 && !(this.marque[i]! & SORTIE)) this.marque[i] = (this.marque[i]! & ~(CHEMIN | BORDURE)) | ARENE; }
  /** Hauteur (en cases) au-delà de laquelle un décor posé là cacherait un chemin ou une clairière. */
  hautMax(i: number): number { return this.recul[i]! > 60 ? 9 : 0.55 + (this.recul[i]! - 1) / 4; }

  // ---------- Matières ----------
  couche(matiere: string): Float32Array {
    let c = this.couches.get(matiere);
    if (!c) this.couches.set(matiere, (c = new Float32Array(N_COINS)));
    return c;
  }
  /** Étale une matière en fondu : 1 bien à l'intérieur (distance négative), 0 au-dehors. */
  peindre(matiere: string, distance: (u: number, v: number) => number, fondu = 1, force = 1): void {
    const c = this.couche(matiere);
    for (const k of COINS) {
      const p = force * lisse(fondu, -fondu, distance(KU[k]!, KV[k]!));
      if (p > c[k]!) c[k] = p;
    }
  }
  /** Étale une matière sous des cases choisies (poids aux quatre coins). */
  peindreCases(matiere: string, dedans: (i: number) => boolean, force = 1): void {
    const c = this.couche(matiere);
    for (const i of CASES) {
      if (!dedans(i)) continue;
      const k = i + ((i / COTE) | 0);                      // coin (x, y) : une colonne de plus par ligne
      for (const q of [k, k + 1, k + COTE_COINS, k + COTE_COINS + 1]) if (c[q]! < force) c[q] = Math.min(force, c[q]! + force / 4);
    }
  }

  // ---------- Décors ----------
  /** Pose un décor d'une case. Renvoie faux si la place est prise ou réservée. */
  poser(m: Modele, i: number, o: OptionsPose = {}): boolean {
    if (i < 0 || this.dessus[i] !== 0) return false;
    if (m.bloquant && !o.force && (this.t[i] !== SOL || (this.marque[i]! & INTERDIT) !== 0)) return false;
    if (!m.bloquant && this.t[i] === VIDE) return false;
    this.inscrire(m, i, 1, 1, o);
    return true;
  }
  /** Pose un décor de plusieurs cases ; `i` est la case de devant (la plus basse à l'écran). */
  poserLarge(m: Modele, i: number, ex: number, ey: number, o: OptionsPose = {}): boolean {
    if (!this.tient(i, ex, ey, o.force)) return false;
    this.inscrire(m, i, ex, ey, o);
    return true;
  }
  tient(i: number, ex: number, ey: number, force = false): boolean {
    if (i < 0) return false;
    const x = xDe(i), y = yDe(i);
    for (let a = 0; a < ex; a++) for (let b = 0; b < ey; b++) {
      const q = indice(x - a, y - b);
      if (q < 0 || this.dessus[q] !== 0 || this.t[q] !== SOL || this.relief[q] !== this.relief[i] || (!force && (this.marque[q]! & INTERDIT) !== 0)) return false;
    }
    return true;
  }
  /** Un décor haut est posé là : il cache ce qui est derrière. */
  haut(i: number): boolean { const p = this.pose(i); return !!p && p.bloquant && p.hauteur * p.echelle > HAUT; }
  /** Vrai si un décor haut de ex × ey cases posé là ferait un rang de trop devant un endroit où l'on marche. */
  tropSerre(i: number, ex = 1, ey = 1): boolean {
    const x = xDe(i), y = yDe(i);
    for (let c = -(ey - 1); c <= ex - 1; c++) {
      // Une colonne d'écran de l'emprise : ses cases vont de (x − max(c, 0), y − max(−c, 0)) vers le fond.
      const bx = x - Math.max(c, 0), by = y - Math.max(-c, 0), n0 = Math.min(ex - Math.max(c, 0), ey - Math.max(-c, 0));
      let n = n0, k = n0;
      while (this.haut(indice(bx - k, by - k))) { n++; k++; }
      let ouvert = false;
      for (; !ouvert; k++) { const q = indice(bx - k, by - k); if (q < 0) break; ouvert = this.t[q] === SOL && this.dessus[q] === 0 && (this.marque[q]! & MASSE) === 0; }
      if (!ouvert) continue;
      for (k = 1; this.haut(indice(bx + k, by + k)); k++) n++;
      if (n > RANGS_MAX) return true;
    }
    return false;
  }
  private inscrire(m: Modele, i: number, ex: number, ey: number, o: OptionsPose): void {
    const al = this.alea, flou = o.flou ?? (m.bloquant ? 5 : 12);
    const [min, max] = m.taille;
    this.poses.push({
      id: m.id, genre: m.genre, garde: o.garde ?? (m.usage === 'remarquable' || m.genre === 'porte' || m.genre === 'four'), i, bloquant: m.bloquant, hauteur: m.hauteur, ex, ey,
      echelle: o.echelle ?? min + al.suivant() * (max - min),
      miroir: o.miroir ?? al.chance(0.5),
      dx: o.dx ?? (flou ? (al.suivant() * 2 - 1) * flou : 0),
      dy: o.dy ?? (flou ? (al.suivant() * 2 - 1) * flou * 0.5 : 0),
      variante: o.variante ?? al.entier(0, 3)
    });
    const n = this.poses.length, x = xDe(i), y = yDe(i);
    for (let a = 0; a < ex; a++) for (let b = 0; b < ey; b++) {
      const q = indice(x - a, y - b);
      this.dessus[q] = n;
      if (m.bloquant) this.t[q] = PLEIN;
    }
  }
  /** Enlève le décor qui couvre la case, qui redevient du sol. */
  retirer(i: number): void {
    const k = this.dessus[i]!;
    if (!k) return;
    const p = this.poses[k - 1]!, x = xDe(p.i), y = yDe(p.i);
    this.poses[k - 1] = null;
    for (let a = 0; a < p.ex; a++) for (let b = 0; b < p.ey; b++) {
      const q = indice(x - a, y - b);
      this.dessus[q] = 0;
      if (this.t[q] === PLEIN) this.t[q] = SOL;
    }
  }

  // ---------- Parcours ----------
  /** Cases de sol atteintes à pied depuis `de` ; `dist` reçoit les distances (−1 = hors d'atteinte). */
  inonder(de: number, dist: Int16Array, interdit?: (i: number) => boolean): number {
    dist.fill(-1);
    if (!this.estSol(de)) return 0;
    const file = FILE; let tete = 0, queue = 0;
    file[queue++] = de; dist[de] = 0;
    while (tete < queue) {
      const i = file[tete++]!, d = dist[i]! + 1;
      for (let k = i * 4; k < i * 4 + 4; k++) {
        const q = VOISINES[k]!;
        if (q < 0 || dist[q] !== -1 || this.t[q] !== SOL || (interdit && interdit(q))) continue;
        dist[q] = d; file[queue++] = q;
      }
    }
    return queue;
  }
  /** Nombre de voisines à pied qui sont du sol. */
  issues(i: number): number {
    let n = 0;
    for (let k = i * 4; k < i * 4 + 4; k++) if (this.estSol(VOISINES[k]!)) n++;
    return n;
  }
}

const FILE = new Int16Array(N);

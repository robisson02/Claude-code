// Les files d'attente des annonces et des messages, sans écran : le temps leur est donné, elles se testent à part.
import type { EvenementsBus } from '../../types/api';

export type GenreMessage = EvenementsBus['message']['genre'];

export interface Defilement<T> {
  montrer(x: T, duree: number): void;
  cacher(): void;
  /** Durée d'affichage, en ms, selon le nombre de choses qui attendent derrière. */
  duree(x: T, attente: number): number;
  pareil(a: T, b: T): boolean;
  /** Passe même quand la file est retenue : l'entrée d'un boss n'attend pas la fin du combat. */
  urgente(x: T): boolean;
  plusTard(f: () => void, ms: number): void;
}

/** Montre une chose à la fois, dans l'ordre d'arrivée. Ce qui est déjà à l'écran ou en attente n'est pas répété. */
export class FileDAttente<T> {
  private attente: T[] = [];
  private montree: T | null = null;
  private retenue = false;
  /** Change à chaque chose montrée ou reprise : le délai d'une annonce reprise ne vaut plus rien. */
  private tour = 0;
  constructor(private o: Defilement<T>) {}

  ajouter(x: T): boolean {
    if ((this.montree && this.o.pareil(this.montree, x)) || this.attente.some(a => this.o.pareil(a, x))) return false;
    this.attente.push(x);
    if (!this.montree) this.suivante();
    return true;
  }
  /** Retient ce qui attend (pendant un combat, l'addition…) ; ce qui est à l'écran va au bout, ou repasse en tête de la file si `reprendre` (un texte à lire s'ouvre). */
  retenir(oui: boolean, reprendre = false): void {
    this.retenue = oui;
    if (oui && reprendre && this.montree) { this.attente.unshift(this.montree); this.montree = null; this.tour++; this.o.cacher(); }
    if (!oui && !this.montree) this.suivante();
  }
  /** Ce qui attend et n'a plus besoin d'être dit. */
  oublier(dit: (x: T) => boolean): void { this.attente = this.attente.filter(x => !dit(x)); }
  get longueur(): number { return this.attente.length + (this.montree ? 1 : 0); }

  private suivante(): void {
    const i = this.retenue ? this.attente.findIndex(a => this.o.urgente(a)) : 0, x = i < 0 ? undefined : this.attente.splice(i, 1)[0];
    if (x === undefined) { if (this.montree) { this.montree = null; this.o.cacher(); } return; }
    const d = this.o.duree(x, this.attente.length), tour = ++this.tour;
    this.montree = x;
    this.o.montrer(x, d);
    this.o.plusTard(() => { if (tour === this.tour) this.suivante(); }, d);
  }
}

export interface Bande { id: number; texte: string; genre: GenreMessage; n: number; depuis: number; fin: number }

export const BANDES_MAX = 3;
/** Quand d'autres messages attendent, ceux qu'on a eu le temps de lire laissent leur place. */
const LECTURE_MIN = 1300;
export const tempsDeLecture = (texte: string): number => Math.min(5200, Math.max(2200, 1500 + 38 * texte.length));

/** Les petites bandes du haut : trois au plus, les mêmes se comptent (« × 3 »), les autres attendent leur tour. */
export class Bandes {
  visibles: Bande[] = [];
  private attente: Omit<Bande, 'depuis' | 'fin'>[] = [];
  private numero = 0;

  ajouter(texte: string, genre: GenreMessage, t: number): void {
    this.passer(t);
    const deja = this.visibles.find(b => b.texte === texte && b.genre === genre), prevue = this.attente.find(b => b.texte === texte && b.genre === genre);
    if (deja) { deja.n++; deja.fin = t + tempsDeLecture(texte); return; }
    if (prevue) { prevue.n++; return; }
    const b = { id: ++this.numero, texte, genre, n: 1 };
    // Un refus répond à un geste : il passe devant tout le monde.
    if (genre === 'refus') { if (this.visibles.length >= BANDES_MAX) this.visibles.shift(); this.entrer(b, t); return; }
    this.attente.push(b);
    this.passer(t);
  }
  /** Retire les bandes lues, fait entrer celles qui attendent. */
  passer(t: number): void {
    this.visibles = this.visibles.filter(b => b.fin > t);
    while (this.attente.length) {
      if (this.visibles.length >= BANDES_MAX) {
        const lue = this.visibles.findIndex(b => t - b.depuis >= LECTURE_MIN);
        if (lue < 0) return;
        this.visibles.splice(lue, 1);
      }
      this.entrer(this.attente.shift()!, t);
    }
  }
  /** Dans combien de temps il faudra repasser, ou null si plus rien ne bouge. */
  prochaine(t: number): number | null {
    if (!this.visibles.length) return null;
    return Math.max(16, Math.min(...this.visibles.map(b => (this.attente.length ? Math.min(b.fin, b.depuis + LECTURE_MIN) : b.fin))) - t);
  }
  vider(): void { this.visibles = []; this.attente = []; }

  private entrer(b: Omit<Bande, 'depuis' | 'fin'>, t: number): void { this.visibles.push({ ...b, depuis: t, fin: t + tempsDeLecture(b.texte) }); }
}

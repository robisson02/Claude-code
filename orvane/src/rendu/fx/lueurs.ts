// Ce que le ciel et les effets se disent : la lumière du moment, les éclairs que lance un sort dans la nuit, et ce qui brûle au sol.
import type { VueCarte } from '../carte';

const PLACES = 12;
/** Une lumière brève : place, rayon, couleur, force, âge et durée (le ciel la fait vieillir). */
export interface Lueur { x: number; y: number; rayon: number; teinte: number; force: number; age: number; duree: number }
/** Une lumière qui reste, jusqu'à ce qu'on l'éteigne. */
export interface Foyer { x: number; y: number; rayon: number; teinte: number; force: number }

export class Lueurs {
  /** Par quoi la lumière du ciel multiplie les couleurs, de 0 à 1 : écrit par le ciel, lu par les effets. */
  readonly ambiance: [number, number, number] = [1, 1, 1];
  readonly vives: Lueur[] = Array.from({ length: PLACES }, () => ({ x: 0, y: 0, rayon: 0, teinte: 0, force: 0, age: 1, duree: 0 }));
  readonly foyers = new Set<Foyer>();
  private suivante = 0;
  allumer(x: number, y: number, rayon: number, teinte: number, force: number, duree: number): void {
    const l = this.vives[this.suivante]!; this.suivante = (this.suivante + 1) % PLACES;
    l.x = x; l.y = y; l.rayon = rayon; l.teinte = teinte; l.force = force; l.age = 0; l.duree = duree;
  }
}
const parVue = new WeakMap<VueCarte, Lueurs>();
export function lueursDe(vue: VueCarte): Lueurs { let l = parVue.get(vue); if (!l) parVue.set(vue, (l = new Lueurs())); return l; }

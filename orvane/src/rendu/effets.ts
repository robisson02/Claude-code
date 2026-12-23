// Les effets de combat : ce qui part du lanceur, ce qui arrive sur la cible. SQUELETTE jouable : l'équipe des effets le remplit sans changer le contrat.
import type { ObjetAuSol } from '../combat/types';
import type { Case, ElementSort } from '../types/commun';
import type { EtatId } from '../types/contenu';
import type { VueCarte } from './carte';

export interface Point { x: number; y: number }
/** Un sort qui part. */
export interface Geste {
  de: Point; vers: Point; element: ElementSort;
  /** corps : au contact ; distance : projectile ; zone : tombe sur les cases ; soutien : sur soi ou un allié ; pose : dépose quelque chose au sol. */
  genre: 'corps' | 'distance' | 'zone' | 'soutien' | 'pose';
  maitre: boolean; cases: readonly Case[]; sortId: string;
}

export const TEINTE_ELEMENT: Record<ElementSort, number> = { F: 0xff8a3c, E: 0x5cc6ff, T: 0xc98f4e, S: 0xb7f0c6, C: 0xffe25a, N: 0xf4ead6 };

export class Effets {
  constructor(readonly vue: VueCarte) {}
  /** Le sort part ; la promesse se tient à l'instant de l'impact. */
  lancer(g: Geste): Promise<void> { return new Promise(f => setTimeout(f, (g.genre === 'corps' ? 160 : 320) / this.vue.vitesse)); }
  /** Coup reçu ; `force` : part des Victuailles perdues, 0 à 1. */
  impact(_ou: Point, _element: ElementSort, _force: number, _maitre = false): void { /* à peindre */ }
  soin(_ou: Point, _force: number): void { /* à peindre */ }
  bouclier(_ou: Point): void { /* à peindre */ }
  etat(_ou: Point, _etat: EtatId): void { /* à peindre */ }
  poser(_cases: readonly Case[], _element: ElementSort, _quoi: ObjetAuSol['quoi']): void { /* à peindre */ }
  ecrasement(_ou: Point): void { /* à peindre */ }
  chute(_ou: Point, _grand: boolean): void { /* à peindre */ }
  apparition(_ou: Point): void { /* à peindre */ }
  /** Un rebond saute d'une cible à l'autre ; se tient à l'arrivée. */
  rebond(_de: Point, _vers: Point, _element: ElementSort): Promise<void> { return new Promise(f => setTimeout(f, 180 / this.vue.vitesse)); }
  /** Effet nommé par un module de boss (« hurlement », « vague »…) ; se tient quand il est fini. */
  boss(_effet: string, _de: Point | null, _vers: readonly Case[]): Promise<void> { return new Promise(f => setTimeout(f, 420 / this.vue.vitesse)); }
  detruire(): void { /* à peindre */ }
}

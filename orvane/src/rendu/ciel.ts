// Le ciel : lumière selon l'heure, météo de la zone, ombres de nuages, eau qui bouge. SQUELETTE jouable.
import type { Qualite, VueCarte } from './carte';

export interface OptionsCiel { qualite: Qualite; /** Animations réduites. */ reduit: boolean }
export class Ciel {
  constructor(readonly vue: VueCarte, readonly options: OptionsCiel) {}
  /** Heure du monde, de 0 à 24 : à appeler une fois par seconde environ. */
  heure(_h: number): void { /* à peindre */ }
  detruire(): void { /* à peindre */ }
}

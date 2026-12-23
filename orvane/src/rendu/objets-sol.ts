// Ce qui est posé au sol pendant un combat : nappes, pièges, fournées, graines, ustensiles, cases des boss. SQUELETTE jouable.
import type { ObjetAuSol } from '../combat/types';
import type { VueCarte } from './carte';
import { TEINTE_ELEMENT } from './effets';

export class ObjetsAuSol {
  private readonly vus = new Set<string>();
  constructor(readonly vue: VueCarte) {}
  /** Met l'écran d'accord avec l'état (toujours l'état vu par les artisans : les pièges adverses n'y sont pas). */
  maj(objets: readonly ObjetAuSol[]): void {
    const la = new Set(objets.map(o => o.id));
    for (const id of this.vus) if (!la.has(id)) { this.vus.delete(id); this.vue.calques.poser(`sol-${id}`, [], 'info'); }
    for (const o of objets) {
      this.vus.add(o.id);
      const hostile = o.camp === 'monstres' || o.aspect === 'danger' || o.aspect === 'brulure';
      this.vue.calques.poser(`sol-${o.id}`, o.cases.length ? o.cases : [o.case], { teinte: o.quoi === 'case-speciale' && !hostile ? 0xbfe0ff : hostile && o.element === 'N' ? 0xff5a46 : TEINTE_ELEMENT[o.element], fond: 0.42, bord: 0.8, motif: o.quoi === 'nappe' ? 'plein' : 'points', rang: 0.6 });
    }
  }
  detruire(): void { for (const id of this.vus) this.vue.calques.poser(`sol-${id}`, [], 'info'); this.vus.clear(); }
}

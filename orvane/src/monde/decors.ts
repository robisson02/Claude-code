// Les décors qui portent un nom, ceux d'un pays (docs/casting) et les curiosités semées partout : un appui long le dit, et la chasse aux tresses s'en sert d'indice.
import { contenuCourant, D } from '../donnees';

/** `pays` : null pour une curiosité, qui se trouve partout. */
export interface DecorNomme { nom: string; pays: string | null; hauteur: number; usage: string }
let pour: unknown = null;
const noms = new Map<string, DecorNomme>();

export function decorNomme(id: string): DecorNomme | null {
  if (contenuCourant() !== pour) {
    noms.clear(); pour = contenuCourant();
    for (const z of D.tout.zones) for (const d of z.biome.decors) if (d.nom) noms.set(d.id, { nom: d.nom, pays: z.id, hauteur: d.hauteur ?? 1, usage: d.usage ?? 'ambiance' });
    for (const k of D.tout.curiosites) noms.set(k.id, { nom: k.nom, pays: null, hauteur: k.hauteur, usage: 'curiosite' });
  }
  return noms.get(id) ?? null;
}

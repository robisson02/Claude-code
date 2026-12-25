// Les décors qui portent un nom (docs/casting) : un appui long le dit, et la chasse aux tresses s'en sert d'indice.
import { contenuCourant, D } from '../donnees';

export interface DecorNomme { nom: string; pays: string; hauteur: number; usage: string }
let pour: unknown = null;
const noms = new Map<string, DecorNomme>();

export function decorNomme(id: string): DecorNomme | null {
  if (contenuCourant() !== pour) {
    noms.clear(); pour = contenuCourant();
    for (const z of D.tout.zones) for (const d of z.biome.decors) if (d.nom) noms.set(d.id, { nom: d.nom, pays: z.id, hauteur: d.hauteur ?? 1, usage: d.usage ?? 'ambiance' });
  }
  return noms.get(id) ?? null;
}

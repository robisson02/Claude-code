// Les passages d'une carte (porte, barque, monte-plats, Four banal…) : possibles ou non pour le meneur, et pourquoi. Et le prix des voyages.
import type { CarteJouable, ModuleMonde } from '../types/api';
import type { PassageDef } from '../types/contenu';
import type { Compte } from '../types/etat';
import { D } from '../donnees';
import { nombre } from '../noyau/textes';
import { systeme } from '../systeme';
import { noeud } from './graphe';

/** Ce qui empêche de passer, en une phrase, ou null. */
function empechement(p: PassageDef, compte: Compte): string | null {
  // systeme et monde se connaissent l'un l'autre : jamais d'appel à systeme au chargement, seulement ici
  const chef = systeme.brigade(compte)[0];
  if (!chef) return p.condition || p.prix ? "Il faut d'abord créer un artisan." : null;
  const raison = systeme.expliquer(p.condition, compte, chef);
  if (raison) return raison;
  return p.prix && chef.ble < p.prix ? `Ce voyage coûte ${nombre(p.prix)} Blé, tu en as ${nombre(chef.ble)}.` : null;
}

export function passagesDe(carte: CarteJouable, compte: Compte): ReturnType<ModuleMonde['passages']> {
  return carte.passages.map(p => {
    const raison = empechement(p.passage, compte);
    return { passage: p.passage, case: p.case, acces: p.acces, possible: raison === null, ...(raison === null ? {} : { raison }) };
  });
}

// ---------------------------------------------------------------------------------------------------------------------
// Voyager entre deux Fours banals
// ---------------------------------------------------------------------------------------------------------------------

export const PRIX = { base: 5, parCarte: 3, horsDuMonde: 12 };

/** Où est la carte dans le monde ; sous terre, on compte depuis le milieu de la zone du dessus. Null pour l'Astrelier. */
function lieu(id: string): [number, number] | null {
  const n = noeud(id);
  if (n.coord) return n.coord;
  for (let z = n.zone, k = 0; z.parent && k < 4 && D.existe('zone', z.parent); k++) {
    z = D.zone(z.parent);
    if (z.bloc) return [3 * z.bloc[0], 3 * z.bloc[1]];
  }
  return null;
}
/** Un peu de Blé, selon la distance en cartes. Entre l'Astrelier et le monde, un prix fixe. */
export function prixVoyage(de: string, vers: string): number {
  if (de === vers) return 0;
  const a = lieu(de), b = lieu(vers);
  if (!a && !b) return PRIX.base;
  if (!a || !b) return PRIX.horsDuMonde;
  return PRIX.base + PRIX.parCarte * (Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]));
}

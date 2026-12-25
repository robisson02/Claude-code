// Le monde : cartes générées, graphe, groupes, récoltes, voyages (contrat ModuleMonde).
import type { CarteJouable, ModuleMonde } from '../types/api';
import { horloge } from '../noyau/horloge';
import { contenuCourant } from '../donnees';
import { estChezSoi } from '../donnees/chez-soi';
import { caseLibre, chemin } from './chemins';
import { curiositesDe, semerCuriosites } from './curiosites';
import { generer } from './generateur';
import { contexteDe, graphe, noeud, poussesDe } from './graphe';
import { passagesDe, prixVoyage } from './passages';
import { route } from './route';
import { arrivageDe, difficulteDe, groupesDe, pointsDe, vaincre } from './vie';

export { verifierCarte } from './generateur';

let pour: unknown = null;
const cartes = new Map<string, CarteJouable>();

/** Carte complète, en cache tant que le contenu ne change pas. */
function carte(id: string): CarteJouable {
  if (contenuCourant() !== pour) { cartes.clear(); pour = contenuCourant(); }
  let c = cartes.get(id);
  if (!c) cartes.set(id, (c = semerCuriosites(generer(contexteDe(id)), curiositesDe(id))));
  return c;
}

export const monde: ModuleMonde = {
  carte,
  zoneDe: id => noeud(id).zone,
  coordonnees: id => noeud(id).coord,
  carteAux: (x, y) => graphe().parCoord.get(`${x},${y}`) ?? null,
  voisine: (id, bord) => noeud(id).voisines[bord] ?? null,
  // L'Arrière-boutique n'est nulle part dans le monde
  toutesLesCartes: () => [...graphe().noeuds].filter(([id]) => !estChezSoi(id)).map(([id, n]) => ({ id, nom: n.def.nom, zone: n.zone.id, coord: n.coord, role: n.def.role })),
  chemin, caseLibre,
  etabli: id => carte(id).decors.find(d => d.id === 'etabli')?.case ?? null,
  groupes: (compte, id) => groupesDe(compte, carte(id)),
  groupeVaincu: vaincre,
  arrivage: arrivageDe,
  difficulte: difficulteDe,
  pousses: poussesDe,
  pointsDeRecolte: (compte, id) => pointsDe(compte, carte(id)),
  passages: (compte, id) => passagesDe(carte(id), compte, carte),
  prixVoyage, route,
  heure: t => ({ heure: horloge.heure(t), moment: horloge.moment(t) })
};

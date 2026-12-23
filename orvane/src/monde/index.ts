// Le monde : cartes générées, graphe, groupes, récoltes, voyages (contrat ModuleMonde). SQUELETTE.
import type { ModuleMonde } from '../types/api';
import { horloge } from '../noyau/horloge';

const non = (nom: string): never => { throw new Error(`monde.${nom} : pas encore fait`); };

export const monde: ModuleMonde = {
  carte: () => non('carte'),
  zoneDe: () => non('zoneDe'),
  coordonnees: () => null,
  carteAux: () => null,
  voisine: () => null,
  toutesLesCartes: () => [],
  chemin: () => null,
  caseLibre: () => null,
  groupes: () => [],
  groupeVaincu: () => {},
  arrivage: () => 0,
  difficulte: () => ({ note: 'equilibre', score: 1 }),
  pointsDeRecolte: () => [],
  passages: () => [],
  prixVoyage: () => 0,
  heure: t => ({ heure: horloge.heure(t), moment: horloge.moment(t) })
};

// Le monde : cartes générées, graphe, groupes, récoltes, voyages (contrat ModuleMonde).
import type { CarteJouable, ModuleMonde } from '../types/api';
import { horloge } from '../noyau/horloge';
import { contenuCourant } from '../donnees';
import { generer } from './generateur';
import { contexteDe, graphe, noeud } from './graphe';

const non = (nom: string): never => { throw new Error(`monde.${nom} : pas encore fait`); };
let pour: unknown = null;
const cartes = new Map<string, CarteJouable>();

export const monde: ModuleMonde = {
  carte(id) {
    if (contenuCourant() !== pour) { cartes.clear(); pour = contenuCourant(); }
    let c = cartes.get(id);
    if (!c) cartes.set(id, (c = generer(contexteDe(id))));
    return c;
  },
  zoneDe: id => noeud(id).zone,
  coordonnees: id => noeud(id).coord,
  carteAux: (x, y) => graphe().parCoord.get(`${x},${y}`) ?? null,
  voisine: (id, bord) => noeud(id).voisines[bord] ?? null,
  toutesLesCartes: () => [...graphe().noeuds].map(([id, n]) => ({ id, nom: n.def.nom, zone: n.zone.id, coord: n.coord, role: n.def.role })),
  chemin: () => non('chemin'),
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

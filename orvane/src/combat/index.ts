// Moteur de combat : point d'entrée (contrat ModuleCombat). SQUELETTE : remplacé par l'équipe du moteur.
import type { ModuleCombat } from '../types/api';

const pasFait = () => ({ ok: false as const, raison: 'Moteur de combat pas encore branché' });
const non = (nom: string): never => { throw new Error(`combat.${nom} : pas encore fait`); };

export const combat: ModuleCombat = {
  creerCombat: () => non('creerCombat'),
  instancierMonstre: () => non('instancierMonstre'),
  groupeBoss: () => non('groupeBoss'),
  carteDeCombat: () => non('carteDeCombat'),
  placer: pasFait, choisirCommande: pasFait, choisirBonusCommande: pasFait, pret: pasFait, commencer: pasFait, deplacer: pasFait,
  lancer: pasFait, utiliserObjet: pasFait, actionBoss: pasFait, finDuTour: pasFait, iaJoue: pasFait, iaPlace: pasFait, abandonner: pasFait,
  actif: () => null,
  deplacementsPossibles: () => [],
  apercuDeplacement: pasFait,
  apercuRideau: () => ({ auContact: false, ennemis: [], part: 1, pasApres: 0, cmApres: 0, perte: { cm: 0, pas: 0 }, pris: false }),
  barre: () => [],
  casesVisables: () => ({ disponible: false, raison: null, cases: [] }),
  apercuSort: pasFait,
  apercuObjet: () => ({ ok: false, raison: 'Pas encore fait', valeur: 0, cm: 0, reste: 0 }),
  resultat: () => ({ fini: false, vainqueur: null, manche: 0 }),
  vuePour: etat => etat,
  evenementsPour: (_e, evs) => evs,
  trouver: (etat, id) => etat.combattants.find(c => c.id === id) ?? null,
  tempsDuTour: () => 45,
  distance: (a, b) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]),
  cloner: etat => structuredClone(etat),
  verifierSort: () => []
};

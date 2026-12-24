// Moteur de combat : point d'entrée (contrat ModuleCombat). Rien d'autre du jeu n'écrit dans un état de combat.
import type { ModuleCombat } from '../types/api';
import type { Case } from '../types/commun';
import { apercuSort } from './apercus';
import { copie, distance } from './base';
import { acteurActif, trouver } from './combattants';
import { choisirBonusCommande, choisirCommande } from './commandes';
import { carteDeCombat } from './cartes';
import { abandonner } from './chute';
import { apercuDeplacement, apercuRideau, deplacementsPossibles, deplacer } from './deplacement';
import { compterGestes } from './gestes';
import { actionBoss, actionsDuBoss } from './boss/crochets';
import { casesZone, ligneDeVue, terrain } from './grille';
import { iaJoue, iaPlace } from './ia/index';
import { E } from './interne';
import { barre, casesVisables, lancer } from './lancer';
import { groupeBoss, instancierMonstre } from './monstres';
import { apercuObjet, utiliserObjet } from './objets';
import { commencer, creerCombat, placer, pret, rejoindre } from './mise-en-place';
import { finDuTour } from './tour';
import type { ArtisanCombat, Combattant, EtatCombat, ResultatAction } from './types';
import { verifierSort } from './verifier';
import { evenementsPour, vuePour } from './vues';

/** Ce qui vient d'arriver compte pour le métier de chacun. */
const noter = (etat: EtatCombat, r: ResultatAction): ResultatAction => { compterGestes(E(etat), r.evenements); return r; };

export const combat: ModuleCombat = {
  creerCombat, instancierMonstre, groupeBoss, carteDeCombat,
  // Mise en place
  placer: (etat, id, cs) => placer(E(etat), id, cs),
  choisirCommande: (etat, id) => choisirCommande(E(etat), id),
  choisirBonusCommande: (etat, id, quoi) => choisirBonusCommande(E(etat), id, quoi),
  pret: (etat, id) => pret(E(etat), id),
  commencer: etat => noter(etat, commencer(E(etat))),
  // Tour de jeu
  deplacer: (etat, id, cs) => noter(etat, deplacer(E(etat), id, cs)),
  lancer: (etat, id, sortId, cs) => noter(etat, lancer(E(etat), id, sortId, cs)),
  utiliserObjet: (etat, id, ref, cs) => noter(etat, utiliserObjet(E(etat), id, ref, cs)),
  actionBoss: (etat, id, action) => noter(etat, actionBoss(E(etat), id, action)),
  finDuTour: (etat, id, opts) => noter(etat, finDuTour(E(etat), id, opts)),
  iaJoue: (etat, id) => noter(etat, iaJoue(E(etat), id)),
  iaPlace: (etat, id) => iaPlace(E(etat), id),
  abandonner: (etat, id) => abandonner(E(etat), id),
  // Lectures
  actif: etat => acteurActif(E(etat))?.id ?? null,
  deplacementsPossibles: (etat, id, opts) => deplacementsPossibles(E(etat), id, opts),
  apercuDeplacement: (etat, id, cs) => apercuDeplacement(E(etat), id, cs),
  apercuRideau: (etat, id) => apercuRideau(E(etat), id),
  barre: (etat, id) => barre(E(etat), id),
  casesVisables: (etat, id, sortId) => casesVisables(E(etat), id, sortId),
  apercuSort: (etat, id, sortId, cs) => apercuSort(E(etat), id, sortId, cs),
  apercuObjet: (etat, id, ref) => apercuObjet(E(etat), id, ref),
  resultat: etat => ({ fini: etat.phase === 'fin', vainqueur: etat.resultat?.vainqueur ?? null, manche: etat.manche }),
  vuePour: (etat, camp) => vuePour(E(etat), camp),
  evenementsPour,
  trouver: (etat, id) => trouver(E(etat), id) as unknown as Combattant | null,
  tempsDuTour: etat => (etat.minuteur.actif ? etat.minuteur.duree : 0),
  distance, cloner: copie, verifierSort
};

/** Ce que le contrat ne prévoit pas, utile à l'écran. */
export const combatPlus = {
  /** Un allié rejoint pendant la Mise en place. */
  rejoindre: (etat: EtatCombat, artisan: ArtisanCombat) => rejoindre(E(etat), artisan),
  /** Boutons propres au boss pour cet artisan ; à jouer par combat.actionBoss. */
  actionsDuBoss: (etat: EtatCombat, id: string) => actionsDuBoss(E(etat), id),
  ligneDeVue: (etat: EtatCombat, a: Case, b: Case, ignorer?: string) => ligneDeVue(E(etat), a, b, ignorer),
  terrain: (etat: EtatCombat, c: Case) => terrain(etat, c),
  casesZone
};
export { deriverArtisan, coutAffinite, coupDOutil, mainsNues } from './artisan';
export { CONST, COMMANDES, nomEtat } from './constantes';
export { MODIFICATEURS } from './modificateurs';
export { courbe, serviceDuSoir } from './monstres';
export { valeurPain } from './objets';
export { rangSort, sortAuRang } from './sorts';
export { verifierClasse } from './verifier';

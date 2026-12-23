// Les systèmes : comptes, artisans, objets, métiers, commerce, quêtes, donjons, succès (contrat ModuleSysteme). SQUELETTE.
import type { ModuleSysteme } from '../types/api';

const non = (nom: string): never => { throw new Error(`systeme.${nom} : pas encore fait`); };

export const systeme: ModuleSysteme = {
  nouveauCompte: () => non('nouveauCompte'), chargerCompte: () => non('chargerCompte'), creerArtisan: () => non('creerArtisan'),
  artisanActif: () => non('artisanActif'), brigade: () => non('brigade'), caracteristiques: () => non('caracteristiques'),
  xpNiveau: () => 0, gagnerXp: () => non('gagnerXp'), sortsConnus: () => [], sortsEquipes: () => [],
  placerPoint: () => non('placerPoint'), repartir: () => {}, reprendrePoints: () => {}, preparerCombat: () => non('preparerCombat'),
  objet: () => non('objet'), tirerObjet: () => non('tirerObjet'), statsObjet: () => ({}), qualiteJet: () => 1, prixObjet: () => 0,
  ajouterObjet: () => {}, retirerObjet: () => false, compter: () => 0, equiper: () => non('equiper'), desequiper: () => non('desequiper'),
  conditionsPortees: () => ({ ok: false }), meilleurEquipement: () => [], panoplies: () => [], utiliserObjet: () => ({ ok: false }),
  assaisonner: () => ({ ok: false, reussite: 'ratee' }), finDeCombat: () => non('finDeCombat'), metier: () => non('metier'),
  peutRecolter: () => ({ ok: false }), recolter: () => ({ ok: false }), recettes: () => [], fabriquer: () => ({ ok: false }),
  boutique: () => non('boutique'), acheter: () => ({ ok: false }), vendre: () => ({ ok: false }), comptoir: () => ({ cours: () => 0, annonces: [] }),
  mettreEnVente: () => ({ ok: false }), acheterAuComptoir: () => ({ ok: false }), tournerComptoir: () => [], deposer: () => ({ ok: false }),
  reprendre: () => ({ ok: false }), evaluer: () => true, quetesProposees: () => [], accepterQuete: () => ({ ok: false }), signaler: () => [],
  progression: () => null, terminerQuete: () => ({ ok: false }), dialogue: () => non('dialogue'), executer: () => ({ effets: [], textes: [] }),
  donjon: () => non('donjon'), entrerDonjon: () => ({ ok: false }), salleSuivante: () => ({ type: 'fini', salle: 0 }), quitterDonjon: () => {},
  succes: () => [], commandeDuJour: () => non('commandeDuJour')
};

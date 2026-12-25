// Les systèmes : comptes, artisans, objets, métiers, commerce, quêtes, donjons, succès (contrat ModuleSysteme, et un peu plus).
// Le reste du jeu et les tests importent toujours `systeme` d'ici : ce module et src/noyau/jeu.ts se connaissent l'un l'autre, et
// commencer par un autre fichier du dossier casserait l'ordre de chargement.
import type { ModuleSysteme } from '../types/api';
import { apercuAssaisonnement, assaisonner, texteEpice } from './assaisonnement';
import { bonusDuJour, commandeDuJour, ficheDuJour, livrerCommande } from './calendrier';
import { caracteristiques, caracteristiquesAvec } from './caracteristiques';
import { acheter, boutique, deposer, deposerBle, prixDeRachat, reprendre, reprendreBle, vendre } from './commerce';
import {
  artisanActif, brigade, changerOptions, choisirTitre, confier, creerArtisan, definirBrigade, mener, nouveauCompte, peutCreerArtisan, supprimerArtisan
} from './compte';
import { acheterAuComptoir, articlesDuComptoir, comptoir, mettreEnVente, prixConseille, retirerAnnonce, tournerComptoir } from './comptoir';
import { combatConcours, concours } from './concours';
import { evaluer, expliquer } from './conditions';
import { utiliserObjet } from './consommables';
import { avecCoupDePouce, coupDePouce } from './coup-de-pouce';
import { curiosites, voirCuriosite } from './curiosites';
import { xpNiveau } from './courbes';
import { choisirSorts, elementJoue } from './conseil';
import { dialogue, executer, noeudDialogue, texteRecompenses } from './dialogues';
import { combatDuel } from './duel';
import { combatDonjon, difficulteOuverte, donjon, entrerDonjon, quitterDonjon, salleSuivante, sortirDonjon, visite } from './donjons';
import { bonsAchats, conditionsPortees, conseilDeTenue, desequiper, equiper, equiperMeilleur, meilleurEquipement, panoplies, prioritesConseillees, signatureDeTenue } from './equipement';
import { repasDe } from './etendu';
import { ajouterObjet, recevoir, rencontrer, signaler } from './evenements';
import { recetteDuDonjon, recetteTrouvee, recettesTrouvees } from './famille';
import { finDeCombat } from './fin-de-combat';
import { combatImplantation, implantation } from './implantation';
import { coupDoeil, fabriquer, metier, niveauMetier, peutRecolter, progresMetier, recettes, recolter, xpFabrication, xpRecette } from './metiers';
import { paliersTenue, tenue } from './tenues';
import { gagnerXp, progresNiveau } from './niveaux';
import { betesPour, croissance, friandisesPour, nourrir } from './elevage';
import { compter, creerObjets, estBete, marquerVus, objet, prixObjet, qualiteJet, retirerObjet, statsObjet, tirerObjet } from './objets';
import { coutPoints, placerPoint, pointsPossibles, repartir, reprendrePoints } from './points';
import { accrocher, decrocher, enfiler, pateresDe, portemanteau } from './portemanteau';
import { preparerCombat } from './preparation';
import {
  abandonnerQuete, accepterQuete, empechementQuete, marqueurPnj, progression, queteMontree, quetesARendre, quetesEnCours, quetesPour, quetesProposees, suivreQuete, terminerQuete
} from './quetes';
import { chargerCompte, importerAncien } from './sauvegarde';
import { attendreSecret, donnerAuSecret, essaiSecret, repondreAuSecret, revenirSecret, secrets, secretTrouve, secretVisible, toucherSecret, tournerSecret } from './secrets';
import { arreterService, choisirService, combatService, commencerService, serviceSansFin } from './service';
import { aiguisagePour, barre, choisirSort, coupDOutilDe, coupPour, objetsDeCombat, rangerBarre, raisonVerrou, sortsConnus, sortsEquipes } from './sorts';
import { pointsDeSucces, succes, titres } from './succes';
import { cap, ciblesDeQuete, proies } from './cap';
import { betesDeChezSoi, chezSoi, decorsDeChezSoi, dormirChezSoi, entrerChezSoi, portraits, repeindreChezSoi, sortirDeChezSoi } from './chez-soi';
import { abandonnerChasse, chasse, commencerChasse, decorCherche, fouiller, indice, indicesEnTout, suivreChasse } from './chasse';
import { affichesNeuves, avisDuGroupe, collerAffiches, montant, niveauDePrime, primes, primeSuivie, suivrePrime, tresseAuBout } from './primes';
import { poserRepere, repere, routeVers } from './repere';
import { allumerFour, arriver, avancerTemps, carteDehors, lieuDeRepos, retourAuFour, voyagerParFour } from './voyage';

const contrat = {
  // Compte et artisans
  nouveauCompte, chargerCompte, creerArtisan, artisanActif, brigade, caracteristiques, xpNiveau, gagnerXp, sortsConnus, sortsEquipes, placerPoint, repartir,
  reprendrePoints, preparerCombat,
  // Objets, sac, équipement
  objet, tirerObjet, statsObjet, qualiteJet, prixObjet, ajouterObjet, retirerObjet, compter, equiper, desequiper, conditionsPortees, meilleurEquipement,
  panoplies, utiliserObjet, assaisonner,
  // Fin de combat, métiers
  finDeCombat, metier, peutRecolter, recolter, recettes, fabriquer,
  // Commerce
  boutique, acheter, vendre, comptoir, mettreEnVente, acheterAuComptoir, tournerComptoir, deposer, reprendre,
  // Quêtes et dialogues
  evaluer, quetesProposees, accepterQuete, signaler, progression, terminerQuete, dialogue, executer,
  // Donjons, succès, calendrier
  donjon, entrerDonjon, salleSuivante, quitterDonjon, succes, commandeDuJour
} satisfies ModuleSysteme;

/** Ce que le contrat ne prévoit pas et dont l'écran a besoin. */
const enPlus = {
  importerAncien, peutCreerArtisan, supprimerArtisan, definirBrigade, mener, confier, changerOptions, choisirTitre, titres, pointsDeSucces,
  caracteristiquesAvec, progresNiveau, coutPoints, pointsPossibles, repasDe,
  choisirSort, choisirSorts, elementJoue, raisonVerrou, recetteDuDonjon, recetteTrouvee, recettesTrouvees, aiguisagePour, coupDOutilDe, coupPour, barre, rangerBarre, objetsDeCombat,
  creerObjets, recevoir, marquerVus, equiperMeilleur, conseilDeTenue, bonsAchats, signatureDeTenue, prioritesConseillees, apercuAssaisonnement, texteEpice,
  portemanteau, accrocher, decrocher, enfiler, pateresDe,
  nourrir, croissance, friandisesPour, betesPour, estBete,
  niveauMetier, progresMetier, coupDoeil, xpRecette, xpFabrication, tenue, paliersTenue,
  prixDeRachat, deposerBle, reprendreBle, prixConseille, retirerAnnonce, articlesDuComptoir,
  expliquer, queteMontree, quetesEnCours, quetesARendre, quetesPour, empechementQuete, abandonnerQuete, suivreQuete, marqueurPnj, noeudDialogue, texteRecompenses, rencontrer,
  arriver, allumerFour, voyagerParFour, retourAuFour, lieuDeRepos, avancerTemps, carteDehors,
  chezSoi, entrerChezSoi, sortirDeChezSoi, decorsDeChezSoi, repeindreChezSoi, dormirChezSoi, betesDeChezSoi, portraitsDeChezSoi: portraits,
  cap, ciblesDeQuete, proies, repere, poserRepere, routeVers,
  visite, difficulteOuverte, sortirDonjon, combatDonjon,
  livrerCommande, bonusDuJour, ficheDuJour,
  curiosites, voirCuriosite, coupDePouce, avecCoupDePouce,
  chasse, commencerChasse, abandonnerChasse, suivreChasse, indice, indicesEnTout, decorCherche, fouiller,
  primes, primeSuivie, affichesNeuves, collerAffiches, suivrePrime, niveauDePrime, avisDuGroupe, primeDe: montant, tresseAuBout,
  secrets, secretTrouve, secretVisible, essaiSecret, toucherSecret, donnerAuSecret, repondreAuSecret, attendreSecret, tournerSecret, revenirSecret,
  serviceSansFin, commencerService, choisirService, combatService, arreterService, concours, combatConcours, combatDuel, implantation, combatImplantation
};

export const systeme = { ...contrat, ...enPlus };

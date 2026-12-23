// L'interface HTML (HUD, panneaux, dialogues). SQUELETTE : remplacé par l'équipe de l'interface (contrat : ModuleUI, src/types/api.ts).
import './styles.css';
import type { ModuleUI } from '../types/api';
import { fermerPanneau, installerPanneaux, ouvrirPanneau, panneauOuvert, retourPanneau } from './panneaux';

export const ui: ModuleUI = {
  monter(racine) { installerPanneaux(racine); },
  ouvrir: ouvrirPanneau,
  fermer: fermerPanneau,
  ouvert: panneauOuvert,
  retour: retourPanneau,
  hudExploration() {}, majHud() {}, hudCombat() {}, majCombat() {},
  message() {},
  async confirmer() { return true; },
  async choisir() { return null; },
  async dialogue() {},
  arrivee() {}, annonce() {},
  async addition() {},
  chargement() {}
};

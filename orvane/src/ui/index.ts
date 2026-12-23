// L'interface HTML (HUD, panneaux, dialogues). SQUELETTE : remplacé par l'équipe de l'interface.
import type { ApercuSort } from '../types/api';
import type { EtatCombat } from '../combat/types';
import type { DialogueDef, PnjDef } from '../types/contenu';
import type { ResultatFinDeCombat } from '../types/api';

export interface ActionsHudCombat {
  choisirSort(id: string): void;
  valider(): void;
  annuler(): void;
  finDuTour(): void;
  objet(ref: string): void;
  actionBoss(id: string): void;
  accelerer(actif: boolean): void;
  choisirCommande(id: string | null): void;
  bonusCommande(id: string, quoi: 'savoirFaire' | 'ristourne'): void;
  envoyer(): void;
  abandonner(): void;
  confierAIA(id: string, oui: boolean): void;
  regarder(id: string): void;
}

export const ui = {
  monter(_racine: HTMLElement): void {},
  ouvrir(_panneau: string, _props?: unknown): void {},
  fermer(_panneau?: string): void {},
  ouvert(): string | null { return null; },
  hudExploration(_visible: boolean): void {},
  majHud(): void {},
  hudCombat(_etat: EtatCombat | null, _actions?: ActionsHudCombat): void {},
  majCombat(_etat: EtatCombat, _infos: { choisi: string | null; apercu: ApercuSort | null; message: string; occupe: boolean }): void {},
  message(_texte: string, _genre?: string): void {},
  async confirmer(_texte: string, _opts?: { titre?: string; oui?: string; non?: string; danger?: boolean }): Promise<boolean> { return true; },
  async choisir(_titre: string, _options: { id: string; texte: string; detail?: string; desactive?: boolean }[]): Promise<string | null> { return null; },
  async dialogue(_pnj: PnjDef, _dialogue: DialogueDef): Promise<void> {},
  arrivee(_titre: string, _sousTitre?: string): void {},
  async addition(_resultat: ResultatFinDeCombat, _etat: EtatCombat): Promise<void> {}
};
export type ModuleUI = typeof ui;

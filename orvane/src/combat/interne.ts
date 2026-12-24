// L'état vu de l'intérieur du moteur : les mêmes objets que types.ts, avec leurs champs réservés typés.
// L'écran n'a pas à lire ces champs. Tout reste du JSON pur (ni Map, ni undefined, ni NaN).
import type { Case, ElementSort } from '../types/commun';
import type { ButinDef, CommisDef, EtatId, SortDef } from '../types/contenu';
import type { Combattant, EtatCombat, EtatCombattant, ObjetAuSol } from './types';

/** Un sort normalisé. `rang` : 1 à 3, posé par sortAuRang. */
export type Sort = SortDef & { rang?: number };
/** Ce qu'il faut savoir d'un sort pour la formule de dégâts et les renforts. */
export type Reference = Pick<Sort, 'id' | 'element' | 'effets'>;

/** Ce qu'on tire au hasard, forcé pendant un aperçu. */
export type Force = { jet: 'min' | 'max'; maitre: boolean };

/** Un état, avec le sort qui l'a posé (le Brûlé suit la puissance de ce sort). */
export type EtatPose = EtatCombattant & { sortId?: string | null };

export type TourEnCours = {
  /** Lancers de chaque sort pendant ce tour, et par cible. */
  lances: Record<string, number>;
  cibles: Record<string, Record<string, number>>;
  pasMarches: number;
  /** Objets du sac utilisés pendant ce tour. */
  objets: number;
  caseDebut: Case | null;
};

export type Renfort = { quoi: string; valeur: number; tours: number; fois: number; restant: number; source: string | null };

/** Coups de référence d'un monstre : dégâts d'un coup, soins et boucliers, Victuailles d'un monstre normal. */
export type References = { degats: number; soin: number; victuailles: number };

/** Ce que l'autre camp voit à la place du vrai combattant (loup sous une peau de mouton) : ces champs remplacent les siens. */
export type Masque = Partial<Omit<Combattant, 'id' | 'case' | 'orientation' | 'camp' | 'interne'>>;

export type InterneCombattant = {
  tour: TourEnCours;
  /** Retraits reçus depuis son dernier tour (plafonnés), et ceux qui attendent son prochain tour. */
  retraits: { cm: number; pas: number };
  attente: { cm: number; pas: number };
  /** CM gagnés hors de son tour, donnés au prochain. */
  cmEnPlus: number;
  renforts: Renfort[];
  entameSpeciale: { part: number; tours: number; source: string | null } | null;
  toursJoues: number;
  derniereCaseDebut: Case | null;
  absences: number;
  pret: boolean;
  abandon: boolean;
  /** false : ne joue pas (Ustensile). */
  joue: boolean;
  multDegats: number;
  plafondConservation: number;
  /** Ustensile : l'objet au sol auquel il appartient. */
  objet: string | null;
  xp: number;
  ble: number;
  butin: ButinDef[];
  /** Arrivé en cours de combat (appelé par un boss) : ne compte ni dans l'Addition ni dans les Commandes. */
  renfortBoss: boolean;
  /** Boss : le module de mécanique de sa fiche. */
  mecanique: string | null;
  reference: References | null;
  masque: Masque | null;
  /** Ce que vaut un coup porté sur lui, pour l'IA : 1 normal, 0 sans intérêt, négatif à éviter (leurres, moutons). */
  interet: number;
  /** Objets du sac déjà utilisés dans ce combat. */
  objetsUtilises: Record<string, number>;
};

export type Acteur = Omit<Combattant, 'interne' | 'sorts' | 'etats'> & { interne: InterneCombattant; sorts: Sort[]; etats: EtatPose[] };

export type ObjetSol = ObjetAuSol & {
  /** Case d'où l'objet a été posé : elle oriente sa zone. */
  origine: Case;
  /** Taux de coup de maître et emplacement du sort qui l'a posé. */
  maitre: number;
  emplacement: number | null;
  /** Dernier tour où chaque combattant l'a déclenché. */
  declenches: Record<string, number>;
  commis: CommisDef | null;
  /** Renforts du lanceur au moment de la pose ; null : ceux du moment. */
  renfort: number | null;
  /** Case spéciale qui barre le passage. */
  bloque: boolean;
};

export type InterneEtat = {
  /** Dernier numéro donné (objets, Commis). */
  compteur: number;
  /** Aperçu en cours : hasard forcé, mécanique de boss muette. */
  apercu: Force | null;
  /** Gestes du métier faits par chaque artisan (gestes.ts). */
  gestes?: Record<string, number>;
};

export type Etat = Omit<EtatCombat, 'interne' | 'combattants' | 'sol'> & { interne: InterneEtat; combattants: Acteur[]; sol: ObjetSol[] };

/** Passage de l'état public à l'état interne : le même objet. */
export const E = (etat: EtatCombat): Etat => etat as unknown as Etat;

/** Une cible touchée par une zone, à `d` cases du centre. */
export interface Touche { c: Acteur; d: number; case: Case }

/** D'où vient un coup ou un soin. */
export interface Coup {
  source: string | null;
  sortId: string | null;
  element: ElementSort;
  maitre?: boolean;
  /** Coup d'outil d'un artisan (Commande « Fait main »). */
  outil?: boolean;
  /** Objet au sol qui a frappé. */
  objet?: string | null;
  ecrasement?: boolean;
  rebond?: boolean;
  etat?: EtatId;
  sort?: Sort | null;
  zone?: boolean;
  raison?: string;
}

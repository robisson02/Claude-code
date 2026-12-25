// Types du moteur de combat. Repris de l'ancien moteur (ancien/moteur/regles.js, documenté dans API.md) et étendus :
// brigade de 1 à 4 artisans, objets utilisables, monstres mis à l'échelle par les courbes, mécaniques de boss.
// L'état est sérialisable en JSON ; toutes les actions renvoient { ok, raison?, evenements } et ne modifient que l'état.

import type { Case, ClasseId, Element, ElementSort } from '../types/commun';
import type { BossDef, Brique, CaracBonus, ComportementIA, EtatId, MonstreDef, SortDef, ZoneSort } from '../types/contenu';

export type Camp = 'artisans' | 'monstres';
export type GenreCombattant = 'artisan' | 'monstre' | 'commis' | 'ustensile';
export type Phase = 'miseEnPlace' | 'combat' | 'fin';

// ---------------------------------------------------------------------------------------------------------------------
// Entrées
// ---------------------------------------------------------------------------------------------------------------------

/** Carte de combat (la carte d'exploration, ou une partie). Lignes : '.' sol, '~' vide (on voit à travers), autre : plein. */
export interface CarteCombat {
  nom: string;
  lignes: string[];
  legende?: Record<string, string>;
  /** 1 à 4 jeux de cases de départ : au moins 6 cases par camp. */
  departs: { artisans: Case[]; monstres: Case[] }[];
}

/** Artisan prêt à combattre : préparé par src/systeme/artisan.ts (caractéristiques déjà totalisées). */
export interface ArtisanCombat {
  id: string;
  nom: string;
  classe: ClasseId;
  niveau: number;
  victuaillesMax: number;
  victuailles: number;
  cm: number;
  pas: number;
  affinites: Record<Element, number>;
  carac: {
    rayon: number; levure: number; remontant: number; coupDeMaitre: number; ouverture: number; rideau: number;
    fauxFuyant: number; commis: number; ristourne: number; savoirFaire: number;
  };
  conservation: Record<Element, number>;
  /** Sorts équipés (au rang de l'artisan) et le Coup d'outil (emplacement 0). */
  sorts: SortDef[];
  controle: 'joueur' | 'ia';
  comportement?: ComportementIA;
  /** Objets utilisables en combat : ref → quantité. */
  objets: Record<string, number>;
  case?: Case;
}

/** Monstre prêt à combattre : instancié depuis une fiche et un niveau par src/combat/monstres.ts (courbes appliquées). */
export interface MonstreCombat {
  uid: string;
  def: MonstreDef | BossDef;
  niveau: number;
  victuaillesMax: number;
  /** Facteur de dégâts de la fiche appliqué aux briques en `puissance`. */
  multDegats: number;
  case?: Case;
  /** Nom affiché si différent (« Grumeau gelé »). */
  nom?: string;
}

export interface OptionsCombat {
  carte: CarteCombat;
  artisans: ArtisanCombat[];
  monstres: MonstreCombat[];
  /** Module de mécanique de boss (src/combat/boss/<id>.ts), pour un combat de boss. */
  boss?: string;
  graine: number | string;
  options: {
    minuteur?: boolean;
    depart?: number;
    donjon?: boolean;
    commande?: string | 'auto' | 'aucune';
    /** % d'XP en plus (Arrivage). */
    arrivage?: number;
    /** Règles spéciales (Service du soir, Service sans fin) : ids de modificateurs. */
    modificateurs?: string[];
    /** Décalage des coups de référence pour l'échelle (Service du soir). */
    echelleDegats?: number;
    echelleVictuailles?: number;
  };
}

// ---------------------------------------------------------------------------------------------------------------------
// État
// ---------------------------------------------------------------------------------------------------------------------

export interface EtatCombattant { etat: EtatId; tours: number; couches: number; source: string | null; valeur?: number }
export interface BonusActif { carac: CaracBonus; valeur: number; tours: number; source: string | null }
/** `glace` : une couche de Glaçage. */
export interface BouclierActif { valeur: number; restant: number; tours: number; source: string | null; sortId?: string; glace?: true }

export interface Combattant {
  id: string;
  nom: string;
  genre: GenreCombattant;
  camp: Camp;
  niveau: number;
  classe: ClasseId | null;
  /** Monstre : id de sa fiche (dessin, butin). */
  monstre: string | null;
  /** Commis ou Ustensile : id de son maître. */
  maitre: string | null;
  case: Case | null;
  /** Vecteur de la direction regardée : [1,0], [-1,0], [0,1] ou [0,-1]. */
  orientation: Case;
  vivant: boolean;
  victuailles: number;
  victuaillesMax: number;
  entame: number;
  cm: number;
  pas: number;
  cmBase: number;
  pasBase: number;
  carac: ArtisanCombat['carac'];
  affinites: Record<Element, number>;
  conservation: Record<Element | 'N', number>;
  sorts: SortDef[];
  etats: EtatCombattant[];
  bonus: BonusActif[];
  boucliers: BouclierActif[];
  relances: Record<string, number>;
  objets: Record<string, number>;
  controle: 'joueur' | 'ia';
  comportement: ComportementIA;
  boss: boolean;
  /** Dessin et échelle, pour l'affichage. */
  dessin: string | null;
  taille: number;
  /** Réservé au moteur : tour en cours, retraits reçus, etc. */
  interne: Record<string, unknown>;
}

export interface ObjetAuSol {
  id: string;
  quoi: 'nappe' | 'piege' | 'fournee' | 'graine' | 'ustensile' | 'case-speciale';
  poseur: string | null;
  camp: Camp | null;
  sortId: string | null;
  nom: string;
  element: ElementSort;
  case: Case;
  cases: Case[];
  tours: number;
  reste: number;
  declenche: 'debut' | 'entree' | 'fin' | null;
  zone: ZoneSort | null;
  touche: 'ennemis' | 'allies' | null;
  effets: Brique[];
  cache: boolean;
  entite: string | null;
  /** Cases spéciales de boss : aspect (danger, sur, brulure, glace, parking…) et texte de bulle. */
  aspect?: string;
  texte?: string;
}

/** Jauge affichée pour un boss (colère, oxygène, points de fidélité…). */
export interface JaugeBoss { id: string; nom: string; valeur: number; max: number; couleur: string; texte?: string }

/** Annonce d'une attaque à venir : cases clignotantes et consigne. */
export interface AnnonceBoss { id: string; texte: string; cases: Case[]; type: 'danger' | 'sur' | 'cible' | 'info'; tour: number }

export interface EtatBoss {
  mecanique: string;
  boss: string;
  phase: number;
  jauges: JaugeBoss[];
  annonces: AnnonceBoss[];
  /** Consigne courante, affichée sous le nom du boss. */
  consigne: string;
  /** Mémoire libre du module (JSON). */
  memoire: Record<string, unknown>;
}

export interface EtatCommande {
  proposees: string[];
  choisie: string | null;
  respectee: boolean | null;
  raison: string | null;
  bonus: Record<string, number>;
  choix: Record<string, 'savoirFaire' | 'ristourne'>;
  ordre?: string[];
  prochain?: number;
  refusee?: boolean;
}

export interface Addition {
  victoire: boolean;
  xp: Record<string, number>;
  ble: Record<string, number>;
  /** Butin brut par artisan : ids d'objets et monstre d'origine ; le jet des objets est fait par src/systeme/butin.ts. */
  objets: Record<string, { objet: string; n: number; de: string }[]>;
  commande: { id: string; respectee: boolean | null; appliquee: boolean; raison: string | null; bonus: number } | null;
}

export interface EtatCombat {
  version: number;
  phase: Phase;
  manche: number;
  tourNumero: number;
  frise: string[];
  indexActif: number;
  carte: { nom: string; largeur: number; hauteur: number; lignes: string[]; decors: Record<string, string>; departs: CarteCombat['departs'] };
  depart: number;
  minuteur: { actif: boolean; duree: number };
  options: OptionsCombat['options'];
  combattants: Combattant[];
  sol: ObjetAuSol[];
  commande: EtatCommande | null;
  boss: EtatBoss | null;
  resultat: { vainqueur: Camp; manche: number; abandon: boolean; addition: Addition } | null;
  chutes: string[];
  avertissements: string[];
  /** Graine du hasard (retirée de vuePour). */
  alea: number;
  /** Réservé au moteur. */
  interne: Record<string, unknown>;
}

// ---------------------------------------------------------------------------------------------------------------------
// Événements (voir API.md §7) : ce que l'écran anime, dans l'ordre
// ---------------------------------------------------------------------------------------------------------------------

export type Evenement =
  | { type: 'placement'; id: string; case: Case }
  | { type: 'rejoint' | 'pret'; id: string }
  | { type: 'debut'; frise: string[]; depart: number; commande: string | null; minuteur: { actif: boolean; duree: number } }
  | { type: 'manche'; n: number }
  /** Tous les coups font maintenant `pct` % de plus ; `debut` : elle vient de commencer. */
  | { type: 'heure-de-pointe'; pct: number; debut: boolean }
  | { type: 'tour'; id: string; manche: number; cm: number; pas: number; retraits: { cm: number; pas: number }; minuteur: number | null }
  | { type: 'fin-tour'; id: string }
  | { type: 'deplacement'; id: string; chemin: Case[] }
  | { type: 'rideau'; id: string; case: Case; cmPerdus: number; pasPerdus: number }
  | { type: 'bute'; id: string; case: Case; contre?: string; rideau?: boolean; poussee?: boolean }
  | { type: 'revele'; id: string; case: Case }
  | { type: 'lancer'; id: string; sortId: string; nom: string; element: ElementSort; case: Case | null; maitre: boolean; cm: number; cache?: boolean }
  | { type: 'degats'; source: string | null; cible: string; valeur: number; absorbe: number; perdu: number; entame: number; victuailles: number; max: number;
      element: ElementSort; maitre: boolean; sortId: string | null; ecrasement?: boolean; rebond?: boolean; etat?: EtatId; objet?: string; raison?: string }
  | { type: 'soin'; source: string | null; cible: string; valeur: number; brut: number; maitre: boolean; victuailles: number; max: number; sortId: string | null; pain?: boolean }
  | { type: 'bouclier'; source: string | null; cible: string; valeur: number; total: number; tours: number }
  | { type: 'pousse' | 'attire' | 'ramene'; source: string | null; cible: string; chemin: Case[] }
  | { type: 'ecrasement'; source: string | null; cible: string; cases: number; valeur: number; heurte: string | null }
  | { type: 'resiste'; cible: string; etat: EtatId }
  | { type: 'bond'; id: string; de: Case; vers: Case }
  | { type: 'echange'; id: string; avec: string; de: Case; vers: Case }
  | { type: 'dans-le-dos'; id: string; cible: string; de: Case; vers: Case }
  /** `efface` : un sort l'a enlevé avant l'heure. */
  | { type: 'etat'; action: 'pose' | 'fini'; cible: string; etat: EtatId; tours: number; couches: number; source: string | null; efface?: true }
  | { type: 'retrait'; cible: string; quoi: 'cm' | 'pas'; n: number; demande: number; plafond?: boolean; etat?: EtatId }
  | { type: 'bonus'; action: 'pose' | 'fini'; cible: string; carac: CaracBonus; valeur: number; tours: number; efface?: true }
  | { type: 'gain-cm'; cible: string; n: number; cause: string | null }
  | { type: 'entame'; cible: string; part: number; tours: number }
  | { type: 'rebond'; de: string; vers: string; case: Case; n: number }
  | { type: 'renforce'; id: string; quoi: string; valeur: number; tours: number; fois: number }
  | { type: 'maree'; id: string; etat: EtatId }
  | { type: 'pose'; objet: string; quoi: ObjetAuSol['quoi']; case: Case; cases: Case[]; poseur: string | null; camp: Camp | null; tours: number; cache: boolean; entite: string | null; sortId: string | null; aspect?: string }
  | { type: 'cuisson'; objet: string; reste: number }
  | { type: 'declenchement'; objet: string; quoi: ObjetAuSol['quoi']; cible?: string; case: Case }
  | { type: 'disparait'; objet: string; quoi: ObjetAuSol['quoi']; entite: string | null; raison: string; poseur: string | null; camp: Camp | null }
  | { type: 'invoque'; id: string; maitre: string | null; nom: string; case: Case; victuailles: number; dessin: string | null }
  | { type: 'tombe'; id: string; genre: GenreCombattant; case: Case; par: string | null }
  | { type: 'objet'; id: string; ref: string; reste: number; cm: number }
  | { type: 'absent'; id: string; n: number; max: number | null }
  | { type: 'quitte'; id: string; abandon?: boolean }
  | { type: 'commande'; commande: string; respectee?: false; choisie?: true; par?: string | null; raison?: string; regle?: string }
  | { type: 'boss-phase'; phase: number; nom: string; annonce: string }
  | { type: 'boss-annonce'; annonce: AnnonceBoss }
  | { type: 'boss-jauges'; jauges: JaugeBoss[]; consigne: string }
  | { type: 'boss-effet'; effet: string; de?: Case | null; vers?: Case[]; texte?: string }
  | { type: 'apparition'; id: string; case: Case }
  | { type: 'fin'; vainqueur: Camp; manche: number; addition: Addition };

export type ResultatAction = { ok: true; evenements: Evenement[] } | { ok: false; raison: string; evenements?: Evenement[] };

// ---------------------------------------------------------------------------------------------------------------------
// Mécaniques de boss : un module par boss, dans src/combat/boss/<id>.ts, enregistré dans boss/index.ts
// ---------------------------------------------------------------------------------------------------------------------

export interface InfosDegats {
  source: Combattant | null;
  cible: Combattant;
  valeur: number;
  element: ElementSort;
  sort: SortDef | null;
  /** Vrai si le sort a touché plusieurs cases (zone). */
  zone: boolean;
  maitre: boolean;
  ecrasement: boolean;
  rebond: boolean;
}

/** Ce qu'un module peut faire ; chaque action émet les événements qu'il faut. */
export interface ActionsBoss {
  degats(cible: string, valeur: number, element: Element, opts?: { sort?: SortDef; raison?: string; puissance?: boolean }): void;
  soin(cible: string, valeur: number, raison?: string): void;
  etat(cible: string, etat: EtatId, tours: number, couches?: number): void;
  retirerEtat(cible: string, etat: EtatId): void;
  retrait(cible: string, quoi: 'cm' | 'pas', n: number): void;
  invoquer(monstre: string, case_: Case, opts?: { niveau?: number; victuailles?: number; nom?: string; maitre?: string }): string | null;
  retirer(id: string, raison?: string): void;
  deplacer(id: string, chemin: Case[]): void;
  teleporter(id: string, case_: Case): void;
  pousser(cible: string, dir: Case, cases: number): void;
  poserCase(case_: Case, opts: { aspect: string; texte: string; tours: number; effets?: Brique[]; declenche?: 'debut' | 'entree' | 'fin'; touche?: 'ennemis' | 'allies'; bloque?: boolean; cases?: Case[] }): string;
  retirerCase(objet: string): void;
  annoncer(annonce: Omit<AnnonceBoss, 'tour'> & { dansTours: number }): void;
  jauge(j: JaugeBoss): void;
  consigne(texte: string): void;
  phase(n: number): void;
  effet(effet: string, opts?: { de?: Case; vers?: Case[]; texte?: string }): void;
  /** Bloque ou débloque une case du terrain (murs, parking, îles qui coulent). */
  terrain(case_: Case, type: 'sol' | 'plein' | 'vide'): void;
}

export interface ContexteBoss {
  etat: EtatCombat;
  boss: Combattant;
  memoire: Record<string, unknown>;
  actions: ActionsBoss;
  alea: import('../types/commun').Alea;
  /** Combattants vivants d'un camp. */
  vivants(camp: Camp): Combattant[];
  distance(a: Case, b: Case): number;
  libre(c: Case): boolean;
  casesDe(forme: ZoneSort, centre: Case, orientation?: Case): Case[];
}

/** Un sort qui vient de partir : `case` visée, `depuis` où, et toutes les cases de sa zone. */
export interface SortLance { lanceur: Combattant; sort: SortDef; case: Case; depuis: Case; zone: Case[]; maitre: boolean }

export interface MecaniqueBoss {
  id: string;
  preparer?(ctx: ContexteBoss): void;
  debutManche?(ctx: ContexteBoss): void;
  debutTour?(ctx: ContexteBoss, combattant: Combattant): void;
  finTour?(ctx: ContexteBoss, combattant: Combattant): void;
  /** Nouvelle valeur des dégâts que va recevoir la cible (boss ou artisan). 0 = annulés, avec la raison affichée. */
  modifierDegats?(ctx: ContexteBoss, infos: InfosDegats): number | { valeur: number; raison: string };
  /** `avant` : la valeur avant `modifierDegats` ; `ou` : la case de la cible au moment du coup (`cible.vivant` dit si elle est tombée). */
  apresDegats?(ctx: ContexteBoss, infos: InfosDegats & { perdu: number; avant: number; ou: Case | null }): void;
  /** Le combattant va tomber : 'annuler' l'empêche (le module doit alors le remettre sur pied). */
  avantChute?(ctx: ContexteBoss, combattant: Combattant): 'annuler' | void;
  /** `ou` : la case où il est tombé (il n'est plus sur la carte). */
  apresChute?(ctx: ContexteBoss, combattant: Combattant, par: string | null, ou: Case | null): void;
  /** Déplacement terminé (pour les cases spéciales suivies par le module). `chemin` : cases foulées, la dernière est la sienne. */
  apresDeplacement?(ctx: ContexteBoss, combattant: Combattant, chemin: Case[]): void;
  /** Un sort ou un Coup d'outil vient d'être lancé, par n'importe qui, même sur une case vide. Ses effets sont faits. */
  apresSort?(ctx: ContexteBoss, sort: SortLance): void;
  /** L'IA du boss : joue son tour entier ; renvoyer false laisse jouer l'IA générique. */
  jouer?(ctx: ContexteBoss): boolean;
  /** Actions offertes aux artisans pendant ce combat (boutons « Se boucher les oreilles », « Ouvrir les volets »…). */
  actionsJoueur?(ctx: ContexteBoss, artisan: Combattant): { id: string; nom: string; cm: number; disponible: boolean; raison?: string; texte: string }[];
  agir?(ctx: ContexteBoss, artisan: Combattant, action: string): ResultatAction;
  /** Id de l'action qu'un artisan joué par l'ordinateur devrait prendre maintenant, ou null. */
  conseilIA?(ctx: ContexteBoss, artisan: Combattant): string | null;
  /** Pour l'ordinateur : les cases où ce sort d'un artisan sert la mécanique, en plus de ses dégâts. */
  attraits?(ctx: ContexteBoss, artisan: Combattant, sort: SortDef): Attrait[];
  /** Pour l'ordinateur : où sera le boss quand l'artisan qui joue rejouera, si une annonce le montre à tout le monde ; rien sinon. */
  demain?(ctx: ContexteBoss): Attendu | null;
}
/** `sens` : de quel côté il regardera, quand cela change ce qu'il encaisse. */
export interface Attendu { case: Case; sens?: Case }
/** `case` : la case à toucher (null : n'importe où) ; `valeur` : 1 = un coup ordinaire ; `une` : toucher plusieurs de ces cases ne compte qu'une fois ;
 *  `depuis` : seulement si le sort part d'une de ces cases (frapper de côté…). */
export interface Attrait { case: Case | null; valeur: number; une?: true; depuis?: (c: Case) => boolean }

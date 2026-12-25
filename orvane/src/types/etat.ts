// État sauvegardé du jeu : le compte, ses artisans, le monde. Sérialisable en JSON, versionné.
// Règle : on ne garde ici que ce qui doit survivre à une fermeture ; tout le reste se recalcule.

import type { Bord, Case, ClasseId, Direction, Element, Sexe } from './commun';
import type { CaracObjet, EmplacementObjet, MetierId } from './contenu';

/** 3 : le chef-d'œuvre s'apprend avec la dernière quête de classe (avant, au niveau 200). */
export const VERSION_SAUVEGARDE = 3;

/** Un objet possédé. Les ressources et consommables s'empilent (n > 1, pas de stats) ; l'équipement a son jet propre. */
export interface InstanceObjet {
  /** Unique dans la sauvegarde (équipement seulement ; les piles ont uid = ref). */
  uid: string;
  ref: string;
  n: number;
  stats?: Partial<Record<CaracObjet, number>>;
  /** Épices d'Assaisonnement appliquées. */
  epices?: { carac: CaracObjet; valeur: number }[];
  /** Mascottes et montures : les friandises déjà mangées (src/systeme/elevage.ts). */
  repas?: number;
  nouveau?: boolean;
}

export type Emplacement = Exclude<EmplacementObjet, 'bague' | 'feve'> | 'bague1' | 'bague2' | `feve${1 | 2 | 3 | 4 | 5 | 6}`;

export interface CapitalArtisan {
  affinites: Record<Element, number>;
  victuailles: number;
}

export interface EtatQuete {
  etat: 'encours' | 'faite';
  etape: string;
  /** Compteurs par objectif de l'étape courante (même ordre que la définition). */
  compteurs: number[];
  /** Horodatage (jour de jeu) de la fin, pour les quêtes du jour. */
  fin?: number;
}

export interface ApparenceArtisan {
  sexe: Sexe;
  peau: string;
  cheveux: string;
  yeux: string;
  /** Couleurs de la tenue de départ (tablier, chemise, toque). */
  tenue: [string, string, string];
  coiffure?: string;
}

/** Une tenue gardée au portemanteau : les pièces et leur place, les points, les sorts choisis et l'ordre de la barre. */
export interface TenueGardee {
  pieces: Partial<Record<Emplacement, { uid: string; ref: string }>>;
  capital: CapitalArtisan;
  sorts: Record<number, 'base' | 'declinaison'>;
  barre: string[];
}

export interface Artisan {
  id: string;
  nom: string;
  classe: ClasseId;
  apparence: ApparenceArtisan;
  niveau: number;
  /** XP totale depuis le niveau 1. */
  xp: number;
  capital: CapitalArtisan;
  /** Par emplacement de sort (1 à 16) : sort de base ou déclinaison. */
  sorts: Record<number, 'base' | 'declinaison'>;
  /** Ordre de la barre de sorts : ids de sorts et d'objets de combat ; '' = case vide. */
  barre: string[];
  equipement: Partial<Record<Emplacement, InstanceObjet>>;
  /** Une tenue par patère, ou rien. */
  portemanteau?: (TenueGardee | null)[];
  sac: InstanceObjet[];
  ble: number;
  metiers: Partial<Record<MetierId, { niveau: number; xp: number }>>;
  quetes: Record<string, EtatQuete>;
  /** Quête suivie à l'écran. */
  queteSuivie?: string;
  /** Il savait déjà son chef-d'œuvre quand la quête qui l'apprend est arrivée : il le garde. */
  chefDoeuvre?: true;
  position: { carte: string; case: Case; regard: Direction };
  /** Dans l'Arrière-boutique : là où il était en poussant la porte, et où elle le rendra. */
  dehors?: { carte: string; case: Case; regard: Direction };
  victuailles: number;
  titre?: string;
  /** Aide automatique en combat. */
  aide: boolean;
  /** Dernier four utilisé (Retour au four). */
  dernierFour?: string;
  creeLe: string;
  tempsDeJeu: number;
}

export interface EtatDonjonEnCours {
  donjon: string;
  salle: number;
  /** Niveau du « Service du soir » (0 = normal). */
  difficulte: number;
  artisans: string[];
}

export interface Annonce {
  uid: string;
  objet: InstanceObjet;
  prix: number;
  misEnVente: number;
  vendu?: number;
}

export interface EtatMonde {
  /** Temps de jeu en secondes (une journée = 1440 s). */
  temps: number;
  zonesLiberees: Record<string, true>;
  fours: string[];
  cartesVues: string[];
  /** Points de récolte vidés : carte → « x,y » → instant de repousse. */
  recoltes: Record<string, Record<string, number>>;
  /** Groupes de monstres par carte : gardés pour l'Arrivage et la réapparition. */
  groupes: Record<string, EtatGroupe[]>;
  donjonEnCours?: EtatDonjonEnCours;
  donjonsFinis: Record<string, { fois: number; meilleurDifficulte: number; defis: string[] }>;
  coffresOuverts: Record<string, number>;
  comptoir: { annonces: Annonce[]; cours: Record<string, number>; dernierPassage: number };
  /** `equipe` : qui a joué le dernier étage, pour le classement. */
  serviceSansFin: { meilleurEtage: number; enCours?: { etage: number; recettes: string[]; contraintes: string[]; equipe?: { nom: string; classe: ClasseId; niveau: number }[] } };
  concours: { cote: number; victoires: number; defaites: number; serie: number };
  commandeDuJour: { jour: number; faite: boolean };
  moineau?: { progression: number; semaine: number };
  /** La carte où l'on a dit vouloir aller : la boussole y mène avant tout le reste. */
  repere?: string;
  chasse?: EtatChasse;
  primes?: EtatPrimes;
  /** Le pays aux couleurs duquel est peinte l'Arrière-boutique ; Grand-Étal, sinon (src/systeme/chez-soi.ts). */
  chezSoi?: string;
}

/** Les Mises à prix du jour (src/systeme/primes.ts). */
export interface EtatPrimes {
  /** Le jour où ces affiches ont été collées, comme pour la Commande du jour. */
  jour: number;
  avis: Avis[];
  /** Le monstre que montre la boussole, avant la quête. */
  suivi?: string;
}
/** Une affiche : ce monstre rare, vu à cet endroit. `fait` : battu, la prime est touchée. */
export interface Avis { monstre: string; carte: string; case: Case; fait?: true }

/** Une chasse aux Tresses d'or : d'indice en indice, jusqu'à la malle qui les garde (src/systeme/chasse.ts). */
export interface EtatChasse {
  /** Celui de la brigade au départ ; la malle sera de ce niveau. */
  niveau: number;
  longue: boolean;
  /** Indices trouvés. */
  trouves: number;
  /** Tout droit par ce bord depuis `depuis`, jusqu'à voir ce décor ; il est sur `carte`. `manque` : on vient de passer devant sans le voir. */
  indice?: { depuis: string; bord: Bord; decor: string; carte: string; manque?: true };
  /** Les décors déjà fouillés. */
  faits: string[];
  /** Au bout de la piste : la malle attend là, depuis cet instant. */
  malle?: { carte: string; case: Case; depuis: number };
  /** La boussole y mène avant la quête. */
  suivie: boolean;
}

export interface EtatGroupe {
  uid: string;
  membres: { monstre: string; niveau: number }[];
  case: Case;
  /** Début d'attente, pour l'Arrivage. */
  depuis: number;
  /** Instant de réapparition si le groupe a été vaincu. */
  revient?: number;
  rare?: boolean;
}

export interface OptionsJeu {
  volumeMusique: number;
  volumeSons: number;
  minuteur: boolean;
  accelerer: boolean;
  animationsReduites: boolean | 'systeme';
  qualite: 'auto' | 'haute' | 'normale' | 'basse';
  /** Un donjon, un boss ou un maître qui nous a battus revient un peu moins fort. */
  coupDePouce: boolean;
  rythmeXp: 1 | 3 | 8;
  coordonnees: boolean;
  /** Le médaillon qui montre où mène la quête suivie. */
  boussole: boolean;
  bonusCommande: 'savoirFaire' | 'ristourne';
  /** Trente images par seconde : moins fluide, mais le téléphone chauffe moins. */
  economie: boolean;
  /** Taille des textes de l'interface. */
  tailleTexte: 'normale' | 'grande';
  vitesseMonstres: 1 | 2;
}

export interface Compte {
  version: number;
  creeLe: string;
  artisans: Artisan[];
  /** Index de l'artisan qui mène. */
  actif: number;
  /** ids des artisans de la brigade (le meneur en premier), 1 à 4. */
  brigade: string[];
  gardeManger: { ble: number; objets: InstanceObjet[] };
  monde: EtatMonde;
  succes: Record<string, { obtenu: number }>;
  compteurs: Record<string, number>;
  /** Bestiaire : monstre → vus et vaincus. */
  bestiaire: Record<string, { vu: boolean; vaincus: number }>;
  objetsVus: Record<string, true>;
  options: OptionsJeu;
}

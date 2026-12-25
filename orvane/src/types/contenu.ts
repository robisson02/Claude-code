// Formats du contenu du jeu (fichiers JSON de donnees/). Le validateur outils/valider-contenu.ts vérifie tout ceci.
// Règle générale : tout ce qui dépend du niveau s'écrit en MULTIPLE des courbes de référence (donnees/communs/courbes.json),
// jamais en valeur brute, pour que l'équilibre se règle en un seul endroit.

import type { Case, ClasseId, Direction, Element, ElementSort, Plage, Sexe } from './commun';

// =====================================================================================================================
// Sorts
// =====================================================================================================================

export type FormeZone = 'case' | 'croix' | 'rond' | 'anneau' | 'ligne' | 'travers' | 'cone' | 'demi-rond' | 'carre' | 'terrain';
export type FormeLancer = 'libre' | 'ligne' | 'diagonale' | 'ligne+diagonale';
export type CibleSort = 'ennemi' | 'allie' | 'combattant' | 'caseLibre' | 'case' | 'soi';

export type EtatId =
  | 'brule' | 'ramolli' | 'enracine' | 'plante' | 'glissant' | 'derobe' | 'nappe' | 'fume' | 'attendri' | 'affine'
  | 'feve' | 'maree-haute' | 'maree-basse' | 'etourdi' | 'invulnerable' | 'silence' | 'marque' | 'pesant' | 'aveugle';

export type CaracBonus =
  | 'levure' | 'rayon' | 'pas' | 'cm' | 'conservation' | 'coupDeMaitre' | 'rideau' | 'fauxFuyant' | 'ouverture'
  | 'degatsPct' | 'remontant';

/**
 * Brique d'effet. Les champs exacts de chaque type sont dans src/combat/CONTRAT.md §3 (et ses ajouts).
 * SORTS DE MONSTRES : `degats`, `soin` et `bouclier` peuvent s'écrire avec `puissance` au lieu de min/max/valeur :
 * un multiple du coup de référence D(niveau) de la courbe (0,8 = un coup un peu faible, 1,5 = un gros coup).
 */
export interface Brique {
  type:
    | 'degats' | 'soin' | 'bouclier' | 'pousse' | 'attire' | 'ramene' | 'bond' | 'echange' | 'dans-le-dos' | 'etat'
    | 'retire' | 'bonus' | 'gainCM' | 'entame' | 'rebond' | 'renforce' | 'si' | 'pose' | 'invoque' | 'vole' | 'dissipe';
  element?: Element;
  min?: number;
  max?: number;
  maitre?: Plage;
  puissance?: number;
  valeur?: number;
  tours?: number;
  couches?: number;
  couchesMax?: number;
  cases?: number;
  etat?: EtatId;
  quoi?: string;
  n?: number;
  carac?: CaracBonus;
  /** `bonus` et `gainCM`. Pour `bouclier`, seulement « soi » : le lanceur d'un sort qui frappe se couvre aussi. */
  qui?: 'soi' | 'allies' | 'cible' | 'ennemis';
  /** `renforce` d'une famille : vaut aussi pour ce qui est déjà posé. */
  poses?: boolean;
  part?: number;
  fois?: number;
  rayon?: number;
  condition?: string;
  effets?: Brique[];
  declenche?: 'debut' | 'entree' | 'fin';
  zone?: ZoneSort;
  touche?: 'ennemis' | 'allies';
  victuailles?: number;
  nom?: string;
  cuitTout?: boolean;
  commis?: CommisDef;
}

export interface ZoneSort {
  forme: FormeZone;
  taille: number;
  tailleMin?: number;
  /** Les dégâts baissent de 15 % par case d'éloignement (3 fois au plus). Vrai par défaut. */
  baisse?: boolean;
}

export interface SortDef {
  /** classe.nom ou monstre.nom, en minuscules sans accents, tirets. */
  id: string;
  nom: string;
  classe?: ClasseId;
  /** 0 : le Coup d'outil. 1 à 16 : le métier. 17 à 20 : les recettes de famille, communes à tous les métiers. */
  emplacement?: number;
  declinaisonDe?: string | null;
  niveau: number;
  element: ElementSort;
  cm: number;
  rayon: { min: number; max: number; modifiable: boolean };
  lancer: FormeLancer;
  vue: boolean;
  cible: CibleSort;
  parTour: number;
  parCible: number;
  relance: number;
  relanceInitiale: number;
  plafondPose?: number;
  maitre: number;
  zone: ZoneSort;
  touche: 'ennemis' | 'allies';
  effets: Brique[];
  /** Recettes de famille : le sort frappe dans l'élément le plus fort de l'artisan (`element` ne sert que de repli). */
  suitLaMain?: boolean;
  texte?: string;
  /** Déclinaison : ce qui change par rapport au sort de base, en une phrase. */
  change?: string;
  /** Sorts de monstres : priorité pour l'IA (1 par défaut ; 2 = dès que possible). */
  priorite?: number;
  /** Sorts de monstres : image commune (griffes, morsure, charge, jet, crachat, cri, venin, racines, carapace, soin, renfort, regard, queue, etincelle, bond, gel). */
  icone?: string;
}
/** Une recette de famille : un sort commun à tous les métiers, que tout le compte apprend en finissant un donjon une fois. */
export interface RecetteDeFamilleDef {
  /** Celui de son sort. */
  id: string;
  donjon: string;
  /** Comment elle est arrivée dans le carnet, lu sur sa fiche une fois apprise. */
  trouve: string;
  sort: SortDef;
}

export interface CommisDef {
  nom: string;
  dessin?: string;
  victuailles: number;
  cm: number;
  pas: number;
  ouverture: number;
  rideau: number;
  fauxFuyant: number;
  conservation?: Partial<Record<Element, number>>;
  comportement?: ComportementIA;
  sorts: SortDef[];
  /** Pour un monstre qui invoque : les Victuailles en multiple de H(niveau). */
  victuaillesPuissance?: number;
}

// =====================================================================================================================
// Monstres
// =====================================================================================================================

export type RoleMonstre =
  | 'melee' | 'tireur' | 'tank' | 'soutien' | 'soigneur' | 'controleur' | 'invocateur' | 'embusque' | 'sbire' | 'boss';

/** Comportement de l'IA : colle (va au contact), tire (garde ses distances), soutien (reste près des siens), soigne, embusque
 *  (se place derrière, frappe et s'éloigne), invoque (appelle des Commis à l'abri), fuit (évite tout contact), immobile. */
export type ComportementIA = 'colle' | 'tire' | 'soutien' | 'soigne' | 'embusque' | 'invoque' | 'fuit' | 'immobile';

export interface ButinDef {
  /** id d'un objet (ressource, équipement, consommable…). */
  objet: string;
  /** Pourcentage pour un artisan à Ristourne nulle, par combat. */
  taux: number;
  n?: Plage;
  /** Seulement si cette quête est en cours (objets de quête). */
  quete?: string;
  /** Au plus une fois par artisan (pièce de boss…). */
  unique?: boolean;
}

export interface MonstreDef {
  /** Unique dans tout le jeu, en minuscules sans accents, tirets. */
  id: string;
  nom: string;
  /** Zone d'origine ; null pour les sbires communs. */
  zone: string | null;
  niveaux: Plage;
  role: RoleMonstre;
  comportement: ComportementIA;
  /** Famille (pour le bestiaire et les quêtes) : « mouton », « crustace », « legume »… */
  famille: string;
  /** Multiples des courbes : Victuailles = H(niveau) × victuailles, coups = D(niveau) × degats × puissance du sort. */
  multiplicateurs: { victuailles: number; degats: number };
  cm: number;
  pas: number;
  rayon?: number;
  /** Multiples de la valeur de référence du niveau (1 = normal, 0 = aucun, 2 = très fort). */
  ouverture: number;
  rideau: number;
  fauxFuyant: number;
  /** Conservation par élément, en % (négatif = faiblesse). Bornes : −50 à 60. */
  conservation: Partial<Record<Element, number>>;
  commis?: number;
  sorts: SortDef[];
  butin: ButinDef[];
  /** Multiples de l'XP et du Blé d'un combat de référence du niveau (1 = normal ; un boss : 6 à 12). */
  xp: number;
  ble: number;
  /** Monstre rare (étoile dorée). */
  rare?: boolean;
  /** Identifiant du dessin (src/rendu/creatures). */
  dessin: string;
  /** Échelle du dessin : 1 = la taille d'un artisan. */
  taille?: number;
  repliques?: string[];
  /** Sur les affiches des Mises à prix : ce qu'on lui reproche. Seulement pour un monstre rare. */
  recherche?: string;
  /** Description du bestiaire, 1 à 3 phrases drôles. */
  texte: string;
}

export interface PhaseBoss {
  nom: string;
  /** Texte de la bannière au début de la phase. */
  annonce: string;
  /** Règles de la phase, pour la fiche du boss. */
  texte: string;
}

export interface BossDef extends MonstreDef {
  role: 'boss';
  /** Module de mécanique : src/combat/boss/<mecanique>.ts. */
  mecanique: string;
  /** Surnom affiché sous le nom. */
  titre: string;
  /** Image de l'affiche (public/ressources/affiches/<affiche>.webp). */
  affiche: string;
  /** Monstres ou sbires qui l'accompagnent, avec leur nombre pour 1, 2, 3 et 4 artisans. */
  gardes: { monstre: string; n: [number, number, number, number] }[];
  phases: PhaseBoss[];
  /** Conseils montrés dans la fiche avant le combat. */
  conseils: string[];
  defis: DefiDonjon[];
  /** Aucun donjon ne mène à lui et son pays se libère sans lui : une quête, une rumeur le fait trouver. */
  secret?: boolean;
}

export interface DefiDonjon {
  id: string;
  nom: string;
  texte: string;
  condition:
    | { type: 'commande'; commande: string }
    | { type: 'manches'; max: number }
    | { type: 'sans-tomber' }
    | { type: 'brigade'; max: number }
    | { type: 'niveau'; max: number }
    | { type: 'sans-element'; element: Element }
    | { type: 'mecanique'; cle: string };
}

// =====================================================================================================================
// Objets
// =====================================================================================================================

export type EmplacementObjet = 'toque' | 'tablier' | 'medaille' | 'bague' | 'ceinture' | 'sabots' | 'outil' | 'mascotte' | 'monture' | 'feve';

/** Caractéristiques qu'un objet peut donner. Les affinités : F, E, T, S, C ; `toutes` = les cinq à la fois. */
export type CaracObjet =
  | Element | 'toutes' | 'victuailles' | 'levure' | 'coupDeMaitre' | 'ouverture' | 'rideau' | 'fauxFuyant' | 'remontant'
  | 'savoirFaire' | 'ristourne' | 'rayon' | 'pas' | 'cm' | 'commis'
  | 'conservationF' | 'conservationE' | 'conservationT' | 'conservationS' | 'conservationC';

export interface OutilDef {
  famille: string;
  /** L'attaque « Coup d'outil » : dégâts en puissance (multiple de D(niveau de l'objet)). */
  attaque: SortDef;
  classes?: ClasseId[];
  /** Son attaque se fait dans l'élément le plus fort de l'artisan qui le porte, et non dans celui qui est écrit. */
  suitLaMain?: boolean;
}

/** Aspect d'un vêtement ou d'un outil sur l'artisan et dans son icône (voir ARCHITECTURE.md, « Apparence »). */
export interface ApparenceObjet {
  forme: string;
  couleurs: string[];
  motif?: string;
  ornement?: string;
}

export interface EffetConso {
  type: 'soin' | 'soinPct' | 'bonus' | 'degats' | 'etat' | 'teleport' | 'xpMetier' | 'rassasie';
  valeur?: number;
  pct?: number;
  carac?: CaracBonus;
  tours?: number;
  minutes?: number;
  etat?: EtatId;
  metier?: string;
}

/** Ce qu'une pièce réservée à un métier change à un de ses sorts, et à la déclinaison de ce sort. */
export interface BonusSort {
  /** Le sort de base. */
  sort: string;
  /** −1 : un CM de moins. */
  cm?: number;
  rayon?: number;
  /** −1 : revient un tour plus tôt. */
  relance?: number;
  parTour?: number;
  /** % en plus sur ses dégâts, ses soins et ses boucliers. */
  force?: number;
  /** Se lance sans voir sa cible. */
  sansVue?: boolean;
}

export interface ObjetDef {
  id: string;
  nom: string;
  type: 'equipement' | 'ressource' | 'consommable' | 'quete' | 'cle' | 'epice' | 'divers';
  /** Pour les ressources : 'monstre', 'recolte', 'fabrication', 'friandise', 'boss'. */
  sousType?: string;
  niveau: number;
  /** Prix de référence en Blé (vente au marchand : 20 % ; achat : 100 %). 0 = invendable. */
  prix: number;
  texte: string;
  icone: { forme: string; couleurs: string[]; motif?: string; ornement?: string };
  equipement?: {
    emplacement: EmplacementObjet;
    /** Fourchette [min, max] de chaque caractéristique. */
    stats: Partial<Record<CaracObjet, Plage>>;
    /** « metier » : gagné auprès d'un maître, réservé à une classe, jamais vendu. */
    qualite: 'commun' | 'soigne' | 'artisan' | 'boss' | 'metier' | 'feve';
    panoplie?: string;
    condition?: { classe?: ClasseId[]; affinite?: Partial<Record<Element, number>>; sexe?: Sexe };
    /** Pièces de métier : ce qu'elles changent aux sorts de la classe. */
    sorts?: BonusSort[];
    outil?: OutilDef;
    apparence?: ApparenceObjet;
    mascotte?: { dessin: string };
    monture?: { dessin: string; vitesse: number };
  };
  consommable?: { usage: 'combat' | 'hors-combat' | 'les-deux'; effets: EffetConso[]; parCombat?: number };
  /** Épices d'Assaisonnement. */
  epice?: { carac: CaracObjet; valeur: number; niveauEpice: 1 | 2 | 3 };
  /** Une friandise : elle nourrit les mascottes et les montures, jusqu'à ce niveau-là. */
  repas?: { jusqua: number };
}

export interface PanoplieDef {
  id: string;
  nom: string;
  niveau: number;
  pieces: string[];
  /** bonus[n] : bonus quand n pièces sont portées (n = 2 à nombre de pièces), cumulés déjà compris dans la ligne n. */
  bonus: Record<number, Partial<Record<CaracObjet, number>>>;
  classe?: ClasseId;
  /** Une tenue de métier : ses pièces aident aussi ce métier, portées ou dans le sac (src/systeme/tenues.ts). */
  metier?: MetierId;
  texte?: string;
}

// =====================================================================================================================
// Métiers et recettes
// =====================================================================================================================

export type MetierId =
  | 'moissonneur' | 'cueilleur' | 'pecheur' | 'saunier' | 'bucheron'
  | 'cuisinier' | 'outilleur' | 'couturier' | 'sabotier' | 'orfevre' | 'eleveur';

export interface MetierDef {
  id: MetierId;
  nom: string;
  genre: 'recolte' | 'artisanat';
  texte: string;
  icone: { forme: string; couleurs: string[] };
}

export interface RessourceRecolteDef {
  id: string;
  nom: string;
  metier: MetierId;
  niveau: number;
  /** Objet obtenu. */
  objet: string;
  /** Dessin du point de récolte plein et vide (src/rendu/decors). */
  dessin: string;
  dessinVide?: string;
  /** Secondes de jeu avant repousse. */
  repousse: number;
  quantite: Plage;
}

export interface RecetteDef {
  id: string;
  metier: MetierId;
  niveau: number;
  objet: string;
  quantite: number;
  ingredients: { objet: string; n: number }[];
  xp: number;
}

// =====================================================================================================================
// Monde
// =====================================================================================================================

export type TypeMeteo = 'pluie' | 'neige' | 'brume' | 'sable' | 'feuilles' | 'prospectus' | 'embruns' | 'petales' | 'cendres';

export interface BiomeDef {
  /** Couleurs hexadécimales. */
  palette: { dominante: string; appui: string; accent: string; ciel: [string, string]; ombre: string };
  /** Matières de sol (identifiants de textures, public/ressources/textures/<id>.webp, ou matières dessinées). */
  sols: { base: string; secondaires: string[]; chemin?: string; eau?: string; /** Ce dont sont faits les ponts et les pontons ; des planches, sinon. */ pont?: string };
  /** Matière des bords, falaises et flancs. */
  flancs: string;
  decors: {
    id: string; /** Son nom, dit par un appui long et par les indices de la chasse aux tresses. */ nom?: string; densite: number; bloquant: boolean; taille?: Plage; pres?: 'bord' | 'eau' | 'chemin' | 'mur' | 'coin';
    /** Rôle du décor sur les cartes (mêmes mots que docs/CASTING.md) ; deviné d'après l'identifiant s'il manque. */
    usage?: 'obstacle' | 'ambiance' | 'village' | 'donjon' | 'remarquable';
    /** Hauteur du dessin en cases (docs/CASTING.md) : ce qui dépasse 1,2 cache un artisan. */
    hauteur?: number;
  }[];
  lumiere: { jour: string; soir: string; nuit: string };
  meteo?: { type: TypeMeteo; frequence: number };
  /** Style de carte du générateur : 'champs', 'ville', 'cote', 'desert', 'plateau', 'landes', 'foret', 'lac', 'montagne',
   *  'canyon', 'savane', 'marais', 'neige', 'route', 'archipel', 'abysses', 'mangrove', 'steppe', 'baie', 'caves', 'catacombes',
   *  'falaises', 'friches', 'beton', 'fournil', 'ile'. */
  style: string;
}

export interface CarteDef {
  /** Unique : « <zone>.<nom-court> ». */
  id: string;
  nom: string;
  /** Position dans le bloc 3 × 3 de la zone ([0, 0] = nord-ouest) ; null pour les salles, îles et intérieurs. */
  pos: [number, number] | null;
  role: 'village' | 'sauvage' | 'entree-donjon' | 'remarquable' | 'salle' | 'boss' | 'interieur' | 'ile';
  /** Traits pour le générateur : 'riviere-NS', 'riviere-EO', 'chemin-NS', 'chemin-EO', 'croisement', 'place', 'clairiere',
   *  'bosquet', 'champs', 'ruines', 'rochers', 'falaise-N', 'falaise-S', 'lac', 'pont', 'colline', 'gouffre', 'mur',
   *  'etals', 'cour', 'grotte', 'sommet', 'plage', 'quai', 'jardin', 'cimetiere'. */
  traits: string[];
  graine?: number;
  /** `niveaux` : la plage des groupes de cette carte ; sans elle, le niveau suit la distance au village et au donjon. */
  groupes?: { nombre: Plage; envahie?: boolean; niveaux?: Plage };
  recoltes?: { ressource: string; n: number }[];
  pnj?: string[];
  passages?: string[];
  decorsFixes?: { id: string; case: Case; bloquant: boolean }[];
  /** Cartes voisines hors de la règle (null = bord fermé). */
  sorties?: Partial<Record<'N' | 'E' | 'S' | 'O', string | null>>;
  /** Plan fait main : lignes de caractères, format du moteur (voir ARCHITECTURE.md, « Plans »). */
  plan?: string[];
  legende?: Record<string, string>;
  texte?: string;
}

export type MoyenVoyage =
  | 'marche' | 'pont' | 'passe-plat' | 'monte-plats' | 'toboggan' | 'four-banal' | 'grande-pelle' | 'sieste' | 'barque'
  | 'cloche' | 'escalier' | 'tapis-roulant' | 'chariot' | 'retour-au-four' | 'porte';

export interface PassageDef {
  id: string;
  moyen: MoyenVoyage;
  carte: string;
  case?: Case;
  vers: string;
  versCase?: Case;
  texte: string;
  condition?: Condition;
  /** Prix en Blé, si le passage est payant. */
  prix?: number;
  sensUnique?: boolean;
}

export interface GroupeDef {
  composition: string[];
  poids: number;
  /** Seulement pour une brigade d'au moins n artisans. */
  brigadeMin?: number;
}

export interface ZoneDef {
  id: string;
  nom: string;
  sousTitre: string;
  niveaux: Plage | null;
  /** Bloc du monde (bx, by) ; null si souterrain ou île. */
  bloc: [number, number] | null;
  /** Zone au-dessus (souterrain), ou monde de l'Astrelier. */
  parent?: string;
  biome: BiomeDef;
  cartes: CarteDef[];
  passages: PassageDef[];
  /** Ce que le pays ajoute aux dégâts de ses bêtes, déjà compté dans leurs multiplicateurs : le validateur en tient compte pour peser les groupes. */
  mordant?: number;
  monstres: string[];
  rares: string[];
  groupes: GroupeDef[];
  recoltes: { ressource: string; densite: number }[];
  /** Donjons de la zone, dans l'ordre (un seul en général, deux au Grand Fournil, aucun à Grand-Étal). */
  donjons: string[];
  musique: string;
  ambiance?: string;
  /** Texte montré à la première arrivée. */
  texteArrivee: string;
  /** Texte montré quand la zone est libérée. Absent d'un pays sans boss : personne n'a rien à y rouvrir. */
  texteLiberee?: string;
}

export interface DonjonDef {
  id: string;
  zone: string;
  nom: string;
  niveau: number;
  cle: string;
  /** Carte et case de la porte d'entrée. */
  porte: { carte: string; case?: Case };
  salles: { carte: CarteDef; groupes: string[][] }[];
  boss: string;
  sallesBoss: CarteDef;
  /** Premier passage : récompense garantie. */
  premierPassage: { objets?: { objet: string; n: number }[]; ble?: number; titre?: string; feve?: string };
  texte: string;
}

// =====================================================================================================================
// Personnages non joueurs, dialogues, quêtes, boutiques
// =====================================================================================================================

export interface DessinPnj {
  /** Dessin nommé (« mere-fournil »), ou corps de classe habillé. */
  id?: string;
  classe?: ClasseId;
  sexe?: Sexe;
  peau?: string;
  cheveux?: string;
  tenue?: ApparenceObjet[];
  taille?: number;
}

export interface PnjDef {
  id: string;
  nom: string;
  titre?: string;
  carte: string;
  case?: Case;
  regard?: Direction;
  dessin: DessinPnj;
  role: 'quete' | 'marchand' | 'banque' | 'comptoir' | 'atelier' | 'etabli' | 'donjon' | 'voyage' | 'ambiance';
  boutique?: string;
  /** Dialogue par défaut (les quêtes ajoutent les leurs). */
  dialogue: string;
  /** Seulement visible sous condition (habitants qui reviennent après la libération…). */
  condition?: Condition;
}

export type Condition =
  | { type: 'niveau'; min?: number; max?: number }
  | { type: 'quete'; quete: string; etat: 'faite' | 'encours' | 'jamais'; etape?: string }
  | { type: 'zone-liberee'; zone: string }
  /** Donjon terminé au moins une fois, son boss vaincu. */
  | { type: 'donjon'; donjon: string }
  | { type: 'objet'; objet: string; n?: number }
  | { type: 'classe'; classe: ClasseId }
  | { type: 'metier'; metier: MetierId; niveau: number }
  | { type: 'ble'; min: number }
  | { type: 'four-allume'; zone: string }
  | { type: 'heure'; de: number; a: number }
  | { type: 'succes'; succes: string }
  | { type: 'et'; conditions: Condition[] }
  | { type: 'ou'; conditions: Condition[] }
  | { type: 'non'; condition: Condition };

export type ActionDialogue =
  | { type: 'accepter-quete'; quete: string }
  | { type: 'terminer-quete'; quete: string }
  | { type: 'etape'; quete: string; etape: string }
  | { type: 'donner'; objet: string; n: number }
  | { type: 'prendre'; objet: string; n: number }
  | { type: 'ble'; montant: number }
  | { type: 'xp'; montant: number }
  | { type: 'soigner' }
  | { type: 'boutique'; boutique: string }
  | { type: 'ouvrir'; panneau: string }
  | { type: 'voyager'; carte: string }
  | { type: 'combat'; groupe: string[] }
  /** Un combat seul à seul contre cette personne, un maître du métier. */
  | { type: 'duel'; pnj: string }
  /** On pousse la porte de l'Arrière-boutique, une fois la conversation finie. */
  | { type: 'chez-soi' }
  | { type: 'fin' };

export interface NoeudDialogue {
  id: string;
  /** Qui parle : le PNJ par défaut, ou « moi ». */
  qui?: 'pnj' | 'moi';
  texte: string;
  reponses: { texte: string; vers?: string; condition?: Condition; actions?: ActionDialogue[] }[];
}

export interface DialogueDef {
  id: string;
  /** Premier nœud dont la condition est vraie. */
  entrees: { noeud: string; condition?: Condition }[];
  noeuds: NoeudDialogue[];
}

export type ObjectifDef =
  | { type: 'tuer'; monstre?: string; famille?: string; n: number }
  | { type: 'vaincre-groupe'; n: number }
  | { type: 'vaincre-boss'; boss: string }
  | { type: 'donjon'; donjon: string }
  | { type: 'rapporter'; objet: string; n: number; a?: string }
  | { type: 'parler'; pnj: string }
  | { type: 'visiter'; carte: string }
  | { type: 'recolter'; ressource?: string; metier?: MetierId; n: number }
  | { type: 'fabriquer'; objet?: string; metier?: MetierId; n: number }
  | { type: 'voyager'; moyen: MoyenVoyage; n: number }
  | { type: 'equiper'; panoplie?: string; objet?: string }
  | { type: 'niveau'; niveau: number }
  | { type: 'commande'; commande?: string; n: number }
  /** Un geste de la ville. `concours` : un match joué, gagné ou perdu ; `prime` : une Mise à prix réglée. */
  | { type: 'ville'; geste: 'vendre' | 'acheter' | 'livrer' | 'concours' | 'prime'; n: number }
  /** Battre cette personne en duel. */
  | { type: 'duel'; pnj: string }
  /** Faire le geste de sa classe en combat (éclater une Fournée, poser un bouclier…), gagné ou perdu. */
  | { type: 'geste'; n: number }
  /** Aller au bout d'une chasse aux Tresses d'or : la malle ouverte. */
  | { type: 'chasse'; n: number };

export interface QueteDef {
  id: string;
  nom: string;
  type: 'principale' | 'secondaire' | 'classe' | 'metier' | 'jour' | 'didacticiel';
  zone: string | null;
  niveau: number;
  donneur: string;
  prealables: Condition[];
  resume: string;
  etapes: { id: string; texte: string; objectifs: ObjectifDef[]; dialogue?: string }[];
  recompenses: { xp?: number; ble?: number; objets?: { objet: string; n: number }[]; choix?: { objet: string; n: number }[]; titre?: string; feve?: string };
  /** Chapitre de « La Reconquête des étals » (1 à 27). */
  chapitre?: number;
}

export interface BoutiqueDef {
  id: string;
  nom: string;
  /** On ne paie pas ici en Blé, mais avec cet objet. */
  monnaie?: string;
  articles: { objet: string; prix?: number; stock?: number; condition?: Condition }[];
  /** Ce que le marchand rachète : 'tout', ou une liste de types. */
  rachete: 'tout' | ObjetDef['type'][];
}

// =====================================================================================================================
// Succès, calendrier, classes
// =====================================================================================================================

export interface SuccesDef {
  id: string;
  nom: string;
  categorie: 'monde' | 'combat' | 'donjon' | 'quete' | 'metier' | 'collection' | 'artisan' | 'insolite';
  texte: string;
  condition:
    | { type: 'compteur'; compteur: string; n: number }
    | { type: 'zone-liberee'; zone: string }
    | { type: 'defi'; donjon: string; defi: string }
    | { type: 'monstres'; monstres: string[] }
    | { type: 'quete'; quete: string }
    | { type: 'niveau'; niveau: number; classe?: ClasseId }
    | { type: 'metier'; metier: MetierId; niveau: number }
    | { type: 'panoplie'; panoplie: string }
    /** Avoir sur soi n tenues de métier entières. */
    | { type: 'tenues'; n: number }
    | { type: 'collection'; objets: string[] }
    | { type: 'cartes'; cartes: string[] };
  points: number;
  titre?: string;
  cache?: boolean;
}

/** Ce qu'il faut faire près d'un signe pour percer son secret. */
export type GesteSecret =
  /** Le toucher n fois : toquer, creuser, tirer. */
  | { type: 'toucher'; n: number }
  /** Rester tout près, sans bouger, tant de secondes. */
  | { type: 'attendre'; secondes: number }
  /** En faire n fois le tour à pied. */
  | { type: 'tourner'; n: number }
  /** Lui donner n exemplaires d'un objet, ou de n'importe quelle ressource sans `objet`. */
  | { type: 'apporter'; n: number; objet?: string }
  /** Entrer n fois de suite sur la carte par le même côté. */
  | { type: 'revenir'; n: number }
  /** Répondre juste à chaque question, dans l'ordre ; une erreur ramène à la première. */
  | { type: 'repondre'; questions: { texte: string; bonne: string; autres: string[] }[] };

/** Une trouvaille cachée sur une carte : un signe attire l'œil, un geste le perce, un trésor attend. */
/** Une expression gourmande prise au pied de la lettre, semée sur les cartes de tous les pays (src/monde/curiosites.ts) : on la touche, elle dit son mot. Sert d'indice aux chasses aux Tresses d'or. */
export interface CuriositeDef {
  /** Aussi le nom de son image : « curio-poireau ». */
  id: string;
  nom: string;
  texte: string;
  /** En cases. */
  hauteur: number;
}
export interface SecretDef {
  id: string;
  /** Lu au carnet une fois trouvé. */
  nom: string;
  zone: string;
  carte: string;
  /** Un décor de la carte, s'il y en a un de ce nom ; sinon une image posée à part. « i:lettre » : l'icône d'un objet, dans ses `couleurs`. */
  signe: string;
  couleurs?: string[];
  /** Le décor près duquel poser le signe. */
  pres?: string;
  /** Le signe ne se montre qu'à cette condition. */
  visible?: Condition;
  /** Le geste ne marche qu'à cette condition. */
  quand?: Condition;
  /** Lu en touchant le signe, puis gardé au carnet : de quoi deviner le geste. */
  indice: string;
  geste: GesteSecret;
  /** Lu quand le geste avance (« Toc. », « Ça bouge… »), ou quand la réponse est fausse. */
  encore?: string;
  trouve: string;
  recompenses: { xp?: number; ble?: number; objets?: { objet: string; n: number }[]; titre?: string };
}

export interface JourCalendrier {
  /** 1 à 366. */
  jour: number;
  fete: string;
  texte: string;
  objet: string;
  n: number;
  bonus: { type: 'xp' | 'ble' | 'recolte' | 'butin'; pct: number };
}

export interface ClasseDef {
  id: ClasseId;
  nom: string;
  feminin: string;
  metier: string;
  role: string;
  jeu: string;
  /** `geste` : ce que la classe fait en combat, compté par les quêtes de classe (« Faire éclater des Fournées »). */
  mecanique: { nom: string; texte: string; geste: string };
  morphologie: string;
  /** Victuailles et caractéristiques de départ si elles diffèrent de la base. */
  couleur: string;
}

/** Les courbes de référence (donnees/communs/courbes.json), indices 0 à 200 (l'indice 0 ne sert pas). */
export interface Courbes {
  /** Victuailles d'un monstre normal. */
  H: number[];
  /** Dégâts moyens d'un coup de référence (3 CM) d'un monstre normal. */
  D: number[];
  /** Rideau et Faux-fuyant de référence. */
  R: number[];
  /** Ouverture de référence. */
  O: number[];
  /** XP d'un combat de référence (un monstre normal), Blé de référence. */
  XP: number[];
  BLE: number[];
  /** XP nécessaire pour passer du niveau i au niveau i + 1. */
  NIVEAU: number[];
  /** Budget moyen d'un objet (poids). */
  BUDGET: number[];
  /** Équipement de référence d'un artisan (somme de ses objets), pour les simulations. */
  EQUIPEMENT: { affinite: number; victuailles: number; levure: number; cm: number; pas: number; rideau: number }[];
}

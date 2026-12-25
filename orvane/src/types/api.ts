// Contrats entre les modules. Chaque équipe exporte exactement ces fonctions depuis son module ; src/types/verif-api.ts
// vérifie à la compilation que chaque module respecte son contrat. On peut exporter plus, jamais moins ni autrement.

import type { Bord, Case, ClasseId, Direction, Element } from './commun';
import type {
  ActionDialogue, BonusSort, BossDef, Brique, CaracObjet, Condition, DialogueDef, DonjonDef, GroupeDef, MetierDef, MetierId,
  MonstreDef, MoyenVoyage, ObjetDef, ObjectifDef, PassageDef, PnjDef, QueteDef, RecetteDef, RecetteDeFamilleDef, RessourceRecolteDef, SecretDef, SortDef, SuccesDef, ZoneDef, CuriositeDef
} from './contenu';
import type {
  Artisan, Compte, Emplacement, EtatGroupe, InstanceObjet
} from './etat';
import type { ArtisanCombat, CarteCombat, EtatCombat, Evenement, MonstreCombat, OptionsCombat, ResultatAction } from '../combat/types';

export interface Resultat { ok: boolean; raison?: string }

// =====================================================================================================================
// Combat (src/combat/index.ts)
// =====================================================================================================================

export interface ModuleCombat {
  creerCombat(options: OptionsCombat): EtatCombat;
  /** Monstre prêt au combat : courbes appliquées à sa fiche au niveau donné (facteur : adaptation à la brigade). */
  instancierMonstre(def: MonstreDef | BossDef, niveau: number, uid: string, opts?: { victuailles?: number; degats?: number }): MonstreCombat;
  /** Gardes d'un boss selon la brigade, et facteurs du boss (0,45 / 0,7 / 0,85 / 1). */
  groupeBoss(boss: BossDef, brigade: number, opts?: { difficulte?: number; niveau?: number }): MonstreCombat[];
  /** Convertit une carte jouable en carte de combat (toute la carte ; départs autour du groupe). */
  carteDeCombat(carte: CarteJouable, autour: Case): CarteCombat;
  // Actions : voir API.md §5, mêmes noms et mêmes règles.
  placer(etat: EtatCombat, id: string, case_: Case): ResultatAction;
  choisirCommande(etat: EtatCombat, id: string | null): ResultatAction;
  choisirBonusCommande(etat: EtatCombat, id: string, quoi: 'savoirFaire' | 'ristourne'): ResultatAction;
  pret(etat: EtatCombat, id: string): ResultatAction;
  commencer(etat: EtatCombat): ResultatAction;
  deplacer(etat: EtatCombat, id: string, case_: Case): ResultatAction;
  lancer(etat: EtatCombat, id: string, sortId: string, case_: Case): ResultatAction;
  /** Pain de route, soupes, tartes… : un consommable de combat du sac. */
  utiliserObjet(etat: EtatCombat, id: string, ref: string, case_?: Case): ResultatAction;
  actionBoss(etat: EtatCombat, id: string, action: string): ResultatAction;
  finDuTour(etat: EtatCombat, id: string, opts?: { absent?: boolean }): ResultatAction;
  iaJoue(etat: EtatCombat, id: string): ResultatAction;
  iaPlace(etat: EtatCombat, id: string): ResultatAction;
  abandonner(etat: EtatCombat, id: string): ResultatAction;
  // Lectures (ne changent rien)
  actif(etat: EtatCombat): string | null;
  deplacementsPossibles(etat: EtatCombat, id: string, opts?: { sansRideau?: boolean }): ApercuDeplacement[];
  apercuDeplacement(etat: EtatCombat, id: string, case_: Case): ApercuDeplacement | { ok: false; raison: string };
  apercuRideau(etat: EtatCombat, id: string): { auContact: boolean; ennemis: string[]; part: number; pasApres: number; cmApres: number; perte: { cm: number; pas: number }; pris: boolean };
  barre(etat: EtatCombat, id: string): CaseBarre[];
  casesVisables(etat: EtatCombat, id: string, sortId: string): { disponible: boolean; raison: string | null; cases: { case: Case; vue: boolean; visable: boolean; raison: string | null }[] };
  apercuSort(etat: EtatCombat, id: string, sortId: string, case_: Case): ApercuSort | { ok: false; raison: string };
  apercuObjet(etat: EtatCombat, id: string, ref: string): { ok: boolean; raison: string | null; valeur: number; cm: number; reste: number };
  resultat(etat: EtatCombat): { fini: boolean; vainqueur: string | null; manche: number };
  vuePour(etat: EtatCombat, camp: 'artisans' | 'monstres'): EtatCombat;
  evenementsPour(etat: EtatCombat, evenements: import('../combat/types').Evenement[], camp: 'artisans' | 'monstres'): import('../combat/types').Evenement[];
  trouver(etat: EtatCombat, id: string): import('../combat/types').Combattant | null;
  tempsDuTour(etat: EtatCombat): number;
  distance(a: Case, b: Case): number;
  cloner(etat: EtatCombat): EtatCombat;
  /** Vérificateur de sorts (contenu). */
  verifierSort(sort: SortDef, opts?: { monstre?: boolean; presence?: boolean }): string[];
}

export interface ApercuDeplacement {
  ok: true;
  case: Case;
  cout: number;
  chemin: Case[];
  pasRestants: number;
  cmRestants: number;
  perte: { cm: number; pas: number };
  rideau: { case: Case; cm: number; pas: number; part: number }[];
}

export interface CaseBarre {
  id: string;
  nom: string;
  element: string;
  cm: number;
  emplacement: number;
  rang: number;
  rayon: { min: number; max: number; modifiable: boolean };
  disponible: boolean;
  raison: string | null;
  relance: number;
  lancesCeTour: number;
  parTour: number;
  chanceMaitre: number;
  /** Objets de combat dans la barre : quantité restante. */
  objet?: { ref: string; reste: number };
}

export interface CibleApercu {
  id: string;
  nom: string;
  camp: string;
  allie: boolean;
  degats: { min: number; max: number; maitreMin: number | null; maitreMax: number | null } | null;
  soin: { min: number; max: number; maitreMin: number | null; maitreMax: number | null } | null;
  bouclier: number | null;
  tombe: 'sur' | 'possible' | null;
  effets: unknown[];
  /** Raison donnée par une mécanique de boss (« De face, rien ne le blesse »). */
  raison?: string;
}

export interface ApercuSort {
  ok: true;
  sortId: string;
  case: Case;
  zone: Case[];
  chanceMaitre: number;
  cm: number;
  cibles: CibleApercu[];
  poses: unknown[];
  rebonds: unknown[];
  eclatement: { zone: Case[]; tours: number; cibles: CibleApercu[] } | null;
}

// =====================================================================================================================
// Monde (src/monde/index.ts)
// =====================================================================================================================

export interface CarteJouable {
  id: string;
  nom: string;
  zone: string;
  role: string;
  largeur: number;
  hauteur: number;
  /** terrain[y][x] : 'sol' | 'plein' | 'vide' | 'eau' (l'eau bloque la marche, pas la vue). */
  terrain: ('sol' | 'plein' | 'vide' | 'eau')[][];
  /** Matière de chaque case (identifiant de matière du biome), '' = vide. */
  matieres: string[][];
  /** L'eau où l'on navigue : ses cases sont du « sol » de cette matière. On les traverse comme le reste, mais en barque ; on ne s'y bat pas. Absent : l'eau arrête la marche. */
  flot?: string;
  /** Un grand tourbillon, au milieu de la mer : sa case et son rayon, en cases. On passe dessus. */
  remous?: { case: Case; rayon: number };
  /** Relief visuel : 0 à 3 paliers. */
  relief: number[][];
  /** Mélange : poids de la matière secondaire par coin de case (rendu en fondu), optionnel. */
  melange?: { matiere: string; poids: number[][] }[];
  decors: {
    id: string; case: Case; bloquant: boolean; echelle: number; miroir: boolean; decalage: [number, number]; variante: number;
    /** Cases couvertes en x et en y, vers le fond à partir de `case` (la plus proche du joueur) ; [1, 1] par défaut. */
    emprise?: [number, number];
  }[];
  sorties: { bord: Bord; vers: string; cases: Case[] }[];
  departs: { artisans: Case[]; monstres: Case[] }[];
  /** `eau` : case d'eau voisine où dessiner le point de pêche ; on récolte depuis `case`, toujours accessible. */
  recoltes: { uid: string; ressource: string; case: Case; eau?: Case }[];
  pnj: { id: string; case: Case; regard: Direction }[];
  passages: { passage: PassageDef; case: Case; acces: Case }[];
  groupes: { uid: string; maison: Case; rayon: number }[];
  /** Case d'apparition par défaut. */
  depart: Case;
  /** Zone couverte à l'écran, en unités monde (projection iso, voir ARCHITECTURE.md). */
  boite: { x: number; y: number; w: number; h: number };
  sombre: boolean;
  ambiance: { meteo: string | null; lumiere: { jour: string; soir: string; nuit: string } };
}

/** Ce qu'une quête attend quelque part : les cartes où cela se trouve, et ce qu'on y cherche (rien : il suffit d'y aller). */
export interface Cible {
  cartes: string[];
  /** Son rang dans les objectifs de l'étape, quand il en reste plusieurs. */
  objectif?: number;
  pnj?: string;
  /** C'est à son étal que l'on va ; `achat` : pour y prendre cet objet. */
  etal?: true;
  achat?: string;
  /** La porte de ce donjon. */
  porte?: string;
  /** Un groupe où se trouve l'un de ces monstres ; une liste vide : n'importe quel groupe. */
  monstres?: string[];
  ressource?: string;
  passage?: string;
  /** L'établi du village. */
  etabli?: true;
  /** Une pièce qu'on a dans son sac et qu'il faut mettre : la boussole la montre sur l'artisan. */
  porter?: string;
  /** Le décor à reconnaître, dans une chasse aux Tresses d'or : elle dit vers où marcher, pas où il est. */
  decor?: string;
}
/** Vers où marcher : `route` est le premier pas quand la cible n'est pas sur cette carte. `quete` : celle que l'on sert ; null quand la boussole mène au repère posé sur la carte du monde, ou suit une chasse aux Tresses d'or. */
export interface Cap { quete: string | null; etat: 'prendre' | 'suivre' | 'rendre' | 'repere' | 'chasse' | 'prime'; cible: Cible; route: EtapeRoute | null }

/** Le premier pas d'un trajet de carte en carte. */
export interface EtapeRoute {
  /** La carte voulue que l'on rejoindra, et ce qu'il reste à parcourir (un voyage par Four banal compte pour trois cartes). */
  but: string;
  cartes: number;
  /** La carte où mène ce premier pas : par un bord, ou par un passage (`four` : le Four banal à choisir). */
  vers: string;
  bord?: Bord;
  passage?: string;
  four?: string;
}

export interface ModuleMonde {
  /** Carte complète, déterministe (même id → même carte), en cache. */
  carte(id: string): CarteJouable;
  zoneDe(carteId: string): ZoneDef;
  /** Coordonnées du monde (x, y), ou null (île, salle, souterrain). */
  coordonnees(carteId: string): [number, number] | null;
  carteAux(x: number, y: number): string | null;
  voisine(carteId: string, bord: Bord): string | null;
  /** Toutes les cartes du jeu (pour la carte du monde et les tests). */
  toutesLesCartes(): { id: string; nom: string; zone: string; coord: [number, number] | null; role: string }[];
  /** Meilleur chemin à pied (8 directions, sans couper les coins), ou null. */
  chemin(carte: CarteJouable, de: Case, vers: Case, occupees?: (c: Case) => boolean): Case[] | null;
  /** Case libre la plus proche. */
  caseLibre(carte: CarteJouable, pres: Case, occupees?: (c: Case) => boolean): Case | null;
  /** La case de l'établi, sur les cartes qui en ont un (tous les villages). */
  etabli(carte: string): Case | null;
  /** Groupes de monstres présents (créés, réapparus, Arrivage), mis à jour dans compte.monde.groupes. */
  groupes(compte: Compte, carteId: string): EtatGroupe[];
  /** Un groupe vient d'être vaincu (ou engagé) : il reviendra. */
  groupeVaincu(compte: Compte, carteId: string, uid: string): void;
  arrivage(groupe: EtatGroupe, temps: number): number;
  /** Difficulté estimée d'un groupe pour la brigade. */
  difficulte(compte: Compte, groupe: EtatGroupe): { note: 'facile' | 'equilibre' | 'rude' | 'mortel'; score: number };
  /** Ce qui pousse sur une carte, et en combien d'endroits, sans avoir à la dessiner. */
  pousses(carteId: string): { ressource: string; n: number }[];
  pointsDeRecolte(compte: Compte, carteId: string): { uid: string; ressource: RessourceRecolteDef; case: Case; pleine: boolean }[];
  passages(compte: Compte, carteId: string): { passage: PassageDef; case: Case; acces: Case; possible: boolean; raison?: string }[];
  /** Prix d'un voyage par Four banal. */
  prixVoyage(deCarte: string, versCarte: string): number;
  /** Par où quitter cette carte pour rejoindre la plus proche des cartes voulues ; null si l'on y est déjà, ou si rien n'y mène. */
  route(compte: Compte, de: string, voulues: readonly string[]): EtapeRoute | null;
  /** Heure (0 à 24) et moment (aube, jour, soir, nuit) à partir du temps de jeu. */
  heure(temps: number): { heure: number; moment: 'aube' | 'jour' | 'soir' | 'nuit' };
}

// =====================================================================================================================
// Systèmes (src/systeme/index.ts)
// =====================================================================================================================

export interface CaracteristiquesArtisan {
  niveau: number;
  victuaillesMax: number;
  cm: number;
  pas: number;
  affinites: Record<Element, number>;
  carac: ArtisanCombat['carac'];
  conservation: Record<Element, number>;
  /** Provenance de chaque valeur (base, points, équipement, panoplies), pour les infobulles. */
  detail: Record<string, { base: number; points: number; equipement: number; panoplies: number }>;
  capital: { disponible: number; utilise: number; reste: number };
}

export interface ResultatFinDeCombat {
  victoire: boolean;
  parArtisan: Record<string, {
    xp: number; ble: number; objets: InstanceObjet[]; niveaux: number; sortsGagnes: SortDef[]; pointsGagnes: number;
  }>;
  commande: string | null;
  bestiaire: string[];
  quetes: string[];
  succes: SuccesDef[];
  zoneLiberee: string | null;
  feve: string | null;
  /** Une affiche des Mises à prix réglée : ce que chacun a touché en plus. */
  prime?: { monstre: string; ble: number; tresses: number };
}

export interface ModuleSysteme {
  // Compte et artisans
  nouveauCompte(): Compte;
  /** Accepte toute sauvegarde (ancienne, abîmée) et renvoie un compte valide ; liste ce qui a été réparé. */
  chargerCompte(json: unknown): { compte: Compte; reparations: string[] };
  creerArtisan(compte: Compte, o: { nom: string; classe: ClasseId; apparence: Artisan['apparence']; niveau?: number }): Artisan;
  artisanActif(compte: Compte): Artisan;
  brigade(compte: Compte): Artisan[];
  /** Le compte mis à jour, à appeler après toute action : déclenche sauvegarde et événements. */
  caracteristiques(artisan: Artisan): CaracteristiquesArtisan;
  xpNiveau(niveau: number): number;
  gagnerXp(compte: Compte, artisan: Artisan, xp: number): { niveaux: number; sorts: SortDef[]; points: number };
  /** Sorts débloqués (base et déclinaisons) et équipés. */
  sortsConnus(artisan: Artisan): {
    emplacement: number; base: SortDef; declinaison: SortDef | null; choisi: 'base' | 'declinaison'; debloque: boolean; baseDebloquee: boolean; declinaisonDebloquee: boolean;
    aiguise: { objet: ObjetDef; bonus: BonusSort }[]; famille?: { base: RecetteDeFamilleDef; declinaison: RecetteDeFamilleDef | null };
  }[];
  sortsEquipes(artisan: Artisan): SortDef[];
  placerPoint(artisan: Artisan, ou: Element | 'victuailles', n: number): Resultat;
  repartir(artisan: Artisan): void;
  reprendrePoints(artisan: Artisan): void;
  /** Prépare l'artisan pour le moteur de combat. */
  preparerCombat(artisan: Artisan, controle: 'joueur' | 'ia'): ArtisanCombat;

  // Objets, sac, équipement
  objet(ref: string): ObjetDef;
  tirerObjet(ref: string, graine?: number | string): InstanceObjet;
  statsObjet(inst: InstanceObjet): Partial<Record<CaracObjet, number>>;
  /** Qualité du jet, 0 à 1. */
  qualiteJet(inst: InstanceObjet): number;
  prixObjet(inst: InstanceObjet): number;
  ajouterObjet(artisan: Artisan, inst: InstanceObjet): void;
  retirerObjet(artisan: Artisan, uid: string, n: number): boolean;
  compter(artisan: Artisan, ref: string): number;
  equiper(artisan: Artisan, uid: string, emplacement?: Emplacement): Resultat;
  desequiper(artisan: Artisan, emplacement: Emplacement): Resultat;
  /** Peut-on le porter, et pourquoi non. */
  conditionsPortees(artisan: Artisan, inst: InstanceObjet): Resultat;
  meilleurEquipement(artisan: Artisan, priorites?: Partial<Record<CaracObjet, number>>): { emplacement: Emplacement; uid: string }[];
  panoplies(artisan: Artisan): { id: string; nom: string; portees: number; total: number; bonus: Partial<Record<CaracObjet, number>> }[];
  utiliserObjet(compte: Compte, artisan: Artisan, uid: string): Resultat;
  assaisonner(artisan: Artisan, uid: string, epiceUid: string): { ok: boolean; reussite: 'pleine' | 'neutre' | 'ratee'; raison?: string };

  // Fin de combat, butin
  finDeCombat(compte: Compte, etat: EtatCombat, contexte: ContexteCombat): ResultatFinDeCombat;

  // Métiers
  metier(id: MetierId): MetierDef;
  peutRecolter(artisan: Artisan, ressource: RessourceRecolteDef): Resultat;
  recolter(compte: Compte, artisan: Artisan, carteId: string, uid: string): { ok: boolean; raison?: string; objets?: InstanceObjet[]; xp?: number; niveaux?: number; doublon?: boolean };
  recettes(artisan: Artisan, metier: MetierId): { recette: RecetteDef; possible: number; niveauOk: boolean; manque: { objet: string; n: number }[] }[];
  fabriquer(compte: Compte, artisan: Artisan, recette: string, n: number): { ok: boolean; raison?: string; objets?: InstanceObjet[]; xp?: number; niveaux?: number; tours?: number };

  // Commerce
  /** `monnaie` : l'objet qui paie ici, à la place du Blé. */
  boutique(id: string): { nom: string; articles: { objet: ObjetDef; prix: number; stock: number | null; possible: boolean; raison?: string }[]; rachete: string[] | 'tout'; monnaie?: ObjetDef };
  acheter(compte: Compte, artisan: Artisan, boutique: string, ref: string, n: number): Resultat;
  vendre(compte: Compte, artisan: Artisan, uid: string, n: number): { ok: boolean; raison?: string; ble?: number };
  comptoir(compte: Compte): { cours: (ref: string) => number; annonces: unknown[] };
  mettreEnVente(compte: Compte, artisan: Artisan, uid: string, n: number, prix: number): Resultat;
  acheterAuComptoir(compte: Compte, artisan: Artisan, ref: string, n: number): Resultat;
  /** Fait vivre le Comptoir selon le temps écoulé ; renvoie les ventes conclues. */
  tournerComptoir(compte: Compte): { uid: string; prix: number }[];
  deposer(compte: Compte, artisan: Artisan, uid: string, n: number): Resultat;
  reprendre(compte: Compte, artisan: Artisan, uid: string, n: number): Resultat;

  // Quêtes et dialogues
  evaluer(condition: Condition | undefined, compte: Compte, artisan: Artisan): boolean;
  quetesProposees(compte: Compte, artisan: Artisan, pnj?: string): QueteDef[];
  accepterQuete(compte: Compte, artisan: Artisan, id: string): Resultat;
  /** Fait avancer les quêtes selon ce qui vient d'arriver ; renvoie les quêtes modifiées. */
  signaler(compte: Compte, evenement: EvenementJeu): string[];
  progression(artisan: Artisan, quete: string): { etape: QueteDef['etapes'][number]; objectifs: { def: ObjectifDef; fait: number; total: number; texte: string }[]; complete: boolean } | null;
  terminerQuete(compte: Compte, artisan: Artisan, id: string, choix?: string): Resultat;
  dialogue(compte: Compte, artisan: Artisan, pnj: PnjDef): DialogueDef;
  executer(compte: Compte, artisan: Artisan, actions: ActionDialogue[]): { effets: ActionDialogue[]; textes: string[] };

  // Donjons, succès, calendrier
  donjon(id: string): DonjonDef;
  entrerDonjon(compte: Compte, id: string, difficulte: number): Resultat;
  salleSuivante(compte: Compte): { type: 'salle' | 'boss' | 'fini'; salle: number };
  quitterDonjon(compte: Compte): void;
  succes(compte: Compte): { def: SuccesDef; obtenu: boolean; progres: number; total: number }[];
  commandeDuJour(compte: Compte): { jour: number; fete: string; texte: string; objet: ObjetDef; n: number; faite: boolean };
}

export interface ContexteCombat {
  carteId: string;
  groupe?: string;
  donjon?: { id: string; salle: number; difficulte: number };
  boss?: string;
  /** Règle spéciale : le combat d'entraînement du didacticiel, le Concours, le Service sans fin, le duel contre un maître (`groupe` : qui). */
  special?: 'didacticiel' | 'concours' | 'service-sans-fin' | 'duel';
  arrivage: number;
  bonusCommande: Record<string, 'savoirFaire' | 'ristourne'>;
}

/** Tout ce qui peut faire avancer une quête, un succès ou un compteur. */
export type EvenementJeu =
  | { type: 'monstre-vaincu'; monstre: string; n: number }
  | { type: 'groupe-vaincu'; zone: string }
  | { type: 'boss-vaincu'; boss: string; zone: string }
  | { type: 'donjon-fini'; donjon: string; difficulte: number }
  | { type: 'objet-obtenu'; objet: string; n: number }
  | { type: 'recolte'; ressource: string; metier: MetierId; n: number }
  | { type: 'fabrication'; objet: string; metier: MetierId; n: number }
  | { type: 'carte-visitee'; carte: string }
  /** `differees` : les étapes « quête/étape » qui ne compteront qu'au bout de la conversation. */
  | { type: 'pnj-parle'; pnj: string; differees?: readonly string[] }
  | { type: 'voyage'; moyen: string }
  | { type: 'equipement'; panoplie?: string; objet?: string }
  | { type: 'niveau'; niveau: number; classe: ClasseId }
  | { type: 'metier'; metier: MetierId; niveau: number }
  | { type: 'commande-reussie'; commande: string }
  | { type: 'defi'; donjon: string; defi: string }
  | { type: 'vente'; ble: number }
  | { type: 'duel-gagne'; pnj: string }
  /** Le geste de sa classe, fait tant de fois dans un combat. */
  | { type: 'geste'; classe: ClasseId; n: number }
  | { type: 'compteur'; compteur: string; n: number };

// =====================================================================================================================
// Interface (src/ui/index.ts)
// =====================================================================================================================

/** Ce que le HUD de combat demande à la scène de combat. */
export interface ActionsHudCombat {
  /** Choisir un sort (ou un objet de combat) dans la barre ; le retoucher annule. */
  choisirSort(id: string): void;
  valider(): void;
  annuler(): void;
  finDuTour(): void;
  objet(ref: string): void;
  actionBoss(id: string): void;
  accelerer(actif: boolean): void;
  choisirCommande(id: string | null): void;
  bonusCommande(id: string, quoi: 'savoirFaire' | 'ristourne'): void;
  /** « Envoyez ! » : fin de la mise en place. */
  envoyer(): void;
  abandonner(): void;
  confierAIA(id: string, oui: boolean): void;
  /** Montrer un combattant (portrait touché dans la frise) ; null : ne plus regarder personne. */
  regarder(id: string | null): void;
}

export interface InfosCombat {
  /** Artisan piloté par le joueur en ce moment ; null pendant le tour de l'ordinateur. */
  moi: string | null;
  /** Sort choisi dans la barre. */
  choisi: string | null;
  apercu: ApercuSort | ApercuDeplacement | null;
  /** Phrase d'aide ou raison d'un refus. */
  message: string;
  /** Une animation est en cours : les boutons attendent. */
  occupe: boolean;
  temps: { reste: number; total: number } | null;
  regarde: string | null;
  accelere: boolean;
}

/** `icone` : le nom d'une image de l'interface, ou une image déjà faite. */
export interface OptionChoix { id: string; texte: string; detail?: string; icone?: string | HTMLElement; desactive?: boolean }

export interface ModuleUI {
  monter(racine: HTMLElement): void;
  /** Ouvre un panneau ; la promesse se tient à sa fermeture. */
  ouvrir(panneau: string, props?: unknown): Promise<void>;
  fermer(panneau?: string): boolean;
  ouvert(): string | null;
  /** Touche « retour » du téléphone : ferme ce qui est posé au-dessus du jeu. Vrai si quelque chose s'est fermé. */
  retour(): boolean;
  /** Le HUD d'exploration lit lui-même le compte et l'horloge ; `majHud` le met à jour (une fois par seconde et à chaque changement). */
  hudExploration(visible: boolean): void;
  majHud(): void;
  hudCombat(etat: EtatCombat | null, actions?: ActionsHudCombat): void;
  majCombat(etat: EtatCombat, infos: InfosCombat): void;
  /** Le journal du combat : chaque événement, au moment où on le montre. `etat` : ce qu'on voyait juste avant ; `apres` : ce qu'on verra à la fin. */
  noterCombat(evenement: Evenement, etat: EtatCombat, apres: EtatCombat): void;
  message(texte: string, genre?: EvenementsBus['message']['genre']): void;
  confirmer(texte: string, opts?: { titre?: string; oui?: string; non?: string; danger?: boolean }): Promise<boolean>;
  choisir(titre: string, options: OptionChoix[], opts?: { texte?: string; annuler?: string | null }): Promise<string | null>;
  /** Conversation complète avec un habitant : la promesse se tient quand elle est finie. Les actions passent par systeme.executer. */
  dialogue(pnj: PnjDef, dialogue: DialogueDef): Promise<void>;
  /** Un texte à lire à son rythme, dans une petite boîte à un seul bouton. */
  lire(titre: string, texte: string, bouton?: string): Promise<void>;
  /** Le récit d'un pays : celui de la première fois, ou celui du pays rendu aux siens. */
  pays(zone: string, libre: boolean): Promise<void>;
  /** Une curiosité, de près : son image, son nom, son mot. `vues` : combien on en a trouvé, en comptant celle-ci. */
  curiosite(def: CuriositeDef, vues?: { vues: number; total: number }): Promise<void>;
  /** Un secret percé : ce qu'on a trouvé, à lire tranquillement. */
  secret(def: SecretDef, gains: { xp: number; ble: number; objets: InstanceObjet[]; niveaux: number; titre?: string }): Promise<void>;
  /** Bandeau d'arrivée sur une carte (nom, zone, coordonnées). */
  arrivee(titre: string, sousTitre?: string): void;
  /** Grande annonce au centre : niveau gagné, zone libérée, boss vaincu, succès. */
  annonce(titre: string, sousTitre?: string, genre?: 'niveau' | 'succes' | 'zone' | 'boss' | 'quete'): void;
  /** L'addition : écran de fin de combat. */
  addition(resultat: ResultatFinDeCombat, etat: EtatCombat): Promise<void>;
  /** Voile de chargement (null : l'enlever) ; `part` de 0 à 1. */
  chargement(texte: string | null, part?: number): void;
}

/** Demandes de l'interface aux scènes (bus : 'demande'). Les coûts et conditions sont déjà réglés par src/systeme. */
export type Demande =
  | { quoi: 'jouer' }                                              // titre ou création terminés : entrer dans le monde avec l'artisan actif
  | { quoi: 'titre' }                                              // revenir à l'écran titre
  | { quoi: 'engager'; groupe: string }                            // fiche de groupe : « Engager »
  | { quoi: 'combat'; groupe: string[] }                           // combat lancé par un dialogue ou une quête (identifiants de monstres)
  | { quoi: 'voyager'; carte: string; moyen: MoyenVoyage | 'pnj'; case?: Case } // four choisi, retour au four, ou un habitant qui emmène
  | { quoi: 'entrer-donjon'; donjon: string; difficulte: number }
  | { quoi: 'quitter-donjon' }
  | { quoi: 'service' }                                            // étage suivant du Service sans fin
  | { quoi: 'concours'; adversaire?: string }
  | { quoi: 'duel'; pnj: string }                                  // défier un maître du métier, seul à seul
  | { quoi: 'montrer'; carte: string; case?: Case }                // montrer un lieu (quête suivie)
  | { quoi: 'marcher' }                                            // « Y aller » de la carte du monde : la brigade part vers le repère
  | { quoi: 'chez-soi'; pays?: string };                           // pousser la porte de l'Arrière-boutique (dedans : ressortir), ou la repeindre aux couleurs d'un pays

// =====================================================================================================================
// Divers
// =====================================================================================================================

/** Bus d'événements entre modules (src/noyau/bus.ts). */
export interface EvenementsBus {
  'compte:change': { raison: string };
  'artisan:change': { id: string };
  'niveau:gagne': { id: string; niveau: number; sorts: SortDef[]; points: number };
  'quete:change': { quetes: string[] };
  /** Une quête vient d'être prise, a passé une étape, ou se termine. */
  'quete:pas': { quete: string; pas: 'prise' | 'etape' | 'finie' };
  'succes:obtenu': { succes: SuccesDef };
  'zone:liberee': { zone: string };
  /** `pays` : c'est aussi le premier pas dans ce pays. */
  'carte:entree': { carte: string; premiere: boolean; pays: boolean };
  'combat:debut': { etat: EtatCombat };
  'combat:fin': { resultat: ResultatFinDeCombat };
  'message': { texte: string; genre: 'info' | 'succes' | 'refus' | 'butin' | 'quete' };
  /** L'appareil refuse d'écrire la sauvegarde. `premiere` : on ne l'a pas encore dit. */
  'sauvegarde:refusee': { premiere: boolean };
  /** Une autre fenêtre du jeu vient d'enregistrer la partie : celle-ci n'écrit plus. */
  'sauvegarde:ailleurs': Record<string, never>;
  'panneau': { nom: string; props?: unknown };
  'demande': Demande;
}

/** Fiche de groupe calculée pour la carte (src/monde). */
export interface FicheGroupe {
  groupe: EtatGroupe;
  membres: { def: MonstreDef; niveau: number }[];
  niveauTotal: number;
  xp: number;
  ble: number;
  butin: { objet: ObjetDef; taux: number }[];
  arrivage: number;
  note: 'facile' | 'equilibre' | 'rude' | 'mortel';
  brigadeConseillee: number;
}

export type { GroupeDef, Brique, CarteCombat };

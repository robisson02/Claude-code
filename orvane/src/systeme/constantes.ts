// Tous les réglages des systèmes hors combat (BIBLE §1 à §3, §6, §7, §9, §10). Les règles de combat restent dans src/combat.
import type { ClasseId } from '../types/commun';
import type { CaracObjet, EmplacementObjet, MetierDef, MetierId, ObjetDef } from '../types/contenu';
import type { Emplacement } from '../types/etat';

export const NIVEAU_MAX = 200;
export const ARTISANS_MAX = 5;
export const BRIGADE_MAX = 4;
export const NOM_MAX = 20;
/** Bornes de sûreté : au-delà, un nombre ne vient pas du jeu. */
export const PILE_MAX = 999_999;
export const BLE_MAX = 1e12;

// ---------------------------------------------------------------------------------------------------------------------
// Objets
// ---------------------------------------------------------------------------------------------------------------------

/** Poids d'un point de chaque caractéristique (BIBLE §3.2) ; « toutes » compte les cinq affinités. */
export const POIDS: Record<CaracObjet, number> = {
  F: 1, E: 1, T: 1, S: 1, C: 1, toutes: 5,
  victuailles: 0.2, levure: 2, coupDeMaitre: 8, ouverture: 0.2, rideau: 3, fauxFuyant: 3, remontant: 2,
  savoirFaire: 1.5, ristourne: 1.5, rayon: 40, pas: 80, cm: 90, commis: 30,
  conservationF: 3, conservationE: 3, conservationT: 3, conservationS: 3, conservationC: 3
};
/** Jamais tirées au hasard, jamais assaisonnées. */
export const CARACS_FIXES: readonly CaracObjet[] = ['cm', 'pas', 'rayon', 'commis'];
export const NOMS_CARAC: Record<CaracObjet, string> = {
  F: 'Flambée', E: 'Eaudace', T: 'Terroir', S: 'Soufflé', C: 'Éclair', toutes: 'toutes les affinités',
  victuailles: 'Victuailles', levure: 'Levure', coupDeMaitre: 'coup de maître', ouverture: 'Ouverture', rideau: 'Rideau',
  fauxFuyant: 'Faux-fuyant', remontant: 'Remontant', savoirFaire: 'Savoir-faire', ristourne: 'Ristourne', rayon: 'Rayon', pas: 'Pas',
  cm: 'CM', commis: 'Commis', conservationF: 'Conservation (Flambée)', conservationE: 'Conservation (Eaudace)',
  conservationT: 'Conservation (Terroir)', conservationS: 'Conservation (Soufflé)', conservationC: 'Conservation (Éclair)'
};

/** Jets : de 75 % à 115 % de la valeur nominale, soit 95 % en moyenne (BIBLE §3.2). */
export const JET = { min: 0.75, max: 1.15 };

export const PLACES: Record<EmplacementObjet, readonly Emplacement[]> = {
  toque: ['toque'], tablier: ['tablier'], medaille: ['medaille'], bague: ['bague1', 'bague2'], ceinture: ['ceinture'], sabots: ['sabots'],
  outil: ['outil'], mascotte: ['mascotte'], monture: ['monture'], feve: ['feve1', 'feve2', 'feve3', 'feve4', 'feve5', 'feve6']
};
export const EMPLACEMENTS: readonly Emplacement[] = Object.values(PLACES).flat();

/** Assaisonnement (BIBLE §3.4) : chances par niveau d'épice tant que l'objet tient dans son budget, puis de moins en moins. */
export const ASSAISONNEMENT = {
  niveau: 30,
  /** Le poids total d'un objet assaisonné ne dépasse jamais son budget de plus de 15 %. */
  depassement: 0.15,
  chances: [0.8, 0.65, 0.5],
  /** Part des échecs qui font perdre un point : dans le budget, puis à la limite du dépassement. */
  ratee: [0.25, 0.5]
} as const;

/** Le prix d'un équipement suit la qualité de son jet : de 85 % à 115 % du prix de référence. */
export const PRIX_JET = { min: 0.85, ecart: 0.3 };

type TypeObjet = ObjetDef['type'];
export const NOMS_TYPES: Record<TypeObjet, string> = {
  equipement: 'équipement', ressource: 'ressource', consommable: 'consommable', quete: 'objet de quête', cle: 'clé', epice: 'épice', divers: 'divers'
};

// ---------------------------------------------------------------------------------------------------------------------
// Vie de l'artisan
// ---------------------------------------------------------------------------------------------------------------------

/** Part des Victuailles rendue par seconde de jeu : partout, et sur la carte d'un four allumé. Jamais dans un donjon. */
export const REPOS = { partout: 0.005, four: 0.02 };
/** L'Arrière-boutique : la quête qui en donne la clef, ses premières couleurs, et le compteur qui garde la clef quand celui qui l'a gagnée s'en va. */
export const CHEZ_SOI = { quete: 'ca-fait-un-bail', pays: 'grand-etal', clef: 'clef:chez-soi' };
export const PAIN_DE_ROUTE = 'pain-de-route';
/** Objets de combat emportés au plus, par sorte, quand la fiche ne le dit pas. */
export const PAR_COMBAT = 3;
export const PAINS_AU_DEPART = 3;

// ---------------------------------------------------------------------------------------------------------------------
// Métiers
// ---------------------------------------------------------------------------------------------------------------------

/** XP d'une récolte de niveau L : base + L. Il en faut (actions + n / parNiveau) de son niveau pour passer du niveau n au suivant. */
export const XP_METIER = { base: 10, actions: 4, parNiveau: 8 };
/** Une bête grandit cinq fois, après 2, 5, 9, 14 et 20 friandises. Chaque fois, son jet gagne 6 % (30 % en tout, et un point au moins à la fin). */
export const ELEVAGE = { repas: [2, 5, 9, 14, 20], parEtape: 0.06 };
/** Double récolte : 5 %, puis un demi-point de plus par niveau de métier au-dessus de la ressource, 30 % au plus. */
export const COUP_DOEIL = { base: 0.05, parNiveau: 0.005, max: 0.3 };
/** Un objet de plus par récolte tous les 25 niveaux au-dessus de la ressource. */
export const RECOLTE_EN_PLUS = 25;
export const LOT_FABRICATION_MAX = 999;
/** Tenue de métier : ce qu'apportent 0, 1, 2, 3 puis 4 pièces, en %. XP de métier en plus ; chance en plus de doubler une récolte, ou de réussir un tour de main à l'établi. */
export const TENUE = { xp: [0, 5, 10, 15, 30], double: [0, 3, 6, 10, 20] };

export const METIERS: Record<MetierId, { nom: string; genre: MetierDef['genre'] }> = {
  moissonneur: { nom: 'Moissonneur', genre: 'recolte' }, cueilleur: { nom: 'Cueilleur', genre: 'recolte' }, pecheur: { nom: 'Pêcheur', genre: 'recolte' },
  saunier: { nom: 'Saunier', genre: 'recolte' }, bucheron: { nom: 'Bûcheron', genre: 'recolte' }, cuisinier: { nom: 'Cuisinier', genre: 'artisanat' },
  outilleur: { nom: 'Outilleur', genre: 'artisanat' }, couturier: { nom: 'Couturier', genre: 'artisanat' }, sabotier: { nom: 'Sabotier', genre: 'artisanat' },
  orfevre: { nom: 'Orfèvre', genre: 'artisanat' }, eleveur: { nom: 'Éleveur', genre: 'artisanat' }
};

// ---------------------------------------------------------------------------------------------------------------------
// Commerce
// ---------------------------------------------------------------------------------------------------------------------

/** Les marchands rachètent à 20 % du prix. */
export const RACHAT = 0.2;

export const COMPTOIR = {
  taxe: 0.02,
  annoncesMax: 20,
  /** Le cours tourne autour de 90 % du prix de référence, à 12 % près : acheter au marchand pour revendre ici ne rapporte rien. */
  niveau: 0.9, oscillation: 0.12,
  /** On achète 10 % au-dessus du cours. */
  marge: 1.1,
  /** Vendre ou acheter pousse le cours ; il revient de moitié vers l'équilibre en une journée de jeu. */
  pression: { min: 0.5, max: 1.6, parOffre: 0.25 },
  /** Attente moyenne d'un acheteur au cours du jour, en secondes de jeu. */
  attente: { equipement: 1800, ressource: 480, consommable: 480, cle: 720, epice: 720, divers: 900, quete: 0 } as Record<TypeObjet, number>,
  /** Au-delà de deux fois et demie le cours, personne n'achète. */
  tropCher: 2.5,
  /** Les annonces vendues restent affichées une journée de jeu. */
  historique: 1440
};

// ---------------------------------------------------------------------------------------------------------------------
// Quêtes, donjons, Commande du jour
// ---------------------------------------------------------------------------------------------------------------------

/** Une quête se propose un peu avant son niveau conseillé (jamais une quête de classe). */
export const AVANCE_QUETE = 3;

/** Service du soir : gains en plus par niveau de difficulté (les monstres, eux, sont réglés par le moteur). */
export const SERVICE_DU_SOIR = { max: 3, gains: 0.15, butin: 0.25 };

/** Après chaque défaite contre un donjon, un boss ou un maître : autant de Victuailles et de dégâts en moins à l'essai suivant (src/systeme/coup-de-pouce.ts). */
export const COUP_DE_POUCE = { pct: 10, max: 5 };

/** Livrer la Commande du jour : la moitié du prix des objets en plus, et l'XP de deux combats. */
export const COMMANDE_DU_JOUR = { ble: 1.5, combats: 2, joursGardes: 400 };

/** La chasse aux Tresses d'or (src/systeme/chasse.ts). Chaque couple vaut pour une piste courte, puis longue. */
export const CHASSE = {
  indices: [3, 6] as const,
  tresses: [1, 3] as const,
  /** Ce qui multiplie l'XP et le Blé de la malle et de ses gardes : elle paie aussi la marche, soit deux combats et demi en tout, ou quatre et demi. */
  gains: [1.2, 2.1] as const,
  /** Un pays un peu plus haut que soi reste permis. */
  ecart: 2,
  /** On part plutôt d'un village de son niveau, et plutôt près : à tant de niveaux ou de cartes, deux fois moins souvent. */
  prefere: { niveaux: 20, cartes: 8 },
  malle: 'malle-honnete', monnaie: 'tresse-d-or',
  /** La place de la malle sur sa carte, dans l'identifiant de son groupe. */
  place: 'malle'
};

/** Les Mises à prix (src/systeme/primes.ts) : trois affiches par jour. La prime de chacun vaut le Blé d'autant de monstres ; la troisième du jour ajoute une Tresse d'or. */
export const PRIME = {
  affiches: 3, ble: 8, tresses: 1,
  /** Un pays un peu plus haut que soi reste permis. */
  ecart: 2,
  /** Cases entre la cachette et les groupes ordinaires, les sorties, les habitants. */
  ecartCases: 4,
  /** La place du monstre recherché, dans l'identifiant de son groupe. */
  place: 'prime'
};

/** L'Implantation : brindilles d'un nid fini, ce qu'il gagne par jour de jeu, et ce que lui retire chaque geste du marché, une fois par jour. */
export const IMPLANTATION = { plein: 100, parJour: 10, gestes: { fabriquer: 2, vendre: 2, acheter: 2, livrer: 4 } };

// ---------------------------------------------------------------------------------------------------------------------
// Service sans fin, Concours des Halles
// ---------------------------------------------------------------------------------------------------------------------

/** Ce que chaque étage ajoute : Victuailles et dégâts des monstres, leur nombre, les gains. */
export const SERVICE_SANS_FIN = {
  victuailles: 0.06, degats: 0.04, nombre: 0.1, gains: 0.04, gainsMax: 3,
  /** Un boss déjà vaincu revient tous les cinq étages. */
  boss: 5,
  /** Part des Victuailles rendue après chaque étage. */
  repos: 0.3,
  /** Recettes et contraintes proposées entre deux étages, et celles qui ne servent plus à rien au-delà de tant de fois. */
  propositions: 3, auPlus: { 'sans-pain': 1, 'cuisine-etroite': 2 } as Record<string, number>,
  palmares: 10
};
/** Cote façon échecs : 32 points en jeu ; à l'affiche, trois brigades parmi les sept plus proches. */
export const CONCOURS = {
  k: 32, affiche: 3, proches: 7,
  /** Cotes de la plus faible à la plus forte des brigades, à quelques points près selon les jours, et leur force : 1 = un artisan bien équipé. */
  cotes: [760, 2200], derive: 40, force: [0.7, 1.35]
};
/** Un artisan simulé (Concours, duel) : part de ses points de caractéristique mise dans son élément principal ; le reste va aux Victuailles. */
export const SIMULE = { affinite: 0.7 };
/**
 * Un maître du métier défié en duel : sa force aux niveaux 100 et 200, 1 pour un artisan bien équipé de ce niveau. Chaque métier se bat à sa façon contre lui-même :
 * ces forces sont mesurées pour que l'ordinateur, bien habillé, gagne neuf duels sur dix, et au moins deux sur trois avec des pièces ordinaires
 * (npm run simuler -- --duel). Et après une défaite, le coup de pouce fait le reste.
 * `mordant` : au-dessus de 1, des coups plus forts et d'autant moins de Victuailles, pour les métiers dont le duel s'éterniserait (on y soigne, on s'y protège).
 */
export const DUEL: { niveaux: [number, number]; force: Record<ClasseId, [number, number]>; mordant: Partial<Record<ClasseId, [number, number]>> } = {
  niveaux: [100, 200],
  force: {
    levainqueur: [0.74, 0.39], patissorcier: [0.95, 0.78], bouchevalier: [0.9, 0.69], pateladin: [0.92, 0.97], fromagicien: [0.95, 0.75], merlanceur: [0.98, 0.79], traitreur: [0.88, 0.69], legumancien: [0.93, 0.77]
  },
  mordant: { patissorcier: [1, 1.25], pateladin: [1.25, 1.3] }
};

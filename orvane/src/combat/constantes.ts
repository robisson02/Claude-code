// Tous les réglages du moteur, et les listes fermées du contrat (CONTRAT.md).
import type { ClasseId, ElementSort } from '../types/commun';
import type { Brique, CaracBonus, CibleSort, EtatId, FormeLancer, FormeZone } from '../types/contenu';

export interface ReglageEtat {
  /** Couches au plus. */
  max: number;
  /** false : reposer l'état remet sa durée sans ajouter de couche. */
  cumul?: boolean;
  /** Durée par défaut, en tours du porteur ; 0 = tout le combat. */
  tours: number;
  degats?: number;
  element?: 'F';
  /** Dégâts faits par le porteur, en %. */
  degatsPct?: number;
  /** Dégâts reçus par le porteur, en %. */
  degatsRecusPct?: number;
  conservation?: number[];
  rayon?: number;
  /** Rayon au plus de tous ses sorts. */
  rayonMax?: number;
}

export const CONST = {
  CM_DEPART: 6, PAS_DEPART: 3, CM_COMPAGNON: 1, NIVEAU_COMPAGNON: 100,
  // Plafonds de la bible (§2) : l'ancien moteur s'arrêtait à 11 CM, 5 de Rayon et 5 Commis.
  PLAFONDS: { cm: 12, pas: 6, rayon: 6, commis: 6, coupDeMaitre: 100 },
  CONSERVATION: { artisan: 40, monstre: 100, minimum: -50 },
  VICTUAILLES: { base: 90, parNiveau: 5, parPoint: 2 },
  DEPART: { rideau: 5, fauxFuyant: 5, ouverture: 100, commis: 1, coupDeMaitre: 0 },
  CAPITAL_PAR_NIVEAU: 5,
  PALIERS_AFFINITE: [{ jusqua: 80, cout: 1 }, { jusqua: 160, cout: 2 }, { jusqua: Infinity, cout: 3 }],
  SAVOIR_FAIRE_POINTS: 2,
  // Décision 5 du contrat : effet secondaire de chaque affinité.
  AFFINITES_SECONDAIRES: {
    T: { carac: 'rideau', par: 10, gain: 1 },
    S: { carac: 'fauxFuyant', par: 10, gain: 1 },
    C: { carac: 'ouverture', par: 1, gain: 2 },
    F: { carac: 'coupDeMaitre', par: 20, gain: 1 },
    E: { carac: 'victuailles', par: 2, gain: 1 }
  } as const,
  MINUTEUR_S: 45,
  // Décision 1 : aucun Pas garanti ; à 0 Pas après la perte, on ne sort pas (« Pris dans le Rideau »).
  RIDEAU: { ajoutFauxFuyant: 5, ajoutRideau: 5, facteurRideau: 2, pasGardes: 0 },
  ZONE: { baissePct: 15, baisseMax: 3 },
  ENTAME: { pct: 12.5, maxPct: 50 },
  ECRASEMENT: { base: 12, diviseurNiveau: 4, partHeurte: 0.5 },
  RETRAIT_MAX: { cm: 2, pas: 2 },
  MAITRE_FOURCHETTE: 1.25,
  PAIN_DE_ROUTE: { base: 12, facteurNiveau: 2, diviseurNiveau: 10, parCombat: 3 },
  /** Objets du sac : coût et limite par tour, les mêmes que le Pain de route. */
  OBJETS: { cm: 2, parTour: 1 },
  RANGS: { ecart2: 50, ecart3: 100, niveauMax: 200, multiplicateur: [1, 1, 1.15, 1.30], baisseRelanceRang3: 1 },
  COMMIS_DIVISEUR_NIVEAU: 120,
  ARTISANS_MAX: 4, MONSTRES_MAX: 8, ABSENCES_MAX: 3,
  PIEGES_PAR_POSEUR: 3,
  BLESSEE_PCT: 50,
  // Un vol de Victuailles rend au lanceur cette part des dégâts, sauf mention.
  VOL_PART: 50,
  ETATS: {
    brule: { max: 3, cumul: false, tours: 2, degats: 5, element: 'F' },
    ramolli: { max: 2, tours: 1 },
    enracine: { max: 1, tours: 1 },
    plante: { max: 1, tours: 1 },
    glissant: { max: 1, tours: 1 },
    derobe: { max: 1, tours: 1 },
    nappe: { max: 3, tours: 2 },
    fume: { max: 1, tours: 1, degatsPct: -15 },
    attendri: { max: 2, tours: 2, conservation: [0, 10, 15] },
    affine: { max: 5, tours: 3 },
    feve: { max: 1, tours: 0 },
    'maree-haute': { max: 1, tours: 0, rayon: 2 },
    'maree-basse': { max: 1, tours: 0, degatsPct: 20 },
    // États du jeu complet (monstres et boss) : CONTRAT.md §6.
    etourdi: { max: 1, tours: 1 },
    invulnerable: { max: 1, tours: 1 },
    silence: { max: 1, tours: 1 },
    marque: { max: 1, tours: 2, degatsRecusPct: 10 },
    pesant: { max: 1, tours: 2 },
    aveugle: { max: 1, tours: 1, rayonMax: 2 }
  } as Record<EtatId, ReglageEtat>,
  GROUPE_XP: [1, 1, 1.15, 1.35, 1.6],
  ECART_NIVEAU: { seuil: 10, pctParNiveau: 5, minimumPct: 20 },
  DEFAITE_PART_XP: 0.5,
  COMMANDE_BONUS: { min: 25, max: 100 },
  MANCHES_FAIT_MINUTE: 5,
  /** L'heure de pointe : à partir de cette manche, tous les coups des deux camps gagnent `pct` % à chaque manche, qui se multiplient. Aucun combat ne s'éternise. */
  HEURE_DE_POINTE: { manche: 20, pct: 10 },
  /** Boss : Victuailles et dégâts selon la brigade (indice = nombre d'artisans). */
  ADAPTATION_BOSS: [0.45, 0.45, 0.7, 0.85, 1],
  /** La même chose pour ses dégâts : une grande brigade se soigne et se relaie, il lui faut des coups plus lourds, pas un combat plus long. */
  ADAPTATION_DEGATS_BOSS: [0.45, 0.45, 0.75, 1, 1.25],
  /** Coups écrits en `puissance` : la fourchette autour du coup de référence. */
  FOURCHETTE_PUISSANCE: 0.15,
  /** Service du soir : facteurs par niveau de difficulté (0 à 3). */
  SERVICE_DU_SOIR: { victuailles: [1, 1.2, 1.4, 1.65], degats: [1, 1.12, 1.24, 1.38] }
};

/** Ce que l'heure de pointe ajoute aux coups à cette manche, en %. */
export const heureDePointe = (manche: number): number => {
  const { manche: debut, pct } = CONST.HEURE_DE_POINTE;
  return manche < debut ? 0 : Math.round(((1 + pct / 100) ** (manche - debut + 1) - 1) * 100);
};

export const ELEMENTS_SORT: readonly ElementSort[] = ['F', 'E', 'T', 'S', 'C', 'N'];
export const ETATS_CONTRAT: readonly EtatId[] = ['brule', 'ramolli', 'enracine', 'plante', 'glissant', 'derobe', 'nappe', 'fume',
  'attendri', 'affine', 'feve', 'maree-haute', 'maree-basse'];
export const ETATS: readonly EtatId[] = [...ETATS_CONTRAT, 'etourdi', 'invulnerable', 'silence', 'marque', 'pesant', 'aveugle'];
export const FORMES: readonly FormeZone[] = ['case', 'croix', 'rond', 'anneau', 'ligne', 'travers', 'cone', 'demi-rond', 'carre', 'terrain'];
export const CIBLES: readonly CibleSort[] = ['ennemi', 'allie', 'combattant', 'caseLibre', 'case', 'soi'];
export const LANCERS: readonly FormeLancer[] = ['libre', 'ligne', 'diagonale', 'ligne+diagonale'];
export const CARACS_BONUS: readonly CaracBonus[] = ['levure', 'rayon', 'pas', 'cm', 'conservation', 'coupDeMaitre', 'rideau', 'fauxFuyant',
  'ouverture', 'degatsPct', 'remontant'];
export const CONDITIONS = ['cibleBlessee', 'dansLeDos', 'auContact', 'cibleAffinee', 'mareeHaute', 'mareeBasse', 'buffetComplet', 'cibleTombe'];
/** Conditions qui se jugent une fois, sur le lanceur. */
export const CONDITIONS_LANCEUR: readonly string[] = ['mareeHaute', 'mareeBasse', 'buffetComplet'];
export const TYPES_BRIQUES: readonly Brique['type'][] = ['degats', 'soin', 'bouclier', 'pousse', 'attire', 'ramene', 'bond', 'echange', 'dans-le-dos',
  'etat', 'retire', 'bonus', 'gainCM', 'entame', 'rebond', 'renforce', 'si', 'pose', 'invoque'];
/** Briques réservées aux monstres et aux boss. */
export const BRIQUES_MONSTRE: readonly Brique['type'][] = ['vole', 'dissipe'];
export const POSES = ['nappe', 'piege', 'fournee', 'graine', 'ustensile'];
export const CLASSES_SOIN: readonly ClasseId[] = ['patissorcier', 'pateladin'];
/** États qu'on pose sur les siens : ils font d'un sort un sort de soutien. */
export const ETATS_SOUTIEN: readonly EtatId[] = ['glissant', 'derobe', 'nappe', 'plante', 'maree-haute', 'maree-basse', 'invulnerable'];
/** États gênants : `dissipe` les enlève aux alliés, et l'IA ne les pose que sur l'adversaire. */
export const ETATS_GENANTS: readonly EtatId[] = ['brule', 'ramolli', 'enracine', 'fume', 'attendri', 'affine', 'feve', 'etourdi', 'silence', 'marque',
  'pesant', 'aveugle'];

export interface CommandeDef { nom: string; regle: string; difficulte: number; minMonstres?: number }

/** Les huit Commandes (difficulte : base du bonus, en %). */
export const COMMANDES: Record<string, CommandeDef> = {
  'sans-contact': { nom: 'Sans contact', regle: 'Ne jamais finir son tour à côté d\'un ennemi.', difficulte: 40 },
  'fait-minute': { nom: 'Fait minute', regle: 'Gagner avant la fin de la 5e manche.', difficulte: 35 },
  'a-la-chaine': { nom: 'À la chaîne', regle: 'Faire tomber les ennemis dans l\'ordre indiqué.', difficulte: 30, minMonstres: 2 },
  'fait-main': { nom: 'Fait main', regle: 'Chaque ennemi tombe sous un Coup d\'outil.', difficulte: 50 },
  'sans-sel': { nom: 'Sans sel', regle: 'Aucun soin de tout le combat.', difficulte: 30 },
  'plan-de-travail': { nom: 'Sur le plan de travail', regle: 'Au plus 1 Pas par tour.', difficulte: 45 },
  'une-seule-cuisson': { nom: 'Une seule cuisson', regle: 'Ne jamais lancer deux fois le même sort dans un tour.', difficulte: 30 },
  'service-en-salle': { nom: 'Service en salle', regle: 'Ne jamais commencer deux tours de suite sur la même case.', difficulte: 25 }
};

/** Niveaux fixes de la décision 9 : emplacement → [sort de base, déclinaison] (0 : le Coup d'outil). */
export const NIVEAUX_EMPLACEMENTS: Record<number, [number, number]> = {
  0: [1, 1], 1: [1, 3], 2: [1, 5], 3: [1, 7], 4: [10, 18], 5: [26, 34], 6: [41, 49], 7: [57, 65], 8: [73, 81],
  9: [88, 96], 10: [104, 112], 11: [120, 128], 12: [135, 143], 13: [151, 159], 14: [167, 175], 15: [182, 190], 16: [200, 200]
};

export const nomEtat: Record<EtatId, string> = {
  brule: 'Brûlé', ramolli: 'Ramolli', enracine: 'Enraciné', plante: 'Planté', glissant: 'Glissant', derobe: 'Dérobé', nappe: 'Nappé',
  fume: 'Fumé', attendri: 'Attendri', affine: 'Affiné', feve: 'Fève', 'maree-haute': 'Marée haute', 'maree-basse': 'Marée basse',
  etourdi: 'Étourdi', invulnerable: 'Invulnérable', silence: 'Silence', marque: 'Marqué', pesant: 'Lesté', aveugle: 'Aveuglé'
};

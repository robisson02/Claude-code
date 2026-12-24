// Le budget des objets (BIBLE §3.2) : poids des caractéristiques, budget visé, fourchettes de jet, bonus de panoplie, prix.
import type { Plage } from '../../src/types/commun';
import type { BonusSort, CaracObjet, EmplacementObjet, ObjetDef, PanoplieDef, SortDef } from '../../src/types/contenu';
import { BLE, BUDGET, D, EQUIPEMENT_REFERENCE } from '../courbes';

/** Poids d'un point de chaque caractéristique. « toutes » compte les cinq affinités. */
export const POIDS: Record<CaracObjet, number> = {
  F: 1, E: 1, T: 1, S: 1, C: 1, toutes: 5,
  victuailles: 0.2, levure: 2, coupDeMaitre: 8, ouverture: 0.2, rideau: 3, fauxFuyant: 3, remontant: 2,
  savoirFaire: 1.5, ristourne: 1.5, rayon: 40, pas: 80, cm: 90, commis: 30,
  conservationF: 3, conservationE: 3, conservationT: 3, conservationS: 3, conservationC: 3
};
export const CARACS = Object.keys(POIDS) as CaracObjet[];

/** « metier » : ce que donne le maître d'une classe à ses artisans. Aussi fort qu'une pièce de boss, il ne se vend pas. */
export const QUALITES = { commun: 0.9, soigne: 1, artisan: 1.1, boss: 1.2, metier: 1.2, feve: 2 } as const;
export type Qualite = keyof typeof QUALITES;
/** Les emplacements qui n'ont pas le budget entier. */
export const PART_EMPLACEMENT: Partial<Record<EmplacementObjet, number>> = { mascotte: 0.7, monture: 0.5 };

/** Jets : du plus bas au plus haut, en part de la valeur nominale. */
export const JET = { min: 0.75, max: 1.15 };
/** La panoplie complète vaut cette part du budget de ses pièces. */
export const PART_PANOPLIE = 0.25;
/** +1 CM, Pas, Rayon, Commis : jamais avant ce niveau, au plus un de chaque par objet, seulement sur ces emplacements. */
export const NIVEAU_RARES = 40;
export const EMPLACEMENTS_RARES: Partial<Record<CaracObjet, EmplacementObjet[]>> = {
  cm: ['outil', 'tablier', 'medaille', 'feve'], pas: ['sabots', 'ceinture', 'feve'], rayon: ['toque', 'outil', 'feve'],
  commis: ['toque', 'tablier', 'medaille', 'bague', 'ceinture', 'sabots', 'outil', 'feve']
};
const FIXES: readonly CaracObjet[] = ['cm', 'pas', 'rayon', 'commis'];

const arrondi = (x: number, pas = 1) => Math.round(x / pas) * pas;

export const poidsDe = (stats: Partial<Record<CaracObjet, number>>): number =>
  (Object.entries(stats) as [CaracObjet, number][]).reduce((s, [k, v]) => s + (POIDS[k] ?? 0) * v, 0);

/**
 * Ce que pèse un changement apporté à un sort. Tout se ramène à des centièmes de dégâts par tour, puis au poids des points d'élément qui en donneraient autant :
 * un CM de moins sur un sort lancé à chaque tour vaut presque un CM de plus, sur un sort qui revient tous les trois tours, le tiers. Mesuré sur les brigades d'essai.
 */
export function poidsDuChangement(b: BonusSort, sort: Pick<SortDef, 'cm' | 'parTour' | 'relance'> | undefined, niveau: number): number {
  const s = sort ?? { cm: 3, parTour: 2, relance: 0 }, cm = niveau < 60 ? 6 : niveau < 140 ? 7 : 9, centieme = 1 + 0.056 * Math.min(150, niveau);
  /** Combien de fois par tour on le lance. */
  const fois = s.relance > 1 ? 1 / s.relance : Math.min(s.parTour || 3, Math.max(1, Math.floor(cm / s.cm)));
  let gain = (100 * -(b.cm ?? 0) * fois) / cm + (b.force ?? 0) * Math.min(0.6, (fois * s.cm) / cm);
  // Un sort à relance vaut mieux que les autres, un sort limité par tour un peu mieux : c'est ce qu'on gagne à le lancer plus souvent
  if (b.relance && s.relance > 1) gain += (100 * (1 / Math.max(1, s.relance + b.relance) - 1 / s.relance) * s.cm * 0.4) / cm;
  if (b.parTour) gain += (100 * b.parTour * s.cm * 0.15) / cm;
  return gain * centieme + 12 * (b.rayon ?? 0) + (b.sansVue ? 18 : 0);
}
export const poidsDesSorts = (l: readonly BonusSort[] | undefined, niveau: number, sort: (id: string) => Pick<SortDef, 'cm' | 'parTour' | 'relance'> | undefined): number =>
  (l ?? []).reduce((s, b) => s + poidsDuChangement(b, sort(b.sort), niveau), 0);

/** Budget visé d'un objet : B(niveau) × qualité × emplacement. */
export const budgetVise = (niveau: number, qualite: Qualite, emplacement: EmplacementObjet): number =>
  BUDGET(Math.max(1, niveau)) * QUALITES[qualite] * (PART_EMPLACEMENT[emplacement] ?? 1);

/** Poids d'un objet à sa valeur nominale (le milieu de sa fourchette vaut 95 % de la valeur nominale). */
export function poidsNominal(stats: Partial<Record<CaracObjet, Plage>>): number {
  const nominal: Partial<Record<CaracObjet, number>> = {};
  for (const [k, p] of Object.entries(stats) as [CaracObjet, Plage][]) {
    nominal[k] = p[0] === p[1] ? p[0] : ((p[0] + p[1]) / 2) / ((JET.min + JET.max) / 2);
  }
  return poidsDe(nominal);
}

/** Fourchette [min, max] d'une valeur nominale. Les +1 CM, Pas, Rayon et Commis ne varient pas. */
export function fourchette(carac: CaracObjet, nominal: number): Plage {
  if (FIXES.includes(carac)) return [Math.round(nominal), Math.round(nominal)];
  if (nominal < 0) return [Math.round(nominal * JET.max), Math.round(nominal * JET.min)];
  const min = Math.max(1, Math.round(nominal * JET.min));
  return [min, Math.max(min, Math.round(nominal * JET.max))];
}

/**
 * Fourchettes d'un objet à partir de sa répartition : `parts` dit quelle part du budget va à chaque caractéristique (somme : 1).
 * Les valeurs fixes (`cm: 1`) se donnent dans `fixes` et se paient d'abord, comme `autre` : ce que l'objet fait déjà en dehors de ses caractéristiques.
 */
export function composer(
  niveau: number, qualite: Qualite, emplacement: EmplacementObjet,
  parts: Partial<Record<CaracObjet, number>>, fixes: Partial<Record<CaracObjet, number>> = {}, autre = 0
): Partial<Record<CaracObjet, Plage>> {
  const reste = budgetVise(niveau, qualite, emplacement) - poidsDe(fixes) - autre;
  const total = Object.values(parts).reduce((s, p) => s + (p ?? 0), 0) || 1;
  const stats: Partial<Record<CaracObjet, Plage>> = {};
  for (const [k, p] of Object.entries(parts) as [CaracObjet, number][]) stats[k] = fourchette(k, reste * (p / total) / POIDS[k]);
  for (const [k, v] of Object.entries(fixes) as [CaracObjet, number][]) stats[k] = fourchette(k, v);
  return stats;
}

/** Budget des pièces d'une panoplie (bonus complet visé : 25 % de cette somme). */
export const budgetPieces = (pieces: ObjetDef[]): number =>
  pieces.reduce((s, o) => s + (o.equipement ? budgetVise(o.niveau, o.equipement.qualite, o.equipement.emplacement) : 0), 0);

/** Ce que laisse aux autres lignes un bonus qui donne un +1 trop cher pour lui, en part du bonus ordinaire. */
export const RESTE_DU_RARE = 0.18;
/** Poids visé du bonus complet. Une panoplie de boss donne +1 CM dès le niveau 40, même quand il pèse plus que le quart des pièces. */
export const bonusVise = (pieces: ObjetDef[], rare?: CaracObjet | null): number => {
  const quart = budgetPieces(pieces) * PART_PANOPLIE;
  return rare ? Math.max(quart, POIDS[rare] + quart * RESTE_DU_RARE) : quart;
};

/** Part du bonus complet donnée à n pièces sur N : (n − 1) / (N − 1). */
export const partBonus = (n: number, N: number): number => (N > 1 ? (n - 1) / (N - 1) : 0);

/** Bonus de panoplie, ligne par ligne, à partir de la répartition du bonus complet. */
export function composerPanoplie(pieces: ObjetDef[], parts: Partial<Record<CaracObjet, number>>, fixes: Partial<Record<CaracObjet, number>> = {}): PanoplieDef['bonus'] {
  const N = pieces.length, vise = budgetPieces(pieces) * PART_PANOPLIE - poidsDe(fixes);
  const total = Object.values(parts).reduce((s, p) => s + (p ?? 0), 0) || 1;
  const bonus: PanoplieDef['bonus'] = {};
  for (let n = 2; n <= N; n++) {
    const ligne: Partial<Record<CaracObjet, number>> = {};
    for (const [k, p] of Object.entries(parts) as [CaracObjet, number][]) {
      const v = Math.round(vise * (p / total) / POIDS[k] * partBonus(n, N));
      if (v) ligne[k] = v;
    }
    if (n === N) Object.assign(ligne, fixes);
    bonus[n] = ligne;
  }
  return bonus;
}

/**
 * Dégâts d'un Coup d'outil. `puissance` est un multiple de D(niveau de l'objet) pour un artisan de référence qui joue l'élément de
 * l'outil (src/combat/artisan.ts) : à 0,6 par CM, un outil vaut à peu près un sort de même coût, à tous les niveaux.
 */
export const PUISSANCE_PAR_CM = 0.6;
/** Ce qui coûte de la puissance : frapper de loin, toucher une zone, repousser. */
export const RABAIS_OUTIL = { distance: 0.85, zone: 0.82, effet: 0.9 };

/** Affinité obtenue en plaçant tous ses points dans un seul élément (paliers 80 et 160). */
export function affiniteDesPoints(niveau: number): number {
  const points = 5 * (Math.max(1, niveau) - 1);
  if (points <= 80) return points;
  if (points <= 240) return 80 + Math.floor((points - 80) / 2);
  return 160 + Math.floor((points - 240) / 3);
}
/** Ce que l'affinité et la Levure de l'artisan de référence multiplient. */
export function multiplicateurReference(niveau: number): number {
  const e = EQUIPEMENT_REFERENCE[Math.max(1, Math.min(200, niveau))]!;
  return (100 + affiniteDesPoints(niveau) + e.affinite + e.levure) / 100;
}
/** Fourchette de base d'un outil (avant affinité), pour vérifier à la main ce que donne une puissance. */
export function degatsOutil(niveau: number, puissance: number): Plage {
  const m = puissance * D(niveau) / multiplicateurReference(niveau);
  return [Math.max(1, Math.round(m * 0.85)), Math.max(1, Math.round(m * 1.15))];
}

// ---------------------------------------------------------------------------------------------------------------------
// Prix : tout se compte en Blé d'un monstre du même niveau.
// ---------------------------------------------------------------------------------------------------------------------

export const PRIX = {
  ressource: { commune: 0.5, 'peu-commune': 1, rare: 3, boss: 6 },
  consommable: 1, cle: 5, epice: 4, divers: 1,
  equipement: { commun: 12, soigne: 15, artisan: 20, boss: 30, metier: 0, feve: 0 } as Record<Qualite, number>
};
/** Un prix rond et lisible. */
export function prixRond(x: number): number {
  if (x < 20) return Math.max(1, Math.round(x));
  if (x < 200) return arrondi(x, 5);
  if (x < 2000) return arrondi(x, 10);
  return arrondi(x, 100);
}
export const prix = (niveau: number, facteur: number): number => (facteur ? prixRond(BLE(Math.max(1, niveau)) * facteur) : 0);

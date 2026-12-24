// Ce que le générateur doit savoir d'une carte. Rempli par src/monde/graphe.ts : le générateur ne lit jamais le contenu lui-même.
import type { Bord, Case, Direction } from '../../types/commun';
import type { BiomeDef, CarteDef, MetierId, MoyenVoyage, PassageDef, PnjDef } from '../../types/contenu';

export interface SortiePlan {
  bord: Bord;
  vers: string;
  /** Milieu de la sortie : u pour N et S, v pour E et O. Le même des deux côtés de la frontière. */
  centre: number;
  /** Où une rivière franchit cette frontière (même repère), si les deux cartes en ont une. */
  riviere: number;
  /** De l'autre côté, c'est le large : on y va en barque, pas à pied. */
  mer?: true;
}
export interface PnjPlan { id: string; role: PnjDef['role']; case?: Case; regard?: Direction }
export interface PassagePlan { passage: PassageDef; case?: Case; moyen: MoyenVoyage }
export interface RecoltePlan { ressource: string; n: number; metier: MetierId | null }

export interface Contexte {
  id: string;
  nom: string;
  zone: string;
  role: CarteDef['role'];
  traits: readonly string[];
  graine: string | number;
  biome: BiomeDef;
  sorties: SortiePlan[];
  pnj: PnjPlan[];
  passages: PassagePlan[];
  recoltes: RecoltePlan[];
  /** Nombre de maisons de groupes à prévoir. */
  groupes: number;
  decorsFixes: NonNullable<CarteDef['decorsFixes']>;
  /** Ce qu'il faut ajouter aux cases du contenu pour trouver celles de la toile (les plans y sont centrés). */
  decalage: [number, number];
  plan?: readonly string[];
  legende?: Record<string, string>;
}

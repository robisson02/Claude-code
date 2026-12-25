// Les recettes de famille : des sorts communs à tous les métiers. Chacune se gagne en finissant un donjon une fois, et toute la famille
// (tous les artisans du compte) la connaît aussitôt : rien de plus à enregistrer, une ancienne partie retrouve les siennes toute seule.
import { D } from '../donnees';
import type { RecetteDeFamilleDef, SortDef } from '../types/contenu';
import type { Compte } from '../types/etat';

/** Leurs emplacements viennent après les seize du métier. */
const METIER = 16;
export const deFamille = (s: SortDef): boolean => !s.classe && (s.emplacement ?? 0) > METIER;

/** Une page du carnet de famille : un emplacement de la barre, deux recettes au choix. */
export interface PageDeFamille { emplacement: number; base: RecetteDeFamilleDef; declinaison: RecetteDeFamilleDef | null }
export const pagesDeFamille = (): PageDeFamille[] => D.tout.famille.filter(r => !r.sort.declinaisonDe).map(base => (
  { emplacement: base.sort.emplacement!, base, declinaison: D.tout.famille.find(r => r.sort.declinaisonDe === base.id) ?? null }));

/** Ce donjon a déjà livré sa recette. */
export const recetteTrouvee = (compte: Compte | null, r: RecetteDeFamilleDef): boolean => (compte?.monde.donjonsFinis[r.donjon]?.fois ?? 0) > 0;
/** La recette que garde le boss de ce donjon. */
export const recetteDuDonjon = (donjon: string): RecetteDeFamilleDef | null => D.tout.famille.find(r => r.donjon === donjon) ?? null;
export const recettesTrouvees = (compte: Compte): RecetteDeFamilleDef[] => D.tout.famille.filter(r => recetteTrouvee(compte, r));

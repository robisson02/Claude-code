// Ce que les systèmes gardent en plus dans la sauvegarde, sans changer les types communs : plats en cours, choses mises de côté, palmarès.
import type { ClasseId } from '../types/commun';
import type { CaracBonus } from '../types/contenu';
import type { Artisan, Compte, EtatMonde, EtatQuete, InstanceObjet } from '../types/etat';
import { compteCourant } from './outils';

/** Bonus d'un plat mangé hors combat, jusqu'à l'instant `fin` (temps de jeu, en secondes). */
export interface Repas { ref: string; carac: CaracBonus; valeur: number; fin: number }
/** Objets et quêtes que le contenu ne connaît plus : ils reviennent d'eux-mêmes s'ils reviennent au jeu. */
export interface MisDeCote { objets: InstanceObjet[]; quetes: { artisan: string; id: string; etat: EtatQuete }[] }

/** Un Service sans fin terminé : étages faits, instant (temps de jeu), brigade du jour. */
export interface PassageService { etage: number; temps: number; artisans: { nom: string; classe: ClasseId; niveau: number }[] }
/** Le nid du Moineau-Prix : ses brindilles, la semaine et le dernier jour de jeu comptés (voir implantation.ts). */
export type Nid = NonNullable<EtatMonde['moineau']> & { jour: number };
export type ServiceEtendu = EtatMonde['serviceSansFin'] & { palmares?: PassageService[] };

export type ArtisanEtendu = Artisan & { repas?: Repas[] };
export type CompteEtendu = Compte & { misDeCote?: MisDeCote };

/** Plats encore en cours. */
export function repasDe(artisan: Artisan): Repas[] {
  const temps = compteCourant()?.monde.temps ?? 0;
  return ((artisan as ArtisanEtendu).repas ?? []).filter(r => r.fin > temps);
}
export function manger(artisan: Artisan, repas: Repas): void {
  const a = artisan as ArtisanEtendu;
  a.repas = [...repasDe(artisan).filter(r => r.carac !== repas.carac), repas];
}
/** Oublie les plats finis ; vrai s'il y en avait. */
export function digerer(artisan: Artisan): boolean {
  const a = artisan as ArtisanEtendu, avant = a.repas?.length ?? 0, restent = repasDe(artisan);
  if (avant === restent.length) return false;
  if (restent.length) a.repas = restent; else delete a.repas;
  return true;
}

// Ce que la brigade emmène sur la carte : la monture qu'on chevauche, la mascotte qui suit.
import type { Artisan } from '../types/etat';
import { D } from '../donnees';

export interface Emmene { mascotte: string | null; monture: string | null; /** Allure que donne la monture ; 1 à pied. */ vitesse: number; /** Nom de la mascotte. */ nom: string }

/** Ce que cet artisan emmène, d'après ce qu'il porte. */
export function emmene(a: Pick<Artisan, 'equipement'>): Emmene {
  const porte = (place: 'mascotte' | 'monture') => { const ref = a.equipement[place]?.ref; return ref && D.existe('objet', ref) ? D.objet(ref) : null; };
  const m = porte('mascotte'), b = porte('monture')?.equipement?.monture;
  return { mascotte: m?.equipement?.mascotte?.dessin ?? null, monture: b?.dessin ?? null, vitesse: b?.vitesse ?? 1, nom: m?.nom ?? '' };
}
/** La brigade avance d'un même pas : celui de qui mène. Une monture prend de la place : on garde une case de plus entre deux. */
export function cortege(brigade: readonly Pick<Artisan, 'equipement'>[]): { suite: Emmene[]; allure: number; ecart: number; dessins: string[] } {
  const suite = brigade.map(emmene);
  return { suite, allure: suite[0]?.vitesse ?? 1, ecart: suite.some(s => s.monture) ? 2 : 1, dessins: suite.flatMap(s => [s.mascotte, s.monture].filter(x => x !== null)) };
}

// Le geste du métier : ce que la mécanique de chaque classe produit pendant le combat (Fournées éclatées, légumes sortis de terre…), compté par artisan.
// Les quêtes de classe et les succès le lisent à la fin ; rien d'autre ne s'en sert.
import type { ClasseId } from '../types/commun';
import { trouver } from './combattants';
import { type Etat } from './interne';
import type { Evenement } from './types';

type Lire = (e: Evenement, lanceur: string | null, etat: Etat) => string | null;
const parti = (quoi: 'fournee' | 'piege', raison: string): Lire => e => (e.type === 'disparait' && e.quoi === quoi && e.raison === raison ? e.poseur : null);
const pose = (nom: string): Lire => e => (e.type === 'etat' && e.action === 'pose' && e.etat === nom ? e.source : null);
/** À qui revient cet événement, s'il est le geste de cette classe. */
const GESTES: Record<ClasseId, Lire> = {
  levainqueur: parti('fournee', 'eclate'),
  patissorcier: e => (e.type === 'bouclier' && e.valeur > 0 ? e.source : null),
  bouchevalier: (e, lanceur) => (e.type === 'entame' ? lanceur : null),
  pateladin: pose('fume'),
  fromagicien: pose('affine'),
  merlanceur: (e, _, etat) => (e.type === 'lancer' && trouver(etat, e.id)?.etats.some(x => x.etat === 'maree-basse') ? e.id : null),
  traitreur: parti('piege', 'declenche'),
  legumancien: e => (e.type === 'invoque' ? e.maitre : null)
};

/** Ajoute à l'état les gestes que montrent ces événements. */
export function compterGestes(etat: Etat, evenements: readonly Evenement[] | undefined): void {
  let lanceur: string | null = null;
  for (const e of evenements ?? []) {
    if (e.type === 'lancer') lanceur = e.id;
    if (e.type === 'tour') lanceur = null;
    for (const classe of Object.keys(GESTES) as ClasseId[]) {
      const id = GESTES[classe](e, lanceur, etat), c = id ? trouver(etat, id) : null;
      if (!c || c.genre !== 'artisan' || c.classe !== classe) continue;
      const comptes = (etat.interne.gestes ??= {});
      comptes[c.id] = (comptes[c.id] ?? 0) + 1;
    }
  }
}

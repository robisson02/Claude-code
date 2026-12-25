// Les curiosités du compte : la première fois qu'on en touche une, elle entre dans la collection (panneau des succès). Où elles se trouvent : src/monde/curiosites.ts.
import { D } from '../donnees';
import type { CuriositeDef } from '../types/contenu';
import type { Artisan, Compte } from '../types/etat';
import { signalerPour } from './evenements';
import { changement, grouper } from './signaux';

const cle = (id: string): string => `curiosite:${id}`;
export const curiosites = (compte: Compte): { def: CuriositeDef; vue: boolean }[] => D.tout.curiosites.map(def => ({ def, vue: (compte.compteurs[cle(def.id)] ?? 0) > 0 }));

/** On touche une curiosité. `nouvelle` : on ne l'avait jamais vue, nulle part. */
export function voirCuriosite(compte: Compte, a: Artisan, id: string): { nouvelle: boolean; vues: number; total: number } {
  const nouvelle = !compte.compteurs[cle(id)];
  if (nouvelle) grouper('curiosite', () => {
    compte.compteurs[cle(id)] = 1;
    changement('curiosite', a);
    signalerPour(compte, [a], { type: 'compteur', compteur: 'curiosites', n: 1 });
  });
  const l = curiosites(compte);
  return { nouvelle, vues: l.filter(k => k.vue).length, total: l.length };
}

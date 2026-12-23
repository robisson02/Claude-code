// Bus d'événements du jeu : les modules se parlent par ici, sans se connaître.
import type { EvenementsBus } from '../types/api';

type Ecouteur<K extends keyof EvenementsBus> = (donnees: EvenementsBus[K]) => void;
const ecouteurs = new Map<string, Set<(d: unknown) => void>>();

export const bus = {
  /** S'abonner ; renvoie la fonction de désabonnement. */
  sur<K extends keyof EvenementsBus>(nom: K, f: Ecouteur<K>): () => void {
    let s = ecouteurs.get(nom);
    if (!s) ecouteurs.set(nom, (s = new Set()));
    s.add(f as (d: unknown) => void);
    return () => { s!.delete(f as (d: unknown) => void); };
  },
  emettre<K extends keyof EvenementsBus>(nom: K, donnees: EvenementsBus[K]): void {
    ecouteurs.get(nom)?.forEach(f => {
      try { f(donnees); } catch (e) { console.error(`[bus] ${nom}`, e); }
    });
  }
};

export const message = (texte: string, genre: EvenementsBus['message']['genre'] = 'info') => bus.emettre('message', { texte, genre });

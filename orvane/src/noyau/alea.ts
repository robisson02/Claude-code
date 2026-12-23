// Hasard reproductible : une graine (nombre ou texte) donne toujours la même suite.
import type { Alea } from '../types/commun';

/** Graine numérique à partir d'un texte ou d'un nombre (FNV-1a). */
export function graineDe(source: string | number): number {
  if (typeof source === 'number') return source >>> 0;
  let h = 0x811c9dc5;
  for (let i = 0; i < source.length; i++) {
    h ^= source.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** Générateur mulberry32. `etat()` donne la graine courante, pour sauvegarder et reprendre. */
export function creerAlea(source: string | number): Alea & { etat(): number } {
  let a = graineDe(source) || 1;
  const suivant = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const entier = (min: number, max: number) => min + Math.floor(suivant() * (max - min + 1));
  return {
    suivant,
    entier,
    chance: p => suivant() < p,
    choix: liste => (liste.length ? liste[Math.floor(suivant() * liste.length)] : undefined),
    melange: liste => {
      const l = liste.slice();
      for (let i = l.length - 1; i > 0; i--) {
        const j = Math.floor(suivant() * (i + 1));
        [l[i], l[j]] = [l[j]!, l[i]!];
      }
      return l;
    },
    pondere: liste => {
      const total = liste.reduce((s, e) => s + Math.max(0, e.poids), 0);
      if (total <= 0) return undefined;
      let r = suivant() * total;
      for (const e of liste) {
        r -= Math.max(0, e.poids);
        if (r < 0) return e.valeur;
      }
      return liste[liste.length - 1]?.valeur;
    },
    etat: () => a
  };
}

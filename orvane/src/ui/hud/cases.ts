// Ce que dit une case de la barre de sorts : son rang, son repère, ses mots. Sans écran : essayé dans tests/ui.
import type { CaseBarre } from '../../types/api';

/** L'ordre de la barre : le Coup d'outil, puis ce que le joueur a rangé, puis le reste. */
export function ranger(cases: readonly CaseBarre[], ordre: readonly string[]): CaseBarre[] {
  const place = (c: CaseBarre): number => { if (c.emplacement === 0) return -1; const i = ordre.indexOf(c.objet?.ref ?? c.id); return i < 0 ? ordre.length : i; };
  return cases.map((c, i) => ({ c, i, p: place(c) })).sort((a, b) => a.p - b.p || a.i - b.i).map(x => x.c);
}

export type Marque = { genre: 'relance' | 'plein' | 'reste' | 'objet'; texte: string } | null;
/** Le repère écrit sur une case : tours à attendre, plafond atteint, lancers qui restent ce tour, quantité d'un objet. */
export function marque(c: CaseBarre): Marque {
  if (c.objet) return { genre: 'objet', texte: `× ${c.objet.reste}` };
  if (c.relance > 0) return { genre: 'relance', texte: String(c.relance) };
  if (c.raison && /plafond atteint|pièges posés|place pour un Commis/.test(c.raison)) return { genre: 'plein', texte: 'plein' };
  if (c.parTour > 0 && c.lancesCeTour > 0) return { genre: 'reste', texte: `${Math.max(0, c.parTour - c.lancesCeTour)}/${c.parTour}` };
  return null;
}
const RAPPEL: Record<string, string> = { F: 'Flambée', E: 'Eaudace', T: 'Terroir', S: 'Soufflé', C: 'Éclair', N: 'neutre' };
export const nomElement = (e: string): string => RAPPEL[e] ?? 'neutre';
export const texteRayon = (r: CaseBarre['rayon']): string => (r.max === 0 ? 'sur soi' : r.max === 1 && r.min <= 1 ? 'au contact' : r.min === r.max ? `Rayon ${r.max}` : `Rayon ${r.min} à ${r.max}`);

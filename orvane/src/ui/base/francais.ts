// La typographie des textes montrés au joueur. Sans DOM : essayé dans tests/ui.
import { espaces } from '../../noyau/textes';

const CONTRACTES: Record<string, string> = { 'à Le': 'au', 'à Les': 'aux', 'de Le': 'du', 'de Les': 'des' };

/** Un texte du contenu, prêt à lire : vraies apostrophes, espaces insécables, un nombre jamais séparé de son mot (« 3 CM »),
 *  des coordonnées d'un seul tenant (« (−3, −4) ») et les noms à article contractés (« Parler à Le Compagnon » devient « Parler au Compagnon »). */
export const fr = (t: string): string => espaces(t).replace(/'/g, '’').replace(/(\d) (?=[\p{L}×])/gu, '$1\u00A0')
  .replace(/([([])-?\d+, -?\d+(?=[)\]])/g, c => c.replace(/-/g, '−').replace(' ', '\u00A0'))
  .replace(/(^|[\s(])((?:à|de) Les?) (?=\p{Lu})/gu, (_, avant: string, mots: string) => `${avant}${CONTRACTES[mots]} `);

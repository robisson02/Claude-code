// Les tenues de métier : une panoplie par métier. Chaque pièce aide son métier dès qu'on l'a sur soi, portée ou dans le sac : pas besoin de se changer pour aller pêcher.
import { D } from '../donnees';
import type { MetierId, PanoplieDef } from '../types/contenu';
import type { Artisan } from '../types/etat';
import { METIERS, TENUE } from './constantes';

/** `aSoi` : les pièces de la tenue que l'artisan a sur lui. `xp` et `double` : en %, ce qu'elles apportent déjà. */
export interface Tenue { def: PanoplieDef; aSoi: string[]; xp: number; double: number }

export const tenueDe = (id: MetierId): PanoplieDef | undefined => D.tout.panoplies.find(p => p.metier === id);
/** Ce qu'apportent n pièces, en %. */
export const paliersTenue = (n: number): { xp: number; double: number } => { const i = Math.min(n, TENUE.xp.length - 1); return { xp: TENUE.xp[i]!, double: TENUE.double[i]! }; };
export function tenue(artisan: Artisan, id: MetierId): Tenue | null {
  const def = tenueDe(id);
  if (!def) return null;
  const refs = new Set([...artisan.sac, ...Object.values(artisan.equipement)].map(o => o?.ref)), aSoi = def.pieces.filter(p => refs.has(p));
  return { def, aSoi, ...paliersTenue(aSoi.length) };
}
/** De quoi compter en plus : rien sans pièce. */
export const aideTenue = (artisan: Artisan, id: MetierId): { xp: number; double: number } => tenue(artisan, id) ?? paliersTenue(0);
/** Combien de tenues entières il a sur lui. */
export const tenuesEntieres = (artisan: Artisan): number => (Object.keys(METIERS) as MetierId[]).filter(id => { const t = tenue(artisan, id); return !!t && t.aSoi.length === t.def.pieces.length; }).length;

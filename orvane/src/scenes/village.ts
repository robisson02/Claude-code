// Ce que devient un village selon la partie : tenu par une Enseigne, ou en fête une fois le pays libéré.
import type { CarteJouable } from '../types/api';
import type { Case } from '../types/commun';
import { D } from '../donnees';
import { parer } from '../monde/village';
import { jeu } from '../noyau/jeu';
import { rvb } from '../rendu/fx/heure';
import { systeme } from '../systeme';

export interface Village {
  carte: CarteJouable;
  /** Ce qui distingue une parure d'une autre : tant qu'elle ne change pas, la carte peinte reste bonne. */
  cle: string;
  /** Le pays est encore tenu : lumière terne, musique basse. */
  tenu: boolean;
  /** Le pays est libéré : guirlandes, gens dehors. */
  fete: boolean;
  maisons: ReadonlySet<string>;
}
const RIEN: ReadonlySet<string> = new Set();

/** Les maisons de cette carte : les grands décors de village du pays. */
function maisonsDe(carte: CarteJouable): ReadonlySet<string> {
  const duVillage = new Set(['maison-normande', ...D.zone(carte.zone).biome.decors.filter(d => d.usage === 'village').map(d => d.id)]);
  return new Set(carte.decors.filter(d => duVillage.has(d.id) && (d.emprise?.[0] ?? 1) > 1).map(d => d.id));
}
/** La carte telle qu'on doit la voir. Hors d'un village, ou dans un pays que personne n'a jamais pris : telle quelle. */
export function villageDe(carte: CarteJouable): Village {
  const z = D.zone(carte.zone);
  // En ville, les lieux remarquables sont des quartiers comme les autres
  const habite = carte.role === 'village' || (carte.role === 'remarquable' && z.biome.style === 'ville');
  if (!habite || !z.texteLiberee) return { carte, cle: '', tenu: false, fete: false, maisons: RIEN };
  const tenu = !jeu.compte.monde.zonesLiberees[z.id], maisons = maisonsDe(carte), nid = tenu ? null : systeme.implantation(jeu.compte)?.ferme;
  const marchands = carte.pnj.filter(p => D.existe('pnj', p.id) && D.pnj(p.id).boutique).map((p): Case => p.case), ferme = carte.pnj.find(p => p.id === nid?.pnj)?.case ?? null;
  return { carte: parer(carte, { tenu, marchands, ferme, maisons, chemin: z.biome.sols.chemin }), cle: `${tenu ? 'tenu' : 'libre'}${ferme ? `/${ferme.join()}` : ''}`, tenu, fete: !tenu, maisons };
}
/** Les couleurs des fanions : celles du pays, éclaircies, et un blanc cassé. */
export function couleursDeFete(zone: string): number[] {
  const p = D.zone(zone).biome.palette, vif = (c: string) => { const k = rvb(c), m = Math.max(...k, 0.01); return k.reduce((s, v) => (s << 8) | Math.round(Math.min(1, v / m * 0.94 + 0.04) * 255), 0); };
  return [vif(p.accent), 0xfff4dc, vif(p.dominante), 0xffd35c];
}

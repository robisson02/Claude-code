// Un village avant et après la victoire. Tant qu'une Enseigne tient le pays, ses étals sont condamnés et sa réclame s'affiche devant les maisons ;
// le pays libéré, les planches tombent. Rien ne change de place : ce sont des dessins, les cases où l'on marche restent les mêmes.
import type { CarteJouable } from '../types/api';
import type { Case } from '../types/commun';

type Decor = CarteJouable['decors'][number];
const ETAL = 'etal', FERME = 'etal-ferme', AFFICHE = 'affiche';
/** Chaque marchand tient l'étal le plus proche, s'il est à moins de tant de cases : celui-là reste ouvert. */
const A_LUI = 7;
/** Combien de panneaux, et l'écart entre deux. */
const AFFICHES = 3, ECART = 8;

export interface Parure {
  /** Le pays est encore tenu. */
  tenu: boolean;
  /** Les cases de ceux qui vendent ici : chacun garde son étal ouvert. */
  marchands: readonly Case[];
  /** Le marchand aux volets baissés, dans un pays libéré : le nid du Moineau-Prix. */
  ferme?: Case | null;
  /** Les maisons du pays, par leur nom de décor. */
  maisons: ReadonlySet<string>;
  /** La matière des chemins : on n'y plante rien. */
  chemin?: string;
}

const loin = (a: Case, b: Case): number => Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1]));
const fermer = (d: Decor): Decor => ({ ...d, id: FERME, miroir: false });   // la réclame ne se lit pas à l'envers

/** La même carte, parée. La carte d'origine reste telle quelle. */
export function parer(carte: CarteJouable, o: Parure): CarteJouable {
  const etals = carte.decors.filter(d => d.id === ETAL), sien = (c: Case): Decor | undefined => [...etals].sort((a, b) => loin(a.case, c) - loin(b.case, c))[0];
  const tenus = new Set(o.marchands.flatMap(c => { const d = sien(c); return d && loin(d.case, c) <= A_LUI ? [d] : []; })), ferme = o.ferme && sien(o.ferme);
  const fermes: readonly Decor[] = o.tenu ? etals.filter(d => !tenus.has(d)) : ferme ? [ferme] : [];
  const affiches = o.tenu ? placesDAffiche(carte, o).map((c, i): Decor => ({ id: AFFICHE, case: c, bloquant: false, echelle: 1, miroir: false, decalage: [0, 0], variante: i })) : [];
  if (!fermes.length && !affiches.length) return carte;
  return { ...carte, decors: [...carte.decors.map(d => (fermes.includes(d) ? fermer(d) : d)), ...affiches] };
}

/** Devant les maisons, bien en vue, hors du passage : les plus proches de l'arrivée d'abord. */
export function placesDAffiche(carte: CarteJouable, o: Pick<Parure, 'maisons' | 'chemin'>): Case[] {
  const { largeur: L, hauteur: H, terrain, matieres, relief, decors } = carte, plein = new Uint8Array(L * H), haut = new Uint8Array(L * H), mur = new Uint8Array(L * H);
  const noter = (t: Uint8Array, x: number, y: number) => { if (x >= 0 && y >= 0 && x < L && y < H) t[y * L + x] = 1; };
  for (const d of decors) {
    const [ex, ey] = d.emprise ?? [1, 1];
    for (let i = 0; i < ex; i++) for (let j = 0; j < ey; j++) { const x = d.case[0] - i, y = d.case[1] - j; noter(plein, x, y); if (d.bloquant) noter(haut, x, y); if (o.maisons.has(d.id)) noter(mur, x, y); }
  }
  // Ni sur quelqu'un, ni juste devant ou derrière lui ; ni sur une porte, une récolte, une arrivée
  const gens = carte.pnj.map(p => p.case), reserves: Case[] = [carte.depart, ...gens, ...carte.recoltes.map(r => r.case), ...carte.passages.flatMap(p => [p.case, p.acces]), ...carte.groupes.map(g => g.maison)], bords = carte.sorties.flatMap(s => s.cases);
  const est = (t: Uint8Array, x: number, y: number) => x >= 0 && y >= 0 && x < L && y < H && t[y * L + x] === 1;
  // Un village qui n'a pas de façade bien dégagée affiche où il peut, près de l'arrivée
  const bonnes: { c: Case; d: number }[] = [], ailleurs: typeof bonnes = [];
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < L - 1; x++) {
    if (terrain[y]![x] !== 'sol' || plein[y * L + x] || matieres[y]![x] === o.chemin || matieres[y]![x] === carte.flot) continue;
    // Une maison juste derrière, un sol de plain-pied, et rien de haut devant
    const facade = est(mur, x - 1, y) || est(mur, x, y - 1) || est(mur, x - 2, y) || est(mur, x, y - 2);
    if (est(haut, x + 1, y) || est(haut, x, y + 1) || est(haut, x + 1, y + 1) || est(haut, x + 2, y + 2)) continue;
    if ([[1, 0], [0, 1], [-1, 0], [0, -1]].some(([i, j]) => relief[y + j!]?.[x + i!] !== relief[y]![x])) continue;
    if (reserves.some(r => loin(r, [x, y]) < 2) || bords.some(r => loin(r, [x, y]) < 3) || gens.some(g => g[0] - x === g[1] - y && loin(g, [x, y]) < 4)) continue;
    (facade ? bonnes : ailleurs).push({ c: [x, y], d: Math.hypot(x - carte.depart[0], y - carte.depart[1]) });
  }
  const choix = (bonnes.length ? bonnes : ailleurs.filter(q => q.d < 14)).sort((a, b) => a.d - b.d || a.c[1] - b.c[1] || a.c[0] - b.c[0]), prises: Case[] = [];
  for (const { c } of choix) { if (prises.length >= AFFICHES) break; if (prises.every(p => loin(p, c) >= ECART)) prises.push(c); }
  return prises;
}

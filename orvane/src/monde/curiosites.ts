// Les curiosités : des expressions gourmandes prises au pied de la lettre, semées dans tout Orvane (donnees/communs/curiosites.json).
// Une ou deux par carte, et jamais la même d'une carte à celles qui la suivent en ligne droite : les chasses aux Tresses d'or s'en servent d'indices.
// On les pose sur la carte finie, bien en vue, là où elles ne gênent ni le passage, ni les départs de combat, ni ce que l'on vient toucher.
import { D, contenuCourant } from '../donnees';
import { creerAlea } from '../noyau/alea';
import { image } from '../rendu/images';
import { FINESSE_DECOR, partCachee, poserDecors } from '../rendu/pose';
import type { CarteJouable } from '../types/api';
import type { Case } from '../types/commun';
import type { CarteDef } from '../types/contenu';
import { BORDS, graphe } from './graphe';
import { aPied } from './secrets';

/** `ligne` : cartes tout droit avant de revoir la même ; `ecart` : cases entre deux curiosités d'une carte. */
export const CURIOSITES = { ligne: 4, ecart: 8 };
const NOMBRE: Record<CarteDef['role'], number> = { village: 1, sauvage: 2, 'entree-donjon': 2, remarquable: 2, ile: 2, interieur: 0, salle: 0, boss: 0 };

let pour: unknown = null;
const parCarte = new Map<string, readonly string[]>();

/** Lesquelles vont sur cette carte. Tiré une fois pour tout le monde, toujours pareil. */
export function curiositesDe(id: string): readonly string[] {
  if (contenuCourant() !== pour) { parCarte.clear(); pour = contenuCourant(); repartir(); }
  return parCarte.get(id) ?? [];
}

function repartir(): void {
  const toutes = D.tout.curiosites.map(k => k.id), alea = creerAlea('curiosites'), servies = new Map<string, number>(), { noeuds } = graphe();
  for (const [id, n] of noeuds) {
    // Au large on ne pose rien ; l'arène du concours reste nue
    const nombre = n.def.traits.includes('large') || n.def.traits.includes('arene') ? 0 : NOMBRE[n.def.role], gene = new Map<string, number>();
    const vues = (autre: string, g: number): void => { for (const k of parCarte.get(autre) ?? []) gene.set(k, (gene.get(k) ?? 0) + g); };
    for (const bord of BORDS) for (let v = n.voisines[bord], d = 1; v && v !== id && d <= CURIOSITES.ligne; v = noeuds.get(v)?.voisines[bord], d++) vues(v, 40 / d);
    for (const c of n.zone.cartes) if (c.id !== id) vues(c.id, 6);
    const notes = toutes.map(k => ({ k, note: (gene.get(k) ?? 0) + (servies.get(k) ?? 0) + alea.suivant() })).sort((a, b) => a.note - b.note).slice(0, nombre).map(x => x.k);
    for (const k of notes) servies.set(k, (servies.get(k) ?? 0) + 1);
    if (notes.length) parCarte.set(id, notes);
  }
}

const TOUR: readonly Case[] = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];

/** Pose ces curiosités sur une carte toute neuve, qu'elle complète et rend. Une carte trop encombrée en porte moins. */
export function semerCuriosites(c: CarteJouable, ids: readonly string[]): CarteJouable {
  if (!ids.length) return c;
  const alea = creerAlea(`curiosites/${c.id}`), { biome } = D.zone(c.zone), libre = aPied(c), vus = poserDecors(c), posees: Case[] = [];
  const chemin = biome.sols.chemin && biome.sols.chemin !== biome.sols.base ? biome.sols.chemin : '', relief = (x: number, y: number): number => c.relief[y]?.[x] ?? 0;
  const utiles: Case[] = [...c.pnj.map(p => p.case), ...c.recoltes.flatMap(r => [r.case, ...(r.eau ? [r.eau] : [])]), ...c.passages.flatMap(p => [p.case, p.acces]), c.depart];
  const bords = c.sorties.flatMap(s => s.cases), camps = c.departs.flatMap(d => [...d.artisans, ...d.monstres]), maisons = c.groupes.map(g => g.maison);
  const loin = (l: readonly Case[], x: number, y: number, d: number): boolean => l.every(([a, b]) => Math.abs(a - x) + Math.abs(b - y) >= d);
  // Une touffe du pays à son pied : elle a l'air d'avoir toujours été là
  const touffes = biome.decors.filter(d => !d.bloquant && (d.usage ?? 'ambiance') === 'ambiance' && d.pres !== 'eau' && (d.hauteur ?? 0.4) <= 0.7 && image(d.id));

  for (const id of ids) {
    const im = image(id), l = (im?.w ?? 200) / FINESSE_DECOR, h = (im?.h ?? 200) / FINESSE_DECOR;
    let mieux: Case | null = null, note = -Infinity;
    for (let y = 2; y < c.hauteur - 2; y++) for (let x = 2; x < c.largeur - 2; x++) {
      if (!libre([x, y]) || (c.flot && c.matieres[y]?.[x] === c.flot) || !loin(utiles, x, y, 3) || !loin(bords, x, y, 5) || !loin(camps, x, y, 2) || !loin(maisons, x, y, 3) || !loin(posees, x, y, CURIOSITES.ecart)) continue;
      // On en fait le tour à pied, sur du plat : elle ne coupe donc aucun passage
      if (!TOUR.every(([a, b]) => libre([x + a, y + b]) && relief(x + a, y + b) === relief(x, y))) continue;
      // Rien d'utile derrière elle
      if (utiles.some(([a, b]) => { const u = x - y - a + b, v = x + y - a - b; return Math.abs(u) <= 2 && v > 0 && v * 16 < h + 24; })) continue;
      // Ni derrière un four ou un engin de voyage, que la carte ne connaît pas encore comme décors
      if (c.passages.some(({ case: [a, b] }) => { const v = a + b - x - y; return Math.abs(a - b - x + y) <= 3 && v > 0 && v <= 10; })) continue;
      const cachee = partCachee(vus, c, [x, y], l, h);
      if (cachee > 0.3) continue;
      const adossee = [[-2, 0], [0, -2], [-2, -2], [-3, 0], [0, -3]].some(([a, b]) => !libre([x + a!, y + b!])) ? 1.6 : 0;
      const n = alea.suivant() * 5 + adossee - cachee * 20 - (c.matieres[y]?.[x] === chemin ? 7 : 0) - (Math.abs(x - c.largeur / 2) + Math.abs(y - c.hauteur / 2)) * 0.1;
      if (n > note) { note = n; mieux = [x, y]; }
    }
    if (!mieux) continue;
    const [x, y] = mieux;
    posees.push(mieux);
    c.terrain[y]![x] = 'plein';
    c.decors.push({ id, case: mieux, bloquant: true, echelle: 1, miroir: false, decalage: [0, 0], variante: 0 });
    if (touffes.length) for (const [a, b, dx, dy] of [[1, 0, -20, -12], [0, 1, 18, -10]] as const) {
      c.decors.push({ id: alea.choix(touffes)!.id, case: [x + a, y + b], bloquant: false, echelle: 0.7 + 0.2 * alea.suivant(), miroir: alea.chance(0.5), decalage: [dx + alea.entier(-3, 3), dy], variante: alea.entier(0, 5) });
    }
  }
  c.decors.sort((a, b) => a.case[0] + a.case[1] - b.case[0] - b.case[1] || a.case[0] - a.case[1] - b.case[0] + b.case[1]);
  return c;
}

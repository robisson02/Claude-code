// Le graphe du monde : qui touche qui. Les bords des cartes selon les blocs 3 × 3, les sorties forcées, les passages, et ce
// qu'il faut savoir d'une carte pour la dessiner. Les zones absentes du contenu ferment simplement leurs bords.
import type { Bord } from '../types/commun';
import type { CarteDef, PassageDef, ZoneDef } from '../types/contenu';
import { creerAlea } from '../noyau/alea';
import { D, contenuCourant } from '../donnees';
import { estChezSoi, passagesChezSoi } from '../donnees/chez-soi';
import type { Contexte, SortiePlan } from './generateur/contexte';

export const BORDS: readonly Bord[] = ['N', 'E', 'S', 'O'];
export const OPPOSE: Record<Bord, Bord> = { N: 'S', S: 'N', E: 'O', O: 'E' };
const PAS: Record<Bord, [number, number]> = { N: [0, -1], S: [0, 1], E: [1, 0], O: [-1, 0] };

export interface Noeud {
  def: CarteDef;
  zone: ZoneDef;
  coord: [number, number] | null;
  voisines: Partial<Record<Bord, string>>;
  passages: PassageDef[];
  pnj: string[];
}
export interface Graphe {
  noeuds: Map<string, Noeud>;
  parCoord: Map<string, string>;
  /** Ce qui cloche dans le contenu (sorties sans retour, passages vers des cartes inconnues…). */
  alertes: string[];
}

let pour: unknown = null;
let courant: Graphe | null = null;

/** Le graphe du contenu installé ; recalculé si le contenu change. */
export function graphe(): Graphe {
  const c = contenuCourant();
  if (c !== pour || !courant) { courant = construire(); pour = c; }
  return courant;
}

export function noeud(id: string): Noeud {
  const n = graphe().noeuds.get(id);
  if (!n) throw new Error(`Monde : carte « ${id} » introuvable`);
  return n;
}

/** On ne quitte pas la mer à pied : ses bords ne mènent aux autres zones que si une sortie le dit. */
const enMer = (z: ZoneDef): boolean => z.biome.style === 'abysses' || /(^|-)mer(-|$)/.test(z.id);

/** Une carte de pleine eau, que l'on traverse en barque. */
export const auLarge = (def: CarteDef): boolean => def.traits.includes('large');

function construire(): Graphe {
  const noeuds = new Map<string, Noeud>(), parCoord = new Map<string, string>(), alertes: string[] = [];
  const { cartes, zones } = contenuCourant();
  for (const { carte, zone } of cartes.values()) {
    const z = zones.get(zone);
    if (!z) { alertes.push(`carte ${carte.id} : zone « ${zone} » absente`); continue; }
    const coord: [number, number] | null = z.bloc && carte.pos ? [3 * z.bloc[0] + carte.pos[0] - 1, 3 * z.bloc[1] + carte.pos[1] - 1] : null;
    noeuds.set(carte.id, { def: carte, zone: z, coord, voisines: {}, passages: [], pnj: [] });
    if (coord) {
      const cle = `${coord[0]},${coord[1]}`, deja = parCoord.get(cle);
      if (deja) alertes.push(`${carte.id} et ${deja} ont la même place (${cle})`); else parCoord.set(cle, carte.id);
    }
  }
  const aux = (x: number, y: number) => parCoord.get(`${x},${y}`);
  const naturelle = (n: Noeud, b: Bord): string | undefined => (n.coord ? aux(n.coord[0] + PAS[b][0], n.coord[1] + PAS[b][1]) : undefined);

  // Les sorties forcées d'abord, puis la grille là où personne n'a rien dit.
  for (const [id, n] of noeuds) for (const b of BORDS) {
    const force = n.def.sorties?.[b];
    if (typeof force !== 'string') continue;
    const cible = noeuds.get(force);
    if (!cible) { alertes.push(`${id} : la sortie ${b} mène à « ${force} », inconnue`); continue; }
    n.voisines[b] = force;
    const retour = cible.def.sorties?.[OPPOSE[b]];
    if (retour === undefined && (!naturelle(cible, OPPOSE[b]) || naturelle(cible, OPPOSE[b]) === id)) cible.voisines[OPPOSE[b]] ??= id;
    else if (retour !== id) alertes.push(`${id} : la sortie ${b} mène à ${force}, qui n'y revient pas`);
  }
  for (const [id, n] of noeuds) for (const b of BORDS) {
    if (n.voisines[b] || n.def.sorties?.[b] !== undefined) continue;
    const v = naturelle(n, b), m = v ? noeuds.get(v) : undefined;
    if (!v || !m || m.def.sorties?.[OPPOSE[b]] !== undefined || (m.voisines[OPPOSE[b]] && m.voisines[OPPOSE[b]] !== id)) continue;
    if (n.zone !== m.zone && (enMer(n.zone) || enMer(m.zone))) continue;
    n.voisines[b] = v; m.voisines[OPPOSE[b]] = id;
  }

  // Les passages : déclarés, leurs retours, les fours banals et les portes de donjon.
  const ajouter = (p: PassageDef): void => {
    const n = noeuds.get(p.carte);
    if (!n) { alertes.push(`passage ${p.id} : carte « ${p.carte} » inconnue`); return; }
    if (!noeuds.has(p.vers)) { alertes.push(`passage ${p.id} : arrivée « ${p.vers} » inconnue`); return; }
    if (!n.passages.some(q => q.id === p.id)) n.passages.push(p);
  };
  const declares: PassageDef[] = [];
  for (const z of zones.values()) for (const p of z.passages ?? []) { declares.push(p); ajouter(p); }
  for (const [id, n] of noeuds) for (const p of n.def.passages ?? []) {
    const q = declares.find(x => x.id === p);
    if (!q) alertes.push(`${id} : passage « ${p} » inconnu`);
  }
  for (const p of declares) {
    if (p.sensUnique || p.moyen === 'four-banal' || p.vers === p.carte) continue;
    if (declares.some(q => q.carte === p.vers && q.vers === p.carte && q.moyen === p.moyen)) continue;
    ajouter({
      id: `${p.id}.retour`, moyen: p.moyen, carte: p.vers, vers: p.carte, texte: `Revenir : ${noeuds.get(p.carte)?.def.nom ?? 'retour'}`,
      ...(p.versCase ? { case: p.versCase } : {}), ...(p.case ? { versCase: p.case } : {})
    });
  }
  for (const [id, n] of noeuds) {
    if (n.def.role !== 'village' || n.zone.cartes.some(k => noeuds.get(k.id)?.passages.some(p => p.moyen === 'four-banal'))) continue;
    ajouter({ id: `${id}.four`, moyen: 'four-banal', carte: id, vers: id, texte: 'Le Four banal' });
  }
  // Chez soi, un four et une porte ; le four n'est à personne d'autre : il ne compte pas parmi ceux du monde
  for (const [id, n] of noeuds) if (estChezSoi(id)) n.passages.push(...passagesChezSoi(id, (n.zone.cartes.find(c => c.role === 'village') ?? n.zone.cartes[0])?.id ?? id));
  for (const d of contenuCourant().donjons.values()) {
    const premiere = d.salles[0]?.carte.id ?? d.sallesBoss.id, n = noeuds.get(d.porte.carte);
    if (!n) { alertes.push(`donjon ${d.id} : la porte est sur « ${d.porte.carte} », inconnue`); continue; }
    if (n.passages.some(p => p.vers === premiere)) continue;
    ajouter({ id: `donjon.${d.id}`, moyen: 'porte', carte: d.porte.carte, vers: premiere, texte: d.nom, sensUnique: true, ...(d.porte.case ? { case: d.porte.case } : {}) });
  }

  for (const [id, n] of noeuds) for (const p of n.def.pnj ?? []) {
    if (D.existe('pnj', p)) n.pnj.push(p); else alertes.push(`${id} : PNJ « ${p} » inconnu`);
  }
  for (const p of contenuCourant().pnj.values()) {
    const n = noeuds.get(p.carte);
    if (n && ![...noeuds.values()].some(m => m.pnj.includes(p.id))) n.pnj.push(p.id);
  }
  return { noeuds, parCoord, alertes };
}

/** La même valeur des deux côtés d'une frontière, tirée de la paire de cartes. */
function frontiere(a: string, b: string, bord: Bord, route: boolean): { centre: number; riviere: number } {
  const al = creerAlea(`frontiere/${a < b ? `${a}|${b}` : `${b}|${a}`}`);
  if (bord === 'N' || bord === 'S') {
    const centre = route ? 0 : 2 * al.entier(-3, 3);
    let riviere = al.entier(-9, 9);
    if (Math.abs(riviere - centre) < 6) riviere = centre + (centre > 0 ? -1 : 1) * al.entier(6, 8);
    return { centre, riviere };
  }
  const centre = route ? 26 : 2 * al.entier(8, 19);
  let riviere = al.entier(12, 42);
  if (Math.abs(riviere - centre) < 9) riviere = centre + (centre > 27 ? -1 : 1) * al.entier(9, 12);
  return { centre, riviere };
}

const MAISONS: Record<CarteDef['role'], number> = { village: 0, sauvage: 4, 'entree-donjon': 2, remarquable: 3, salle: 1, boss: 1, interieur: 0, ile: 0 };
const POINTS: Record<CarteDef['role'], [number, number]> = { village: [0, 2], sauvage: [5, 8], 'entree-donjon': [2, 4], remarquable: [3, 6], salle: [0, 0], boss: [0, 0], interieur: [0, 0], ile: [2, 4] };

/** Une carte où il y a toujours de l'eau : par ses traits, ou parce que c'est un pays d'eau. */
function mouillee(def: CarteDef, z: ZoneDef, ferme: boolean): boolean {
  const { style } = z.biome;
  return def.traits.some(t => t === 'lac' || t === 'quai' || t === 'plage' || t === 'large' || t.startsWith('riviere')) || ['lac', 'archipel', 'mangrove', 'marais', 'mer'].includes(style) || (ferme && (style === 'cote' || style === 'baie'));
}

/** Ce qu'un pays annonce y pousse au moins en autant d'endroits. */
const PIEDS = 3;
const semis = new WeakMap<ZoneDef, Map<string, { ressource: string; n: number }[]>>();
/**
 * Ce qui pousse sur chaque carte d'un pays. On tire au sort, carte par carte ; puis ce que le pays annonce et qui n'a pas assez levé prend la place
 * de ce qui abonde : un pays où l'on dit trouver du thym en a vraiment.
 */
function semisDe(zone: ZoneDef): Map<string, { ressource: string; n: number }[]> {
  const fait = semis.get(zone);
  if (fait) return fait;
  const metier = (r: string): string | undefined => contenuCourant().recoltes.get(r)?.metier, ailleurs = zone.cartes.some(c => mouillee(c, zone, false));
  const cartes = zone.cartes.map(def => {
    if (def.recoltes) return { def, n: new Map(def.recoltes.map(r => [r.ressource, r.n])), poids: () => 0 };
    const al = creerAlea(`${def.graine ?? def.id}/contexte`), [min, max] = POINTS[def.role], total = al.entier(min, max), n = new Map<string, number>();
    // On pêche là où il y a de l'eau
    const eau = mouillee(def, zone, BORDS.filter(b => noeud(def.id).voisines[b]).length < 4);
    const poids = (r: { ressource: string; densite: number }): number => r.densite * (metier(r.ressource) !== 'pecheur' ? (auLarge(def) ? 0 : 1) : eau ? 1.6 : ailleurs ? 0 : 0.3);
    const choix = (zone.recoltes ?? []).map(r => ({ valeur: r.ressource, poids: poids(r) }));
    for (let k = 0; k < total; k++) { const r = al.pondere(choix); if (r) n.set(r, (n.get(r) ?? 0) + 1); }
    return { def, n, poids: (r: { ressource: string; densite: number }) => (total ? poids(r) : 0) };
  });
  const compte = (r: string): number => cartes.reduce((t, c) => t + (c.n.get(r) ?? 0), 0);
  // Une carte d'eau n'a guère de place que pour quatre bancs
  const bancs = (zone.recoltes ?? []).filter(r => metier(r.ressource) === 'pecheur'), parBanc = Math.max(1, Math.floor(4 * bancs.map(r => cartes.filter(c => c.poids(r) > 0).length).reduce((a, b) => Math.max(a, b), 0) / Math.max(1, bancs.length)));
  for (const r of zone.recoltes ?? []) while (compte(r.ressource) < (bancs.includes(r) ? Math.min(PIEDS, parBanc) : PIEDS)) {
    const places = cartes.filter(c => c.poids(r) > 0).map(c => ({ c, deja: c.n.get(r.ressource) ?? 0, village: c.def.role === 'village' ? 1 : 0, trop: [...c.n.keys()].filter(q => q !== r.ressource && compte(q) > PIEDS).sort((x, y) => compte(y) - compte(x))[0] }));
    const la = places.sort((x, y) => Number(!x.trop) - Number(!y.trop) || x.deja - y.deja || x.village - y.village || compte(y.trop ?? '') - compte(x.trop ?? ''))[0];
    if (!la) break;
    if (la.trop) { const reste = la.c.n.get(la.trop)! - 1; if (reste) la.c.n.set(la.trop, reste); else la.c.n.delete(la.trop); }
    la.c.n.set(r.ressource, la.deja + 1);
  }
  const m = new Map(cartes.map(c => [c.def.id, [...c.n].map(([ressource, n]) => ({ ressource, n }))]));
  semis.set(zone, m);
  return m;
}
/** Ce qui pousse sur une carte, sans avoir à la dessiner. */
export const poussesDe = (id: string): { ressource: string; n: number }[] => { const { def, zone } = noeud(id); return semisDe(zone).get(id) ?? (def.recoltes ?? []).map(r => ({ ressource: r.ressource, n: r.n })); };

/** Tout ce que le générateur doit savoir pour composer la carte. */
export function contexteDe(id: string): Contexte {
  const n = noeud(id), { def, zone } = n;
  const sorties: SortiePlan[] = [];
  for (const b of BORDS) {
    const vers = n.voisines[b];
    if (vers) sorties.push({ bord: b, vers, ...frontiere(id, vers, b, zone.biome.style === 'route' && noeud(vers).zone.biome.style === 'route'), ...(auLarge(noeud(vers).def) ? { mer: true as const } : {}) });
  }
  const metiers = contenuCourant().recoltes;
  return {
    id, nom: def.nom, zone: zone.id, role: def.role, traits: def.traits ?? [], graine: def.graine ?? def.id, biome: zone.biome, sorties,
    pnj: n.pnj.map(p => { const q = D.pnj(p); return { id: p, role: q.role, ...(q.case ? { case: q.case } : {}), ...(q.regard ? { regard: q.regard } : {}) }; }),
    passages: n.passages.map(p => ({ passage: p, moyen: p.moyen, ...(p.case ? { case: p.case } : {}) })),
    recoltes: poussesDe(id).map(r => ({ ...r, metier: metiers.get(r.ressource)?.metier ?? null })),
    groupes: def.groupes ? def.groupes.nombre[1] : zone.biome.style === 'mer' ? 0 : MAISONS[def.role],
    decorsFixes: def.decorsFixes ?? [], decalage: [0, 0], ...(def.plan ? { plan: def.plan } : {}), ...(def.legende ? { legende: def.legende } : {})
  };
}

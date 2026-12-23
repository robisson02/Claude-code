// La grille : terrain, occupation, ligne de vue, formes de zone.
import type { Case } from '../types/commun';
import type { ZoneSort } from '../types/contenu';
import { DIRS, distance, signe } from './base';
import { etatDe } from './combattants';
import type { Acteur, Etat, Touche } from './interne';
import type { Camp, CarteCombat, EtatCombat } from './types';

export type CarteEtat = EtatCombat['carte'];
export type Terrain = 'sol' | 'plein' | 'vide';

/** Lignes : '.' sol, 'a' / 'm' sol et case de départ (jeu 0), '~' ou ' ' vide, le reste plein (legende : le nom du décor). */
export function preparerCarte(def: CarteCombat): CarteEtat {
  if (!def || !Array.isArray(def.lignes) || !def.lignes.length) throw new Error('Carte sans lignes');
  const hauteur = def.lignes.length, largeur = Math.max(...def.lignes.map(l => l.length));
  const lignes: string[] = [], decors: Record<string, string> = {}, artisans: Case[] = [], monstres: Case[] = [];
  for (let y = 0; y < hauteur; y++) {
    let ligne = '';
    for (let x = 0; x < largeur; x++) {
      const ch = def.lignes[y]!.charAt(x) || '~';
      if (ch === '.') ligne += '.';
      else if (ch === 'a') { ligne += '.'; artisans.push([x, y]); }
      else if (ch === 'm') { ligne += '.'; monstres.push([x, y]); }
      else if (ch === '~' || ch === ' ') ligne += '~';
      else { ligne += '#'; decors[x + ',' + y] = def.legende?.[ch] ?? (ch === '#' ? 'décor' : ch); }
    }
    lignes.push(ligne);
  }
  const departs = def.departs?.length
    ? def.departs.map(d => ({ artisans: d.artisans.map(c => [c[0], c[1]] as Case), monstres: d.monstres.map(c => [c[0], c[1]] as Case) }))
    : [{ artisans, monstres }];
  return { nom: def.nom || 'Carte de combat', largeur, hauteur, lignes, decors, departs };
}

export function terrainXY(carte: CarteEtat, x: number, y: number): Terrain {
  if (y < 0 || y >= carte.hauteur || x < 0 || x >= carte.largeur) return 'vide';
  const ch = carte.lignes[y]!.charCodeAt(x);
  return ch === 46 ? 'sol' : ch === 35 ? 'plein' : 'vide';
}
export function terrain(etat: { carte: CarteEtat }, c: Case): Terrain {
  if (!Number.isInteger(c?.[0]) || !Number.isInteger(c?.[1])) return 'vide';
  return terrainXY(etat.carte, c[0], c[1]);
}
/** Case de sol qu'aucune case spéciale ne barre. */
export function praticable(etat: Etat, x: number, y: number): boolean {
  if (terrainXY(etat.carte, x, y) !== 'sol') return false;
  for (const o of etat.sol) if (o.bloque) for (const k of o.cases) if (k[0] === x && k[1] === y) return false;
  return true;
}
export function casesSol(etat: { carte: CarteEtat }): Case[] {
  const out: Case[] = [];
  for (let y = 0; y < etat.carte.hauteur; y++) for (let x = 0; x < etat.carte.largeur; x++) if (terrainXY(etat.carte, x, y) === 'sol') out.push([x, y]);
  return out;
}

// ---------------------------------------------------------------------------------------------------------------------
// Occupation
// ---------------------------------------------------------------------------------------------------------------------

export const estCachePour = (c: Acteur, camp: Camp): boolean => c.camp !== camp && etatDe(c, 'derobe') !== null;

/** Qui occupe la case, Dérobés compris. */
export function occupantXY(etat: Etat, x: number, y: number): Acteur | null {
  for (const c of etat.combattants) if (c.vivant && c.case && c.case[0] === x && c.case[1] === y) return c;
  return null;
}
export const occupantReel = (etat: Etat, c: Case): Acteur | null => occupantXY(etat, c[0], c[1]);
/** Qui occupe la case, vu par un camp (sans les ennemis Dérobés). */
export function occupantVu(etat: Etat, camp: Camp, x: number, y: number): Acteur | null {
  const c = occupantXY(etat, x, y);
  return c && !estCachePour(c, camp) ? c : null;
}

// ---------------------------------------------------------------------------------------------------------------------
// Ligne de vue : supercover, symétrique. Un coin exact n'est coupé que si ses deux cases bloquent.
// ---------------------------------------------------------------------------------------------------------------------

/** 1 = plein, 0 = sol ou vide : gardé par carte, refait si un boss change le terrain. */
const murs = new WeakMap<CarteEtat, { lignes: string[]; grille: Uint8Array }>();
function grilleMurs(carte: CarteEtat): Uint8Array {
  const g = murs.get(carte);
  if (g && g.lignes.every((l, y) => l === carte.lignes[y])) return g.grille;
  const grille = new Uint8Array(carte.largeur * carte.hauteur);
  for (let y = 0; y < carte.hauteur; y++) for (let x = 0; x < carte.largeur; x++) if (carte.lignes[y]!.charCodeAt(x) === 35) grille[y * carte.largeur + x] = 1;
  murs.set(carte, { lignes: carte.lignes.slice(), grille });
  return grille;
}
/** Remplit `grille` avec ce qui coupe la vue : décors pleins et combattants visibles, sauf `ignorer`. */
export function grilleVue(etat: Etat, grille: Uint8Array | null, ignorer?: string): Uint8Array {
  const { largeur, hauteur } = etat.carte, n = largeur * hauteur, base = grilleMurs(etat.carte);
  const g = grille && grille.length === n ? grille : new Uint8Array(n);
  g.set(base);
  for (const c of etat.combattants) {
    if (c.vivant && c.case && c.id !== ignorer && !etatDe(c, 'derobe') && terrainXY(etat.carte, c.case[0], c.case[1]) === 'sol') g[c.case[1] * largeur + c.case[0]] = 1;
  }
  return g;
}
/** Vue libre entre deux cases sur une grille préparée par grilleVue : aucune allocation. */
export function vueLibre(g: Uint8Array, largeur: number, hauteur: number, ax: number, ay: number, bx: number, by: number): boolean {
  const nx = Math.abs(bx - ax), ny = Math.abs(by - ay), sx = bx > ax ? 1 : -1, sy = by > ay ? 1 : -1;
  const bloque = (x: number, y: number) => x >= 0 && y >= 0 && x < largeur && y < hauteur && g[y * largeur + x] === 1;
  let x = ax, y = ay, ix = 0, iy = 0;
  while (ix < nx || iy < ny) {
    const dec = (1 + 2 * ix) * ny - (1 + 2 * iy) * nx;
    if (dec === 0) {
      if (bloque(x + sx, y) && bloque(x, y + sy)) return false;
      x += sx; y += sy; ix++; iy++;
    } else if (dec < 0) { x += sx; ix++; } else { y += sy; iy++; }
    if ((x !== bx || y !== by) && bloque(x, y)) return false;
  }
  return true;
}
let tampon: Uint8Array | null = null;
export function ligneDeVue(etat: Etat, a: Case, b: Case, ignorer?: string): boolean {
  tampon = grilleVue(etat, tampon, ignorer);
  return vueLibre(tampon, etat.carte.largeur, etat.carte.hauteur, a[0], a[1], b[0], b[1]);
}

// ---------------------------------------------------------------------------------------------------------------------
// Zones
// ---------------------------------------------------------------------------------------------------------------------

/** Direction principale, en diagonale à égalité parfaite ; null si les cases sont les mêmes. */
export function axe(de: Case, vers: Case): Case | null {
  const dx = vers[0] - de[0], dy = vers[1] - de[1];
  if (!dx && !dy) return null;
  if (Math.abs(dx) > Math.abs(dy)) return [signe(dx), 0];
  if (Math.abs(dy) > Math.abs(dx)) return [0, signe(dy)];
  return [signe(dx), signe(dy)];
}
/** L'une des quatre directions de la grille (à égalité : x). */
export function axe4(de: Case, vers: Case): Case | null {
  const dx = vers[0] - de[0], dy = vers[1] - de[1];
  if (!dx && !dy) return null;
  return Math.abs(dx) >= Math.abs(dy) ? [signe(dx), 0] : [0, signe(dy)];
}

export function normaliserZone(z?: Partial<ZoneSort> | null): Required<ZoneSort> {
  const n = { forme: 'case' as ZoneSort['forme'], taille: 0, tailleMin: 0, baisse: true, ...(z ?? {}) };
  if (n.forme === 'case') n.taille = 0;
  return n;
}

/** Cases de sol d'une zone, dans un ordre fixe. La zone s'oriente de l'origine vers le centre. */
export function casesZone(etat: { carte: CarteEtat }, zone: Partial<ZoneSort> | null, origine: Case, centre: Case, orientation?: Case): { case: Case; dist: number }[] {
  const z = normaliserZone(zone), n = z.taille || 0, m = z.tailleMin || 0, out: { case: Case; dist: number }[] = [];
  const carte = etat.carte, vus = new Set<number>();
  const a = axe(origine, centre) ?? orientation ?? [1, 0], p: Case = [-a[1], a[0]], cx = centre[0], cy = centre[1];
  const ajouter = (x: number, y: number) => {
    if (terrainXY(carte, x, y) !== 'sol') return;
    const k = y * carte.largeur + x;
    if (vus.has(k)) return;
    vus.add(k);
    out.push({ case: [x, y], dist: Math.abs(x - cx) + Math.abs(y - cy) });
  };
  switch (z.forme) {
    case 'croix':
      for (let k = m; k <= n; k++) { if (k === 0) ajouter(cx, cy); else for (const d of DIRS) ajouter(cx + d[0] * k, cy + d[1] * k); }
      break;
    case 'rond': case 'anneau':
      for (let dx = -n; dx <= n; dx++) for (let dy = -n; dy <= n; dy++) {
        const d = Math.abs(dx) + Math.abs(dy);
        if (d > n || (z.forme === 'anneau' ? d !== n : d < m)) continue;
        ajouter(cx + dx, cy + dy);
      }
      break;
    case 'demi-rond':
      // Rangées de 2n + 1, 2n − 1… cases qui se resserrent derrière la case visée : 4 / 9 / 16 cases, en ligne comme en diagonale.
      for (let k = 0; k <= n; k++) for (let j = -(n - k); j <= n - k; j++) if (k + Math.abs(j) >= m) ajouter(cx + a[0] * k + p[0] * j, cy + a[1] * k + p[1] * j);
      break;
    case 'ligne':
      for (let k = m; k <= n; k++) ajouter(cx + a[0] * k, cy + a[1] * k);
      break;
    case 'travers':
      for (let j = -n; j <= n; j++) if (Math.abs(j) >= m) ajouter(cx + p[0] * j, cy + p[1] * j);
      break;
    case 'cone':
      for (let k = m; k <= n; k++) for (let j = -k; j <= k; j++) ajouter(cx + a[0] * k + p[0] * j, cy + a[1] * k + p[1] * j);
      break;
    case 'carre':
      for (let dx = -n; dx <= n; dx++) for (let dy = -n; dy <= n; dy++) if (Math.max(Math.abs(dx), Math.abs(dy)) >= m) ajouter(cx + dx, cy + dy);
      break;
    case 'terrain':
      for (let y = 0; y < carte.hauteur; y++) for (let x = 0; x < carte.largeur; x++) ajouter(x, y);
      break;
    default:
      ajouter(cx, cy);
  }
  return out;
}

/** Une zone de dégâts ne touche jamais les siens ; une zone de soutien ne touche que les siens, sans les Ustensiles. */
export function filtreTouche(lanceur: Acteur, o: Acteur, touche: 'ennemis' | 'allies' | null): boolean {
  if (touche === 'allies') return o.camp === lanceur.camp && o.genre !== 'ustensile';
  return o.camp !== lanceur.camp;
}
/** Combattants touchés par une zone, du plus proche au plus éloigné du centre. */
export function ciblesTouchees(etat: Etat, lanceur: Acteur, zone: Partial<ZoneSort> | null, touche: 'ennemis' | 'allies' | null, origine: Case, centre: Case): Touche[] {
  const out: Touche[] = [];
  for (const z of casesZone(etat, zone, origine, centre, lanceur.orientation)) {
    const o = occupantReel(etat, z.case);
    if (o && filtreTouche(lanceur, o, touche)) out.push({ c: o, d: z.dist, case: [z.case[0], z.case[1]] });
  }
  return out.sort((x, y) => x.d - y.d);
}

/** L'ennemi visible le plus proche, ou null. */
export function plusProche(etat: Etat, camp: Camp, depuis: Case | null, rayon: number, exclus?: ReadonlySet<string>): Acteur | null {
  if (!depuis) return null;
  let best: Acteur | null = null, bd = Infinity;
  for (const k of etat.combattants) {
    if (!k.vivant || !k.case || k.camp === camp || k.genre === 'ustensile' || exclus?.has(k.id) || etatDe(k, 'derobe')) continue;
    const d = distance(depuis, k.case);
    if (d <= rayon && d < bd) { bd = d; best = k; }
  }
  return best;
}
/** Le lanceur est dans le dos de la cible : dans le quart arrière de son orientation. */
export function dansLeDos(caseLanceur: Case, cible: { case: Case | null; orientation: Case }): boolean {
  if (!cible.case) return false;
  const vx = caseLanceur[0] - cible.case[0], vy = caseLanceur[1] - cible.case[1], f = cible.orientation;
  const avant = vx * f[0] + vy * f[1], cote = Math.abs(vx * f[1] - vy * f[0]);
  return avant < 0 && -avant >= cote;
}
/** Ennemi visible au contact d'une case (les Ustensiles ne comptent pas). */
export function auContactEnnemi(etat: Etat, c: Acteur): boolean {
  if (!c.case) return false;
  for (const d of DIRS) {
    const o = occupantVu(etat, c.camp, c.case[0] + d[0], c.case[1] + d[1]);
    if (o && o.camp !== c.camp && o.genre !== 'ustensile') return true;
  }
  return false;
}

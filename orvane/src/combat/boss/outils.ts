// La boîte à outils des mécaniques de boss : ce que presque tous les modules ont à faire. Mode d'emploi : GUIDE.md.
// Chaque fonction prend le contexte reçu du moteur. Dans un contexte muet (aperçus, calculs de l'IA), celles qui agissent ne font rien.
import type { Case } from '../../types/commun';
import type { CaracBonus, EtatId } from '../../types/contenu';
import { arrondi, borne, cle, copie, copieCase, DIRS, distance, meme, signe } from '../base';
import { orienter, trouver } from '../combattants';
import { entrerDansLaFrise } from '../commis';
import { donnerBouclier } from '../degats';
import { donnerBonus } from '../etats';
import { terrainXY } from '../grille';
import { E, type Acteur, type Masque } from '../interne';
import type { AnnonceBoss, Camp, Combattant, ContexteBoss } from '../types';
import { lier } from './contexte';

/** Le combattant interne, ou null si le contexte est muet ou s'il n'est plus debout. */
function agirSur(ctx: ContexteBoss, id: string): Acteur | null {
  const etat = E(ctx.etat);
  if (lier(etat).muet === ctx) return null;
  const c = trouver(etat, id);
  return c?.vivant ? c : null;
}

// ---------------------------------------------------------------------------------------------------------------------
// Mémoire et défis
// ---------------------------------------------------------------------------------------------------------------------

/** La mémoire du module, typée ; `depart` complète ce qui manque (à la préparation). Du JSON seulement : ni Map, ni fonction. */
export function memoireDe<M extends object>(ctx: ContexteBoss, depart: M): M {
  const m = ctx.memoire;
  for (const [k, v] of Object.entries(depart)) if (!(k in m)) m[k] = copie(v);
  return m as M;
}
/**
 * Note un défi de donjon (condition `{ type: 'mecanique', cle }`) : le système lit la valeur à la victoire. Un défi « sans… » se
 * note réussi à la préparation, puis raté dès que la règle est enfreinte.
 */
export function defi(ctx: ContexteBoss, cle: string, reussi: boolean): void {
  const m = ctx.memoire as { defis?: Record<string, boolean> };
  (m.defis ??= {})[cle] = reussi;
}

// ---------------------------------------------------------------------------------------------------------------------
// Qui
// ---------------------------------------------------------------------------------------------------------------------

/** Le combattant de cet id s'il est debout, sinon null. */
export function debout(ctx: ContexteBoss, id: string | null | undefined): Combattant | null {
  const c = id ? ctx.etat.combattants.find(k => k.id === id) : undefined;
  return c?.vivant ? c : null;
}
/** Porte-t-il un de ces états ? */
export const aEtat = (c: Combattant, ...noms: EtatId[]): boolean => c.etats.some(e => noms.includes(e.etat));
/** Les artisans debout, sans leurs Commis. */
export const artisans = (ctx: ContexteBoss): Combattant[] => ctx.vivants('artisans').filter(c => c.genre === 'artisan');
/** La valeur prévue pour cette brigade, de 1 à 4 artisans au départ (ceux qui sont tombés comptent). */
export function parBrigade<T>(ctx: ContexteBoss, valeurs: readonly [T, T, T, T]): T {
  const n = ctx.etat.combattants.reduce((t, c) => t + (c.genre === 'artisan' ? 1 : 0), 0);
  return valeurs[borne(n, 1, 4) - 1]!;
}
/** Le plus proche (ou le plus loin) d'une case ; à égalité, le premier de la liste. */
export function plusProche(liste: readonly Combattant[], de: Case, loin = false): Combattant | null {
  let mieux: Combattant | null = null, d = 0;
  for (const c of liste) {
    if (!c.case) continue;
    const k = distance(de, c.case);
    if (!mieux || (loin ? k > d : k < d)) { mieux = c; d = k; }
  }
  return mieux;
}
/** Ce qu'il lui reste de Victuailles, de 0 à 1 (l'Entame compte comme perdue). */
export const part = (c: Combattant): number => c.victuailles / c.victuaillesMax;
/** `pct` % de ses Victuailles de départ, arrondis. */
export const pourcent = (c: Combattant, pct: number): number => Math.max(1, arrondi(c.victuaillesMax * pct / 100));

// ---------------------------------------------------------------------------------------------------------------------
// Où
// ---------------------------------------------------------------------------------------------------------------------

/** Les 4 cases voisines, dans la carte ou non. */
export const voisines = (c: Case): Case[] => DIRS.map(d => [c[0] + d[0], c[1] + d[1]] as Case);
export const contient = (cases: readonly Case[], c: Case | null): boolean => cases.some(k => meme(k, c));
/** Quel côté de la cible est touché depuis cette case (même règle que « dans le dos »). */
export function cote(de: Case, cible: Combattant): 'face' | 'dos' | 'flanc' {
  if (!cible.case) return 'flanc';
  const vx = de[0] - cible.case[0], vy = de[1] - cible.case[1], f = cible.orientation, avant = vx * f[0] + vy * f[1], travers = Math.abs(vx * f[1] - vy * f[0]);
  return avant > 0 && avant >= travers ? 'face' : avant < 0 && -avant >= travers ? 'dos' : 'flanc';
}
/** La direction (une des quatre) qui mène de l'une à l'autre. */
export function dirVers(de: Case, vers: Case): Case {
  const dx = vers[0] - de[0], dy = vers[1] - de[1];
  return Math.abs(dx) >= Math.abs(dy) ? [signe(dx) || 1, 0] : [0, signe(dy)];
}
/** Les cases de sol en ligne droite, jusqu'au premier mur ou au vide (les combattants n'arrêtent pas la ligne). */
export function ligne(ctx: ContexteBoss, de: Case, dir: Case, longueur: number): Case[] {
  const out: Case[] = [];
  for (let i = 1; i <= longueur; i++) {
    const c: Case = [de[0] + dir[0] * i, de[1] + dir[1] * i];
    if (terrainXY(ctx.etat.carte, c[0], c[1]) !== 'sol') break;
    out.push(c);
  }
  return out;
}
/** Les cases à `rayon` cases au plus qui passent le tri (par défaut : libres), de la plus proche à la plus lointaine. */
export function autour(ctx: ContexteBoss, centre: Case, rayon: number, garder: (c: Case) => boolean = ctx.libre): Case[] {
  const out: Case[] = [];
  for (let r = 0; r <= rayon; r++) for (let dx = -r; dx <= r; dx++) {
    const reste = r - Math.abs(dx);
    for (const dy of reste ? [-reste, reste] : [0]) { const c: Case = [centre[0] + dx, centre[1] + dy]; if (garder(c)) out.push(c); }
  }
  return out;
}
/** `n` cases de la liste écartées d'au moins `ecart` (moins s'il le faut) : la liste donne la préférence. */
export function espacer(cases: readonly Case[], n: number, ecart: number): Case[] {
  for (let e = ecart; ; e--) {
    const out: Case[] = [];
    for (const c of cases) { if (out.length === n) break; if (out.every(k => distance(k, c) >= Math.max(1, e))) out.push(copieCase(c)); }
    if (out.length === n || e <= 1) return out;
  }
}
/** Pas à faire depuis `de` jusqu'à chaque case (Infinity : pas de chemin). On traverse les combattants, pas les murs. */
export function marche(ctx: ContexteBoss, de: Case): (c: Case) => number {
  const { largeur: L, hauteur: H } = ctx.etat.carte, d = new Int16Array(L * H).fill(-1), file = [de[1] * L + de[0]];
  d[file[0]!] = 0;
  for (let i = 0; i < file.length; i++) {
    const k = file[i]!, x = k % L, y = (k - x) / L;
    for (const [dx, dy] of DIRS as Case[]) {
      const nx = x + dx, ny = y + dy, j = ny * L + nx;
      if (nx < 0 || ny < 0 || nx >= L || ny >= H || d[j] !== -1 || terrainXY(ctx.etat.carte, nx, ny) !== 'sol') continue;
      d[j] = d[k]! + 1;
      file.push(j);
    }
  }
  return c => { const n = c[0] < 0 || c[1] < 0 || c[0] >= L || c[1] >= H ? -1 : d[c[1] * L + c[0]]!; return n < 0 ? Infinity : n; };
}
/**
 * Le chemin (à donner à `actions.deplacer`) vers la case la mieux notée parmi celles qu'il atteint en `pas` Pas ; à égalité, la plus
 * proche. La case où il se tient compte aussi : [] veut dire « il reste là ». Une note de -Infinity refuse la case.
 */
export function meilleurChemin(ctx: ContexteBoss, id: string, pas: number, note: (c: Case) => number): Case[] {
  const c = debout(ctx, id);
  if (!c?.case) return [];
  const depart = copieCase(c.case), vus = new Map<string, Case | null>([[cle(depart), null]]);
  let mieux = depart, valeur = note(depart), front: Case[] = [depart];
  for (let n = 0; n < pas && front.length; n++) {
    const suite: Case[] = [];
    for (const f of front) for (const v of voisines(f)) {
      if (vus.has(cle(v)) || !ctx.libre(v)) continue;
      vus.set(cle(v), f);
      suite.push(v);
      const x = note(v);
      if (x > valeur) { valeur = x; mieux = v; }
    }
    front = suite;
  }
  const chemin: Case[] = [];
  for (let k: Case | null = mieux; k && !meme(k, depart); k = vus.get(cle(k)) ?? null) chemin.unshift(k);
  return chemin;
}
/** S'approcher d'une case, murs contournés ; s'éloigner de plusieurs. */
export function approcher(ctx: ContexteBoss, id: string, vers: Case, pas: number): void {
  const d = marche(ctx, vers);
  ctx.actions.deplacer(id, meilleurChemin(ctx, id, pas, c => -d(c)));
}
export function fuir(ctx: ContexteBoss, id: string, dangers: readonly Case[], pas: number, garder: (c: Case) => boolean = () => true): void {
  ctx.actions.deplacer(id, meilleurChemin(ctx, id, pas, c => (garder(c) ? dangers.reduce((m, k) => Math.min(m, distance(k, c)), 99) : -Infinity)));
}

// ---------------------------------------------------------------------------------------------------------------------
// Quand
// ---------------------------------------------------------------------------------------------------------------------

/**
 * L'annonce qui arrive à échéance à cette manche, ou null. À lire dans `debutManche` (elle est alors retirée) : ce qui est annoncé avec
 * `dansTours: 1` laisse à chacun un tour entier pour réagir.
 */
export function annonceDue(ctx: ContexteBoss, id: string): AnnonceBoss | null {
  const a = ctx.etat.boss!.annonces.find(x => x.id === id && x.tour <= ctx.etat.manche) ?? null;
  if (a) retirerAnnonce(ctx, id);
  return a;
}
export function retirerAnnonce(ctx: ContexteBoss, id: string): void {
  const b = ctx.etat.boss!;
  if (agirSur(ctx, b.boss)) b.annonces = b.annonces.filter(a => a.id !== id);
}
/** Combien de ces paliers (parts de Victuailles, du plus haut au plus bas : [0.75, 0.5, 0.25]) ont été passés. */
export const paliersPasses = (c: Combattant, paliers: readonly number[]): number => paliers.reduce((n, p) => n + (part(c) <= p ? 1 : 0), 0);

// ---------------------------------------------------------------------------------------------------------------------
// Montrer, cacher, régler
// ---------------------------------------------------------------------------------------------------------------------

/**
 * L'autre camp voit ce combattant comme s'il était `modele` (nom, fiche, dessin, Victuailles, sorts…), avec les changements de `plus`.
 * Ses états et ses bonus restent visibles. L'écran affiche combat.vuePour, jamais l'état brut.
 */
export function deguiser(ctx: ContexteBoss, id: string, modele: Combattant, plus: Masque = {}): void {
  const c = agirSur(ctx, id);
  if (!c) return;
  const { nom, genre, niveau, classe, monstre, maitre, victuailles, victuaillesMax, entame, cm, pas, cmBase, pasBase, carac, affinites, conservation, sorts,
    objets, relances, controle, comportement, boss, dessin, taille } = modele;
  c.interne.masque = copie({
    nom, genre, niveau, classe, monstre, maitre, victuailles, victuaillesMax, entame, cm, pas, cmBase, pasBase, carac, affinites, conservation, sorts,
    objets, relances, controle, comportement, boss, dessin, taille, ...plus
  });
}
/** Le masque tombe ; l'événement « apparition » dit à l'écran de le redessiner. */
export function demasquer(ctx: ContexteBoss, id: string): void {
  const c = agirSur(ctx, id);
  if (!c?.interne.masque) return;
  c.interne.masque = null;
  if (c.case) lier(E(ctx.etat)).ev.push({ type: 'apparition', id, case: copieCase(c.case) });
}
/** Ce que vaut un coup sur lui pour les artisans joués par l'ordinateur : 1 normal, 0 sans intérêt, négatif à éviter, 2 à viser d'abord. */
export function interet(ctx: ContexteBoss, id: string, valeur: number): void {
  const c = agirSur(ctx, id);
  if (c) c.interne.interet = valeur;
}
/** Il ne joue plus : son tour est sauté et il quitte la frise (figurants, décors vivants). */
export function horsJeu(ctx: ContexteBoss, id: string): void {
  const c = agirSur(ctx, id), e = ctx.etat;
  if (!c) return;
  c.interne.joue = false;
  const i = e.frise.indexOf(id);
  if (i < 0 || i === e.indexActif) return;
  e.frise.splice(i, 1);
  if (i < e.indexActif) e.indexActif--;
}
/** Il (re)joue, juste après `apres` ; sans lui, après celui dont c'est le tour. */
export function enJeu(ctx: ContexteBoss, id: string, apres?: string): void {
  const c = agirSur(ctx, id), e = E(ctx.etat);
  if (!c) return;
  c.interne.joue = true;
  if (e.phase !== 'combat' || e.frise.includes(id)) return;
  if (!apres && e.indexActif < 0) e.frise.unshift(id);
  else entrerDansLaFrise(e, c, apres ?? e.frise[e.indexActif] ?? null);
}
export function bonus(ctx: ContexteBoss, cible: string, carac: CaracBonus, valeur: number, tours: number): void {
  const c = agirSur(ctx, cible), e = E(ctx.etat);
  if (c) donnerBonus(e, e.boss!.boss, c, carac, Math.round(valeur), Math.max(0, Math.round(tours)), lier(e).ev);
}
export function bouclier(ctx: ContexteBoss, cible: string, valeur: number, tours: number): void {
  const c = agirSur(ctx, cible), e = E(ctx.etat);
  if (c) donnerBouclier(c, arrondi(valeur), Math.max(0, Math.round(tours)), e.boss!.boss, 'boss', 0, lier(e).ev);
}
/** Le tourne vers une case. */
export function regarder(ctx: ContexteBoss, id: string, vers: Case): void {
  const c = agirSur(ctx, id);
  if (c) orienter(c, vers);
}
/** Frappe tous ceux du camp visé qui se tiennent sur ces cases ; renvoie qui a été visé. `puissance` : multiple du coup de référence du boss. */
export function frapperCases(ctx: ContexteBoss, cases: readonly Case[], puissance: number, element: 'F' | 'E' | 'T' | 'S' | 'C', o: { camp?: Camp; raison?: string } = {}): Combattant[] {
  const vises = ctx.vivants(o.camp ?? 'artisans').filter(c => contient(cases, c.case));
  for (const c of vises) ctx.actions.degats(c.id, puissance, element, { puissance: true, ...(o.raison ? { raison: o.raison } : {}) });
  return vises;
}

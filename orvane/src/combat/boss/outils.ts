// La boîte à outils des mécaniques de boss : ce que presque tous les modules ont à faire. Mode d'emploi : GUIDE.md.
// Chaque fonction prend le contexte reçu du moteur. Dans un contexte muet (aperçus, calculs de l'IA), celles qui agissent ne font rien.
import type { Case, Element } from '../../types/commun';
import type { Brique, CaracBonus, EtatId, SortDef } from '../../types/contenu';
import { arrondi, borne, cle, copie, copieCase, DIRS, distance, meme, signe, typo } from '../base';
import { orienter, trouver } from '../combattants';
import { entrerDansLaFrise } from '../commis';
import { donnerBouclier } from '../degats';
import { entreeCase } from '../deplacement';
import { dissiper, donnerBonus } from '../etats';
import { terrainXY } from '../grille';
import { E, type Acteur, type Masque } from '../interne';
import { executerSort, raisonLancer, raisonSort } from '../lancer';
import { preparerSort } from '../monstres';
import { retirerObjet } from '../poses';
import type { AnnonceBoss, Attendu, Camp, Combattant, ContexteBoss } from '../types';
import { lier } from './contexte';
import { apresDeplacement } from './crochets';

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
/** Ce que vaut un coup normal du boss, en Victuailles : l'échelle des boucliers et de ce qui s'écrit sans `puissance`. */
export const coupDuBoss = (ctx: ContexteBoss): number => trouver(E(ctx.etat), ctx.etat.boss!.boss)?.interne.reference?.degats ?? 1;
/** `pct` % de ses Victuailles de départ, arrondis. */
export const pourcent = (c: Combattant, pct: number): number => Math.max(1, arrondi(c.victuaillesMax * pct / 100));

// ---------------------------------------------------------------------------------------------------------------------
// Où
// ---------------------------------------------------------------------------------------------------------------------

/** Les 4 cases voisines, dans la carte ou non. */
export const voisines = (c: Case): Case[] => DIRS.map(d => [c[0] + d[0], c[1] + d[1]] as Case);
/** 'sol', 'plein' (mur) ou 'vide' (trou, eau, hors de la carte). */
export const terrainEn = (ctx: ContexteBoss, c: Case): 'sol' | 'plein' | 'vide' => terrainXY(ctx.etat.carte, c[0], c[1]);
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
/** Le milieu du chemin entre le boss et les départs de la brigade : ce qu'on y pose est à portée de tous, dès la Mise en place. */
export function milieu(ctx: ContexteBoss): Case {
  const b = ctx.boss.case!, d = ctx.etat.carte.departs[ctx.etat.depart]!.artisans, n = d.length || 1;
  const entre = (i: 0 | 1) => Math.round((b[i] + (d.length ? d.reduce((s, c) => s + c[i], 0) / n : b[i])) / 2);
  return [entre(0), entre(1)];
}
/** `n` cases de la liste écartées d'au moins `ecart` (moins s'il le faut) : la liste donne la préférence. */
export function espacer(cases: readonly Case[], n: number, ecart: number): Case[] {
  for (let e = ecart; ; e--) {
    const out: Case[] = [];
    for (const c of cases) { if (out.length === n) break; if (out.every(k => distance(k, c) >= Math.max(1, e))) out.push(copieCase(c)); }
    if (out.length === n || e <= 1) return out;
  }
}
/** Pas à faire depuis `de` jusqu'à chaque case (Infinity : pas de chemin). On traverse les combattants, pas les murs, ni ce que `passe` refuse. */
export function marche(ctx: ContexteBoss, de: Case, passe: (c: Case) => boolean = () => true): (c: Case) => number {
  const { largeur: L, hauteur: H } = ctx.etat.carte, d = new Int16Array(L * H).fill(-1), file = [de[1] * L + de[0]];
  d[file[0]!] = 0;
  for (let i = 0; i < file.length; i++) {
    const k = file[i]!, x = k % L, y = (k - x) / L;
    for (const [dx, dy] of DIRS as Case[]) {
      const nx = x + dx, ny = y + dy, j = ny * L + nx;
      if (nx < 0 || ny < 0 || nx >= L || ny >= H || d[j] !== -1 || terrainXY(ctx.etat.carte, nx, ny) !== 'sol' || !passe([nx, ny])) continue;
      d[j] = d[k]! + 1;
      file.push(j);
    }
  }
  return c => { const n = c[0] < 0 || c[1] < 0 || c[0] >= L || c[1] >= H ? -1 : d[c[1] * L + c[0]]!; return n < 0 ? Infinity : n; };
}
/**
 * Le chemin (à donner à `actions.deplacer`) vers la case la mieux notée parmi celles qu'il atteint en `pas` Pas ; à égalité, la plus
 * proche. La case où il se tient compte aussi : [] veut dire « il reste là ». Une note de -Infinity refuse la case, `passe` le chemin.
 */
export function meilleurChemin(ctx: ContexteBoss, id: string, pas: number, note: (c: Case) => number, passe: (c: Case) => boolean = () => true): Case[] {
  const c = debout(ctx, id);
  if (!c?.case) return [];
  const depart = copieCase(c.case), vus = new Map<string, Case | null>([[cle(depart), null]]);
  let mieux = depart, valeur = note(depart), front: Case[] = [depart];
  for (let n = 0; n < pas && front.length; n++) {
    const suite: Case[] = [];
    for (const f of front) for (const v of voisines(f)) {
      if (vus.has(cle(v)) || !ctx.libre(v) || !passe(v)) continue;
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

/** Deux combattants échangent leurs places ; chacun arrive vraiment sur sa nouvelle case (nappes, pièges, crochets). */
export function echanger(ctx: ContexteBoss, id: string, avec: string): void {
  const a = agirSur(ctx, id), b = agirSur(ctx, avec), e = E(ctx.etat);
  if (!a?.case || !b?.case || a === b) return;
  const { ev } = lier(e), de = copieCase(a.case), vers = copieCase(b.case);
  a.case = copieCase(vers);
  b.case = copieCase(de);
  ev.push({ type: 'echange', id: a.id, avec: b.id, de, vers });
  for (const c of [a, b]) { entreeCase(e, c, ev); apresDeplacement(e, c, ev); }
}

// ---------------------------------------------------------------------------------------------------------------------
// Le terrain qui change
// ---------------------------------------------------------------------------------------------------------------------

const TOUR: Case[] = [[0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1]];
/** Sans cette case, ses voisines restent-elles reliées entre elles ? */
function seRetire(ctx: ContexteBoss, c: Case): boolean {
  const sol = TOUR.map(d => terrainEn(ctx, [c[0] + d[0], c[1] + d[1]]) === 'sol'), debut = sol.indexOf(false);
  if (debut < 0) return true;
  let groupes = 0, utile = false;
  for (let i = 1; i <= 8; i++) { const k = (debut + i) % 8; if (sol[k]) utile ||= k % 2 === 0; else { if (utile) groupes++; utile = false; } }
  return groupes <= 1;
}
/**
 * L'eau couvre ces cases (elles deviennent « vide »). Qui s'y tient regagne la case sèche la plus proche et prend `puissance`. Une case
 * dont dépend le passage reste au sec : la salle n'est jamais coupée en deux. Renvoie les cases couvertes, à garder pour `assecher`.
 */
export function noyer(ctx: ContexteBoss, cases: readonly Case[], o: { puissance?: number; raison?: string } = {}): Case[] {
  const faites: Case[] = [], secs = new Set<string>();
  if (!agirSur(ctx, ctx.boss.id)) return faites;
  let reste = cases.filter(c => terrainEn(ctx, c) === 'sol'), avant = -1;
  for (const c of reste) secs.add(cle(c));
  while (reste.length !== avant) {
    avant = reste.length;
    reste = reste.filter(c => {
      if (!seRetire(ctx, c)) return true;
      const k = ctx.etat.combattants.find(x => x.vivant && meme(x.case, c));
      if (k) {
        const abri = autour(ctx, c, 8, v => ctx.libre(v) && !secs.has(cle(v)))[0];
        if (!abri) return true;
        ctx.actions.teleporter(k.id, abri);
        if (o.puissance && k.camp === 'artisans') ctx.actions.degats(k.id, o.puissance, 'E', { puissance: true, ...(o.raison ? { raison: o.raison } : {}) });
        if (k.vivant && meme(k.case, c)) return true;
      }
      ctx.actions.terrain(c, 'vide');
      faites.push(copieCase(c));
      return false;
    });
  }
  return faites;
}
export function assecher(ctx: ContexteBoss, cases: readonly Case[]): void {
  for (const c of cases) if (terrainEn(ctx, c) === 'vide') ctx.actions.terrain(c, 'sol');
}

// ---------------------------------------------------------------------------------------------------------------------
// Quand
// ---------------------------------------------------------------------------------------------------------------------

/**
 * L'annonce qui arrive à échéance à cette manche, ou null. À lire dans `debutManche` (elle est alors retirée) : ce qui est annoncé avec
 * `dansTours: 1` laisse à chacun un tour entier pour réagir.
 */
/** Pour `demain` : cette case, si elle est connue. */
export const attendu = (c: Case | null | undefined, sens?: Case): Attendu | null => (c ? { case: c, sens } : null);
/** Les cases d'une annonce encore à l'écran, ou rien. */
export const casesAnnoncees = (ctx: ContexteBoss, id: string): readonly Case[] => ctx.etat.boss!.annonces.find(a => a.id === id)?.cases ?? [];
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
// Changer un combattant
// ---------------------------------------------------------------------------------------------------------------------

/** Lui apprend un sort (ou remplace celui du même id). Écrit en `puissance`, il prend l'échelle de celui qui l'apprend, ou du boss. */
export function donnerSort(ctx: ContexteBoss, id: string, sort: SortDef): void {
  const c = agirSur(ctx, id), ref = c?.interne.reference ?? trouver(E(ctx.etat), ctx.etat.boss!.boss)?.interne.reference;
  if (!c || !ref) return;
  const s = preparerSort(sort, ref);
  c.sorts = [...c.sorts.filter(x => x.id !== s.id), s];
}
export function retirerSort(ctx: ContexteBoss, id: string, sortId: string): void {
  const c = agirSur(ctx, id);
  if (c) c.sorts = c.sorts.filter(s => s.id !== sortId);
}
/** Il lance un de ses sorts sur cette case, aux règles ordinaires (CM, Rayon, vue, relance). Faux : impossible, rien n'est fait. */
export function lancerSort(ctx: ContexteBoss, id: string, sortId: string, vers: Case): boolean {
  const etat = E(ctx.etat), c = agirSur(ctx, id), sort = c?.sorts.find(s => s.id === sortId);
  if (!c?.case || !sort || raisonLancer(etat, c, sort, vers)) return false;
  executerSort(etat, c, sort, copieCase(vers), lier(etat).ev);
  return true;
}
/** Un sort de cet élément, ou dont un effet en est. */
export const estDe = (sort: SortDef, element: Element): boolean => sort.element === element || sort.effets.some(b => b.element === element);
/** Un sort qui blesse l'ennemi avec cet élément. */
export const blesseEn = (sort: SortDef, element: Element): boolean => {
  const coup = (l: readonly Brique[]): boolean => l.some(b => (b.type === 'degats' ? (b.element ?? sort.element) === element : b.type === 'si' && coup(b.effets ?? [])));
  return sort.touche !== 'allies' && coup(sort.effets);
};
/** Ce sort peut-il encore partir ce tour-ci (CM, relance, usages) ? Une simple question, permise dans un crochet muet comme `conseilIA`. */
export function peutLancer(ctx: ContexteBoss, id: string, sortId: string): boolean {
  const etat = E(ctx.etat), c = trouver(etat, id), sort = c?.sorts.find(s => s.id === sortId);
  return !!c?.vivant && !!sort && !raisonSort(etat, c, sort);
}
/** Prend au hasard un objet dans le sac de combat de cet artisan ; son vrai sac n'est pas touché. Rend l'id de l'objet, ou null. */
export function volerObjet(ctx: ContexteBoss, id: string): string | null {
  const c = agirSur(ctx, id), refs = c ? Object.keys(c.objets).filter(r => c.objets[r]! > 0) : [];
  if (!c || !refs.length) return null;
  const ref = ctx.alea.choix(refs)!;
  c.objets[ref]!--;
  return ref;
}
/** Met un objet dans son sac de combat (rendu, ramassé…). */
export function donnerObjet(ctx: ContexteBoss, id: string, ref: string, n = 1): void {
  const c = agirSur(ctx, id);
  if (c) c.objets[ref] = (c.objets[ref] ?? 0) + n;
}
/** Remet à zéro bonus, boucliers et états, bons ou mauvais (sauf la Marée du Merlanceur, qui fait partie de lui). */
export function nettoyer(ctx: ContexteBoss, id: string): void {
  const c = agirSur(ctx, id), ev = lier(E(ctx.etat)).ev;
  if (!c) return;
  dissiper(c, c, 'tout', ev);
  dissiper({ ...c, camp: c.camp === 'artisans' ? 'monstres' : 'artisans' }, c, 'tout', ev);
}
/** Retire du sol les nappes et les pièges des deux camps ; Commis, graines, fournées et Ustensiles restent. */
export function balayer(ctx: ContexteBoss): void {
  const e = E(ctx.etat);
  if (!agirSur(ctx, ctx.boss.id)) return;
  for (const o of e.sol.filter(x => x.quoi === 'nappe' || x.quoi === 'piege')) retirerObjet(e, o.id, lier(e).ev, 'boss');
}
/** Il change de camp ; l'ordinateur le joue, avec ses nouveaux alliés. Le combat se gagne sans lui. */
export function changerDeCamp(ctx: ContexteBoss, id: string, camp: Camp): void {
  const c = agirSur(ctx, id);
  if (!c || c.camp === camp) return;
  c.camp = camp;
  c.controle = 'ia';
  if (c.case) lier(E(ctx.etat)).ev.push({ type: 'apparition', id, case: copieCase(c.case) });
}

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
    objets, relances, controle, comportement, boss, dessin, taille, ...plus, ...(plus.nom ? { nom: typo(plus.nom) } : {})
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
/** Plus un Pas jusqu'à la fin de son tour : le module l'a déjà déplacé, l'ordinateur ne fait plus que frapper. */
export function arreter(ctx: ContexteBoss, id: string): void {
  const c = agirSur(ctx, id);
  if (c) c.pas = 0;
}
/** Un bouton « Courir » : il suit ce chemin et le paie de ses Pas, sans rien perdre au Rideau. Enraciné, il ne bouge pas. */
export function courir(ctx: ContexteBoss, id: string, chemin: readonly Case[]): void {
  const c = agirSur(ctx, id), depart = c?.case && copieCase(c.case), etapes = chemin.slice(0, c?.pas ?? 0);
  if (!c || !depart || !etapes.length || c.etats.some(e => e.etat === 'enracine')) return;
  ctx.actions.deplacer(id, etapes);
  const faits = etapes.findIndex(k => meme(k, c.case)) + 1;
  c.pas = Math.max(0, c.pas - faits);
  c.interne.tour.pasMarches += faits;
}
/** Frappe tous ceux du camp visé qui se tiennent sur ces cases ; renvoie qui a été visé. `puissance` : multiple du coup de référence du boss. */
export function frapperCases(ctx: ContexteBoss, cases: readonly Case[], puissance: number, element: 'F' | 'E' | 'T' | 'S' | 'C', o: { camp?: Camp; raison?: string } = {}): Combattant[] {
  const vises = ctx.vivants(o.camp ?? 'artisans').filter(c => contient(cases, c.case));
  for (const c of vises) ctx.actions.degats(c.id, puissance, element, { puissance: true, ...(o.raison ? { raison: o.raison } : {}) });
  return vises;
}
/** Libère ces cases pour le boss qui passe : ceux qui s'y trouvent sont posés à côté, hors de `eviter` ; les Ustensiles, que `vivants` ne donne pas, sont écrasés. */
export function degager(ctx: ContexteBoss, chemin: readonly Case[], eviter = chemin): void {
  for (const c of [...ctx.vivants('artisans'), ...ctx.vivants('monstres')]) {
    if (c.id === ctx.boss.id || !contient(chemin, c.case)) continue;
    const place = autour(ctx, c.case!, 6, k => ctx.libre(k) && !contient(eviter, k))[0];
    if (place) ctx.actions.teleporter(c.id, place);
  }
  for (const c of ctx.etat.combattants) if (c.vivant && c.genre === 'ustensile' && contient(chemin, c.case)) ctx.actions.degats(c.id, 100 * c.victuaillesMax, 'T', { raison: 'Écrasé au passage' });
}
/** Change sa taille à l'écran (il rapetisse, il gonfle) ; ses cases et ses chiffres ne bougent pas. */
export function redimensionner(ctx: ContexteBoss, id: string, taille: number): void {
  const c = agirSur(ctx, id);
  if (!c || c.taille === taille) return;
  c.taille = taille;
  if (c.case) lier(E(ctx.etat)).ev.push({ type: 'apparition', id, case: copieCase(c.case) });
}

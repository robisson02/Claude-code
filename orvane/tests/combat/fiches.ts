// Fiches et aides communes aux essais du combat. Les essais installent leur propre contenu : ils ne dépendent pas de donnees/.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { combat, courbe, deriverArtisan, rangSort, sortAuRang } from '../../src/combat';
import type { DefArtisan } from '../../src/combat/artisan';
import { ELEMENTS_CONSERVATION } from './libelles';
import { E, type Acteur, type Etat } from '../../src/combat/interne';
import type { ArtisanCombat, CarteCombat, Evenement, MonstreCombat, OptionsCombat, ResultatAction } from '../../src/combat/types';
import { installer } from '../../src/donnees';
import { construire, type Fichiers } from '../../src/donnees/charge';
import type { Case, ClasseId, Element } from '../../src/types/commun';
import type { BossDef, Brique, ComportementIA, MonstreDef, ObjetDef, RoleMonstre, SortDef } from '../../src/types/contenu';

export const chemin = (relatif: string): string => fileURLToPath(new URL('../../' + relatif, import.meta.url));
const json = (relatif: string): unknown => JSON.parse(readFileSync(chemin(relatif), 'utf8'));

// ---------------------------------------------------------------------------------------------------------------------
// Sorts et briques
// ---------------------------------------------------------------------------------------------------------------------

type SortLibre = Partial<Omit<SortDef, 'zone' | 'effets'>> & { zone?: Partial<SortDef['zone']>; effets?: Brique[] };
/** Un sort d'essai : 2 CM, Rayon 0 à 12 sans vue, sur une case, sans limite. */
export const Sp = (o: SortLibre = {}): SortDef => ({
  id: 't', nom: 'Essai', element: 'F', cm: 2, niveau: 1, emplacement: null, rayon: { min: 0, max: 12, modifiable: false }, lancer: 'libre', vue: false,
  cible: 'case', parTour: 0, parCible: 0, relance: 0, relanceInitiale: 0, maitre: 0, zone: { forme: 'case' }, touche: 'ennemis', effets: [], texte: '', ...o
}) as unknown as SortDef;
/** Dégâts fixes. */
export const D = (v: number, element: Element | 'N' = 'F'): Brique => ({ type: 'degats', element, min: v, max: v, maitre: [v, v] }) as Brique;

// ---------------------------------------------------------------------------------------------------------------------
// Monstres et artisans décrits en valeurs brutes, comme dans l'ancien moteur
// ---------------------------------------------------------------------------------------------------------------------

export interface MonstreBrut {
  id?: string; nom?: string; niveau?: number; victuailles?: number; cm?: number; pas?: number; rayon?: number; ouverture?: number; rideau?: number; fauxFuyant?: number;
  commis?: number; conservation?: Partial<Record<Element, number>>; comportement?: ComportementIA; sorts?: SortDef[]; xp?: number; ble?: number;
  objets?: { id: string; nom?: string; taux: number }[]; chef?: boolean; role?: RoleMonstre; case?: Case; degats?: number; levure?: number; affinites?: Partial<Record<Element, number>>;
}
/** Valeur brute → multiple de la courbe : le moteur refait le calcul inverse. */
const part = (nom: 'H' | 'O' | 'R' | 'XP' | 'BLE', valeur: number, niveau: number) => valeur / courbe(nom, niveau);

export function fiche(o: MonstreBrut): MonstreDef {
  const n = o.niveau ?? 1;
  return {
    id: o.id ?? 'cible', nom: o.nom ?? 'Cible', zone: null, niveaux: [n, n], role: o.role ?? (o.chef ? 'chef' : 'commun'), comportement: o.comportement ?? 'colle', famille: 'essai',
    multiplicateurs: { victuailles: part('H', o.victuailles ?? 200, n), degats: o.degats ?? 1 }, cm: o.cm ?? 6, pas: o.pas ?? 3, rayon: o.rayon ?? 0,
    ouverture: part('O', o.ouverture ?? 0, n), rideau: part('R', o.rideau ?? 5, n), fauxFuyant: part('R', o.fauxFuyant ?? 5, n), conservation: o.conservation ?? {},
    ...(o.commis === undefined ? {} : { commis: o.commis }), sorts: o.sorts ?? [], butin: (o.objets ?? []).map(b => ({ objet: b.id, taux: b.taux })),
    xp: part('XP', o.xp ?? 10, n), ble: part('BLE', o.ble ?? 2, n), dessin: 'essai', texte: ''
  } as MonstreDef;
}
export function monstre(o: MonstreBrut): MonstreCombat {
  const def = fiche(o), m = combat.instancierMonstre(def, o.niveau ?? 1, o.id ?? 'cible');
  if (o.case) m.case = [o.case[0], o.case[1]];
  return m;
}

export interface ArtisanBrut extends DefArtisan {
  id?: string; nom?: string; classe?: ClasseId; sorts?: SortDef[]; case?: Case; controle?: 'joueur' | 'ia'; comportement?: ComportementIA; painDeRoute?: number;
  objets?: Record<string, number>; victuailles?: number;
}
/** Un artisan comme le prépare src/systeme : caractéristiques totalisées, sorts à leur rang. */
export function artisan(o: ArtisanBrut): ArtisanCombat {
  const niveau = o.niveau ?? 1, s = deriverArtisan({ ...o, niveau }), classe = o.classe ?? 'levainqueur';
  if (s.capital.reste < 0) throw new Error((o.nom ?? o.id) + ' : capital dépassé (' + s.capital.utilise + ' points pour ' + s.capital.disponible + ')');
  return {
    id: o.id ?? classe, nom: o.nom ?? o.id ?? classe, classe, niveau, victuaillesMax: s.victuailles, victuailles: o.victuailles ?? s.victuailles, cm: s.cm, pas: s.pas,
    affinites: s.affinites, carac: s.carac, conservation: s.conservation, sorts: (o.sorts ?? []).map(x => sortAuRang(x, rangSort(x.niveau || 1, niveau))),
    controle: o.controle ?? 'joueur', ...(o.comportement ? { comportement: o.comportement } : {}), objets: o.objets ?? { 'pain-de-route': o.painDeRoute ?? 3 }, ...(o.case ? { case: o.case } : {})
  };
}

// ---------------------------------------------------------------------------------------------------------------------
// Combats d'essai
// ---------------------------------------------------------------------------------------------------------------------

export const grille = (w: number, h: number, ch = '.'): string[] => Array.from({ length: h }, () => ch.repeat(w));
export const avec = (lignes: string[], x: number, y: number, ch: string): string[] => lignes.map((l, j) => (j === y ? l.slice(0, x) + ch + l.slice(x + 1) : l));
export interface Mise {
  lignes?: string[]; carte?: CarteCombat; departsA?: Case[]; departsM?: Case[]; graine?: number | string; artisans?: ArtisanBrut[]; monstres?: MonstreBrut[]; prets?: MonstreCombat[];
  options?: OptionsCombat['options']; boss?: string; commencer?: boolean;
}
/** Un combat commencé, sans Commande, sur une grille vide de 12 × 12 (sauf avis contraire). */
export function mk(o: Mise = {}): Etat {
  const e = E(combat.creerCombat({
    carte: o.carte ?? { nom: 'Essai', lignes: o.lignes ?? grille(12, 12), departs: [{ artisans: o.departsA ?? [], monstres: o.departsM ?? [] }] }, graine: o.graine ?? 1,
    artisans: (o.artisans ?? []).map(artisan), monstres: [...(o.monstres ?? []).map(monstre), ...(o.prets ?? [])], options: { commande: 'aucune', ...o.options }, ...(o.boss ? { boss: o.boss } : {})
  }));
  if (o.commencer !== false) { const r = combat.commencer(e as never); assert.ok(r.ok, r.ok ? '' : r.raison); debut.evenements = r.ok ? r.evenements : []; }
  return e;
}
/** Événements du dernier `mk`. */
export const debut: { evenements: Evenement[] } = { evenements: [] };

export const C = (e: Etat, id: string): Acteur => { const c = combat.trouver(e as never, id); assert.ok(c, 'combattant absent : ' + id); return c as unknown as Acteur; };
/** Le combattant dont c'est le tour. */
export const actif = (e: Etat): Acteur | null => { const id = combat.actif(e as never); return id === null ? null : C(e, id); };
/** Une action qui doit réussir : ses événements. */
export function ok(r: ResultatAction): Evenement[] { assert.ok(r.ok, r.ok ? '' : r.raison); return (r as { evenements: Evenement[] }).evenements; }
export const passer = (e: Etat): Evenement[] => { const a = actif(e); assert.ok(a, 'personne n\'est actif'); return ok(combat.finDuTour(e as never, a.id)); };
export function jusqua(e: Etat, id: string): void {
  for (let i = 0; i < 90 && actif(e) && actif(e)!.id !== id; i++) passer(e);
  assert.equal(actif(e)?.id, id);
}
export const L = (e: Etat, id: string, sort: string, cs?: Case): Evenement[] => ok(combat.lancer(e as never, id, sort, cs));
export const V = (e: Etat, id: string, cs: Case): Evenement[] => ok(combat.deplacer(e as never, id, cs));
export const de = <T extends Evenement['type']>(evs: Evenement[], type: T): Extract<Evenement, { type: T }>[] => evs.filter(x => x.type === type) as never;
/** La raison d'un refus, espaces insécables remplacées. */
export const raison = (r: { ok?: boolean; raison?: string | null } | ResultatAction): string => clair((r as { raison?: string | null }).raison ?? '');
export const clair = (t: string): string => t.replace(/[\u00a0\u202f]/g, ' ');
export const eq = (a: Case | null, b: Case | null): boolean => !!a && !!b && a[0] === b[0] && a[1] === b[1];
/** Un refus ne touche pas à l'état. */
export function refusIntact(e: Etat, f: () => ResultatAction, attendue?: string): string {
  const avant = JSON.stringify(e), r = f();
  assert.equal(r.ok, false, 'devait être refusé' + (attendue ? ' (« ' + attendue + ' »)' : ''));
  if (attendue) assert.equal(raison(r), attendue);
  assert.equal(JSON.stringify(e), avant, 'refus « ' + raison(r) + ' » : l\'état a changé');
  return raison(r);
}

/** L'état ne contient que du JSON propre, et chaque combattant tient debout. */
export function verifierEtat(e: Etat, quand = ''): void {
  const voir = (v: unknown, ou: string): void => {
    if (v === null || typeof v === 'string' || typeof v === 'boolean') return;
    if (typeof v === 'number') { assert.ok(Number.isFinite(v) && !Object.is(v, -0), ou + ' = ' + (Object.is(v, -0) ? '-0' : v) + ' ' + quand); return; }
    assert.equal(typeof v, 'object', ou + ' : ' + typeof v + ' ' + quand);
    const p = Object.getPrototypeOf(v);
    assert.ok(p === Object.prototype || p === Array.prototype, ou + ' : objet spécial ' + quand);
    for (const [k, x] of Object.entries(v as object)) voir(x, ou + '.' + k);
  };
  voir(e, 'etat');
  const places = new Map<string, string>(), ids = new Set<string>();
  for (const c of e.combattants) {
    assert.ok(!ids.has(c.id), 'id en double : ' + c.id + ' ' + quand);
    ids.add(c.id);
    if (!c.vivant) { assert.equal(c.case, null, c.id + ' tombé mais sur une case ' + quand); continue; }
    assert.ok(c.victuailles > 0 && c.victuailles <= c.victuaillesMax - c.entame && Number.isInteger(c.victuailles), c.id + ' : ' + c.victuailles + ' Victuailles sur ' + (c.victuaillesMax - c.entame) + ' ' + quand);
    assert.ok(c.cm >= 0 && c.pas >= 0, c.id + ' : CM ' + c.cm + ', Pas ' + c.pas + ' ' + quand);
    if (!c.case) { assert.equal(e.phase, 'miseEnPlace', c.id + ' sans case ' + quand); continue; }
    const k = c.case.join();
    assert.ok(!places.has(k), c.id + ' et ' + places.get(k) + ' sur la même case ' + quand);
    places.set(k, c.id);
    assert.equal(e.carte.lignes[c.case[1]]![c.case[0]], '.', c.id + ' hors du sol ' + quand);
  }
  for (const o of e.sol) for (const k of o.cases) assert.ok(Array.isArray(k) && k.length === 2, 'objet au sol ' + o.id);
}
/** Joue tout le combat par l'IA. Renvoie le nombre de tours ; plante s'il ne finit pas. */
export function jouer(e: Etat, o: { tours?: number; surveiller?: (e: Etat, evs: Evenement[]) => void } = {}): number {
  let n = 0;
  for (; e.phase === 'combat'; n++) {
    assert.ok(n < (o.tours ?? 1500), 'combat sans fin après ' + n + ' tours (manche ' + e.manche + ')');
    const c = actif(e);
    assert.ok(c, 'personne n\'est actif');
    const evs = ok(combat.iaJoue(e as never, c.id));
    assert.ok(e.phase !== 'combat' || actif(e) !== null, 'plus personne n\'est actif');
    o.surveiller?.(e, evs);
  }
  return n;
}

// ---------------------------------------------------------------------------------------------------------------------
// Contenu d'essai
// ---------------------------------------------------------------------------------------------------------------------

export const PAIN: ObjetDef = {
  id: 'pain-de-route', nom: 'Pain de route', categorie: 'consommable', niveau: 1, prix: 5, texte: 'Un bon pain.', icone: 'pain',
  consommable: { usage: 'les-deux', effets: [{ type: 'soin', valeur: 0 }], parCombat: 3 }
} as unknown as ObjetDef;

export interface ContenuEssai { monstres?: MonstreDef[]; boss?: BossDef[]; objets?: ObjetDef[]; courbes?: boolean; sorts?: ClasseId[] }
/** Installe un contenu réduit. `courbes` : celles de donnees/ si elles existent ; sinon les courbes de secours du moteur. */
export function contenuEssai(o: ContenuEssai = {}): void {
  const f: Fichiers = { 'zones/essai/monstres.json': o.monstres ?? [], 'zones/essai/boss.json': o.boss ?? [], 'zones/essai/objets.json': [PAIN, ...(o.objets ?? [])] };
  if (o.courbes) try { f['communs/courbes.json'] = json('donnees/communs/courbes.json'); } catch { /* courbes de secours */ }
  for (const c of o.sorts ?? []) f['sorts/' + c + '.json'] = json('donnees/sorts/' + c + '.json');
  installer(construire(f));
}
void ELEMENTS_CONSERVATION;

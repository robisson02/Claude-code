// L'API de l'ancien moteur (ancien/moteur/regles.js) par-dessus le nouveau, pour rejouer ses essais tels quels. Réservé aux essais.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { combat, combatPlus, CONST, COMMANDES, coutAffinite, deriverArtisan, rangSort, sortAuRang, verifierClasse, valeurPain } from '../../src/combat';
import { caracEff, conservationEff } from '../../src/combat/combattants';
import { NIVEAUX_EMPLACEMENTS } from '../../src/combat/constantes';
import { calculerDegats } from '../../src/combat/degats';
import { planifier, partGardee } from '../../src/combat/deplacement';
import { dansLeDos, preparerCarte } from '../../src/combat/grille';
import { iaPlace } from '../../src/combat/ia/index';
import { IA } from '../../src/combat/ia/valeur';
import type { Acteur, Etat } from '../../src/combat/interne';
import { normaliserSort } from '../../src/combat/sorts';
import type { CarteCombat } from '../../src/combat/types';
import type { Case } from '../../src/types/commun';
import type { SortDef } from '../../src/types/contenu';
import {
  artisan, chemin, clair, D as DNeuf, debut as debutNeuf, grille as grilleNeuve, mk as mkNeuf, monstre, Sp as SpNeuf, type ArtisanBrut, type MonstreBrut
} from './fiches';

/** Les anciens essais lisent l'état librement : `any` leur évite cent conversions sans intérêt. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Libre = any;
type Retour = { ok: boolean; raison?: string; evenements: Libre[]; [k: string]: Libre };

const e_ = (e: Libre) => e as Parameters<typeof combat.actif>[0];
/** Raisons comparables : espaces ordinaires. */
function net(r: Libre): Libre {
  if (r && typeof r === 'object' && typeof r.raison === 'string') r.raison = clair(r.raison);
  return r;
}
const nets = (l: Libre[]): Libre[] => l.map(net);

export const R = {
  creerCombat: (d: Libre): Libre => combat.creerCombat({
    carte: { nom: '', ...d.carte } as CarteCombat, graine: d.graine ?? 1, artisans: (d.artisans ?? []).map(artisan), monstres: (d.monstres ?? []).map(monstre), options: d.options ?? {}
  }),
  commencer: (e: Libre): Retour => net(combat.commencer(e_(e))),
  rejoindre: (e: Libre, a: Libre): Retour => net(combatPlus.rejoindre(e_(e), artisan(a))),
  placer: (e: Libre, id: Libre, c: Libre): Retour => net(combat.placer(e_(e), id, c)),
  pret: (e: Libre, id: Libre): Retour => net(combat.pret(e_(e), id)),
  choisirCommande: (e: Libre, id: Libre): Retour => net(combat.choisirCommande(e_(e), id)),
  choisirBonusCommande: (e: Libre, id: Libre, quoi: Libre): Retour => net(combat.choisirBonusCommande(e_(e), id, quoi)),
  deplacer: (e: Libre, id: Libre, c: Libre): Retour => net(combat.deplacer(e_(e), id, c)),
  lancer: (e: Libre, id: Libre, s: Libre, c?: Libre): Retour => net(combat.lancer(e_(e), id, s, c as Case)),
  utiliserPainDeRoute: (e: Libre, id: Libre): Retour => net(combat.utiliserObjet(e_(e), id, 'pain-de-route')),
  finDuTour: (e: Libre, id: Libre, o?: Libre): Retour => net(combat.finDuTour(e_(e), id, o)),
  iaJoue: (e: Libre, id: Libre): Retour => net(combat.iaJoue(e_(e), id)),
  iaPlace: (e: Libre, id: Libre, o?: { pire?: boolean }): Retour => net(iaPlace(e as Etat, id, o)),
  abandonner: (e: Libre, id: Libre): Retour => net(combat.abandonner(e_(e), id)),
  actif: (e: Libre): Libre => { const id = combat.actif(e_(e)); return id === null ? null : combat.trouver(e_(e), id); },
  trouver: (e: Libre, id: Libre): Libre => combat.trouver(e_(e), id),
  deplacementsPossibles: (e: Libre, id: Libre, o?: Libre): Libre[] => combat.deplacementsPossibles(e_(e), id, o),
  apercuDeplacement: (e: Libre, id: Libre, c: Libre): Libre => net(combat.apercuDeplacement(e_(e), id, c)),
  apercuRideau: (e: Libre, id: Libre): Libre => combat.apercuRideau(e_(e), id),
  barre: (e: Libre, id: Libre): Libre[] => nets(combat.barre(e_(e), id)),
  casesVisables: (e: Libre, id: Libre, s: Libre): Libre => { const r: Libre = net(combat.casesVisables(e_(e), id, s)); nets(r.cases); return r; },
  apercuSort: (e: Libre, id: Libre, s: Libre, c?: Libre): Libre => net(combat.apercuSort(e_(e), id, s, c as Case)),
  apercuPain: (e: Libre, id: Libre): Libre => { const r: Libre = net(combat.apercuObjet(e_(e), id, 'pain-de-route')); return { ...r, disponible: r.ok }; },
  resultat: (e: Libre): Libre => ({ ...combat.resultat(e_(e)), addition: e.resultat?.addition ?? null }),
  vuePour: (e: Libre, camp: Libre): Libre => combat.vuePour(e_(e), camp),
  evenementsPour: (e: Libre, evs: Libre[], camp: Libre): Libre[] => combat.evenementsPour(e_(e), evs, camp),
  tempsDuTour: (e: Libre): number => combat.tempsDuTour(e_(e)),
  terrain: (e: Libre, c: Libre): string => combatPlus.terrain(e_(e), c),
  ligneDeVue: (e: Libre, a: Libre, b: Libre, o?: Libre): boolean => combatPlus.ligneDeVue(e_(e), a, b, o?.ignorer),
  casesZone: (e: Libre, zone: Libre, origine: Libre, centre: Libre, orientation?: Libre): Libre[] => combatPlus.casesZone(e_(e), { taille: 0, ...zone }, origine, centre, orientation),
  distance: combat.distance, cloner: (e: Libre): Libre => combat.cloner(e_(e)),
  verifierSort: (s: Libre): string[] => combat.verifierSort(s).map(clair), verifierClasse: (l: Libre): Libre => { const r = verifierClasse(l); return { ...r, problemes: r.problemes.map(clair) }; },
  normaliserSort: (s: Libre): Libre => normaliserSort(s), rangSort, sortAuRang: (s: Libre, rang: 1 | 2 | 3): Libre => sortAuRang(s as SortDef, rang), coutAffinite,
  deriverArtisan: (a: Libre): Libre => { const s = deriverArtisan(a); return { ...s, ...s.carac }; },
  valeurPain: (c: Libre): number => valeurPain(typeof c === 'number' ? c : c.niveau),
  CONST: { ...CONST, IA } as Libre, COMMANDES: COMMANDES as Libre, NIVEAUX_EMPLACEMENTS: NIVEAUX_EMPLACEMENTS as Libre,
  interne: {
    preparerCarte: (d: Libre): Libre => preparerCarte({ nom: '', departs: undefined as never, ...d }),
    planifier: (e: Libre, c: Libre, o?: Libre): Libre[] => [...planifier(e as Etat, c as Acteur, o ?? {}).values()],
    partGardee: (e: Libre, c: Libre, cs: Libre): Libre => partGardee(e as Etat, c as Acteur, cs[0], cs[1]),
    calculerDegats: (_e: Libre, src: Libre, b: Libre, _s: Libre, cible: Libre, dist: number, jet: number, baisse: boolean, mult?: number): number =>
      calculerDegats(src, cible, jet, { element: b.element, sort: null, dist, baisse, mult } as never),
    conservationEff: (c: Libre, el: Libre): number => conservationEff(c, el), caracEff: (c: Libre, n: Libre): number => caracEff(c, n),
    dansLeDos: (cs: Libre, t: Libre): boolean => dansLeDos(cs, t)
  }
};

// ---------------------------------------------------------------------------------------------------------------------
// Les fiches de l'ancien Fourneau, ses outils et ses sorts d'essai (ancien.json), et les aides de ses essais
// ---------------------------------------------------------------------------------------------------------------------

const copie = <T>(o: T): T => JSON.parse(JSON.stringify(o)) as T;
const donnees = JSON.parse(readFileSync(chemin('tests/combat/ancien.json'), 'utf8')) as {
  fiches: Record<string, MonstreBrut & { taille: number }>; groupes: Record<string, { id: string; nom: string; membres: string[] }[]>; cartes: Record<string, CarteCombat>;
  outils: Record<string, SortDef>; sorts: SortDef[];
};
export const M = {
  FICHES: donnees.fiches as Libre, GROUPES: donnees.groupes as Libre,
  fiche: (id: string): Libre => copie(donnees.fiches[id]!),
  groupe: (zone: string, id: string): Libre[] => donnees.groupes[zone]!.find(g => g.id === id)!.membres.map(M.fiche),
  carte: (id = 'fourneau'): Libre => copie(donnees.cartes[id]!)
};
export const O = { OUTILS: donnees.outils as Libre, pour: (classe: string): Libre => copie(donnees.outils[classe]!), tous: (): Libre[] => copie(Object.values(donnees.outils)) };
export const ESSAI: Libre[] = donnees.sorts;

export const Sp = (o: Libre = {}): Libre => SpNeuf(o);
export const D = (v: number, element: Libre = 'F'): Libre => DNeuf(v, element);
export const grille = (w: number, h: number, ch = '.'): string[] => grilleNeuve(w, h, ch);
export const mk = (o: Libre = {}): Libre => { const e = mkNeuf(o); debut.evenements = debutNeuf.evenements; return e; };
/** Événements du début du dernier combat. */
export const debut: { evenements: Libre[] } = { evenements: [] };
export const C = (e: Libre, id: Libre): Libre => R.trouver(e, id);
export function passer(e: Libre): Libre[] { const a = R.actif(e); assert.ok(a, 'personne n\'est actif'); const r = R.finDuTour(e, a.id); assert.ok(r.ok, r.raison); return r.evenements; }
export function jusqua(e: Libre, id: string): void { for (let i = 0; i < 80 && R.actif(e) && R.actif(e).id !== id; i++) passer(e); assert.strictEqual(R.actif(e)?.id, id, 'jamais au tour de ' + id); }
export function L(e: Libre, id: Libre, s: Libre, cs?: Libre): Libre[] { const r = R.lancer(e, id, s, cs); assert.ok(r.ok, 'lancer ' + s + ' : ' + r.raison); return r.evenements; }
export function V(e: Libre, id: Libre, cs: Libre): Libre[] { const r = R.deplacer(e, id, cs); assert.ok(r.ok, 'deplacer ' + id + ' : ' + r.raison); return r.evenements; }
export const de = (evs: Libre[], type: string): Libre[] => evs.filter(x => x.type === type);
export const geler = (e: Libre): string => JSON.stringify(e);
/** Une carte seule, pour les questions de terrain et de vue. */
export const faux = (lignes: string[]): Libre => ({ carte: R.interne.preparerCarte({ lignes }), combattants: [], sol: [] });
export const fiche = (o: Libre): Libre => ({ ...o });
export { avec, contenuEssai, eq } from './fiches';

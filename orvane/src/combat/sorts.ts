// Les sorts : normalisation, camp touché, rangs, familles (pour « renforce »).
import type { Brique, SortDef } from '../types/contenu';
import { arrondi, copie } from './base';
import { CONST, ETATS_SOUTIEN } from './constantes';
import { normaliserZone } from './grille';
import type { Acteur, Reference, Sort } from './interne';
import { caracEff, etatDe } from './combattants';

const maitreDefaut = (b: Brique): [number, number] => [arrondi((b.min ?? 0) * CONST.MAITRE_FOURCHETTE), arrondi((b.max ?? 0) * CONST.MAITRE_FOURCHETTE)];

export function normaliserBriques(effets: Brique[] | undefined, elementSort: SortDef['element']): Brique[] {
  for (const b of effets ?? []) {
    if (b.type === 'degats') {
      if (!b.element) b.element = elementSort as Brique['element'];
      if (b.puissance === undefined && !Array.isArray(b.maitre)) b.maitre = maitreDefaut(b);
    }
    if (b.type === 'soin' && b.puissance === undefined && !Array.isArray(b.maitre)) b.maitre = maitreDefaut(b);
    if (b.type === 'si') normaliserBriques(b.effets, elementSort);
    if (b.type === 'pose') {
      b.zone = normaliserZone(b.zone);
      normaliserBriques(b.effets, elementSort);
      // Décision 2 : un objet qui fait des dégâts touche les ennemis, quoi qu'en dise la fiche.
      if (aDegatsDirects(b.effets)) b.touche = 'ennemis';
      else if (b.touche !== 'ennemis' && b.touche !== 'allies') { const t = soutienOuAttaque(b.effets); if (t) b.touche = t; }
    }
  }
  return effets ?? [];
}

/** Copie complète d'un sort : champs par défaut, zones, camp touché. */
export function normaliserSort(s: SortDef): Sort {
  const n = copie(s) as Sort;
  n.rayon = { ...{ min: 0, max: 0, modifiable: false }, ...(n.rayon ?? {}) };
  n.lancer = n.lancer || 'libre';
  n.vue = n.vue !== false;
  n.cible = n.cible || 'combattant';
  for (const k of ['cm', 'parTour', 'parCible', 'relance', 'relanceInitiale', 'plafondPose', 'maitre'] as const) n[k] = n[k] || 0;
  if (n.cible === 'soi') n.rayon = { min: 0, max: 0, modifiable: false };
  n.zone = normaliserZone(n.zone);
  n.element = n.element || 'N';
  n.effets = normaliserBriques(n.effets, n.element);
  n.touche = toucheDe(n);
  return n;
}

/** Dégâts du sort lui-même (et de ses « si ») ; ceux d'un objet posé ou d'un Commis ont leur propre camp visé. */
export function aDegatsDirects(effets: Brique[] | undefined): boolean {
  return (effets ?? []).some(b => b.type === 'degats' || (b.type === 'si' && aDegatsDirects(b.effets)));
}
export function soutienOuAttaque(effets: Brique[] | undefined): 'ennemis' | 'allies' | null {
  let attaque = false, soutien = false;
  const voir = (liste: Brique[] | undefined) => {
    for (const b of liste ?? []) {
      if (['degats', 'pousse', 'attire', 'retire', 'entame', 'rebond', 'vole'].includes(b.type)) attaque = true;
      else if (b.type === 'soin' || b.type === 'bouclier' || b.type === 'ramene' || (b.type === 'bonus' && (b.qui ?? 'cible') === 'cible')) soutien = true;
      else if (b.type === 'etat') { if (ETATS_SOUTIEN.includes(b.etat!)) soutien = true; else attaque = true; }
      else if (b.type === 'si') voir(b.effets);
    }
  };
  voir(effets);
  if (attaque && !soutien) return 'ennemis';
  if (soutien && !attaque) return 'allies';
  return null;
}
/** Décision 2 : « ennemis » pour tout sort de dégâts ; sinon la fiche ; sinon ce que disent les briques. */
export function toucheDe(sort: SortDef): 'ennemis' | 'allies' {
  if (aDegatsDirects(sort.effets)) return 'ennemis';
  if (sort.touche === 'ennemis' || sort.touche === 'allies') return sort.touche;
  return soutienOuAttaque(sort.effets) ?? (sort.cible === 'allie' || sort.cible === 'soi' ? 'allies' : 'ennemis');
}

// ---------------------------------------------------------------------------------------------------------------------
// Rangs (décision 9)
// ---------------------------------------------------------------------------------------------------------------------

export function rangSort(niveauSort: number, niveauArtisan: number): 1 | 2 | 3 {
  const R = CONST.RANGS, n = niveauSort || 1;
  if (niveauArtisan >= Math.min(R.niveauMax, n + R.ecart3)) return 3;
  if (niveauArtisan >= Math.min(R.niveauMax, n + R.ecart2)) return 2;
  return 1;
}
export function multiplierBriques(effets: Brique[] | undefined, m: number): void {
  for (const b of effets ?? []) {
    if (b.puissance !== undefined) b.puissance *= m;
    else if (b.type === 'degats' || b.type === 'soin') {
      b.min = arrondi((b.min ?? 0) * m); b.max = arrondi((b.max ?? 0) * m);
      if (Array.isArray(b.maitre)) b.maitre = [arrondi(b.maitre[0] * m), arrondi(b.maitre[1] * m)];
    } else if (b.type === 'bouclier') b.valeur = arrondi((b.valeur ?? 0) * m);
    if (b.type === 'si' || b.type === 'pose') multiplierBriques(b.effets, m);
    // Les sorts d'un Commis (invoqué ou sorti d'une graine) font partie du sort qui l'appelle : même rang.
    if (b.type === 'invoque' || b.type === 'pose') {
      for (const k of b.commis?.sorts ?? []) { normaliserBriques(k.effets, k.element || 'N'); multiplierBriques(k.effets, m); }
    }
  }
}
/** Ce que ni l'affinité ni la Levure n'augmentent (soins, boucliers, Victuailles posées ou appelées, coups des Commis) : × g. */
export function grandir(effets: Brique[] | undefined, g: number): void {
  for (const b of effets ?? []) {
    if (b.type === 'soin' || b.type === 'bouclier') multiplierBriques([b], g);
    if (b.type === 'si' || b.type === 'pose') grandir(b.effets, g);
    if (b.type === 'pose' && b.victuailles) b.victuailles = arrondi(b.victuailles * g);
    const k = b.commis as (NonNullable<Brique['commis']> & { echelle?: boolean }) | undefined;
    if (!k) continue;
    k.victuailles = arrondi((k.victuailles ?? 20) * g);
    k.echelle = true;
    for (const s of k.sorts ?? []) { normaliserBriques(s.effets, s.element || 'N'); multiplierBriques(s.effets, g); }
  }
}
/** Copie du sort au rang donné : rang 2 × 1,15 ; rang 3 × 1,30 et relance − 1. `g` : la croissance de l'artisan (croissance). */
export function sortAuRang(sort: SortDef, rang: number, g = 1): Sort {
  const n = normaliserSort(sort), m = CONST.RANGS.multiplicateur[rang] ?? 1;
  n.rang = rang;
  if (m !== 1) multiplierBriques(n.effets, m);
  if (g > 1) grandir(n.effets, g);
  if (rang >= 3) n.relance = Math.max(0, n.relance - CONST.RANGS.baisseRelanceRang3);
  return n;
}

// ---------------------------------------------------------------------------------------------------------------------
// Parcours des briques
// ---------------------------------------------------------------------------------------------------------------------

/** Toutes les briques, celles des « si », des poses et des Commis comprises. */
export function parcourirBriques(effets: Brique[] | undefined, f: (b: Brique) => void): void {
  for (const b of effets ?? []) {
    f(b);
    if (!b) continue;
    if (b.type === 'si' || b.type === 'pose') parcourirBriques(b.effets, f);
    if (b.type === 'invoque' || b.type === 'pose') for (const s of b.commis?.sorts ?? []) parcourirBriques(s.effets, f);
  }
}
export function contientType(effets: Brique[] | undefined, types: readonly string[]): boolean {
  let t = false;
  parcourirBriques(effets, b => { if (types.includes(b.type)) t = true; });
  return t;
}
/** Le sort est-il visé par ce « renforce » : son id, « element:F » ou « famille:fournee ». */
export function correspond(sort: Reference | null, quoi: string | undefined): boolean {
  if (!sort || !quoi) return false;
  if (quoi === sort.id) return true;
  if (quoi.startsWith('element:')) return sort.element === quoi.slice(8);
  if (!quoi.startsWith('famille:')) return false;
  const famille = quoi.slice(8);
  let t = false;
  parcourirBriques(sort.effets, b => { if (b.type === famille || (b.type === 'pose' && b.quoi === famille) || (b.type === 'invoque' && famille === 'commis')) t = true; });
  return t;
}

// ---------------------------------------------------------------------------------------------------------------------
// Rayon et coup de maître du lanceur
// ---------------------------------------------------------------------------------------------------------------------

/** Aveuglé : aussi loin qu'il voit encore ; sinon null. */
export function vueCourte(c: Acteur): number | null {
  const av = etatDe(c, 'aveugle');
  return av ? av.valeur ?? CONST.ETATS.aveugle.rayonMax! : null;
}
export function rayonMax(c: Acteur, sort: Sort): number {
  const max = sort.rayon.max + (sort.rayon.modifiable ? caracEff(c, 'rayon') : 0), court = vueCourte(c);
  return Math.max(sort.rayon.min, court === null ? max : Math.min(max, court));
}
export const chanceMaitre = (c: Acteur, taux: number): number =>
  (taux > 0 ? Math.min(CONST.PLAFONDS.coupDeMaitre, taux + caracEff(c, 'coupDeMaitre')) : 0);

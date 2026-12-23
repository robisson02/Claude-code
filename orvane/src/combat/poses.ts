// Au sol : nappes, pièges, fournées, graines, Ustensiles, et les cases spéciales des boss.
import type { Case } from '../types/commun';
import type { Brique } from '../types/contenu';
import { copie, copieCase, distance, meme, prochainId } from './base';
import { caracEff, commisDe, nouveauCombattant, sortDe, trouver } from './combattants';
import { invoquerCommis } from './commis';
import { multRenfort } from './degats';
import { appliquerEffets, contexte, tirerMaitre, type Contexte } from './effets';
import { casesZone, ciblesTouchees, filtreTouche, normaliserZone, occupantReel } from './grille';
import type { Acteur, Etat, ObjetSol } from './interne';
import { chanceMaitre } from './sorts';
import type { Evenement } from './types';

const GRAINE_VIDE = { nom: 'Pousse', victuailles: 15, cm: 3, pas: 2, ouverture: 0, rideau: 0, fauxFuyant: 0, sorts: [] };

/** Un objet qui occupe sa case comme un combattant : un décor à casser. */
const occupe = (b: { quoi?: string; victuailles?: number }): boolean => b.quoi === 'ustensile' || (b.quoi === 'fournee' && !!b.victuailles);

export function poser(ctx: Contexte, b: Brique): void {
  const { etat, lanceur: c, ev } = ctx, cs = copieCase(ctx.centre), quoi = b.quoi as ObjetSol['quoi'];
  if (b.cuitTout) for (const o of etat.sol.filter(o => o.quoi === 'fournee' && o.poseur === c.id)) eclater(etat, o, ev);
  const zone = normaliserZone(b.zone), origine = copieCase(ctx.origine), tours = b.tours || 0;
  const o: ObjetSol = {
    id: 'o' + prochainId(etat), quoi, poseur: c.id, camp: c.camp, sortId: ctx.sort.id, nom: ctx.sort.nom, element: ctx.sort.element,
    case: cs, origine, cases: quoi === 'nappe' ? casesZone(etat, zone, origine, cs, c.orientation).map(z => z.case) : [cs],
    tours, reste: quoi === 'graine' && tours <= 0 ? 1 : tours, declenche: b.declenche ?? 'debut', zone, touche: b.touche ?? ctx.sort.touche ?? 'ennemis',
    maitre: typeof b.maitre === 'number' ? b.maitre : 0, emplacement: ctx.sort.emplacement ?? null, effets: copie(b.effets ?? []), declenches: {},
    cache: quoi === 'piege', entite: null, commis: b.commis ? copie(b.commis) : null,
    // Les renforts du moment valent pour tout ce que l'objet fera plus tard : ils ne se perdent pas pendant la cuisson.
    renfort: multRenfort(c, ctx.sortRef), bloque: false
  };
  if (occupe(b) || quoi === 'piege' || quoi === 'graine') {
    const gene = occupantReel(etat, cs);
    if (gene) { ev.push({ type: 'bute', id: c.id, case: cs, contre: gene.id }); return; }
  }
  if (occupe(b)) {
    const e = nouveauCombattant({
      id: c.id + '.' + quoi + etat.interne.compteur, nom: b.nom || o.nom, genre: 'ustensile', camp: c.camp, niveau: c.niveau, maitre: c.id,
      victuaillesMax: b.victuailles || 20, dessin: ctx.sort.id, interne: { objet: o.id, joue: false, plafondConservation: c.interne.plafondConservation }
    });
    e.case = copieCase(cs);
    etat.combattants.push(e);
    o.entite = e.id;
  }
  etat.sol.push(o);
  ev.push({
    type: 'pose', objet: o.id, quoi, case: copieCase(cs), cases: o.cases.map(copieCase), poseur: c.id, camp: c.camp, tours, cache: o.cache,
    entite: o.entite, sortId: o.sortId
  });
  if (quoi === 'fournee' && tours <= 0) eclater(etat, o, ev);
}

/** Contexte d'un objet qui se déclenche : son poseur frappe, avec le taux de coup de maître et les renforts gardés par l'objet. */
function contexteObjet(etat: Etat, o: ObjetSol, poseur: Acteur, ev: Evenement[]): Contexte {
  const sort = sortDe(poseur, o.sortId), force = etat.interne.apercu;
  const ctx = contexte(etat, poseur, {
    id: o.sortId ?? o.quoi, nom: o.nom, element: o.element, zone: o.zone ?? normaliserZone(), touche: o.touche ?? 'ennemis', effets: o.effets,
    emplacement: o.emplacement ?? undefined
  }, o.case, o.origine, tirerMaitre(etat, chanceMaitre(poseur, o.maitre), force), ev, force, sort);
  ctx.objet = o.id;
  ctx.renfort = o.renfort;
  return ctx;
}

export function retirerObjet(etat: Etat, id: string, ev: Evenement[], raison: string): void {
  const i = etat.sol.findIndex(o => o.id === id);
  if (i < 0) return;
  const o = etat.sol.splice(i, 1)[0]!, e = trouver(etat, o.entite);
  if (e && e.vivant) { e.vivant = false; e.case = null; }
  ev.push({ type: 'disparait', objet: o.id, quoi: o.quoi, entite: o.entite, raison, poseur: o.poseur, camp: o.camp });
}
export function eclater(etat: Etat, o: ObjetSol, ev: Evenement[]): void {
  if (!etat.sol.includes(o)) return;
  const poseur = trouver(etat, o.poseur);
  ev.push({ type: 'declenchement', objet: o.id, quoi: o.quoi, case: copieCase(o.case) });
  if (poseur?.vivant) appliquerEffets(contexteObjet(etat, o, poseur, ev), o.effets, ciblesTouchees(etat, poseur, o.zone, o.touche, o.origine, o.case));
  retirerObjet(etat, o.id, ev, 'eclate');
}
export function declencherPiege(etat: Etat, p: ObjetSol, c: Acteur, ev: Evenement[]): void {
  etat.sol = etat.sol.filter(o => o !== p);
  ev.push({ type: 'declenchement', objet: p.id, quoi: 'piege', cible: c.id, case: copieCase(p.case) });
  const poseur = trouver(etat, p.poseur);
  if (poseur?.vivant) appliquerEffets(contexteObjet(etat, p, poseur, ev), p.effets, ciblesTouchees(etat, poseur, p.zone, p.touche, p.origine, p.case));
  ev.push({ type: 'disparait', objet: p.id, quoi: 'piege', entite: null, raison: 'declenche', poseur: p.poseur, camp: p.camp });
}
/** Nappes et cases spéciales où se tient `c` : une fois par tour et par combattant. `avant` est appelé avant la première. */
export function nappesPour(etat: Etat, c: Acteur, moment: 'debut' | 'entree' | 'fin', ev: Evenement[], avant?: () => void): void {
  for (const o of etat.sol.filter(o => (o.quoi === 'nappe' || o.quoi === 'case-speciale') && (o.declenche ?? 'debut') === moment)) {
    if (!c.vivant || !c.case || !etat.sol.includes(o) || !o.cases.some(k => meme(k, c.case))) continue;
    if (o.quoi === 'case-speciale' && !o.effets.length) continue;
    const poseur = trouver(etat, o.poseur);
    if (!poseur?.vivant || !filtreTouche(poseur, c, o.touche) || o.declenches[c.id] === etat.tourNumero) continue;
    o.declenches[c.id] = etat.tourNumero;
    if (avant) { avant(); avant = undefined; }
    ev.push({ type: 'declenchement', objet: o.id, quoi: o.quoi, cible: c.id, case: copieCase(c.case) });
    appliquerEffets(contexteObjet(etat, o, poseur, ev), o.effets, [{ c, d: distance(o.case, c.case), case: copieCase(c.case) }]);
  }
}
/** Au début du tour du poseur : les fournées cuisent, les graines germent, le reste s'use. */
export function objetsDebutTour(etat: Etat, c: Acteur, ev: Evenement[]): void {
  for (const o of etat.sol.filter(o => o.poseur === c.id)) {
    if (!c.vivant || !etat.sol.includes(o)) continue;
    if (o.quoi === 'fournee') {
      if (--o.reste <= 0) eclater(etat, o, ev); else ev.push({ type: 'cuisson', objet: o.id, reste: o.reste });
    } else if (o.quoi === 'graine') {
      if (o.reste > 0) o.reste--;
      if (o.reste <= 0) germer(etat, o, c, ev);
    } else {
      if (o.quoi === 'ustensile' && o.effets.length && o.entite) {
        ev.push({ type: 'declenchement', objet: o.id, quoi: 'ustensile', case: copieCase(o.case) });
        appliquerEffets(contexteObjet(etat, o, c, ev), o.effets, ciblesTouchees(etat, c, o.zone, o.touche, o.origine, o.case));
      }
      if (o.tours > 0 && etat.sol.includes(o) && --o.reste <= 0) retirerObjet(etat, o.id, ev, 'fini');
    }
  }
}
/** La graine attend tant que sa case est prise ou qu'il ne reste pas de place de Commis. */
function germer(etat: Etat, o: ObjetSol, c: Acteur, ev: Evenement[]): void {
  if (occupantReel(etat, o.case) || commisDe(etat, c).length >= caracEff(c, 'commis')) return;
  retirerObjet(etat, o.id, ev, 'germe');
  invoquerCommis(etat, c, o.commis ?? GRAINE_VIDE, o.case, ev);
}
/** Le piège de l'autre camp sur cette case, ou null. */
export const piegeEnnemi = (etat: Etat, c: Acteur, cs: Case): ObjetSol | null =>
  etat.sol.find(o => o.quoi === 'piege' && o.camp !== c.camp && meme(o.case, cs)) ?? null;

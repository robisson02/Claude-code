// Lancer un sort : contrôles, cases visables, barre, exécution.
import type { Case } from '../types/commun';
import { apresSort, noterElement } from './boss/crochets';
import type { Brique } from '../types/contenu';
import type { CaseBarre } from '../types/api';
import { copieCase, distance, estCase, meme, pluriel, refus, reussite, typo } from './base';
import { caracEff, commisDe, etatDe, orienter, piegesDe, sortDe, trouver, verifActif } from './combattants';
import { violerCommande } from './commandes';
import { CONST } from './constantes';
import { appliquerEffets, contexte, tirerMaitre } from './effets';
import { casesZone, ciblesTouchees, ligneDeVue, occupantVu, praticable, terrain, vueLibre } from './grille';
import type { Acteur, Etat, Sort } from './interne';
import { objetsDeLaBarre } from './objets';
import { chanceMaitre, correspond, rayonMax } from './sorts';
import { apresAction } from './tour';
import type { Evenement, ResultatAction } from './types';

/** Une brique de ce sort (les « si » compris, sans entrer dans les poses) répond-elle à la question ? */
export function aBrique(effets: Brique[] | undefined, f: (b: Brique) => boolean): boolean {
  return (effets ?? []).some(b => f(b) || (b.type === 'si' && aBrique(b.effets, f)));
}
const deplaceLanceur = (b: Brique): boolean => b.type === 'bond' || b.type === 'echange' || b.type === 'dans-le-dos';
/** Ce qui demande une case libre : piège, graine, Ustensile, fournée à Victuailles, Commis. */
export const occupeLaCase = (b: Brique): boolean =>
  b.type === 'invoque' || (b.type === 'pose' && (b.quoi === 'piege' || b.quoi === 'graine' || b.quoi === 'ustensile' || (b.quoi === 'fournee' && !!b.victuailles)));
/** Réduit au Silence, il ne lui reste que le Coup d'outil (pour un monstre : le premier sort de sa fiche). */
const permisEnSilence = (c: Acteur, sort: Sort): boolean => (c.genre === 'artisan' ? sort.emplacement === 0 : c.sorts[0] === sort);

/** Contrôles qui ne dépendent pas de la case (le bouton se grise). */
export function raisonSort(etat: Etat, c: Acteur, sort: Sort): string | null {
  if (etatDe(c, 'silence') && !permisEnSilence(c, sort)) return c.genre === 'artisan' ? 'Silence : seulement le Coup d\'outil' : 'Silence';
  if (etatDe(c, 'pesant') && aBrique(sort.effets, deplaceLanceur)) return 'Lesté : impossible de bondir ou de changer de place';
  if (c.cm < sort.cm) return 'Pas assez de coups de main (' + sort.cm + ' CM)';
  const r = c.relances[sort.id] || 0, dejaLances = c.interne.tour.lances[sort.id] || 0;
  if (r > 0) return 'Revient dans ' + pluriel(r, 'tour');
  if (sort.parTour > 0 && dejaLances >= sort.parTour) return 'Plus de service pour ce tour';
  let pose = false, piege = false, invoque = false;
  for (const b of sort.effets) { if (b.type === 'pose') { pose = true; if (b.quoi === 'piege') piege = true; } else if (b.type === 'invoque') invoque = true; }
  if (pose && sort.plafondPose) {
    const n = etat.sol.reduce((k, o) => k + (o.poseur === c.id && o.sortId === sort.id ? 1 : 0), 0);
    if (n >= sort.plafondPose) return 'Déjà ' + n + ' posés : plafond atteint';
  }
  if (piege && piegesDe(etat, c) >= CONST.PIEGES_PAR_POSEUR) return 'Déjà ' + CONST.PIEGES_PAR_POSEUR + ' pièges posés';
  if (invoque && commisDe(etat, c).length >= caracEff(c, 'commis')) return 'Plus de place pour un Commis';
  return null;
}

/** Forme du lancer depuis `origine`, ou la raison du refus. */
export function raisonForme(sort: Sort, dx: number, dy: number): string | null {
  if (sort.lancer === 'libre' || (!dx && !dy)) return null;
  if (sort.lancer === 'ligne') return dx && dy ? 'Il faut lancer en ligne' : null;
  if (sort.lancer === 'diagonale') return dx !== dy ? 'Il faut lancer en diagonale' : null;
  return dx && dy && dx !== dy ? 'Il faut lancer en ligne ou en diagonale' : null;
}
/** Ce qui occupe la case visée convient-il ? `o` : le combattant que le lanceur y voit. */
export function raisonCible(etat: Etat, c: Acteur, sort: Sort, cs: Case, o: Acteur | null): string | null {
  switch (sort.cible) {
    case 'ennemi': if (!o || o.camp === c.camp) return 'Il faut viser un ennemi'; break;
    case 'allie': if (!o || o.camp !== c.camp || o.genre === 'ustensile') return 'Il faut viser un allié'; break;
    case 'combattant': if (!o) return 'Il faut viser un combattant'; break;
    case 'caseLibre': if (o || !praticable(etat, cs[0], cs[1])) return 'Il faut viser une case libre'; break;
  }
  if (o && sort.parCible > 0 && (c.interne.tour.cibles[sort.id]?.[o.id] || 0) >= sort.parCible) return 'Déjà servi à cette cible';
  // Refus avant de payer (un ennemi Dérobé, lui, ne se découvre qu'en s'y cognant).
  let piege = false, fournee = false;
  for (const b of sort.effets) {
    if ((o || !praticable(etat, cs[0], cs[1])) && occupeLaCase(b)) return 'Il faut viser une case libre';
    if (b.type === 'pose') { if (b.quoi === 'piege') piege = true; else if (b.quoi === 'fournee' && (b.tours || 0) > 0) fournee = true; }
  }
  if (piege && etat.sol.some(x => x.quoi === 'piege' && x.camp === c.camp && meme(x.case, cs))) return 'Il y a déjà un piège ici';
  // Décision 13 : une seule fournée par case (celle qui éclate tout de suite ne reste pas).
  if (fournee && etat.sol.some(x => x.quoi === 'fournee' && meme(x.case, cs))) return 'Il y a déjà une fournée ici';
  return null;
}
/** Contrôles liés à la case visée. `vue` : grille préparée par grilleVue (sinon calculée). */
export function raisonCase(etat: Etat, c: Acteur, sort: Sort, cs: Case, o: { origine?: Case; vue?: Uint8Array } = {}): string | null {
  const origine = o.origine ?? c.case!;
  if (!estCase(cs) || terrain(etat, cs) !== 'sol') return 'Case hors du terrain';
  const d = distance(origine, cs), dx = Math.abs(cs[0] - origine[0]), dy = Math.abs(cs[1] - origine[1]);
  if (sort.cible === 'soi') { if (d !== 0) return 'Ce sort se lance sur soi'; } else {
    if (d < sort.rayon.min || d > rayonMax(c, sort)) return 'Hors du Rayon';
    const r = raisonForme(sort, dx, dy);
    if (r) return r;
  }
  if (sort.vue && d > 0) {
    const vue = o.vue ? vueLibre(o.vue, etat.carte.largeur, etat.carte.hauteur, origine[0], origine[1], cs[0], cs[1]) : ligneDeVue(etat, origine, cs, c.id);
    if (!vue) return 'Pas de vue';
  }
  let vise = d === 0 ? c : occupantVu(etat, c.camp, cs[0], cs[1]);
  if (vise === c && d > 0) vise = null;
  return raisonCible(etat, c, sort, cs, vise);
}
export const raisonLancer = (etat: Etat, c: Acteur, sort: Sort, cs: Case): string | null => raisonSort(etat, c, sort) ?? raisonCase(etat, c, sort, cs);

const affichee = (raison: string | null): string | null => raison && typo(raison);

export function casesVisables(etat: Etat, id: string, sortId: string): { disponible: boolean; raison: string | null; cases: { case: Case; vue: boolean; visable: boolean; raison: string | null }[] } {
  const c = trouver(etat, id);
  if (!c || !c.vivant || !c.case) return { disponible: false, raison: 'Combattant absent', cases: [] };
  const sort = sortDe(c, sortId);
  if (!sort) return { disponible: false, raison: 'Sort inconnu', cases: [] };
  const r0 = verifActif(etat, id) ?? raisonSort(etat, c, sort), cases: { case: Case; vue: boolean; visable: boolean; raison: string | null }[] = [];
  const max = sort.cible === 'soi' ? 0 : rayonMax(c, sort), min = sort.cible === 'soi' ? 0 : sort.rayon.min;
  for (let dx = -max; dx <= max; dx++) for (let dy = -(max - Math.abs(dx)); dy <= max - Math.abs(dx); dy++) {
    if (Math.abs(dx) + Math.abs(dy) < min) continue;
    const cs: Case = [c.case[0] + dx, c.case[1] + dy];
    if (terrain(etat, cs) !== 'sol') continue;
    const r = raisonCase(etat, c, sort, cs);
    cases.push({ case: cs, vue: r !== 'Pas de vue' && !r?.startsWith('Il faut lancer'), visable: !r && !r0, raison: affichee(r ?? r0) });
  }
  return { disponible: !r0, raison: affichee(r0), cases };
}
/** La barre : les sorts, puis les objets de combat du sac. */
export function barre(etat: Etat, id: string): CaseBarre[] {
  const c = trouver(etat, id);
  if (!c) return [];
  const r0 = verifActif(etat, id);
  const sorts = c.sorts.map((s): CaseBarre => {
    const raison = r0 ?? raisonSort(etat, c, s);
    return {
      id: s.id, nom: s.nom, element: s.element, cm: s.cm, emplacement: s.emplacement ?? -1, rang: s.rang || 1,
      rayon: { min: s.rayon.min, max: rayonMax(c, s), modifiable: s.rayon.modifiable }, disponible: !raison, raison: affichee(raison), relance: c.relances[s.id] || 0,
      lancesCeTour: c.interne.tour.lances[s.id] || 0, parTour: s.parTour, chanceMaitre: chanceMaitre(c, s.maitre)
    };
  });
  return [...sorts, ...objetsDeLaBarre(etat, c, r0)];
}

export function lancer(etat: Etat, id: string, sortId: string, cs?: Case): ResultatAction {
  const r = verifActif(etat, id);
  if (r) return refus(r);
  const c = trouver(etat, id)!, sort = sortDe(c, sortId);
  if (!sort) return refus('Ce sort n\'est pas dans le grimoire de ' + c.nom);
  const ou = cs ?? (sort.cible === 'soi' ? c.case! : cs), r2 = raisonLancer(etat, c, sort, ou as Case);
  if (r2) return refus(r2);
  const ev: Evenement[] = [];
  c.interne.absences = 0;
  executerSort(etat, c, sort, copieCase(ou!), ev);
  apresAction(etat, ev);
  return reussite(ev);
}
/** Le sort part : il est payé, puis ses briques agissent dans l'ordre. Un aperçu force le hasard (etat.interne.apercu). */
export function executerSort(etat: Etat, c: Acteur, sort: Sort, cs: Case, ev: Evenement[]): void {
  const t = c.interne.tour, vise = meme(cs, c.case) ? c : occupantVu(etat, c.camp, cs[0], cs[1]);
  c.cm -= sort.cm;
  t.lances[sort.id] = (t.lances[sort.id] || 0) + 1;
  if (vise) { const n = (t.cibles[sort.id] ??= {}); n[vise.id] = (n[vise.id] || 0) + 1; }
  if (sort.relance > 0) c.relances[sort.id] = sort.relance;
  if (c.genre === 'artisan' && t.lances[sort.id]! > 1) violerCommande(etat, 'une-seule-cuisson', c, ev, c.nom + ' a lancé ' + sort.nom + ' deux fois dans le même tour');
  if (!meme(cs, c.case)) orienter(c, cs);
  const renforts = c.interne.renforts.slice(), force = etat.interne.apercu, maitre = tirerMaitre(etat, chanceMaitre(c, sort.maitre), force), origine = copieCase(c.case!);
  ev.push({ type: 'lancer', id: c.id, sortId: sort.id, nom: sort.nom, element: sort.element, case: copieCase(cs), maitre, cm: sort.cm });
  noterElement(etat, c.id, sort.element);
  if (etatDe(c, 'derobe')) ev.push({ type: 'revele', id: c.id, case: copieCase(c.case!) });
  appliquerEffets(contexte(etat, c, sort, cs, origine, maitre, ev, force, sort), sort.effets, ciblesTouchees(etat, c, sort.zone, sort.touche, origine, cs));
  for (const r of renforts) if (r.fois > 0 && correspond(sort, r.quoi)) r.restant--;
  c.interne.renforts = c.interne.renforts.filter(r => !(r.fois > 0 && r.restant <= 0));
  apresSort(etat, c, sort, cs, origine, maitre, ev);
}
/** Cases touchées par ce sort s'il part de `origine` vers `cs`. */
export const zoneDe = (etat: Etat, c: Acteur, sort: Sort, cs: Case): Case[] => casesZone(etat, sort.zone, c.case!, cs, c.orientation).map(z => z.case);

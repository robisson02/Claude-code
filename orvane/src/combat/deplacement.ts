// La marche : chemins, Rideau, arrivée sur une case.
import type { Case } from '../types/commun';
import type { ApercuDeplacement } from '../types/api';
import { arrondi, cle, copieCase, DIRS, estCase, meme, refus, reussite } from './base';
import { apresDeplacement } from './boss/crochets';
import { caracEff, estActif, etatDe, sommeBonus, trouver, verifActif } from './combattants';
import { violerCommande } from './commandes';
import { CONST } from './constantes';
import { occupantVu, occupantXY, praticable, terrain } from './grille';
import type { Acteur, Etat } from './interne';
import { declencherPiege, nappesPour, piegeEnnemi } from './poses';
import { apresAction } from './tour';
import type { Evenement, ResultatAction } from './types';

type Part = { num: number; den: number };

/** Part gardée en quittant une case : produit des (Faux-fuyant + 5) / (2 × Rideau + 5), en fraction exacte ; null : rien de perdu. */
export function partGardee(etat: Etat, c: Acteur, x: number, y: number): Part | null {
  if (etatDe(c, 'glissant')) return null;
  const R = CONST.RIDEAU;
  let num = 1, den = 1;
  for (const d of DIRS) {
    const o = occupantVu(etat, c.camp, x + d[0], y + d[1]);
    if (!o || o.camp === c.camp || o.genre === 'ustensile') continue;
    const a = Math.max(0, caracEff(c, 'fauxFuyant') + R.ajoutFauxFuyant), b = R.facteurRideau * caracEff(o, 'rideau') + R.ajoutRideau;
    if (a < b) { num *= a; den *= b; }
  }
  return num < den ? { num, den } : null;
}
export function apresRideau(pas: number, cm: number, part: Part | null): { pas: number; cm: number } {
  if (!part) return { pas, cm };
  return { pas: Math.max(CONST.RIDEAU.pasGardes, arrondi(pas * part.num / part.den)), cm: arrondi(cm * part.num / part.den) };
}
/** Pas et CM du moment ; hors de son tour, ceux qu'il aura (sans les retraits). */
function reserves(etat: Etat, c: Acteur): { pas: number; cm: number } {
  return estActif(etat, c) ? { pas: c.pas, cm: c.cm } : { pas: c.pasBase + sommeBonus(c, 'pas'), cm: c.cmBase + sommeBonus(c, 'cm') };
}

/** Ce que coûterait le fait de quitter sa case maintenant. */
export function apercuRideau(etat: Etat, id: string): { auContact: boolean; ennemis: string[]; part: number; pasApres: number; cmApres: number; perte: { cm: number; pas: number }; pris: boolean } {
  const c = trouver(etat, id);
  if (!c || !c.vivant || !c.case) return { auContact: false, ennemis: [], part: 1, pasApres: 0, cmApres: 0, perte: { cm: 0, pas: 0 }, pris: false };
  const part = partGardee(etat, c, c.case[0], c.case[1]), r = reserves(etat, c), apres = apresRideau(r.pas, r.cm, part), ennemis: string[] = [];
  for (const d of DIRS) {
    const o = occupantVu(etat, c.camp, c.case[0] + d[0], c.case[1] + d[1]);
    if (o && o.camp !== c.camp && o.genre !== 'ustensile') ennemis.push(o.id);
  }
  return {
    auContact: ennemis.length > 0, ennemis, part: part ? part.num / part.den : 1, pasApres: apres.pas, cmApres: apres.cm,
    perte: { cm: r.cm - apres.cm, pas: r.pas - apres.pas }, pris: r.pas > 0 && apres.pas <= 0
  };
}

// ---------------------------------------------------------------------------------------------------------------------
// Chemins : étiquettes (Pas, CM) non dominées par case, car la perte au Rideau dépend des Pas qui restent
// ---------------------------------------------------------------------------------------------------------------------

type Perte = { case: Case; cm: number; pas: number; part: number };
export interface Etiquette { x: number; y: number; pas: number; cm: number; cout: number; prec: Etiquette | null; rideau: Perte | null; mort: boolean }

/** Meilleure façon d'aller sur chaque case atteignable : le moins de CM perdus, puis le plus de Pas, puis le chemin le plus court. */
export function planifier(etat: Etat, c: Acteur, o: { sansRideau?: boolean; pas?: number; cm?: number } = {}): Map<number, Etiquette> {
  const largeur = etat.carte.largeur, etiquettes = new Map<number, Etiquette[]>(), meilleur = new Map<number, Etiquette>();
  if (!c.case) return meilleur;
  const depart: Etiquette = { x: c.case[0], y: c.case[1], pas: o.pas ?? c.pas, cm: o.cm ?? c.cm, cout: 0, prec: null, rideau: null, mort: false };
  const file = [depart], cleDepart = depart.y * largeur + depart.x;
  etiquettes.set(cleDepart, [depart]);
  for (let i = 0; i < file.length; i++) {
    const L = file[i]!;
    if (L.mort || L.pas <= 0) continue;
    const part = o.sansRideau ? null : partGardee(etat, c, L.x, L.y), apres = apresRideau(L.pas, L.cm, part);
    if (apres.pas <= 0) continue;   // pris dans le Rideau
    const rideau = part && (apres.pas < L.pas || apres.cm < L.cm) ? { case: [L.x, L.y] as Case, cm: L.cm - apres.cm, pas: L.pas - apres.pas, part: part.num / part.den } : null;
    for (const d of DIRS) {
      const x = L.x + d[0], y = L.y + d[1];
      if (!praticable(etat, x, y)) continue;
      const occ = occupantVu(etat, c.camp, x, y);
      if (occ && occ !== c) continue;
      const N: Etiquette = { x, y, pas: apres.pas - 1, cm: apres.cm, cout: L.cout + 1, prec: L, rideau, mort: false }, k = y * largeur + x;
      let liste = etiquettes.get(k);
      if (!liste) etiquettes.set(k, liste = []);
      if (liste.some(e => !e.mort && e.pas >= N.pas && e.cm >= N.cm && (e.pas > N.pas || e.cm > N.cm || e.cout <= N.cout))) continue;
      for (const e of liste) if (N.pas >= e.pas && N.cm >= e.cm) e.mort = true;
      liste.push(N);
      file.push(N);
    }
  }
  for (const [k, liste] of etiquettes) {
    if (k === cleDepart) continue;
    let b: Etiquette | null = null;
    for (const e of liste) {
      if (e.mort) continue;
      if (!b || e.cm > b.cm || (e.cm === b.cm && (e.pas > b.pas || (e.pas === b.pas && e.cout < b.cout)))) b = e;
    }
    if (b) meilleur.set(k, b);
  }
  return meilleur;
}
export function cheminDe(L: Etiquette): Case[] {
  const chemin: Case[] = [];
  for (let e: Etiquette | null = L; e; e = e.prec) chemin.unshift([e.x, e.y]);
  return chemin;
}
function decrire(L: Etiquette): ApercuDeplacement {
  const perte = { cm: 0, pas: 0 }, rideau: Perte[] = [];
  for (let e: Etiquette | null = L; e; e = e.prec) if (e.rideau) { perte.cm += e.rideau.cm; perte.pas += e.rideau.pas; rideau.unshift(e.rideau); }
  return { ok: true, case: [L.x, L.y], cout: L.cout, chemin: cheminDe(L), pasRestants: L.pas, cmRestants: L.cm, perte, rideau };
}

/** `sansRideau` : la portée sans la perte au Rideau, pour griser les cases devenues hors d'atteinte. */
export function deplacementsPossibles(etat: Etat, id: string, o: { sansRideau?: boolean } = {}): ApercuDeplacement[] {
  const c = trouver(etat, id);
  if (!c || !c.vivant || !c.case || etat.phase === 'fin' || etatDe(c, 'enracine')) return [];
  return [...planifier(etat, c, { ...reserves(etat, c), sansRideau: o.sansRideau }).values()].map(decrire);
}
function versCase(etat: Etat, c: Acteur, cs: Case): Etiquette | string {
  if (!estCase(cs)) return 'Case invalide';
  if (etatDe(c, 'enracine')) return 'Enraciné : impossible de marcher ce tour';
  if (c.pas <= 0) return 'Plus de Pas';
  if (meme(cs, c.case)) return 'Déjà sur cette case';
  if (terrain(etat, cs) !== 'sol' || !praticable(etat, cs[0], cs[1])) return 'On ne marche pas là';
  const k = cs[1] * etat.carte.largeur + cs[0], L = planifier(etat, c).get(k);
  if (L) return L;
  if (apercuRideau(etat, c.id).pris) return 'Pris dans le Rideau';
  return planifier(etat, c, { sansRideau: true }).has(k) ? 'Case hors d\'atteinte (Rideau)' : 'Case hors d\'atteinte';
}
export function apercuDeplacement(etat: Etat, id: string, cs: Case): ApercuDeplacement | { ok: false; raison: string } {
  const r = verifActif(etat, id), L = r ?? versCase(etat, trouver(etat, id)!, cs);
  return typeof L === 'string' ? refus(L) : decrire(L);
}
export function deplacer(etat: Etat, id: string, cs: Case): ResultatAction {
  const r = verifActif(etat, id);
  if (r) return refus(r);
  const c = trouver(etat, id)!, L = versCase(etat, c, cs), ev: Evenement[] = [];
  if (typeof L === 'string') return refus(L);
  c.interne.absences = 0;
  marcher(etat, c, cheminDe(L), ev);
  apresAction(etat, ev);
  return reussite(ev);
}

function marcher(etat: Etat, c: Acteur, chemin: Case[], ev: Evenement[]): void {
  let segment = [copieCase(c.case!)];
  const trajet = [copieCase(c.case!)];
  const vider = () => { if (segment.length > 1) ev.push({ type: 'deplacement', id: c.id, chemin: segment }); segment = c.case ? [copieCase(c.case)] : []; };
  for (const v of chemin.slice(1)) {
    const apres = apresRideau(c.pas, c.cm, partGardee(etat, c, c.case![0], c.case![1]));
    if (apres.pas <= 0) { vider(); ev.push({ type: 'bute', id: c.id, case: copieCase(c.case!), rideau: true }); break; }
    if (apres.pas < c.pas || apres.cm < c.cm) {
      vider();
      ev.push({ type: 'rideau', id: c.id, case: copieCase(c.case!), cmPerdus: c.cm - apres.cm, pasPerdus: c.pas - apres.pas });
      c.pas = apres.pas; c.cm = apres.cm;
    }
    const o = occupantXY(etat, v[0], v[1]);
    if (o && o !== c) {
      vider();
      ev.push({ type: 'bute', id: c.id, case: copieCase(v), contre: o.id });
      if (etatDe(o, 'derobe')) ev.push({ type: 'revele', id: o.id, case: copieCase(o.case!) });
      break;
    }
    c.orientation = [v[0] - c.case![0], v[1] - c.case![1]];
    c.pas--;
    c.case = copieCase(v);
    segment.push(copieCase(v));
    trajet.push(copieCase(v));
    c.interne.tour.pasMarches++;
    if (entreeCase(etat, c, ev, vider) || !c.vivant) break;
  }
  vider();
  const n = c.interne.tour.pasMarches;
  if (c.genre === 'artisan' && n > 1) violerCommande(etat, 'plan-de-travail', c, ev, c.nom + ' a marché ' + n + ' Pas dans le même tour');
  apresDeplacement(etat, c, ev, trajet);
}

/** Un combattant arrive sur une case (marche, poussée, bond…). Vrai s'il doit s'arrêter (piège). `avant` : à appeler avant tout effet. */
export function entreeCase(etat: Etat, c: Acteur, ev: Evenement[], avant?: () => void): boolean {
  if (!c.vivant || !c.case || c.genre === 'ustensile') return false;
  const p = piegeEnnemi(etat, c, c.case);
  if (p) { avant?.(); declencherPiege(etat, p, c, ev); return true; }
  nappesPour(etat, c, 'entree', ev, avant);
  return false;
}
/** Clé d'une case, pour les tables des mécaniques. */
export { cle };

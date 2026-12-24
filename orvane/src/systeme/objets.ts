// Les objets possédés : fiches, jets, qualité, prix, et les listes qui les rangent (sac, garde-manger).
import { D } from '../donnees';
import { creerAlea } from '../noyau/alea';
import type { CaracObjet, ObjetDef } from '../types/contenu';
import type { Artisan, Compte, InstanceObjet } from '../types/etat';
import { CARACS_FIXES, ELEVAGE, JET, PILE_MAX, POIDS, PRIX_JET } from './constantes';
import { borner, compteCourant, entrees, graineNeuve, quantite } from './outils';
import { changement } from './signaux';

export type Stats = Partial<Record<CaracObjet, number>>;

export const defObjet = (ref: string): ObjetDef | null => (D.existe('objet', ref) ? D.objet(ref) : null);
/** Fiche d'un objet. Un objet retiré du jeu garde une fiche lisible, au lieu de faire planter l'écran. */
export const objet = (ref: string): ObjetDef => defObjet(ref) ?? {
  id: ref, nom: 'Objet oublié', type: 'divers', niveau: 1, prix: 0, texte: 'Personne ne sait plus à quoi cela servait.', icone: { forme: 'carton', couleurs: ['#B8A98F'] }
};

export function additionner(total: Stats, plus: Stats | undefined): Stats {
  for (const [c, v] of entrees(plus)) total[c] = (total[c] ?? 0) + v;
  return total;
}
export const poids = (stats: Stats): number => entrees(stats).reduce((s, [c, v]) => s + (POIDS[c] ?? 0) * v, 0);

// ---------------------------------------------------------------------------------------------------------------------
// Jets
// ---------------------------------------------------------------------------------------------------------------------

/** Un exemplaire : l'équipement reçoit son jet, tiré dans les fourchettes de sa fiche. Même graine, même jet. */
export function tirerObjet(ref: string, graine: number | string = graineNeuve(compteCourant(), ref)): InstanceObjet {
  const plages = defObjet(ref)?.equipement?.stats;
  if (!plages) return { uid: ref, ref, n: 1 };
  const alea = creerAlea(`${ref}/${graine}`), stats: Stats = {};
  for (const [c, [a, b]] of entrees(plages)) stats[c] = alea.entier(Math.min(a, b), Math.max(a, b));
  return { uid: `${ref}#${alea.entier(0, 0x7fffffff).toString(36)}`, ref, n: 1, stats };
}
/** n exemplaires : une seule pile, ou n équipements chacun avec son jet. Rien si l'objet n'existe pas. */
export function creerObjets(ref: string, n: number, graine: string = graineNeuve(compteCourant(), ref)): InstanceObjet[] {
  const def = defObjet(ref), combien = quantite(n);
  if (!def || !combien) return [];
  if (!def.equipement) return [{ uid: ref, ref, n: combien }];
  return Array.from({ length: combien }, (_, i) => tirerObjet(ref, `${graine}/${i}`));
}

const jet = (inst: InstanceObjet): Stats => inst.stats ? { ...inst.stats } : Object.fromEntries(entrees(defObjet(inst.ref)?.equipement?.stats).map(([c, [a, b]]) => [c, Math.round((a + b) / 2)]));
/** Le jet et les épices, sans ce que les repas ajoutent. Un exemplaire sans jet (sauvegarde abîmée) compte à la moyenne. */
export function jetEpice(inst: InstanceObjet): Stats {
  if (!defObjet(inst.ref)?.equipement?.stats) return {};
  const total = jet(inst);
  for (const e of inst.epices ?? []) total[e.carac] = (total[e.carac] ?? 0) + e.valeur;
  return total;
}
/** Une mascotte ou une monture : elle mange, et elle grandit. */
export const estBete = (def: ObjetDef | null): boolean => def?.equipement?.emplacement === 'mascotte' || def?.equipement?.emplacement === 'monture';
/** Combien de fois une bête a grandi, d'après ce qu'elle a mangé (0 à 5). */
export const croissanceBete = (inst: InstanceObjet): number => ELEVAGE.repas.filter(n => (inst.repas ?? 0) >= n).length;
/** Ce que ses repas ajoutent au jet d'une bête. Les Coups de main, les Pas, le Rayon et les Commis ne grandissent pas. */
export function gainDesRepas(inst: InstanceObjet, fois = croissanceBete(inst)): Stats {
  const plus: Stats = {};
  if (fois) for (const [c, v] of entrees(jet(inst))) if (v > 0 && !CARACS_FIXES.includes(c)) { const n = Math.max(fois === ELEVAGE.repas.length ? 1 : 0, Math.round(v * ELEVAGE.parEtape * fois)); if (n) plus[c] = n; }
  return plus;
}
/** Caractéristiques réelles : le jet, les épices, et les repas d'une bête. */
export const statsObjet = (inst: InstanceObjet): Stats => additionner(jetEpice(inst), inst.repas ? gainDesRepas(inst) : undefined);
/** Où se place le jet entre le plus bas (0) et le plus haut (1), selon le poids de chaque caractéristique, sans les épices ; null si rien n'y varie. */
function placeDuJet(inst: InstanceObjet): number | null {
  const plages = defObjet(inst.ref)?.equipement?.stats;
  let obtenu = 0, possible = 0;
  for (const [c, [a, b]] of entrees(plages)) {
    if (a >= b) continue;
    const v = inst.stats ? inst.stats[c] ?? a : (a + b) / 2;
    obtenu += POIDS[c] * (borner(v, a, b) - a);
    possible += POIDS[c] * (b - a);
  }
  return possible ? obtenu / possible : null;
}
/** Qualité du jet, de 0 (au plus bas partout) à 1 (au plus haut partout, ou rien à tirer). */
export const qualiteJet = (inst: InstanceObjet): number => placeDuJet(inst) ?? 1;
/** Budget d'un objet : le poids de ses valeurs nominales (le milieu d'une fourchette vaut 95 % de la valeur nominale). */
export function budgetObjet(def: ObjetDef): number {
  const nominal: Stats = {};
  for (const [c, [a, b]] of entrees(def.equipement?.stats)) nominal[c] = a === b ? a : (a + b) / (JET.min + JET.max);
  return poids(nominal);
}
/** Valeur d'un exemplaire en Blé : le prix de référence, corrigé pour l'équipement par son jet et ses épices. */
export function prixObjet(inst: InstanceObjet): number {
  const def = objet(inst.ref);
  if (!def.equipement || def.prix <= 0) return Math.max(0, def.prix);
  const budget = budgetObjet(def), epices = poids(Object.fromEntries((inst.epices ?? []).map(e => [e.carac, e.valeur]))), jet = placeDuJet(inst);
  return Math.max(1, Math.round(def.prix * ((jet === null ? 1 : PRIX_JET.min + PRIX_JET.ecart * jet) + (budget > 0 ? epices / budget : 0) + ELEVAGE.parEtape * croissanceBete(inst))));
}

// ---------------------------------------------------------------------------------------------------------------------
// Listes d'objets
// ---------------------------------------------------------------------------------------------------------------------

/** Range un objet dans une liste : les piles se fondent, chaque équipement garde un uid unique. Renvoie la ligne, ou null si l'objet n'existe pas. */
export function ranger(liste: InstanceObjet[], inst: InstanceObjet, uidPris: (uid: string) => boolean = () => false): InstanceObjet | null {
  const def = defObjet(inst.ref), n = quantite(inst.n);
  if (!def || !n) return null;
  if (!def.equipement) {
    const pile = liste.find(o => o.ref === inst.ref);
    if (pile) { pile.n = Math.min(PILE_MAX, pile.n + n); return pile; }
    liste.push({ uid: inst.ref, ref: inst.ref, n });
    return liste[liste.length - 1]!;
  }
  const pris = (uid: string) => liste.some(o => o.uid === uid) || uidPris(uid), base = inst.uid || inst.ref;
  let uid = base;
  for (let i = 2; pris(uid); i++) uid = `${base}-${i}`;
  inst.uid = uid;
  liste.push({ ...inst, n: 1 });
  return liste[liste.length - 1]!;
}
/** Retire n exemplaires d'une ligne et les renvoie, ou null (sans rien toucher) s'il n'y en a pas assez. */
export function sortir(liste: InstanceObjet[], uid: string, n: number): InstanceObjet | null {
  const i = liste.findIndex(o => o.uid === uid), ligne = liste[i], combien = quantite(n);
  if (!ligne || !combien || ligne.n < combien) return null;
  if (ligne.n === combien) liste.splice(i, 1);
  else ligne.n -= combien;
  const { nouveau: _, ...reste } = ligne;
  return { ...reste, n: combien };
}

// ---------------------------------------------------------------------------------------------------------------------
// Le sac
// ---------------------------------------------------------------------------------------------------------------------

const porte = (artisan: Artisan) => (uid: string) => Object.values(artisan.equipement).some(o => o?.uid === uid);

/** Met un objet au sac, sans rien annoncer : pour les actions qui en font plus. */
export function mettreAuSac(compte: Compte | null, artisan: Artisan, inst: InstanceObjet, nouveau = true): boolean {
  const ligne = ranger(artisan.sac, inst, porte(artisan));
  if (!ligne) return false;
  if (nouveau) ligne.nouveau = true;
  if (compte) compte.objetsVus[inst.ref] = true;
  return true;
}
export function retirerObjet(artisan: Artisan, uid: string, n: number): boolean {
  if (!sortir(artisan.sac, uid, n)) return false;
  changement('objet', artisan);
  return true;
}
export const compter = (artisan: Artisan, ref: string): number => artisan.sac.reduce((s, o) => s + (o.ref === ref ? o.n : 0), 0);

/** Retire n exemplaires d'un objet : ceux sans épice d'abord, puis les moins bons jets. Faux, sans rien toucher, s'il en manque. */
export function consommer(artisan: Artisan, ref: string, n: number): boolean {
  if (!quantite(n) || compter(artisan, ref) < n) return false;
  let reste = n;
  for (const o of artisan.sac.filter(x => x.ref === ref).sort((a, b) => (a.epices?.length ?? 0) - (b.epices?.length ?? 0) || qualiteJet(a) - qualiteJet(b))) {
    const pris = Math.min(reste, o.n);
    sortir(artisan.sac, o.uid, pris);
    reste -= pris;
    if (!reste) break;
  }
  return true;
}
/** L'écran a montré ces objets : ils ne sont plus « nouveaux ». */
export function marquerVus(artisan: Artisan, uids: readonly string[] = artisan.sac.map(o => o.uid)): void {
  let change = false;
  for (const o of artisan.sac) if (o.nouveau && uids.includes(o.uid)) { delete o.nouveau; change = true; }
  if (change) changement('objets-vus', artisan);
}

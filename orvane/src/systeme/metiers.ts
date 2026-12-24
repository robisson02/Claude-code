// Les métiers : récolte sur les cartes, fabrication à l'établi, expérience de métier (1 à 200, comme les artisans).
import { D } from '../donnees';
import { monde } from '../monde';
import type { Resultat } from '../types/api';
import type { MetierDef, MetierId, RecetteDef, RessourceRecolteDef } from '../types/contenu';
import type { Artisan, Compte, InstanceObjet } from '../types/etat';
import { bonusDuJour } from './calendrier';
import { COUP_DOEIL, LOT_FABRICATION_MAX, METIERS, NIVEAU_MAX, RECOLTE_EN_PLUS, XP_METIER } from './constantes';
import { recevoir, signalerPour } from './evenements';
import { compter, consommer, creerObjets, defObjet, tirerObjet } from './objets';
import { QUANTITE_INVALIDE, aleaNeuf, entier, graineNeuve, quantite, refus } from './outils';
import { changement, grouper } from './signaux';
import { aideTenue } from './tenues';

export const metier = (id: MetierId): MetierDef => D.tout.metiers.find(m => m.id === id) ?? {
  id, nom: METIERS[id]?.nom ?? 'Métier oublié', genre: METIERS[id]?.genre ?? 'recolte', texte: '', icone: { forme: 'panier', couleurs: ['#B07A3E'] }
};
export const nomMetier = (id: MetierId): string => metier(id).nom;

// ---------------------------------------------------------------------------------------------------------------------
// Expérience
// ---------------------------------------------------------------------------------------------------------------------

/** XP pour passer du niveau n de métier au suivant : de 4 récoltes de ce niveau (au début) à 29 (à la fin). */
export const xpMetierPourMonter = (n: number): number => Math.round((XP_METIER.actions + n / XP_METIER.parNiveau) * (XP_METIER.base + n));
const TOTAUX = [0, 0];
for (let n = 1; n <= NIVEAU_MAX; n++) TOTAUX[n + 1] = TOTAUX[n]! + xpMetierPourMonter(n);
/** XP totale de métier qu'il faut pour être de ce niveau. */
export const xpMetierNiveau = (niveau: number): number => TOTAUX[Math.min(NIVEAU_MAX + 1, Math.max(1, Math.round(niveau) || 1))]!;
export function niveauPourXpMetier(xp: number): number {
  let n = 1;
  while (n < NIVEAU_MAX && xp >= xpMetierNiveau(n + 1)) n++;
  return n;
}
/** Tout le monde connaît tous les métiers, au niveau 1 pour commencer. */
export const niveauMetier = (artisan: Artisan, id: MetierId): number => artisan.metiers[id]?.niveau ?? 1;
export function progresMetier(artisan: Artisan, id: MetierId): { niveau: number; xp: number; total: number; part: number } {
  const niveau = niveauMetier(artisan, id), debut = xpMetierNiveau(niveau), total = xpMetierNiveau(niveau + 1) - debut;
  const xp = niveau >= NIVEAU_MAX ? total : Math.max(0, Math.min(total, (artisan.metiers[id]?.xp ?? 0) - debut));
  return { niveau, xp, total, part: xp / total };
}
/** Ajoute de l'XP de métier telle quelle ; renvoie les niveaux gagnés. */
export function gagnerXpMetier(compte: Compte, artisan: Artisan, id: MetierId, xp: number): number {
  const gain = entier(xp, 0), avant = niveauMetier(artisan, id);
  if (!METIERS[id] || !gain || avant >= NIVEAU_MAX) return 0;
  return grouper('metier', () => {
    const total = Math.min(xpMetierNiveau(NIVEAU_MAX), Math.max(artisan.metiers[id]?.xp ?? 0, xpMetierNiveau(avant)) + gain);
    const niveau = Math.max(avant, niveauPourXpMetier(total));
    artisan.metiers[id] = { niveau, xp: total };
    changement('metier', artisan);
    if (niveau > avant) signalerPour(compte, [artisan], { type: 'metier', metier: id, niveau });
    return niveau - avant;
  });
}

// ---------------------------------------------------------------------------------------------------------------------
// Récolte
// ---------------------------------------------------------------------------------------------------------------------

export function peutRecolter(artisan: Artisan, ressource: RessourceRecolteDef): Resultat {
  const niveau = niveauMetier(artisan, ressource.metier);
  return niveau >= ressource.niveau ? { ok: true } : refus(`« ${ressource.nom} » demande le métier ${nomMetier(ressource.metier)} au niveau ${ressource.niveau} (tu es au niveau ${niveau}).`);
}
/** Chance de double récolte ; la tenue du métier s'ajoute par-dessus. */
export const coupDoeil = (artisan: Artisan, ressource: RessourceRecolteDef): number =>
  Math.min(COUP_DOEIL.max, COUP_DOEIL.base + COUP_DOEIL.parNiveau * Math.max(0, niveauMetier(artisan, ressource.metier) - ressource.niveau)) + aideTenue(artisan, ressource.metier).double / 100;
/** XP de métier d'une action, avec le rythme choisi dans les réglages et l'aide de la tenue. */
const xpAvecTenue = (compte: Compte, artisan: Artisan, id: MetierId, xp: number): number => Math.round(xp * compte.options.rythmeXp * (1 + aideTenue(artisan, id).xp / 100));

export function recolter(compte: Compte, artisan: Artisan, carteId: string, uid: string): { ok: boolean; raison?: string; objets?: InstanceObjet[]; xp?: number; niveaux?: number; doublon?: boolean } {
  const point = D.existe('carte', carteId) ? monde.pointsDeRecolte(compte, carteId).find(p => p.uid === uid) : undefined;
  if (!point || !defObjet(point.ressource.objet)) return refus('Il n\'y a rien à récolter ici.');
  const r = point.ressource, peut = peutRecolter(artisan, r);
  if (!peut.ok) return refus(peut.raison!);
  if (!point.pleine) return refus(`« ${r.nom} » repousse encore. Reviens un peu plus tard.`);
  return grouper('recolte', () => {
    const alea = aleaNeuf(compte, `recolte/${carteId}/${uid}`), jour = bonusDuJour(compte);
    const brut = (alea.entier(r.quantite[0], r.quantite[1]) + Math.floor((niveauMetier(artisan, r.metier) - r.niveau) / RECOLTE_EN_PLUS)) * (jour?.type === 'recolte' ? 1 + jour.pct / 100 : 1);
    const doublon = alea.chance(coupDoeil(artisan, r)), n = Math.max(1, Math.floor(brut + alea.suivant())) * (doublon ? 2 : 1);
    (compte.monde.recoltes[carteId] ??= {})[point.case.join(',')] = compte.monde.temps + r.repousse;
    const objets = recevoir(compte, artisan, creerObjets(r.objet, n)), xp = xpAvecTenue(compte, artisan, r.metier, XP_METIER.base + r.niveau);
    const niveaux = gagnerXpMetier(compte, artisan, r.metier, xp);
    signalerPour(compte, [artisan], { type: 'recolte', ressource: r.id, metier: r.metier, n });
    return { ok: true, objets, xp, niveaux, doublon };
  });
}

// ---------------------------------------------------------------------------------------------------------------------
// Fabrication
// ---------------------------------------------------------------------------------------------------------------------

/** Ingrédients pour n fabrications, sans doublon. */
function besoins(recette: RecetteDef, n: number): Map<string, number> {
  const b = new Map<string, number>();
  for (const i of recette.ingredients) b.set(i.objet, (b.get(i.objet) ?? 0) + i.n * n);
  return b;
}
const manques = (artisan: Artisan, recette: RecetteDef, n: number): { objet: string; n: number }[] =>
  [...besoins(recette, n)].map(([objet, faut]) => ({ objet, n: faut - compter(artisan, objet) })).filter(m => m.n > 0);

/** Recettes d'un métier, par niveau. `possible` : combien on peut en faire tout de suite ; `manque` : pour en faire une. */
export function recettes(artisan: Artisan, id: MetierId): { recette: RecetteDef; possible: number; niveauOk: boolean; manque: { objet: string; n: number }[] }[] {
  const niveau = niveauMetier(artisan, id);
  return D.tout.recettes.filter(r => r.metier === id && defObjet(r.objet)).sort((a, b) => a.niveau - b.niveau || a.id.localeCompare(b.id)).map(recette => {
    const niveauOk = niveau >= recette.niveau, lots = [...besoins(recette, 1)].map(([o, n]) => Math.floor(compter(artisan, o) / n));
    return { recette, niveauOk, possible: niveauOk && lots.length ? Math.min(...lots) : 0, manque: manques(artisan, recette, 1) };
  });
}
export const xpRecette = (r: RecetteDef): number => (r.xp > 0 ? r.xp : Math.round((XP_METIER.base + r.niveau) * r.ingredients.length / 2));

/** L'XP que rapporte une fabrication à cet artisan. */
export const xpFabrication = (compte: Compte, artisan: Artisan, r: RecetteDef): number => xpAvecTenue(compte, artisan, r.metier, xpRecette(r));
/** Le tour de main sur une pièce : chaque valeur garde le meilleur de deux jets. */
function rejouer(o: InstanceObjet, graine: string): void {
  const autre = tirerObjet(o.ref, graine).stats;
  if (o.stats && autre) for (const [k, v] of Object.entries(autre) as [keyof typeof autre, number][]) o.stats[k] = Math.max(o.stats[k] ?? v, v);
}

/** `tours` : combien de fois le tour de main a joué (tenue de métier) : une fabrication offerte, ou une pièce au meilleur de deux jets. */
export function fabriquer(compte: Compte, artisan: Artisan, id: string, n: number): { ok: boolean; raison?: string; objets?: InstanceObjet[]; xp?: number; niveaux?: number; tours?: number } {
  const recette = D.existe('recette', id) ? D.recette(id) : null, combien = quantite(n);
  if (!recette || !defObjet(recette.objet) || !recette.ingredients.length) return refus('Cette recette n\'existe plus.');
  if (!combien) return refus(QUANTITE_INVALIDE);
  if (combien > LOT_FABRICATION_MAX) return refus(`Pas plus de ${LOT_FABRICATION_MAX} à la fois.`);
  const niveau = niveauMetier(artisan, recette.metier);
  if (niveau < recette.niveau) return refus(`Cette recette demande le métier ${nomMetier(recette.metier)} au niveau ${recette.niveau} (tu es au niveau ${niveau}).`);
  const manque = manques(artisan, recette, combien);
  if (manque.length) return refus(`Il manque : ${manque.map(m => `${m.n} × « ${defObjet(m.objet)?.nom ?? 'un ingrédient introuvable'} »`).join(', ')}.`);
  return grouper('fabrication', () => {
    for (const [o, k] of besoins(recette, combien)) consommer(artisan, o, k);
    const chance = aideTenue(artisan, recette.metier).double / 100, alea = chance ? aleaNeuf(compte, `tour-de-main/${id}`) : null;
    let tours = 0;
    for (let i = 0; alea && i < combien; i++) if (alea.chance(chance)) tours++;
    const pieces = !!defObjet(recette.objet)!.equipement, total = (combien + (pieces ? 0 : tours)) * Math.max(1, recette.quantite), graine = graineNeuve(compte, `fabrication/${id}`), sortis = creerObjets(recette.objet, total, graine);
    if (pieces) sortis.slice(0, tours).forEach((o, i) => rejouer(o, `${graine}/tour/${i}`));
    const objets = recevoir(compte, artisan, sortis), xp = xpFabrication(compte, artisan, recette) * combien;
    const niveaux = gagnerXpMetier(compte, artisan, recette.metier, xp);
    signalerPour(compte, [artisan], { type: 'fabrication', objet: recette.objet, metier: recette.metier, n: total });
    return { ok: true, objets, xp, niveaux, tours };
  });
}

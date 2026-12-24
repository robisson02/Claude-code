// Les combattants : création, recherche, caractéristiques en cours (bonus et états compris).
import type { Case, Element, ElementSort } from '../types/commun';
import type { CaracBonus, EtatId } from '../types/contenu';
import { CONST } from './constantes';
import type { Acteur, Etat, EtatPose, InterneCombattant, Sort, TourEnCours } from './interne';
import type { ArtisanCombat, Camp, Combattant, GenreCombattant } from './types';

export const tourVide = (): TourEnCours => ({ lances: {}, cibles: {}, pasMarches: 0, objets: 0, caseDebut: null });
export const zero5 = (): Record<Element, number> => ({ F: 0, E: 0, T: 0, S: 0, C: 0 });

export interface Creation {
  id: string;
  nom?: string;
  genre: GenreCombattant;
  camp: Camp;
  niveau?: number;
  victuaillesMax: number;
  victuailles?: number;
  cm?: number;
  pas?: number;
  carac?: Partial<ArtisanCombat['carac']>;
  affinites?: Partial<Record<Element, number>>;
  conservation?: Partial<Record<ElementSort, number>>;
  sorts?: Sort[];
  objets?: Record<string, number>;
  interne?: Partial<InterneCombattant>;
}
type Options = Partial<Pick<Combattant, 'classe' | 'monstre' | 'maitre' | 'controle' | 'comportement' | 'boss' | 'dessin' | 'taille'>>;

export function nouveauCombattant(o: Creation & Options): Acteur {
  const sorts = o.sorts ?? [], relances: Record<string, number> = {};
  for (const s of sorts) if (s.relanceInitiale) relances[s.id] = s.relanceInitiale;
  return {
    id: o.id, nom: o.nom || o.id, genre: o.genre, camp: o.camp, niveau: o.niveau || 1,
    classe: o.classe ?? null, monstre: o.monstre ?? null, maitre: o.maitre ?? null,
    case: null, orientation: [1, 0], vivant: true,
    victuailles: Math.min(o.victuaillesMax, o.victuailles ?? o.victuaillesMax), victuaillesMax: o.victuaillesMax, entame: 0,
    cm: 0, pas: 0, cmBase: o.cm || 0, pasBase: o.pas || 0,
    carac: {
      rayon: 0, levure: 0, remontant: 0, coupDeMaitre: 0, ouverture: 0, rideau: 0, fauxFuyant: 0, commis: CONST.DEPART.commis,
      ristourne: 0, savoirFaire: 0, ...(o.carac ?? {})
    },
    affinites: { ...zero5(), ...(o.affinites ?? {}) },
    conservation: { ...zero5(), N: 0, ...(o.conservation ?? {}) },
    sorts, etats: [], bonus: [], boucliers: [], relances,
    objets: { ...(o.objets ?? {}) },
    controle: o.controle ?? 'ia', comportement: o.comportement ?? 'colle', boss: !!o.boss,
    dessin: o.dessin ?? null, taille: o.taille ?? 1,
    interne: {
      tour: tourVide(), retraits: { cm: 0, pas: 0 }, attente: { cm: 0, pas: 0 }, cmEnPlus: 0, renforts: [], entameSpeciale: null,
      toursJoues: 0, derniereCaseDebut: null, absences: 0, pret: false, abandon: false, joue: true, multDegats: 1,
      plafondConservation: CONST.CONSERVATION.artisan, objet: null, xp: 0, ble: 0, butin: [], renfortBoss: false, mecanique: null,
      reference: null, masque: null, interet: 1, objetsUtilises: {}, ...(o.interne ?? {})
    }
  };
}

export function trouver(etat: Etat, id: string | null | undefined): Acteur | null {
  if (id == null) return null;
  for (const c of etat.combattants) if (c.id === id) return c;
  return null;
}
export function etatDe(c: { etats: EtatPose[] }, nom: EtatId): EtatPose | null {
  for (const e of c.etats) if (e.etat === nom) return e;
  return null;
}
export const sortDe = (c: Acteur, id: string | null): Sort | null => c.sorts.find(s => s.id === id) ?? null;
export function sommeBonus(c: Acteur, carac: CaracBonus): number {
  let v = 0;
  for (const b of c.bonus) if (b.carac === carac) v += b.valeur;
  return v;
}
/** Caractéristique avec les bonus du moment (et la Marée haute pour le Rayon). */
export function caracEff(c: Acteur, nom: keyof ArtisanCombat['carac']): number {
  let v = (c.carac[nom] || 0) + sommeBonus(c, nom as CaracBonus);
  if (nom === 'rayon' && etatDe(c, 'maree-haute')) v += CONST.ETATS['maree-haute'].rayon!;
  return v;
}
export function conservationEff(c: Acteur, el: ElementSort): number {
  let v = (c.conservation[el] || 0) + sommeBonus(c, 'conservation');
  const a = etatDe(c, 'attendri');
  if (a) v -= CONST.ETATS.attendri.conservation![Math.min(a.couches, CONST.ETATS.attendri.max)]!;
  return Math.max(CONST.CONSERVATION.minimum, Math.min(c.interne.plafondConservation, v));
}
export const maxVictuailles = (c: Acteur): number => c.victuaillesMax - c.entame;
/** Le Glaçage se compte en couches encore entières : un bouclier qui cède ou qui expire emporte la sienne. */
export function compterCouches(c: Acteur): void {
  const e = etatDe(c, 'nappe'), n = c.boucliers.reduce((t, b) => t + (b.glace ? 1 : 0), 0);
  if (e && n) e.couches = Math.min(CONST.ETATS.nappe.max, n);
}
export const bouclierTotal = (c: { boucliers: { restant: number }[] }): number => c.boucliers.reduce((t, b) => t + b.restant, 0);
export const partEntame = (c: Acteur): number =>
  (c.interne.entameSpeciale ? Math.min(CONST.ENTAME.maxPct, c.interne.entameSpeciale.part) : CONST.ENTAME.pct);

export const commisDe = (etat: Etat, m: Acteur): Acteur[] => etat.combattants.filter(k => k.vivant && k.genre === 'commis' && k.maitre === m.id);
export const placesCommis = (etat: Etat, m: Acteur): number => caracEff(m, 'commis') - commisDe(etat, m).length;
export const piegesDe = (etat: Etat, m: Acteur): number => etat.sol.reduce((n, o) => n + (o.quoi === 'piege' && o.poseur === m.id ? 1 : 0), 0);
export const vivantsDe = (etat: Etat, camp: Camp): Acteur[] => etat.combattants.filter(c => c.vivant && c.camp === camp && c.genre !== 'ustensile');
/** Combien sont venus au combat (tombés compris, renforts d'un boss exclus). */
export const nombre = (etat: Etat, genre: GenreCombattant): number =>
  etat.combattants.reduce((n, c) => n + (c.genre === genre && !c.interne.renfortBoss ? 1 : 0), 0);

export function orienter(c: Acteur, vers: Case): void {
  if (!c.case) return;
  const dx = vers[0] - c.case[0], dy = vers[1] - c.case[1];
  if (!dx && !dy) return;
  c.orientation = Math.abs(dx) >= Math.abs(dy) ? [dx > 0 ? 1 : -1, 0] : [0, dy > 0 ? 1 : -1];
}

// ---------------------------------------------------------------------------------------------------------------------
// Qui joue
// ---------------------------------------------------------------------------------------------------------------------

export function acteurActif(etat: Etat): Acteur | null {
  if (etat.phase !== 'combat' || etat.indexActif < 0) return null;
  return trouver(etat, etat.frise[etat.indexActif]);
}
export const estActif = (etat: Etat, c: Acteur): boolean => etat.phase === 'combat' && c.vivant && acteurActif(etat) === c;
/** Raison pour laquelle ce combattant ne peut pas agir maintenant, ou null. */
export function verifActif(etat: Etat, id: string): string | null {
  if (etat.phase === 'miseEnPlace') return 'Le combat n\'a pas commencé';
  if (etat.phase === 'fin') return 'Le combat est terminé';
  const c = trouver(etat, id);
  if (!c) return 'Combattant inconnu';
  if (!c.vivant) return c.nom + ' a rendu son tablier';
  if (acteurActif(etat) !== c) return 'Ce n\'est pas le tour de ' + c.nom;
  return null;
}

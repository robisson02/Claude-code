// Les artisans : règles de leurs caractéristiques, Coup d'outil de l'équipement, passage en combattant.
import type { Element } from '../types/commun';
import type { ObjetDef, SortDef } from '../types/contenu';
import { D } from '../donnees';
import { borne } from './base';
import { nouveauCombattant, zero5 } from './combattants';
import { CONST } from './constantes';
import type { Acteur, Etat, Sort } from './interne';
import { courbe, preparerSort } from './monstres';
import { normaliserSort } from './sorts';
import type { ArtisanCombat } from './types';
import { verifierSort } from './verifier';

/** Points de caractéristique dépensés pour porter une affinité à cette valeur. */
export function coutAffinite(valeur: number): number {
  let cout = 0, prec = 0;
  for (const p of CONST.PALIERS_AFFINITE) {
    cout += Math.max(0, Math.min(valeur, p.jusqua) - prec) * p.cout;
    prec = p.jusqua;
    if (valeur <= p.jusqua) break;
  }
  return cout;
}

type Stats = Partial<ArtisanCombat['carac']> & {
  victuailles?: number; cm?: number; pas?: number; affinites?: Partial<Record<Element, number>>; conservation?: Partial<Record<Element | 'N', number>>;
};
export interface DefArtisan {
  niveau?: number;
  /** Points placés dans les affinités. */
  affinites?: Partial<Record<Element, number>>;
  capital?: { victuailles?: number; savoirFaire?: number };
  /** Somme de tout l'équipement (objets, panoplies). */
  equipement?: Stats;
}
export interface StatsArtisan {
  niveau: number; victuailles: number; cm: number; pas: number;
  affinites: Record<Element, number>; carac: ArtisanCombat['carac']; conservation: Record<Element, number>;
  capital: { disponible: number; utilise: number; reste: number };
}
/** Caractéristiques d'un artisan (décisions 5 et 6, plafonds) à partir de son niveau, de ses points et de son équipement. */
export function deriverArtisan(def: DefArtisan): StatsArtisan {
  const niveau = Math.max(1, Math.min(200, def.niveau || 1)), eq = def.equipement ?? {}, cap = def.capital ?? {}, P = CONST.PLAFONDS;
  const affinites = zero5(), conservation = zero5(), els = Object.keys(affinites) as Element[];
  let utilise = (cap.victuailles ?? 0) + (cap.savoirFaire ?? 0);
  for (const e of els) {
    const placees = def.affinites?.[e] ?? 0;
    utilise += coutAffinite(placees);
    affinites[e] = placees + (eq.affinites?.[e] ?? 0);
    conservation[e] = Math.min(CONST.CONSERVATION.artisan, eq.conservation?.[e] ?? 0);
  }
  const s = {
    rideau: CONST.DEPART.rideau + (eq.rideau ?? 0), fauxFuyant: CONST.DEPART.fauxFuyant + (eq.fauxFuyant ?? 0),
    ouverture: CONST.DEPART.ouverture + (eq.ouverture ?? 0), coupDeMaitre: CONST.DEPART.coupDeMaitre + (eq.coupDeMaitre ?? 0),
    victuailles: CONST.VICTUAILLES.base + CONST.VICTUAILLES.parNiveau * niveau + CONST.VICTUAILLES.parPoint * (cap.victuailles ?? 0) + (eq.victuailles ?? 0)
  };
  for (const e of els) { const t = CONST.AFFINITES_SECONDAIRES[e]; s[t.carac] += Math.floor(affinites[e] / t.par) * t.gain; }
  const disponible = CONST.CAPITAL_PAR_NIVEAU * (niveau - 1);
  return {
    niveau, victuailles: s.victuailles,
    cm: Math.min(P.cm, CONST.CM_DEPART + (niveau >= CONST.NIVEAU_COMPAGNON ? CONST.CM_COMPAGNON : 0) + (eq.cm ?? 0)),
    pas: Math.min(P.pas, CONST.PAS_DEPART + (eq.pas ?? 0)),
    affinites, conservation,
    carac: {
      rayon: Math.min(P.rayon, eq.rayon ?? 0), levure: eq.levure ?? 0, remontant: eq.remontant ?? 0, coupDeMaitre: s.coupDeMaitre,
      ouverture: s.ouverture, rideau: s.rideau, fauxFuyant: s.fauxFuyant, commis: Math.min(P.commis, CONST.DEPART.commis + (eq.commis ?? 0)),
      ristourne: eq.ristourne ?? 0, savoirFaire: Math.floor((cap.savoirFaire ?? 0) / CONST.SAVOIR_FAIRE_POINTS) + (eq.savoirFaire ?? 0)
    },
    capital: { disponible, utilise, reste: disponible - utilise }
  };
}

// ---------------------------------------------------------------------------------------------------------------------
// Coup d'outil
// ---------------------------------------------------------------------------------------------------------------------

/** Affinité que donnent `points` placés dans un seul élément : l'inverse de coutAffinite. */
export function affiniteAchetee(points: number): number {
  let reste = Math.max(0, points), valeur = 0, prec = 0;
  for (const p of CONST.PALIERS_AFFINITE) {
    const n = Math.min(p.jusqua - prec, Math.floor(reste / p.cout));
    valeur += n;
    reste -= n * p.cout;
    prec = p.jusqua;
    if (valeur < p.jusqua) break;
  }
  return valeur;
}
/** Ce que l'affinité et la Levure d'un artisan de référence de ce niveau font d'un coup : × m. */
export function multiplicateurDeReference(niveau: number): number {
  const eq = D.courbes.EQUIPEMENT?.[niveau];
  return (100 + affiniteAchetee(CONST.CAPITAL_PAR_NIVEAU * (niveau - 1)) + (eq?.affinite ?? 0) + (eq?.levure ?? 0)) / 100;
}
/** De combien grandissent les soins, les boucliers et les Commis d'un artisan : comme le coup de référence, à partir du niveau 5. */
export const croissance = (niveau: number): number => Math.max(1, courbe('D', niveau) / courbe('D', 5));
/**
 * Un sort d'artisan. Ses briques en `puissance` (outils) valent, au bout du compte, ce multiple du coup de référence quand un
 * artisan ordinaire du niveau du sort le lance : on divise donc par ce que son affinité y ajoutera.
 */
function preparerSortArtisan(s: SortDef): Sort {
  const n = borne(Math.round(s.niveau) || 1, 1, 200), d = courbe('D', n) / multiplicateurDeReference(n);
  return preparerSort(s, { degats: d, soin: d, victuailles: courbe('H', n) });
}
/** L'attaque d'un outil équipé : emplacement 0, 1 fois par tour, à l'échelle du niveau de l'objet. */
export function coupDOutil(objet: ObjetDef): Sort {
  const attaque = objet.equipement?.outil?.attaque;
  if (!attaque) return mainsNues(objet.niveau);
  return preparerSortArtisan({ ...attaque, niveau: Math.max(1, objet.niveau), emplacement: 0, parTour: attaque.parTour || 1 });
}
/** Sans outil : 3 CM, au contact, Terroir faible. */
export function mainsNues(niveau: number): Sort {
  const v = 5 + Math.floor(Math.max(1, niveau) / 10);
  return normaliserSort({
    id: 'mains-nues', nom: 'Mains nues', emplacement: 0, niveau: 1, element: 'T', cm: 3, rayon: { min: 1, max: 1, modifiable: false }, lancer: 'libre', vue: false,
    cible: 'combattant', parTour: 1, parCible: 0, relance: 0, relanceInitiale: 0, maitre: 5, zone: { forme: 'case', taille: 0 }, touche: 'ennemis',
    effets: [{ type: 'degats', element: 'T', min: v, max: v + 2 }], texte: 'Pas d\'outil ? On pétrit à la main.'
  });
}

/** Tient l'ennemi à distance, seulement avec un vrai coup à distance (une pose ou un piège ne suffit pas). */
const comportementAuto = (sorts: Sort[]): 'tire' | 'colle' => (sorts.some(s => s.rayon.max >= 4 && s.effets.some(b => b.type === 'degats')) ? 'tire' : 'colle');

export function acteurDArtisan(etat: Etat, a: ArtisanCombat, id: string): Acteur {
  const P = CONST.PLAFONDS, vus = new Set<number>(), sorts: Sort[] = [], nom = a.nom || id;
  for (const s of a.sorts ?? []) {
    if ((s.niveau || 1) > a.niveau) { etat.avertissements.push(nom + ' : « ' + s.nom + ' » pas encore débloqué (niveau ' + s.niveau + ')'); continue; }
    if (s.emplacement && vus.has(s.emplacement)) { etat.avertissements.push(nom + ' : deux sorts pour l\'emplacement ' + s.emplacement + ', « ' + s.nom + ' » ignoré'); continue; }
    if (sorts.some(x => x.id === s.id)) { etat.avertissements.push(nom + ' : « ' + s.nom + ' » en double, ignoré'); continue; }
    if (s.emplacement) vus.add(s.emplacement);
    etat.avertissements.push(...verifierSort(s, { presence: false }));
    sorts.push(preparerSortArtisan(s));
  }
  const c = nouveauCombattant({
    id, nom, genre: 'artisan', camp: 'artisans', niveau: a.niveau, classe: a.classe, victuaillesMax: Math.max(1, a.victuaillesMax),
    victuailles: Math.max(1, a.victuailles ?? a.victuaillesMax), cm: Math.min(P.cm, a.cm), pas: Math.min(P.pas, a.pas),
    carac: { ...a.carac, rayon: Math.min(P.rayon, a.carac?.rayon ?? 0), commis: Math.min(P.commis, a.carac?.commis ?? CONST.DEPART.commis) },
    affinites: a.affinites, conservation: a.conservation, sorts, objets: a.objets, controle: a.controle ?? 'joueur',
    comportement: a.comportement ?? comportementAuto(sorts), dessin: a.classe
  });
  if (a.classe === 'merlanceur') c.etats.push({ etat: 'maree-haute', tours: 0, couches: 1, source: id });
  return c;
}

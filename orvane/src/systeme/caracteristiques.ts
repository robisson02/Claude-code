// Les caractéristiques d'un artisan : totaux (calculés par le moteur, qui en connaît les règles et les plafonds) et provenance.
import { deriverArtisan } from '../combat/artisan';
import { CONST } from '../combat/constantes';
import { D, contenuCourant } from '../donnees';
import { ELEMENTS, type Element } from '../types/commun';
import type { CaracteristiquesArtisan } from '../types/api';
import type { CaracBonus, CaracObjet, PanoplieDef } from '../types/contenu';
import type { Artisan, CapitalArtisan, Emplacement, InstanceObjet } from '../types/etat';
import { EMPLACEMENTS } from './constantes';
import { repasDe } from './etendu';
import { additionner, defObjet, statsObjet, type Stats } from './objets';
import { borner, entrees } from './outils';

export type Equipement = Artisan['equipement'];
export const pieces = (e: Equipement): [Emplacement, InstanceObjet][] => EMPLACEMENTS.flatMap(p => (e[p] ? [[p, e[p]!] as [Emplacement, InstanceObjet]] : []));

// ---------------------------------------------------------------------------------------------------------------------
// Panoplies
// ---------------------------------------------------------------------------------------------------------------------

/** Bonus pour n pièces : la dernière ligne atteinte, qui comprend déjà les précédentes. */
export function bonusPanoplie(def: PanoplieDef, n: number): Stats {
  let bonus: Stats = {};
  for (const [k, ligne] of Object.entries(def.bonus).sort(([a], [b]) => +a - +b)) if (+k <= n) bonus = ligne;
  return bonus;
}
/** Panoplies entamées. Deux bagues identiques ne comptent que pour une pièce. */
export function panopliesPortees(e: Equipement): { def: PanoplieDef; portees: number; bonus: Stats }[] {
  const refs = new Map<string, Set<string>>();
  for (const p of EMPLACEMENTS) {
    const o = e[p], id = o && defObjet(o.ref)?.equipement?.panoplie;
    if (!id || !D.existe('panoplie', id)) continue;
    const siennes = refs.get(id);
    if (siennes) siennes.add(o.ref); else refs.set(id, new Set([o.ref]));
  }
  return [...refs].map(([id, r]) => { const def = D.panoplie(id); return { def, portees: r.size, bonus: bonusPanoplie(def, r.size) }; });
}

// ---------------------------------------------------------------------------------------------------------------------
// Sources
// ---------------------------------------------------------------------------------------------------------------------

/** Bonus de départ d'une classe, si sa fiche en donne (champ facultatif `depart`, hors du type commun). */
const departDeClasse = (artisan: Artisan): Stats =>
  (contenuCourant().classes.get(artisan.classe) as { depart?: Stats } | undefined)?.depart ?? {};

const DU_PLAT: Record<CaracBonus, readonly CaracObjet[]> = {
  levure: ['levure'], degatsPct: ['levure'], rayon: ['rayon'], pas: ['pas'], cm: ['cm'], coupDeMaitre: ['coupDeMaitre'], rideau: ['rideau'],
  fauxFuyant: ['fauxFuyant'], ouverture: ['ouverture'], remontant: ['remontant'],
  conservation: ['conservationF', 'conservationE', 'conservationT', 'conservationS', 'conservationC']
};

/** Ce qu'un plat peut donner. */
export const donneParUnPlat = (c: unknown): boolean => typeof c === 'string' && Object.hasOwn(DU_PLAT, c);

interface Sources { base: Stats; points: Stats; equipement: Stats; panoplies: Stats; repas: Stats }
const SOURCES = ['base', 'points', 'equipement', 'panoplies', 'repas'] as const;

function sourcesDe(artisan: Artisan, equipement: Equipement, capital: CapitalArtisan): Sources {
  const s: Sources = { base: { ...departDeClasse(artisan) }, points: { ...capital.affinites }, equipement: {}, panoplies: {}, repas: {} };
  for (const [, o] of pieces(equipement)) additionner(s.equipement, statsObjet(o));
  for (const p of panopliesPortees(equipement)) additionner(s.panoplies, p.bonus);
  for (const r of repasDe(artisan)) for (const c of DU_PLAT[r.carac] ?? []) additionner(s.repas, { [c]: r.valeur });
  return s;
}
const affinite = (s: Stats, e: Element): number => (s[e] ?? 0) + (s.toutes ?? 0);

type Detail = CaracteristiquesArtisan['detail'][string] & { repas?: number };

/** Provenance de chaque valeur, avant plafonds. L'effet secondaire d'une affinité revient à la source qui apporte ses points. */
function detailler(artisan: Artisan, s: Sources, capital: CapitalArtisan): Record<string, Detail> {
  const depart: Stats = {
    victuailles: CONST.VICTUAILLES.base + CONST.VICTUAILLES.parNiveau * artisan.niveau,
    cm: CONST.CM_DEPART + (artisan.niveau >= CONST.NIVEAU_COMPAGNON ? CONST.CM_COMPAGNON : 0), pas: CONST.PAS_DEPART,
    rideau: CONST.DEPART.rideau, fauxFuyant: CONST.DEPART.fauxFuyant, ouverture: CONST.DEPART.ouverture, coupDeMaitre: CONST.DEPART.coupDeMaitre,
    commis: CONST.DEPART.commis
  };
  const secondaire = new Map<string, { element: Element; par: number; gain: number }>(
    ELEMENTS.map(e => { const t = CONST.AFFINITES_SECONDAIRES[e]; return [t.carac, { element: e, par: t.par, gain: t.gain }]; }));
  const detail: Record<string, Detail> = {};
  const ranger = (cle: string, valeur: (source: typeof SOURCES[number]) => number) => {
    const d: Detail = { base: valeur('base'), points: valeur('points'), equipement: valeur('equipement'), panoplies: valeur('panoplies') };
    if (valeur('repas')) d.repas = valeur('repas');
    detail[cle] = d;
  };
  for (const e of ELEMENTS) ranger(e, source => affinite(s[source], e));
  const autres: CaracObjet[] = ['victuailles', 'cm', 'pas', 'rayon', 'levure', 'remontant', 'coupDeMaitre', 'ouverture', 'rideau', 'fauxFuyant', 'commis',
    'ristourne', 'savoirFaire', ...ELEMENTS.map(e => `conservation${e}` as const)];
  for (const c of autres) {
    const parts: Record<string, number> = {}, effet = secondaire.get(c);
    let cumul = 0;
    for (const source of SOURCES) {
      parts[source] = (s[source][c] ?? 0) + (source === 'base' ? depart[c] ?? 0 : 0) + (source === 'points' && c === 'victuailles' ? CONST.VICTUAILLES.parPoint * capital.victuailles : 0);
      if (!effet) continue;
      const avant = Math.floor(cumul / effet.par) * effet.gain;
      cumul += affinite(s[source], effet.element);
      parts[source]! += Math.floor(cumul / effet.par) * effet.gain - avant;
    }
    ranger(c, source => parts[source]!);
  }
  return detail;
}

// ---------------------------------------------------------------------------------------------------------------------
// Total
// ---------------------------------------------------------------------------------------------------------------------

/** Caractéristiques avec un autre équipement ou d'autres points que les siens : pour comparer, et pour vérifier les conditions. */
export function caracteristiquesAvec(artisan: Artisan, o: { equipement?: Equipement; capital?: CapitalArtisan } = {}): CaracteristiquesArtisan {
  const capital = o.capital ?? artisan.capital, s = sourcesDe(artisan, o.equipement ?? artisan.equipement, capital);
  const plus: Stats = {};
  for (const source of ['base', 'equipement', 'panoplies', 'repas'] as const) additionner(plus, s[source]);
  const conservation = Object.fromEntries(ELEMENTS.map(e => [e, plus[`conservation${e}`] ?? 0])) as Record<Element, number>;
  const t = deriverArtisan({
    niveau: artisan.niveau, affinites: capital.affinites, capital: { victuailles: capital.victuailles },
    equipement: { ...Object.fromEntries(entrees(plus).filter(([c]) => c.length > 1)), affinites: Object.fromEntries(ELEMENTS.map(e => [e, affinite(plus, e)])), conservation }
  });
  for (const e of ELEMENTS) t.conservation[e] = borner(t.conservation[e], CONST.CONSERVATION.minimum, CONST.CONSERVATION.artisan);
  return {
    niveau: t.niveau, victuaillesMax: Math.max(1, t.victuailles), cm: Math.max(0, t.cm), pas: Math.max(0, t.pas), affinites: t.affinites, carac: t.carac,
    conservation: t.conservation, detail: detailler(artisan, s, capital), capital: t.capital
  };
}
export const caracteristiques = (artisan: Artisan): CaracteristiquesArtisan => caracteristiquesAvec(artisan);

/** À appeler avant puis après un changement de maximum : qui était au plus haut le reste, sinon on garde ses Victuailles. */
export function garderVictuailles(artisan: Artisan): () => void {
  const pleines = artisan.victuailles >= caracteristiques(artisan).victuaillesMax;
  return () => {
    const max = caracteristiques(artisan).victuaillesMax;
    artisan.victuailles = pleines ? max : borner(artisan.victuailles, 1, max);
  };
}

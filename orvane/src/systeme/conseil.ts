// Quel élément jouer ? On regarde ce que les sorts peuvent faire en un tour, au lieu de les compter : trois petits coups valent parfois moins qu'un gros.
import { CONST } from '../combat/constantes';
import { ELEMENTS, type Element } from '../types/commun';
import type { Brique, SortDef } from '../types/contenu';
import type { Artisan } from '../types/etat';
import { pieces, type Equipement } from './caracteristiques';
import { defObjet } from './objets';
import { grouper } from './signaux';
import { choisirSort, coupDOutilDe, sortsConnus } from './sorts';

// Réglé sur plusieurs milliers de combats de boss joués dans chaque élément.
const BRULE = 1.5, CONTACT = 0.6, LIGNE = 0.6;
/** Ce que fait la brûlure posée par un sort, tour après tour. */
const brulure = (b: Brique): number => (b.type === 'etat' && b.etat === 'brule' ? (b.valeur || CONST.ETATS.brule.degats!) * (b.tours ?? CONST.ETATS.brule.tours) * (b.couches ?? 1) * BRULE : 0);
/** Dégâts moyens d'un sort dans un élément. Ce qui dépend d'une condition compte pour moitié, ce qui reste au sol un peu moins qu'un coup. */
const coupMoyen = (l: readonly Brique[], defaut: SortDef['element'], el: Element): number => l.reduce((s, b) =>
  s + (b.type === 'degats' && (b.element ?? defaut) === el ? ((b.min ?? 0) + (b.max ?? 0)) / 2 : 0) + (el === 'F' ? brulure(b) : 0) + (b.effets ? coupMoyen(b.effets, defaut, el) * (b.type === 'si' ? 0.5 : 0.7) : 0), 0);
/** Un sort à placer au contact ou en ligne droite sert moins souvent ; un sort qui se fait attendre, encore moins. */
const aisance = (s: SortDef): number => (s.rayon.max <= 1 ? CONTACT : 1) * (s.lancer === 'ligne' ? LIGNE : 1) / Math.max(1, s.relance ?? 0);

/** Le meilleur tour contre un seul ennemi : quels sorts lancer avec tant de CM, sans dépasser ce que chacun permet par tour et par cible. */
function meilleurTour(sorts: readonly SortDef[], cm: number, valeur: (s: SortDef) => number): number {
  const mieux = new Array<number>(cm + 1).fill(0);
  for (const s of sorts) {
    const v = valeur(s) * aisance(s);
    if (!v || s.cm < 1) continue;
    const fois = s.relance ? 1 : Math.min(s.parTour || 9, s.parCible || 9);
    for (let f = 0; f < fois; f++) for (let c = cm; c >= s.cm; c--) mieux[c] = Math.max(mieux[c]!, mieux[c - s.cm]! + v);
  }
  return mieux[cm]!;
}
/** Ce que des sorts peuvent enlever à un ennemi en un tour dans un seul élément, avant affinité. */
export const forceDesSorts = (sorts: readonly SortDef[], cm: number, el: Element): number => meilleurTour(sorts, cm, s => coupMoyen(s.effets, s.element, el));
/** La même chose tous éléments confondus, avec ces affinités. */
export const forceDuTour = (sorts: readonly SortDef[], cm: number, affinites: Readonly<Record<Element, number>>): number =>
  meilleurTour(sorts, cm, s => ELEMENTS.reduce((t, el) => t + coupMoyen(s.effets, s.element, el) * (100 + affinites[el]) / 100, 0));

/** Une pièce de métier vaut toujours un petit quelque chose, même quand le sort qu'elle change ne fait pas de dégâts. */
const DE_METIER = 0.015;
/** Ce que gagne une tenue par ses pièces de métier : son meilleur tour, comparé au même sans elles (en logarithme, comme la valeur d'une tenue). */
export function gainDesPieces(artisan: Artisan): (tenue: Equipement) => number {
  const cm = cmOrdinaires(artisan.niveau), p = artisan.capital.affinites, connus = new Map<string, number>();
  const tour = (equipement: Equipement): number => {
    const a = { ...artisan, equipement };
    return forceDuTour([...sortsConnus(a).filter(s => s.debloque).map(s => (s.choisi === 'declinaison' ? s.declinaison! : s.base)), coupDOutilDe(a)], cm, p);
  };
  const nu = Math.max(1, tour({}));
  return e => {
    const l = pieces(e).filter(([, o]) => defObjet(o.ref)?.equipement?.sorts), cle = l.map(([, o]) => o.ref).sort().join('+');
    if (!l.length) return 0;
    const v = connus.get(cle) ?? Math.log(Math.max(1, tour(Object.fromEntries(l.filter(([q]) => q !== 'outil')))) / nu) + DE_METIER * l.length;
    connus.set(cle, v);
    return v;
  };
}

/** Les CM d'un tour ordinaire à ce niveau, équipement compris. */
export const cmOrdinaires = (niveau: number): number => (niveau < 40 ? 6 : niveau < 100 ? 7 : niveau < 150 ? 8 : 9);

/** Un sort qui ne sert qu'à tenir debout : bouclier, soin, conservation, rideau. */
const protege = (l: readonly Brique[]): boolean => l.some(b => b.type === 'bouclier' || b.type === 'soin' || (b.type === 'bonus' && (b.carac === 'conservation' || b.carac === 'rideau')) || (!!b.effets && protege(b.effets)));
const seulementProtege = (s: SortDef): boolean => protege(s.effets) && !JSON.stringify(s.effets).includes('"degats"');

export interface Reglage { force: number; versions: { emplacement: number; version: 'base' | 'declinaison' }[] }

/** Le meilleur choix de déclinaisons pour frapper dans un élément. Les recettes de famille n'en disent rien : elles suivent l'élément le plus fort. On ne change un sort que si le tour y gagne vraiment, et bien davantage quand il faut lâcher une protection. */
export function reglagePour(artisan: Artisan, el: Element): Reglage {
  const cm = cmOrdinaires(artisan.niveau), connus = sortsConnus(artisan).filter(s => s.debloque && !s.famille), outil = coupDOutilDe(artisan, el);
  const choix = connus.map(() => false);
  const total = (c: readonly boolean[]): number => forceDesSorts([...connus.map((s, i) => (c[i] ? s.declinaison! : s.base)), outil], cm, el);
  let force = total(choix);
  for (;;) {
    let mieux = -1, gain = 0;
    for (const [i, s] of connus.entries()) {
      if (!s.declinaisonDebloquee || choix[i]) continue;
      const f = total(choix.map((x, j) => x || j === i)) / Math.max(1, force) - (seulementProtege(s.base) && !seulementProtege(s.declinaison!) ? 1.15 : 1.02);
      if (f > gain) { gain = f; mieux = i; }
    }
    if (mieux < 0) break;
    choix[mieux] = true; force = total(choix);
  }
  return { force, versions: connus.flatMap((s, i) => (s.declinaisonDebloquee ? [{ emplacement: s.emplacement, version: choix[i] ? 'declinaison' as const : 'base' as const }] : [])) };
}

/** L'élément où cet artisan peut frapper le plus fort, en choisissant bien ses déclinaisons. */
export const elementDuMetier = (artisan: Artisan): Element | undefined => ELEMENTS.map(el => ({ el, f: reglagePour(artisan, el).force })).filter(x => x.f > 0).sort((a, b) => b.f - a.f)[0]?.el;

/** L'élément que le joueur a choisi : celui où il a mis le plus de points ; sinon, le meilleur pour son métier. */
export function elementJoue(artisan: Artisan): Element | undefined {
  const p = artisan.capital.affinites, prefere = ELEMENTS.reduce((a, b) => (p[b] > p[a] ? b : a));
  return p[prefere] > 0 ? prefere : elementDuMetier(artisan);
}
/** « Choisir pour moi » : dans chaque emplacement, la version qui sert le mieux l'élément joué. Rend cet élément et le nombre de sorts changés. */
export function choisirSorts(artisan: Artisan): { element?: Element; changes: number } {
  const element = elementJoue(artisan);
  if (!element) return { changes: 0 };
  const avant = new Map(sortsConnus(artisan).map(s => [s.emplacement, s.choisi])), l = reglagePour(artisan, element).versions.filter(v => avant.get(v.emplacement) !== v.version);
  if (l.length) grouper('sorts', () => { for (const v of l) choisirSort(artisan, v.emplacement, v.version); });
  return { element, changes: l.length };
}

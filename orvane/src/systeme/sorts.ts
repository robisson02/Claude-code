// Les sorts d'un artisan : débloqués, choisis, à son rang, et l'ordre de sa barre. Le Coup d'outil vient de l'outil porté.
import { coupDOutil, croissance, mainsNues } from '../combat/artisan';
import { multiplierBriques, rangSort, sortAuRang } from '../combat/sorts';
import { D } from '../donnees';
import { ELEMENTS, type ClasseId, type Element } from '../types/commun';
import type { Resultat } from '../types/api';
import type { BonusSort, Condition, ObjetDef, QueteDef, SortDef } from '../types/contenu';
import type { Artisan } from '../types/etat';
import { caracteristiques, pieces } from './caracteristiques';
import { NIVEAU_MAX, PAIN_DE_ROUTE } from './constantes';
import { compter, defObjet, objet } from './objets';
import { refus } from './outils';
import { changement } from './signaux';

export interface SortConnu {
  emplacement: number; base: SortDef; declinaison: SortDef | null; choisi: 'base' | 'declinaison'; debloque: boolean; declinaisonDebloquee: boolean;
  /** Les pièces de métier portées qui changent ce sort. */
  aiguise: Aiguisage[];
}
export interface Aiguisage { objet: ObjetDef; bonus: BonusSort }

const prets = new WeakMap<SortDef, Map<number, SortDef>>();
/** Le sort au niveau de l'artisan (rang 2 à +50 niveaux, rang 3 à +100). Copie partagée : à lire, jamais à modifier. */
function auRang(sort: SortDef, niveau: number): SortDef {
  const faits = prets.get(sort) ?? new Map<number, SortDef>(), s = faits.get(niveau) ?? sortAuRang(sort, rangSort(sort.niveau, niveau), croissance(niveau));
  prets.set(sort, faits.set(niveau, s));
  return s;
}

// ---------------------------------------------------------------------------------------------------------------------
// Les pièces de métier
// ---------------------------------------------------------------------------------------------------------------------

/** Ce que les pièces de métier portées changent aux sorts de la classe. */
export const aiguisages = (artisan: Artisan): Aiguisage[] =>
  pieces(artisan.equipement).flatMap(([, o]) => { const objet = defObjet(o.ref); return (objet?.equipement?.sorts ?? []).map(bonus => ({ objet: objet!, bonus })); });
/** Revenir n tours plus tôt. Un sort qui revient déjà à chaque tour ne peut pas faire mieux : il se lance alors une fois de plus par tour. */
const deTrop = (s: SortDef, n: number): boolean => n > Math.max(0, s.relance - 1);
/** Ce que cette pièce change vraiment au sort de cet artisan, à son rang : celui qu'il a choisi, ou la version demandée. */
export function aiguisagePour(artisan: Artisan, b: BonusSort, version?: 'base' | 'declinaison' | null): BonusSort {
  const p = b.relance ? D.grimoire(artisan.classe).find(x => x?.base?.id === b.sort) : undefined;
  if (!p) return b;
  const s = auRang((version ?? artisan.sorts[p.base.emplacement ?? 0]) === 'declinaison' && p.declinaison ? p.declinaison : p.base, artisan.niveau);
  return deTrop(s, -b.relance!) ? { ...b, relance: undefined, parTour: (b.parTour ?? 0) + 1 } : b;
}
const aiguises = new WeakMap<SortDef, Map<string, SortDef>>();
/** Le sort changé par ces pièces. Ce qui n'a pas de sens pour lui (le Rayon d'un sort lancé sur soi) ne change rien. Copie partagée, à lire seulement. */
export function aiguiser(sort: SortDef, bonus: readonly BonusSort[]): SortDef {
  if (!bonus.length) return sort;
  const cle = JSON.stringify(bonus), faits = aiguises.get(sort) ?? new Map<string, SortDef>(), deja = faits.get(cle);
  if (deja) return deja;
  const s = structuredClone(sort);
  for (const b of bonus) {
    s.cm = Math.max(1, s.cm + (b.cm ?? 0));
    if (s.cible !== 'soi' && s.rayon.max > 0) s.rayon.max += b.rayon ?? 0;
    const encore = b.relance && deTrop(s, -b.relance) ? 1 : 0;
    if (s.parTour > 0) s.parTour += (b.parTour ?? 0) + encore;
    // Une fois de plus, même seul face à une seule cible
    if (encore && s.parCible > 0) s.parCible++;
    s.relance = Math.max(0, s.relance + (b.relance ?? 0));
    if (b.sansVue) s.vue = false;
    if (b.force) multiplierBriques(s.effets, 1 + b.force / 100);
  }
  aiguises.set(sort, faits.set(cle, s));
  return s;
}

// ---------------------------------------------------------------------------------------------------------------------
// Le chef-d'œuvre
// ---------------------------------------------------------------------------------------------------------------------

export const CHEF_DOEUVRE = 16;
const classeExigee = (conditions: readonly Condition[]): ClasseId | null => {
  for (const c of conditions) {
    const classe = c.type === 'classe' ? c.classe : c.type === 'et' ? classeExigee(c.conditions) : null;
    if (classe) return classe;
  }
  return null;
};
export const classeDeQuete = (q: QueteDef): ClasseId | null => classeExigee(q.prealables);
/** La dernière quête de classe apprend le chef-d'œuvre. Une classe qui n'a pas (encore) cette quête l'apprend au niveau 200. */
export const queteDuChefDoeuvre = (classe: ClasseId): QueteDef | null =>
  D.tout.quetes.find(q => q.type === 'classe' && q.niveau >= NIVEAU_MAX && classeDeQuete(q) === classe) ?? null;
function chefDoeuvreAppris(artisan: Artisan): boolean {
  if (artisan.niveau < NIVEAU_MAX) return false;
  const q = queteDuChefDoeuvre(artisan.classe);
  return !q || !!artisan.chefDoeuvre || artisan.quetes[q.id]?.etat === 'faite';
}

// ---------------------------------------------------------------------------------------------------------------------
// Sorts connus et équipés
// ---------------------------------------------------------------------------------------------------------------------

export function sortsConnus(artisan: Artisan): SortConnu[] {
  const portes = aiguisages(artisan);
  return D.grimoire(artisan.classe).filter(p => p?.base).map(({ base, declinaison }, i): SortConnu => {
    const emplacement = base.emplacement ?? i + 1, aiguise = portes.filter(p => p.bonus.sort === base.id), bonus = aiguise.map(p => p.bonus);
    const debloque = artisan.niveau >= base.niveau && (emplacement !== CHEF_DOEUVRE || chefDoeuvreAppris(artisan));
    const declinaisonDebloquee = debloque && !!declinaison && artisan.niveau >= declinaison.niveau;
    return {
      emplacement, base: aiguiser(auRang(base, artisan.niveau), bonus), declinaison: declinaison ? aiguiser(auRang(declinaison, artisan.niveau), bonus) : null, debloque, declinaisonDebloquee, aiguise,
      choisi: declinaisonDebloquee && artisan.sorts[emplacement] === 'declinaison' ? 'declinaison' : 'base'
    };
  }).sort((a, b) => a.emplacement - b.emplacement);
}
export const sortChoisi = (s: SortConnu): SortDef => (s.choisi === 'declinaison' ? s.declinaison! : s.base);
/** Un sort par emplacement débloqué, au rang de l'artisan. Le Coup d'outil est à part (coupDOutilDe). */
export const sortsEquipes = (artisan: Artisan): SortDef[] => sortsConnus(artisan).filter(s => s.debloque).map(sortChoisi);
/** Sorts appris en passant d'un niveau à un autre, déclinaisons comprises. */
export function sortsAppris(artisan: Artisan, avant: number): SortDef[] {
  return sortsConnus(artisan).flatMap(s => [
    ...(s.debloque && s.base.niveau > avant ? [s.base] : []), ...(s.declinaisonDebloquee && s.declinaison!.niveau > avant ? [s.declinaison!] : [])
  ]);
}
export function choisirSort(artisan: Artisan, emplacement: number, choix: 'base' | 'declinaison'): Resultat {
  const s = sortsConnus(artisan).find(x => x.emplacement === emplacement);
  if (!s) return refus('Cet emplacement de sort n\'existe pas.');
  if (!s.debloque) return refus(raisonVerrou(artisan, s));
  if (choix === 'declinaison' && !s.declinaisonDebloquee) return refus(s.declinaison ? `« ${s.declinaison.nom} » s'apprend au niveau ${s.declinaison.niveau}.` : 'Ce sort n\'a pas de déclinaison.');
  artisan.sorts[emplacement] = choix;
  changement('sorts', artisan);
  return { ok: true };
}
/** Pourquoi un sort est encore fermé. */
export function raisonVerrou(artisan: Artisan, s: SortConnu): string {
  if (artisan.niveau < s.base.niveau) return `« ${s.base.nom} » s'apprend au niveau ${s.base.niveau}.`;
  return `« ${s.base.nom} » s'apprend avec la quête « ${queteDuChefDoeuvre(artisan.classe)?.nom ?? 'du chef-d\'œuvre'} ».`;
}
/** L'attaque de l'outil porté, ou « Mains nues » : toujours la première case de la barre. */
export function coupDOutilDe(artisan: Artisan, element?: Element): SortDef {
  const def = artisan.equipement.outil ? defObjet(artisan.equipement.outil.ref) : null;
  return def?.equipement?.outil ? coupPour(artisan, def, element) : mainsNues(artisan.niveau);
}
/** Ce que donne cet outil dans la main de cet artisan : un outil qui la suit frappe dans son élément le plus fort (ou dans `element`, pour comparer). */
export function coupPour(artisan: Artisan, def: ObjetDef, element?: Element): SortDef {
  const coup: SortDef = coupDOutil(def);
  if (!def.equipement?.outil?.suitLaMain) return coup;
  const affinites = element ? null : caracteristiques(artisan).affinites, el = element ?? ELEMENTS.reduce((a, b) => (affinites![b] > affinites![a] ? b : a));
  return { ...coup, element: el, effets: coup.effets.map(b => (b.type === 'degats' ? { ...b, element: el } : b)) };
}

// ---------------------------------------------------------------------------------------------------------------------
// La barre
// ---------------------------------------------------------------------------------------------------------------------

/** Un objet qu'on peut sortir en combat. */
export const sertAuCombat = (def: ObjetDef | null): boolean => !!def && (def.id === PAIN_DE_ROUTE || (!!def.consommable && def.consommable.usage !== 'hors-combat'));
export const objetsDeCombat = (artisan: Artisan): string[] => [...new Set(artisan.sac.filter(o => sertAuCombat(defObjet(o.ref))).map(o => o.ref))]
  .sort((a, b) => Number(b === PAIN_DE_ROUTE) - Number(a === PAIN_DE_ROUTE) || objet(a).nom.localeCompare(objet(b).nom, 'fr'));

/**
 * Ordre de la barre (sans le Coup d'outil, toujours devant) : celui du joueur, où un sort changé prend la place de l'autre, puis ce qui n'y
 * est pas encore. Un objet épuisé garde sa place.
 */
export function barre(artisan: Artisan): string[] {
  const connus = sortsConnus(artisan).filter(s => s.debloque), place = new Map<string, string>();
  for (const s of connus) for (const v of [s.base, s.declinaison]) if (v) place.set(v.id, sortChoisi(s).id);
  const ids: string[] = [];
  for (const id of artisan.barre) {
    const voulu = id === '' ? '' : place.get(id) ?? (sertAuCombat(defObjet(id)) ? id : '');
    ids.push(voulu !== '' && ids.includes(voulu) ? '' : voulu);
  }
  for (const id of [...connus.map(s => sortChoisi(s).id), ...objetsDeCombat(artisan)]) {
    if (ids.includes(id)) continue;
    // Une case vidée par ce qui a disparu se remplit ; une case laissée vide par le joueur le reste.
    const libre = ids.findIndex((x, i) => x === '' && !!artisan.barre[i]);
    if (libre >= 0) ids[libre] = id; else ids.push(id);
  }
  while (ids.length && ids[ids.length - 1] === '') ids.pop();
  return ids;
}
/** Enregistre l'ordre voulu par le joueur ; '' laisse une case vide. */
export function rangerBarre(artisan: Artisan, ids: readonly string[]): Resultat {
  const possibles = new Set([...sortsEquipes(artisan).map(s => s.id), ...objetsDeCombat(artisan), ...artisan.barre]);
  const propres = ids.map(id => (possibles.has(id) ? id : ''));
  if (new Set(propres.filter(Boolean)).size !== propres.filter(Boolean).length) return refus('Le même sort est deux fois dans la barre.');
  artisan.barre = propres;
  artisan.barre = barre(artisan);
  changement('barre', artisan);
  return { ok: true };
}
/** Combien l'artisan peut en emporter en combat. */
export const emporte = (artisan: Artisan, ref: string, parCombat: number): number => Math.min(compter(artisan, ref), parCombat);

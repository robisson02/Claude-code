// Les artisans simulés : brigades du Concours, maîtres du métier qu'on défie en duel.
// Un artisan simulé se bat comme un monstre pour le moteur : ses points, son équipement de référence et ses vrais sorts sont fondus dans une fiche.
import { affiniteAchetee, croissance, deriverArtisan, type StatsArtisan } from '../combat/artisan';
import { CONST } from '../combat/constantes';
import { courbe } from '../combat/monstres';
import { rangSort, sortAuRang } from '../combat/sorts';
import type { MonstreCombat } from '../combat/types';
import { D } from '../donnees';
import { creerAlea } from '../noyau/alea';
import { ELEMENTS, type ClasseId, type Element, type ElementSort } from '../types/commun';
import type { Brique, MonstreDef, SortDef } from '../types/contenu';
import type { ApparenceArtisan } from '../types/etat';
import { NIVEAU_MAX, SIMULE } from './constantes';
import { CHEF_DOEUVRE } from './sorts';

export interface ArtisanSimule { nom: string; classe: ClasseId; niveau: number; apparence: ApparenceArtisan }

const faitDesDegats = (effets: readonly Brique[] | undefined): boolean => (effets ?? []).some(b => b.type === 'degats' || ((b.type === 'si' || b.type === 'pose') && faitDesDegats(b.effets)));
/** Un sort par emplacement appris, au bon rang : des copies, qu'on peut modifier. */
function sortsDe({ classe, niveau }: Pick<ArtisanSimule, 'classe' | 'niveau'>, graine: string): SortDef[] {
  const alea = creerAlea(graine);
  return D.grimoire(classe).filter(p => p?.base && p.base.niveau <= niveau && (p.base.emplacement !== CHEF_DOEUVRE || niveau >= NIVEAU_MAX)).map(({ base, declinaison }) => {
    const s = declinaison && declinaison.niveau <= niveau && alea.chance(0.5) ? declinaison : base;
    return sortAuRang(s, rangSort(s.niveau, niveau), croissance(niveau));
  });
}
/** L'élément où il met ses points : celui de la plupart de ses attaques. */
function elementPrincipal(sorts: readonly SortDef[]): Element {
  const fois = (e: Element) => sorts.filter(s => s.element === e && faitDesDegats(s.effets)).length;
  return [...ELEMENTS].sort((a, b) => fois(b) - fois(a))[0]!;
}
/** Points, équipement ordinaire de son niveau : les vraies règles des artisans. */
function statsDe(niveau: number, element: Element): StatsArtisan {
  const points = CONST.CAPITAL_PAR_NIVEAU * (niveau - 1), places = Math.round(points * SIMULE.affinite), eq = D.courbes.EQUIPEMENT?.[niveau];
  return deriverArtisan({
    niveau, affinites: { [element]: affiniteAchetee(places) }, capital: { victuailles: points - places },
    equipement: eq ? { affinites: { [element]: eq.affinite }, victuailles: eq.victuailles, levure: eq.levure, cm: eq.cm, pas: eq.pas, rideau: eq.rideau } : {}
  });
}
/**
 * Le moteur n'ajoute ni affinité ni Levure aux coups d'un monstre : on les compte ici. Ses soins et ses boucliers suivent ses Victuailles (`tenue`), comme
 * ceux d'un boss : ils en rendent toujours la même part. Les Commis, eux, suivent leur propre règle.
 */
function renforcer(effets: Brique[] | undefined, element: ElementSort, facteur: (e: ElementSort) => number, coups: number, tenue: number): void {
  for (const b of effets ?? []) {
    const fois = (v: number | undefined, f: number) => Math.max(1, Math.round((v ?? 0) * f));
    if (b.type === 'degats' || b.type === 'soin') {
      const f = facteur(b.element ?? (b.type === 'degats' ? element : 'N')) * (b.type === 'degats' ? coups : tenue);
      b.min = fois(b.min, f); b.max = fois(b.max, f);
      if (Array.isArray(b.maitre)) b.maitre = [fois(b.maitre[0], f), fois(b.maitre[1], f)];
    }
    if (b.type === 'bouclier') b.valeur = fois(b.valeur, tenue);
    if (b.type === 'pose' && b.victuailles) b.victuailles = fois(b.victuailles, tenue);
    if (b.type === 'si' || b.type === 'pose') renforcer(b.effets, element, facteur, coups, tenue);
  }
}
/**
 * Sa fiche de combattant. `force` : 1 pour un artisan bien équipé de son niveau. `mordant` : au-dessus de 1, des coups plus forts et d'autant moins de
 * Victuailles. `reste` : la part de ses Victuailles que lui laisse le coup de pouce (le combat l'applique ; ici, elle ne sert qu'à ses soins et boucliers).
 */
export function enMonstre(a: Pick<ArtisanSimule, 'nom' | 'classe' | 'niveau'>, uid: string, force: number, mordant = 1, reste = 1): MonstreCombat {
  const n = a.niveau, sorts = sortsDe(a, uid), s = statsDe(n, elementPrincipal(sorts)), victuaillesMax = Math.max(1, Math.round(s.victuailles * force / mordant));
  const part = (v: number, c: 'O' | 'R') => v / Math.max(1, courbe(c, n)), facteur = (e: ElementSort) => (100 + s.carac.levure + (e === 'N' ? 0 : s.affinites[e])) / 100;
  for (const x of sorts) renforcer(x.effets, x.element, facteur, force * mordant, force / mordant * reste);
  const def: MonstreDef = {
    id: uid, nom: a.nom, zone: null, niveaux: [n, n], role: 'melee', comportement: sorts.some(x => x.rayon.max >= 4 && faitDesDegats(x.effets)) ? 'tire' : 'colle', famille: 'artisan',
    multiplicateurs: { victuailles: victuaillesMax / Math.max(1, courbe('H', n)), degats: 1 }, cm: s.cm, pas: s.pas, rayon: s.carac.rayon, ouverture: part(s.carac.ouverture, 'O'),
    rideau: part(s.carac.rideau, 'R'), fauxFuyant: part(s.carac.fauxFuyant, 'R'), conservation: s.conservation, commis: s.carac.commis, sorts, butin: [], xp: 1, ble: 1, dessin: `artisan.${a.classe}`, texte: ''
  };
  return { uid, def, niveau: n, victuaillesMax, multDegats: 1, nom: a.nom };
}

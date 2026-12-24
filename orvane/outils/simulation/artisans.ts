// Des artisans d'essai : du niveau voulu, équipés comme un joueur ordinaire, avec leurs vrais sorts. Tout passe par src/systeme, comme dans le jeu.
import { systeme } from '../../src/systeme';
import { coutAffinite } from '../../src/combat/artisan';
import type { ArtisanCombat } from '../../src/combat/types';
import { D } from '../../src/donnees';
import { elementsConseilles } from '../../src/systeme/points';
import { CLASSES, type ClasseId, type Element } from '../../src/types/commun';
import type { Brique, SortDef } from '../../src/types/contenu';
import type { Artisan, Compte } from '../../src/types/etat';

/** « reference » : ce que prévoit la courbe EQUIPEMENT ; « vrai » : le meilleur choix parmi les objets écrits, à ce niveau ; « aucun » : la tenue de départ. */
export const EQUIPEMENTS = ['reference', 'vrai', 'aucun'] as const;
export type Equipement = (typeof EQUIPEMENTS)[number];
export { CLASSES };

const frappe = (l: readonly Brique[], defaut: string, el: Element): boolean => l.some(b => (b.type === 'degats' && (b.element ?? defaut) === el) || (!!b.effets && frappe(b.effets, defaut, el)));
const frappeEn = (s: SortDef | null, el: Element): boolean => !!s && frappe(s.effets, s.element, el);

/** Un élément joué : les deux tiers des points pour lui, le reste en Victuailles, et les déclinaisons qui le servent. */
function regler(a: Artisan): Element | undefined {
  const el = elementsConseilles(a)[0], points = 5 * (a.niveau - 1);
  if (!el) return undefined;
  let n = 0;
  while (coutAffinite(n + 1) <= points * 2 / 3) n++;
  a.capital = { affinites: { F: 0, E: 0, T: 0, S: 0, C: 0, [el]: n }, victuailles: points - coutAffinite(n) };
  for (const s of systeme.sortsConnus(a)) if (s.declinaisonDebloquee && !frappeEn(s.base, el) && frappeEn(s.declinaison, el)) systeme.choisirSort(a, s.emplacement, 'declinaison');
  return el;
}

/** Les pièces que cet artisan pourrait porter ; plus de trente niveaux en dessous, personne ne les garde. */
function habiller(a: Artisan): void {
  const choix = D.tout.objets.filter(o => o.equipement && o.equipement.qualite !== 'feve' && !o.equipement.mascotte && !o.equipement.monture && o.niveau <= a.niveau && o.niveau > a.niveau - 30);
  for (const o of choix) for (const fois of o.equipement!.emplacement === 'bague' ? [1, 2] : [1]) a.sac.push(systeme.tirerObjet(o.id, `essai/${a.id}/${o.id}/${fois}`));
  systeme.equiperMeilleur(a);
}

export interface Essai { compte: Compte; prets: ArtisanCombat[] }

/** Une brigade prête au combat. */
export function brigadeDEssai(classes: readonly ClasseId[], niveau: number, equipement: Equipement, temps = 1000): Essai {
  const compte = systeme.nouveauCompte(), elements = new Map<string, Element | undefined>();
  // Les jets de la tenue de départ dépendent de la date de création : la même pour tous les essais, sinon deux séries ne se comparent pas.
  compte.creeLe = '2026-01-01T00:00:00.000Z'; compte.monde.temps = temps;
  for (const [i, classe] of classes.entries()) {
    const a = systeme.creerArtisan(compte, { nom: `Essai ${'ABCD'[i]}`, classe, niveau, apparence: { sexe: i % 2 ? 'h' : 'f', peau: '#E3BC94', cheveux: '#2B2019', yeux: '#2B2019', tenue: ['#FFFFFF', '#FFFFFF', '#FFFFFF'] } as Artisan['apparence'] });
    elements.set(a.id, regler(a));
    if (equipement === 'vrai') habiller(a);
    a.victuailles = systeme.caracteristiques(a).victuaillesMax;
  }
  systeme.definirBrigade(compte, compte.artisans.map(a => a.id));
  return { compte, prets: compte.artisans.map(a => { const p = systeme.preparerCombat(a, 'ia'); return equipement === 'reference' ? completer(p, elements.get(a.id)) : p; }) };
}

/** Ajoute ce qu'apporte l'équipement de référence du niveau, sans passer par des objets : une zone se juge avant que tout le jeu soit écrit. */
function completer(p: ArtisanCombat, el: Element | undefined): ArtisanCombat {
  const e = D.courbes.EQUIPEMENT[p.niveau]!;
  p.victuaillesMax += e.victuailles; p.victuailles = p.victuaillesMax; p.cm += e.cm; p.pas += e.pas;
  if (el) p.affinites[el] += e.affinite;
  p.carac.levure += e.levure; p.carac.rideau += e.rideau; p.carac.fauxFuyant += e.rideau;
  return p;
}

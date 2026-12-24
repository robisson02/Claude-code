// Des artisans d'essai : du niveau voulu, équipés comme un joueur ordinaire, avec leurs vrais sorts. Tout passe par src/systeme, comme dans le jeu.
import { systeme } from '../../src/systeme';
import type { ArtisanCombat } from '../../src/combat/types';
import { D } from '../../src/donnees';
import { elementDuMetier, reglagePour } from '../../src/systeme/conseil';
import { repartirEntre } from '../../src/systeme/points';
import { CLASSES, type ClasseId, type Element } from '../../src/types/commun';
import type { Artisan, Compte } from '../../src/types/etat';

/**
 * « reference » : ce que prévoit la courbe EQUIPEMENT ; « vrai » : le meilleur choix parmi les objets écrits, à ce niveau, boss et maîtres compris ;
 * « courant » : ce que porte un joueur qui arrive, les pièces ordinaires d'environ un pays plus tôt ; « aucun » : la tenue de départ.
 */
export const EQUIPEMENTS = ['reference', 'vrai', 'courant', 'aucun'] as const;
export type Equipement = (typeof EQUIPEMENTS)[number];
export { CLASSES };

/** Un élément joué, celui où la classe frappe le plus fort, les déclinaisons qui le servent, et les points placés comme « Répartir pour moi ». */
function regler(a: Artisan, impose?: Element): Element | undefined {
  const el = impose ?? elementDuMetier(a);
  if (!el) return undefined;
  for (const v of reglagePour(a, el).versions) systeme.choisirSort(a, v.emplacement, v.version);
  repartirEntre(a, [el]);
  return el;
}

/** Les pièces que cet artisan pourrait porter ; plus de quarante-cinq niveaux en dessous, personne ne les garde. */
function habiller(a: Artisan, courant: boolean): void {
  const plafond = courant ? a.niveau - Math.min(7, Math.floor(a.niveau / 3)) : a.niveau, ordinaire = (q: string) => q === 'commun' || q === 'soigne' || q === 'artisan';
  const choix = D.tout.objets.filter(o => o.equipement && o.equipement.qualite !== 'feve' && !o.equipement.mascotte && !o.equipement.monture && o.niveau <= plafond && o.niveau > a.niveau - 45
    && (!courant || (ordinaire(o.equipement.qualite) && !o.equipement.condition)));
  for (const o of choix) for (const fois of o.equipement!.emplacement === 'bague' ? [1, 2] : [1]) a.sac.push(systeme.tirerObjet(o.id, `essai/${a.id}/${o.id}/${fois}`));
  systeme.equiperMeilleur(a);
}

export interface Essai { compte: Compte; prets: ArtisanCombat[] }

/** Une brigade prête au combat. `element` impose l'élément joué ; sinon chacun prend celui où il frappe le plus fort. */
export function brigadeDEssai(classes: readonly ClasseId[], niveau: number, equipement: Equipement, temps = 1000, element?: Element): Essai {
  const compte = systeme.nouveauCompte(), elements = new Map<string, Element | undefined>();
  // Les jets de la tenue de départ dépendent de la date de création : la même pour tous les essais, sinon deux séries ne se comparent pas.
  compte.creeLe = '2026-01-01T00:00:00.000Z'; compte.monde.temps = temps;
  for (const [i, classe] of classes.entries()) {
    const a = systeme.creerArtisan(compte, { nom: `Essai ${'ABCD'[i]}`, classe, niveau, apparence: { sexe: i % 2 ? 'h' : 'f', peau: '#E3BC94', cheveux: '#2B2019', yeux: '#2B2019', tenue: ['#FFFFFF', '#FFFFFF', '#FFFFFF'] } as Artisan['apparence'] });
    elements.set(a.id, regler(a, element));
    if (equipement === 'vrai' || equipement === 'courant') habiller(a, equipement === 'courant');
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

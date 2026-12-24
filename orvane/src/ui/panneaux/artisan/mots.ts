// Les mots de l'artisan : caractéristiques, emplacements, qualités. Partagé par les panneaux du sac, de l'artisan, des sorts et du commerce.
import { systeme } from '../../../systeme';
import { CONST } from '../../../combat/constantes';
import { NOMS_CARAC } from '../../../systeme/constantes';
import { D } from '../../../donnees';
import { iconeElement, iconeObjet, iconeUi } from '../../../rendu/icones';
import { nombre } from '../../../noyau/textes';
import { ELEMENTS, type Element } from '../../../types/commun';
import type { BonusSort, CaracObjet, EmplacementObjet } from '../../../types/contenu';
import type { Artisan, Emplacement } from '../../../types/etat';
import { h } from '../../dom';

export type Stats = Partial<Record<CaracObjet, number>>;

/** L'ordre d'affichage : ce qui change le plus un combat d'abord. */
export const ORDRE: readonly CaracObjet[] = [
  'cm', 'pas', 'rayon', 'commis', 'victuailles', 'toutes', 'F', 'E', 'T', 'S', 'C', 'levure', 'coupDeMaitre', 'remontant', 'ouverture', 'rideau', 'fauxFuyant',
  'conservationF', 'conservationE', 'conservationT', 'conservationS', 'conservationC', 'savoirFaire', 'ristourne'
];
const EN_POURCENT = new Set<string>(['levure', 'coupDeMaitre', 'savoirFaire', 'ristourne', ...ELEMENTS.map(e => `conservation${e}`)]);
export const unite = (c: string): string => (EN_POURCENT.has(c) ? ' %' : '');

export const nomElement = (e: string): string => (e === 'N' ? 'Neutre' : NOMS_CARAC[e as Element] ?? e);
export function nomCarac(c: CaracObjet): string {
  if (c.startsWith('conservation')) return `Conservation ${nomElement(c.slice(-1))}`;
  const n = NOMS_CARAC[c] ?? c;
  return n.charAt(0).toUpperCase() + n.slice(1);
}
/** « +12 », « −3 % ». */
export const signe = (n: number, u = ''): string => `${n < 0 ? '−' : '+'}${nombre(Math.abs(n))}${u}`;
export const texteStat = (c: CaracObjet, v: number): string => `${signe(v, unite(c))} ${nomCarac(c)}`;
/** Ce qu'une pièce de métier change à un sort : « 1 CM de moins, +1 Rayon ». */
export const texteAiguisage = (b: BonusSort): string => [
  b.cm ? `${Math.abs(b.cm)} CM de ${b.cm < 0 ? 'moins' : 'plus'}` : '', b.rayon ? `${signe(b.rayon)} Rayon` : '', b.relance ? `revient ${Math.abs(b.relance)} tour${Math.abs(b.relance) > 1 ? 's' : ''} plus ${b.relance < 0 ? 'tôt' : 'tard'}` : '',
  b.parTour ? `${b.parTour} fois de plus par tour` : '', b.force ? `effets ${signe(b.force, ' %')}` : '', b.sansVue ? 'sans avoir besoin de voir la cible' : ''
].filter(Boolean).join(', ');
export const triees = (s: Stats): [CaracObjet, number][] => ORDRE.flatMap(c => (s[c] ? [[c, s[c]!] as [CaracObjet, number]] : []));

/** Dessins empruntés aux objets du jeu : [forme, couleurs]. */
const DESSINS: Partial<Record<CaracObjet, [string, string[]]>> = {
  toutes: ['poudre-etoile', ['#E9C46A', '#B4623A']], levure: ['levain-pot', ['#EAD9B0', '#C98A3E']], remontant: ['tasse', ['#8A5A34', '#F2EBDC']],
  ouverture: ['clochette', ['#D9A93A', '#6B4326']], rideau: ['cape', ['#8E2A2B', '#D9A93A']], fauxFuyant: ['plume', ['#7FB3A6', '#F2EBDC']], ristourne: ['etiquette', ['#E2B65A', '#8E2A2B']],
  coupDeMaitre: ['medaille', ['#E3B04B', '#8E2A2B']], savoirFaire: ['livre', ['#3F6B8E', '#E3B04B']]
};
const DE_L_INTERFACE: Partial<Record<CaracObjet, string>> = { victuailles: 'coeur', cm: 'ui-cm', pas: 'ui-pas', rayon: 'ui-rayon', commis: 'menu-brigade' };
export function iconeCarac(c: CaracObjet, taille = 22): HTMLElement {
  if (c.length === 1) return iconeElement(c, taille);
  if (c.startsWith('conservation')) return h('span.icone-double', { style: { '--t': `${taille}px` } }, iconeUi('ui-bouclier', taille), iconeElement(c.slice(-1), Math.round(taille * .62)));
  const d = DESSINS[c];
  return d ? iconeObjet({ icone: { forme: d[0], couleurs: d[1] } }, taille) : iconeUi(DE_L_INTERFACE[c] ?? 'ui-xp', taille);
}

/** Le petit plus d'une affinité, d'après les réglages du combat : « tous les 10 points : +1 Rideau ». */
export function effetSecondaire(e: Element): string {
  const t = CONST.AFFINITES_SECONDAIRES[e], quoi = `+${t.gain}${unite(t.carac)} ${t.carac === 'coupDeMaitre' ? 'de coup de maître' : nomCarac(t.carac)}`;
  return t.par as number === 1 ? `${quoi} par point` : `${quoi} tous les ${t.par} points`;
}
/** À quoi sert une caractéristique, en une phrase. */
export function sensCarac(c: CaracObjet): string {
  if (c.length === 1) return `Chaque point ajoute 1 % aux dégâts et aux soins de ${nomElement(c)}, et ${effetSecondaire(c as Element)}.`;
  if (c.startsWith('conservation')) return `Baisse les dégâts de ${nomElement(c.slice(-1))} que tu reçois. ${CONST.CONSERVATION.artisan} % au plus ; un chiffre négatif est une faiblesse.`;
  return ({
    victuailles: 'Ta vie. À zéro, tu rends ton tablier.', cm: 'Tes coups de main : ce que coûtent tes sorts. Ils reviennent à chaque tour.', pas: 'Les cases que tu peux marcher à chaque tour.',
    rayon: 'S’ajoute au Rayon des sorts qui le permettent.', commis: 'Le nombre de Commis que tu peux avoir en même temps.', toutes: 'Ajoute la même valeur à tes cinq affinités.',
    levure: 'Fait monter tous tes dégâts et tes soins : 1 % par point, dans tous les éléments.', coupDeMaitre: 'La chance de réussir un coup de maître, en plus de celle de chaque sort.',
    remontant: 'S’ajoute à chacun de tes soins.', ouverture: 'Le camp qui en a le plus ouvre le combat.', rideau: 'Retient les ennemis qui veulent quitter ton contact.',
    fauxFuyant: 'T’aide à quitter le contact d’un ennemi sans y laisser tes Pas.', savoirFaire: 'Plus d’XP à la fin des combats.', ristourne: 'Plus de chances de trouver des objets.'
  } as Partial<Record<CaracObjet, string>>)[c] ?? '';
}

export const NOMS_PLACES: Record<Emplacement, string> = {
  toque: 'Toque', tablier: 'Tablier', medaille: 'Médaille', bague1: 'Bague', bague2: 'Bague', ceinture: 'Ceinture', sabots: 'Sabots', outil: 'Outil', mascotte: 'Mascotte',
  monture: 'Monture', feve1: 'Fève', feve2: 'Fève', feve3: 'Fève', feve4: 'Fève', feve5: 'Fève', feve6: 'Fève'
};
export const FEVES = ['feve1', 'feve2', 'feve3', 'feve4', 'feve5', 'feve6'] as const satisfies readonly Emplacement[];
export const NOMS_GENRES: Record<EmplacementObjet, [string, string]> = {
  toque: ['Toque', 'Toques'], tablier: ['Tablier', 'Tabliers'], medaille: ['Médaille', 'Médailles'], bague: ['Bague', 'Bagues'], ceinture: ['Ceinture', 'Ceintures'],
  sabots: ['Sabots', 'Sabots'], outil: ['Outil', 'Outils'], mascotte: ['Mascotte', 'Mascottes'], monture: ['Monture', 'Montures'], feve: ['Fève', 'Fèves']
};
/** L'ombre de l'objet attendu, dans un emplacement vide. */
const OMBRES: Record<EmplacementObjet, string> = {
  toque: 'toque', tablier: 'tablier', medaille: 'medaille', bague: 'bague', ceinture: 'ceinture', sabots: 'sabots', outil: 'couteau', mascotte: 'oeuf', monture: 'sabot-corne', feve: 'feve'
};
export const ombrePlace = (g: EmplacementObjet, taille: number): HTMLElement => iconeObjet({ icone: { forme: OMBRES[g], couleurs: ['#A08A62', '#7E6A48'] } }, taille, { classe: 'ombre-place' });

export const nomDeClasse = (a: Pick<Artisan, 'classe' | 'apparence'>): string => { const c = D.tout.classes.find(x => x.id === a.classe); return (a.apparence.sexe === 'f' ? c?.feminin : c?.nom) ?? a.classe; };
export const niveauDe = (n: number): string => `niv. ${n}`;
/** Les valeurs finales d'un artisan, rangées comme les caractéristiques d'un objet. */
export function valeursDe(k: ReturnType<typeof systeme.caracteristiques>): Stats {
  return {
    ...k.affinites, ...k.carac, victuailles: k.victuaillesMax, cm: k.cm, pas: k.pas,
    ...Object.fromEntries(ELEMENTS.map(e => [`conservation${e}`, k.conservation[e]]))
  };
}

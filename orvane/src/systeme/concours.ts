// Le Concours des Halles : des brigades tenues par l'ordinateur, de la taille et du niveau de la tienne, et une cote qui monte ou descend.
// Un artisan simulé se bat comme un monstre pour le moteur : ses points, son équipement de référence et ses vrais sorts sont fondus dans une fiche.
import { affiniteAchetee, croissance, deriverArtisan, type StatsArtisan } from '../combat/artisan';
import { CONST } from '../combat/constantes';
import { courbe } from '../combat/monstres';
import { rangSort, sortAuRang } from '../combat/sorts';
import type { ArtisanCombat, MonstreCombat, OptionsCombat } from '../combat/types';
import { D } from '../donnees';
import { creerAlea } from '../noyau/alea';
import { JOURNEE } from '../noyau/horloge';
import { nombre, sansAccents } from '../noyau/textes';
import type { ContexteCombat, EvenementJeu } from '../types/api';
import { CLASSES, ELEMENTS, type ClasseId, type Element, type ElementSort } from '../types/commun';
import type { Brique, MonstreDef, SortDef } from '../types/contenu';
import type { ApparenceArtisan, Artisan, Compte } from '../types/etat';
import { artisanActif, brigade, niveauMoyen } from './compte';
import { CONCOURS, NIVEAU_MAX } from './constantes';
import { borner, entier } from './outils';
import { preparerCombat } from './preparation';
import { annoncer, changement, grouper } from './signaux';
import { CHEF_DOEUVRE } from './sorts';

/** De la plus faible à la plus forte. */
const NOMS = [
  'Les Fonds de Tiroir', 'Les Épluchures', 'Les Casse-Croûte', 'Les Pieds dans le Plat', 'La Soupe à la Grimace', 'Les Œufs Brouillés', 'Pain Perdu', 'Mi-Figue Mi-Raisin',
  'Les Petits Oignons', 'Les Bonnes Pâtes', 'Sel et Poivre', 'La Bande à Beurre', 'Les Mains Farinées', 'Les Vieilles Croûtes', 'L\'École du Rouleau', 'Les Coqs en Pâte',
  'La Main à la Pâte', 'Les Fines Gueules', 'Les Tabliers Rouges', 'Les Grosses Légumes', 'Les Toqués du Bocal', 'Chaud Devant', 'Haut les Fouets', 'Les Couteaux Tirés',
  'Les Durs à Cuire', 'La Cuillère d\'Argent', 'La Cerise sur le Gâteau', 'Les Cordons-Bleus', 'La Crème de la Crème', 'La Part du Lion', 'Le Dernier Service', 'Les Trois Étoiles'
];
const PRENOMS = {
  f: ['Madeleine', 'Clémentine', 'Olive', 'Suzette', 'Florentine', 'Charlotte', 'Cerise', 'Prune', 'Reinette', 'Mirabelle', 'Angélique', 'Capucine', 'Cannelle', 'Véronique'],
  h: ['Honoré', 'Marcellin', 'Colin', 'Basile', 'Anis', 'Romarin', 'Laurier', 'Gaston', 'Bernard', 'Félicien', 'Aubrac', 'Safran', 'Kirsch', 'Pépin']
};
const PEAUX = ['#F3D3B3', '#E3BC94', '#C98F62', '#9A6840', '#6E4527'], CHEVEUX = ['#2B2019', '#6B4A2E', '#A8743F', '#D9B36A', '#B5452C', '#8C8780'], YEUX = ['#4A3222', '#3E5C3A', '#3B5B7A', '#6B5A3E'];
const TENUES = ['#C8553D', '#588B8B', '#8A9A5B', '#D9A441', '#7D5A7A', '#3D5A80', '#A44A3F', '#5F7161'];

export interface ArtisanSimule { nom: string; classe: ClasseId; niveau: number; apparence: ApparenceArtisan }
export interface BrigadeAdverse {
  id: string; nom: string; cote: number;
  /** Chances de gagner d'après les cotes, de 0 à 1, et ce que la cote gagne ou perd. */
  chances: number; gain: number; perte: number;
  artisans: ArtisanSimule[];
}
export interface VueConcours {
  cote: number; victoires: number; defaites: number;
  /** Victoires d'affilée ; négatif : défaites d'affilée. */
  serie: number;
  rang: number; total: number;
  classement: { rang: number; nom: string; cote: number; toi: boolean }[];
  adversaires: BrigadeAdverse[];
}

const idDe = (i: number): string => `concours.${sansAccents(NOMS[i]!).replace(/œ/g, 'oe').replace(/[^a-z0-9]+/g, '-')}`;
const coteDeBase = (i: number): number => CONCOURS.cotes[0]! + (CONCOURS.cotes[1]! - CONCOURS.cotes[0]!) * i / (NOMS.length - 1);
/** La cote du jour : les autres brigades aussi ont leurs bons et leurs mauvais services. */
function coteDe(compte: Compte, i: number): number {
  const jour = Math.floor(compte.monde.temps / JOURNEE), derive = (creerAlea(`${compte.creeLe}/cote/${i}/${jour}`).suivant() - 0.5) * 2 * CONCOURS.derive;
  return Math.round(coteDeBase(i) + derive);
}
const chances = (cote: number, adverse: number): number => 1 / (1 + 10 ** ((adverse - cote) / 400));
const ecartDeCote = (cote: number, adverse: number, victoire: boolean): number => Math.round(CONCOURS.k * (Number(victoire) - chances(cote, adverse)));

/** Trois brigades à sa portée, de la plus faible à la plus forte ; elles changent après chaque match. */
function affiche(compte: Compte): number[] {
  const { cote, victoires, defaites } = compte.monde.concours, loin = (i: number) => Math.abs(coteDeBase(i) - cote);
  const proches = NOMS.map((_, i) => i).sort((a, b) => loin(a) - loin(b)).slice(0, CONCOURS.proches);
  return creerAlea(`${compte.creeLe}/affiche/${victoires + defaites}`).melange(proches).slice(0, CONCOURS.affiche).sort((a, b) => a - b);
}

// ---------------------------------------------------------------------------------------------------------------------
// Les artisans simulés
// ---------------------------------------------------------------------------------------------------------------------

/** Les mêmes gens à chaque rencontre ; seul leur niveau suit celui de la brigade d'en face. */
function equipe(compte: Compte, i: number, taille: number, niveau: number): ArtisanSimule[] {
  const alea = creerAlea(`${compte.creeLe}/brigade/${i}`), possibles = CLASSES.filter(c => D.grimoire(c).length), classes = alea.melange(possibles.length ? possibles : CLASSES);
  const noms = { f: alea.melange(PRENOMS.f), h: alea.melange(PRENOMS.h) }, tenue = [alea.choix(TENUES)!, '#FFFDF8', alea.choix(TENUES)!] as ApparenceArtisan['tenue'];
  return Array.from({ length: CONST.ARTISANS_MAX }, (_, k): ArtisanSimule => {
    const sexe = alea.chance(0.5) ? 'f' : 'h';
    return {
      nom: noms[sexe][k]!, classe: classes[k % classes.length]!, niveau: borner(niveau + alea.entier(-1, 1), 1, NIVEAU_MAX),
      apparence: { sexe, peau: alea.choix(PEAUX)!, cheveux: alea.choix(CHEVEUX)!, yeux: alea.choix(YEUX)!, tenue }
    };
  }).slice(0, taille);
}

const faitDesDegats = (effets: readonly Brique[] | undefined): boolean => (effets ?? []).some(b => b.type === 'degats' || ((b.type === 'si' || b.type === 'pose') && faitDesDegats(b.effets)));
/** Un sort par emplacement appris, au bon rang : des copies, qu'on peut modifier. */
function sortsDe({ classe, niveau }: ArtisanSimule, graine: string): SortDef[] {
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
  const points = CONST.CAPITAL_PAR_NIVEAU * (niveau - 1), places = Math.round(points * CONCOURS.affinite), eq = D.courbes.EQUIPEMENT?.[niveau];
  return deriverArtisan({
    niveau, affinites: { [element]: affiniteAchetee(places) }, capital: { victuailles: points - places },
    equipement: eq ? { affinites: { [element]: eq.affinite }, victuailles: eq.victuailles, levure: eq.levure, cm: eq.cm, pas: eq.pas, rideau: eq.rideau } : {}
  });
}
/** Le moteur n'ajoute ni affinité ni Levure aux coups d'un monstre : on les compte ici. Les Commis, eux, suivent leur propre règle. */
function renforcer(effets: Brique[] | undefined, element: ElementSort, facteur: (e: ElementSort) => number): void {
  for (const b of effets ?? []) {
    if (b.type === 'degats' || b.type === 'soin') {
      const f = facteur(b.element ?? (b.type === 'degats' ? element : 'N')), fois = (v: number | undefined) => Math.max(1, Math.round((v ?? 0) * f));
      b.min = fois(b.min); b.max = fois(b.max);
      if (Array.isArray(b.maitre)) b.maitre = [fois(b.maitre[0]), fois(b.maitre[1])];
    }
    if (b.type === 'si' || b.type === 'pose') renforcer(b.effets, element, facteur);
  }
}
function enMonstre(a: ArtisanSimule, uid: string, force: number): MonstreCombat {
  const n = a.niveau, sorts = sortsDe(a, uid), s = statsDe(n, elementPrincipal(sorts)), victuaillesMax = Math.max(1, Math.round(s.victuailles * force));
  const part = (v: number, c: 'O' | 'R') => v / Math.max(1, courbe(c, n)), facteur = (e: ElementSort) => force * (100 + s.carac.levure + (e === 'N' ? 0 : s.affinites[e])) / 100;
  for (const x of sorts) renforcer(x.effets, x.element, facteur);
  const def: MonstreDef = {
    id: uid, nom: a.nom, zone: null, niveaux: [n, n], role: 'melee', comportement: sorts.some(x => x.rayon.max >= 4 && faitDesDegats(x.effets)) ? 'tire' : 'colle', famille: 'artisan',
    multiplicateurs: { victuailles: victuaillesMax / Math.max(1, courbe('H', n)), degats: 1 }, cm: s.cm, pas: s.pas, rayon: s.carac.rayon, ouverture: part(s.carac.ouverture, 'O'),
    rideau: part(s.carac.rideau, 'R'), fauxFuyant: part(s.carac.fauxFuyant, 'R'), conservation: s.conservation, commis: s.carac.commis, sorts, butin: [], xp: 1, ble: 1, dessin: `artisan.${a.classe}`, texte: ''
  };
  return { uid, def, niveau: n, victuaillesMax, multDegats: 1, nom: a.nom };
}

// ---------------------------------------------------------------------------------------------------------------------
// Le panneau, le match, le verdict
// ---------------------------------------------------------------------------------------------------------------------

function adverse(compte: Compte, i: number, tous: readonly Artisan[]): BrigadeAdverse {
  const { cote } = compte.monde.concours, autre = coteDe(compte, i);
  return {
    id: idDe(i), nom: NOMS[i]!, cote: autre, chances: chances(cote, autre), gain: ecartDeCote(cote, autre, true), perte: ecartDeCote(cote, autre, false),
    artisans: tous.length ? equipe(compte, i, tous.length, niveauMoyen(tous)) : []
  };
}
/** Tout ce que montre le panneau du Concours. */
export function concours(compte: Compte): VueConcours {
  const { cote, victoires, defaites, serie } = compte.monde.concours, tous = brigade(compte);
  // À cote égale, le joueur passe devant.
  const classement = [{ nom: 'Ta brigade', cote, toi: true }, ...NOMS.map((nom, i) => ({ nom, cote: coteDe(compte, i), toi: false }))].sort((a, b) => b.cote - a.cote).map((l, i) => ({ rang: i + 1, ...l }));
  return { cote, victoires, defaites, serie, rang: classement.find(l => l.toi)!.rang, total: classement.length, classement, adversaires: affiche(compte).map(i => adverse(compte, i, tous)) };
}

/**
 * De quoi lancer un match contre une brigade de l'affiche ; il ne manque que la carte et la graine. La brigade s'y présente le ventre plein.
 * `dessins` : à qui ressemble chaque adversaire, d'après son identifiant de combattant.
 */
export function combatConcours(compte: Compte, id: string): {
  adversaire: BrigadeAdverse; artisans: ArtisanCombat[]; monstres: MonstreCombat[]; dessins: Record<string, ArtisanSimule>; options: OptionsCombat['options']; contexte: ContexteCombat;
} | null {
  const tous = brigade(compte), i = affiche(compte).find(x => idDe(x) === id);
  if (i === undefined || !tous.length) return null;
  const adversaire = adverse(compte, i, tous), [min, max] = CONCOURS.force as [number, number], [bas, haut] = CONCOURS.cotes as [number, number];
  const force = borner(min + (max - min) * (adversaire.cote - bas) / (haut - bas), min, max);
  const artisans = tous.map(a => { const c = preparerCombat(a, a.aide ? 'ia' : 'joueur'); return { ...c, victuailles: c.victuaillesMax }; });
  return {
    adversaire, artisans, monstres: adversaire.artisans.map((a, k) => enMonstre(a, `${id}-${k + 1}`, force)), dessins: Object.fromEntries(adversaire.artisans.map((a, k) => [`${id}-${k + 1}`, a])),
    options: { minuteur: compte.options.minuteur },
    contexte: {
      carteId: artisanActif(compte).position.carte, groupe: id, special: 'concours', arrivage: 0, bonusCommande: Object.fromEntries(tous.map(a => [a.id, compte.options.bonusCommande]))
    }
  };
}

/** Fin d'un match : la cote, la série. Quitter le match, c'est le perdre. */
export function matchFini(compte: Compte, id: string | undefined, victoire: boolean, dire: (e: EvenementJeu) => void): void {
  const i = NOMS.findIndex((_, k) => idDe(k) === id), c = compte.monde.concours;
  if (i < 0) return;
  grouper('concours', () => {
    const ecart = ecartDeCote(c.cote, coteDe(compte, i), victoire);
    c.cote = Math.max(0, c.cote + ecart);
    if (victoire) { c.victoires++; c.serie = Math.max(0, c.serie) + 1; } else { c.defaites++; c.serie = Math.min(0, c.serie) - 1; }
    changement('concours');
    dire({ type: 'compteur', compteur: 'concours-matchs', n: 1 });
    if (victoire) dire({ type: 'compteur', compteur: 'concours-victoires', n: 1 });
    // Ce compteur-là garde la meilleure cote : les succès le lisent.
    dire({ type: 'compteur', compteur: 'concours-cote', n: Math.max(0, c.cote - entier(compte.compteurs['concours-cote'], 0)) });
    annoncer(`Concours des Halles : ta cote passe à ${nombre(c.cote)} (${ecart < 0 ? '−' : '+'}${Math.abs(ecart)}).`, victoire ? 'succes' : 'info');
  });
}

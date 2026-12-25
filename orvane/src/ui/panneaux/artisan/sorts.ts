// Un sort expliqué en français, avec ses chiffres pour cet artisan (demandés au combat, voir banc.ts).
import { CONST, nomEtat, combatPlus } from '../../../combat';
import { invoquerCommis } from '../../../combat/commis';
import { calculerDegats, calculerSoin } from '../../../combat/degats';
import type { Acteur, Sort } from '../../../combat/interne';
import { raisonForme } from '../../../combat/lancer';
import { croissance } from '../../../combat/artisan';
import { chanceMaitre, normaliserSort, rangSort, rayonMax, sortAuRang } from '../../../combat/sorts';
import { contenuCourant } from '../../../donnees';
import { iconeElement, iconeObjet, iconeUi } from '../../../rendu/icones';
import { nombre, pluriel } from '../../../noyau/textes';
import type { Case, ElementSort } from '../../../types/commun';
import type { Brique, CaracBonus, CaracObjet, EtatId, SortDef, ZoneSort } from '../../../types/contenu';
import { h, type Enfant } from '../../dom';
import { SENS_ETATS } from '../../hud/mots';
import type { Banc } from './banc';
import { iconeCarac, nomCarac, nomElement, signe, unite } from './mots';

/** Une conséquence du sort : un dessin, ce qui compte en gras, puis la phrase. */
export interface Effet {
  /** Dessiné à la demande : une carte n'en montre qu'un. */
  icone: () => HTMLElement; fort: string; texte?: string;
  /** Les mêmes chiffres sur un coup de maître. */
  maitre?: string;
  detail?: string; el?: ElementSort;
  /** Ce qui se passe ensuite : sous condition, quand l'objet posé agit, avec les sorts du Commis. */
  dedans?: Groupe[];
}
export interface Groupe { titre: string; effets: Effet[] }

const TAILLE = 28, dessin = (forme: string, ...couleurs: string[]): HTMLElement => iconeObjet({ icone: { forme, couleurs } }, TAILLE);
export const deElement = (e: string): string => (e === 'N' ? 'neutres' : /^[AEIOUÉ]/.test(nomElement(e)) ? `d’${nomElement(e)}` : `de ${nomElement(e)}`);
const plage = (a: number, b: number): string => (a === b ? nombre(a) : `${nombre(a)} à ${nombre(b)}`);
const tours = (n: number): string => pluriel(n, 'tour');
const cases = (n: number): string => pluriel(n, 'case');
const pendant = (n = 0): string => (n > 0 ? `pendant ${tours(n)}` : 'pour tout le combat');
/** Sur soi, le tour où l'on lance compte déjà. */
const surMoi = (n = 0): string => (n <= 0 ? 'pour tout le combat' : n === 1 ? 'jusqu’à la fin de ton tour' : n === 2 ? 'jusqu’à la fin de ton prochain tour' : `pendant ${tours(n)}, celui-ci compris`);
const dansTours = (n: number): string => (n <= 0 ? 'tout de suite' : n === 1 ? 'au début de ton prochain tour' : `dans ${tours(n)}, au début de ton tour`);

/** Le sort au rang de l'artisan, prêt à lire. Un sort déjà monté en rang (barre, grimoire) reste tel quel. */
export const preparer = (s: SortDef, niveau: number): Sort => ((s as Sort).rang || !s.emplacement ? normaliserSort(s) : sortAuRang(s, rangSort(s.niveau, niveau), croissance(niveau)));

// ---------------------------------------------------------------------------------------------------------------------
// États, bonus, conditions
// ---------------------------------------------------------------------------------------------------------------------

const DESSINS_ETATS: Partial<Record<EtatId, [string, ...string[]]>> = {
  ramolli: ['beurre-motte', '#F0D27A', '#C99A3B'], enracine: ['racine', '#8A5A34', '#5E7F43'], plante: ['carotte', '#D9772F', '#5E7F43'], glissant: ['bouteille', '#C9B23C', '#6B4326'],
  derobe: ['cape', '#4A4458', '#8D86A6'], nappe: ['creme-bol', '#F7E6EE', '#D98CA8'], fume: ['cendre', '#8D877E', '#5B554D'], attendri: ['viande-tranche', '#B8433C', '#F0D9C4'],
  affine: ['fromage-part', '#E8B84A', '#B97A2A'], feve: ['feve', '#F2E4C4', '#3F6B8E'], etourdi: ['clochette', '#D9A93A', '#6B4326'], invulnerable: ['carapace', '#7FA37A', '#4C6B4A'],
  silence: ['bouchon', '#C39A66', '#7A5634'], marque: ['etiquette', '#D9A93A', '#8E2A2B'], pesant: ['pierre', '#8F8A80', '#5E5A52'], aveugle: ['farine-tas', '#F3ECDC', '#CDBE9C']
};
const iconeEtat = (e: EtatId): HTMLElement => { const d = DESSINS_ETATS[e]; return d ? dessin(...d) : iconeElement(e === 'brule' ? 'F' : 'E', TAILLE); };

/** Ce que l'état fait vraiment, avec les réglages du combat. */
function sensEtat(v: Vue, b: Brique): string {
  const e = b.etat!, r = CONST.ETATS[e], n = Math.min(r.max, b.couches ?? 1);
  switch (e) {
    case 'brule': return `Perd ${nombre(calculerDegats(v.qui, v.b.cible, (b.valeur || r.degats!) * n, { element: 'F', sort: v.sort, dist: 0, baisse: false }))} Victuailles au début de chacun de ses tours.`;
    case 'ramolli': return `Perd ${pluriel(Math.min(n, CONST.RETRAIT_MAX.pas), 'Pas', 'Pas')} à son tour.`;
    case 'fume': return `Fait ${-r.degatsPct!} % de dégâts en moins.`;
    case 'attendri': return `Perd ${r.conservation![n]} % de Conservation dans tous les éléments.`;
    case 'marque': return `Reçoit ${b.valeur ?? r.degatsRecusPct} % de dégâts en plus.`;
    case 'affine': return `Gagne une couche à la fin de chacun de ses tours, ${r.max} au plus : d’autres sorts en profitent.`;
    case 'feve': return 'Qui la fait tomber gagne 1 CM.';
    case 'maree-haute': return `${signe(r.rayon!)} de Rayon pour toi.`;
    case 'maree-basse': return `${signe(r.degatsPct!)} % de dégâts pour toi.`;
    case 'enracine': return 'Ne peut plus marcher.';
    case 'plante': return 'Ne peut être ni poussé, ni attiré, ni échangé.';
    case 'glissant': return 'Quitte le contact sans y laisser de Pas.';
    case 'derobe': return 'L’autre camp ne le voit plus.';
    case 'nappe': return 'Le glaçage tient tant que le bouclier tient.';
    default: { const s = SENS_ETATS[e]; return `${s.charAt(0).toUpperCase()}${s.slice(1)}.`; }
  }
}

const EN_CARAC: Partial<Record<CaracBonus, CaracObjet>> = { conservation: 'conservationT' };
function bonus(b: Brique): { icone: () => HTMLElement; fort: string; quoi: string } {
  const c = b.carac!, v = b.valeur ?? 0;
  if (c === 'degatsPct') return { icone: () => iconeUi('ui-epee', TAILLE), fort: signe(v, ' %'), quoi: 'de dégâts' };
  if (c === 'conservation') return { icone: () => iconeUi('ui-bouclier', TAILLE), fort: signe(v, ' %'), quoi: 'de Conservation' };
  if (c === 'cm') return { icone: () => iconeCarac(c, TAILLE), fort: signe(v, ' CM'), quoi: '' };
  return { icone: () => iconeCarac(EN_CARAC[c] ?? (c as CaracObjet), TAILLE), fort: signe(v, unite(c)), quoi: c === 'coupDeMaitre' ? 'de coup de maître' : `de ${nomCarac(c as CaracObjet)}` };
}
function condition(b: Brique): string {
  switch (b.condition) {
    case 'cibleBlessee': return 'Si la cible a moins de la moitié de ses Victuailles';
    case 'dansLeDos': return 'Si tu frappes dans le dos';
    case 'auContact': return 'Si la cible est au contact';
    case 'cibleAffinee': return `Si la cible a ${pluriel(b.n || 1, 'couche')} d’Affiné${(b.n || 1) < CONST.ETATS.affine.max ? ' ou plus' : ''}`;
    case 'mareeHaute': return 'À marée haute';
    case 'mareeBasse': return 'À marée basse';
    case 'buffetComplet': return `Si ton Buffet est complet (${CONST.PIEGES_PAR_POSEUR} pièges posés)`;
    case 'cibleTombe': return 'Si la cible tombe';
    default: return 'Parfois';
  }
}
const FAMILLES: Record<string, string> = {
  fournee: 'tes fournées', piege: 'tes pièges', nappe: 'tes nappes', graine: 'tes graines', ustensile: 'tes Ustensiles', soin: 'tes soins', commis: 'tes Commis', degats: 'tes attaques',
  bouclier: 'tes boucliers', pousse: 'les sorts qui repoussent', attire: 'les sorts qui attirent', retire: 'les sorts qui retirent des CM ou des Pas', etat: 'les sorts qui donnent un état',
  rebond: 'les sorts qui rebondissent', pose: 'ce que tu poses au sol', bond: 'tes sauts'
};
function renforce(quoi: string): string {
  const [genre, nom] = quoi.split(':');
  if (genre === 'famille') return FAMILLES[nom!] ?? 'certains sorts';
  if (genre === 'element') return `tes sorts ${deElement(nom!)}`;
  const s = contenuCourant().sorts.get(quoi);
  return s ? `« ${s.nom} »` : 'certains sorts';
}

// ---------------------------------------------------------------------------------------------------------------------
// Les effets, un par un
// ---------------------------------------------------------------------------------------------------------------------

/** D'où l'on regarde : le combattant qui frappe (l'artisan ou son Commis), le sort, et s'il peut réussir un coup de maître. */
interface Vue { b: Banc; qui: Acteur; sort: Sort; maitre: boolean }
const versSoi = (v: Vue): string => (v.qui === v.b.moi ? 'vers toi' : 'vers lui');

const POSES: Record<string, (v: Vue, b: Brique, dedans: Effet[]) => Effet> = {
  nappe: (_, b, effets) => ({
    icone: () => dessin('tissu', ...(b.effets?.some(x => x.type === 'soin') ? ['#F5EFDD', '#7FA37A'] : ['#F5EFDD', '#B8433C'])), fort: 'Une nappe', texte: `reste au sol ${pendant(b.tours)}`,
    dedans: [{ titre: `${b.touche === 'allies' ? 'L’allié' : 'L’ennemi'} qui ${b.declenche === 'entree' ? 'y entre' : b.declenche === 'fin' ? 'y finit son tour' : 'y commence son tour'}`, effets }]
  }),
  piege: (_, b, effets) => ({
    icone: () => dessin('pince', '#A9793F', '#6B4326'), fort: 'Un piège', texte: b.tours ? `caché, ${pendant(b.tours)}` : 'caché, jusqu’à ce qu’on marche dessus', detail: `${CONST.PIEGES_PAR_POSEUR} pièges au plus en même temps.`,
    dedans: [{ titre: 'L’ennemi qui y met le pied s’arrête', effets }]
  }),
  fournee: (_, b, effets) => ({
    icone: () => dessin('pain-rond', '#D9913F', '#8A4A1E'), fort: 'Une fournée', texte: b.tours ? `cuit, puis éclate ${dansTours(b.tours)}` : 'éclate tout de suite',
    detail: [b.cuitTout ? 'Fait d’abord éclater tes autres fournées.' : '', b.victuailles ? `Elle bloque sa case, et l’ennemi peut la casser : ${nombre(b.victuailles)} Victuailles.` : ''].filter(Boolean).join(' ') || undefined,
    dedans: [{ titre: 'En éclatant', effets }]
  }),
  graine: (v, b) => ({
    icone: () => dessin('graines', '#8FA653', '#5B3A1E'), fort: 'Une graine', texte: `germe ${dansTours(Math.max(1, b.tours || 0))}`, detail: 'Elle attend si sa case est prise, ou si tu as déjà tous tes Commis.',
    dedans: b.commis ? [{ titre: 'Elle devient un Commis', effets: [commis(v, b.commis)] }] : undefined
  }),
  ustensile: (_, b, effets) => ({
    icone: () => dessin('poele', '#4C4A48', '#8A5A34'), fort: b.nom ?? 'Un Ustensile', texte: `tient ${b.tours ? tours(b.tours) : 'tout le combat'}, ${nombre(b.victuailles ?? 0)} Victuailles`, detail: 'Il bloque le passage et la vue ; l’ennemi peut le casser.',
    dedans: effets.length ? [{ titre: 'Au début de chacun de tes tours', effets }] : undefined
  })
};
/** Le Commis tel qu'il arrivera en jeu : le moteur le crée pour de vrai sur le banc. */
function commis(v: Vue, fiche: NonNullable<Brique['commis']>): Effet {
  const { etat } = v.b, avant = etat.combattants.length, k = invoquerCommis(etat, v.qui, fiche, [3, 3], []);
  if (!k) return { icone: () => iconeUi('menu-brigade', TAILLE), fort: fiche.nom, texte: 'vient t’aider' };
  etat.combattants.splice(avant);
  return {
    icone: () => iconeUi('menu-brigade', TAILLE), fort: k.nom, texte: `vient t’aider : ${nombre(k.victuaillesMax)} Victuailles, ${k.cmBase} CM, ${pluriel(k.pasBase, 'Pas', 'Pas')}`, detail: 'Ce Commis joue tout seul, juste après toi.',
    dedans: k.sorts.map(s => ({ titre: `${s.nom} (${s.cm} CM, ${texteRayon(s, rayonMax(k, s), 'lui')})`, effets: lignes({ b: v.b, qui: k, sort: s, maitre: s.maitre > 0 }, s.effets) }))
  };
}

const EFFETS: Record<Brique['type'], (v: Vue, b: Brique) => Effet> = {
  degats(v, b) {
    // Un sort de monstre dit sa force en multiple d'un coup ordinaire : sans le monstre, pas de chiffre.
    if (b.min === undefined) return { icone: () => iconeElement(b.element ?? v.sort.element, TAILLE), fort: 'Frappe', texte: `en ${nomElement(b.element ?? v.sort.element)}`, el: b.element ?? v.sort.element };
    const e = b.element ?? v.sort.element, f = (jet = 0) => calculerDegats(v.qui, v.b.cible, jet, { element: e, sort: v.sort, dist: 0, baisse: false });
    return { icone: () => iconeElement(e, TAILLE), fort: plage(f(b.min), f(b.max)), texte: `dégâts ${deElement(e)}`, maitre: v.maitre && b.maitre ? plage(f(b.maitre[0]), f(b.maitre[1])) : undefined, el: e };
  },
  soin(v, b) {
    const f = (jet = 0) => calculerSoin(v.qui, b, jet, { sort: v.sort, dist: 0, baisse: false });
    return { icone: () => iconeUi('coeur', TAILLE), fort: `+${plage(f(b.min), f(b.max))}`, texte: 'Victuailles rendues', maitre: v.maitre && b.maitre ? `+${plage(f(b.maitre[0]), f(b.maitre[1]))}` : undefined };
  },
  bouclier: (v, b) => ({
    icone: () => iconeUi('ui-bouclier', TAILLE), fort: `${nombre(b.valeur ?? 0)}`, texte: `de bouclier ${b.qui === 'soi' ? 'pour toi, ' : ''}${b.qui === 'soi' || (v.sort.cible === 'soi' && v.sort.zone.forme === 'case') ? surMoi(b.tours) : pendant(b.tours)}`,
    detail: b.couchesMax === 1 ? 'Le relancer remplace le premier.' : b.couchesMax ? `Il se cumule : ${b.couchesMax} au plus.` : undefined
  }),
  pousse: (v, b) => ({
    icone: () => dessin('rouleau', '#C98A4B', '#8A5A34'), fort: `Repousse de ${cases(b.cases ?? 1)}`,
    detail: v.sort.touche === 'allies' ? undefined : `Contre un obstacle, chaque case manquée fait ${nombre(CONST.ECRASEMENT.base + Math.floor(v.qui.niveau / CONST.ECRASEMENT.diviseurNiveau))} dégâts d’Écrasement.`
  }),
  attire: (v, b) => ({ icone: () => dessin('harpon', '#9AA3A8', '#8A5A34'), fort: `Attire de ${cases(b.cases ?? 1)}`, texte: versSoi(v) }),
  ramene: (v, b) => ({ icone: () => dessin('ficelle', '#D9B978', '#8A5A34'), fort: `Ramène de ${cases(b.cases ?? 1)}`, texte: versSoi(v) }),
  bond: () => ({ icone: () => dessin('bottes', '#8A5A34', '#4B2E18'), fort: 'Tu sautes', texte: 'sur la case visée' }),
  echange: () => ({ icone: () => dessin('jeton', '#D9A93A', '#8E5A1E'), fort: 'Tu échanges ta place', texte: 'avec la cible' }),
  'dans-le-dos': () => ({ icone: () => dessin('cape', '#5B4636', '#C9A46A'), fort: 'Tu passes dans le dos', texte: 'de la cible' }),
  etat(v, b) {
    const moi = v.sort.cible === 'soi' && v.sort.zone.forme === 'case' && v.sort.touche === 'allies', n = b.couches ?? 1, duree = b.tours ?? CONST.ETATS[b.etat!].tours;
    return { icone: () => iconeEtat(b.etat!), fort: `${nomEtat[b.etat!]}${n > 1 ? ` × ${n}` : ''}`, texte: moi ? surMoi(duree) : pendant(duree), detail: sensEtat(v, b) };
  },
  retire(_, b) {
    const cm = b.quoi === 'cm', max = cm ? CONST.RETRAIT_MAX.cm : CONST.RETRAIT_MAX.pas;
    return { icone: () => iconeUi(cm ? 'ui-cm' : 'ui-pas', TAILLE), fort: `−${b.n ?? 1} ${cm ? 'CM' : 'Pas'}`, texte: 'à son prochain tour', detail: `Un même ennemi n’en perd jamais plus de ${max} par tour.` };
  },
  bonus(_, b) {
    const { icone, fort, quoi } = bonus(b), qui = b.qui ?? 'cible';
    return { icone, fort, texte: [quoi, qui === 'soi' ? `pour toi, ${surMoi(b.tours)}` : `${qui === 'allies' ? 'pour toute la brigade' : qui === 'ennemis' ? 'pour tous les ennemis' : 'pour la cible'}, ${pendant(b.tours)}`].filter(Boolean).join(' ') };
  },
  gainCM: (_, b) => ({ icone: () => iconeUi('ui-cm', TAILLE), fort: `+${b.n ?? 1} CM`, texte: b.qui === 'allies' ? 'pour toute la brigade' : 'pour toi' }),
  entame: (_, b) => ({ icone: () => dessin('couteau', '#C9CED1', '#6B4326'), fort: `Entame à ${b.part ?? 25} %`, texte: pendant(b.tours ?? 1), detail: `Cette part des Victuailles perdues ne se soigne plus de tout le combat (${String(CONST.ENTAME.pct).replace('.', ',')} % d’habitude).` }),
  rebond: (_, b) => ({ icone: () => dessin('ressort', '#B9BEC2', '#6E7A80'), fort: `Rebondit ${b.fois ?? 1} fois`, texte: `à ${cases(b.rayon ?? 2)} au plus`, detail: `Sur l’ennemi le plus proche, avec ${b.part ?? 50} % des dégâts. Jamais deux fois sur le même.` }),
  renforce: (_, b) => ({ icone: () => dessin('levain-pot', '#EAD9B0', '#C98A3E'), fort: signe(b.valeur ?? 0, ' %'), texte: `pour ${renforce(b.quoi ?? '')}, ${b.fois ? `${pluriel(b.fois, 'fois', 'fois')}, ` : ''}${surMoi(b.tours)}`, detail: b.poses ? 'Même ce qui est déjà posé.' : undefined }),
  si: (v, b) => ({ icone: () => h('span'), fort: '', dedans: [{ titre: condition(b), effets: lignes(v, b.effets) }] }),
  pose(v, b) {
    // Un objet qui agit plus tard a sa propre chance de coup de maître.
    const taux = b.maitre as unknown as number, e = (POSES[b.quoi ?? ''] ?? POSES.nappe)!(v, b, lignes({ ...v, maitre: taux > 0 }, b.effets)), z = b.zone;
    const large = z && z.forme !== 'case' && b.effets?.length ? `${b.quoi === 'ustensile' || b.quoi === 'piege' ? 'Il' : 'Elle'} touche ${texteZone(z)}.` : '';
    return { ...e, detail: [e.detail, large].filter(Boolean).join(' ') || undefined };
  },
  invoque: (v, b) => (b.commis ? { ...commis(v, b.commis), icone: () => iconeUi('menu-brigade', TAILLE) } : { icone: () => iconeUi('menu-brigade', TAILLE), fort: 'Appelle un Commis' }),
  vole: (_, b) => ({ icone: () => iconeUi(b.quoi === 'victuailles' ? 'coeur' : b.quoi === 'cm' ? 'ui-cm' : 'ui-pas', TAILLE), fort: b.quoi === 'victuailles' ? `Rend ${b.part ?? CONST.VOL_PART} %` : `Vole ${b.n ?? 1} ${b.quoi === 'cm' ? 'CM' : 'Pas'}`, texte: b.quoi === 'victuailles' ? 'des dégâts en Victuailles' : 'à la cible' }),
  dissipe: v => ({ icone: () => dessin('pelle', '#C98A4B', '#6B4326'), fort: 'Efface', texte: v.sort.touche === 'allies' ? 'les états et les malus qui gênent la cible' : 'ce qui aide la cible' })
};
function lignes(v: Vue, effets: readonly Brique[] | undefined): Effet[] {
  const out = (effets ?? []).map(b => EFFETS[b.type](v, b));
  // Plusieurs « si » de même condition se lisent d'un coup.
  return out.reduce<Effet[]>((l, e) => {
    const avant = l[l.length - 1];
    if (!e.fort && avant && !avant.fort && avant.dedans![0]!.titre === e.dedans![0]!.titre) avant.dedans![0]!.effets.push(...e.dedans![0]!.effets); else l.push(e);
    return l;
  }, []);
}
export const effetsDe = (b: Banc, s: Sort): Effet[] => lignes({ b, qui: b.moi, sort: s, maitre: s.maitre > 0 }, s.effets);

/** Tout un sort en quelques mots, pour une carte : son plus gros chiffre, sinon son premier effet. */
export function resume(effets: readonly Effet[]): Effet | null {
  const plats: Effet[] = [], voir = (l: readonly Effet[]) => { for (const e of l) { if (e.fort) plats.push(e); for (const g of e.dedans ?? []) voir(g.effets); } };
  voir(effets);
  return plats.find(e => e.el) ?? plats.find(e => /^\+?\d/.test(e.fort)) ?? plats[0] ?? null;
}

// ---------------------------------------------------------------------------------------------------------------------
// Portée, zone, limites
// ---------------------------------------------------------------------------------------------------------------------

export function texteRayon(s: Sort, max: number, soi = 'toi'): string {
  if (s.cible === 'soi' || max === 0) return `sur ${soi}`;
  if (max === 1) return s.rayon.min ? 'au contact' : `sur ${soi} ou au contact`;
  return `Rayon ${s.rayon.min === max ? max : `${s.rayon.min} à ${max}`}`;
}
const FORMES: Record<ZoneSort['forme'], string> = {
  case: 'une seule case', croix: 'en croix', rond: 'en rond', anneau: 'en anneau', ligne: 'en ligne', travers: 'en travers', cone: 'en cône', 'demi-rond': 'en demi-rond', carre: 'en carré', terrain: 'tout le terrain'
};
/** Une carte vide assez grande pour toutes les zones, et sa case du milieu. */
const GRAND = 27, MILIEU = 13;
const CARTE_VIDE = { nom: '', largeur: GRAND, hauteur: GRAND, lignes: Array.from({ length: GRAND }, () => '.'.repeat(GRAND)), decors: {}, departs: [] };
const zoneAutour = (z: ZoneSort): Case[] => combatPlus.casesZone({ carte: CARTE_VIDE }, z, [MILIEU - 1, MILIEU], [MILIEU, MILIEU]).map(x => [x.case[0] - MILIEU, x.case[1] - MILIEU]);
export function texteZone(z: ZoneSort): string {
  return z.forme === 'case' || z.forme === 'terrain' ? FORMES[z.forme] : `${cases(zoneAutour(z).length)} ${FORMES[z.forme]}`;
}
/** La zone à montrer : celle du sort, sinon celle de ce qu'il pose. */
export function zoneMontree(s: Sort): { zone: ZoneSort; pose: boolean } | null {
  if (s.zone.forme !== 'case') return { zone: s.zone, pose: false };
  const p = s.effets.find(b => b.type === 'pose' && b.zone && b.zone.forme !== 'case');
  return p ? { zone: p.zone!, pose: true } : null;
}

export interface Fait { icone: HTMLElement; valeur: string; nom: string }
/** La chance de coup de maître : celle du sort, sinon celle de ce qu'il pose. */
const tauxMaitre = (b: Banc, s: Sort): number => chanceMaitre(b.moi, s.maitre || Math.max(0, ...s.effets.map(x => (x.type === 'pose' ? (x.maitre as unknown as number) || 0 : 0))));
/** Les quatre chiffres qu'on regarde en premier. */
export function faits(b: Banc, s: Sort): Fait[] {
  const max = rayonMax(b.moi, s), taux = tauxMaitre(b, s), t = 30;
  return [
    { icone: iconeUi('ui-cm', t), valeur: String(s.cm), nom: 'CM' },
    { icone: iconeUi('ui-rayon', t), valeur: s.cible === 'soi' || max === 0 ? 'sur toi' : max === 1 ? '1' : s.rayon.min === max ? String(max) : `${s.rayon.min} à ${max}`, nom: max === 1 && s.cible !== 'soi' ? 'au contact' : 'Rayon' },
    { icone: iconeCarac('coupDeMaitre', t), valeur: taux ? `${taux} %` : 'aucun', nom: 'coup de maître' },
    { icone: iconeUi('ui-sablier', t), valeur: s.relance > 1 ? `1 sur ${s.relance}` : s.parTour ? String(s.parTour) : 'libre', nom: s.relance > 1 ? 'tours' : 'par tour' }
  ];
}
const VISE: Record<SortDef['cible'], string> = {
  ennemi: 'Vise un ennemi', allie: 'Vise un allié', combattant: 'Vise n’importe quel combattant', caseLibre: 'Vise une case libre', case: 'Vise une case, vide ou non', soi: 'Se lance sur toi'
};
const LANCERS: Record<SortDef['lancer'], string | null> = { libre: null, ligne: 'En ligne droite', diagonale: 'En diagonale', 'ligne+diagonale': 'En ligne ou en diagonale' };
/** Le reste des règles, en petites phrases. */
export function regles(b: Banc, s: Sort): string[] {
  const max = rayonMax(b.moi, s), loin = s.cible !== 'soi' && max > 1, plus = s.rayon.modifiable ? max - s.rayon.max : 0;
  return [
    VISE[s.cible], s.suitLaMain ? 'Prend toujours ton élément le plus fort' : null, loin ? LANCERS[s.lancer] : null, loin ? (s.vue ? 'Il faut voir la case' : 'Pas besoin de voir la case') : null, plus > 0 ? `${signe(plus)} grâce à ton Rayon` : loin && !s.rayon.modifiable ? 'Ton Rayon n’y ajoute rien' : null,
    s.relance > 1 && s.parTour ? pluriel(s.parTour, 'lancer') + ' ce tour-là' : null, s.parCible ? `${pluriel(s.parCible, 'fois', 'fois')} par cible` : null, s.relanceInitiale ? `Pas avant ton ${s.relanceInitiale + 1}e tour` : null,
    s.plafondPose ? `${s.plafondPose} au plus sur le terrain` : null
  ].filter((x): x is string => !!x);
}

// ---------------------------------------------------------------------------------------------------------------------
// Les petits plans en losanges
// ---------------------------------------------------------------------------------------------------------------------

export function svg(tag: string, attrs: Record<string, string | number>, ...enfants: (Element | null)[]): SVGElement {
  const e = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
  e.append(...enfants.filter((x): x is Element => !!x));
  return e;
}
const L = 16, H = 8, EPAIS = 5, ecran = (x: number, y: number): [number, number] => [(x - y) * L, (x + y) * H];
type Genre = 'sol' | 'vise' | 'touche';
/** Un plan vu comme en combat. `ou` : la case du lanceur (toque) et celle visée (anneau). */
function plan(dalles: Map<string, Genre>, ou: { lanceur?: Case; cible?: Case }, etiquette: string): SVGElement {
  const liste = [...dalles].map(([k, genre]) => { const [x, y] = k.split(',').map(Number) as [number, number]; return { x, y, genre }; }).sort((a, b) => a.x + a.y - b.x - b.y || a.x - b.x);
  const p = liste.map(d => ecran(d.x, d.y)), x0 = Math.min(...p.map(q => q[0])) - L - 2, x1 = Math.max(...p.map(q => q[0])) + L + 2, y0 = Math.min(...p.map(q => q[1])) - H - 14, y1 = Math.max(...p.map(q => q[1])) + H + EPAIS + 3;
  const marque = (c: Case | undefined, dessiner: (x: number, y: number) => SVGElement) => (c ? dessiner(...ecran(c[0], c[1])) : null);
  return svg('svg', { class: 'plan', viewBox: `${x0} ${y0} ${x1 - x0} ${y1 - y0}`, style: `max-width: ${Math.round((x1 - x0) * 1.35)}px`, role: 'img', 'aria-label': etiquette },
    ...liste.map((d, i) => {
      const [x, y] = p[i]!;
      return svg('g', { class: `dalle dalle--${d.genre}` }, svg('path', { class: 'dalle__bord', d: `M${x - L} ${y}V${y + EPAIS}L${x} ${y + H + EPAIS}L${x + L} ${y + EPAIS}V${y}L${x} ${y + H}Z` }), svg('path', { class: 'dalle__haut', d: `M${x} ${y - H}L${x + L} ${y}L${x} ${y + H}L${x - L} ${y}Z` }));
    }),
    marque(ou.cible, (x, y) => svg('g', { class: 'plan__cible' }, svg('ellipse', { cx: x, cy: y, rx: 9, ry: 4.6 }), svg('ellipse', { class: 'plan__point', cx: x, cy: y, rx: 2.6, ry: 1.4 }))),
    marque(ou.lanceur, (x, y) => svg('path', { class: 'plan__toque', d: `M${x - 6} ${y + 2}V${y - 6}c-7 -1 -5 -10 1 -8c1 -5 9 -5 10 0c6 -2 8 7 1 8V${y + 2}c-3 2.4 -9 2.4 -12 0Z` })));
}
const cle = (x: number, y: number): string => `${x},${y}`;

/** Où l'on peut viser : toutes les cases à bonne distance, dans la forme du lancer. */
export function planRayon(b: Banc, s: Sort): SVGElement {
  const max = Math.min(MILIEU, rayonMax(b.moi, s)), d = new Map<string, Genre>();
  for (let x = -max; x <= max; x++) for (let y = -max; y <= max; y++) {
    const loin = Math.abs(x) + Math.abs(y);
    if (loin <= max) d.set(cle(x, y), loin >= s.rayon.min && !raisonForme(s, Math.abs(x), Math.abs(y)) ? 'vise' : 'sol');
  }
  return plan(d, { lanceur: [0, 0] }, `Où viser : ${texteRayon(s, max)}${s.lancer === 'libre' ? '' : `, ${LANCERS[s.lancer]!.toLowerCase()}`}`);
}
/** Ce qui est touché autour de la case visée. */
export function planZone(s: Sort, zone: ZoneSort): SVGElement {
  const d = new Map<string, Genre>(), soi = s.cible === 'soi', toutLeTerrain = zone.forme === 'terrain';
  const touchees: Case[] = toutLeTerrain ? Array.from({ length: 49 }, (_, i) => [i % 7 - 3, Math.floor(i / 7) - 3]) : zoneAutour(zone), r = Math.max(1, ...touchees.map(([x, y]) => Math.max(Math.abs(x), Math.abs(y))));
  // Un peu de sol autour, pour qu'on lise la forme.
  if (!toutLeTerrain) for (let x = -r; x <= r; x++) for (let y = -r; y <= r; y++) d.set(cle(x, y), 'sol');
  // Les zones qui partent dans une direction se voient mieux avec celui qui les lance.
  const orientee = !soi && ['ligne', 'travers', 'cone', 'demi-rond'].includes(zone.forme), lanceur: Case | undefined = soi ? [0, 0] : orientee ? [-1, 0] : undefined;
  if (orientee) d.set(cle(-1, 0), 'sol');
  for (const [x, y] of touchees) d.set(cle(x, y), 'touche');
  return plan(d, { lanceur, cible: soi ? undefined : [0, 0] }, `Zone touchée : ${texteZone(zone)}`);
}

// ---------------------------------------------------------------------------------------------------------------------
// Dessin des effets
// ---------------------------------------------------------------------------------------------------------------------

export function listeEffets(effets: readonly Effet[]): HTMLElement {
  return h('ul.effets', null, effets.map((e): Enfant => h(`li.effet${e.fort ? '' : '.effet--si'}`, { style: e.el ? { '--el': `var(--${e.el})`, '--elt': `var(--${e.el}t)` } : null },
    e.fort ? h('div.effet__ligne', null, h('span.effet__icone', null, e.icone()), h('span.effet__texte', null, h('b', null, e.fort), e.texte ? ` ${e.texte}` : null, e.detail ? h('small', null, e.detail) : null),
      e.maitre ? h('span.effet__maitre', { title: 'Sur un coup de maître' }, iconeCarac('coupDeMaitre', 20), h('span.lu', null, 'coup de maître : '), e.maitre) : null) : null,
    e.dedans?.map(g => h('div.effet__suite', null, h('p.effet__quand', null, g.titre), listeEffets(g.effets))))));
}

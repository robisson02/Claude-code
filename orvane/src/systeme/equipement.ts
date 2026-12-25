// L'équipement porté : conditions, changement de pièce, panoplies, choix automatique.
import { CONST } from '../combat/constantes';
import { D } from '../donnees';
import { nombre } from '../noyau/textes';
import { ELEMENTS, type ClasseId, type Element } from '../types/commun';
import type { Resultat } from '../types/api';
import type { CaracObjet, EmplacementObjet, ObjetDef } from '../types/contenu';
import type { Artisan, Emplacement, InstanceObjet } from '../types/etat';
import { caracteristiquesAvec, garderVictuailles, panopliesPortees, pieces, type Equipement } from './caracteristiques';
import { EMPLACEMENTS, NOMS_CARAC, PLACES, POIDS } from './constantes';
import { signalerPour } from './evenements';
import { additionner, defObjet, objet, poids, ranger, sortir, statsObjet, type Stats } from './objets';
import { borner, compteDe, entrees, enumerer, refus } from './outils';
import { gainDesPieces } from './conseil';
import { elementsConseilles, pointsRestants } from './points';
import { annoncer, changement, grouper } from './signaux';

const NOMS_CLASSES: Record<ClasseId, string> = {
  levainqueur: 'Levainqueur', patissorcier: 'Pâtissorcier', bouchevalier: 'Bouchevalier', pateladin: 'Pâtéladin', fromagicien: 'Fromagicien',
  merlanceur: 'Merlanceur', traitreur: 'Traîtreur', legumancien: 'Légumancien'
};
export const nomClasse = (id: ClasseId): string => D.tout.classes.find(c => c.id === id)?.nom ?? NOMS_CLASSES[id] ?? id;

const placesPour = (def: ObjetDef | null): readonly Emplacement[] => (def?.equipement ? PLACES[def.equipement.emplacement] ?? [] : []);
const sans = (e: Equipement, p: Emplacement): Equipement => { const autres = { ...e }; delete autres[p]; return autres; };
const porte = (artisan: Artisan) => (uid: string): boolean => pieces(artisan.equipement).some(([, o]) => o.uid === uid);

// ---------------------------------------------------------------------------------------------------------------------
// Conditions
// ---------------------------------------------------------------------------------------------------------------------

/** Ce que l'objet demande, hors affinités (elles dépendent du reste de l'équipement). */
function empechementFixe(artisan: Artisan, def: ObjetDef | null): string | null {
  const eq = def?.equipement;
  if (!def || !eq) return 'Cet objet ne se porte pas.';
  if (artisan.niveau < def.niveau) return `« ${def.nom} » se porte à partir du niveau ${def.niveau}.`;
  for (const classes of [eq.condition?.classe, eq.outil?.classes]) {
    if (classes?.length && !classes.includes(artisan.classe)) return `« ${def.nom} » est réservé : ${enumerer(classes.map(nomClasse), 'ou')}.`;
  }
  if (eq.condition?.sexe && eq.condition.sexe !== artisan.apparence.sexe) return `« ${def.nom} » est taillé pour ${eq.condition.sexe === 'f' ? 'une artisane' : 'un artisan'}.`;
  return null;
}
/** Pourquoi cet objet ne peut pas être porté avec le reste de l'équipement, ou null. Ses propres affinités ne comptent pas. */
function empechement(artisan: Artisan, inst: InstanceObjet, autres: Equipement): string | null {
  const def = defObjet(inst.ref), fixe = empechementFixe(artisan, def);
  if (fixe) return fixe;
  const besoins = entrees(def!.equipement!.condition?.affinite);
  if (!besoins.length) return null;
  const a = caracteristiquesAvec(artisan, { equipement: autres }).affinites;
  const manque = besoins.filter(([e, n]) => a[e] < n);
  return manque.length ? `« ${def!.nom} » demande ${enumerer(manque.map(([e, n]) => `${n} en ${NOMS_CARAC[e]} (tu as ${a[e]} sans lui)`))}.` : null;
}
/** Peut-on le porter, à la place de ce qui occupe son emplacement ? */
export function conditionsPortees(artisan: Artisan, inst: InstanceObjet): Resultat {
  const places = placesPour(defObjet(inst.ref));
  const actuelle = pieces(artisan.equipement).find(([, o]) => o.uid === inst.uid)?.[0];
  const libre = actuelle ?? places.find(p => !artisan.equipement[p]) ?? plusFaible(artisan, places);
  const raison = empechement(artisan, inst, libre ? sans(artisan.equipement, libre) : artisan.equipement);
  return raison ? refus(raison) : { ok: true };
}
const plusFaible = (artisan: Artisan, places: readonly Emplacement[]): Emplacement | undefined =>
  [...places].sort((a, b) => poids(statsDe(artisan, a)) - poids(statsDe(artisan, b)))[0];
const statsDe = (artisan: Artisan, p: Emplacement): Stats => (artisan.equipement[p] ? statsObjet(artisan.equipement[p]!) : {});

// ---------------------------------------------------------------------------------------------------------------------
// Porter, retirer
// ---------------------------------------------------------------------------------------------------------------------

/** Pièces retirées parce que des points ont été repris : elles se remettent seules quand leur condition redevient vraie. */
const aRemettre = new WeakMap<Artisan, { place: Emplacement; uid: string }[]>();

/** Remet au sac ce dont la condition n'est plus vraie ; une pièce retirée peut en entraîner d'autres. `dire` : comment le faire savoir. */
export function retirerInvalides(artisan: Artisan, dire: (texte: string) => void = annoncer): { place: Emplacement; uid: string }[] {
  const retirees: { place: Emplacement; uid: string }[] = [];
  for (let i = 0; i < EMPLACEMENTS.length; i++) {
    const trop = pieces(artisan.equipement).map(([place, o]) => ({ place, o, raison: empechement(artisan, o, sans(artisan.equipement, place)) })).find(x => x.raison);
    if (!trop) break;
    delete artisan.equipement[trop.place];
    ranger(artisan.sac, trop.o, porte(artisan));
    retirees.push({ place: trop.place, uid: trop.o.uid });
    dire(`Retour au sac : ${trop.raison}`);
  }
  return retirees;
}
/** Après un changement de points : ce qui ne tient plus part au sac, ce qui en était parti revient dès que c'est possible. */
export function reajuster(artisan: Artisan): void {
  const attente = [...(aRemettre.get(artisan) ?? []), ...retirerInvalides(artisan)];
  aRemettre.set(artisan, attente.filter(({ place, uid }) => {
    const inst = artisan.sac.find(o => o.uid === uid);
    if (!inst || artisan.equipement[place]) return false;
    if (empechement(artisan, inst, artisan.equipement)) return true;
    artisan.equipement[place] = sortir(artisan.sac, uid, 1)!;
    annoncer(`« ${objet(inst.ref).nom} » est de nouveau porté.`);
    return false;
  }));
}

function porter(artisan: Artisan, place: Emplacement, uid: string): void {
  const ancien = artisan.equipement[place], nouveau = sortir(artisan.sac, uid, 1);
  if (!nouveau) return;
  // La nouvelle pièce d'abord : l'ancienne n'est alors plus portée et garde son numéro en revenant au sac.
  artisan.equipement[place] = nouveau;
  if (ancien) ranger(artisan.sac, ancien, porte(artisan));
}
function apresChangement(artisan: Artisan, victuailles: () => void, inst?: InstanceObjet): void {
  aRemettre.delete(artisan);
  retirerInvalides(artisan);
  victuailles();
  changement('equipement', artisan);
  const compte = compteDe(artisan);
  if (compte && inst) signalerPour(compte, [artisan], { type: 'equipement', objet: inst.ref, panoplie: objet(inst.ref).equipement?.panoplie });
}

export function equiper(artisan: Artisan, uid: string, emplacement?: Emplacement): Resultat {
  const dejaA = pieces(artisan.equipement).find(([, o]) => o.uid === uid)?.[0];
  const inst = dejaA ? artisan.equipement[dejaA]! : artisan.sac.find(o => o.uid === uid);
  if (!inst) return refus('Cet objet n\'est pas dans ton sac.');
  const def = defObjet(inst.ref), places = placesPour(def);
  if (!places.length) return refus('Cet objet ne se porte pas.');
  if (emplacement && !places.includes(emplacement)) return refus(`« ${def!.nom} » ne va pas à cet endroit.`);
  if (dejaA) {
    // Déjà porté : un second appui ne fait rien ; vers un emplacement jumeau, les deux pièces s'échangent.
    if (!emplacement || emplacement === dejaA) return { ok: true };
    const autre = artisan.equipement[emplacement];
    artisan.equipement[emplacement] = inst;
    if (autre) artisan.equipement[dejaA] = autre; else delete artisan.equipement[dejaA];
    changement('equipement', artisan);
    return { ok: true };
  }
  if (def!.equipement!.emplacement === 'feve' && pieces(artisan.equipement).some(([p, o]) => o.ref === inst.ref && p !== emplacement)) return refus('Cette Fève est déjà portée : une seule de chaque.');
  const place = emplacement ?? places.find(p => !artisan.equipement[p]) ?? plusFaible(artisan, places)!;
  const non = empechement(artisan, inst, sans(artisan.equipement, place));
  if (non) return refus(non);
  return grouper('equipement', () => {
    const victuailles = garderVictuailles(artisan);
    porter(artisan, place, uid);
    apresChangement(artisan, victuailles, inst);
    return { ok: true };
  });
}

/** La place vide où cette pièce du sac irait tout de suite, si rien ne l'empêche. */
function placeLibre(artisan: Artisan, o: InstanceObjet): Emplacement | undefined {
  const def = defObjet(o.ref), place = placesPour(def).find(p => !artisan.equipement[p]);
  return place && !(def!.equipement!.emplacement === 'feve' && pieces(artisan.equipement).some(([, x]) => x.ref === o.ref)) && !empechement(artisan, o, artisan.equipement) ? place : undefined;
}
/** Met cette pièce du sac à sa place, seulement si la place est vide et que rien ne l'empêche. */
export function enfilerSiLibre(artisan: Artisan, o: InstanceObjet): boolean {
  const place = placeLibre(artisan, o);
  return !!place && equiper(artisan, o.uid, place).ok;
}

/** Ce qu'on oublie de porter, et comment on le dit. */
const NUES: readonly (readonly [EmplacementObjet, string])[] = [['toque', 'rien sur la tête'], ['tablier', 'rien sur le ventre'], ['medaille', 'rien autour du cou'], ['ceinture', 'rien à la ceinture'], ['sabots', 'rien aux pieds'], ['bague', 'rien aux doigts']];
/** Après une défaite : ce qui manque à cet artisan pour mieux tenir, à la suite de « Un conseil : » ; null si sa tenue n'y est pour rien. */
export function conseilDeTenue(artisan: Artisan): string | null {
  const points = pointsRestants(artisan), nues = NUES.filter(([genre]) => PLACES[genre].every(p => !artisan.equipement[p]));
  if (points >= CONST.CAPITAL_PAR_NIVEAU) return `${nombre(points)} points attendent d'être placés.`;
  if (artisan.sac.some(o => placeLibre(artisan, o))) return 'il reste une place vide dans la tenue, et le sac a de quoi la remplir.';
  // Le Comptoir ne se consulte qu'une fois Grand-Étal connu. Les marchands habillent qui n'a rien ; leurs pièces ne suivent pas les niveaux.
  const comptoir = compteDe(artisan)?.monde.cartesVues.some(k => k.startsWith('grand-etal.'));
  if (nues.length > 1) return `${nues.slice(0, 3).map(n => n[1]).join(', ')} ? L'Établi${comptoir ? ', les marchands et le Comptoir' : ' et les marchands'} ont ce qu'il faut.`;
  const age = moyenne(NUES.flatMap(([genre]) => PLACES[genre].flatMap(p => { const o = artisan.equipement[p]; return o ? [objet(o.ref).niveau] : []; })));
  return artisan.niveau >= VIEILLE.des && age < artisan.niveau * VIEILLE.part ? `la tenue en est restée au niveau ${Math.round(age)}. L'Établi ${comptoir ? 'et le Comptoir ont' : 'a'} mieux.` : null;
}
const moyenne = (l: readonly number[]): number => (l.length ? l.reduce((s, n) => s + n, 0) / l.length : 0);
/** Une tenue a vieilli quand ses pièces sont, en moyenne, sous cette part du niveau de l'artisan ; on ne le dit pas avant ce niveau. */
const VIEILLE = { des: 15, part: 0.55 };

/**
 * Les pièces de cet étal qu'on peut payer et porter tout de suite, et qui rendraient la tenue plus forte (au jet moyen). Chacune se juge seule, à côté de
 * tout ce qu'on possède déjà : on les achète une par une. Pour une même place, on ne montre que la meilleure (les deux meilleures bagues).
 */
export function bonsAchats(artisan: Artisan, articles: readonly { def: ObjetDef; prix: number }[], avoir: number): ReadonlySet<string> {
  // Ce qu'on a déjà ne se rachète pas pour l'espoir d'un meilleur jet.
  const deja = new Set([...pieces(artisan.equipement).map(([, o]) => o), ...artisan.sac].map(o => o.ref));
  const l = articles.filter(x => x.prix <= avoir && !deja.has(x.def.id) && x.def.niveau > artisan.niveau - TROP_VIEUX && !empechementFixe(artisan, x.def));
  if (!l.length) return new Set();
  const cle = signatureDeTenue(artisan), vue = recherches.get(artisan), { gain } = vue?.cle === cle ? vue.r : chercher(artisan);
  if (vue?.cle !== cle) recherches.set(artisan, { cle, r: { gain } });
  // Un exemplaire sans jet compte à la moyenne.
  const utiles = l.map(x => ({ id: x.def.id, genre: x.def.equipement!.emplacement, gain: gain({ uid: `etal/${x.def.id}`, ref: x.def.id, n: 1 }) })).filter(x => x.gain > MIEUX).sort((a, b) => b.gain - a.gain);
  return new Set(utiles.filter((x, i) => utiles.slice(0, i).filter(y => y.genre === x.genre).length < PLACES[x.genre].length).map(x => x.id));
}
/** À tant de niveaux de retard, une pièce ne vaut plus la peine d'être regardée. */
const TROP_VIEUX = 45;
/** L'étal se redessine à chaque toucher : la recherche, elle, ne se refait que si la tenue, le sac ou les points ont bougé. */
const recherches = new WeakMap<Artisan, { cle: string; r: Pick<Recherche, 'gain'> }>();
/** Tout ce dont dépend le choix d'une tenue. */
export const signatureDeTenue = (a: Artisan): string => {
  const o = (x: InstanceObjet) => x.uid + (x.epices?.length ?? '');
  return [a.niveau, JSON.stringify(a.capital), JSON.stringify(a.sorts), ...pieces(a.equipement).map(([p, x]) => p + o(x)), '|', ...a.sac.filter(x => x.stats).map(o)].join();
};

export function desequiper(artisan: Artisan, emplacement: Emplacement): Resultat {
  const inst = artisan.equipement[emplacement];
  if (!inst) return refus('Il n\'y a rien à retirer ici.');
  return grouper('equipement', () => {
    const victuailles = garderVictuailles(artisan);
    delete artisan.equipement[emplacement];
    ranger(artisan.sac, inst, porte(artisan));
    apresChangement(artisan, victuailles);
    return { ok: true };
  });
}

export const panoplies = (artisan: Artisan): { id: string; nom: string; portees: number; total: number; bonus: Stats }[] =>
  panopliesPortees(artisan.equipement).map(p => ({ id: p.def.id, nom: p.def.nom, portees: p.portees, total: p.def.pieces.length, bonus: { ...p.bonus } }))
    .sort((a, b) => b.portees - a.portees || a.nom.localeCompare(b.nom, 'fr'));

// ---------------------------------------------------------------------------------------------------------------------
// Choix automatique
// ---------------------------------------------------------------------------------------------------------------------

/** Ce qui compte pour cet artisan : les éléments où il place ses points (sinon ceux de ses sorts), puis de quoi tenir et frapper. */
export function prioritesConseillees(artisan: Artisan): Partial<Record<CaracObjet, number>> {
  const choisis = ELEMENTS.filter(e => artisan.capital.affinites[e] > 0), els: Element[] = choisis.length ? choisis : elementsConseilles(artisan);
  const total = els.reduce((s, e) => s + Math.max(1, artisan.capital.affinites[e]), 0) || 1;
  const p: Partial<Record<CaracObjet, number>> = {
    victuailles: 1, levure: 1.2, coupDeMaitre: 0.8, ouverture: 0.6, rideau: 0.5, fauxFuyant: 0.6, savoirFaire: 0.3, ristourne: 0.3, rayon: 1, pas: 1.1,
    cm: 1.5, commis: 0.4, remontant: artisan.classe === 'patissorcier' || artisan.classe === 'pateladin' ? 1 : 0
  };
  for (const e of ELEMENTS) {
    p[`conservation${e}`] = 0.8;
    p[e] = els.includes(e) ? Math.max(0.4, Math.max(1, artisan.capital.affinites[e]) / total) : 0.05;
  }
  return p;
}
/** Une caractéristique absente des priorités compte un peu : mieux vaut une pièce quelconque que rien. */
const AUTRE = 0.1;
function note(stats: Stats, priorites: Partial<Record<CaracObjet, number>>): number {
  return entrees(stats).reduce((s, [c, v]) => s + v * (c === 'toutes'
    ? ELEMENTS.reduce((t, e) => t + (priorites[e] ?? AUTRE), 0)
    : POIDS[c] * (priorites[c] ?? AUTRE)), 0);
}

/** Ce que rapporte un point des autres caractéristiques, compté en part de la force de l'artisan. */
const CONFORT: Partial<Record<CaracObjet, number>> = {
  pas: 0.06, rayon: 0.04, commis: 0.02, rideau: 0.003, fauxFuyant: 0.003, remontant: 0.0004, ouverture: 0.0002, savoirFaire: 0.0002, ristourne: 0.0002
};
/** Un coup de maître fait un quart de dégâts en plus. */
const GAIN_MAITRE = 0.25;

/**
 * Ce que vaut une tenue pour cet artisan : ce qu'il frappe multiplié par ce qu'il encaisse. Tout en force ou tout en Victuailles, on perd contre une
 * tenue équilibrée ; la somme des poids, elle, ne verrait pas la différence.
 */
function puissance(artisan: Artisan): (tenue: Stats) => number {
  const nu = caracteristiquesAvec(artisan, { equipement: {} }), choisis = ELEMENTS.filter(e => artisan.capital.affinites[e] > 0), els = choisis.length ? choisis : elementsConseilles(artisan);
  const total = els.reduce((t, e) => t + Math.max(1, artisan.capital.affinites[e]), 0) || 1, parts = els.map(e => [e, Math.max(1, artisan.capital.affinites[e]) / total] as const);
  const soigne = artisan.classe === 'patissorcier' || artisan.classe === 'pateladin', plafond = CONST.PLAFONDS;
  return t => {
    const a = (e: Element): number => nu.affinites[e] + (t[e] ?? 0) + (t.toutes ?? 0), plus = (e: Element): number => { const d = CONST.AFFINITES_SECONDAIRES[e]; return (Math.floor(a(e) / d.par) - Math.floor(nu.affinites[e] / d.par)) * d.gain; };
    const levure = nu.carac.levure + (t.levure ?? 0), maitre = borner(nu.carac.coupDeMaitre + (t.coupDeMaitre ?? 0) + plus('F'), 0, plafond.coupDeMaitre);
    const force = (parts.length ? parts.reduce((n, [e, part]) => n + part * (100 + a(e) + levure), 0) : 100 + levure) * (1 + GAIN_MAITRE * maitre / 100) * Math.max(1, Math.min(plafond.cm, nu.cm + (t.cm ?? 0)));
    const garde = ELEMENTS.reduce((n, e) => n + borner(nu.conservation[e] + (t[`conservation${e}`] ?? 0), CONST.CONSERVATION.minimum, CONST.CONSERVATION.artisan), 0) / ELEMENTS.length;
    const tient = (nu.victuaillesMax + (t.victuailles ?? 0) + plus('E')) / (1 - garde / 100);
    const confort = entrees(t).reduce((n, [c, v]) => n + (c === 'remontant' && !soigne ? 0 : (CONFORT[c] ?? 0) * v), 0);
    return Math.log(Math.max(1, force)) + Math.log(Math.max(1, tient)) + confort;
  };
}

/**
 * Le meilleur ensemble parmi ce que l'artisan porte et ce qu'il a dans son sac, bonus de panoplie et conditions compris.
 * Recherche par améliorations : une pièce à la fois, ou une panoplie entière, tant que l'ensemble y gagne.
 * Sans priorités, on cherche la tenue la plus forte au combat ; avec des priorités, on les suit à la lettre.
 */
export const meilleurEquipement = (artisan: Artisan, voulues?: Partial<Record<CaracObjet, number>>): { emplacement: Emplacement; uid: string }[] =>
  pieces(chercher(artisan, voulues).tenue).map(([emplacement, o]) => ({ emplacement, uid: o.uid }));

interface Recherche { tenue: Equipement; /** Ce que cette pièce, seule en plus, ferait gagner à la meilleure tenue (0 : rien). */ gain: (o: InstanceObjet) => number }
/** En dessous, deux tenues se valent. */
const MIEUX = 1e-6;
function chercher(artisan: Artisan, voulues?: Partial<Record<CaracObjet, number>>): Recherche {
  const priorites = voulues ?? prioritesConseillees(artisan), force = voulues ? null : puissance(artisan);
  const portees = pieces(artisan.equipement).map(([, o]) => o);
  const choix = [...portees, ...artisan.sac].filter(o => !empechementFixe(artisan, defObjet(o.ref))).map(o => ({ o, places: placesPour(defObjet(o.ref)), note: note(statsObjet(o), priorites) }));
  const exigeant = (o: InstanceObjet) => !!defObjet(o.ref)?.equipement?.condition?.affinite;
  const aiguise = force && choix.some(c => defObjet(c.o.ref)?.equipement?.sorts) ? gainDesPieces(artisan) : null;
  const valeur = (e: Equipement): number => {
    if (EMPLACEMENTS.some(p => e[p] && exigeant(e[p]) && empechement(artisan, e[p], sans(e, p)))) return -Infinity;
    if (!force) return pieces(e).reduce((s, [, o]) => s + (notes.get(o.uid) ?? 0), 0) + panopliesPortees(e).reduce((s, p) => s + note(p.bonus, priorites), 0);
    // Cette somme se refait des milliers de fois quand le sac est plein : les valeurs de chaque pièce sont déjà lues.
    const tenue: Stats = {};
    for (const p of EMPLACEMENTS) { const o = e[p]; if (o) for (const [c, v] of stats.get(o.uid) ?? []) tenue[c] = (tenue[c] ?? 0) + v; }
    for (const p of panopliesPortees(e)) additionner(tenue, p.bonus);
    return force(tenue) + (aiguise ? aiguise(e) : 0);
  };
  const notes = new Map(choix.map(c => [c.o.uid, c.note])), stats = new Map(choix.map(c => [c.o.uid, entrees(statsObjet(c.o))]));
  const libre = (e: Equipement, o: InstanceObjet, place: Emplacement) =>
    !pieces(e).some(([p, x]) => p !== place && (x.uid === o.uid || (place.startsWith('feve') && x.ref === o.ref)));

  const parPanoplie = new Map<string, typeof choix>();
  for (const c of choix) {
    const id = defObjet(c.o.ref)?.equipement?.panoplie;
    if (id) parPanoplie.set(id, [...(parPanoplie.get(id) ?? []), c]);
  }
  /** Toutes les pièces possédées d'une panoplie, le meilleur exemplaire de chacune. */
  const unDeChaque = (l: typeof choix) => [...new Map([...l].sort((a, b) => a.note - b.note).map(c => [c.o.ref, c])).values()];
  const ensembles = [...parPanoplie.values()].map(unDeChaque).filter(l => l.length > 1);
  const avecEnsemble = (e: Equipement, l: typeof choix): Equipement => {
    const x = { ...e }, prises = new Set<Emplacement>();
    for (const [p, o] of pieces(x)) if (l.some(c => c.o.uid === o.uid)) delete x[p];
    for (const c of l) { const p = c.places.find(q => !prises.has(q)); if (p) { x[p] = c.o; prises.add(p); } }
    return x;
  };

  const ameliorer = (depart: Equipement): { e: Equipement; v: number } => {
    let e = depart, v = valeur(e);
    for (let tour = 0; tour < 60; tour++) {
      let mieux: Equipement | null = null, gain = v + MIEUX;
      const essayer = (x: Equipement) => { const n = valeur(x); if (n > gain) { gain = n; mieux = x; } };
      for (const c of choix) for (const p of c.places) if (e[p]?.uid !== c.o.uid && libre(e, c.o, p)) essayer({ ...e, [p]: c.o });
      for (const [p] of pieces(e)) essayer(sans(e, p));
      for (const l of ensembles) essayer(avecEnsemble(e, l));
      if (!mieux) break;
      e = mieux; v = gain;
    }
    return { e, v };
  };
  const essais = [ameliorer(Object.fromEntries(pieces(artisan.equipement).filter(([, o]) => notes.has(o.uid)))), ameliorer({})];
  const { e, v } = essais.reduce((a, b) => (b.v > a.v + MIEUX ? b : a));
  const gain = (o: InstanceObjet): number => {
    const c = { o, places: placesPour(defObjet(o.ref)), note: note(statsObjet(o), priorites) }, siennes = parPanoplie.get(defObjet(o.ref)?.equipement?.panoplie ?? '');
    stats.set(o.uid, entrees(statsObjet(o)));
    notes.set(o.uid, c.note);
    // Seule à sa place, ou avec le reste de sa panoplie si on l'a déjà
    const essais = [...c.places.filter(p => libre(e, o, p)).map(p => ({ ...e, [p]: o })), ...(siennes ? [avecEnsemble(e, unDeChaque([...siennes, c]))] : [])];
    return Math.max(0, ...essais.map(x => valeur(x) - v));
  };
  return { tenue: e, gain };
}

/** Change toute la tenue d'un seul geste : ce qui n'est pas choisi revient au sac. `avant` : ce qui change en même temps (les points). Rend le nombre de pièces nouvelles. */
export function poserTenue(artisan: Artisan, choix: readonly { emplacement: Emplacement; uid: string }[], avant: () => void = () => {}): number {
  const nouvelles = choix.filter(c => artisan.equipement[c.emplacement]?.uid !== c.uid && !porte(artisan)(c.uid));
  grouper('equipement', () => {
    const victuailles = garderVictuailles(artisan), tout = new Map([...pieces(artisan.equipement).map(([, o]) => o), ...artisan.sac].map(o => [o.uid, o]));
    const garde = new Set(choix.map(c => c.uid));
    avant();
    for (const [p, o] of pieces(artisan.equipement)) { delete artisan.equipement[p]; if (!garde.has(o.uid)) ranger(artisan.sac, o); }
    for (const c of choix) artisan.equipement[c.emplacement] = sortir(artisan.sac, c.uid, 1) ?? tout.get(c.uid)!;
    apresChangement(artisan, victuailles);
    const compte = compteDe(artisan);
    if (compte) for (const c of nouvelles) signalerPour(compte, [artisan], { type: 'equipement', objet: tout.get(c.uid)!.ref, panoplie: objet(tout.get(c.uid)!.ref).equipement?.panoplie });
  });
  return nouvelles.length;
}
/** Porte l'ensemble conseillé d'un seul geste. */
export function equiperMeilleur(artisan: Artisan, priorites?: Partial<Record<CaracObjet, number>>): Resultat & { changes: number } {
  const choix = meilleurEquipement(artisan, priorites);
  const nouvelles = choix.filter(c => artisan.equipement[c.emplacement]?.uid !== c.uid && !porte(artisan)(c.uid));
  return { ok: true, changes: nouvelles.length ? poserTenue(artisan, choix) : 0 };
}

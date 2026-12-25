// Le Pic-Arctique (Les Purénées, « La Chaîne du Froid ») : un pic-vert qui a fini tout blanc, un congélateur ouvert en guise de nid.
//
// Le feu. Trois braseros chauffent à 2 cases autour d'eux. L'armure de givre du Pic a trois pièces, 20 % de dégâts en moins chacune. Un sort Flambée
// qui le touche en fait fondre une (une par artisan et par manche) ; un brasero aussi, quand il finit son tour dans sa chaleur : à toi de l'y
// attirer. Une pièce fondue ne regèle jamais.
// Les pains de glace. Toutes les 3 manches, il en pond ; on voit quelqu'un dedans. Deux manches plus tard, ce quelqu'un sort : on les casse avant.
// La chaîne du froid. Une manche sur deux (sur trois devant un artisan seul), il givre un artisan, et le givre saute de proche en proche, à 3 cases ou moins, d'artisan en artisan et
// de pain de glace en pain de glace : on se disperse avant. Qui finit son tour près d'un brasero ou se réchauffe (3 CM) s'en sort ; un sort Flambée
// dégivre toute la chaîne. Les autres gèlent à la manche suivante et perdent leur tour ; à trois maillons, la chaîne éclate.
//
// Fiches attendues : le boss « pic-arctique » (2 phases), « pain-de-glace » et les monstres de sa zone.
// Défis (memoire.defis) : « maillon-fort » (la chaîne n'a jamais éclaté), « a-decouvert » (plus d'armure avant la première éclosion),
// « service-minute » (personne n'a gelé).
import type { Case } from '../../types/commun';
import { copieCase, distance } from '../base';
import type { Combattant, ContexteBoss, MecaniqueBoss } from '../types';
import {
  annonceDue, artisans, autour, blesseEn, contient, debout, defi, dirVers, espacer, estDe, frapperCases, interet, marche, memoireDe, milieu, parBrigade, part,
  retirerAnnonce, voisines
} from './outils';

const PAIN = 'pain-de-glace', DEDANS = ['patou-patate', 'ours-garbure', 'aligot-gator', 'mauvais-glacon'];
const ARMURE = { pieces: 3, part: 20 };
const BRASERO = { n: 3, ecart: 6, rayon: 6, chaleur: 2 };
/** Manches où il givre, et ce que coûte se réchauffer. */
const GIVRE = { premiere: 2, chaque: [3, 2, 2, 2] as const, cm: 3 };
/** Pains par vague (un de plus en phase 2), manches avant l'éclosion, et part de Victuailles de ce qui en sort. */
const VAGUE = { premiere: 3, chaque: 3, nombre: [1, 2, 2, 3] as const, eclot: 2, victuailles: [0.35, 0.45, 0.5, 0.6] as const };
const CHAINE = { maillons: 3, portee: 3, puissance: 1.6 };
const GLACE = '#8FC0DA', BLANC = '#DDF0F8';

interface Memoire {
  armure: number;
  braseros: { case: Case; objet: string }[];
  /** Givrés : ils gèleront à la prochaine manche. Gelés : ils ont gelé au début de celle-ci. */
  givres: string[];
  geles: string[];
  pains: { id: string; manche: number }[];
  eclos: boolean;
  /** Dernière manche où chaque artisan a fait fondre une pièce. */
  fondu: Record<string, number>;
}
const memoire = (ctx: ContexteBoss): Memoire => memoireDe<Memoire>(ctx, { armure: ARMURE.pieces, braseros: [], givres: [], geles: [], pains: [], eclos: false, fondu: {} });
/** Givre-t-il à cette manche ? */
const givreA = (ctx: ContexteBoss, manche: number): boolean => manche >= GIVRE.premiere && (manche - GIVRE.premiere) % parBrigade(ctx, GIVRE.chaque) === 0;
const auChaud = (ctx: ContexteBoss, c: Combattant): boolean => !!c.case && memoire(ctx).braseros.some(b => distance(b.case, c.case!) <= BRASERO.chaleur);
const pris = (ctx: ContexteBoss, a: Combattant): boolean => { const m = memoire(ctx); return m.givres.includes(a.id) || m.geles.includes(a.id); };

// ---------------------------------------------------------------------------------------------------------------------
// Le givre et la chaîne
// ---------------------------------------------------------------------------------------------------------------------

/** Ceux qui se tiennent à `a` de proche en proche, parmi ces artisans et tous les pains de glace. */
function lies(ctx: ContexteBoss, a: Combattant, parmi: readonly Combattant[]): Combattant[] {
  const pains = memoire(ctx).pains.map(p => debout(ctx, p.id)), liste = [...parmi, ...pains].filter((c): c is Combattant => !!c?.case), out = [a];
  for (let i = 0; i < out.length; i++) for (const c of liste) if (!out.includes(c) && distance(c.case!, out[i]!.case!) <= CHAINE.portee) out.push(c);
  return out;
}
const debouts = (ctx: ContexteBoss, ids: readonly string[]): Combattant[] => ids.map(id => debout(ctx, id)).filter((c): c is Combattant => !!c?.case);
/** La plus longue chaîne qui passe par un de ces artisans. */
const chaine = (ctx: ContexteBoss, parmi: readonly Combattant[]): Combattant[] => parmi.map(a => lies(ctx, a, parmi)).sort((x, y) => y.length - x.length)[0] ?? [];
const alentours = (ctx: ContexteBoss, maillons: readonly Combattant[]): Case[] => maillons.flatMap(c => ctx.casesDe({ forme: 'rond', taille: 1 }, c.case!));

/** Le givre prend : tour perdu, et la chaîne éclate si elle a trois maillons. */
function geler(ctx: ContexteBoss): void {
  const m = memoire(ctx), { actions } = ctx;
  const pris = debouts(ctx, m.givres.splice(0));
  m.geles = pris.map(a => a.id);
  for (const a of pris) {
    actions.effet('glace-prise', { vers: [a.case!], texte: 'Surgelé !' });
    actions.etat(a.id, 'etourdi', 1);
    defi(ctx, 'service-minute', false);
  }
  const maillons = chaine(ctx, pris);
  if (maillons.length < CHAINE.maillons) return;
  defi(ctx, 'maillon-fort', false);
  const cases = alentours(ctx, maillons);
  actions.effet('verre-chaine', { vers: cases, texte: 'La chaîne du froid éclate !' });
  for (const c of maillons) if (c.monstre === PAIN) actions.retirer(c.id);
  frapperCases(ctx, cases, CHAINE.puissance, 'C', { raison: 'La chaîne éclate' });
}
function givrer(ctx: ContexteBoss): void {
  const A = artisans(ctx), a = ctx.alea.choix(A);
  if (!a) return;
  const touches = lies(ctx, a, A).filter(c => c.genre === 'artisan');
  memoire(ctx).givres = touches.map(c => c.id);
  ctx.actions.effet('neige-givre', { de: ctx.boss.case!, vers: touches.map(c => c.case!), texte: touches.length > 1 ? 'Ça givre, et ça saute de l\'un à l\'autre !' : 'Brrrr ! Ça givre !' });
}
/** Dégivre cet artisan, ou toute la chaîne où il est pris. */
function degivrer(ctx: ContexteBoss, a: Combattant, toute = false): void {
  const m = memoire(ctx), ids = (toute ? lies(ctx, a, debouts(ctx, [...m.givres, ...m.geles])) : [a]).map(c => c.id);
  for (const id of ids.filter(x => m.geles.includes(x))) ctx.actions.retirerEtat(id, 'etourdi');
  m.givres = m.givres.filter(id => !ids.includes(id));
  m.geles = m.geles.filter(id => !ids.includes(id));
  ctx.actions.effet('feu-degivre', { vers: [a.case!], texte: 'Aaah, ça va mieux.' });
}

// ---------------------------------------------------------------------------------------------------------------------
// L'armure et les pains de glace
// ---------------------------------------------------------------------------------------------------------------------

function fondre(ctx: ContexteBoss): void {
  const m = memoire(ctx);
  if (!m.armure || !ctx.boss.case) return;
  m.armure--;
  ctx.actions.effet('eau-armure', { vers: [ctx.boss.case], texte: m.armure ? 'Ploc ! Une pièce d\'armure fond.' : 'Ploc ! Le voilà tout nu, en plein hiver.' });
  if (!m.armure && !m.eclos) defi(ctx, 'a-decouvert', true);
}
function pondre(ctx: ContexteBoss): void {
  const m = memoire(ctx), A = artisans(ctx), pas = marche(ctx, ctx.boss.case!), n = parBrigade(ctx, VAGUE.nombre) + (ctx.etat.boss!.phase >= 2 ? 1 : 0);
  // Assez près des artisans pour qu'ils aient le temps de les casser, jamais collés à eux.
  const places = A.flatMap(a => autour(ctx, a.case!, 4, c => ctx.libre(c) && pas(c) < Infinity && A.every(b => distance(b.case!, c) > 1)));
  for (const c of espacer(ctx.alea.melange(places), n, 3)) {
    const id = ctx.actions.invoquer(PAIN, c);
    if (!id) continue;
    m.pains.push({ id, manche: ctx.etat.manche + VAGUE.eclot });
    interet(ctx, id, 1.5);
  }
}
function eclore(ctx: ContexteBoss): void {
  const m = memoire(ctx), { actions } = ctx;
  for (const p of m.pains.filter(x => ctx.etat.manche >= x.manche)) {
    const c = debout(ctx, p.id), ou = c?.case ? copieCase(c.case) : null;
    if (!ou) continue;
    m.eclos = true;
    actions.retirer(p.id);
    actions.effet('verre-eclot', { vers: [ou], texte: 'Crac ! Quelqu\'un en sort, de mauvais poil !' });
    actions.invoquer(ctx.alea.choix(DEDANS)!, ou, { victuailles: parBrigade(ctx, VAGUE.victuailles) });
  }
  m.pains = m.pains.filter(p => debout(ctx, p.id));
}

// ---------------------------------------------------------------------------------------------------------------------
// Ce qu'on montre
// ---------------------------------------------------------------------------------------------------------------------

function montrer(ctx: ContexteBoss): void {
  const m = memoire(ctx), { actions, etat } = ctx, givres = debouts(ctx, m.givres), prises = chaine(ctx, givres), menace = prises.length >= CHAINE.maillons;
  const demain = !givres.length && givreA(ctx, etat.manche + 1), longue = givres.length ? prises.length : chaine(ctx, artisans(ctx).filter(a => a.case)).length;
  const murs = debouts(ctx, m.pains.filter(p => p.manche === etat.manche + 1).map(p => p.id));
  actions.jauge({ id: 'armure', nom: 'Armure de givre', valeur: m.armure, max: ARMURE.pieces, couleur: BLANC, texte: m.armure ? 'Tes coups perdent ' + ARMURE.part * m.armure + ' %. Le feu la fait fondre, et elle ne regèle jamais.' : 'Fondue : tes coups portent à plein.' });
  actions.jauge({ id: 'chaine', nom: 'Chaîne du froid', valeur: Math.min(CHAINE.maillons, longue), max: CHAINE.maillons, couleur: GLACE, texte: 'Artisans et pains de glace à ' + CHAINE.portee + ' cases ou moins les uns des autres : le givre saute de l\'un à l\'autre. Gelée, une chaîne de trois éclate.' });
  if (givres.length) {
    actions.annoncer({ id: 'givre', type: 'cible', cases: givres.map(a => a.case!), dansTours: 1, texte: 'Du givre sur ' + givres.map(a => a.nom).join(' et ') + ' ! Un brasero à deux cases, un sort Flambée ou « Réchauffer », sinon c\'est un tour perdu.' });
  } else retirerAnnonce(ctx, 'givre');
  if (menace) actions.annoncer({ id: 'chaine', type: 'danger', cases: alentours(ctx, prises), dansTours: 1, texte: 'La chaîne a trois maillons : elle éclatera à la prochaine manche ! Dégivre quelqu\'un, ou casse un pain de glace.' });
  else retirerAnnonce(ctx, 'chaine');
  if (murs.length) actions.annoncer({ id: 'pains', type: 'info', cases: murs.map(c => c.case!), dansTours: 1, texte: 'Ces pains de glace s\'ouvrent à la prochaine manche. Casse-les avant !' });
  else retirerAnnonce(ctx, 'pains');
  actions.consigne(givres.length ? 'Ça givre ! Finis ton tour à deux cases d\'un brasero, ou réchauffe-toi pour ' + GIVRE.cm + ' CM.'
    : demain && longue > 1 ? 'À la prochaine manche, il givre, et le givre saute de proche en proche : écarte-toi à quatre cases des autres.'
    : m.pains.length ? 'Il y a quelqu\'un dans les pains de glace : casse-les avant qu\'il ne sorte.'
      : m.armure ? 'Fais fondre son armure : un sort Flambée, ou attire-le à deux cases d\'un brasero.'
        : 'Son armure a fondu, et elle ne regèlera pas : frappe !');
}

export const picArctique: MecaniqueBoss = {
  id: 'pic-arctique',
  preparer(ctx) {
    const m = memoire(ctx), pas = marche(ctx, ctx.boss.case!), places = autour(ctx, milieu(ctx), BRASERO.rayon, c => ctx.libre(c) && pas(c) > 2 && pas(c) < Infinity && voisines(c).filter(ctx.libre).length === 4);
    m.braseros = espacer(ctx.alea.melange(places), BRASERO.n, BRASERO.ecart).map(c => ({
      case: c, objet: ctx.actions.poserCase(c, { aspect: 'brasero', texte: 'Un brasero. À deux cases ou moins, il te dégivre en fin de tour, et il fait fondre l\'armure du Pic-Arctique.', tours: 0, bloque: true })
    }));
    defi(ctx, 'maillon-fort', true);
    defi(ctx, 'a-decouvert', false);
    defi(ctx, 'service-minute', true);
    montrer(ctx);
  },
  debutManche(ctx) {
    const { manche } = ctx.etat;
    for (const id of ['givre', 'chaine', 'pains']) annonceDue(ctx, id);
    geler(ctx);
    eclore(ctx);
    if (manche >= VAGUE.premiere && (manche - VAGUE.premiere) % VAGUE.chaque === 0) pondre(ctx);
    if (givreA(ctx, manche)) givrer(ctx);
    montrer(ctx);
  },
  finTour(ctx, c) {
    if (c.genre === 'artisan' && pris(ctx, c) && auChaud(ctx, c)) degivrer(ctx, c);
    if (c.id === ctx.boss.id && auChaud(ctx, c)) fondre(ctx);
    montrer(ctx);
  },
  apresDeplacement(ctx, c) { if (pris(ctx, c) || c.monstre === PAIN) montrer(ctx); },
  apresSort(ctx, { lanceur, sort, case: ou, depuis }) {
    if (lanceur.camp !== 'artisans' || !estDe(sort, 'F')) return;
    const cases = ctx.casesDe(sort.zone, ou, dirVers(depuis, ou));
    for (const a of artisans(ctx)) if (pris(ctx, a) && contient(cases, a.case)) degivrer(ctx, a, true);
    montrer(ctx);
  },
  modifierDegats(ctx, { cible, sort, valeur }) {
    const n = cible.id === ctx.boss.id && sort ? memoire(ctx).armure : 0;
    return n ? { valeur: valeur * (100 - ARMURE.part * n) / 100, raison: 'Armure de givre' } : valeur;
  },
  apresDegats(ctx, { source, cible, element, sort, perdu }) {
    const m = memoire(ctx), { boss, etat } = ctx, qui = source?.maitre ?? source?.id;
    if (cible.id !== boss.id || !boss.vivant) return;
    if (qui && sort && element === 'F' && perdu > 0 && m.fondu[qui] !== etat.manche) { m.fondu[qui] = etat.manche; fondre(ctx); }
    if (part(boss) <= 0.5 && etat.boss!.phase < 2) {
      ctx.actions.phase(2);
      const b = m.braseros.pop();
      if (b) { ctx.actions.retirerCase(b.objet); ctx.actions.effet('vent-brasero', { de: boss.case!, vers: [b.case], texte: 'Il souffle un brasero !' }); }
    }
    montrer(ctx);
  },
  apresChute(ctx, c) {
    const m = memoire(ctx);
    if (c.id === ctx.boss.id) { for (const p of m.pains) ctx.actions.retirer(p.id, 'Il fond, tout simplement.'); return; }
    m.pains = m.pains.filter(p => p.id !== c.id);
    m.givres = m.givres.filter(id => id !== c.id);
    if (ctx.boss.vivant) montrer(ctx);
  },
  actionsJoueur(ctx, artisan) {
    const m = memoire(ctx), qui = aRechauffer(ctx, artisan);
    if (!m.givres.length && !m.geles.length) return [];
    return [{
      id: 'rechauffer', nom: 'Réchauffer', cm: GIVRE.cm, disponible: !!qui, texte: !qui || qui.id === artisan.id ? 'Tu te frottes les mains, très vite : plus de givre.' : 'Tu frictionnes ' + qui.nom + ' : plus de givre.',
      ...(qui ? {} : { raison: 'Personne à réchauffer à côté de toi' })
    }];
  },
  agir(ctx, artisan) {
    const qui = aRechauffer(ctx, artisan);
    if (!qui) return { ok: false, raison: 'Personne à réchauffer à côté de toi' };
    degivrer(ctx, qui);
    montrer(ctx);
    return { ok: true, evenements: [] };
  },
  // Un sort Flambée par manche fait fondre une pièce d'armure, et dégivre un ami.
  attraits(ctx, artisan, sort) {
    const m = memoire(ctx), { boss, etat } = ctx;
    if (!estDe(sort, 'F')) return [];
    return [...(m.armure && boss.case && m.fondu[artisan.id] !== etat.manche && blesseEn(sort, 'F') ? [{ case: boss.case, valeur: 4 }] : []), ...debouts(ctx, [...m.givres, ...m.geles]).map(a => ({ case: a.case!, valeur: 2 }))];
  },
  conseilIA: (ctx, artisan) => (aRechauffer(ctx, artisan) && !(memoire(ctx).givres.includes(artisan.id) && auChaud(ctx, artisan) && artisan.pas < 1) ? 'rechauffer' : null)
};

/** Lui d'abord ; sinon un ami gelé à côté de lui, puis un ami givré. */
function aRechauffer(ctx: ContexteBoss, a: Combattant): Combattant | null {
  const m = memoire(ctx), pres = (ids: readonly string[]) => artisans(ctx).find(b => ids.includes(b.id) && a.case && distance(b.case!, a.case) === 1);
  return m.givres.includes(a.id) ? a : pres(m.geles) ?? pres(m.givres) ?? null;
}

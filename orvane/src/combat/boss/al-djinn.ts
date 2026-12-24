// L'Al-Djinn (Le Lac-Tose, « La Brique Magique ») : un génie de fumée blanche, sorti d'une brique de lait longue conservation.
//
// Les vœux. Aux manches 1, 8 et 15, chaque artisan peut signer un vœu pendant son tour : un gros bonus pendant 4 de ses tours, puis le même en
// moins pendant 2. Tout est écrit sur le bouton, il n'y a pas de piège. Qui refuse, ou ne choisit rien, gagne un bouclier de Lucidité.
// Les bouchons. Trois Bouchons-à-Vice ferment la brique. Chaque coup les dévisse d'un cran, même le plus petit. Tant qu'il en reste, le génie n'est
// que fumée : 20 % de dégâts en moins par bouchon. Celui qui saute lui revient dans le nez ; au dernier, il est aspiré dans sa brique, sonné un
// tour, et les coups portent plus pendant deux manches. Puis il revisse trois bouchons neufs.
// Bien agiter. Toutes les 3 manches, les bouchons encore en place s'agitent ; à la manche suivante, ils giclent autour d'eux (plus loin quand le
// génie a perdu la moitié de ses Victuailles). On s'écarte, ou on fait sauter le bouchon avant.
//
// Fiches attendues : le boss « al-djinn » (2 phases, comportement « tire ») et « bouchon-a-vice ».
// Défis (memoire.defis) : « sans-facon » (aucun vœu signé), « ca-se-fete » (trois bouchons sautés dans la même manche), « promesse-tenue » (un vœu
// a commencé à se payer, et aucun artisan n'est tombé pendant qu'il se payait).
import type { Case } from '../../types/commun';
import type { CaracBonus } from '../../types/contenu';
import { distance } from '../base';
import type { Combattant, ContexteBoss, MecaniqueBoss } from '../types';
import {
  annonceDue, artisans, autour, bonus, bouclier, coupDuBoss, debout, defi, espacer, frapperCases, horsJeu, interet, marche, memoireDe, milieu, parBrigade, part, pourcent, retirerAnnonce
} from './outils';

const BOUCHON = 'bouchon-a-vice';
/** Vœux proposés aux manches 1, 8, 15 ; tours de bonus, tours de retour, et bouclier de Lucidité (en coups du génie). */
const VOEUX = { premiere: 1, chaque: 7, tours: 4, retour: 2, lucidite: 1.5 };
/** Bouchons vissés à la fois, cases entre eux, rayon autour de la brique, et crans pour en faire sauter un, de 1 à 4 artisans. */
const BOUCHONS = { n: 3, ecart: 4, rayon: 4, crans: [2, 2, 3, 3] as const, nez: 3 };
/** Dégâts en moins par bouchon encore en place, dégâts en plus dans la brique (en %), et manches passées dedans. */
const FUMEE = 20, BRIQUE = { plus: 30, manches: 2 };
/** Les bouchons s'agitent aux manches 3, 6, 9… et giclent à la suivante, à une case puis à deux. */
const GICLE = { premiere: 3, chaque: 3, puissance: 1.4 };
const LAIT = '#CFE3EE', BLEU = '#7FB2CC';

interface Voeu { nom: string; carac: CaracBonus; valeur: number; texte: string }
const CONTRATS: Record<string, Voeu> = {
  costaud: { nom: 'Vœu costaud', carac: 'degatsPct', valeur: 40, texte: 'Contrat : 40 % de dégâts en plus pendant 4 tours, puis 40 % en moins pendant 2 tours.' },
  rab: { nom: 'Vœu de rab', carac: 'cm', valeur: 2, texte: 'Contrat : 2 CM de plus pendant 4 tours, puis 2 CM de moins pendant 2 tours.' },
  conserve: { nom: 'Vœu longue durée', carac: 'conservation', valeur: 30, texte: 'Contrat : tu reçois 30 % de dégâts en moins pendant 4 tours, puis 30 % en plus pendant 2 tours.' }
};
const NON = 'non-merci';

interface Memoire {
  /** La case de la brique, où il est aspiré. */
  brique: Case;
  bouchons: string[];
  /** Manche où il ressort et revisse ses bouchons ; 0 : il est dehors. */
  ressort: number;
  /** Bouchons sautés pendant cette manche. */
  sautes: { manche: number; n: number };
  /** Contrat signé par artisan, et combien de ses tours il a commencés depuis (celui de la signature compris). */
  contrats: Record<string, { voeu: string; tours: number }>;
  /** Dernière tournée de vœux à laquelle chacun a répondu. */
  repondu: Record<string, number>;
  /** Un artisan est tombé pendant qu'un vœu se payait. */
  rompue: boolean;
}
const memoire = (ctx: ContexteBoss): Memoire =>
  memoireDe<Memoire>(ctx, { brique: [0, 0], bouchons: [], ressort: 0, sautes: { manche: 0, n: 0 }, contrats: {}, repondu: {}, rompue: false });

const enPlace = (ctx: ContexteBoss): Combattant[] => memoire(ctx).bouchons.map(id => debout(ctx, id)).filter(c => c !== null);
const tournee = (ctx: ContexteBoss): boolean => (ctx.etat.manche - VOEUX.premiere) % VOEUX.chaque === 0;
/** On lui propose un vœu, et il n'a pas encore répondu. */
const attendReponse = (ctx: ContexteBoss, a: Combattant): boolean => tournee(ctx) && memoire(ctx).repondu[a.id] !== ctx.etat.manche;

// ---------------------------------------------------------------------------------------------------------------------
// Les vœux
// ---------------------------------------------------------------------------------------------------------------------

function repondre(ctx: ContexteBoss, a: Combattant, choix: string): void {
  const m = memoire(ctx), v = CONTRATS[choix];
  m.repondu[a.id] = ctx.etat.manche;
  if (!v) {
    ctx.actions.effet('lucidite', { vers: [a.case!], texte: 'Non merci !' });
    bouclier(ctx, a.id, VOEUX.lucidite * coupDuBoss(ctx), VOEUX.tours);
    return;
  }
  m.contrats[a.id] = { voeu: choix, tours: 1 };
  defi(ctx, 'sans-facon', false);
  ctx.actions.effet('contrat-signe', { de: ctx.boss.case!, vers: [a.case!], texte: v.nom + ' : signé !' });
  bonus(ctx, a.id, v.carac, v.valeur, VOEUX.tours);
}
/** Au cinquième tour, le vœu se retourne ; au septième, il est payé. */
function payer(ctx: ContexteBoss, a: Combattant): void {
  const m = memoire(ctx), k = m.contrats[a.id], v = k && CONTRATS[k.voeu];
  if (!k || !v) return;
  k.tours++;
  if (k.tours === VOEUX.tours + 1) {
    ctx.actions.effet('contrat-retourne', { de: ctx.boss.case!, vers: [a.case!], texte: 'Le vœu se paie !' });
    bonus(ctx, a.id, v.carac, -v.valeur, VOEUX.retour);
    if (!m.rompue) defi(ctx, 'promesse-tenue', true);
  } else if (k.tours > VOEUX.tours + VOEUX.retour) delete m.contrats[a.id];
}

// ---------------------------------------------------------------------------------------------------------------------
// Les bouchons
// ---------------------------------------------------------------------------------------------------------------------

function visser(ctx: ContexteBoss): void {
  const m = memoire(ctx), { boss, actions } = ctx, pas = marche(ctx, boss.case!), A = artisans(ctx).filter(a => a.case);
  const places = autour(ctx, m.brique, BOUCHONS.rayon, c => ctx.libre(c) && pas(c) < Infinity && distance(c, m.brique) > 1 && A.every(a => distance(a.case!, c) > 1));
  m.bouchons = [];
  for (const c of espacer(ctx.alea.melange(places), BOUCHONS.n, BOUCHONS.ecart)) {
    const id = actions.invoquer(BOUCHON, c);
    if (!id) continue;
    m.bouchons.push(id);
    horsJeu(ctx, id);
    interet(ctx, id, 2);
  }
}
function sauter(ctx: ContexteBoss, ou: Case): void {
  const m = memoire(ctx), { boss, actions } = ctx, { manche } = ctx.etat;
  m.sautes = { manche, n: m.sautes.manche === manche ? m.sautes.n + 1 : 1 };
  if (m.sautes.n >= BOUCHONS.n) defi(ctx, 'ca-se-fete', true);
  actions.effet('saut-bouchon', { de: ou, vers: [boss.case!], texte: 'Pop !' });
  actions.degats(boss.id, pourcent(boss, BOUCHONS.nez), 'T', { raison: 'Un bouchon dans le nez' });
  if (!boss.vivant) return;
  if (enPlace(ctx).length) { agiter(ctx); return; }
  m.ressort = manche + BRIQUE.manches;
  retirerAnnonce(ctx, 'giclee');
  actions.effet('lait-aspire', { de: boss.case!, vers: [m.brique], texte: 'Slurp ! Aspiré dans sa brique !' });
  actions.teleporter(boss.id, m.brique);
  actions.etat(boss.id, 'enracine', BRIQUE.manches);
  actions.etat(boss.id, 'etourdi', 1);
}
/** Les cases que les bouchons encore en place vont arroser. */
const jets = (ctx: ContexteBoss): Case[] => enPlace(ctx).flatMap(b => ctx.casesDe({ forme: 'rond', taille: ctx.etat.boss!.phase >= 2 ? 2 : 1 }, b.case!));
/** Annonce la prochaine giclée ; déjà annoncée, elle suit les bouchons qui restent. */
function agiter(ctx: ContexteBoss, dansTours?: number): void {
  const a = ctx.etat.boss!.annonces.find(x => x.id === 'giclee'), dans = dansTours ?? (a ? a.tour - ctx.etat.manche : -1);
  if (dans < 0) return;
  ctx.actions.annoncer({ id: 'giclee', texte: 'Les bouchons s\'agitent, ils vont gicler ! Écarte-toi d\'eux, ou fais-les sauter avant.', type: 'danger', cases: jets(ctx), dansTours: dans });
}

// ---------------------------------------------------------------------------------------------------------------------
// Ce qu'on montre
// ---------------------------------------------------------------------------------------------------------------------

function montrer(ctx: ContexteBoss): void {
  const m = memoire(ctx), { actions, etat } = ctx, n = enPlace(ctx).length, attente = (etat.manche - GICLE.premiere + GICLE.chaque) % GICLE.chaque;
  actions.jauge({
    id: 'bouchons', nom: 'Bouchons vissés', valeur: n, max: BOUCHONS.n, couleur: LAIT,
    texte: n ? 'Chaque coup dévisse un bouchon d\'un cran. Tant qu\'il en reste, les coups sur le génie perdent ' + FUMEE * n + ' %.' : 'Il est dans sa brique : les coups portent ' + BRIQUE.plus + ' % de plus.'
  });
  actions.jauge({ id: 'agiter', nom: 'Bien agiter', valeur: attente === 0 ? GICLE.chaque : attente, max: GICLE.chaque, couleur: BLEU, texte: 'Pleine, les bouchons encore vissés vont gicler à la manche suivante.' });
  actions.consigne(tournee(ctx) && artisans(ctx).some(a => attendReponse(ctx, a)) ? 'Signe un vœu ou refuse : tout est écrit sur les boutons, le bon comme le mauvais.'
    : m.ressort ? 'Il est coincé dans sa brique : frappe-le de toutes tes forces !'
      : 'Dévisse ses trois bouchons : chaque coup compte pour un cran, même le plus petit. Sans bouchon, il est aspiré dans sa brique.');
}

export const alDjinn: MecaniqueBoss = {
  id: 'al-djinn',
  preparer(ctx) {
    const m = memoire(ctx);
    // Au milieu de la salle : aspiré, il finit au plus près de ceux qui viennent d'ouvrir.
    m.brique = autour(ctx, milieu(ctx), 6)[0] ?? ctx.boss.case!;
    ctx.actions.poserCase(m.brique, { aspect: 'brique-de-lait', texte: 'Sa brique. Sans bouchon, il y retourne la tête la première.', tours: 0 });
    visser(ctx);
    defi(ctx, 'sans-facon', true);
    defi(ctx, 'ca-se-fete', false);
    defi(ctx, 'promesse-tenue', false);
    montrer(ctx);
  },
  debutManche(ctx) {
    const m = memoire(ctx), { actions, etat } = ctx;
    if (annonceDue(ctx, 'giclee')) {
      const cases = jets(ctx);
      if (cases.length) { actions.effet('lait-gicle', { vers: cases, texte: 'Psssschit !' }); frapperCases(ctx, cases, GICLE.puissance, 'E', { raison: 'Bouchon mal vissé' }); }
    }
    if (m.ressort && etat.manche >= m.ressort) {
      m.ressort = 0;
      visser(ctx);
      actions.effet('fumee-sort', { de: m.brique, vers: enPlace(ctx).map(b => b.case!), texte: 'Il revisse trois bouchons neufs !' });
    }
    if (etat.manche >= GICLE.premiere && (etat.manche - GICLE.premiere) % GICLE.chaque === 0 && enPlace(ctx).length) agiter(ctx, 1);
    if (tournee(ctx)) actions.effet('voeux-offerts', { de: ctx.boss.case!, vers: artisans(ctx).map(a => a.case!), texte: 'Trois vœux, et à quel prix !' });
    montrer(ctx);
  },
  debutTour(ctx, c) { if (c.genre === 'artisan') payer(ctx, c); },
  finTour(ctx, c) { if (c.genre === 'artisan' && attendReponse(ctx, c)) { repondre(ctx, c, NON); montrer(ctx); } },
  modifierDegats(ctx, { cible, sort, valeur }) {
    if (cible.monstre === BOUCHON) return sort && valeur > 0 ? { valeur: Math.ceil(cible.victuaillesMax / parBrigade(ctx, BOUCHONS.crans)), raison: 'Un cran de moins' } : { valeur: 0, raison: 'Il tient bon' };
    if (cible.id !== ctx.boss.id || !sort) return valeur;
    if (memoire(ctx).ressort) return { valeur: valeur * (100 + BRIQUE.plus) / 100, raison: 'Coincé dans sa brique' };
    const n = enPlace(ctx).length;
    return n ? { valeur: valeur * (100 - FUMEE * n) / 100, raison: 'Ce n\'est que de la fumée' } : valeur;
  },
  apresDegats(ctx, { cible }) {
    if (cible.id !== ctx.boss.id || !cible.vivant || part(cible) > 0.5 || ctx.etat.boss!.phase >= 2) return;
    ctx.actions.phase(2);
    agiter(ctx);
  },
  apresChute(ctx, c, _par, ou) {
    const m = memoire(ctx), { boss, actions } = ctx;
    if (c.id === boss.id) { for (const b of enPlace(ctx)) actions.retirer(b.id, 'Pop !'); return; }
    if (c.genre === 'artisan' && Object.entries(m.contrats).some(([id, k]) => k.tours > VOEUX.tours && (id === c.id || debout(ctx, id)))) { m.rompue = true; defi(ctx, 'promesse-tenue', false); }
    if (c.monstre === BOUCHON && ou) sauter(ctx, ou);
    if (boss.vivant) montrer(ctx);
  },
  actionsJoueur(ctx, artisan) {
    if (!attendReponse(ctx, artisan)) return [];
    return [
      ...Object.entries(CONTRATS).map(([id, v]) => ({ id, nom: v.nom, cm: 0, disponible: true, texte: v.texte })),
      { id: NON, nom: 'Non merci', cm: 0, disponible: true, texte: 'Tu refuses poliment, et tu gagnes un bouclier de Lucidité pendant 4 tours.' }
    ];
  },
  agir(ctx, artisan, id) {
    if (!attendReponse(ctx, artisan)) return { ok: false, raison: 'Le génie ne propose rien pour l\'instant' };
    repondre(ctx, artisan, id);
    montrer(ctx);
    return { ok: true, evenements: [] };
  },
  // Au contact on encaisse, de loin on cogne : chacun signe ce qui lui va.
  conseilIA: (ctx, artisan) => (attendReponse(ctx, artisan) ? (artisan.comportement === 'colle' ? 'conserve' : 'costaud') : null)
};

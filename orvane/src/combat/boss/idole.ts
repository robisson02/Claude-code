// L'Idole (Les Monts d'Or, « Le Temple des Arrivages ») : une statue immense qu'on vénère pour ses arrivages. Elle ne bouge pas : c'est à toi de venir.
//
// Les arrivages. À chaque manche, des ombres se dessinent au milieu de la salle ; à la suivante, un article sans rapport tombe dans chacune :
// perceuse, palme, machine à raclette, tapis de camping. On s'en sert une fois, en marchant dessus. Qui se tient dessous le reçoit sur la tête :
// une bosse, mais l'article est à lui. Les Fidèles-au-Poste courent dessus eux aussi : ils l'offrent à l'Idole, qui reprend des Victuailles, et ils
// rentrent chez eux, comblés.
// Les têtes de gondole. À la moitié de ses Victuailles, deux têtes de pierre lui poussent sur les épaules. Chaque tête vise un artisan : à la
// manche suivante, une pierre tombe sur ces cases. Tous les 8 % de Victuailles perdus, une tête tombe ; on a jusqu'à la fin de la manche suivante
// pour cautériser le cou, avec un sort Flambée sur l'Idole ou l'action « Cautériser ». Sinon, il en repousse deux.
//
// Fiches attendues : le boss « idole » (2 phases, 0 Pas, de quoi frapper de loin) et « fidele-au-poste ».
// Défis (memoire.defis) : « rien-a-declarer » (aucun arrivage ramassé), « premier-servi » (cinq arrivages pris avant les Fidèles),
// « une-seule-fois » (chaque tête tombée a été cautérisée).
import type { Case } from '../../types/commun';
import { copieCase, distance, meme } from '../base';
import type { Combattant, ContexteBoss, MecaniqueBoss } from '../types';
import {
  annonceDue, approcher, arreter, artisans, autour, blesseEn, bonus, bouclier, coupDuBoss, defi, espacer, frapperCases, interet, marche, memoireDe,
  milieu, parBrigade, part, pourcent
} from './outils';

const FIDELE = 'fidele-au-poste';
/** Ombres par manche, articles au sol au plus, rayon de l'allée et cases entre deux ombres ; la bosse et le remontant, en coups ; l'offrande, en %. */
const ARRIVAGE = { nombre: [1, 2, 2, 2] as const, max: 4, rayon: 5, ecart: 3, bosse: 0.6, remontant: 0.4, offrande: 3 };
/** Fidèles debout au plus, de 1 à 4 artisans, et manches entre deux renforts. */
const FIDELES = { max: [1, 1, 2, 3] as const, chaque: 3 };
/** Têtes à la mi-vie, au plus, dégâts d'une pierre et sa zone ; ce qu'il faut lui prendre (% de ses Victuailles) pour en faire tomber une. */
const TETES = { depart: 2, max: 5, puissance: 1.1, zone: 1, tombe: 8 };
const CAUTERISER = { cm: 2, portee: 4 };
const PIERRE = '#D08A4A';

interface Article { nom: string; cri: string; donner(ctx: ContexteBoss, a: Combattant): void }
const ARTICLES: Record<string, Article> = {
  perceuse: { nom: 'Une perceuse : 50 % de dégâts en plus jusqu\'à la fin du prochain tour.', cri: 'Vrrrr ! Une perceuse !', donner: (ctx, a) => bonus(ctx, a.id, 'degatsPct', 50, 2) },
  palme: { nom: 'Une seule palme : 2 Pas en plus pendant deux tours. On ne sait pas comment.', cri: 'Flap ! Une palme !', donner: (ctx, a) => bonus(ctx, a.id, 'pas', 2, 2) },
  raclette: { nom: 'Une machine à raclette : elle rend 10 % des Victuailles.', cri: 'Mmh ! Une raclette !', donner: (ctx, a) => ctx.actions.soin(a.id, pourcent(a, 10)) },
  tapis: { nom: 'Un tapis de camping, enroulé autour du ventre : un bouclier pendant deux tours.', cri: 'Pouf ! Un tapis !', donner: (ctx, a) => bouclier(ctx, a.id, 1.5 * coupDuBoss(ctx), 2) }
};

interface Memoire {
  /** Où tomberont les prochains arrivages. */
  ombres: Case[];
  sol: { case: Case; quoi: string; objet: string }[];
  /** Les prochains articles, mélangés. */
  sac: string[];
  /** Arrivages pris par des artisans. */
  pris: number;
  tetes: number;
  /** Cous à vif : la manche où chaque tête est tombée, la plus ancienne d'abord. */
  cous: number[];
  /** Victuailles perdues depuis la dernière tête tombée. */
  entaille: number;
}
const memoire = (ctx: ContexteBoss): Memoire => memoireDe<Memoire>(ctx, { ombres: [], sol: [], sac: [], pris: 0, tetes: 0, cous: [], entaille: 0 });
const fideles = (ctx: ContexteBoss): Combattant[] => ctx.vivants('monstres').filter(c => c.monstre === FIDELE);

// ---------------------------------------------------------------------------------------------------------------------
// Les arrivages
// ---------------------------------------------------------------------------------------------------------------------

/** Choisit où tomberont les prochains, au milieu de l'allée et loin les uns des autres. */
function ombrer(ctx: ContexteBoss): void {
  const m = memoire(ctx), pas = marche(ctx, ctx.boss.case!), n = Math.min(parBrigade(ctx, ARRIVAGE.nombre), ARRIVAGE.max - m.sol.length);
  const places = autour(ctx, milieu(ctx), ARRIVAGE.rayon, c => pas(c) < Infinity && distance(c, ctx.boss.case!) > 1 && !m.sol.some(s => meme(s.case, c)));
  m.ombres = n > 0 ? espacer(ctx.alea.melange(places), n, ARRIVAGE.ecart) : [];
  if (m.ombres.length) ctx.actions.annoncer({ id: 'ombres', texte: 'Un arrivage va tomber dans chaque ombre. Dessous, il est à toi, avec une bosse en prime.', type: 'info', cases: m.ombres, dansTours: 1 });
}
function tomber(ctx: ContexteBoss): void {
  const m = memoire(ctx), { actions } = ctx, ombres = m.ombres.splice(0);
  annonceDue(ctx, 'ombres');
  if (!ombres.length) return;
  actions.effet('chute-arrivage', { de: ctx.boss.case!, vers: ombres, texte: 'Arrivage !' });
  for (const c of ombres) {
    if (!m.sac.length) m.sac = ctx.alea.melange(Object.keys(ARTICLES));
    const quoi = m.sac.pop()!, dessous = [...ctx.vivants('artisans'), ...ctx.vivants('monstres')].find(k => meme(k.case, c) && k.genre !== 'ustensile');
    m.sol.push({
      case: copieCase(c), quoi, objet: actions.poserCase(c, {
        aspect: 'arrivage-' + quoi, texte: ARTICLES[quoi]!.nom + ' Et un petit remontant avec.', tours: 0, declenche: 'entree', touche: 'ennemis',
        effets: [{ type: 'soin', puissance: ARRIVAGE.remontant }]
      })
    });
    if (!dessous) continue;
    actions.degats(dessous.id, ARRIVAGE.bosse, 'T', { puissance: true, raison: 'Reçu sur la tête' });
    if (dessous.vivant) servir(ctx, dessous, [c]);
  }
}
/** Il est passé par ces cases : il prend ce qui s'y trouve. */
function servir(ctx: ContexteBoss, c: Combattant, chemin: readonly Case[]): void {
  const m = memoire(ctx), { boss, actions } = ctx;
  for (const s of m.sol.filter(x => chemin.some(k => meme(k, x.case)))) {
    const article = ARTICLES[s.quoi]!, fidele = c.monstre === FIDELE && c.camp === 'monstres', a = c.genre === 'artisan' ? c : null;
    if (!fidele && !a) return;
    m.sol.splice(m.sol.indexOf(s), 1);
    actions.retirerCase(s.objet);
    if (a) {
      m.pris++;
      defi(ctx, 'rien-a-declarer', false);
      if (m.pris >= 5) defi(ctx, 'premier-servi', true);
      actions.effet('promo-prise', { vers: [s.case], texte: article.cri });
      article.donner(ctx, a);
    } else {
      actions.effet('appel-offrande', { de: s.case, vers: [boss.case!], texte: 'Pour l\'Idole !' });
      actions.soin(boss.id, pourcent(boss, ARRIVAGE.offrande), 'Une offrande !');
      actions.retirer(c.id, 'Il rentre chez lui, comblé.');
      return;
    }
  }
}

// ---------------------------------------------------------------------------------------------------------------------
// Les Fidèles et les têtes
// ---------------------------------------------------------------------------------------------------------------------

/** Les Fidèles manquants arrivent, au pied de l'Idole. */
function rassembler(ctx: ContexteBoss): void {
  const pres = autour(ctx, ctx.boss.case!, 4);
  for (let n = fideles(ctx).length; n < parBrigade(ctx, FIDELES.max) && pres.length; n++) {
    const id = ctx.actions.invoquer(FIDELE, pres.splice(ctx.alea.entier(0, pres.length - 1), 1)[0]!);
    if (id) interet(ctx, id, 0.8);
  }
}
/** Un arrivage au sol, sinon une ombre : le Fidèle y court. */
function courir(ctx: ContexteBoss, c: Combattant): void {
  const m = memoire(ctx), pas = marche(ctx, c.case!), but = [...m.sol.map(s => s.case), ...(m.sol.length ? [] : m.ombres)].filter(k => pas(k) < Infinity).sort((a, b) => pas(a) - pas(b))[0];
  if (!but || !c.pas) return;
  approcher(ctx, c.id, but, c.pas);
  if (c.vivant) arreter(ctx, c.id);
}
/** Chaque tête choisit une proie ; sa pierre tombera là à la prochaine manche. */
function viser(ctx: ContexteBoss): void {
  const m = memoire(ctx), proies = ctx.alea.melange(artisans(ctx));
  if (!m.tetes || !proies.length) return;
  const cases = Array.from({ length: m.tetes }, (_, i) => {
    const p = proies[i % proies.length]!.case!, tour = Math.floor(i / proies.length);
    // Plus de têtes que d'artisans : les pierres en trop tombent à côté, pour fermer un chemin.
    const centre = tour ? ctx.alea.choix(autour(ctx, p, tour + 2, c => distance(c, p) === tour + 2)) ?? p : p;
    return ctx.casesDe({ forme: 'rond', taille: TETES.zone }, centre);
  }).flat();
  ctx.actions.annoncer({ id: 'pierres', texte: 'Les têtes de gondole visent : quitte ces cases avant la prochaine manche.', type: 'danger', cases, dansTours: 1 });
}
/** Un cou laissé à vif toute une manche : deux têtes repoussent. */
function repousser(ctx: ContexteBoss): void {
  const m = memoire(ctx), vifs = m.cous.length;
  m.cous = m.cous.filter(n => n >= ctx.etat.manche - 1);
  if (vifs === m.cous.length) return;
  m.tetes = Math.min(TETES.max, m.tetes + 2 * (vifs - m.cous.length));
  defi(ctx, 'une-seule-fois', false);
  ctx.actions.effet('roche-pousse', { vers: [ctx.boss.case!], texte: 'Une tête de perdue, deux de retrouvées !' });
}
function cauteriser(ctx: ContexteBoss): void {
  if (memoire(ctx).cous.shift() === undefined) return;
  ctx.actions.effet('feu-cauterise', { vers: [ctx.boss.case!], texte: 'Pschitt ! Le cou est cautérisé.' });
}

// ---------------------------------------------------------------------------------------------------------------------
// Ce qu'on montre
// ---------------------------------------------------------------------------------------------------------------------

function montrer(ctx: ContexteBoss): void {
  const m = memoire(ctx), { actions } = ctx;
  if (ctx.etat.boss!.phase >= 2) {
    actions.jauge({
      id: 'tetes', nom: 'Têtes de gondole', valeur: m.tetes, max: TETES.max, couleur: PIERRE,
      texte: m.tetes ? 'Une pierre par tête et par manche.' : 'Plus une tête : plus une pierre ne tombe.'
    });
    actions.jauge({
      id: 'fissure', nom: 'Fissure au cou', valeur: Math.min(TETES.tombe, Math.floor(m.entaille / pourcent(ctx.boss, 1))), max: m.tetes ? TETES.tombe : 0, couleur: PIERRE,
      texte: 'Tes coups l\'agrandissent. Pleine, une tête tombe : garde ' + CAUTERISER.cm + ' CM pour cautériser le cou.'
    });
  }
  actions.consigne(m.cous.length ? 'Une tête est tombée ! Cautérise le cou ' + (m.cous[0]! < ctx.etat.manche ? 'avant la fin de la manche' : 'avant la fin de la prochaine manche') + ' : un sort Flambée sur l\'Idole, ou ton chalumeau. Sinon, il en repousse deux.'
    : m.sol.length ? 'Un arrivage est par terre : marche dessus avant les Fidèles, il te sert tout de suite.'
      : 'Un arrivage va tomber dans chaque ombre : poste-toi à côté, puis reprends ta route vers l\'Idole.');
}

export const idole: MecaniqueBoss = {
  id: 'idole',
  preparer(ctx) {
    memoire(ctx);
    // Une statue pareille ne se pousse pas.
    ctx.actions.etat(ctx.boss.id, 'plante', 0);
    rassembler(ctx);
    defi(ctx, 'rien-a-declarer', true);
    defi(ctx, 'premier-servi', false);
    defi(ctx, 'une-seule-fois', true);
    montrer(ctx);
  },
  debutManche(ctx) {
    const pierres = annonceDue(ctx, 'pierres');
    if (pierres) {
      ctx.actions.effet('roche-tombe', { de: ctx.boss.case!, vers: pierres.cases, texte: 'Tête en l\'air !' });
      frapperCases(ctx, pierres.cases, TETES.puissance, 'S', { raison: 'Une pierre de gondole' });
    }
    tomber(ctx);
    repousser(ctx);
    if (ctx.etat.manche % FIDELES.chaque === 0) rassembler(ctx);
    ombrer(ctx);
    viser(ctx);
    montrer(ctx);
  },
  debutTour(ctx, c) { if (c.monstre === FIDELE && c.camp === 'monstres') courir(ctx, c); },
  apresDeplacement(ctx, c, chemin) {
    if (!memoire(ctx).sol.length) return;
    servir(ctx, c, chemin);
    montrer(ctx);
  },
  attraits: (ctx, _, sort) => (memoire(ctx).cous.length && ctx.boss.case && blesseEn(sort, 'F') ? [{ case: ctx.boss.case, valeur: 3 }] : []),
  apresDegats(ctx, { cible, perdu, element, sort }) {
    const m = memoire(ctx), { boss, actions, etat } = ctx;
    if (cible.id !== boss.id || !boss.vivant) return;
    if (etat.boss!.phase < 2) {
      if (part(boss) > 0.5) return;
      actions.phase(2);
      m.tetes = TETES.depart;
      actions.effet('roche-pousse', { vers: [boss.case!], texte: 'Deux têtes lui poussent !' });
    } else {
      m.entaille += perdu;
      // Le même coup ne coupe et ne cautérise pas : on brûle un cou déjà à vif.
      if (element === 'F' && sort && perdu > 0) cauteriser(ctx);
      if (m.tetes && m.entaille >= pourcent(boss, TETES.tombe)) {
        m.entaille = 0;
        m.tetes--;
        m.cous.push(etat.manche);
        actions.effet('roche-tete', { vers: [boss.case!], texte: 'Crac ! Une tête tombe !' });
      }
    }
    montrer(ctx);
  },
  apresChute(ctx, c) {
    if (c.id !== ctx.boss.id) return;
    for (const f of fideles(ctx)) ctx.actions.retirer(f.id, 'Tiens, une autre idole ?');
  },
  actionsJoueur(ctx, artisan) {
    if (ctx.etat.boss!.phase < 2) return [];
    const vif = memoire(ctx).cous.length > 0, pres = !!artisan.case && distance(artisan.case, ctx.boss.case!) <= CAUTERISER.portee;
    return [{
      id: 'cauteriser', nom: 'Cautériser', cm: CAUTERISER.cm, disponible: vif && pres, texte: 'Un coup de chalumeau sur le cou à vif : cette tête-là ne repoussera pas.',
      ...(vif && pres ? {} : { raison: vif ? 'Approche-toi à ' + CAUTERISER.portee + ' cases de l\'Idole' : 'Aucune tête à cautériser pour l\'instant' })
    }];
  },
  agir(ctx) {
    if (!memoire(ctx).cous.length) return { ok: false, raison: 'Aucune tête à cautériser pour l\'instant' };
    cauteriser(ctx);
    montrer(ctx);
    return { ok: true, evenements: [] };
  },
  conseilIA: ctx => (memoire(ctx).cous.length ? 'cauteriser' : null)
};

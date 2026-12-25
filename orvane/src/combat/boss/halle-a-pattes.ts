// La Halle-à-Pattes (Nationale Sept-Épices, « Le Grand Nid-de-Poule ») : un marché couvert monté sur deux pattes de poule. Il ne tient pas en place.
//
// La marche. Des empreintes montrent sa route : tout droit, sur 3 cases. À la manche suivante, elle y va, piétine qui s'y trouve et laisse du
// parking derrière elle. En phase 2, arrivée au bout, elle tourne et refait 3 cases.
// Le parking. Des cases mortes : qui s'y tient ne lance plus que son Coup d'outil. « Rouvrir un étal » (2 CM) rend la case ; un sort Terroir
// rouvre toutes celles de sa zone. Finir son tour sur un étal rouvert, c'est une bouchée offerte. Si elle repasse, elle l'écrase.
// Les pattes. Debout, la halle est trop haute : 40 % de dégâts en moins. Elle regarde toujours là où elle va marcher ; un coup venu de sa gauche
// touche la patte gauche, de sa droite la patte droite ; de face ou de dos, il passe entre les deux. Trois coups sur la même patte (plus en
// brigade), et elle s'agenouille : tour perdu, plus de marche, et tout porte à plein jusqu'à la fin de la manche suivante.
//
// Fiche attendue : le boss « halle-a-pattes » (2 phases, 0 Pas : c'est ce module qui la fait marcher).
// Défis (memoire.defis) : « trois-genoux » (agenouillée trois fois), « jamais-gare » (aucun tour fini sur du parking), « cinq-etals » (cinq
// étals ouverts à la fin).
import { ELEMENTS, type Case } from '../../types/commun';
import { copieCase, distance, meme } from '../base';
import type { Attrait, Combattant, ContexteBoss, MecaniqueBoss } from '../types';
import {
  annonceDue, artisans, attendu, autour, blesseEn, contient, defi, degager, dirVers, estDe, frapperCases, ligne, marche, memoireDe, parBrigade, part, regarder, retirerAnnonce, voisines
} from './outils';

const MARCHE = { pas: 3, puissance: 1.2 };
/** Coups sur la même patte pour l'agenouiller, de 1 à 4 artisans ; ce que les coups perdent quand elle est debout, en % ; ce que vaut un coup sur une patte pour l'ordinateur. */
const PATTES = { coups: [3, 3, 4, 5] as const, hauteur: 40, attrait: 0.7 };
/** Ce que coûte rouvrir un étal, et la bouchée qu'il offre (en coups du boss). */
const ETAL = { cm: 2, bouchee: 0.35, defi: 5 };
const JAUNE = '#D8A23A', BRIQUE = '#B5532E', DIRS: Case[] = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const COTES = ['gauche', 'droite'] as const;

interface Pose { case: Case; objet: string }
interface Memoire {
  /** Les cases où elle marchera à la prochaine manche, et sa première direction : là où elle regarde. */
  route: Case[];
  sens: Case;
  parking: Pose[];
  etals: Pose[];
  /** Coups reçus par la patte gauche et par la droite, et la patte touchée par le sort en cours. */
  pattes: [number, number];
  touchee: number | null;
  /** Manche où elle se relèvera ; 0 : elle est debout. */
  releve: number;
  genoux: number;
}
const memoire = (ctx: ContexteBoss): Memoire => memoireDe<Memoire>(ctx, { route: [], sens: [0, 1], parking: [], etals: [], pattes: [0, 0], touchee: null, releve: 0, genoux: 0 });
const sur = (poses: readonly Pose[], c: Case | null): Pose | undefined => poses.find(p => meme(p.case, c));

// ---------------------------------------------------------------------------------------------------------------------
// Le parking et les étals
// ---------------------------------------------------------------------------------------------------------------------

function goudronner(ctx: ContexteBoss, c: Case): void {
  const m = memoire(ctx), etal = sur(m.etals, c);
  if (etal) { ctx.actions.retirerCase(etal.objet); m.etals = m.etals.filter(e => e !== etal); }
  if (sur(m.parking, c)) return;
  m.parking.push({ case: copieCase(c), objet: ctx.actions.poserCase(c, { aspect: 'danger-parking', texte: 'Du parking. Debout dessus, tu ne lances plus que ton Coup d\'outil. Rouvre un étal, ou va plus loin.', tours: 0 }) });
}
function rouvrir(ctx: ContexteBoss, cases: readonly Case[]): void {
  const m = memoire(ctx), { actions } = ctx, faites = m.parking.filter(p => contient(cases, p.case));
  if (!faites.length) return;
  m.parking = m.parking.filter(p => !faites.includes(p));
  for (const p of faites) {
    actions.retirerCase(p.objet);
    m.etals.push({
      case: p.case, objet: actions.poserCase(p.case, {
        aspect: 'etal-rouvert', texte: 'Un étal rouvert. Finis ton tour ici : le marchand t\'offre une bouchée.', tours: 0, declenche: 'fin', touche: 'ennemis', effets: [{ type: 'soin', puissance: ETAL.bouchee }]
      })
    });
    for (const a of artisans(ctx)) if (meme(a.case, p.case)) garer(ctx, a);
  }
  actions.effet('promo-etal', { vers: faites.map(p => p.case), texte: faites.length > 1 ? 'Le marché rouvre !' : 'Un étal rouvre !' });
}
/** Garé, pas de vrai sort ; ailleurs, tout revient (sauf si quelqu'un d'autre l'a fait taire). */
function garer(ctx: ContexteBoss, a: Combattant): void {
  if (sur(memoire(ctx).parking, a.case)) ctx.actions.etat(a.id, 'silence', 1);
  else if (a.etats.some(e => e.etat === 'silence' && e.source === ctx.boss.id)) ctx.actions.retirerEtat(a.id, 'silence');
}

// ---------------------------------------------------------------------------------------------------------------------
// La marche
// ---------------------------------------------------------------------------------------------------------------------

/** La ligne droite qui rapproche le plus d'un artisan, et si possible qui en traverse un. */
function troncon(ctx: ContexteBoss, de: Case, dirs: readonly Case[], deja: readonly Case[]): Case[] {
  const A = artisans(ctx), pas = A.map(a => marche(ctx, a.case!));
  let mieux: Case[] = [], note = -Infinity;
  for (const d of ctx.alea.melange(dirs)) {
    const l = ligne(ctx, de, d, MARCHE.pas).filter(c => !contient(deja, c)), bout = l[l.length - 1];
    if (!bout) continue;
    const n = 4 * A.filter(a => contient(l, a.case)).length + l.length - Math.min(99, ...pas.map(p => p(bout)));
    if (n > note) { note = n; mieux = l; }
  }
  return mieux;
}
function tracer(ctx: ContexteBoss): void {
  const m = memoire(ctx), { boss, actions } = ctx, l = troncon(ctx, boss.case!, DIRS, []);
  if (!l.length) return;
  m.sens = dirVers(boss.case!, l[0]!);
  m.route = l;
  if (ctx.etat.boss!.phase >= 2) m.route = [...l, ...troncon(ctx, l[l.length - 1]!, DIRS.filter(d => !d[0] === !!m.sens[0]), [boss.case!, ...l])];
  regarder(ctx, boss.id, l[0]!);
  actions.annoncer({ id: 'empreintes', type: 'danger', cases: m.route, dansTours: 1, texte: 'Elle marchera sur ces empreintes à la prochaine manche. Écarte-toi, et frappe-la de côté, toujours la même patte.' });
}
function marcher(ctx: ContexteBoss): void {
  const m = memoire(ctx), { boss, actions } = ctx, depart = copieCase(boss.case!), route = m.route.splice(0);
  annonceDue(ctx, 'empreintes');
  if (!route.length) return;
  actions.effet('choc-pattes', { de: depart, vers: route, texte: 'Poum ! Poum ! Poum !' });
  frapperCases(ctx, route, MARCHE.puissance, 'T', { raison: 'Piétiné' });
  if (!boss.vivant) return;
  // Qui reste en travers est écarté du passage.
  degager(ctx, route);
  actions.deplacer(boss.id, route);
  const fin = route.findIndex(c => meme(c, boss.case));
  for (const c of [depart, ...route.slice(0, Math.max(0, fin))]) if (!meme(c, boss.case)) goudronner(ctx, c);
}

// ---------------------------------------------------------------------------------------------------------------------
// Les pattes
// ---------------------------------------------------------------------------------------------------------------------

/** 0 : sa gauche, 1 : sa droite ; null : de face ou de dos, le coup passe entre les pattes. */
function patteDe(ctx: ContexteBoss, de: Case): number | null {
  const [sx, sy] = memoire(ctx).sens, dx = de[0] - ctx.boss.case![0], dy = de[1] - ctx.boss.case![1], travers = sx * dy - sy * dx;
  return Math.abs(travers) <= Math.abs(dx * sx + dy * sy) ? null : travers < 0 ? 0 : 1;
}
function agenouiller(ctx: ContexteBoss): void {
  const m = memoire(ctx), { actions, boss, etat } = ctx;
  Object.assign(m, { pattes: [0, 0], route: [], releve: etat.manche + 2, genoux: m.genoux + 1 });
  retirerAnnonce(ctx, 'empreintes');
  actions.effet('boum-genoux', { vers: [boss.case!], texte: 'Crac ! À genoux, la halle !' });
  actions.etat(boss.id, 'etourdi', 1);
  if (m.genoux >= 3) defi(ctx, 'trois-genoux', true);
}
function montrer(ctx: ContexteBoss): void {
  const m = memoire(ctx), { actions, etat } = ctx, max = parBrigade(ctx, PATTES.coups), reste = m.releve - etat.manche;
  COTES.forEach((nom, i) => actions.jauge({
    id: 'patte-' + nom, nom: 'Patte ' + nom, valeur: m.pattes[i]!, max: m.releve ? 0 : max, couleur: JAUNE,
    texte: 'Encore ' + (max - m.pattes[i]!) + ' coups venus de sa ' + nom + ', et elle s\'agenouille. De face ou de dos, tu frappes entre les pattes.'
  }));
  actions.jauge({ id: 'genoux', nom: 'À genoux', valeur: Math.max(1, reste), max: m.releve ? 2 : 0, couleur: BRIQUE, texte: 'Elle ne marche plus, et tes coups portent à plein.' });
  actions.consigne(m.releve ? 'À genoux, la halle ! Frappe : tes coups portent à plein jusqu\'à ce qu\'elle se relève.'
    : 'Debout, elle est trop haute. ' + max + ' coups de côté, sur la même patte, et elle s\'agenouille.');
  defi(ctx, 'cinq-etals', m.etals.length >= ETAL.defi);
}

/** Le parking à rouvrir pour lui : sous ses pieds, sinon juste à côté. */
const aRouvrir = (ctx: ContexteBoss, a: Combattant): Case | undefined => (a.case ? [a.case, ...voisines(a.case)].find(c => sur(memoire(ctx).parking, c)) : undefined);

export const halleAPattes: MecaniqueBoss = {
  id: 'halle-a-pattes',
  preparer(ctx) {
    ctx.actions.etat(ctx.boss.id, 'plante', 0);
    defi(ctx, 'trois-genoux', false);
    defi(ctx, 'jamais-gare', true);
    montrer(ctx);
  },
  debutManche(ctx) {
    const m = memoire(ctx), { actions, boss } = ctx;
    if (m.releve && ctx.etat.manche >= m.releve) {
      m.releve = 0;
      actions.effet('rugit-stores', { vers: [boss.case!], texte: 'Elle se relève en claquant des stores.' });
    } else if (!m.releve) marcher(ctx);
    if (boss.vivant && !m.releve) tracer(ctx);
    montrer(ctx);
  },
  debutTour(ctx, c) { if (c.genre === 'artisan') garer(ctx, c); },
  finTour(ctx, c) {
    const m = memoire(ctx);
    m.touchee = null;
    if (c.genre === 'artisan' && sur(m.parking, c.case)) defi(ctx, 'jamais-gare', false);
    // Elle a tourné la tête pour frapper : elle regarde de nouveau sa route.
    if (c.id === ctx.boss.id && m.route.length) regarder(ctx, c.id, m.route[0]!);
  },
  apresDeplacement(ctx, c) { if (c.genre === 'artisan') garer(ctx, c); },
  modifierDegats(ctx, { cible, sort, valeur }) {
    return cible.id === ctx.boss.id && sort && !memoire(ctx).releve ? { valeur: valeur * (100 - PATTES.hauteur) / 100, raison: 'Trop haute' } : valeur;
  },
  apresDegats(ctx, { source, cible, sort, perdu }) {
    const { boss, etat, actions } = ctx, m = memoire(ctx);
    if (cible.id !== boss.id || !boss.vivant) return;
    if (sort && perdu > 0 && !m.releve && source?.case && source.camp === 'artisans') m.touchee = patteDe(ctx, source.case);
    if (part(boss) <= 0.5 && etat.boss!.phase < 2) actions.phase(2);
  },
  apresSort(ctx, { lanceur, sort, case: ou, depuis }) {
    const m = memoire(ctx), patte = m.touchee;
    if (lanceur.camp !== 'artisans') return;
    if (estDe(sort, 'T')) rouvrir(ctx, ctx.casesDe(sort.zone, ou, dirVers(depuis, ou)));
    m.touchee = null;
    if (patte !== null && ctx.boss.vivant && !m.releve) {
      const i = patte as 0 | 1;
      m.pattes[i]++;
      ctx.actions.effet('coup-patte', { vers: [ctx.boss.case!], texte: 'Patte ' + COTES[i] + ' !' });
      if (m.pattes[i] >= parBrigade(ctx, PATTES.coups)) agenouiller(ctx);
    }
    montrer(ctx);
  },
  actionsJoueur(ctx, artisan) {
    const ou = aRouvrir(ctx, artisan);
    if (!memoire(ctx).parking.length) return [];
    return [{
      id: 'etal', nom: 'Rouvrir un étal', cm: ETAL.cm, disponible: !!ou, texte: ou && distance(ou, artisan.case!) ? 'La case de parking à côté de toi redevient un étal.' : 'Sous tes pieds, le parking redevient un étal.',
      ...(ou ? {} : { raison: 'Pas de parking à côté de toi' })
    }];
  },
  agir(ctx, artisan) {
    const ou = aRouvrir(ctx, artisan);
    if (!ou) return { ok: false, raison: 'Pas de parking à côté de toi' };
    rouvrir(ctx, [ou]);
    montrer(ctx);
    return { ok: true, evenements: [] };
  },
  // Un sort Terroir rouvre tous les étals de sa zone : précieux là où un ami est garé.
  // Garé lui-même, il rouvre sa case sans dépenser de sort : c'est pour dégager un ami que le Terroir vaut cher.
  // De côté, toujours sur la patte la plus touchée : à genoux, elle perd son tour et prend tout.
  attraits(ctx, moi, sort) {
    const m = memoire(ctx), l: Attrait[] = estDe(sort, 'T') ? m.parking.map(k => ({ case: k.case, valeur: artisans(ctx).some(a => a.id !== moi.id && meme(a.case, k.case)) ? 2.5 : 0.1 })) : [];
    if (!m.releve && ctx.boss.case && ELEMENTS.some(e => blesseEn(sort, e))) {
      const max = parBrigade(ctx, PATTES.coups), meilleure = m.pattes[1] > m.pattes[0] ? 1 : 0;
      for (const p of [0, 1] as const) l.push({ case: ctx.boss.case, valeur: PATTES.attrait * (p === meilleure || m.pattes[0] === m.pattes[1] ? 1 + m.pattes[p] / max : 0.3), depuis: c => patteDe(ctx, c) === p });
    }
    return l;
  },
  demain: ctx => attendu(memoire(ctx).route.at(-1)),
  // Garé, il rouvre sa case ; sinon, il y passe les CM qui ne servent plus à frapper.
  conseilIA: (ctx, artisan) => (sur(memoire(ctx).parking, artisan.case) || (artisan.cm < 3 && aRouvrir(ctx, artisan)) ? 'etal' : null)
};

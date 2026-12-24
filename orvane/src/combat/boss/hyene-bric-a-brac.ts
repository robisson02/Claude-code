// La Hyène-Bric-à-Brac (La Grande Savarine, « Le Terrier du Coup de Cœur ») : elle vit au milieu d'un tas d'objets, et rit comme un tiroir-caisse.
//
// Les coups de cœur. À chaque manche, un tas ficelé d'un ruban rouge apparaît tout près d'un artisan. Qui finit son tour à côté craque : il reprend
// des Victuailles et frappe plus fort au tour suivant, avec 1 CM de moins. Tous les deux achats (à chaque achat en phase 2), la meute compte un
// petit de plus. Pour résister, on s'éloigne d'une case.
// La meute. Les Rit-Quiqui se serrent contre leur mère : chaque petit à trois cases d'elle ou moins prend 20 % des coups à sa place.
// Le fou rire. Toutes les 3 manches (toutes les 2 en phase 2), annoncé une manche avant : toute la meute fonce sur l'artisan qui a le plus craqué
// depuis le dernier. La hyène reste seule : c'est là qu'il faut la frapper. Et si personne n'a craqué, elle s'étrangle de rire et perd son tour.
//
// Fiches attendues : le boss « hyene-bric-a-brac » (2 phases) et « rit-quiqui ».
// Défis (memoire.defis) : « juste-pour-les-yeux » (personne n'a craqué), « allez-un-dernier » (six achats), « rire-jaune » (au premier fou rire,
// plus un petit à trois cases d'elle).
import type { Case } from '../../types/commun';
import { copieCase, distance } from '../base';
import type { Combattant, ContexteBoss, MecaniqueBoss } from '../types';
import {
  annonceDue, approcher, arreter, artisans, autour, bonus, defi, interet, marche, meilleurChemin, memoireDe, parBrigade, part, pourcent
} from './outils';

const PETIT = 'rit-quiqui';
/** Tas par manche, de 1 à 4 artisans (un de plus en phase 2), manches au sol ; ce qu'on y gagne : % de Victuailles et de dégâts. */
const COEUR = { nombre: [1, 1, 1, 2] as const, manches: 2, soin: 10, degats: 30 };
/** Petits au départ et au plus ; cases autour de leur mère, part des coups (%) prise par chacun, et combien partagent à la fois. */
const MEUTE = { depart: [2, 2, 2, 3] as const, max: [3, 3, 4, 5] as const, cases: 3, part: 20, partageurs: 3 };
/** Manches entre deux fous rires, par phase ; Pas d'un petit qui charge, et son coup d'élan. */
const RIRE = { chaque: [3, 2] as const, premier: 3, pas: 8, puissance: 0.5 };
const ROUGE = '#E0524A', SABLE = '#F2C14E';

interface Memoire {
  coeurs: { case: Case; objet: string; fin: number }[];
  /** Achats de chacun depuis le dernier fou rire, et achats de tout le combat. */
  achats: Record<string, number>;
  total: number;
  /** Manche du prochain fou rire, et manche de la dernière charge : ce jour-là, les petits ne rentrent pas. */
  prochain: number;
  charge: number;
}
const memoire = (ctx: ContexteBoss): Memoire => memoireDe<Memoire>(ctx, { coeurs: [], achats: {}, total: 0, prochain: RIRE.premier, charge: 0 });
const meute = (ctx: ContexteBoss): Combattant[] => ctx.vivants('monstres').filter(c => c.monstre === PETIT);
const phase = (ctx: ContexteBoss): number => ctx.etat.boss!.phase;
/** Les petits assez près d'elle pour prendre leur part des coups. */
const serres = (ctx: ContexteBoss): Combattant[] => (ctx.boss.case ? meute(ctx).filter(p => distance(p.case!, ctx.boss.case!) <= MEUTE.cases).slice(0, MEUTE.partageurs) : []);
/** Celui qui a le plus craqué depuis le dernier fou rire, ou null. */
function depensier(ctx: ContexteBoss): Combattant | null {
  const { achats } = memoire(ctx);
  return artisans(ctx).filter(a => achats[a.id]).sort((a, b) => achats[b.id]! - achats[a.id]!)[0] ?? null;
}

// ---------------------------------------------------------------------------------------------------------------------
// Les coups de cœur
// ---------------------------------------------------------------------------------------------------------------------

function tenter(ctx: ContexteBoss): void {
  const m = memoire(ctx), { actions, etat } = ctx, vises = ctx.alea.melange(artisans(ctx)), n = parBrigade(ctx, COEUR.nombre) + (phase(ctx) >= 2 ? 1 : 0);
  for (let i = 0; i < n; i++) {
    const a = vises[i % vises.length];
    if (!a) return;
    const pas = marche(ctx, a.case!), places = autour(ctx, a.case!, 2, c => ctx.libre(c) && pas(c) <= 2 && !m.coeurs.some(k => distance(k.case, c) < 3));
    const place = ctx.alea.choix(places);
    if (!place) continue;
    m.coeurs.push({
      case: copieCase(place), fin: etat.manche + COEUR.manches,
      objet: actions.poserCase(place, { aspect: 'coup-de-coeur', texte: 'Un coup de cœur. Finis ton tour à côté et tu craques : ' + COEUR.soin + ' % de Victuailles, ' + COEUR.degats + ' % de dégâts en plus et 1 CM de moins au tour suivant.', tours: 0 })
    });
    actions.effet('promo-coeur', { de: ctx.boss.case!, vers: [place], texte: 'Oh, le joli !' });
  }
}
function oter(ctx: ContexteBoss, coeurs: Memoire['coeurs']): void {
  const m = memoire(ctx);
  for (const k of coeurs) ctx.actions.retirerCase(k.objet);
  m.coeurs = m.coeurs.filter(k => !coeurs.includes(k));
}
function craquer(ctx: ContexteBoss, a: Combattant): void {
  const m = memoire(ctx), k = m.coeurs.find(x => distance(x.case, a.case!) <= 1), { actions } = ctx;
  if (!k) return;
  oter(ctx, [k]);
  m.total++;
  m.achats[a.id] = (m.achats[a.id] ?? 0) + 1;
  defi(ctx, 'juste-pour-les-yeux', false);
  if (m.total >= 6) defi(ctx, 'allez-un-dernier', true);
  actions.effet('ticket-achat', { de: k.case, vers: [a.case!], texte: 'J\'en avais trop besoin !' });
  actions.soin(a.id, pourcent(a, COEUR.soin));
  // Posés en fin de tour : le tour qui s'achève use déjà le premier des deux.
  bonus(ctx, a.id, 'degatsPct', COEUR.degats, 2);
  bonus(ctx, a.id, 'cm', -1, 2);
  if (phase(ctx) >= 2 || m.total % 2 === 0) agrandir(ctx, 1);
}

// ---------------------------------------------------------------------------------------------------------------------
// La meute et le fou rire
// ---------------------------------------------------------------------------------------------------------------------

function agrandir(ctx: ContexteBoss, n: number): void {
  const places = autour(ctx, ctx.boss.case!, 2);
  for (let i = 0; i < n && places.length && meute(ctx).length < parBrigade(ctx, MEUTE.max); i++) {
    const id = ctx.actions.invoquer(PETIT, places.splice(ctx.alea.entier(0, places.length - 1), 1)[0]!);
    if (id) interet(ctx, id, 1.15);
  }
}
/** Il se serre contre sa mère, du côté des artisans, et mord ce qui dépasse. */
function seSerrer(ctx: ContexteBoss, p: Combattant): void {
  const A = artisans(ctx);
  if (!p.pas || !A.length) return;
  const chemin = meilleurChemin(ctx, p.id, p.pas, c => -Math.max(0, distance(c, ctx.boss.case!) - 2) * 10 - Math.min(...A.map(a => distance(a.case!, c))));
  if (chemin.length) ctx.actions.deplacer(p.id, chemin);
  if (p.vivant) arreter(ctx, p.id);
}
function rire(ctx: ContexteBoss): void {
  const m = memoire(ctx), { boss, actions, etat } = ctx, proie = depensier(ctx);
  if (etat.manche === RIRE.premier) defi(ctx, 'rire-jaune', !serres(ctx).length);
  m.achats = {};
  m.prochain = etat.manche + RIRE.chaque[phase(ctx) - 1]!;
  if (!proie) {
    actions.effet('rire-etrangle', { de: boss.case!, vers: [boss.case!], texte: 'Personne n\'a craqué ? Elle s\'étrangle de rire !' });
    actions.etat(boss.id, 'etourdi', 1);
    return;
  }
  m.charge = etat.manche;
  actions.effet('rire-caisse', { de: boss.case!, vers: [proie.case!], texte: 'Hi hi hi… ding ! À la charge !' });
  for (const p of meute(ctx)) {
    if (!proie.vivant) return;
    approcher(ctx, p.id, proie.case!, RIRE.pas);
    if (p.vivant && distance(p.case!, proie.case!) === 1) actions.degats(proie.id, RIRE.puissance, 'S', { puissance: true, raison: 'La meute charge' });
  }
}

// ---------------------------------------------------------------------------------------------------------------------
// Ce qu'on montre
// ---------------------------------------------------------------------------------------------------------------------

function montrer(ctx: ContexteBoss): void {
  const m = memoire(ctx), { actions, etat } = ctx, n = serres(ctx).length, chaque = RIRE.chaque[phase(ctx) - 1]!, reste = m.prochain - etat.manche, proie = depensier(ctx);
  actions.jauge({
    id: 'meute', nom: 'Petits serrés contre elle', valeur: n, max: MEUTE.partageurs, couleur: SABLE,
    texte: n ? 'Ils prennent ' + MEUTE.part * n + ' % de tes coups à sa place. Vaincs-les, pousse-les, ou attends qu\'ils chargent.' : 'Elle est seule : elle prend tout.'
  });
  actions.jauge({ id: 'rire', nom: 'Fou rire', valeur: Math.max(0, chaque - reste + 1), max: chaque, couleur: ROUGE, texte: 'Plein, il part à la manche suivante, et la meute charge l\'artisan qui a le plus craqué.' });
  if (m.coeurs.length) actions.annoncer({ id: 'tentation', texte: 'Finis ton tour ici, et tu craques.', type: 'info', cases: m.coeurs.flatMap(k => ctx.casesDe({ forme: 'rond', taille: 1 }, k.case)), dansTours: 0 });
  if (reste === 1) {
    actions.annoncer({
      id: 'rire', type: 'cible', cases: proie ? [proie.case!] : [], dansTours: 1,
      texte: proie ? 'Fou rire à la prochaine manche : la meute foncera sur ' + proie.nom + '. Si ' + proie.nom + ' s\'éloigne de la hyène, elle restera seule !' : 'Fou rire à la prochaine manche. Si personne ne craque d\'ici là, elle s\'étranglera toute seule !'
    });
  }
  actions.consigne(m.charge === etat.manche && !n ? 'La meute est partie, elle est toute seule : frappe-la maintenant !'
    : m.coeurs.length ? 'Un coup de cœur ! Qui finit son tour à côté craque. Pour résister, éloigne-toi d\'une case.'
      : 'Ses petits prennent les coups à sa place : vaincs-les, ou éloigne-les d\'elle.');
}

export const hyeneBricABrac: MecaniqueBoss = {
  id: 'hyene-bric-a-brac',
  preparer(ctx) {
    memoire(ctx);
    agrandir(ctx, parBrigade(ctx, MEUTE.depart));
    defi(ctx, 'juste-pour-les-yeux', true);
    defi(ctx, 'allez-un-dernier', false);
    defi(ctx, 'rire-jaune', false);
    montrer(ctx);
  },
  debutManche(ctx) {
    const m = memoire(ctx), { manche } = ctx.etat;
    annonceDue(ctx, 'rire');
    if (manche >= m.prochain) rire(ctx);
    oter(ctx, m.coeurs.filter(k => manche >= k.fin));
    tenter(ctx);
    montrer(ctx);
  },
  debutTour(ctx, c) { if (c.monstre === PETIT && c.camp === 'monstres' && memoire(ctx).charge !== ctx.etat.manche) seSerrer(ctx, c); },
  finTour(ctx, c) { if (c.genre === 'artisan') { craquer(ctx, c); montrer(ctx); } },
  apresDeplacement(ctx, c) { if (c.id === ctx.boss.id || c.monstre === PETIT) montrer(ctx); },
  modifierDegats(ctx, { cible, sort, valeur }) {
    const n = cible.id === ctx.boss.id && sort ? serres(ctx).length : 0;
    return n ? { valeur: valeur * (100 - MEUTE.part * n) / 100, raison: 'La meute partage' } : valeur;
  },
  apresDegats(ctx, { cible, perdu, sort }) {
    const { boss, actions, etat } = ctx;
    if (cible.id !== boss.id) return;
    const petits = sort && perdu > 0 ? serres(ctx) : [], morceau = perdu * MEUTE.part / (100 - MEUTE.part * petits.length);
    for (const p of petits) actions.degats(p.id, Math.max(1, Math.round(morceau)), 'T', { raison: 'Sa part du coup' });
    if (!boss.vivant || part(boss) > 0.5 || etat.boss!.phase >= 2) return;
    actions.phase(2);
    memoire(ctx).prochain = Math.min(memoire(ctx).prochain, etat.manche + RIRE.chaque[1]);
    montrer(ctx);
  },
  apresChute(ctx, c) {
    if (c.id === ctx.boss.id) {
      oter(ctx, memoire(ctx).coeurs);
      for (const p of meute(ctx)) ctx.actions.retirer(p.id, 'Maman ?');
    } else if (ctx.boss.vivant) montrer(ctx);
  }
};

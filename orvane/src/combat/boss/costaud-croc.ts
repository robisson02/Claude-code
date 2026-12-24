// Le Costaud-Croc (Bayou-Baisse, « La Cuve à Gros Bouillons ») : un crocodile bâti comme une armoire, qui ne connaît que le format géant.
//
// La carte de membre. Il n'y en a qu'une, et seul celui qui l'a en poche peut blesser le croco (ses Commis aussi). Par terre, elle trottine vers son
// maître : on la ramasse en passant juste à côté, ou on la siffle (2 CM). Dans la poche d'un ami, on la lui prend de loin (1 CM), à son propre tour.
// Toute la bande vise d'abord celui qui la porte ; s'il est mordu, ou s'il tombe, la carte saute de sa poche.
// Le format géant. Un coup sur une seule case rebondit sur les écailles : moitié moins. Un sort de zone passe en entier ; et sous le menton, où il
// n'a pas d'écailles, tout passe.
// Le lot de trois. Aux manches 2, 5, 8…, il ouvre la gueule et ne bouge plus ; à la manche suivante, il mord trois fois : la première morsure va à
// 6 cases, la deuxième à 4, la troisième à 2. Il est trop gros pour se baisser : les 4 cases sous son menton ne risquent rien.
// Le bidon offert. À partir de la moitié de ses Victuailles, juste après les morsures, un bidon tombe sous le menton : on s'y abrite, puis on en sort.
//
// Fiches attendues : le boss « costaud-croc » (2 phases) et « carte-de-membre » (sans Rideau : une figurante, qui ne prend jamais de tour).
// Défis (memoire.defis) : « carte-en-main » (jamais par terre à la fin d'une manche), « sous-le-menton » (un tour fini avec toute la brigade
// dessous), « sans-lot » (aucun artisan n'a pris les trois morsures d'affilée).
import type { Case } from '../../types/commun';
import { copieCase, distance, meme } from '../base';
import type { Combattant, ContexteBoss, MecaniqueBoss } from '../types';
import {
  annonceDue, arreter, autour, contient, debout, defi, frapperCases, horsJeu, interet, marche, meilleurChemin, memoireDe, milieu, part, regarder, terrainEn, voisines
} from './outils';

const CARTE = 'carte-de-membre';
/** Ce que coûte la carte (en CM), les Pas qu'elle fait par manche, et de combien le porteur est visé d'abord. */
const PRENDRE = { ami: 1, siffler: 2 }, TROTTE = 2, VISE = 1.5;
/** Ce qui reste, en %, d'un coup simple sur les écailles. */
const REBOND = 50;
/** Une gueule ouverte toutes les 3 manches, la première à la 2e ; portée de chaque morsure ; puissance d'une morsure et du bidon. */
const LOT = { chaque: 3, premier: 2, portees: [6, 4, 2], puissance: 0.9 }, BIDON = 1.6;
const VERT = '#5E8B3F', OR = '#D8A23A';

interface Memoire {
  /** Qui a la carte en poche ; sinon, l'id de la carte par terre. */
  porteur: string | null;
  sol: string | null;
  /** Le côté du menton, ses cases, et ce qui les montre au sol. */
  sens: Case;
  menton: Case[];
  objet: string | null;
}
const memoire = (ctx: ContexteBoss): Memoire => memoireDe<Memoire>(ctx, { porteur: null, sol: null, sens: [0, 1], menton: [], objet: null });
/** Les annonces en cours : tant qu'il y en a une, il ne bouge pas et garde la tête du même côté. */
const prepare = (ctx: ContexteBoss, quoi: 'lot' | 'bidon'): boolean => ctx.etat.boss!.annonces.some(a => a.id.startsWith(quoi));

// ---------------------------------------------------------------------------------------------------------------------
// La carte
// ---------------------------------------------------------------------------------------------------------------------

function empocher(ctx: ContexteBoss, id: string): void {
  const m = memoire(ctx), c = debout(ctx, id);
  if (!c || m.porteur === id) return;
  if (m.sol) ctx.actions.retirer(m.sol);
  if (m.porteur) interet(ctx, m.porteur, 1);
  Object.assign(m, { sol: null, porteur: id });
  interet(ctx, id, VISE);
  ctx.actions.effet('carte-empochee', { vers: [c.case!], texte: 'Carte en poche !' });
  montrer(ctx);
}
function parTerre(ctx: ContexteBoss, ou: Case): void {
  const m = memoire(ctx);
  if (m.porteur) interet(ctx, m.porteur, 1);
  m.porteur = null;
  m.sol = ctx.actions.invoquer(CARTE, ou);
  if (!m.sol) return;
  horsJeu(ctx, m.sol);
  interet(ctx, m.sol, 0);
}
/** Mordu : la carte saute de sa poche, à trois ou quatre cases de lui. */
function sauter(ctx: ContexteBoss, de: Case): void {
  const loin = autour(ctx, de, 4, c => ctx.libre(c) && distance(c, de) >= 3 && !contient(memoire(ctx).menton, c));
  parTerre(ctx, ctx.alea.choix(loin) ?? de);
  ctx.actions.effet('carte-envolee', { de, texte: 'La carte saute de sa poche !' });
}
/** Par terre, elle rentre chez son maître, sans jamais prendre une place sous le menton. */
function trotter(ctx: ContexteBoss, id: string): void {
  const { menton } = memoire(ctx), loin = marche(ctx, ctx.boss.case!);
  ctx.actions.deplacer(id, meilleurChemin(ctx, id, TROTTE, c => (contient(menton, c) ? -Infinity : -loin(c))));
}
/** Passé ou arrêté juste à côté d'elle, il la ramasse sans rien payer. */
function ramasser(ctx: ContexteBoss, c: Combattant, cases: readonly Case[]): void {
  const carte = debout(ctx, memoire(ctx).sol);
  if (c.genre === 'artisan' && carte?.case && cases.some(k => contient(voisines(carte.case!), k))) empocher(ctx, c.id);
}
/** Un membre : le porteur de la carte, ou ce qui travaille pour lui. */
const membre = (ctx: ContexteBoss, c: Combattant): boolean => { const p = memoire(ctx).porteur; return !!p && (c.id === p || c.maitre === p); };

// ---------------------------------------------------------------------------------------------------------------------
// Le menton
// ---------------------------------------------------------------------------------------------------------------------

const sousLeMenton = (ctx: ContexteBoss, d: Case): Case[] => {
  const [x, y] = ctx.boss.case!, [a, b] = d;
  return ([[x + a, y + b], [x + a + b, y + b + a], [x + a - b, y + b - a], [x + 2 * a, y + 2 * b]] as Case[]).filter(c => terrainEn(ctx, c) === 'sol');
};
/** Il regarde devant lui, sauf face à un mur : il se tourne alors du côté où il y a de la place. */
function poserLeMenton(ctx: ContexteBoss): void {
  const m = memoire(ctx), { actions, boss } = ctx, devant = copieCase(boss.orientation);
  let cases = sousLeMenton(ctx, devant), sens = devant;
  if (cases.length < 3) for (const d of [[0, 1], [1, 0], [-1, 0], [0, -1]] as Case[]) { const k = sousLeMenton(ctx, d); if (k.length > cases.length) { cases = k; sens = d; } }
  m.sens = sens;
  tourner(ctx);
  if (m.objet && cases.length === m.menton.length && cases.every((c, i) => meme(c, m.menton[i]!))) return;
  if (m.objet) actions.retirerCase(m.objet);
  m.menton = cases;
  m.objet = cases.length ? actions.poserCase(cases[0]!, {
    aspect: 'abri-menton', texte: 'Sous son menton. Il est trop gros pour se baisser : ses morsures passent au-dessus. Pas d\'écailles ici : tous tes coups portent.', tours: 0, cases
  }) : null;
}
function tourner(ctx: ContexteBoss): void {
  const { sens } = memoire(ctx), [x, y] = ctx.boss.case!;
  regarder(ctx, ctx.boss.id, [x + sens[0], y + sens[1]]);
}

// ---------------------------------------------------------------------------------------------------------------------
// Les morsures et le bidon
// ---------------------------------------------------------------------------------------------------------------------

function ouvrirLaGueule(ctx: ContexteBoss): void {
  const m = memoire(ctx), textes = ['Il va mordre trois fois. Colle-toi sous son menton, ou recule : ici, une morsure.', 'Ici, deux morsures.', 'Ici, les trois morsures !'];
  LOT.portees.forEach((r, i) => ctx.actions.annoncer({
    id: 'lot-' + (i + 1), type: 'danger', dansTours: 1, texte: textes[i]!,
    cases: autour(ctx, ctx.boss.case!, r, c => terrainEn(ctx, c) === 'sol' && !meme(c, ctx.boss.case) && !contient(m.menton, c))
  }));
}
function mordre(ctx: ContexteBoss): void {
  const { actions, boss } = ctx, morsures = LOT.portees.map((_, i) => annonceDue(ctx, 'lot-' + (i + 1)));
  if (!morsures[0]) return;
  const prises: Record<string, number> = {}, porteur = memoire(ctx).porteur;
  morsures.forEach((a, i) => {
    actions.effet('morsure', { de: boss.case!, vers: a!.cases, texte: ['Clac !', 'Clac !', 'Et clac ! Le lot de trois.'][i]! });
    for (const c of frapperCases(ctx, a!.cases, LOT.puissance, 'T', { raison: ['Première', 'Deuxième', 'Troisième'][i] + ' morsure' })) prises[c.id] = (prises[c.id] ?? 0) + 1;
  });
  if (ctx.etat.combattants.some(c => c.genre === 'artisan' && prises[c.id] === LOT.portees.length)) defi(ctx, 'sans-lot', false);
  // Tombé, il l'a déjà lâchée.
  const p = debout(ctx, porteur);
  if (p?.case && prises[p.id] && memoire(ctx).porteur === p.id) sauter(ctx, copieCase(p.case));
}

// ---------------------------------------------------------------------------------------------------------------------
// Ce que l'écran dit
// ---------------------------------------------------------------------------------------------------------------------

function montrer(ctx: ContexteBoss): void {
  const m = memoire(ctx), { actions, etat } = ctx, p = debout(ctx, m.porteur), lot = prepare(ctx, 'lot'), bidon = prepare(ctx, 'bidon');
  actions.jauge({
    id: 'carte', nom: 'Carte de membre', valeur: p ? 1 : 0, max: 1, couleur: OR,
    texte: p ? p.nom + ' l\'a en poche. Personne d\'autre ne peut blesser le Costaud-Croc.' : 'Par terre : personne ne peut blesser le Costaud-Croc.'
  });
  actions.jauge({ id: 'lot', nom: 'Lot de trois', valeur: etat.manche % LOT.chaque + 1, max: LOT.chaque, couleur: VERT, texte: 'Pleine : il mord trois fois à la manche suivante.' });
  actions.consigne(lot ? 'Il ouvre la gueule ! Finis ton tour sous son menton, ou à plus de 6 cases de lui.'
    : bidon ? 'Un bidon va tomber sous son menton : cette fois, sors de là !'
      : !p ? 'Sans la carte de membre, tes coups ne lui font rien. Passe à côté d\'elle, ou siffle-la.'
        : 'Carte en poche, frappe en zone, ou place-toi sous son menton : ailleurs, les coups simples rebondissent.');
}

export const costaudCroc: MecaniqueBoss = {
  id: 'costaud-croc',
  preparer(ctx) {
    memoire(ctx);
    ctx.actions.etat(ctx.boss.id, 'plante', 0);
    defi(ctx, 'carte-en-main', true);
    defi(ctx, 'sous-le-menton', false);
    defi(ctx, 'sans-lot', true);
    parTerre(ctx, milieu(ctx));
    poserLeMenton(ctx);
    montrer(ctx);
  },
  debutManche(ctx) {
    const m = memoire(ctx), { actions, etat, boss } = ctx;
    if (m.sol && etat.manche > 1) defi(ctx, 'carte-en-main', false);
    const mordu = prepare(ctx, 'lot'), bidon = annonceDue(ctx, 'bidon');
    mordre(ctx);
    if (bidon) {
      actions.effet('choc-bidon', { de: boss.case!, vers: bidon.cases, texte: 'Boum ! Cadeau de la maison.' });
      frapperCases(ctx, bidon.cases, BIDON, 'T', { raison: 'Bidon offert' });
    }
    if (mordu && etat.boss!.phase >= 2 && m.menton.length) {
      actions.annoncer({ id: 'bidon', type: 'danger', dansTours: 1, cases: m.menton, texte: 'Le bidon offert va tomber sous son menton : sors de là.' });
    }
    if (etat.manche % LOT.chaque === LOT.premier) ouvrirLaGueule(ctx);
    // Personne ne l'a, elle n'est nulle part : elle revient près de son maître.
    if (!debout(ctx, m.porteur) && !debout(ctx, m.sol)) parTerre(ctx, boss.case!);
    else if (m.sol && etat.manche > 1) trotter(ctx, m.sol);
    montrer(ctx);
  },
  debutTour(ctx, c) {
    if (c.id === ctx.boss.id && (prepare(ctx, 'lot') || prepare(ctx, 'bidon'))) arreter(ctx, c.id);
    if (c.case) ramasser(ctx, c, [c.case]);
  },
  finTour(ctx, c) {
    const { menton } = memoire(ctx), brigade = ctx.etat.combattants.filter(k => k.genre === 'artisan');
    if (c.id === ctx.boss.id) { if (prepare(ctx, 'lot') || prepare(ctx, 'bidon')) tourner(ctx); else poserLeMenton(ctx); }
    else if (c.genre === 'artisan' && brigade.every(a => contient(menton, a.case))) defi(ctx, 'sous-le-menton', true);
  },
  apresDeplacement(ctx, c, chemin) { ramasser(ctx, c, chemin); },
  modifierDegats(ctx, { cible, source, sort, valeur, zone }) {
    if (cible.monstre === CARTE) return { valeur: 0, raison: 'On ne frappe pas une carte' };
    // Ce qui est déjà servi (Brûlé, nappes) continue, même quand la carte a changé de poche.
    if (cible.id !== ctx.boss.id || !sort || source?.camp !== 'artisans') return valeur;
    if (!membre(ctx, source)) return { valeur: 0, raison: 'Réservé aux membres' };
    return zone || contient(memoire(ctx).menton, source.case) ? valeur : { valeur: valeur * REBOND / 100, raison: 'Ça rebondit' };
  },
  apresDegats(ctx, { cible }) {
    if (cible.id === ctx.boss.id && cible.vivant && part(cible) <= 0.5 && ctx.etat.boss!.phase < 2) ctx.actions.phase(2);
  },
  apresChute(ctx, c, _par, ou) {
    const m = memoire(ctx);
    if (c.id === ctx.boss.id) { if (m.sol) ctx.actions.retirer(m.sol, 'Plus de club, plus de carte'); m.sol = null; return; }
    if (c.id === m.sol) m.sol = null;
    if (c.id !== m.porteur) return;
    parTerre(ctx, ou ?? ctx.boss.case!);
    montrer(ctx);
  },
  actionsJoueur(ctx, artisan) {
    const m = memoire(ctx), p = debout(ctx, m.porteur);
    if (p?.id === artisan.id) return [{ id: 'carte', nom: 'Prendre la carte', cm: PRENDRE.ami, disponible: false, raison: 'Elle est déjà dans ta poche', texte: 'La carte de membre est à toi. Un ami pourra te la prendre à son tour.' }];
    if (p) return [{ id: 'carte', nom: 'Prendre la carte', cm: PRENDRE.ami, disponible: true, texte: p.nom + ' te lance la carte de membre, où que tu sois.' }];
    return [{ id: 'carte', nom: 'Siffler la carte', cm: PRENDRE.siffler, disponible: !!debout(ctx, m.sol), raison: 'La carte a disparu', texte: 'Elle accourt dans ta poche, où qu\'elle soit. Passe juste à côté d\'elle, et c\'est gratuit.' }];
  },
  agir(ctx, artisan) {
    const m = memoire(ctx);
    if (m.porteur === artisan.id || (!debout(ctx, m.porteur) && !debout(ctx, m.sol))) return { ok: false, raison: 'Pas de carte à prendre' };
    empocher(ctx, artisan.id);
    return { ok: true, evenements: [] };
  },
  // Il la prend s'il lui reste ensuite de quoi frapper.
  conseilIA: (ctx, artisan) => (memoire(ctx).porteur !== artisan.id && artisan.cm >= 5 ? 'carte' : null)
};

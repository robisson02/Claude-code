// La Net-Taupe (Gorges du Lardon, « La Place-Nette ») : une taupe géante et maniaque, qui sort où elle veut, sauf sous tes pieds.
//
// Taupinières. Six trous percent la salle. Aux manches 2, 5, 8…, elle plonge : on ne la voit plus, rien ne la touche, elle ne joue pas. La
// taupinière libre la plus proche d'un artisan tiré au sort se met à trembler (deux taupinières à partir de 3 artisans). À la manche suivante,
// elle sort par là et frappe les cases voisines. Mais si quelqu'un se tient sur chaque taupinière qui tremble, elle se cogne : elle y laisse des
// Victuailles et reste sonnée un tour, juste à côté du bouchon.
// Prix nets. Dans les deux cas, elle nettoie en remontant : bonus, boucliers et états de tout le monde, nappes et pièges. Les siens aussi.
// À la moitié de ses Victuailles, sa sortie frappe à deux cases.
//
// Fiche attendue : le boss « net-taupe » (2 phases). Une taupinière est une case spéciale, d'aspect « taupiniere-marchande ».
// Défis (memoire.defis) : « jamais-deux-fois » (jamais deux sorties par le même trou), « rien-qui-depasse » (aucun bonus lancé),
// « pieds-sur-terre » (trois taupinières bouchées par des artisans).
import type { Case } from '../../types/commun';
import type { Brique } from '../../types/contenu';
import { distance, meme } from '../base';
import type { ContexteBoss, MecaniqueBoss } from '../types';
import { annonceDue, artisans, autour, balayer, contient, defi, espacer, frapperCases, marche, memoireDe, nettoyer, parBrigade, part, pourcent } from './outils';

/** Taupinières de la salle, cases entre elles, et rayon autour du milieu de la salle. */
const TROUS = { n: 6, ecart: 4, rayon: 7 };
/** Combien se mettent à trembler, de 1 à 4 artisans. */
const TREMBLENT = [1, 1, 2, 2] as const;
/** Elle plonge aux manches 2, 5, 8… et remonte à la suivante. */
const CYCLE = { chaque: 3, premiere: 2 };
/** La sortie : portée et force en phase 1, puis en phase 2. */
const SORTIE = [{ taille: 1, puissance: 1.5 }, { taille: 2, puissance: 1.6 }] as const;
/** Ce que lui coûte une bosse, en % de ses Victuailles ; taupinières à boucher pour le défi. */
const BOSSE = 6, BOUCHONS = 3;
const TERRE = '#8A5A3B';
const CALME = 'Une taupinière : la Net-Taupe peut sortir par ici, sauf si quelqu\'un se tient dessus.';

interface Trou { case: Case; objet: string; sorties: number }
interface Memoire {
  trous: Trou[];
  /** Les taupinières qui tremblent ; vide quand elle est dehors. */
  tremblent: Case[];
  /** Taupinières bouchées par les pieds d'un artisan. */
  bouchons: number;
}
const memoire = (ctx: ContexteBoss): Memoire => memoireDe<Memoire>(ctx, { trous: [], tremblent: [], bouchons: 0 });

const sortie = (ctx: ContexteBoss) => SORTIE[ctx.etat.boss!.phase >= 2 ? 1 : 0]!;
/** Les cases frappées par une sortie : le trou lui-même est sûr, puisqu'on ne s'y tient que pour le boucher. */
const eclats = (ctx: ContexteBoss, trou: Case): Case[] =>
  ctx.casesDe({ forme: 'rond', taille: sortie(ctx).taille }, trou).filter(c => !contient(memoire(ctx).tremblent, c));

function montrer(ctx: ContexteBoss, sonnee = false): void {
  const m = memoire(ctx), n = (ctx.etat.manche - CYCLE.premiere + CYCLE.chaque) % CYCLE.chaque;
  ctx.actions.jauge({
    id: 'prix-nets', nom: 'Prix nets', valeur: n || CYCLE.chaque, max: CYCLE.chaque, couleur: TERRE,
    texte: 'Pleine, elle est sous terre. En remontant, elle efface tout : bonus, boucliers, états, nappes et pièges, les tiens comme les siens.'
  });
  ctx.actions.consigne(m.tremblent.length > 1 ? 'Elle est sous terre ! Mets quelqu\'un debout sur chaque taupinière qui tremble : elle s\'y cognera.'
    : m.tremblent.length ? 'Elle est sous terre ! Cours te mettre debout sur la taupinière qui tremble : elle s\'y cognera.'
      : sonnee ? 'Elle voit des étoiles pendant toute la manche : frappe fort !' : 'Frappe tant qu\'elle est dehors, et finis ton tour près d\'une taupinière : elle va plonger.');
}

/** Elle s'enterre : une ou deux taupinières libres se mettent à trembler. Toutes bouchées, elle reste dehors. */
function plonger(ctx: ContexteBoss): void {
  const m = memoire(ctx), { boss, actions } = ctx, A = artisans(ctx), libres = m.trous.filter(t => ctx.libre(t.case));
  for (const a of ctx.alea.melange(A).slice(0, parBrigade(ctx, TREMBLENT))) {
    const pas = marche(ctx, a.case!), t = libres.filter(x => !contient(m.tremblent, x.case)).sort((x, y) => pas(x.case) - pas(y.case))[0];
    if (t) m.tremblent.push(t.case);
  }
  if (!m.tremblent.length) return;
  actions.effet('terre-plonge', { de: boss.case!, vers: [boss.case!], texte: 'Elle s\'enterre !' });
  actions.etat(boss.id, 'derobe', 2);
  actions.etat(boss.id, 'invulnerable', 2);
  // Sa vraie place, sous terre : loin de tous, pour que personne ne se cogne à elle.
  const ecart = (c: Case) => A.reduce((d, a) => Math.min(d, distance(a.case!, c)), 99);
  const cachettes = autour(ctx, boss.case!, 40, c => ctx.libre(c) && !m.trous.some(t => meme(t.case, c)));
  if (cachettes.length) actions.teleporter(boss.id, cachettes.reduce((a, b) => (ecart(b) > ecart(a) ? b : a)));
  actions.annoncer({ id: 'sortie', texte: 'Elle va surgir par ici : bouche le trou, ou quitte ces cases.', type: 'danger', dansTours: 1, cases: m.tremblent.flatMap(c => eclats(ctx, c)) });
  actions.annoncer({ id: 'bouchon', texte: 'Cette taupinière tremble : tiens-toi dessus, elle s\'y cognera.', type: 'sur', dansTours: 1, cases: m.tremblent });
}

function remonter(ctx: ContexteBoss): boolean {
  const m = memoire(ctx), { boss, actions } = ctx, tous = [...ctx.vivants('artisans'), ...ctx.vivants('monstres')];
  annonceDue(ctx, 'sortie'); annonceDue(ctx, 'bouchon');
  const libres = m.tremblent.filter(c => !tous.some(k => meme(k.case, c))), sonnee = !libres.length, trou = ctx.alea.choix(sonnee ? m.tremblent : libres)!;
  m.bouchons += tous.filter(k => k.genre === 'artisan' && contient(m.tremblent, k.case)).length;
  if (m.bouchons >= BOUCHONS) defi(ctx, 'pieds-sur-terre', true);
  actions.retirerEtat(boss.id, 'derobe');
  actions.retirerEtat(boss.id, 'invulnerable');
  actions.teleporter(boss.id, trou);
  if (sonnee) {
    actions.effet('choc-bosse', { vers: [trou], texte: 'Bonk !' });
    actions.degats(boss.id, pourcent(boss, BOSSE), 'C', { raison: 'Elle s\'est cognée' });
  } else {
    const t = m.trous.find(x => meme(x.case, trou))!, cases = eclats(ctx, trou);
    if (++t.sorties > 1) defi(ctx, 'jamais-deux-fois', false);
    actions.effet('terre-sortie', { de: trou, vers: cases, texte: 'Coucou !' });
    frapperCases(ctx, cases, sortie(ctx).puissance, 'T', { raison: 'Sortie de terre' });
    actions.retirerCase(t.objet);
    t.objet = actions.poserCase(trou, { aspect: 'taupiniere-marchande-ouverte', texte: 'Une taupinière grande ouverte : la Net-Taupe est déjà sortie par ici.', tours: 0 });
  }
  m.tremblent = [];
  if (!boss.vivant) return sonnee;
  actions.effet('prix-nets', { de: boss.case!, vers: tous.filter(k => k.case).map(k => k.case!), texte: 'Prix nets : plus rien ne dépasse !' });
  for (const k of tous) nettoyer(ctx, k.id);
  balayer(ctx);
  if (sonnee) actions.etat(boss.id, 'etourdi', 1);
  return sonnee;
}

/** Ce sort donne-t-il un bonus à quelqu'un ? */
const donneBonus = (effets: readonly Brique[]): boolean => effets.some(b => (b.type === 'bonus' && (b.valeur ?? 0) > 0) || b.type === 'renforce' || (!!b.effets && donneBonus(b.effets)));

export const netTaupe: MecaniqueBoss = {
  id: 'net-taupe',
  preparer(ctx) {
    const m = memoire(ctx), { boss, actions, etat } = ctx, points = [boss.case!, ...etat.carte.departs[etat.depart]!.artisans];
    // Au milieu du chemin entre elle et la brigade : on en a toujours une à portée de Pas.
    const [x0, y0] = points[0]!, n = points.length - 1, moyenne = (i: 0 | 1, de: number) => Math.round((de + (n ? points.slice(1).reduce((s, c) => s + c[i], 0) / n : de)) / 2);
    const pas = marche(ctx, boss.case!), places = autour(ctx, [moyenne(0, x0), moyenne(1, y0)], TROUS.rayon, c => ctx.libre(c) && pas(c) < Infinity);
    for (const c of espacer(ctx.alea.melange(places), TROUS.n, TROUS.ecart)) m.trous.push({ case: c, objet: actions.poserCase(c, { aspect: 'taupiniere-marchande', texte: CALME, tours: 0 }), sorties: 0 });
    defi(ctx, 'jamais-deux-fois', true);
    defi(ctx, 'rien-qui-depasse', true);
    defi(ctx, 'pieds-sur-terre', false);
    montrer(ctx);
  },
  debutManche(ctx) {
    const m = memoire(ctx);
    let sonnee = false;
    if (m.tremblent.length) sonnee = remonter(ctx);
    else if (ctx.etat.manche % CYCLE.chaque === CYCLE.premiere) plonger(ctx);
    montrer(ctx, sonnee);
  },
  jouer(ctx) {
    const { tremblent } = memoire(ctx);
    if (!tremblent.length) return false;
    ctx.actions.effet('terre-creuse', { vers: tremblent, texte: 'Scrountch, scrountch…' });
    return true;
  },
  apresDegats(ctx, { cible }) {
    if (cible.id !== ctx.boss.id || !cible.vivant || part(cible) > 0.5 || ctx.etat.boss!.phase >= 2) return;
    ctx.actions.phase(2);
  },
  apresSort(ctx, { lanceur, sort }) { if (lanceur.genre === 'artisan' && donneBonus(sort.effets)) defi(ctx, 'rien-qui-depasse', false); }
};

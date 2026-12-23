// Le Lézard-Prix (Causses-Croûtes, « Le Pierrier des Prix Cassés ») : un lézard géant couvert d'étiquettes, qui se dore au soleil.
//
// Prix cassé. À chaque quart de Victuailles perdu, il file et laisse sa queue sur place. Les queues sont des leurres : ce qu'on leur prend, le
// lézard en récupère la moitié ; elles se dessèchent toutes seules en 3 manches.
// Bronzage. Au début de son tour, au soleil, il gagne 1 CM et reprend 3 % de ses Victuailles par queue encore là. On l'en empêche en le
// frappant à la tête (de face) avant son tour, ou en le poussant à l'ombre d'un muret : là, il s'engourdit (−2 Pas).
// Tête et dos. De face, les coups font 25 % de plus ; de dos, ses étiquettes en amortissent la moitié.
// Coup de soldes. Toutes les 4 manches, le soleil tape : à la manche suivante, tout artisan qui n'est pas à l'ombre est brûlé.
//
// Module modèle : cases spéciales, murets ajoutés, paliers et phases, leurres, dégâts selon le côté frappé, annonce « sur », défis « sans… ».
// Fiches attendues : le boss « lezard-prix » (4 phases : une par queue) et le monstre « queue-leurre-leurre » (0 Pas, sans sort).
// Défis (memoire.defis) : « sans-queue » (aucune queue frappée), « a-l-ombre » (vaincu pendant qu'il est à l'ombre). « sans-pain » vient du moteur.
import type { Case } from '../../types/commun';
import { terrainXY } from '../grille';
import type { Combattant, ContexteBoss, MecaniqueBoss } from '../types';
import {
  aEtat, annonceDue, artisans, autour, bonus, contient, cote, debout, defi, fuir, horsJeu, interet, meilleurChemin, memoireDe, paliersPasses, pourcent, voisines
} from './outils';

const QUEUE = 'queue-leurre-leurre';
const PALIERS = [0.75, 0.5, 0.25];
/** Manches que tient une queue ; % de Victuailles repris par queue ; % des coups reçus par une queue qui le nourrissent. */
const TIENT = 3, BRONZAGE = 3, APPEL = 50;
/** Dégâts reçus de face et de dos, en %, et Pas perdus à l'ombre. */
const TETE = 125, DOS = 50, ENGOURDI = 2;
const SOLEIL = { premiere: 3, chaque: 4, puissance: 0.9, brule: 2 };
/** Cases d'ombre voulues, et la plus grande distance entre le lézard et un muret. */
const OMBRES = { min: 8, max: 18, rayon: 8 };
const DORE = '#E2A33B', ROUGE = '#C4472F';

interface Memoire {
  ombres: Case[];
  queues: { id: string; reste: number }[];
  /** Queues déjà abandonnées. */
  casses: number;
  /** Touché à la tête depuis son dernier tour. */
  tete: boolean;
}
const memoire = (ctx: ContexteBoss): Memoire => memoireDe<Memoire>(ctx, { ombres: [], queues: [], casses: 0, tete: false });
const aLOmbre = (ctx: ContexteBoss, c: Combattant): boolean => contient(memoire(ctx).ombres, c.case);

// ---------------------------------------------------------------------------------------------------------------------
// Les murets et leur ombre
// ---------------------------------------------------------------------------------------------------------------------

function preparer(ctx: ContexteBoss): void {
  const m = memoire(ctx), { carte, depart } = ctx.etat, ici = ctx.boss.case!, est = (c: Case, t: string) => terrainXY(carte, c[0], c[1]) === t;
  // Le soleil vient de gauche : l'ombre couvre les deux cases à droite du mur, comme à l'écran.
  const ombre = (c: Case): void => { for (const k of [[c[0] + 1, c[1]], [c[0] + 2, c[1]]] as Case[]) { if (!est(k, 'sol')) break; if (!contient(m.ombres, k)) m.ombres.push(k); } };
  for (const c of autour(ctx, ici, OMBRES.rayon, k => est(k, 'plein'))) if (m.ombres.length < OMBRES.max) ombre(c);
  // Une salle nue : on y monte des murets isolés, qui ne ferment aucun passage.
  const departs = carte.departs[depart]!.artisans, degage = (c: Case) => autour(ctx, c, 2, () => true).every(k => est(k, 'sol') && ctx.libre(k)) && !departs.some(d => Math.abs(d[0] - c[0]) + Math.abs(d[1] - c[1]) < 3);
  for (const c of ctx.alea.melange(autour(ctx, ici, OMBRES.rayon - 2, degage))) {
    if (m.ombres.length >= OMBRES.min) break;
    if (!degage(c)) continue;
    ctx.actions.terrain(c, 'plein');
    ombre(c);
  }
  if (m.ombres.length) ctx.actions.poserCase(m.ombres[0]!, { aspect: 'ombre', texte: 'À l\'ombre d\'un muret : le Lézard-Prix s\'y engourdit, le Coup de soldes n\'y touche personne.', tours: 0, cases: m.ombres });
  defi(ctx, 'sans-queue', true);
  defi(ctx, 'a-l-ombre', false);
  ctx.actions.consigne('Visez la tête et laissez les queues. Poussez-le à l\'ombre pour gâcher son bronzage.');
  jauges(ctx);
}

function jauges(ctx: ContexteBoss): void {
  const m = memoire(ctx), n = m.queues.length, manche = ctx.etat.manche, attente = (manche - SOLEIL.premiere + SOLEIL.chaque) % SOLEIL.chaque;
  ctx.actions.jauge({
    id: 'bronzage', nom: 'Bronzage', valeur: m.tete ? 0 : n, max: PALIERS.length, couleur: DORE,
    texte: !n ? 'Chaque queue abandonnée lui fera reprendre ' + BRONZAGE + ' % de Victuailles par tour' : m.tete ? 'Touché à la tête : pas de bronzage à son prochain tour'
      : '+' + BRONZAGE * n + ' % au début de son tour : touchez sa tête, ou poussez-le à l\'ombre'
  });
  ctx.actions.jauge({ id: 'soleil', nom: 'Coup de soldes', valeur: attente === 0 ? SOLEIL.chaque : attente, max: SOLEIL.chaque, couleur: ROUGE, texte: 'Pleine : tous à l\'ombre avant la manche suivante' });
}

// ---------------------------------------------------------------------------------------------------------------------
// Les queues
// ---------------------------------------------------------------------------------------------------------------------

/** Il file au soleil, loin des artisans, et sa queue reste là où il se tenait. */
function casserLesPrix(ctx: ContexteBoss): void {
  const m = memoire(ctx), { boss, actions } = ctx, ici = boss.case!;
  m.casses++;
  actions.effet('prix-casse', { vers: [ici], texte: 'Prix cassé : −' + 25 * m.casses + ' %' });
  if (!aEtat(boss, 'enracine', 'etourdi')) fuir(ctx, boss.id, artisans(ctx).map(a => a.case!), 3, c => !contient(m.ombres, c));
  const id = actions.invoquer(QUEUE, ici), queue = debout(ctx, id);
  if (id && queue) {
    m.queues.push({ id, reste: TIENT });
    interet(ctx, id, -0.4);
    if (!queue.sorts.length) horsJeu(ctx, id);
  }
  actions.phase(m.casses + 1);
  jauges(ctx);
}
function perdreQueue(ctx: ContexteBoss, id: string): void {
  const m = memoire(ctx);
  m.queues = m.queues.filter(q => q.id !== id);
}

/** À l'échéance : tout artisan ou Commis hors de l'ombre prend le soleil. */
function coupDeSoldes(ctx: ContexteBoss): void {
  const { actions, boss } = ctx, vises = ctx.vivants('artisans').filter(c => !aLOmbre(ctx, c));
  actions.effet('coup-de-soldes', { de: boss.case!, vers: vises.map(c => c.case!), texte: 'Coup de soldes !' });
  for (const c of vises) {
    actions.degats(c.id, SOLEIL.puissance, 'F', { puissance: true, raison: 'En plein soleil' });
    actions.etat(c.id, 'brule', SOLEIL.brule);
  }
}

// ---------------------------------------------------------------------------------------------------------------------
// Le module
// ---------------------------------------------------------------------------------------------------------------------

export const lezardPrix: MecaniqueBoss = {
  id: 'lezard-prix',
  preparer,
  debutManche(ctx) {
    const m = memoire(ctx), { actions, etat } = ctx;
    for (const q of m.queues.slice()) if (--q.reste <= 0) { perdreQueue(ctx, q.id); actions.retirer(q.id, 'La queue se dessèche'); }
    if (annonceDue(ctx, 'soleil')) coupDeSoldes(ctx);
    if (etat.manche >= SOLEIL.premiere && (etat.manche - SOLEIL.premiere) % SOLEIL.chaque === 0 && m.ombres.length) {
      actions.annoncer({ id: 'soleil', texte: 'Coup de soldes à la prochaine manche : tous à l\'ombre !', cases: m.ombres, type: 'sur', dansTours: 1 });
    }
    jauges(ctx);
  },
  debutTour(ctx, c) {
    if (c.id !== ctx.boss.id) return;
    const m = memoire(ctx), { actions } = ctx, n = m.queues.length;
    if (aLOmbre(ctx, c)) {
      actions.effet('engourdi', { vers: [c.case!], texte: 'À l\'ombre, il s\'engourdit' });
      actions.retrait(c.id, 'pas', ENGOURDI);
    } else {
      bonus(ctx, c.id, 'cm', 1, 1);
      if (n && m.tete) actions.effet('bronzage-gache', { vers: [c.case!], texte: 'Un coup sur la tête : pas de bronzage' });
      else if (n) actions.soin(c.id, pourcent(c, BRONZAGE * n), 'Il bronze pendant que ses queues font la réclame');
    }
    m.tete = false;
    jauges(ctx);
  },
  // Resté à l'ombre, il se traîne vers le soleil ; un artisan au contact l'en empêche.
  finTour(ctx, c) {
    if (c.id !== ctx.boss.id || !aLOmbre(ctx, c) || aEtat(c, 'enracine', 'etourdi')) return;
    const serre = voisines(c.case!);
    if (artisans(ctx).some(a => contient(serre, a.case))) return;
    ctx.actions.deplacer(c.id, meilleurChemin(ctx, c.id, 2, k => (contient(memoire(ctx).ombres, k) ? 0 : 1)));
  },
  modifierDegats(ctx, { cible, source, valeur, sort }) {
    const c = cible.id === ctx.boss.id && sort && source?.case ? cote(source.case, cible) : 'flanc';
    if (c === 'flanc') return valeur;
    return c === 'face' ? { valeur: valeur * TETE / 100, raison: 'En pleine tête' } : { valeur: valeur * DOS / 100, raison: 'Dos couvert d\'étiquettes' };
  },
  apresDegats(ctx, { cible, source, sort, valeur, perdu }) {
    const m = memoire(ctx), { boss, actions } = ctx;
    if (cible.monstre === QUEUE) {
      if (source?.camp !== 'artisans') return;
      defi(ctx, 'sans-queue', false);
      if (boss.vivant && perdu > 0) actions.soin(boss.id, Math.round(perdu * APPEL / 100), 'Produit d\'appel : la queue l\'a nourri');
      return;
    }
    if (cible.id !== boss.id || !boss.vivant) return;
    // Seul un vrai coup compte pour la tête : ni Brûlé, ni chute contre un mur.
    if (sort && valeur > 0 && source?.case && source.camp === 'artisans' && cote(source.case, boss) === 'face' && !m.tete) { m.tete = true; jauges(ctx); }
    while (m.casses < paliersPasses(boss, PALIERS)) casserLesPrix(ctx);
  },
  avantChute(ctx, c) { if (c.id === ctx.boss.id) defi(ctx, 'a-l-ombre', aLOmbre(ctx, c)); },
  apresChute(ctx, c) {
    const m = memoire(ctx);
    if (c.id !== ctx.boss.id) { if (c.monstre === QUEUE) { perdreQueue(ctx, c.id); jauges(ctx); } return; }
    for (const q of m.queues.splice(0)) ctx.actions.retirer(q.id, 'Sans lézard, plus de réclame');
  }
};

// Le Promo-Cachalot (Les Abyscuits, « Le Panse-Bête ») : il ne vend rien à l'unité. Tout arrive par trois, ou par douze.
//
// La plongée. Toutes les 4 manches, il prend sa respiration ; à la manche suivante il plonge, la pression monte (chacun perd 1 CM) et il avale
// l'artisan le plus proche. La cible se voit d'avance et change quand on bouge : la brigade choisit qui y va.
// Le ventre. L'avalé est coincé entre le cachalot et trois palettes, que lui seul peut casser ; dehors, plus personne ne l'atteint. Il a deux tours.
// Deux coups suffisent pour chacune, quelle que soit la classe, et chaque palette cassée reste sur l'estomac du cachalot : il perd des Victuailles.
// Les trois cassées, le cachalot est malade : il perd son tour et prend 30 % de dégâts en plus. Sinon il digère, reprend des Victuailles et recrache.
// Les soldes. Une manche sur quatre (sur deux en phase 2), son évent crache douze coupons ; à la manche suivante, douze cases passent en soldes.
// Dessus, tout est à moitié prix : les coups qu'on donne, et ceux qu'on prend.
//
// Fiches attendues : le boss « promo-cachalot » (2 phases) et « palette-a-la-diable » (0 Pas).
// Défis (memoire.defis) : « trois-palettes » (l'avalé a cassé les trois en deux tours), « hors-soldes » (aucun tour fini sur une case de soldes).
import type { Case } from '../../types/commun';
import { copieCase, distance, meme } from '../base';
import type { Combattant, ContexteBoss, MecaniqueBoss } from '../types';
import { annonceDue, arreter, artisans, autour, contient, debout, defi, espacer, interet, memoireDe, part, plusProche, pourcent, retirerAnnonce, voisines } from './outils';

const PALETTE = 'palette-a-la-diable', SOLDES = 'danger-soldes';
/** Le cachalot compte par quatre : au quatrième temps, il plonge. */
const CYCLE = 4, PRESSION = 1;
/** Le ventre : tours de l'avalé, digestion par tour (en coups) ; en %, ce que rend chaque palette restante, ce que coûte chaque palette cassée, et la nausée. */
const VENTRE = { tours: 2, digestion: 0.6, repas: 4, aigreur: 4, nausee: 30 };
/** Une palette ne tient jamais plus de deux coups : sinon, les classes qui frappent de loin n'en sortiraient pas. */
const COUPS = 2;
const PROMOS = { coupons: 12, rayon: 2, tours: 2, prix: 50 };
const BLEU = '#5E8FA8', BOIS = '#B98A4E';

interface Memoire {
  /** Où retomberont les coupons. */
  coupons: Case[];
  soldes: { cases: Case[]; objet: string; fin: number } | null;
  avale: string | null;
  /** Sa case dans le ventre, ses palettes, et les tours qu'il lui reste. */
  ventre: Case;
  palettes: string[];
  tours: number;
  /** Dernière manche où il a mal au ventre. */
  nausee: number;
}
const memoire = (ctx: ContexteBoss): Memoire => memoireDe<Memoire>(ctx, { coupons: [], soldes: null, avale: null, ventre: [0, 0], palettes: [], tours: 0, nausee: 0 });
const temps = (ctx: ContexteBoss): number => ctx.etat.manche % CYCLE;
const malade = (ctx: ContexteBoss): boolean => memoire(ctx).nausee >= ctx.etat.manche;
const solde = (ctx: ContexteBoss, c: Combattant | null): boolean => c?.genre === 'artisan' && contient(memoire(ctx).soldes?.cases ?? [], c.case);

// ---------------------------------------------------------------------------------------------------------------------
// Les promos
// ---------------------------------------------------------------------------------------------------------------------

function souffler(ctx: ContexteBoss): void {
  const m = memoire(ctx), { boss, actions } = ctx, places = new Map<string, Case>();
  for (const c of [boss, ...artisans(ctx)]) for (const k of autour(ctx, c.case!, PROMOS.rayon, v => ctx.libre(v) || meme(v, c.case))) if (!meme(k, boss.case)) places.set(k.join(), k);
  m.coupons = espacer(ctx.alea.melange([...places.values()]), PROMOS.coupons, 1);
  actions.effet('vapeur-event', { vers: [boss.case!], texte: 'Pffffouit ! Douze coupons !' });
  actions.annoncer({ id: 'coupons', type: 'info', cases: m.coupons, dansTours: 1, texte: 'Les coupons retombent ici à la prochaine manche : ces cases seront en soldes.' });
}
function solder(ctx: ContexteBoss): void {
  const m = memoire(ctx), { actions, etat } = ctx, cases = m.coupons.splice(0);
  annonceDue(ctx, 'coupons');
  if (m.soldes && etat.manche >= m.soldes.fin) { actions.retirerCase(m.soldes.objet); m.soldes = null; }
  if (!cases.length) return;
  if (m.soldes) actions.retirerCase(m.soldes.objet);
  m.soldes = { cases, fin: etat.manche + PROMOS.tours, objet: actions.poserCase(cases[0]!, { aspect: SOLDES, cases, tours: 0, texte: 'En soldes : ici, tout est à moitié prix. Les coups que tu donnes, et ceux que tu prends.' }) };
  actions.effet('promo-pluie', { vers: cases, texte: 'Tout doit disparaître !' });
}

// ---------------------------------------------------------------------------------------------------------------------
// Le ventre
// ---------------------------------------------------------------------------------------------------------------------

/** La case où l'avaler : quatre places autour, pour le cachalot et les trois palettes. */
function gosier(ctx: ContexteBoss, a: Combattant): Case | undefined {
  const pris = (c: Case) => meme(c, a.case) || meme(c, ctx.boss.case) || ctx.libre(c);
  return autour(ctx, a.case!, 8, c => (meme(c, a.case) || ctx.libre(c)) && voisines(c).every(pris))[0];
}
function plonger(ctx: ContexteBoss): void {
  const m = memoire(ctx), { actions, boss } = ctx, A = artisans(ctx), a = plusProche(A, boss.case!), ou = a && gosier(ctx, a);
  annonceDue(ctx, 'gueule');
  actions.effet('vague-plongee', { vers: A.map(x => x.case!), texte: 'Il plonge ! La pression monte !' });
  for (const x of A) actions.retrait(x.id, 'cm', PRESSION);
  if (!a || !ou) return;
  const places = voisines(ou).sort((c, d) => distance(c, boss.case!) - distance(d, boss.case!));
  if (!meme(a.case, ou)) actions.teleporter(a.id, ou);
  if (!meme(boss.case, places[0]!)) actions.teleporter(boss.id, places[0]!);
  actions.effet('gobe-artisan', { de: boss.case!, vers: [ou], texte: 'Gloup ! Il avale ' + a.nom + ' !' });
  Object.assign(m, { avale: a.id, ventre: copieCase(ou), tours: VENTRE.tours, palettes: places.slice(1).map(c => actions.invoquer(PALETTE, c, { victuailles: 1 })).filter((id): id is string => !!id) });
  for (const id of m.palettes) { actions.etat(id, 'plante', 0); interet(ctx, id, 0); }
  actions.etat(a.id, 'enracine', 0);
  interet(ctx, a.id, 0);
}
/** Il ressort : le cachalot malade s'il a tout cassé, repu sinon ; `file` : il s'est faufilé dehors tout seul. */
function sortir(ctx: ContexteBoss, file = false): void {
  const m = memoire(ctx), { actions, boss, etat } = ctx, a = debout(ctx, m.avale), reste = m.palettes.splice(0);
  m.avale = null;
  if (a) { actions.retirerEtat(a.id, 'enracine'); interet(ctx, a.id, 1); }
  for (const id of reste) actions.retirer(id);
  if (!boss.vivant || !a?.case) return;
  if (!reste.length) {
    m.nausee = etat.manche + 1;
    defi(ctx, 'trois-palettes', true);
    actions.etat(boss.id, 'etourdi', 1);
    actions.effet('boum-hoquet', { de: boss.case!, vers: [a.case], texte: 'Burp ! Il est malade comme un cachalot !' });
  } else if (file) actions.effet('saut-dehors', { vers: [a.case], texte: a.nom + ' se faufile dehors !' });
  else {
    actions.effet('recharge-ventre', { vers: [boss.case!], texte: 'Digéré ! Suivant !' });
    actions.soin(boss.id, pourcent(boss, VENTRE.repas * reste.length));
  }
}

// ---------------------------------------------------------------------------------------------------------------------
// Ce qu'on montre
// ---------------------------------------------------------------------------------------------------------------------

function montrer(ctx: ContexteBoss): void {
  const m = memoire(ctx), { actions, boss } = ctx, a = debout(ctx, m.avale), n = CYCLE - temps(ctx), proie = !a && n === 1 && boss.case ? plusProche(artisans(ctx), boss.case) : null;
  actions.jauge({ id: 'plongee', nom: 'Prochaine plongée', valeur: n === CYCLE ? 0 : CYCLE - n, max: CYCLE, couleur: BLEU, texte: 'Quand il plonge, tout le monde perd ' + PRESSION + ' CM, et il avale l\'artisan le plus proche.' });
  actions.jauge({ id: 'palettes', nom: 'Palettes à casser', valeur: Math.max(1, m.palettes.length), max: a ? 3 : 0, couleur: BOIS, texte: a ? 'Personne d\'autre que ' + a.nom + ' ne peut les casser. ' + (m.tours > 1 ? 'Encore deux tours.' : 'C\'est le dernier tour !') : '' });
  if (proie?.case) actions.annoncer({ id: 'gueule', type: 'cible', cases: [proie.case], dansTours: 1, texte: 'Il prend sa respiration. À la prochaine manche, il avale l\'artisan le plus proche : ' + (artisans(ctx).length > 1 ? 'choisissez qui !' : 'prépare tes meilleurs coups !') });
  else retirerAnnonce(ctx, 'gueule');
  actions.consigne(a ? a.nom + ' est dans son ventre : trois palettes à casser en deux tours, et le cachalot sera malade !'
    : malade(ctx) ? 'Il a mal au ventre : ' + VENTRE.nausee + ' % de dégâts en plus. C\'est le moment !'
      : m.soldes ? 'Sur une case de soldes, tout est à moitié prix : bon pour s\'abriter, mauvais pour frapper.'
        : 'Frappe-le avant sa prochaine plongée, et reste groupé avec celui que tu veux envoyer dans son ventre.');
}

export const promoCachalot: MecaniqueBoss = {
  id: 'promo-cachalot',
  preparer(ctx) {
    ctx.actions.etat(ctx.boss.id, 'plante', 0);
    defi(ctx, 'trois-palettes', false);
    defi(ctx, 'hors-soldes', true);
    montrer(ctx);
  },
  debutManche(ctx) {
    const t = temps(ctx);
    solder(ctx);
    if (!t && !memoire(ctx).avale) plonger(ctx);
    if (ctx.boss.vivant && (t === 1 || (t === 3 && ctx.etat.boss!.phase >= 2))) souffler(ctx);
    montrer(ctx);
  },
  debutTour(ctx, c) {
    const m = memoire(ctx);
    // Quelqu'un dans le ventre : il ne bouge plus.
    if (c.id === ctx.boss.id && m.avale) arreter(ctx, c.id);
    if (c.id !== m.avale) return;
    // L'ordinateur ne s'occupe des palettes que depuis le ventre.
    for (const id of m.palettes) interet(ctx, id, 2);
    ctx.actions.degats(c.id, VENTRE.digestion, 'E', { puissance: true, raison: 'Digestion' });
  },
  finTour(ctx, c) {
    const m = memoire(ctx);
    if (solde(ctx, c)) defi(ctx, 'hors-soldes', false);
    if (c.id === m.avale) { for (const id of m.palettes) interet(ctx, id, 0); if (--m.tours <= 0) sortir(ctx); }
    montrer(ctx);
  },
  apresDeplacement(ctx, c) {
    const m = memoire(ctx);
    if (c.id === m.avale && m.palettes.length && !meme(c.case, m.ventre)) sortir(ctx, true);
    montrer(ctx);
  },
  modifierDegats(ctx, { source, cible, valeur }) {
    const m = memoire(ctx), qui = source?.maitre ?? source?.id, dehors = !!m.avale && ((m.palettes.includes(cible.id) && qui !== m.avale) || (cible.id === m.avale && !!source && source.id !== ctx.boss.id && !m.palettes.includes(source.id)));
    if (dehors) return { valeur: 0, raison: 'Dans son ventre' };
    if (m.palettes.includes(cible.id) && valeur > 0) return Math.max(valeur, Math.ceil(cible.victuaillesMax / COUPS));
    const prix = (solde(ctx, source) ? PROMOS.prix / 100 : 1) * (solde(ctx, cible) ? PROMOS.prix / 100 : 1), v = valeur * prix * (cible.id === ctx.boss.id && malade(ctx) ? 1 + VENTRE.nausee / 100 : 1);
    return prix < 1 ? { valeur: v, raison: 'En soldes' } : v !== valeur ? { valeur: v, raison: 'Mal au ventre' } : valeur;
  },
  apresDegats(ctx, { cible }) { if (cible.id === ctx.boss.id && cible.vivant && part(cible) <= 0.5 && ctx.etat.boss!.phase < 2) ctx.actions.phase(2); },
  apresChute(ctx, c) {
    const m = memoire(ctx);
    if (m.palettes.includes(c.id)) {
      m.palettes = m.palettes.filter(id => id !== c.id);
      if (ctx.boss.vivant) ctx.actions.degats(ctx.boss.id, pourcent(ctx.boss, VENTRE.aigreur), 'T', { raison: 'Sur l\'estomac' });
      if (m.avale && !m.palettes.length) sortir(ctx);
    }
    else if (m.avale && (c.id === m.avale || c.id === ctx.boss.id)) sortir(ctx);
    if (ctx.boss.vivant) montrer(ctx);
  }
};

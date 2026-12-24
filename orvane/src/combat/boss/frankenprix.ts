// Le Frankenprix (Faubourguignons, « Le Laboratoire du Docteur Rabais ») : un patchwork de fins de série, qui marche à la foudre.
//
// La foudre. Trois Para-Tonneaux, chacun avec sa plaque de cuivre à ses pieds. Aux manches 4, 7, 10…, la foudre tombe sur une plaque ; on sait
// laquelle dès la foudre d'avant. Qui s'y tient la prend : lui, ça le requinque, et il y court juste avant ; un artisan encaisse, puis frappe
// plus fort pendant un tour. On prend sa place à pied avant lui (il joue en dernier), ou par le bouton « Prendre sa place » (2 CM, au contact)
// s'il y est déjà. On peut aussi l'en éloigner, ou abattre le Para-Tonneau : la foudre reste alors chez elle.
// Les greffes. Un monstre qui tombe à 3 cases de lui ou moins finit sur la table d'opération : il se recoud avec, et garde un de ses sorts.
// À la moitié de ses Victuailles, le Docteur Rabais lui livre des pièces détachées : des monstres tout neufs.
//
// Fiches attendues : le boss « frankenprix » (2 phases, une Ouverture faible : il joue après les artisans), « para-tonneau » et « chat-teaubriand ».
// Défis (memoire.defis) : « trois-foudres » (la foudre prise trois fois par un artisan), « sans-greffe » (aucun morceau récupéré).
import type { Case } from '../../types/commun';
import { copieCase, distance, meme } from '../base';
import type { Combattant, ContexteBoss, MecaniqueBoss } from '../types';
import {
  aEtat, annonceDue, artisans, autour, bonus, contient, debout, defi, donnerSort, echanger, espacer, horsJeu, interet, marche, meilleurChemin, memoireDe, parBrigade, part,
  pourcent, retirerAnnonce, terrainEn, voisines
} from './outils';

const TONNEAU = 'para-tonneau', PIECE = 'chat-teaubriand';
const TONNEAUX = { n: 3, ecart: 3, rayon: 3 };
/** Première foudre, manches entre deux, et tours pendant lesquels il l'attend sur la plaque. */
const FOUDRE = { premiere: 4, chaque: 3, attend: 1 };
/** Ce qu'elle lui rend (% de ses Victuailles) ; ce qu'elle fait à un artisan, et son bonus de dégâts au tour suivant, en %. */
const EFFET = { soin: 10, puissance: 2, bonus: 50 };
const PLACE = { cm: 2, trois: 3 };
/** Portée d'une greffe, et ce qu'elle lui rend, en %. */
const GREFFE = { portee: 3, soin: 6 };
/** Pièces détachées livrées à la moitié de ses Victuailles, de 1 à 4 artisans. */
const LIVRAISON = [1, 1, 2, 3] as const;
const ORAGE = '#7FB7FF';
/** Manche d'une foudre qui ne viendra plus : il ne reste aucun Para-Tonneau. */
const JAMAIS = 999;

interface Memoire {
  tonneaux: { id: string; plaque: Case }[];
  /** Rang du Para-Tonneau visé (-1 : aucun), et manche où la foudre tombe. */
  vise: number;
  foudre: number;
  /** Foudres prises par des artisans. */
  prises: number;
  livre: boolean;
  renforts: string[];
}
const memoire = (ctx: ContexteBoss): Memoire => memoireDe<Memoire>(ctx, { tonneaux: [], vise: -1, foudre: FOUDRE.premiere, prises: 0, livre: false, renforts: [] });

const plaque = (ctx: ContexteBoss): Case | null => memoire(ctx).tonneaux[memoire(ctx).vise]?.plaque ?? null;
const reste = (ctx: ContexteBoss): number => memoire(ctx).foudre - ctx.etat.manche;
const surPlaque = (ctx: ContexteBoss): Combattant | null => { const p = plaque(ctx); return p ? ctx.etat.combattants.find(c => c.vivant && meme(c.case, p)) ?? null : null; };

// ---------------------------------------------------------------------------------------------------------------------
// L'orage
// ---------------------------------------------------------------------------------------------------------------------

/** Trois Para-Tonneaux au milieu de la salle, chacun avec une plaque dégagée de tous côtés. */
function installer(ctx: ContexteBoss): void {
  const m = memoire(ctx), { boss, actions, etat } = ctx, departs = etat.carte.departs[etat.depart]!.artisans, pas = marche(ctx, boss.case!);
  const milieu: Case = [0, 1].map(i => Math.round((boss.case![i]! + departs.reduce((s, d) => s + d[i]!, 0) / Math.max(1, departs.length)) / 2)) as Case;
  const degagee = (c: Case) => pas(c) < Infinity && voisines(c).every(v => terrainEn(ctx, v) === 'sol') && !departs.some(d => distance(d, c) < 2);
  const plaques = autour(ctx, milieu, TONNEAUX.rayon, c => ctx.libre(c) && degagee(c) && voisines(c).some(v => ctx.libre(v)));
  for (const c of espacer(ctx.alea.melange(plaques), TONNEAUX.n, TONNEAUX.ecart)) {
    // Le tonneau se met du côté opposé au milieu : la plaque reste facile d'accès.
    const ou = voisines(c).filter(ctx.libre).sort((a, b) => distance(b, milieu) - distance(a, milieu))[0], id = ou ? actions.invoquer(TONNEAU, ou) : null;
    if (!id) continue;
    m.tonneaux.push({ id, plaque: c });
    horsJeu(ctx, id);
    interet(ctx, id, 0);
    actions.etat(id, 'plante', 0);
    actions.poserCase(c, { aspect: 'plaque', texte: 'Une plaque de cuivre : quand la foudre tombe ici, celui qui s\'y tient la prend.', tours: 0 });
  }
}
/** La foudre choisit sa prochaine plaque, si possible une autre que la dernière. */
function viser(ctx: ContexteBoss): void {
  const m = memoire(ctx), debouts = m.tonneaux.map((_, i) => i).filter(i => debout(ctx, m.tonneaux[i]!.id)), autres = debouts.filter(i => i !== m.vise);
  m.vise = ctx.alea.choix(autres.length ? autres : debouts) ?? -1;
  if (m.vise < 0) { m.foudre = JAMAIS; return; }
  ctx.actions.annoncer({ id: 'foudre', texte: 'La foudre tombera sur cette plaque : celui qui s\'y tient la prend.', cases: [plaque(ctx)!], type: 'cible', dansTours: reste(ctx) });
}
function tomber(ctx: ContexteBoss): void {
  const m = memoire(ctx), { boss, actions } = ctx, p = plaque(ctx)!, qui = surPlaque(ctx);
  annonceDue(ctx, 'foudre');
  actions.effet('foudre', { de: debout(ctx, m.tonneaux[m.vise]!.id)?.case ?? p, vers: [p], texte: qui ? 'Crac !' : 'Crac ! Personne' });
  m.foudre += FOUDRE.chaque;
  if (!qui) return;
  if (qui.id === boss.id) { actions.soin(boss.id, pourcent(boss, EFFET.soin), 'Requinqué !'); return; }
  actions.degats(qui.id, EFFET.puissance, 'C', { puissance: true, raison: 'Foudre' });
  if (qui.genre !== 'artisan') return;
  if (++m.prises >= PLACE.trois) defi(ctx, 'trois-foudres', true);
  if (qui.vivant) { bonus(ctx, qui.id, 'degatsPct', EFFET.bonus, 1); actions.effet('charge', { vers: [p], texte: 'Chargé à bloc !' }); }
}

/** Où aller avant que la foudre tombe : sur la plaque si elle est libre, sinon à côté de lui pour prendre sa place. `c` : celui qui joue. */
function guider(ctx: ContexteBoss, c: Combattant | null): void {
  const p = plaque(ctx), qui = surPlaque(ctx), lui = qui?.id === ctx.boss.id, tenue = qui?.camp === 'artisans' && qui !== c;
  if (!p || reste(ctx) !== 1 || tenue) { retirerAnnonce(ctx, 'place'); return; }
  const cases = lui ? voisines(p).filter(v => ctx.libre(v) || meme(v, c?.case ?? null)) : [p], avant = ctx.etat.boss!.annonces.find(a => a.id === 'place')?.cases;
  if (avant?.length === cases.length && cases.every(k => contient(avant, k))) return;
  ctx.actions.annoncer({
    id: 'place', type: 'sur', dansTours: 1, cases,
    texte: lui ? 'Viens à côté de lui et prends sa place : la foudre ne le soignera pas.' : 'Tiens-toi sur la plaque : la foudre sera pour toi, pas pour lui.'
  });
}
function consigne(ctx: ContexteBoss): void {
  const m = memoire(ctx), n = reste(ctx), qui = surPlaque(ctx), lui = qui?.id === ctx.boss.id;
  ctx.actions.jauge({
    id: 'orage', nom: 'Orage', valeur: Math.max(0, Math.min(FOUDRE.chaque, FOUDRE.chaque + 1 - n)), max: m.foudre === JAMAIS ? 0 : FOUDRE.chaque, couleur: ORAGE,
    texte: 'Pleine, la foudre tombe à la prochaine manche sur la plaque qui brille'
  });
  ctx.actions.consigne(m.vise < 0 ? m.foudre === JAMAIS ? 'Plus de Para-Tonneau, plus de foudre : finis-le, et fais tomber ses gardes loin de lui.' : 'Pas de foudre cette fois : frappe-le tant que tu peux !'
    : qui?.camp === 'artisans' ? 'La plaque est tenue : reste dessus, tu frapperas plus fort après la foudre.'
      : n === 1 ? lui ? 'La foudre tombe à la prochaine manche : colle-toi à lui et prends sa place sur la plaque.' : 'La foudre tombe à la prochaine manche : mets-toi sur la plaque avant lui.'
        : lui ? 'Il attend la foudre sur sa plaque pour se soigner. Va lui prendre sa place, ou abats le Para-Tonneau.'
          : 'La foudre tombera sur la plaque qui brille. Rapproche-toi d\'elle, et fais tomber ses gardes loin de lui.');
}

// ---------------------------------------------------------------------------------------------------------------------
// Les morceaux
// ---------------------------------------------------------------------------------------------------------------------

function greffer(ctx: ContexteBoss, c: Combattant, ou: Case): void {
  const { boss, actions } = ctx, sort = c.sorts.find(s => s.effets.some(b => b.type === 'degats')) ?? c.sorts[0];
  actions.effet('greffe-eclair', { de: ou, vers: [boss.case!], texte: 'Greffe : un morceau de ' + c.nom });
  actions.soin(boss.id, pourcent(boss, GREFFE.soin), 'Recousu');
  if (sort) donnerSort(ctx, boss.id, sort);
  defi(ctx, 'sans-greffe', false);
}
function livrer(ctx: ContexteBoss): void {
  const m = memoire(ctx), { boss, actions } = ctx;
  if (m.livre) return;
  m.livre = true;
  actions.phase(2);
  actions.effet('renfort-livraison', { de: boss.case!, texte: 'Docteur ! Des pièces !' });
  // Livrés loin de lui : à la brigade de les y garder.
  const places = autour(ctx, boss.case!, 9, c => ctx.libre(c) && distance(c, boss.case!) > GREFFE.portee + 1);
  for (let i = 0; i < parBrigade(ctx, LIVRAISON); i++) { const id = actions.invoquer(PIECE, places[i * 2] ?? boss.case!); if (id) m.renforts.push(id); }
}

// ---------------------------------------------------------------------------------------------------------------------
// Le module
// ---------------------------------------------------------------------------------------------------------------------

const aPrendre = (ctx: ContexteBoss, a: Combattant): boolean => surPlaque(ctx)?.id === ctx.boss.id && !!a.case && contient(voisines(a.case), ctx.boss.case);

export const frankenprix: MecaniqueBoss = {
  id: 'frankenprix',
  preparer(ctx) {
    defi(ctx, 'trois-foudres', false);
    defi(ctx, 'sans-greffe', true);
    installer(ctx);
    viser(ctx);
    consigne(ctx);
  },
  debutManche(ctx) {
    const m = memoire(ctx);
    if (ctx.etat.manche >= m.foudre) { if (m.vise >= 0) tomber(ctx); else m.foudre += FOUDRE.chaque; viser(ctx); }
    guider(ctx, null);
    consigne(ctx);
  },
  debutTour(ctx, c) {
    guider(ctx, c.genre === 'artisan' ? c : null);
    // L'ordinateur préfère faire tomber les monstres loin de la table d'opération.
    for (const k of ctx.vivants('monstres')) if (k.id !== ctx.boss.id && k.monstre !== TONNEAU) interet(ctx, k.id, distance(k.case!, ctx.boss.case!) <= GREFFE.portee ? 0.5 : 1.3);
  },
  finTour(ctx) { guider(ctx, null); consigne(ctx); },
  // Juste avant la foudre, il file sur la plaque et n'en bouge plus ; il frappe de là.
  jouer(ctx) {
    const { boss, actions } = ctx, p = plaque(ctx);
    if (!p || reste(ctx) > FOUDRE.attend || aEtat(boss, 'enracine')) return false;
    if (ctx.libre(p)) {
      const pas = marche(ctx, p);
      actions.deplacer(boss.id, meilleurChemin(ctx, boss.id, boss.pas, c => -pas(c)));
    }
    if (meme(boss.case, p) || ctx.libre(p)) boss.pas = 0;
    return false;
  },
  apresDegats(ctx, { cible }) { if (cible.id === ctx.boss.id && cible.vivant && part(cible) <= 0.5) livrer(ctx); },
  apresChute(ctx, c, _par, ou) {
    const m = memoire(ctx), { boss, actions } = ctx;
    if (c.id === boss.id) {
      for (const t of m.tonneaux) actions.retirer(t.id, 'Le Para-Tonneau roule se mettre à l\'abri');
      for (const id of m.renforts) actions.retirer(id, 'Rendu au Docteur, avec le ticket');
      return;
    }
    const rang = m.tonneaux.findIndex(t => t.id === c.id);
    if (rang >= 0) {
      if (rang !== m.vise) return;
      m.vise = -1;
      retirerAnnonce(ctx, 'foudre');
      guider(ctx, null);
      if (!m.tonneaux.some(t => debout(ctx, t.id))) m.foudre = JAMAIS;
      consigne(ctx);
    } else if (c.camp === 'monstres' && c.genre === 'monstre' && !!ou && distance(ou, boss.case!) <= GREFFE.portee) greffer(ctx, c, ou);
  },
  actionsJoueur(ctx, artisan) {
    if (surPlaque(ctx)?.id !== ctx.boss.id) return [];
    const pres = aPrendre(ctx, artisan);
    return [{
      id: 'place', nom: 'Prendre sa place', cm: PLACE.cm, disponible: pres, ...(pres ? {} : { raison: 'Va à côté du Frankenprix' }),
      texte: 'Tu échanges ta place avec la sienne. La foudre sera pour toi : elle fait mal, mais tu frapperas plus fort au tour suivant.'
    }];
  },
  agir(ctx, artisan, action) {
    if (action !== 'place' || !aPrendre(ctx, artisan)) return { ok: false, raison: 'Va à côté du Frankenprix' };
    ctx.actions.effet('bond-place', { de: copieCase(artisan.case!), vers: [ctx.boss.case!], texte: 'Pousse-toi, c\'est mon tour !' });
    echanger(ctx, artisan.id, ctx.boss.id);
    guider(ctx, artisan);
    consigne(ctx);
    return { ok: true, evenements: [] };
  },
  conseilIA: (ctx, artisan) => (reste(ctx) === 1 && artisan.cm >= PLACE.cm && part(artisan) > 0.25 && aPrendre(ctx, artisan) ? 'place' : null)
};

// Le Huit-à-Huître (Pointe de Brie, « Le Parc à Horaires ») : une huître de supérette. Elle s'ouvre avec la marée, et ferme juste quand on arrive.
//
// Les horaires. Trois manches : ouverte (1, 4, 7, 10…), puis fermée deux fois. Fermée, elle dort, ne sent rien et renvoie la moitié de chaque
// coup. Quand elle s'ouvre, la marée noie les cases basses et elle aspire l'artisan le plus proche ; en se refermant, elle claque sur tous
// ceux qui sont restés collés à elle. Tout est annoncé la manche d'avant.
// Les bras. À chaque fermeture, des Bras-Longs sortent du sable à côté des artisans et tapent tout seuls, de loin : huit en tout. Chaque bras
// coupé lui fait mal, même fermée. Au huitième, plus personne ne tient la porte : elle reste ouverte, et aspire puis claque à chaque manche.
//
// Fiches attendues : le boss « huit-a-huitre » (2 phases, immobile, sans Rideau) et « bras-long » (immobile, qui frappe de 1 à 5 cases).
// Défis (memoire.defis) : « huit-bras » (tous coupés avant le premier coup au cœur), « sans-renvoi » (aucun coup d'artisan renvoyé),
// « pieds-au-sec » (personne sur une case basse quand la marée monte).
import type { Case } from '../../types/commun';
import { distance, meme } from '../base';
import type { ContexteBoss, MecaniqueBoss } from '../types';
import {
  aEtat, annonceDue, artisans, assecher, autour, contient, debout, defi, espacer, frapperCases, interet, marche, meilleurChemin, memoireDe, noyer, parBrigade, pourcent, retirerAnnonce,
  terrainEn, voisines
} from './outils';

const BRAS = 'bras-long';
/** Un cycle d'horaires, en manches ; elle est ouverte à la première de chaque cycle. */
const CYCLE = 3;
/** Part d'un coup renvoyée par la coquille fermée. */
const RENVOI = 0.5;
/** Bras en tout, et bras debout après chaque fermeture. */
const EN_TOUT = 8, DEBOUT = 3;
/** Ce que perd l'huître à chaque bras coupé, en pour cent de ses Victuailles ; et ce qu'elle encaisse une fois grande ouverte. */
const COUPE = 7, A_NU = 2;
const CLAC = 2;
/** L'aspiration : cases avalées, et artisans aspirés. */
const ASPIRE = { cases: 4, combien: [1, 1, 2, 2] as const };
/** Les flaques où la mer remonte : combien, à quel écart, et ce que coûte un bain forcé. */
const MAREE = { flaques: 4, ecart: 4, rayon: 5, puissance: 1.5 };
const NACRE = '#EBC7D9', CUIVRE = '#D98B4A';

interface Memoire {
  ouverte: boolean;
  bras: string[];
  coupes: number;
  basses: Case[];
  /** Cases noyées en ce moment. */
  noyees: Case[];
  /** Le cœur a-t-il déjà pris un coup ? */
  coeur: boolean;
}
const memoire = (ctx: ContexteBoss): Memoire => memoireDe<Memoire>(ctx, { ouverte: true, bras: [], coupes: 0, basses: [], noyees: [], coeur: false });

/** Manches avant la prochaine ouverture (0 : c'est ouvert). */
const attente = (ctx: ContexteBoss): number => (memoire(ctx).coupes >= EN_TOUT ? 0 : (CYCLE - (ctx.etat.manche - 1) % CYCLE) % CYCLE);

// ---------------------------------------------------------------------------------------------------------------------
// La salle
// ---------------------------------------------------------------------------------------------------------------------

/** Elle s'installe au milieu de la salle, dégagée de tous côtés ; quatre flaques marquent les cases basses. */
function preparer(ctx: ContexteBoss): void {
  const m = memoire(ctx), { boss, actions, etat } = ctx, departs = etat.carte.departs[etat.depart]!.artisans, pas = marche(ctx, boss.case!);
  const milieu: Case = [Math.floor(etat.carte.largeur / 2), Math.floor(etat.carte.hauteur / 2)], sol = (c: Case) => terrainEn(ctx, c) === 'sol';
  const large = autour(ctx, milieu, 12, c => ctx.libre(c) && pas(c) < Infinity && ctx.casesDe({ forme: 'carre', taille: 1 }, c).length === 9 && departs.every(d => distance(d, c) >= 6));
  if (large[0]) actions.teleporter(boss.id, large[0]);
  actions.etat(boss.id, 'plante', 0);
  const ici = boss.case!, places = autour(ctx, ici, MAREE.rayon, c => sol(c) && pas(c) < Infinity && distance(c, ici) >= 3 && voisines(c).every(sol));
  for (const c of espacer(ctx.alea.melange(places), MAREE.flaques, MAREE.ecart)) {
    const cases = [c, ...voisines(c)].filter(k => distance(k, ici) > 1 && !contient(m.basses, k));
    m.basses.push(...cases);
    actions.poserCase(c, { aspect: 'case-basse', texte: 'Une case basse : la marée la noie chaque fois que l\'huître s\'ouvre.', tours: 0, cases });
  }
  for (const [cle, bon] of [['huit-bras', false], ['sans-renvoi', true], ['pieds-au-sec', true]] as const) defi(ctx, cle, bon);
  montrer(ctx);
}

// ---------------------------------------------------------------------------------------------------------------------
// Ouvert, fermé
// ---------------------------------------------------------------------------------------------------------------------

function aspirer(ctx: ContexteBoss): void {
  const { boss, actions } = ctx, ici = boss.case!, pas = marche(ctx, ici);
  const proches = artisans(ctx).filter(a => !aEtat(a, 'plante', 'enracine')).sort((a, b) => distance(a.case!, ici) - distance(b.case!, ici)).slice(0, parBrigade(ctx, ASPIRE.combien));
  for (const a of proches) {
    if (distance(a.case!, ici) <= 1) continue;
    actions.effet('vent-aspire', { de: a.case!, vers: [ici], texte: 'Sluuurp !' });
    actions.deplacer(a.id, meilleurChemin(ctx, a.id, ASPIRE.cases, c => -pas(c)));
  }
}
function prevenirDuClac(ctx: ContexteBoss): void {
  ctx.actions.annoncer({ id: 'clac', texte: 'Elle se referme à la prochaine manche : ne finis pas ton tour collé à elle.', cases: voisines(ctx.boss.case!).filter(c => terrainEn(ctx, c) === 'sol'), type: 'danger', dansTours: 1 });
}
function ouvrir(ctx: ContexteBoss): void {
  const m = memoire(ctx), { boss, actions } = ctx;
  m.ouverte = true;
  interet(ctx, boss.id, 1);
  actions.effet('cloche', { vers: [boss.case!], texte: 'Ding ! Ouvert' });
  if (annonceDue(ctx, 'maree')) {
    if (artisans(ctx).some(a => contient(m.basses, a.case))) defi(ctx, 'pieds-au-sec', false);
    actions.effet('maree-monte', { vers: m.basses });
    m.noyees = noyer(ctx, m.basses, { puissance: MAREE.puissance, raison: 'Surpris par la marée' });
  }
  aspirer(ctx);
}
function fermer(ctx: ContexteBoss): void {
  const m = memoire(ctx), { boss, actions } = ctx;
  m.ouverte = false;
  interet(ctx, boss.id, -0.5);
  actions.effet('porte-fermee', { vers: [boss.case!], texte: 'On ferme !' });
  if (m.noyees.length) { actions.effet('maree-descend', { vers: m.noyees }); assecher(ctx, m.noyees); m.noyees = []; }
  // Des bras sortent près des artisans, au sec, jamais collés à eux.
  const cibles = ctx.alea.melange(artisans(ctx));
  for (let i = 0; cibles.length && m.bras.length < Math.min(DEBOUT, EN_TOUT - m.coupes); i++) {
    const a = cibles[i % cibles.length]!, ou = ctx.alea.choix(autour(ctx, a.case!, 3, c => ctx.libre(c) && distance(c, a.case!) >= 2 && !contient(m.basses, c) && distance(c, boss.case!) > 1));
    const id = actions.invoquer(BRAS, ou ?? a.case!);
    if (!id) break;
    m.bras.push(id);
    actions.etat(id, 'plante', 0);
    interet(ctx, id, 1.4);
  }
}

/** Le huitième bras est tombé : la coquille bâille, pour de bon. La mer, elle, reste où elle est. */
function resterOuverte(ctx: ContexteBoss): void {
  const m = memoire(ctx), { boss, actions } = ctx;
  if (!m.coeur) defi(ctx, 'huit-bras', true);
  retirerAnnonce(ctx, 'maree');
  m.ouverte = true;
  interet(ctx, boss.id, 1);
  actions.phase(2);
  actions.effet('cloche', { vers: [boss.case!], texte: 'Plus un bras pour fermer !' });
}

function montrer(ctx: ContexteBoss): void {
  const m = memoire(ctx), { actions } = ctx, n = attente(ctx), tous = m.coupes >= EN_TOUT;
  actions.jauge({ id: 'bras', nom: 'Bras coupés', valeur: m.coupes, max: EN_TOUT, couleur: CUIVRE, texte: 'Au huitième, plus personne ne tient la porte : l\'huître reste ouverte' });
  actions.jauge({
    id: 'horaires', nom: m.ouverte ? 'Ouvert' : 'Fermé', valeur: m.ouverte ? CYCLE : CYCLE - n, max: CYCLE, couleur: NACRE,
    texte: tous ? 'Elle ne peut plus fermer' : m.ouverte ? 'Elle ferme à la prochaine manche' : n === 1 ? 'Elle ouvre à la prochaine manche, avec la marée' : 'Elle ouvre dans ' + n + ' manches'
  });
  actions.consigne(tous ? 'Elle ne peut plus fermer ! Frappe le cœur, puis finis ton tour à deux cases d\'elle.'
    : m.ouverte ? ctx.etat.manche <= 1 ? 'C\'est ouvert… mais elle ferme toujours juste quand tu arrives. Avance, sans te presser.' : 'Ouvert ! Frappe le cœur, puis finis ton tour à deux cases d\'elle : elle va claquer.'
      : n === 1 ? 'Coupe ses bras, et quitte les cases basses : la marée monte à la prochaine manche.' : 'Fermé : la coquille te renvoie tes coups. Coupe plutôt ses bras !');
}

// ---------------------------------------------------------------------------------------------------------------------
// Le module
// ---------------------------------------------------------------------------------------------------------------------

export const huitAHuitre: MecaniqueBoss = {
  id: 'huit-a-huitre',
  preparer,
  debutManche(ctx) {
    const m = memoire(ctx), { actions, etat } = ctx, clac = annonceDue(ctx, 'clac'), n = attente(ctx);
    if (clac) {
      actions.effet('porte-claque', { de: ctx.boss.case!, vers: clac.cases, texte: 'CLAC !' });
      frapperCases(ctx, clac.cases, CLAC, 'E', { raison: 'Pincé dans la porte' });
    }
    if (n === 0 && !m.ouverte) ouvrir(ctx);
    else if (n === 0 && etat.manche > 1) aspirer(ctx);
    else if (n > 0 && m.ouverte) fermer(ctx);
    if (n === 0) prevenirDuClac(ctx);
    if (n === 1) actions.annoncer({ id: 'maree', texte: 'La marée monte à la prochaine manche : ces cases seront noyées.', cases: m.basses, type: 'danger', dansTours: 1 });
    montrer(ctx);
  },
  // Fermée, elle dort : ses bras travaillent pour elle.
  jouer: ctx => !memoire(ctx).ouverte,
  // Seule la perte d'un bras se sent à travers la coquille.
  modifierDegats(ctx, { source, cible, valeur }) {
    const m = memoire(ctx);
    if (cible.id !== ctx.boss.id || source?.camp !== 'artisans') return valeur;
    return !m.ouverte ? { valeur: 0, raison: 'Fermé : la moitié te revient' } : m.coupes >= EN_TOUT ? { valeur: Math.round(valeur * A_NU), raison: 'Grande ouverte' } : valeur;
  },
  apresDegats(ctx, { source, cible, sort, valeur, avant }) {
    const m = memoire(ctx);
    if (cible.id !== ctx.boss.id || !source || source.camp !== 'artisans') return;
    if (valeur > 0) { m.coeur = true; return; }
    if (m.ouverte || !sort || avant <= 0) return;
    ctx.actions.effet('bouclier-renvoi', { de: cible.case ?? ctx.boss.case!, vers: source.case ? [source.case] : [], texte: 'C\'est fermé !' });
    if (source.genre === 'artisan') defi(ctx, 'sans-renvoi', false);
    ctx.actions.degats(source.id, Math.round(avant * RENVOI), 'E', { raison: 'Renvoyé par la coquille' });
  },
  apresChute(ctx, c) {
    const m = memoire(ctx);
    if (c.id === ctx.boss.id) { for (const id of m.bras) if (debout(ctx, id)) ctx.actions.retirer(id, 'Le bras retourne pointer ailleurs'); return; }
    if (!m.bras.includes(c.id)) return;
    m.bras = m.bras.filter(id => id !== c.id);
    m.coupes++;
    ctx.actions.degats(ctx.boss.id, pourcent(ctx.boss, COUPE), 'T', { raison: 'Un bras en moins' });
    if (!debout(ctx, ctx.boss.id)) return;
    if (m.coupes >= EN_TOUT) resterOuverte(ctx);
    montrer(ctx);
  }
};

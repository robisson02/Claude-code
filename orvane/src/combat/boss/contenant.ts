// Le Contenant (Les Friches-Cassées, « La Boîte dans la Boîte ») : un colosse de cartons emboîtés. Tout au fond, il y a un biscuit.
//
// Les sept couches. Ses Victuailles sont coupées en sept parts égales, une par couche, toujours dans le même ordre. Une couche arrête toujours le
// coup qui la déchire : on ne saute rien, et à chaque couche il rapetisse. La consigne dit comment ouvrir celle du moment et quelle est la suivante.
//   1 Carton : tout passe, la Flambée encore mieux.          2 Film : un sort lancé de loin est renvoyé ; au contact, tout passe.
//   3 Blister : les premiers coups glissent, puis il est fendu et tout passe.   4 Polystyrène : il avale les coups de près ; à 2 cases ou plus, tout passe.
//   5 Papier bulle : des bulles au sol. Marcher dessus les éclate : +1 CM, et la couche protège moins.
//   6 Sachet : chaque coup le fait s'envoler de 2 cases ; dos à un mur ou à quelqu'un, il est coincé et encaisse plus.   7 Étiquette : presque rien.
// Le Biscourt. L'étiquette déchirée, la boîte est vide et son biscuit s'enfuit : deux tours de course, il revient au pied de la boîte au troisième,
// et s'y remballe au quatrième (une étiquette de plus, et moins de souffle la fois d'après). On l'attrape au contact pour 2 CM, ou on le bat :
// la boîte se plie, toute la bande avec, et c'est gagné.
// Le colis. Aux manches 2, 5, 8…, un colis (deux à partir de 3 artisans) vise un artisan : à la manche suivante, il tombe sur ces cases.
// Touché, on est Enraciné un tour. Une boîte vide n'expédie plus rien.
//
// Fiches attendues : le boss « contenant » (2 phases, une Ouverture faible : la brigade joue avant que le Biscourt ne coure) et « petit-biscuit »
// (sans Rideau ni CM : ce module le fait courir).
// Défis (memoire.defis) : « biscuit-chaud » (attrapé avant son premier pas), « toutes-les-bulles », « film-muet » (aucun sort renvoyé).
import type { Case } from '../../types/commun';
import type { Combattant, ContexteBoss, InfosDegats, MecaniqueBoss } from '../types';
import {
  aEtat, annonceDue, arreter, artisans, autour, bonus, contient, debout, defi, dirVers, espacer, frapperCases, fuir, interet, ligne, marche, meilleurChemin,
  memoireDe, parBrigade, pourcent, redimensionner, retirerAnnonce
} from './outils';

const BISCUIT = 'petit-biscuit';
const [CARTON, FILM, BLISTER, POLY, BULLE, SACHET, ETIQUETTE] = [0, 1, 2, 3, 4, 5, 6];
const COUCHES = ['carton', 'film', 'blister', 'polystyrène', 'papier bulle', 'sachet', 'étiquette'] as const;
/** Ce qu'il perd de sa taille à chaque couche, en %. */
const RAPETISSE = 8;
/** Ce que les coups gagnent ou perdent, en % ; ce que coûte un sort renvoyé, en coups du boss. */
const EFFET = { flambee: 30, renvoi: 0.5, blister: -60, poly: -60, bulle: -6, coince: 30, etiquette: 25 };
/** Coups pour fendre le blister et bulles au sol, de 1 à 4 artisans ; cases que le sachet parcourt à chaque coup. */
const FENTES = [3, 4, 5, 6] as const, BULLES = { n: [6, 6, 8, 8] as const, rayon: 4 }, ENVOL = 2;
const COLIS = { premiere: 2, chaque: 3, n: [1, 1, 2, 2] as const, puissance: 1.3 };
/** Tours de course avant de revenir, et tour où il se remballe ; Pas à la première sortie, un de moins à chaque suivante. */
const COURSE = { fuit: 2, rentre: 4, pas: 5, pasMin: 2, cm: 2 };
const KRAFT = '#B98A56', PLASTIQUE = '#9FC4CC', DORE = '#E2A33B';

interface Memoire {
  /** La couche du dessus, de 0 (carton) à 6 (étiquette). */
  couche: number;
  fentes: number;
  bulles: { case: Case; objet: string }[];
  /** Pendant un sort : la couche vient de céder, un renvoi est déjà parti, le sachet va s'envoler. */
  cede: boolean;
  renvoye: boolean;
  envol: boolean;
  /** Le Biscourt dehors, et les tours qu'il a joués ; nombre de sorties depuis le début. */
  biscuit: { id: string; tours: number } | null;
  sorties: number;
  taille: number;
  fini: boolean;
}
const memoire = (ctx: ContexteBoss): Memoire => memoireDe<Memoire>(ctx, {
  couche: CARTON, fentes: 0, bulles: [], cede: false, renvoye: false, envol: false, biscuit: null, sorties: 0, taille: 1, fini: false
});
/** Les Victuailles auxquelles cette couche cède ; la dernière laisse la boîte debout, mais vide. */
const plancher = (ctx: ContexteBoss, couche: number): number => Math.max(1, Math.round(ctx.boss.victuaillesMax * (ETIQUETTE - couche) / COUCHES.length));
/** Tout ce qu'il a à perdre, boucliers compris. */
const tout = (c: Combattant): number => c.victuailles + c.boucliers.reduce((s, b) => s + b.restant, 0);
/** Un sort lancé pendant le tour de son lanceur : ni une nappe qui agit plus tard, ni un Brûlé. */
const lance = (ctx: ContexteBoss, i: InfosDegats): boolean => !!i.sort && !!i.source?.case && i.source.camp === 'artisans' && ctx.etat.frise[ctx.etat.indexActif] === i.source.id;
const deLoin = (ctx: ContexteBoss, i: InfosDegats): boolean => !!i.source?.case && ctx.distance(i.source.case, ctx.boss.case!) > 1;
/** Le sachet ne peut pas s'envoler dans cette direction. */
const coince = (ctx: ContexteBoss, dir: Case): boolean => {
  const { boss } = ctx;
  return aEtat(boss, 'enracine', 'plante') || !ctx.libre([boss.case![0] + dir[0], boss.case![1] + dir[1]]);
};

// ---------------------------------------------------------------------------------------------------------------------
// Ce que le joueur lit
// ---------------------------------------------------------------------------------------------------------------------

function regle(ctx: ContexteBoss): string {
  const m = memoire(ctx);
  switch (m.couche) {
    case CARTON: return 'Le carton : frappe, tout passe. La Flambée passe encore mieux.';
    case FILM: return 'Le film renvoie les sorts lancés de loin. Colle-toi à lui : au contact, tout passe.';
    case BLISTER: {
      const n = parBrigade(ctx, FENTES) - m.fentes;
      return n > 0 ? 'Le blister est dur : encore ' + n + (n > 1 ? ' coups' : ' coup') + ' pour le fendre. Commence par les petits.' : 'Le blister est fendu : sors tes gros sorts, tout passe.';
    }
    case POLY: return 'Le polystyrène avale les coups de près. Recule : à deux cases ou plus, tout passe.';
    case BULLE: return m.bulles.length ? 'Marche sur les bulles : pop, +1 CM ! Moins il en reste, plus tes coups portent.' : 'Plus une bulle : frappe, tout passe.';
    case SACHET: return 'Le sachet s\'envole de deux cases à chaque coup. Coince-le contre un mur : tes coups font 30 % de plus.';
    default: return 'L\'étiquette tient à peine. Garde 2 CM et quelques Pas : le Biscourt sort dès qu\'elle se déchire.';
  }
}
function montrer(ctx: ContexteBoss): void {
  const m = memoire(ctx), { actions, boss } = ctx, bas = plancher(ctx, m.couche), dehors = m.biscuit, suivante = COUCHES[m.couche + 1];
  if (m.fini) return;
  actions.consigne(dehors ? 'Attrape le Biscourt : 2 CM, juste à côté de lui. Trop rapide ? Attends-le au pied de sa boîte, il y revient toujours.' : regle(ctx));
  actions.jauge({
    id: 'couche', nom: 'Couche ' + (m.couche + 1) + ' sur 7 : ' + COUCHES[m.couche], valeur: Math.max(1, boss.victuailles - bas), max: dehors ? 0 : Math.max(pourcent(boss, 100 / COUCHES.length), boss.victuailles - bas),
    couleur: m.couche % 2 ? PLASTIQUE : KRAFT, texte: regle(ctx) + (suivante ? ' En dessous : ' + suivante + '.' : ' En dessous : quelqu\'un respire.')
  });
  actions.jauge({
    id: 'bulles', nom: 'Bulles', valeur: m.bulles.length, max: m.couche === BULLE && m.bulles.length && !dehors ? parBrigade(ctx, BULLES.n) : 0, couleur: PLASTIQUE,
    texte: 'Chaque bulle amortit tes coups de ' + -EFFET.bulle + ' %. Marche dessus : elle éclate, et te donne 1 CM.'
  });
  const reste = dehors ? COURSE.rentre - dehors.tours : 0;
  actions.jauge({
    id: 'course', nom: 'Le Biscourt se remballe', valeur: Math.max(1, reste), max: dehors ? COURSE.rentre : 0, couleur: DORE,
    texte: reste > 2 ? 'Il s\'enfuit encore, puis il reviendra au pied de sa boîte.' : reste > 1 ? 'À son prochain tour, il revient au pied de sa boîte.' : 'À son prochain tour, il rentre dans sa boîte et colle une étiquette neuve.'
  });
}

// ---------------------------------------------------------------------------------------------------------------------
// Les couches
// ---------------------------------------------------------------------------------------------------------------------

/** La couche du dessus cède. `vers` : la case de qui l'a déchirée, là où le Biscourt tombera. */
function dechirer(ctx: ContexteBoss, vers: Case): void {
  const m = memoire(ctx), { actions, boss } = ctx, partie = m.couche;
  if (partie === BULLE) for (const b of m.bulles.splice(0)) actions.retirerCase(b.objet);
  if (partie === ETIQUETTE) { sortir(ctx, vers); return; }
  m.couche++;
  m.fentes = 0;
  actions.effet('dechire-' + ['carton', 'film', 'blister', 'polystyrene', 'bulle', 'sachet'][partie], { vers: [boss.case!], texte: 'Crrrac ! Sous le ' + COUCHES[partie] + ' : ' + COUCHES[m.couche] + ' !' });
  redimensionner(ctx, boss.id, Math.round(m.taille * (100 - RAPETISSE * m.couche)) / 100);
  if (m.couche === BULLE) semerBulles(ctx);
}
function semerBulles(ctx: ContexteBoss): void {
  const m = memoire(ctx), n = parBrigade(ctx, BULLES.n), pas = marche(ctx, ctx.boss.case!);
  for (const c of espacer(ctx.alea.melange(autour(ctx, ctx.boss.case!, BULLES.rayon, k => ctx.libre(k) && pas(k) < 10)), n, 2)) {
    m.bulles.push({ case: c, objet: ctx.actions.poserCase(c, { aspect: 'sur-bulle', texte: 'Une bulle. Marche dessus : pop, et tu gagnes 1 CM.', tours: 0 }) });
  }
}

// ---------------------------------------------------------------------------------------------------------------------
// Le Biscourt
// ---------------------------------------------------------------------------------------------------------------------

function sortir(ctx: ContexteBoss, vers: Case): void {
  const m = memoire(ctx), { actions, boss } = ctx, places = autour(ctx, boss.case!, 2).sort((a, b) => ctx.distance(a, vers) - ctx.distance(b, vers));
  const id = actions.invoquer(BISCUIT, places[0] ?? boss.case!);
  retirerAnnonce(ctx, 'colis');
  // Plus une place dans la salle : personne ne sort, la boîte était vraiment vide.
  if (!id) { finir(ctx); return; }
  m.biscuit = { id, tours: 0 };
  m.sorties++;
  interet(ctx, id, 2);
  interet(ctx, boss.id, 0);
  if (ctx.etat.boss!.phase < 2) actions.phase(2);
  else actions.effet('biscuit-sort', { vers: [boss.case!], texte: 'Le Biscourt ressort, tout essoufflé !' });
}
function courir(ctx: ContexteBoss, c: Combattant): void {
  const m = memoire(ctx), { actions, boss } = ctx, b = m.biscuit!, pas = Math.max(COURSE.pasMin, COURSE.pas + 1 - m.sorties);
  b.tours++;
  if (b.tours >= COURSE.rentre && ctx.distance(c.case!, boss.case!) <= 1) { remballer(ctx); return; }
  if (!aEtat(c, 'enracine', 'etourdi')) {
    if (b.tours <= COURSE.fuit) fuir(ctx, c.id, artisans(ctx).map(a => a.case!), pas);
    else { const d = marche(ctx, boss.case!); actions.deplacer(c.id, meilleurChemin(ctx, c.id, 2 * COURSE.pas, k => -d(k))); }
  }
  arreter(ctx, c.id);
}
function remballer(ctx: ContexteBoss): void {
  const m = memoire(ctx), { actions, boss } = ctx, id = m.biscuit!.id;
  m.biscuit = null;
  actions.retirer(id, 'Il se remballe !');
  actions.soin(boss.id, pourcent(boss, 100 / COUCHES.length), 'Une étiquette toute neuve');
  interet(ctx, boss.id, 1);
}
/** Plus de biscuit : la boîte se plie, et la bande avec elle. */
function finir(ctx: ContexteBoss): void {
  const m = memoire(ctx), { actions, boss } = ctx;
  if (m.fini) return;
  m.fini = true;
  m.biscuit = null;
  for (const c of ctx.vivants('monstres')) {
    if (c.id === boss.id) continue;
    actions.degats(c.id, 1, 'T', { puissance: true, raison: 'Plié avec la boîte' });
    actions.retirer(c.id, 'Il se plie tout seul');
  }
  actions.effet('boite-pliee', { vers: [boss.case!], texte: 'La boîte est vide. Elle se plie.' });
  actions.degats(boss.id, 1, 'T', { puissance: true, raison: 'Emballage vide' });
}
const aPortee = (ctx: ContexteBoss, a: Combattant): boolean => {
  const b = debout(ctx, memoire(ctx).biscuit?.id);
  return !!b?.case && !!a.case && ctx.distance(a.case, b.case) <= 1;
};

// ---------------------------------------------------------------------------------------------------------------------
// Le module
// ---------------------------------------------------------------------------------------------------------------------

export const contenant: MecaniqueBoss = {
  id: 'contenant',
  preparer(ctx) {
    memoire(ctx).taille = ctx.boss.taille;
    defi(ctx, 'biscuit-chaud', false);
    defi(ctx, 'toutes-les-bulles', false);
    defi(ctx, 'film-muet', true);
    montrer(ctx);
  },
  debutManche(ctx) {
    const { actions, etat, boss } = ctx, due = annonceDue(ctx, 'colis');
    if (due) {
      actions.effet('colis-tombe', { de: boss.case!, vers: due.cases, texte: 'Emballé, c\'est pesé !' });
      for (const c of frapperCases(ctx, due.cases, COLIS.puissance, 'T', { raison: 'Emballé' })) if (c.vivant) actions.etat(c.id, 'enracine', 1);
    }
    if (!memoire(ctx).biscuit && etat.manche >= COLIS.premiere && (etat.manche - COLIS.premiere) % COLIS.chaque === 0) {
      const cases: Case[] = [];
      for (const a of ctx.alea.melange(artisans(ctx)).slice(0, parBrigade(ctx, COLIS.n))) {
        for (const c of ctx.casesDe({ forme: 'croix', taille: 1 }, a.case!)) if (!contient(cases, c)) cases.push(c);
      }
      if (cases.length) actions.annoncer({ id: 'colis', type: 'danger', cases, dansTours: 1, texte: 'Un colis tombe ici à la prochaine manche. Quitte ces cases, ou tu finis emballé : Enraciné un tour.' });
    }
    montrer(ctx);
  },
  debutTour(ctx, c) {
    const m = memoire(ctx);
    m.cede = m.renvoye = m.envol = false;
    if (c.id === m.biscuit?.id) { courir(ctx, c); montrer(ctx); }
  },
  /** Une boîte vide ne fait rien. */
  jouer: ctx => !!memoire(ctx).biscuit,
  modifierDegats(ctx, infos) {
    const m = memoire(ctx), { cible, valeur, sort, element, source } = infos, { boss } = ctx;
    // La boîte se plie : ce coup-là emporte tout, quoi qu'on porte.
    if (m.fini) return cible.camp === 'monstres' ? tout(cible) : valeur;
    if (cible.id !== boss.id) return valeur;
    if (m.biscuit) return { valeur: 0, raison: 'La boîte est vide' };
    if (m.cede && sort) return { valeur: 0, raison: 'La couche a arrêté le coup' };
    let pct = 0, raison = '';
    if (sort) switch (m.couche) {
      case CARTON: if (element === 'F') { pct = EFFET.flambee; raison = 'Le carton brûle bien'; } break;
      case FILM: if (deLoin(ctx, infos) && lance(ctx, infos)) return { valeur: 0, raison: 'Renvoyé par le film' }; break;
      case BLISTER: if (m.fentes < parBrigade(ctx, FENTES)) { pct = EFFET.blister; raison = 'Ça glisse sur le blister'; } break;
      case POLY: if (source?.case && !deLoin(ctx, infos)) { pct = EFFET.poly; raison = 'Avalé par le polystyrène'; } break;
      case BULLE: if (m.bulles.length) { pct = EFFET.bulle * m.bulles.length; raison = 'Amorti par les bulles'; } break;
      case SACHET: if (source?.case && coince(ctx, dirVers(source.case, boss.case!))) { pct = EFFET.coince; raison = 'Coincé'; } break;
      default: pct = EFFET.etiquette; raison = 'Elle se décolle';
    }
    // Une couche arrête le coup qui la déchire.
    const v = Math.min(Math.floor(valeur * (100 + pct) / 100), Math.max(0, tout(boss) - plancher(ctx, m.couche)));
    return raison ? { valeur: v, raison } : v;
  },
  apresDegats(ctx, infos) {
    const m = memoire(ctx), { cible, source, sort, avant, perdu } = infos, { boss, actions } = ctx;
    if (cible.id !== boss.id || m.fini || m.biscuit || !boss.vivant) return;
    if (m.couche === FILM && !m.cede && avant > 0 && lance(ctx, infos) && deLoin(ctx, infos)) {
      defi(ctx, 'film-muet', false);
      if (m.renvoye) return;
      m.renvoye = true;
      actions.effet('renvoi-film', { de: boss.case!, vers: [source!.case!], texte: 'Retour à l\'envoyeur !' });
      actions.degats(source!.id, EFFET.renvoi, infos.element === 'N' ? 'T' : infos.element, { puissance: true, raison: 'Renvoyé par le film' });
      return;
    }
    if (perdu <= 0) return;
    if (boss.victuailles <= plancher(ctx, m.couche)) {
      m.cede = !!sort;
      m.envol = false;
      dechirer(ctx, source?.case ?? boss.case!);
    } else if (sort && source?.camp === 'artisans') {
      if (m.couche === BLISTER && ++m.fentes === parBrigade(ctx, FENTES)) actions.effet('blister-fendu', { vers: [boss.case!], texte: 'Crac ! Le blister est fendu !' });
      if (m.couche === SACHET) m.envol = true;
    }
    montrer(ctx);
  },
  apresSort(ctx, { lanceur, depuis }) {
    const m = memoire(ctx), { boss, actions } = ctx, envol = m.envol;
    m.cede = m.renvoye = m.envol = false;
    if (!envol || lanceur.camp !== 'artisans' || !boss.case) return;
    const dir = dirVers(depuis, boss.case);
    if (coince(ctx, dir)) return;
    actions.effet('sachet-vole', { de: boss.case, texte: 'Le sachet s\'envole !' });
    actions.deplacer(boss.id, ligne(ctx, boss.case, dir, ENVOL));
  },
  apresDeplacement(ctx, c, chemin) {
    const m = memoire(ctx), { actions } = ctx;
    if (c.camp !== 'artisans' || !m.bulles.length) return;
    const faites = m.bulles.filter(b => contient(chemin, b.case));
    if (!faites.length) return;
    m.bulles = m.bulles.filter(b => !faites.includes(b));
    for (const b of faites) actions.retirerCase(b.objet);
    bonus(ctx, c.id, 'cm', faites.length, 1);
    actions.effet('bulle-pop', { vers: faites.map(b => b.case), texte: m.bulles.length ? 'Pop !' : 'Pop ! Plus une seule bulle !' });
    if (!m.bulles.length) defi(ctx, 'toutes-les-bulles', true);
    montrer(ctx);
  },
  avantChute(ctx, c) { return c.id === ctx.boss.id && !memoire(ctx).fini ? 'annuler' : undefined; },
  apresChute(ctx, c) { if (c.id === memoire(ctx).biscuit?.id) finir(ctx); },
  actionsJoueur(ctx, artisan) {
    if (!memoire(ctx).biscuit) return [];
    const pres = aPortee(ctx, artisan);
    return [{ id: 'attraper', nom: 'Attraper le Biscourt', cm: COURSE.cm, disponible: pres, texte: 'Tu refermes la main sur lui, tout doucement. Le combat est gagné.', ...(pres ? {} : { raison: 'Mets-toi juste à côté du Biscourt' }) }];
  },
  agir(ctx, artisan) {
    const m = memoire(ctx), b = m.biscuit;
    if (!b || !aPortee(ctx, artisan)) return { ok: false, raison: 'Mets-toi juste à côté du Biscourt' };
    if (!b.tours) defi(ctx, 'biscuit-chaud', true);
    m.biscuit = null;
    ctx.actions.retirer(b.id, 'Attrapé ! Il est encore tiède.');
    finir(ctx);
    return { ok: true, evenements: [] };
  },
  conseilIA: (ctx, artisan) => (aPortee(ctx, artisan) ? 'attraper' : null)
};

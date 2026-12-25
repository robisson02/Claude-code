// Le Rat-Co (Massif-Centrale, « Les Rat-yons ») : un roi des rats sur son trône à roulettes, les joues gonflées de Blé volé.
//
// Prix cassé. Au début de chacun de ses tours, il perd 3 % de ses Victuailles et appelle des Rats-bais : un pour un ou deux artisans, deux pour
// une brigade de trois ou quatre ; deux dès qu'il est descendu de son trône, sauf devant un artisan seul.
// Les sacs de Blé. Il commence avec trois sacs dans les joues. Un Rat-bais qui touche un artisan lui en prend un, recule de trois cases, et file au
// roi à son tour suivant. Rattrapé en route, il rend le sac, et l'artisan y gagne 2 CM. À chaque tour, le roi grignote : il
// reprend 1 % de ses Victuailles par sac.
// La claque. De côté, on frappe une joue : il recrache tous les sacs d'un coup. Chaque sac rend la claque 10 % plus forte, et le roi, qui tousse,
// perd 2 CM à son tour suivant.
// La Rat-fle. Cinq Rats-bais debout au début d'une manche : elle est annoncée, et le roi n'appelle plus personne. S'ils sont encore cinq à la manche
// suivante, ils piétinent tout le monde, prennent deux sacs à chacun, soignent leur roi et rentrent chez eux. À quatre ou moins, elle est annulée.
// Le trône. Jusqu'à la moitié de ses Victuailles, il y reste assis et ne marche pas. Ensuite il se remplit les joues de trois sacs, il
// descend, et il court.
//
// Fiches attendues : le boss « rat-co » (2 phases, des Pas pour la seconde) et « rat-bais » (rapide, un seul sort, au contact).
// Défis (memoire.defis) : « jamais-trois » (jamais trois Rats-bais debout à la fois), « sans-rafle » (aucune Rat-fle subie), « joues-vides » (plus
// un sac dans ses joues au dernier coup).
import { type Case, ELEMENTS } from '../../types/commun';
import { distance } from '../base';
import type { Combattant, ContexteBoss, MecaniqueBoss } from '../types';
import { aEtat, annonceDue, approcher, arreter, artisans, autour, blesseEn, bonus, cote, debout, defi, interet, memoireDe, parBrigade, part, pourcent, redimensionner } from './outils';

const RAT = 'rat-bais';
/** % de ses Victuailles perdus à chaque appel, et rats appelés sur le trône (de 1 à 4 artisans), puis en bas. */
const PRIX = { perte: 3, rats: [1, 1, 2, 2] as const, enBas: [1, 2, 2, 2] as const };
/** Sacs que tiennent ses joues, sacs au départ et en descendant du trône, % de Victuailles repris par sac et par tour, Blé d'un sac (en % de la part
 *  de chaque artisan). */
const JOUES = { max: 8, reserve: 3, grignote: 1, ble: 6 };
/** Ce que chaque sac ajoute à la claque, en %, et les CM perdus à tousser. */
const CLAQUE = { parSac: 10, cm: 2 };
/** Rats qu'il faut, dégâts (en coups du roi), sacs pris à chacun, % de Victuailles rendus au roi par rat. */
const RAFLE = { rats: 5, puissance: 1.5, sacs: 2, soin: 5 };
/** CM rendus à l'artisan qui fait tomber un rat chargé. */
const POURBOIRE = 2;
/** Cases que fait un rat juste après son vol. */
const RECUL = 3;
/** Taille d'un rat, sans et avec un sac sur l'épaule. */
const TAILLE = { vide: 0.6, charge: 0.8 };
const BLE = '#C8A23C', LIE = '#7A2E26';

interface Memoire {
  /** Rats chargés : id du rat → artisan volé. */
  porteurs: Record<string, string>;
  /** Le rat qui vient de voler et n'a pas encore reculé. */
  voleur: string | null;
  /** Les sacs dans les joues : à qui était chacun ('' : au pays, d'avant le combat). */
  joues: string[];
  /** Valeur d'un sac, en Blé. */
  sac: number;
  /** Lu par l'Addition : ce que chaque artisan perd si le Blé reste dans les joues. */
  bleVole: Record<string, number>;
}
const memoire = (ctx: ContexteBoss): Memoire => memoireDe<Memoire>(ctx, { porteurs: {}, voleur: null, joues: [], sac: 1, bleVole: {} });
const rats = (ctx: ContexteBoss): Combattant[] => ctx.vivants('monstres').filter(c => c.monstre === RAT);
const pluriel = (n: number, un: string, des: string): string => n + ' ' + (n > 1 ? des : un);

// ---------------------------------------------------------------------------------------------------------------------
// Ce qu'on montre
// ---------------------------------------------------------------------------------------------------------------------

function consigne(ctx: ContexteBoss, n: number): string {
  const m = memoire(ctx), trop = n - RAFLE.rats + 1;
  if (ctx.etat.boss!.annonces.some(a => a.id === 'rat-fle')) {
    return trop > 0 ? 'Rat-fle à la prochaine manche ! Fais tomber ' + pluriel(trop, 'Rat-bais', 'Rats-bais') + ' tout de suite pour l\'annuler.'
      : 'Ils ne sont plus assez : la Rat-fle est annulée. Retourne au roi !';
  }
  if (m.joues.length) return pluriel(m.joues.length, 'sac', 'sacs') + ' de Blé dans ses joues : frappe-le de côté, et il recrache tout.';
  if (Object.keys(m.porteurs).length) return 'Un Rat-bais s\'enfuit avec ton Blé : fais-le tomber avant qu\'il arrive au roi, et tu y gagnes ' + POURBOIRE + ' CM.';
  return 'Frappe le roi, mais ne laisse jamais ' + RAFLE.rats + ' Rats-bais debout : ils feraient une Rat-fle.';
}
/** Remet à jour jauges, consigne, défis, Blé volé et ce que visent les alliés de l'ordinateur. */
function montrer(ctx: ContexteBoss): void {
  const m = memoire(ctx), { actions } = ctx, R = rats(ctx), sacs = m.joues.length;
  m.bleVole = {};
  for (const id of m.joues) if (id) m.bleVole[id] = (m.bleVole[id] ?? 0) + m.sac;
  if (R.length >= 3) defi(ctx, 'jamais-trois', false);
  defi(ctx, 'joues-vides', !sacs);
  for (const r of R) interet(ctx, r.id, R.length >= RAFLE.rats - 1 ? 2 : m.porteurs[r.id] ? 0.3 : 0);
  actions.jauge({
    id: 'rats', nom: 'Rats-bais debout', valeur: Math.min(R.length, RAFLE.rats), max: RAFLE.rats, couleur: LIE,
    texte: 'À ' + RAFLE.rats + ' au début d\'une manche, ils préparent une Rat-fle pour la suivante. Repasse à ' + (RAFLE.rats - 1) + ' ou moins, et elle est annulée.'
  });
  actions.jauge({
    id: 'joues', nom: 'Blé dans ses joues', valeur: sacs, max: JOUES.max, couleur: BLE,
    texte: sacs ? 'Il reprend ' + JOUES.grignote * sacs + ' % de Victuailles à chaque tour. Frappe-le de côté : +' + CLAQUE.parSac * sacs + ' % de dégâts, et il recrache tout.'
      : 'Vides. Chaque sac qu\'un Rat-bais lui rapporte le soigne un peu à chaque tour.'
  });
  actions.consigne(consigne(ctx, R.length));
}

// ---------------------------------------------------------------------------------------------------------------------
// Les rats et les sacs
// ---------------------------------------------------------------------------------------------------------------------

/** Il casse ses prix : il y laisse des Victuailles, et des Rats-bais accourent à ses pieds. */
function casserLesPrix(ctx: ContexteBoss): void {
  const { actions, boss, etat } = ctx;
  if (etat.boss!.annonces.some(a => a.id === 'rat-fle')) return;
  actions.effet('prix-casse', { vers: [boss.case!], texte: 'Prix cassé !' });
  if (boss.victuailles > 2 * pourcent(boss, PRIX.perte)) actions.degats(boss.id, 1, 'C');
  const n = parBrigade(ctx, etat.boss!.phase >= 2 ? PRIX.enBas : PRIX.rats);
  for (const c of autour(ctx, boss.case!, 3).slice(0, n)) actions.invoquer(RAT, c);
}
function mettreEnJoue(ctx: ContexteBoss, artisan: string): void {
  const m = memoire(ctx);
  if (m.joues.length < JOUES.max) m.joues.push(artisan);
}
/** Un rat chargé ne pense qu'à rentrer ; collé au roi, il lui donne son sac. */
function rapporter(ctx: ContexteBoss, rat: Combattant): void {
  const m = memoire(ctx), { actions, boss } = ctx, de = m.porteurs[rat.id]!;
  if (!aEtat(rat, 'enracine', 'etourdi') && distance(rat.case!, boss.case!) > 1) approcher(ctx, rat.id, boss.case!, rat.pas);
  arreter(ctx, rat.id);
  if (!debout(ctx, rat.id) || aEtat(rat, 'etourdi') || distance(rat.case!, boss.case!) > 1) return;
  delete m.porteurs[rat.id];
  actions.effet('sac-en-joue', { de: rat.case!, vers: [boss.case!], texte: 'Miam ! Un sac dans la joue !' });
  mettreEnJoue(ctx, de);
  redimensionner(ctx, rat.id, TAILLE.vide);
}
function ratFle(ctx: ContexteBoss): void {
  const m = memoire(ctx), { actions, boss } = ctx, R = rats(ctx), A = artisans(ctx);
  defi(ctx, 'sans-rafle', false);
  actions.effet('rat-fle', { de: boss.case!, vers: A.map(a => a.case!), texte: 'RAT-FLE !' });
  for (const de of Object.values(m.porteurs)) mettreEnJoue(ctx, de);
  m.porteurs = {};
  for (let i = 0; i < RAFLE.sacs; i++) for (const a of A) mettreEnJoue(ctx, a.id);
  for (const r of R) actions.retirer(r.id, 'Il rentre avec son butin');
  actions.soin(boss.id, pourcent(boss, RAFLE.soin * R.length), 'Le butin est pour le roi');
  for (const a of A) actions.degats(a.id, RAFLE.puissance, 'C', { puissance: true, raison: 'Rat-fle' });
}

// ---------------------------------------------------------------------------------------------------------------------
// La claque
// ---------------------------------------------------------------------------------------------------------------------

/** Ce sort d'artisan arrive-t-il sur une joue pleine ? `ou` : la case du roi, même s'il vient de tomber. */
const enJoue = (ctx: ContexteBoss, source: Combattant | null, sort: unknown, ou: Case | null): boolean =>
  !!sort && source?.camp === 'artisans' && !!source.case && !!ou && memoire(ctx).joues.length > 0 && cote(source.case, { ...ctx.boss, case: ou }) === 'flanc';

function recracher(ctx: ContexteBoss, ou: Case): void {
  const m = memoire(ctx), { actions, boss } = ctx, n = m.joues.length;
  m.joues = [];
  actions.effet('recrache', { de: ou, vers: artisans(ctx).map(a => a.case!), texte: 'Pfouah ! ' + pluriel(n, 'sac', 'sacs') + ' de Blé !' });
  if (boss.vivant) actions.retrait(boss.id, 'cm', CLAQUE.cm);
}

export const ratCo: MecaniqueBoss = {
  id: 'rat-co',
  preparer(ctx) {
    const m = memoire(ctx), n = artisans(ctx).length || 1;
    for (let i = 0; i < JOUES.reserve; i++) mettreEnJoue(ctx, '');
    m.sac = Math.max(1, Math.round(Number(ctx.boss.interne.ble ?? 0) * JOUES.ble / 100 / n));
    defi(ctx, 'jamais-trois', true);
    defi(ctx, 'sans-rafle', true);
    montrer(ctx);
  },
  debutManche(ctx) {
    const { actions, boss } = ctx;
    if (annonceDue(ctx, 'rat-fle')) {
      if (rats(ctx).length >= RAFLE.rats) ratFle(ctx);
      else actions.effet('rat-fle-ratee', { vers: [boss.case!], texte: 'Pas assez de rats : Rat-fle annulée !' });
    } else if (rats(ctx).length >= RAFLE.rats) {
      actions.annoncer({ id: 'rat-fle', type: 'info', cases: [], dansTours: 1, texte: 'Rat-fle à la prochaine manche, s\'il reste ' + RAFLE.rats + ' Rats-bais debout. Fais-en tomber !' });
    }
    montrer(ctx);
  },
  debutTour(ctx, c) {
    const m = memoire(ctx), { boss, actions } = ctx;
    if (c.id === boss.id) {
      if (m.joues.length) actions.soin(boss.id, pourcent(boss, JOUES.grignote * m.joues.length), 'Il grignote ton Blé');
      casserLesPrix(ctx);
      if (ctx.etat.boss!.phase < 2) arreter(ctx, boss.id);
    } else if (m.porteurs[c.id]) rapporter(ctx, c);
    else return;
    montrer(ctx);
  },
  modifierDegats(ctx, { cible, source, sort, valeur, ecrasement }) {
    if (cible.id !== ctx.boss.id) return valeur;
    if (!sort && !ecrasement && source?.id === cible.id) return { valeur: pourcent(cible, PRIX.perte), raison: 'Prix cassé' };
    if (!enJoue(ctx, source, sort, cible.case)) return valeur;
    return { valeur: valeur * (100 + CLAQUE.parSac * memoire(ctx).joues.length) / 100, raison: 'En pleine joue' };
  },
  // Plus il a de sacs, plus une claque sur la joue vaut le détour : c'est eux qui le soignent.
  attraits(ctx, _, sort) {
    const n = memoire(ctx).joues.length, ou = ctx.boss.case;
    return n && ou && ELEMENTS.some(e => blesseEn(sort, e)) ? [{ case: ou, valeur: 0.4 * n, depuis: c => cote(c, ctx.boss) === 'flanc' }] : [];
  },
  apresDegats(ctx, { source, cible, sort, valeur, ou }) {
    const m = memoire(ctx), { boss, etat, actions } = ctx;
    if (cible.id === boss.id) {
      if (valeur > 0 && ou && enJoue(ctx, source, sort, ou)) { recracher(ctx, ou); montrer(ctx); }
      if (boss.vivant && part(boss) <= 0.5 && etat.boss!.phase < 2) {
        actions.effet('trone-casse', { vers: [boss.case!], texte: 'Le trône a perdu une roulette !' });
        actions.phase(2);
        for (let i = 0; i < JOUES.reserve; i++) mettreEnJoue(ctx, '');
        montrer(ctx);
      }
    } else if (sort && valeur > 0 && source?.monstre === RAT && source.vivant && cible.genre === 'artisan' && !m.porteurs[source.id]) {
      m.porteurs[source.id] = cible.id;
      m.voleur = source.id;
      actions.effet('sac-vole', { de: ou ?? source.case!, vers: [source.case!], texte: 'Un sac de Blé volé !' });
      redimensionner(ctx, source.id, TAILLE.charge);
      montrer(ctx);
    }
  },
  apresSort(ctx, { lanceur }) {
    const m = memoire(ctx);
    if (m.voleur !== lanceur.id) return;
    m.voleur = null;
    if (debout(ctx, lanceur.id) && !aEtat(lanceur, 'enracine')) approcher(ctx, lanceur.id, ctx.boss.case!, RECUL);
    arreter(ctx, lanceur.id);
  },
  apresChute(ctx, c, par, ou) {
    const m = memoire(ctx), { actions, boss } = ctx;
    if (c.id === boss.id) {
      m.porteurs = {};
      for (const r of rats(ctx)) actions.retirer(r.id, 'Plus de roi, plus de rats');
    } else if (c.monstre === RAT) {
      const heros = debout(ctx, par);
      if (m.porteurs[c.id]) {
        actions.effet('sac-rendu', { ...(ou ? { vers: [ou] } : {}), texte: 'Sac de Blé rendu !' });
        if (heros?.genre === 'artisan') bonus(ctx, heros.id, 'cm', POURBOIRE, 1);
      }
      delete m.porteurs[c.id];
    } else return;
    montrer(ctx);
  }
};

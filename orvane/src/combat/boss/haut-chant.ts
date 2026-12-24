// Le Haut-Chant (Mont-Saint-Miche, « Le Clocher des Réclames ») : un clocher vivant. À la place des cloches, il a trois haut-parleurs, et un tube.
//
// Le tube. Annoncé aux manches paires, chanté au début de la suivante (3, 5, 7…). Chaque artisan qui l'entend fait malgré lui 2 pas (3 en phase 2)
// vers le haut-parleur le plus proche ; s'il finit à côté, il le prend en pleine figure. Se boucher les oreilles (1 CM) évite tout, jusqu'à ce
// tube-là ; rester loin, ou Enraciné, aussi.
// Les haut-parleurs. On les casse, ou on les retourne vers lui (2 CM, juste à côté ; un sort Soufflé le fait de loin, et ne les casse jamais). Un
// haut-parleur retourné n'attire plus personne : au tube suivant, c'est le clocher qui s'entend. Larsen : il y laisse des Victuailles, il marche
// vers sa propre réclame, et le haut-parleur grille. Plus un seul debout : il est aphone deux manches (plus que son premier sort, et il encaisse
// 30 % de plus), puis il en revisse trois. Il revisse aussi ceux qui manquent en passant en phase 2.
// La marée de levain. Toutes les 4 manches (4, 8, 12…), annoncée la manche d'avant, elle noie pour une manche les cases basses, autour des
// haut-parleurs : là où le tube a envoyé tout le monde.
//
// Fiches attendues : le boss « haut-chant » (2 phases ; son premier sort est de près, c'est le seul qui lui reste, aphone) et « cornet-a-reclame ».
// Défis (memoire.defis) : « trois-cornets » (trois haut-parleurs perdus dans la même manche), « sans-boucher » (jamais les oreilles bouchées),
// « au-sec » (aucun artisan noyé par la marée).
import type { Case } from '../../types/commun';
import { copieCase, distance, meme } from '../base';
import type { Combattant, ContexteBoss, MecaniqueBoss } from '../types';
import {
  aEtat, annonceDue, approcher, artisans, assecher, autour, blesseEn, contient, debout, defi, espacer, horsJeu, interet, marche, memoireDe, milieu, noyer, part, pourcent, regarder, retirerAnnonce, terrainEn,
  voisines
} from './outils';

const CORNET = 'cornet-a-reclame', NOMBRE = 3;
/** Le tube : une manche sur deux ; pas forcés par phase ; le coup de qui finit à côté d'un haut-parleur ; ce que coûte la mie de pain. */
const TUBE = { chaque: 2, pas: [2, 3] as const, puissance: 1.8, cm: 1 };
/** Retourner un haut-parleur ; ce que chaque larsen coûte au clocher, en % de ses Victuailles, et ses pas vers sa réclame. */
const LARSEN = { cm: 2, pct: 5, pas: 2 };
/** Manches sans voix (celle où il la perd comprise), et dégâts en plus, en %. */
const APHONE = { manches: 2, plus: 30 };
const MAREE = { chaque: 4, rayon: 2, puissance: 1.4 };
const CUIVRE = '#C58A3F', LEVAIN = '#E9DCC0', ROUGE = '#C4472F';

interface Cornet { id: string; place: number; tourne: boolean }
interface Memoire {
  /** Où sont vissés les haut-parleurs, et les cases basses autour de chacun. */
  places: Case[];
  basses: Case[];
  noyees: Case[];
  cornets: Cornet[];
  /** Ceux qui se sont bouché les oreilles en attendant le tube. */
  bouches: string[];
  /** Manche où il retrouve sa voix ; 0 : il chante. */
  retour: number;
  /** Haut-parleurs perdus pendant la manche `quand`. */
  perdus: number;
  quand: number;
}
const memoire = (ctx: ContexteBoss): Memoire => memoireDe<Memoire>(ctx, { places: [], basses: [], noyees: [], cornets: [], bouches: [], retour: 0, perdus: 0, quand: 0 });
const pasForces = (ctx: ContexteBoss): number => TUBE.pas[ctx.etat.boss!.phase >= 2 ? 1 : 0];
const annonce = (ctx: ContexteBoss, id: string): boolean => ctx.etat.boss!.annonces.some(a => a.id === id);
/** Les haut-parleurs debout qui braillent encore vers la salle. */
const bruyants = (ctx: ContexteBoss): Combattant[] => memoire(ctx).cornets.filter(k => !k.tourne).map(k => debout(ctx, k.id)).filter((c): c is Combattant => !!c?.case);

// ---------------------------------------------------------------------------------------------------------------------
// Les haut-parleurs
// ---------------------------------------------------------------------------------------------------------------------

/** Visse ceux qui manquent, chacun à sa place. */
function visser(ctx: ContexteBoss): void {
  const m = memoire(ctx), { actions } = ctx;
  m.places.forEach((c, place) => {
    if (m.cornets.some(k => k.place === place)) return;
    const id = actions.invoquer(CORNET, c);
    if (!id) return;
    m.cornets.push({ id, place, tourne: false });
    actions.etat(id, 'plante', 0);
    horsJeu(ctx, id);
    interet(ctx, id, 1);
  });
}
function retourner(ctx: ContexteBoss, k: Cornet): void {
  const c = debout(ctx, k.id);
  if (!c || k.tourne) return;
  k.tourne = true;
  regarder(ctx, k.id, ctx.boss.case!);
  // Le larsen s'en chargera : l'ordinateur ne le frappe plus.
  interet(ctx, k.id, -0.5);
  ctx.actions.effet('vent-retourne', { vers: [c.case!], texte: 'Tourné vers le clocher !' });
  annoncerLeTube(ctx);
  montrer(ctx);
}
/** Il ne reste plus rien pour chanter. */
function perdre(ctx: ContexteBoss, id: string): void {
  const m = memoire(ctx), { boss, actions, etat } = ctx, avant = m.cornets.length;
  m.cornets = m.cornets.filter(k => k.id !== id);
  if (m.cornets.length === avant) return;
  if (m.quand !== etat.manche) Object.assign(m, { quand: etat.manche, perdus: 0 });
  if (++m.perdus >= NOMBRE) defi(ctx, 'trois-cornets', true);
  if (!m.cornets.length && boss.vivant) {
    m.retour = etat.manche + APHONE.manches;
    actions.effet('panne-de-voix', { vers: [boss.case!], texte: 'Aphone ! Plus un son ne sort.' });
    actions.etat(boss.id, 'silence', 0);
  }
  annoncerLeTube(ctx);
  montrer(ctx);
}

// ---------------------------------------------------------------------------------------------------------------------
// Le tube
// ---------------------------------------------------------------------------------------------------------------------

/** D'ici, le tube peut-il amener contre un haut-parleur ? */
const zoneDuTube = (ctx: ContexteBoss): Case[] => {
  const out: Case[] = [], loin = pasForces(ctx) + 1;
  for (const c of bruyants(ctx)) {
    const pas = marche(ctx, c.case!);
    for (const k of autour(ctx, c.case!, loin, x => !meme(x, c.case) && pas(x) <= loin)) if (!contient(out, k)) out.push(k);
  }
  return out;
};
/** L'annonce suit les haut-parleurs : on en casse ou on en retourne un, et sa zone s'éteint. */
function annoncerLeTube(ctx: ContexteBoss, nouveau = false): void {
  if (!nouveau && !annonce(ctx, 'tube')) return;
  if (!memoire(ctx).cornets.length) { retirerAnnonce(ctx, 'tube'); return; }
  ctx.actions.annoncer({
    id: 'tube', type: 'cible', cases: zoneDuTube(ctx), dansTours: 1,
    texte: 'Il va chanter ! À la prochaine manche, le tube te fait marcher vers un haut-parleur. Sors de ces cases, ou bouche-toi les oreilles.'
  });
}
function chanter(ctx: ContexteBoss): void {
  const m = memoire(ctx), { boss, actions } = ctx, bouches = m.bouches.splice(0), forts = bruyants(ctx), retournes = m.cornets.filter(k => k.tourne).map(k => k.id);
  actions.effet('hurle-le-tube', { de: boss.case!, vers: forts.map(c => c.case!), texte: 'TOUT EST BEAU, TOUT EST PROMO !' });
  for (const a of artisans(ctx)) {
    if (!forts.length || bouches.includes(a.id)) continue;
    const pas = marche(ctx, a.case!), but = forts.map(c => c.case!).sort((x, y) => pas(x) - pas(y))[0]!;
    if (pas(but) === Infinity) continue;
    if (distance(a.case!, but) > 1 && !aEtat(a, 'plante', 'enracine')) approcher(ctx, a.id, but, pasForces(ctx));
    if (a.case && forts.some(c => distance(c.case!, a.case!) <= 1)) actions.degats(a.id, TUBE.puissance, 'S', { puissance: true, raison: 'Le tube en pleine figure' });
  }
  // Chacun son tour : le clocher s'écoute chanter.
  for (const id of retournes) {
    const c = debout(ctx, id);
    if (!c?.case || !boss.vivant) continue;
    const ou = copieCase(c.case);
    actions.effet('hurle-larsen', { de: ou, vers: [boss.case!], texte: 'Larsen !' });
    actions.degats(boss.id, pourcent(boss, LARSEN.pct), 'C', { raison: 'Il s\'entend chanter' });
    if (!boss.vivant) return;
    if (!aEtat(boss, 'enracine') && distance(boss.case!, ou) > 1) approcher(ctx, boss.id, ou, LARSEN.pas);
    actions.retirer(id, 'Le haut-parleur a grillé');
    perdre(ctx, id);
  }
}

// ---------------------------------------------------------------------------------------------------------------------
// La marée de levain
// ---------------------------------------------------------------------------------------------------------------------

function monter(ctx: ContexteBoss): void {
  const m = memoire(ctx), { actions } = ctx, ou = artisans(ctx).map(a => copieCase(a.case!));
  actions.effet('maree-monte', { vers: m.basses, texte: 'La marée !' });
  m.noyees = noyer(ctx, m.basses, { puissance: MAREE.puissance, raison: 'Noyé dans le levain' });
  if (ou.some(c => contient(m.noyees, c))) defi(ctx, 'au-sec', false);
}

// ---------------------------------------------------------------------------------------------------------------------
// Ce qu'on montre
// ---------------------------------------------------------------------------------------------------------------------

function montrer(ctx: ContexteBoss): void {
  const m = memoire(ctx), { actions, etat } = ctx, { manche } = etat, n = m.cornets.length, tournes = n - bruyants(ctx).length;
  const tube = annonce(ctx, 'tube'), maree = annonce(ctx, 'maree'), reste = MAREE.chaque - manche % MAREE.chaque;
  actions.jauge({
    id: 'cornets', nom: 'Haut-parleurs', valeur: n, max: m.retour ? 0 : m.places.length, couleur: CUIVRE,
    texte: (tournes ? tournes + (tournes > 1 ? ' sont retournés' : ' est retourné') + ' vers lui. ' : '') + 'Casse-les ou retourne-les : sans eux, il est aphone.'
  });
  actions.jauge({ id: 'aphone', nom: 'Aphone', valeur: Math.max(1, m.retour - manche), max: m.retour ? APHONE.manches : 0, couleur: ROUGE, texte: 'Il ne chante plus, et tes coups font ' + APHONE.plus + ' % de plus.' });
  actions.jauge({
    id: 'maree', nom: 'Marée de levain', valeur: m.noyees.length ? MAREE.chaque : MAREE.chaque - reste, max: MAREE.chaque, couleur: LEVAIN,
    texte: m.noyees.length ? 'Marée haute : elle redescend à la prochaine manche.' : reste === 1 ? 'Elle monte à la prochaine manche : quitte les cases basses.' : 'Elle monte dans ' + reste + ' manches, autour des haut-parleurs.'
  });
  actions.consigne(m.retour ? 'Aphone ! Tes coups font ' + APHONE.plus + ' % de plus : frappe le clocher.' + (maree ? ' Et quitte les cases basses.' : '')
    : tube ? 'Il va chanter ! Retourne un haut-parleur, éloigne-toi, ou bouche-toi les oreilles (' + TUBE.cm + ' CM).'
      : maree ? 'La marée monte à la prochaine manche : quitte les cases basses, autour des haut-parleurs.'
        : 'Il reprend son souffle. Retourne un haut-parleur vers lui (' + LARSEN.cm + ' CM, juste à côté), ou casse-le.');
}

/** Le haut-parleur à retourner d'ici. */
const aRetourner = (ctx: ContexteBoss, a: Combattant): Cornet | undefined =>
  memoire(ctx).cornets.find(k => !k.tourne && a.case && distance(debout(ctx, k.id)?.case ?? [-9, -9], a.case) === 1);

// ---------------------------------------------------------------------------------------------------------------------
// Le module
// ---------------------------------------------------------------------------------------------------------------------

export const hautChant: MecaniqueBoss = {
  id: 'haut-chant',
  preparer(ctx) {
    const m = memoire(ctx), { boss, etat, actions } = ctx, pas = marche(ctx, boss.case!), departs = etat.carte.departs[etat.depart]!.artisans, sol = (c: Case) => terrainEn(ctx, c) === 'sol';
    const bon = (c: Case) => ctx.libre(c) && pas(c) < Infinity && distance(c, boss.case!) >= 3 && voisines(c).every(sol) && departs.every(d => distance(d, c) >= 4);
    // Au milieu si possible ; dans une petite salle, là où il y a de la place.
    for (const rayon of [6, 14]) if (m.places.length < NOMBRE) m.places = espacer(ctx.alea.melange(autour(ctx, milieu(ctx), rayon, bon)), NOMBRE, 2 * MAREE.rayon + 1);
    for (const c of m.places) {
      const cases = autour(ctx, c, MAREE.rayon, k => sol(k) && !contient(m.places, k) && !contient(m.basses, k));
      m.basses.push(...cases);
      if (cases[0]) actions.poserCase(cases[0], { aspect: 'case-basse', texte: 'Une case basse : la marée de levain la noie toutes les ' + MAREE.chaque + ' manches.', tours: 0, cases });
    }
    visser(ctx);
    defi(ctx, 'trois-cornets', false);
    defi(ctx, 'sans-boucher', true);
    defi(ctx, 'au-sec', true);
    montrer(ctx);
  },
  debutManche(ctx) {
    const m = memoire(ctx), { actions, boss, etat: { manche } } = ctx;
    if (m.noyees.length) { actions.effet('maree-descend', { vers: m.noyees }); assecher(ctx, m.noyees.splice(0)); }
    if (annonceDue(ctx, 'tube')) chanter(ctx);
    if (!boss.vivant) return;
    if (annonceDue(ctx, 'maree')) monter(ctx);
    if (m.retour && manche >= m.retour) {
      m.retour = 0;
      actions.retirerEtat(boss.id, 'silence');
      actions.effet('sonne-reprise', { vers: [boss.case!], texte: 'Un, deux. Un, deux. Ça marche !' });
      visser(ctx);
    }
    if (manche % TUBE.chaque === 0 && m.cornets.length) annoncerLeTube(ctx, true);
    if (manche % MAREE.chaque === MAREE.chaque - 1 && m.basses.length) {
      actions.annoncer({ id: 'maree', type: 'danger', cases: m.basses, dansTours: 1, texte: 'La marée de levain monte à la prochaine manche : quitte ces cases.' });
    }
    montrer(ctx);
  },
  modifierDegats(ctx, { source, cible, element, sort, valeur }) {
    const m = memoire(ctx);
    if (cible.id === ctx.boss.id) return m.retour && sort ? { valeur: valeur * (100 + APHONE.plus) / 100, raison: 'Aphone' } : valeur;
    if (element !== 'S' || !sort || source?.camp !== 'artisans') return valeur;
    const k = m.cornets.find(x => x.id === cible.id);
    return !k ? valeur : { valeur: 0, raison: k.tourne ? 'Déjà retourné' : 'Le souffle le retourne' };
  },
  apresDegats(ctx, { source, cible, element, sort, avant }) {
    const { boss, etat, actions } = ctx, m = memoire(ctx);
    if (element === 'S' && sort && avant > 0 && source?.camp === 'artisans') {
      const k = m.cornets.find(x => x.id === cible.id);
      if (k) retourner(ctx, k);
    }
    if (cible.id !== boss.id || !boss.vivant || part(boss) > 0.5 || etat.boss!.phase >= 2) return;
    actions.phase(2);
    // Aphone, il attendra d'avoir retrouvé sa voix.
    if (!m.retour) visser(ctx);
    annoncerLeTube(ctx);
    montrer(ctx);
  },
  apresChute(ctx, c) {
    const m = memoire(ctx);
    if (c.id !== ctx.boss.id) { perdre(ctx, c.id); return; }
    for (const k of m.cornets.splice(0)) ctx.actions.retirer(k.id, 'Et enfin, le silence.');
  },
  actionsJoueur(ctx, artisan) {
    const m = memoire(ctx), pres = aRetourner(ctx, artisan), bouche = m.bouches.includes(artisan.id);
    return [
      ...(annonce(ctx, 'tube') ? [{
        id: 'boucher', nom: 'Oreilles', cm: TUBE.cm, disponible: !bouche, texte: 'De la mie de pain dans chaque oreille : le prochain tube ne te fait ni marcher, ni mal.', ...(bouche ? { raison: 'Hein ? Quoi ?' } : {})
      }] : []),
      ...(bruyants(ctx).length ? [{
        id: 'retourner', nom: 'Retourner', cm: LARSEN.cm, disponible: !!pres, texte: 'Tu tournes le haut-parleur vers le clocher : au prochain tube, c\'est lui qui l\'entend, et le haut-parleur grille.',
        ...(pres ? {} : { raison: 'Mets-toi à côté d\'un haut-parleur' })
      }] : [])
    ];
  },
  agir(ctx, artisan, id) {
    const m = memoire(ctx);
    if (id === 'boucher') {
      m.bouches.push(artisan.id);
      defi(ctx, 'sans-boucher', false);
      ctx.actions.effet('oreilles', { vers: [artisan.case!], texte: 'La mie, c\'est la vie.' });
      return { ok: true, evenements: [] };
    }
    const k = aRetourner(ctx, artisan);
    if (!k) return { ok: false, raison: 'Mets-toi à côté d\'un haut-parleur' };
    retourner(ctx, k);
    return { ok: true, evenements: [] };
  },
  // Un sort Soufflé retourne de loin un haut-parleur encore tourné vers la salle.
  attraits: (ctx, _, sort) => (blesseEn(sort, 'S') ? bruyants(ctx).flatMap(k => { const c = debout(ctx, k.id)?.case; return c ? [{ case: c, valeur: 3 }] : []; }) : []),
  // D'abord le haut-parleur d'à côté ; puis les oreilles, dès qu'il est (ou finit) assez près pour que le tube lui fasse mal.
  conseilIA(ctx, artisan) {
    if (aRetourner(ctx, artisan)) return 'retourner';
    const a = ctx.etat.boss!.annonces.find(x => x.id === 'tube');
    return a && contient(a.cases, artisan.case) && !memoire(ctx).bouches.includes(artisan.id) ? 'boucher' : null;
  }
};

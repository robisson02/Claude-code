// Le Champ-Pignon (Les Caves de Roquefort-Knox, « La Franchignonnière ») : un champignon boxeur qui ouvre des boutiques. Au tapis, il se relève
// tant qu'il lui en reste une.
//
// Les boutiques. Une boutique (deux à partir de 3 artisans) est déjà ouverte au début. Aux manches 2, 5, 8…, il plante des spore-boutiques
// (en brigade, une de plus en phase 2). À la manche suivante, celles qui restent ouvrent : un Franchignon en sort. Chaque boutique ouverte rend
// des Victuailles au patron à chaque manche. On les casse, ouvertes ou non.
// Le fil. Un fil blanc de quelques cases part de chaque boutique, vers lui. À côté du fil, un artisan le coupe pour 2 CM ; un sort Terroir qui
// touche le fil ou la boutique le coupe de loin. La boutique disparaît, et plus rien ne pousse dans ce coin jusqu'à la fin du combat.
// Le tapis. Quand il tombe, l'arbitre compte : une boutique ouverte ferme pour payer la note, et il se relève avec 10 % de ses Victuailles.
// Sans boutique ouverte, il reste au tapis.
// Le Champi-Gnon. Aux manches 3, 6, 9…, il arme le poing et ne bouge plus. À la manche suivante, trois coups partent à deux cases autour de lui,
// partagés entre tous ceux qui s'y trouvent ; les boutiques de la zone y passent aussi. On s'éloigne, on se met à plusieurs, ou on lève sa garde
// (2 CM) : deux coups amortis de moitié, le troisième à côté.
//
// Fiches attendues : le boss « champ-pignon » (2 phases), « spore-boutique » (immobile) et « franchignon ».
// Défis (memoire.defis) : « aucune-ouverture » (pas une spore-boutique n'a ouvert ; celles du début ne comptent pas),
// « sans-gnon » (aucun artisan n'a pris les trois coups d'un même Champi-Gnon). Les dix manches viennent du moteur.
import type { Case } from '../../types/commun';
import { copieCase, distance } from '../base';
import type { Combattant, ContexteBoss, MecaniqueBoss } from '../types';
import {
  annonceDue, arreter, artisans, autour, contient, debout, defi, espacer, estDe, horsJeu, interet, marche, memoireDe, parBrigade, part, pourcent,
  retirerAnnonce, terrainEn, voisines
} from './outils';

const SPORE = 'spore-boutique', GERANT = 'franchignon';
/** Première plantation, manches entre deux, boutiques plantées selon la brigade, et de plus en phase 2, cases entre elles et un artisan. */
const PLANTE = { premiere: 2, chaque: 3, nombre: [1, 1, 2, 2] as const, enPlus: [0, 1, 1, 1] as const, loin: 4 };
/** Celles du début ; Victuailles rendues par manche, en % ; solidité, en spore-boutiques ; Franchignons debout au plus. */
const OUVERTE = { debut: [1, 1, 2, 2] as const, recette: 1, solide: 1.4, gerants: [1, 1, 2, 3] as const };
const ENSEIGNE = { nom: 'Boutique ouverte', victuailles: OUVERTE.solide };
/** Cases du fil, prix pour le couper, et rayon où plus rien ne pousse. */
const FIL = { long: 4, cm: 2, net: 2 };
/** Victuailles rendues quand il se relève, en %. */
const RELEVE = 10;
/** Première annonce, manches entre deux, portée, les trois coups, prix de la garde et ce qu'elle laisse passer des deux premiers, en %. */
const GNON = { premiere: 3, chaque: 3, taille: 2, coups: [0.5, 0.6, 0.9] as const, garde: 2, amorti: 50 };
const ROUGE = '#9C3B30', CREME = '#E6D3B4';

interface Boutique { id: string; fil: Case[]; objet: string; ouverte: boolean }
interface Memoire {
  boutiques: Boutique[];
  gerants: string[];
  /** Là où un fil a été coupé. */
  nettes: Case[];
  /** La zone du prochain Champi-Gnon, vide s'il n'arme pas, et ceux qui ont levé leur garde. */
  zone: Case[];
  gardes: string[];
}
const memoire = (ctx: ContexteBoss): Memoire => memoireDe<Memoire>(ctx, { boutiques: [], gerants: [], nettes: [], zone: [], gardes: [] });
const ouvertes = (ctx: ContexteBoss): Boutique[] => memoire(ctx).boutiques.filter(b => b.ouverte);

// ---------------------------------------------------------------------------------------------------------------------
// Les boutiques et leur fil
// ---------------------------------------------------------------------------------------------------------------------

/** Les premières cases du chemin qui va de la boutique au champignon. */
function tirerLeFil(ctx: ContexteBoss, de: Case): Case[] {
  const pas = marche(ctx, ctx.boss.case!), fil: Case[] = [];
  let ici = de;
  while (fil.length < FIL.long) {
    const suite = voisines(ici).find(v => pas(v) < pas(ici));
    if (!suite || !pas(suite)) break;
    fil.push(suite);
    ici = suite;
  }
  return fil;
}
/** `n` locaux libres, à environ `loin` cases de l'artisan le plus proche : il faut y aller exprès. */
function locaux(ctx: ContexteBoss, n: number, A: readonly Case[], loin: number): Case[] {
  const m = memoire(ctx), pas = marche(ctx, ctx.boss.case!), prises = m.boutiques.map(b => debout(ctx, b.id)?.case).filter((c): c is Case => !!c);
  const bonne = (c: Case) => ctx.libre(c) && pas(c) >= 3 && pas(c) < Infinity && !m.nettes.some(k => distance(k, c) <= FIL.net)
    && prises.every(k => distance(k, c) >= 3) && voisines(c).every(v => terrainEn(ctx, v) === 'sol');
  const ecart = (c: Case) => Math.abs(Math.min(...A.map(a => distance(a, c))) - loin);
  return espacer(ctx.alea.melange(autour(ctx, ctx.boss.case!, 12, bonne)).sort((a, b) => ecart(a) - ecart(b)), n, 4);
}
/** Une boutique et son fil, ouverte ou en train de pousser. */
function installer(ctx: ContexteBoss, c: Case, ouverte: boolean): Case | null {
  const m = memoire(ctx), id = ctx.actions.invoquer(SPORE, c, ouverte ? ENSEIGNE : {}), ou = debout(ctx, id)?.case;
  if (!id || !ou) return null;
  const fil = tirerLeFil(ctx, ou);
  horsJeu(ctx, id);
  interet(ctx, id, 2);
  m.boutiques.push({ id, fil, objet: poserFil(ctx, ou, fil), ouverte });
  return copieCase(ou);
}
function planter(ctx: ContexteBoss): void {
  const { actions, boss, etat } = ctx, A = artisans(ctx).map(a => a.case!);
  if (!A.length) return;
  const n = parBrigade(ctx, PLANTE.nombre) + (etat.boss!.phase >= 2 ? parBrigade(ctx, PLANTE.enPlus) : 0);
  const faites = locaux(ctx, n, A, PLANTE.loin).map(c => installer(ctx, c, false)).filter((c): c is Case => !!c);
  actions.effet('pousse-boutique', { de: boss.case!, vers: faites, texte: faites.length ? 'Bail signé !' : 'Plus un local de libre !' });
}
const poserFil = (ctx: ContexteBoss, ou: Case, fil: Case[]): string => ctx.actions.poserCase(fil[0] ?? ou, {
  aspect: 'fil-mycelium', texte: 'Le fil d\'une boutique. À côté, coupe-le pour ' + FIL.cm + ' CM, ou touche-le avec un sort Terroir : elle disparaît, et plus rien ne pousse ici.', tours: 0, cases: fil.length ? fil : [ou]
});
/** Elle n'est plus là : son fil non plus. */
function oublier(ctx: ContexteBoss, b: Boutique): void {
  const m = memoire(ctx);
  m.boutiques = m.boutiques.filter(x => x.id !== b.id);
  ctx.actions.retirerCase(b.objet);
}
function fermer(ctx: ContexteBoss, b: Boutique, texte: string): void {
  oublier(ctx, b);
  ctx.actions.retirer(b.id, texte);
}
function couper(ctx: ContexteBoss, b: Boutique): void {
  const ou = debout(ctx, b.id)?.case;
  if (!ou) return;
  const ici = copieCase(ou);
  ctx.actions.effet('fil-coupe', { vers: [ici, ...b.fil], texte: 'Clac ! Fil coupé' });
  fermer(ctx, b, 'Sans son fil, la boutique met la clé sous la porte');
  assainir(ctx, ici);
}
/** Plus rien ne pousse autour de cette case. */
function assainir(ctx: ContexteBoss, ici: Case): void {
  memoire(ctx).nettes.push(copieCase(ici));
  ctx.actions.poserCase(ici, { aspect: 'terre-nette', texte: 'Fil coupé : plus une boutique ne poussera dans ce coin.', tours: 0, cases: ctx.casesDe({ forme: 'rond', taille: FIL.net }, ici) });
}
function ouvrir(ctx: ContexteBoss, b: Boutique): void {
  const m = memoire(ctx), { actions } = ctx, ou = debout(ctx, b.id)?.case;
  if (!ou) return;
  const ici = copieCase(ou);
  actions.retirer(b.id, 'Le rideau se lève');
  const id = actions.invoquer(SPORE, ici, ENSEIGNE);
  if (!id) { oublier(ctx, b); return; }
  b.id = id;
  b.ouverte = true;
  horsJeu(ctx, id);
  interet(ctx, id, 2);
  defi(ctx, 'aucune-ouverture', false);
  actions.effet('boutique-ouvre', { vers: [ici], texte: 'Ding ! On est ouvert !' });
  if (m.gerants.length >= parBrigade(ctx, OUVERTE.gerants)) return;
  const gerant = actions.invoquer(GERANT, ici);
  if (gerant) m.gerants.push(gerant);
}

/** La boutique dont il peut couper le fil : celle qui va ouvrir d'abord. */
const aCouper = (ctx: ContexteBoss, a: Combattant): Boutique | undefined => memoire(ctx).boutiques
  .filter(b => a.case && [...b.fil, debout(ctx, b.id)?.case].some(c => c && distance(c, a.case!) <= 1)).sort((x, y) => Number(x.ouverte) - Number(y.ouverte))[0];

// ---------------------------------------------------------------------------------------------------------------------
// Le Champi-Gnon
// ---------------------------------------------------------------------------------------------------------------------

function armer(ctx: ContexteBoss): void {
  const m = memoire(ctx), { actions, boss } = ctx;
  m.zone = ctx.casesDe({ forme: 'rond', taille: GNON.taille }, boss.case!).filter(c => terrainEn(ctx, c) === 'sol');
  m.gardes = [];
  // Les pieds bien plantés : ni marche, ni poussée jusqu'aux trois coups.
  actions.etat(boss.id, 'plante', 2);
  actions.annoncer({
    id: 'gnon', type: 'danger', cases: m.zone, dansTours: 1,
    texte: 'Champi-Gnon à la prochaine manche : trois coups, partagés entre tous ceux qui restent là. Écarte-toi, ou lève ta garde. Les boutiques y passent aussi.'
  });
}
function frapper(ctx: ContexteBoss): void {
  const m = memoire(ctx), { actions, boss } = ctx, zone = m.zone.splice(0), gardes = m.gardes.splice(0), ici = boss.case!;
  const vises = ctx.vivants('artisans').filter(c => contient(zone, c.case)).sort((a, b) => distance(ici, a.case!) - distance(ici, b.case!)).map(c => c.id);
  const pris: Record<string, number> = {};
  actions.retirerEtat(boss.id, 'plante');
  actions.effet('champi-gnon', { de: ici, vers: zone, texte: vises.length ? 'Champi ! Champi ! GNON !' : 'Dans le vide !' });
  GNON.coups.forEach((coup, i) => {
    const debouts = vises.filter(id => debout(ctx, id)), id = debouts[i % (debouts.length || 1)];
    if (!id) return;
    const garde = gardes.includes(id);
    if (garde && i === GNON.coups.length - 1) { actions.effet('garde', { vers: [debout(ctx, id)!.case!], texte: 'Esquivé !' }); return; }
    pris[id] = (pris[id] ?? 0) + 1;
    actions.degats(id, garde ? coup * GNON.amorti / 100 : coup, 'C', { puissance: true, raison: garde ? 'Garde levée' : ['Un', 'Deux', 'Trois : gnon !'][i]! });
  });
  if (ctx.etat.combattants.some(c => c.genre === 'artisan' && pris[c.id] === GNON.coups.length)) defi(ctx, 'sans-gnon', false);
  for (const b of m.boutiques.slice()) if (contient(zone, debout(ctx, b.id)?.case ?? null)) fermer(ctx, b, 'Il a démoli sa propre boutique');
}

// ---------------------------------------------------------------------------------------------------------------------
// Ce que le joueur voit
// ---------------------------------------------------------------------------------------------------------------------

function montrer(ctx: ContexteBoss): void {
  const m = memoire(ctx), { actions, etat } = ctx, n = ouvertes(ctx).length, pressees = m.boutiques.filter(b => !b.ouverte);
  const attente = etat.manche < GNON.premiere ? GNON.premiere - etat.manche : (GNON.chaque - (etat.manche - GNON.premiere) % GNON.chaque) % GNON.chaque;
  actions.jauge({
    id: 'boutiques', nom: 'Boutiques ouvertes', valeur: n, max: Math.max(3, n), couleur: CREME,
    texte: n ? 'S\'il tombe, il se relève ' + n + ' fois. Il reprend ' + OUVERTE.recette * n + ' % de Victuailles par manche.' : 'Aucune : s\'il tombe, il reste au tapis.'
  });
  actions.jauge({
    id: 'gnon', nom: 'Champi-Gnon', valeur: GNON.chaque - attente, max: GNON.chaque, couleur: ROUGE, texte: m.zone.length ? 'Il a armé le poing : trois coups à la prochaine manche.' : 'Pleine, il arme le poing.'
  });
  const cases = pressees.map(b => debout(ctx, b.id)?.case).filter((c): c is Case => !!c);
  if (cases.length) actions.annoncer({ id: 'ouverture', texte: 'Elle ouvre à la prochaine manche : casse-la, ou coupe son fil blanc.', cases, type: 'cible', dansTours: 1 });
  else retirerAnnonce(ctx, 'ouverture');
  actions.consigne(m.zone.length ? 'Il arme son Champi-Gnon : sors de la zone rouge, ou lève ta garde.' + (cases.length ? ' Et ferme la spore-boutique, elle va ouvrir.' : '')
    : cases.length ? (cases.length > 1 ? cases.length + ' spore-boutiques ouvrent à la prochaine manche : casse-les, ou coupe leur fil blanc.' : 'Une spore-boutique ouvre à la prochaine manche : casse-la, ou coupe son fil blanc.')
      : n ? 'Ferme ' + (n > 1 ? 'les ' + n + ' boutiques ouvertes' : 'la boutique ouverte') + ' avant de le mettre au tapis : sinon, il se relève.'
        : 'Pas de boutique ouverte : frappe-le, il ne se relèvera pas.');
}

// ---------------------------------------------------------------------------------------------------------------------
// Le module
// ---------------------------------------------------------------------------------------------------------------------

export const champPignon: MecaniqueBoss = {
  id: 'champ-pignon',
  preparer(ctx) {
    defi(ctx, 'aucune-ouverture', true);
    defi(ctx, 'sans-gnon', true);
    // Loin de la brigade : derrière lui, si la salle le permet.
    const { carte, depart } = ctx.etat;
    for (const c of locaux(ctx, parBrigade(ctx, OUVERTE.debut), carte.departs[depart]!.artisans, 30)) installer(ctx, c, true);
    montrer(ctx);
  },
  debutManche(ctx) {
    const { actions, boss, etat } = ctx, tombe = (r: { premiere: number; chaque: number }) => etat.manche >= r.premiere && (etat.manche - r.premiere) % r.chaque === 0;
    if (annonceDue(ctx, 'gnon')) frapper(ctx);
    annonceDue(ctx, 'ouverture');
    const n = ouvertes(ctx).length;
    if (n) actions.soin(boss.id, pourcent(boss, OUVERTE.recette * n), 'La recette du jour');
    for (const b of memoire(ctx).boutiques.slice()) if (!b.ouverte) ouvrir(ctx, b);
    if (tombe(PLANTE)) planter(ctx);
    if (tombe(GNON)) armer(ctx);
    montrer(ctx);
  },
  debutTour(ctx, c) {
    if (c.id === ctx.boss.id && memoire(ctx).zone.length) arreter(ctx, c.id);
  },
  apresDegats(ctx, { cible, source, element, ou }) {
    if (cible.id === ctx.boss.id && cible.vivant && part(cible) <= 0.5 && ctx.etat.boss!.phase < 2) ctx.actions.phase(2);
    // Cassée par un coup de Terroir, elle est déracinée : comme un fil coupé.
    if (cible.monstre === SPORE && !cible.vivant && element === 'T' && source?.camp === 'artisans' && ou) assainir(ctx, ou);
  },
  avantChute(ctx, c) {
    const b = c.id === ctx.boss.id ? ouvertes(ctx)[0] : undefined;
    if (!b) return;
    ctx.actions.effet('compte', { de: debout(ctx, b.id)?.case ?? c.case!, vers: [c.case!], texte: 'Un… deux… Il se relève !' });
    fermer(ctx, b, 'La boutique ferme : elle a payé la note');
    ctx.actions.soin(c.id, pourcent(c, RELEVE), 'Relevé par sa boutique');
    montrer(ctx);
    return 'annuler';
  },
  apresChute(ctx, c) {
    const m = memoire(ctx), b = m.boutiques.find(x => x.id === c.id);
    if (c.id === ctx.boss.id) {
      for (const x of m.boutiques.slice()) fermer(ctx, x, 'Le patron est au tapis : liquidation totale');
      for (const id of m.gerants.splice(0)) ctx.actions.retirer(id, 'Il rend ses gants');
      return;
    }
    m.gerants = m.gerants.filter(id => id !== c.id);
    if (b) { oublier(ctx, b); montrer(ctx); }
  },
  // Un sort Terroir coupe le fil, ou la boutique, de loin.
  attraits: (ctx, _, sort) => (estDe(sort, 'T') ? memoire(ctx).boutiques.flatMap(b => [...b.fil, debout(ctx, b.id)?.case].flatMap(c => (c ? [{ case: c, valeur: b.ouverte ? 2.5 : 2, une: true as const }] : []))) : []),
  apresSort(ctx, { lanceur, sort, zone }) {
    if (lanceur.camp !== 'artisans' || !ctx.boss.vivant || !estDe(sort, 'T')) return;
    const coupes = memoire(ctx).boutiques.filter(b => [...b.fil, debout(ctx, b.id)?.case ?? null].some(c => contient(zone, c)));
    for (const b of coupes) couper(ctx, b);
    if (coupes.length) montrer(ctx);
  },
  actionsJoueur(ctx, artisan) {
    const m = memoire(ctx), b = aCouper(ctx, artisan), levee = m.gardes.includes(artisan.id);
    return [
      ...(m.boutiques.length ? [{
        id: 'fil', nom: 'Couper le fil', cm: FIL.cm, disponible: !!b, texte: 'La boutique au bout du fil disparaît, et plus rien ne pousse dans ce coin.', ...(b ? {} : { raison: 'Pas de fil blanc à côté de toi' })
      }] : []),
      ...(m.zone.length ? [{
        id: 'garde', nom: 'Lever ta garde', cm: GNON.garde, disponible: !levee, texte: 'Au Champi-Gnon, tu encaisses la moitié des deux premiers coups, et le troisième passe à côté.', ...(levee ? { raison: 'Ta garde est déjà levée' } : {})
      }] : [])
    ];
  },
  agir(ctx, artisan, action) {
    const m = memoire(ctx);
    if (action === 'garde') {
      if (!m.zone.length || m.gardes.includes(artisan.id)) return { ok: false, raison: 'Pas de Champi-Gnon à parer' };
      m.gardes.push(artisan.id);
      ctx.actions.effet('garde', { vers: [artisan.case!], texte: 'En garde !' });
      return { ok: true, evenements: [] };
    }
    const b = aCouper(ctx, artisan);
    if (!b) return { ok: false, raison: 'Pas de fil blanc à côté de toi' };
    couper(ctx, b);
    montrer(ctx);
    return { ok: true, evenements: [] };
  },
  // Un fil à portée se coupe toujours ; la garde, seulement s'il n'a plus assez de Pas pour sortir de la zone.
  conseilIA(ctx, artisan) {
    const m = memoire(ctx);
    if (artisan.cm >= FIL.cm && aCouper(ctx, artisan)) return 'fil';
    if (!artisan.case || !contient(m.zone, artisan.case) || m.gardes.includes(artisan.id)) return null;
    const pas = marche(ctx, artisan.case), sortie = autour(ctx, artisan.case, artisan.pas, c => ctx.libre(c) && !contient(m.zone, c) && pas(c) <= artisan.pas);
    return sortie.length ? null : 'garde';
  }
};

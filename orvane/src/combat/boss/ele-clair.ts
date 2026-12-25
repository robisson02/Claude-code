// L'Élé-Clair (Le Grand Fournil, « Le Nid d'Orage ») : le boss final, un dragon de néons. On ne le tue pas : on lui reprend l'Éclair qu'il a volé.
//
// 1. Haute tension. Trois néons-relais. Tant qu'il en reste un, le dragon ne prend que la moitié des dégâts, et l'Éclair le soigne ; plus un seul, et
// l'Éclair ne fait que moitié moins. Un sort Éclair grille un relais d'un coup, les autres en trois. Toutes les 3 manches, le jus passe : la foudre
// tombe la manche d'après sur un artisan et sur les câbles, qui relient le dragon à chaque relais debout. Griller un relais éteint son câble.
// 2. Reprendre l'Éclair. Aux trois quarts de ses Victuailles, trois étincelles tombent. Passer à côté d'une étincelle, c'est la prendre (−1 Pas par
// étincelle portée) ; passer sur le foyer, c'est l'y rendre ; on peut aussi l'y pousser. Le dragon file vers la plus proche et l'avale : un relais se
// rallume, il la recrache deux manches après, et il s'alourdit d'un Pas. Chaque sort qui le touche lui coupe 1 Pas. Il ne descend pas sous 65 %.
// 3. Court-circuit. Le foyer s'allume et tout s'inverse : l'Éclair fait double dégâts, et « Se brancher » change un sort par tour en Éclair. Toutes
// les 3 manches, il fonce vers le foyer, annoncé la manche d'avant : un artisan posté dessus l'arrête net, tour perdu. Sinon, il se recharge.
//
// Fiches attendues : le boss « ele-clair » (3 phases, 4 Pas), « neon-relais » et « etincelle-volee » (figurants : ni CM ni Pas, sans Rideau).
// Défis (memoire.defis) : « trois-plombs » (les trois premiers relais grillés à l'Éclair seul), « aucune-avalee », « deux-barrages ».
import type { Case } from '../../types/commun';
import { copieCase, distance, meme } from '../base';
import type { Combattant, ContexteBoss, InfosDegats, MecaniqueBoss } from '../types';
import {
  aEtat, annonceDue, approcher, arreter, artisans, autour, bonus, contient, courir, debout, defi, espacer, frapperCases, horsJeu, interet, marche, meilleurChemin, memoireDe, milieu,
  parBrigade, pourcent, redimensionner, retirerAnnonce, terrainEn, voisines
} from './outils';

const RELAIS = 'neon-relais', ETINCELLE = 'etincelle-volee', TROIS = 3;
/** Part de ses Victuailles sous laquelle il ne descend pas, par phase. */
const PLANCHER = [0.75, 0.65, 0] as const;
/** Ce que devient un coup : relais debout, Éclair sans relais (phase 1), Éclair en phase 3. Et la part d'un coup d'Éclair qui le soigne. */
const COUP = { protege: 0.5, sature: 0.5, courtCircuit: 2, soin: 0.5 };
const FOUDRE = { chaque: 3, puissance: 1.3, combien: [1, 1, 2, 2] as const };
/** Pas du dragon vers une étincelle, de 1 à 4 artisans ; manches avant de la recracher. */
const COURSE = { pas: [4, 5, 7, 8] as const, digere: 2 };
/** À combien de cases du foyer tombent les étincelles, de 1 à 4 artisans : au plus près, au plus loin. Seul, on fait les trois voyages à pied. */
const CHUTE = { pres: [3, 3, 4, 4] as const, loin: [4, 5, 6, 6] as const };
/** Manches entre deux ruées ; % de Victuailles repris quand il se rebranche. */
const RUEE = { chaque: 3, reprend: 8 };
/** Ses Victuailles, de 1 à 4 artisans, en plus de l'adaptation commune : relais et étincelles prennent déjà leur temps, le tout doit tenir en une vingtaine de manches. */
const CARRURE = [1, 0.8, 0.9, 1] as const;
const NEON = '#BFD7FF', OR = '#FFCF3A', BRAISE = '#F0742A';

interface Memoire {
  /** Le milieu du foyer, ses cases, et l'objet posé dessus. */
  foyer: Case;
  cases: Case[];
  objet: string;
  /** Les relais debout, et les places où ils se rallument. */
  relais: string[];
  places: Case[];
  /** Relais grillés à l'Éclair en phase 1. */
  grilles: number;
  /** La foudre annoncée : autour des artisans visés, et le câble de chaque relais. */
  impacts: Case[];
  cables: Record<string, Case[]>;
  /** Où sont les trois étincelles : par terre, dans les bras de qui, dans son ventre (manches avant de ressortir), au foyer. */
  auSol: string[];
  portees: Record<string, number>;
  avalees: number[];
  rendues: number;
  /** Étincelles avalées depuis le début, et coups pris depuis son dernier tour. */
  gloutonnerie: number;
  frein: number;
  /** Pendant un sort : il a freiné le dragon ; il a touché le dragon ou un relais. */
  touche: boolean;
  utile: boolean;
  /** Qui est branché en ce moment, et qui l'a déjà été ce tour-ci. */
  branche: string | null;
  servi: string | null;
  /** La manche où le four s'est rallumé, et les ruées arrêtées. */
  allume: number;
  barrages: number;
}
const memoire = (ctx: ContexteBoss): Memoire => memoireDe<Memoire>(ctx, {
  foyer: [0, 0], cases: [], objet: '', relais: [], places: [], grilles: 0, impacts: [], cables: {}, auSol: [], portees: {}, avalees: [], rendues: 0, gloutonnerie: 0, frein: 0,
  touche: false, utile: false, branche: null, servi: null, allume: 0, barrages: 0
});
const phase = (ctx: ContexteBoss): number => ctx.etat.boss!.phase;
const plancher = (ctx: ContexteBoss): number => Math.round(ctx.boss.victuaillesMax * PLANCHER[phase(ctx) - 1]!);
/** Ce coup compte-t-il comme de l'Éclair ? */
const estEclair = (ctx: ContexteBoss, { element, sort, source }: InfosDegats): boolean => element === 'C' || (!!sort && !!source && memoire(ctx).branche === source.id);
const surFoyer = (ctx: ContexteBoss, c: Combattant): boolean => contient(memoire(ctx).cases, c.case);

// ---------------------------------------------------------------------------------------------------------------------
// La salle
// ---------------------------------------------------------------------------------------------------------------------

function preparer(ctx: ContexteBoss): void {
  const m = memoire(ctx), { etat, boss, actions } = ctx, pas = marche(ctx, boss.case!), departs = etat.carte.departs[etat.depart]!.artisans;
  const croix = (c: Case): Case[] => [c, ...voisines(c).filter(k => terrainEn(ctx, k) === 'sol')];
  const loinDes = (c: Case, n: number) => pas(c) < Infinity && departs.every(d => distance(d, c) >= n);
  boss.victuailles = boss.victuaillesMax = Math.round(boss.victuaillesMax * parBrigade(ctx, CARRURE));
  // Le foyer : au plus près du milieu, dégagé des quatre côtés si la salle le permet.
  const place = autour(ctx, milieu(ctx), 8, c => ctx.libre(c) && loinDes(c, 2) && distance(c, boss.case!) >= 3), large = place.find(c => croix(c).length === 5);
  m.foyer = copieCase(large ?? place[0] ?? milieu(ctx));
  m.cases = croix(m.foyer);
  m.objet = actions.poserCase(m.foyer, { aspect: 'foyer-noir', texte: 'Le foyer du premier four, tout froid. Rapporte ici les étincelles de l\'Éclair.', tours: 0, cases: m.cases });
  const libres = autour(ctx, m.foyer, 5, c => ctx.libre(c) && distance(c, m.foyer) >= 3 && distance(c, boss.case!) >= 2 && loinDes(c, 3));
  const degagees = libres.filter(c => voisines(c).every(v => terrainEn(ctx, v) === 'sol'));
  m.places = espacer(ctx.alea.melange(degagees.length >= TROIS ? degagees : libres), TROIS, 5);
  for (const c of m.places) allumer(ctx, c);
  defi(ctx, 'trois-plombs', false);
  defi(ctx, 'aucune-avalee', true);
  defi(ctx, 'deux-barrages', false);
  montrer(ctx);
}

/** Un relais s'allume (ou se rallume) à une place vide. */
function allumer(ctx: ContexteBoss, ou?: Case): void {
  const m = memoire(ctx), c = ou ?? m.places.find(p => !m.relais.some(id => meme(debout(ctx, id)?.case ?? null, p)));
  const id = c && ctx.actions.invoquer(RELAIS, c);
  if (!id) return;
  m.relais.push(id);
  horsJeu(ctx, id);
  interet(ctx, id, 1.6);
  ctx.actions.etat(id, 'plante', 0);
}

// ---------------------------------------------------------------------------------------------------------------------
// La foudre et les câbles
// ---------------------------------------------------------------------------------------------------------------------

/** Les cases de sol entre deux cases, au plus droit. */
function cable(ctx: ContexteBoss, de: Case, vers: Case): Case[] {
  const n = Math.max(Math.abs(vers[0] - de[0]), Math.abs(vers[1] - de[1])), out: Case[] = [];
  for (let i = 1; i < n; i++) {
    const c: Case = [Math.round(de[0] + (vers[0] - de[0]) * i / n), Math.round(de[1] + (vers[1] - de[1]) * i / n)];
    if (terrainEn(ctx, c) === 'sol') out.push(c);
  }
  return out;
}
const foudroyees = (ctx: ContexteBoss): Case[] => {
  const m = memoire(ctx), out: Case[] = [];
  for (const c of [...m.impacts, ...Object.values(m.cables).flat()]) if (!contient(out, c)) out.push(copieCase(c));
  return out;
};
function menacer(ctx: ContexteBoss): void {
  const m = memoire(ctx), { boss } = ctx, vises = ctx.alea.melange(artisans(ctx)).slice(0, parBrigade(ctx, FOUDRE.combien));
  m.impacts = vises.flatMap(a => ctx.casesDe({ forme: 'croix', taille: 1 }, a.case!));
  m.cables = {};
  for (const id of m.relais) { const r = debout(ctx, id); if (r) m.cables[id] = cable(ctx, r.case!, boss.case!); }
  annoncerFoudre(ctx, 1);
}
function annoncerFoudre(ctx: ContexteBoss, dansTours: number): void {
  const cases = foudroyees(ctx), fils = Object.keys(memoire(ctx).cables).length;
  if (!cases.length) return;
  ctx.actions.annoncer({
    id: 'foudre', type: 'danger', cases, dansTours,
    texte: 'La foudre tombe ici à la prochaine manche : quitte ces cases.' + (fils ? ' Un relais grillé, et son câble s\'éteint.' : '')
  });
}
function foudroyer(ctx: ContexteBoss): void {
  const m = memoire(ctx), { actions, boss } = ctx, due = annonceDue(ctx, 'foudre');
  m.impacts = [];
  m.cables = {};
  if (!due) return;
  actions.effet('foudre', { de: boss.case!, vers: due.cases, texte: 'Krrr… KRAC !' });
  frapperCases(ctx, due.cases, FOUDRE.puissance, 'C', { raison: 'Le jus est passé' });
}

/** Un relais s'éteint : son câble aussi. */
function eteindre(ctx: ContexteBoss, id: string): void {
  const m = memoire(ctx), a = ctx.etat.boss!.annonces.find(x => x.id === 'foudre');
  m.relais = m.relais.filter(r => r !== id);
  if (!m.cables[id]) return;
  delete m.cables[id];
  if (!a) return;
  if (foudroyees(ctx).length) annoncerFoudre(ctx, a.tour - ctx.etat.manche); else retirerAnnonce(ctx, 'foudre');
}

// ---------------------------------------------------------------------------------------------------------------------
// Les trois étincelles
// ---------------------------------------------------------------------------------------------------------------------

/** Une étincelle se pose près du foyer, loin du dragon et hors de portée des bras. Faux : plus de place. */
function semer(ctx: ContexteBoss, ou: Case): boolean {
  const m = memoire(ctx), id = ctx.actions.invoquer(ETINCELLE, ou);
  if (!id) return false;
  m.auSol.push(id);
  horsJeu(ctx, id);
  interet(ctx, id, 0);
  arriver(ctx, debout(ctx, id)!);
  return true;
}
function clairieres(ctx: ContexteBoss): Case[] {
  const m = memoire(ctx), b = ctx.boss.case!, pas = marche(ctx, m.foyer), pres = parBrigade(ctx, CHUTE.pres), prises = [...artisans(ctx).map(a => a.case!), ...m.auSol.map(id => debout(ctx, id)?.case).filter(c => !!c)];
  const ok = (rayon: number, ecart: number) => autour(ctx, m.foyer, rayon, c => ctx.libre(c) && pas(c) < Infinity && distance(c, m.foyer) >= pres && prises.every(p => distance(p, c) >= 2) && distance(b, c) >= ecart);
  const bonnes = ok(parBrigade(ctx, CHUTE.loin), 5);
  return ctx.alea.melange(bonnes.length >= TROIS ? bonnes : ok(9, 2));
}
function lacherLEclair(ctx: ContexteBoss): void {
  const m = memoire(ctx), { actions, boss } = ctx;
  for (const id of m.relais.splice(0)) actions.retirer(id);
  m.impacts = [];
  m.cables = {};
  retirerAnnonce(ctx, 'foudre');
  actions.phase(2);
  actions.effet('foudre-lachee', { de: boss.case!, vers: [m.foyer], texte: 'Il a lâché l\'Éclair !' });
  actions.etat(boss.id, 'etourdi', 1);
  for (const c of espacer(clairieres(ctx), TROIS, 4)) semer(ctx, c);
  // Une salle trop étroite : ce qui n'a pas trouvé de place reste dans son ventre un moment.
  while (m.auSol.length + Object.values(m.portees).reduce((s, n) => s + n, 0) + m.rendues < TROIS - m.avalees.length) m.avalees.push(1);
}

/** Une étincelle a bougé : sur le foyer, elle y saute ; à côté d'un artisan, elle lui saute dans les bras. */
function arriver(ctx: ContexteBoss, e: Combattant): void {
  const m = memoire(ctx);
  if (!m.auSol.includes(e.id) || !e.case) return;
  if (surFoyer(ctx, e)) { ramasser(ctx, e.id); rendre(ctx, 1); return; }
  const a = artisans(ctx).find(k => distance(k.case!, e.case!) <= 1);
  if (a) prendre(ctx, a, e.id);
}
function ramasser(ctx: ContexteBoss, id: string): void {
  const m = memoire(ctx);
  m.auSol = m.auSol.filter(x => x !== id);
  ctx.actions.retirer(id);
}
function prendre(ctx: ContexteBoss, a: Combattant, id: string): void {
  const m = memoire(ctx), ou = debout(ctx, id)?.case;
  ctx.actions.effet('eclair-pris', { ...(ou ? { de: ou } : {}), vers: [a.case!], texte: 'Bzzt ! Une étincelle de moins pour lui' });
  ramasser(ctx, id);
  m.portees[a.id] = (m.portees[a.id] ?? 0) + 1;
}
function rendre(ctx: ContexteBoss, n: number): void {
  const m = memoire(ctx);
  m.rendues += n;
  ctx.actions.effet('flamme-foyer', { vers: m.cases, texte: 'Au foyer : ' + m.rendues + ' sur ' + TROIS });
  if (m.rendues >= TROIS) rallumer(ctx);
}
/** Le chemin d'un artisan, case par case : il prend ce qu'il frôle, il rend ce qu'il porte. */
function parcourir(ctx: ContexteBoss, a: Combattant, chemin: readonly Case[]): void {
  const m = memoire(ctx);
  for (const c of chemin) {
    for (const id of m.auSol.slice()) { const e = debout(ctx, id); if (e && distance(e.case!, c) <= 1) prendre(ctx, a, id); }
    const n = m.portees[a.id];
    if (n && contient(m.cases, c)) { delete m.portees[a.id]; rendre(ctx, n); }
    if (phase(ctx) !== 2) return;
  }
}

const elan = (ctx: ContexteBoss): number => { const m = memoire(ctx); return Math.max(1, parBrigade(ctx, COURSE.pas) - m.gloutonnerie - m.frein); };
/** L'étincelle au sol la plus proche de cette case, murs contournés. */
function plusPres(ctx: ContexteBoss, de: Case): Combattant | null {
  const pas = marche(ctx, de), par = (e: Combattant) => pas(e.case!);
  return memoire(ctx).auSol.map(id => debout(ctx, id)).filter(e => !!e).sort((a, b) => par(a) - par(b))[0] ?? null;
}
/** Le tour du dragon en phase 2 : droit sur la plus proche. À côté d'elle, il l'avale. */
function chasser(ctx: ContexteBoss): void {
  const m = memoire(ctx), { boss, actions } = ctx, proie = plusPres(ctx, boss.case!), pas = elan(ctx);
  m.frein = 0;
  if (!proie) return;
  if (!aEtat(boss, 'enracine')) approcher(ctx, boss.id, proie.case!, pas);
  arreter(ctx, boss.id);
  if (!m.auSol.includes(proie.id) || distance(proie.case!, boss.case!) > 1) return;
  actions.effet('avale-etincelle', { de: proie.case!, vers: [boss.case!], texte: 'Glou ! Une étincelle avalée' });
  ramasser(ctx, proie.id);
  m.avalees.push(COURSE.digere);
  m.gloutonnerie++;
  defi(ctx, 'aucune-avalee', false);
  allumer(ctx);
}
function recracher(ctx: ContexteBoss): void {
  const m = memoire(ctx);
  m.avalees = m.avalees.map(n => n - 1);
  for (const n of m.avalees.slice()) {
    const ou = n <= 0 ? clairieres(ctx)[0] : undefined;
    if (!ou) continue;
    ctx.actions.effet('eclair-recrache', { de: ctx.boss.case!, vers: [ou], texte: 'Hips ! Il recrache une étincelle' });
    if (semer(ctx, ou)) m.avalees.splice(m.avalees.indexOf(n), 1);
  }
}

// ---------------------------------------------------------------------------------------------------------------------
// Le court-circuit
// ---------------------------------------------------------------------------------------------------------------------

function rallumer(ctx: ContexteBoss): void {
  const m = memoire(ctx), { actions, boss, etat } = ctx;
  retirerAnnonce(ctx, 'proie');
  m.allume = etat.manche;
  actions.retirerCase(m.objet);
  m.objet = actions.poserCase(m.foyer, { aspect: 'foyer-lumiere', texte: 'Le foyer du premier four, rallumé. Quand le dragon fonce, un artisan posté ici l\'arrête net.', tours: 0, cases: m.cases });
  actions.phase(3);
  actions.effet('feu-du-premier-four', { de: m.foyer, vers: m.cases, texte: 'Court-circuit !' });
  actions.etat(boss.id, 'etourdi', 1);
}
const rueeAnnoncee = (ctx: ContexteBoss): boolean => ctx.etat.boss!.annonces.some(a => a.id === 'ruee');
function ruer(ctx: ContexteBoss): void {
  const m = memoire(ctx), { actions, boss } = ctx, depart = copieCase(boss.case!);
  if (!annonceDue(ctx, 'ruee')) return;
  const gardien = artisans(ctx).find(a => surFoyer(ctx, a));
  // Enraciné ou non : seul un artisan sur le foyer l'arrête.
  actions.retirerEtat(boss.id, 'enracine');
  actions.effet('ruee', { de: depart, vers: m.cases, texte: 'BZZZZT !' });
  approcher(ctx, boss.id, gardien?.case ?? m.foyer, 60);
  if (gardien) {
    actions.effet('choc-barrage', { vers: [boss.case!], texte: 'Arrêté net ! Il voit des chandelles.' });
    actions.etat(boss.id, 'etourdi', 1);
    if (++m.barrages >= 2) defi(ctx, 'deux-barrages', true);
  } else if (surFoyer(ctx, boss)) {
    actions.effet('recharge-neons', { vers: [boss.case!], texte: 'Rebranché ! Il se recharge.' });
    actions.soin(boss.id, pourcent(boss, RUEE.reprend));
    if (m.relais.length < TROIS) allumer(ctx);
  } else actions.effet('ruee-rate', { vers: [boss.case!], texte: 'Le passage est bouché : pas de courant pour lui' });
}
/** Celui que l'ordinateur envoie au foyer : le premier qui y est, sinon le plus proche. */
function gardienPrevu(ctx: ContexteBoss): Combattant | null {
  const pas = marche(ctx, memoire(ctx).foyer);
  return artisans(ctx).sort((a, b) => pas(a.case!) - pas(b.case!))[0] ?? null;
}

// ---------------------------------------------------------------------------------------------------------------------
// Ce que l'écran montre
// ---------------------------------------------------------------------------------------------------------------------

function montrer(ctx: ContexteBoss): void {
  const m = memoire(ctx), { actions, boss, etat } = ctx, n = phase(ctx), relais = m.relais.length, porteurs = artisans(ctx).filter(a => m.portees[a.id]);
  actions.jauge({
    id: 'relais', nom: 'Relais allumés', valeur: relais, max: n === 1 || relais ? TROIS : 0, couleur: NEON,
    texte: relais ? 'Tant qu\'il en reste un, le dragon ne prend que la moitié des dégâts. L\'Éclair en grille un d\'un coup ; sinon, trois coups.' : 'Plus un seul : tes coups portent à plein.'
  });
  actions.jauge({ id: 'etincelles', nom: 'Étincelles au foyer', valeur: m.rendues, max: n === 2 ? TROIS : 0, couleur: OR, texte: porteurs.length ? 'En route : ' + porteurs.map(a => a.nom).join(', ') : 'Passe à côté d\'une étincelle pour la prendre.' });
  actions.jauge({ id: 'elan', nom: 'Élan du dragon', valeur: elan(ctx), max: n === 2 ? parBrigade(ctx, COURSE.pas) : 0, couleur: NEON, texte: 'Les Pas qu\'il fera vers l\'étincelle la plus proche. Chaque sort qui le touche lui en coupe un.' });
  if (n === 3) {
    const k = (etat.manche - m.allume + RUEE.chaque - 1) % RUEE.chaque;
    actions.jauge({ id: 'ruee', nom: 'Ruée vers le foyer', valeur: k === 0 ? RUEE.chaque : k, max: RUEE.chaque, couleur: BRAISE, texte: 'Pleine : il fonce à la manche suivante. Un artisan sur le foyer l\'arrête net.' });
  }
  if (n === 2) {
    const proie = boss.case && plusPres(ctx, boss.case);
    if (proie) actions.annoncer({ id: 'proie', type: 'cible', cases: [proie.case!], dansTours: 0, texte: 'Le dragon file vers cette étincelle. Prends-la avant lui, ou frappe-le pour le ralentir.' });
    else retirerAnnonce(ctx, 'proie');
  }
  actions.consigne(n === 1 ? (relais ? 'Grille les relais avec tes sorts Éclair. Tout le reste, garde-le pour le dragon.' : 'Plus un relais ! Frappe le dragon avec tout, sauf l\'Éclair : aux trois quarts de ses Victuailles, il lâchera ce qu\'il a volé.')
    : n === 2 ? (porteurs[0] ? porteurs[0].nom + ' porte l\'Éclair : vite, au foyer !' : m.auSol.length ? 'Passe à côté d\'une étincelle pour la prendre, puis porte-la au foyer, avant que le dragon l\'avale.' : 'Il a tout avalé ! Patience : il recrache bientôt.')
      : rueeAnnoncee(ctx) ? 'Il va foncer vers le foyer ! Un artisan doit finir son tour dessus.' : relais ? 'Un relais le protège encore : grille-le, puis frappe en Éclair.' : 'L\'Éclair est avec toi : il fait double dégâts. Branche-toi avant ton plus gros sort !');
}

// ---------------------------------------------------------------------------------------------------------------------
// Le module
// ---------------------------------------------------------------------------------------------------------------------

/** Où court cet artisan en phase 2 : vers l'étincelle la plus proche s'il a les bras libres (ou si elle est moins loin que le foyer), sinon au foyer. */
function but(ctx: ContexteBoss, a: Combattant): { vers: Case; foyer: boolean } | null {
  const m = memoire(ctx), charge = m.portees[a.id] ?? 0, e = plusPres(ctx, a.case!), pas = marche(ctx, a.case!);
  if (e && (!charge || (pas(e.case!) < pas(m.foyer) && charge < TROIS - 1))) return { vers: e.case!, foyer: false };
  return charge ? { vers: m.foyer, foyer: true } : null;
}
function route(ctx: ContexteBoss, a: Combattant, vers: Case): Case[] {
  const d = marche(ctx, vers);
  return aEtat(a, 'enracine') ? [] : meilleurChemin(ctx, a.id, a.pas, c => -d(c));
}

export const eleClair: MecaniqueBoss = {
  id: 'ele-clair',
  preparer,
  debutManche(ctx) {
    const m = memoire(ctx), { actions, etat } = ctx, k = etat.manche - m.allume - 1;
    if (phase(ctx) === 1) {
      foudroyer(ctx);
      if ((etat.manche - 1) % FOUDRE.chaque === 0) menacer(ctx);
    } else if (phase(ctx) === 2) recracher(ctx);
    else {
      // Trois temps : il vise le foyer, il fonce (arrêté, il oublie sa foudre), la foudre tombe.
      foudroyer(ctx);
      const avant = m.barrages;
      ruer(ctx);
      if (k % RUEE.chaque === 0) actions.annoncer({ id: 'ruee', type: 'cible', cases: m.cases, dansTours: 1, texte: 'À la prochaine manche, il fonce ici pour se rebrancher. Un artisan posté sur le foyer l\'arrête net.' });
      else if (k % RUEE.chaque === 1 && m.barrages === avant) menacer(ctx);
    }
    montrer(ctx);
  },
  debutTour(ctx, c) {
    const m = memoire(ctx), n = m.portees[c.id];
    if (c.genre !== 'artisan') return;
    m.branche = m.servi = null;
    if (n) bonus(ctx, c.id, 'pas', -n, 1);
  },
  finTour(ctx, c) {
    const m = memoire(ctx);
    if (c.genre !== 'artisan') return;
    m.branche = null;
    if (rueeAnnoncee(ctx) && surFoyer(ctx, c)) ctx.actions.etat(c.id, 'plante', 2);
  },
  jouer(ctx) {
    if (phase(ctx) === 2) { chasser(ctx); montrer(ctx); }
    return false;
  },
  modifierDegats(ctx, infos) {
    const { cible, source, valeur } = infos, m = memoire(ctx), { boss } = ctx, n = phase(ctx);
    if (cible.camp !== 'monstres' || !valeur) return valeur;
    const eclair = estEclair(ctx, infos);
    if (cible.monstre === ETINCELLE) return { valeur: 0, raison: 'On ne frappe pas l\'Éclair' };
    if (cible.monstre === RELAIS) {
      if (source?.camp !== 'artisans') return 0;
      return eclair ? { valeur: cible.victuailles, raison: 'Grillé d\'un coup' } : { valeur: Math.min(cible.victuailles, Math.ceil(cible.victuaillesMax / TROIS)), raison: 'Un plomb sur trois' };
    }
    if (cible.id !== boss.id) return valeur;
    let v = valeur, raison = '';
    if (m.relais.length) {
      if (eclair && n === 1) return { valeur: 0, raison: 'L\'Éclair le nourrit' };
      v *= COUP.protege;
      raison = 'Protégé par un relais';
    } else if (eclair && n === 1) { v *= COUP.sature; raison = 'Il boit la moitié de l\'Éclair'; }
    if (eclair && n === 3) { v *= COUP.courtCircuit; raison = m.relais.length ? 'Court-circuit, mais un relais le protège' : 'Court-circuit'; }
    const reste = cible.victuailles - plancher(ctx);
    if (n < 3 && v > reste) { v = Math.max(0, reste); if (n === 2) raison = 'Il s\'accroche'; }
    return raison ? { valeur: v, raison } : v;
  },
  apresDegats(ctx, infos) {
    const { cible, source, sort, valeur, avant } = infos, m = memoire(ctx), { boss, actions } = ctx, n = phase(ctx);
    if (cible.monstre === RELAIS && source?.camp === 'artisans' && avant > 0) {
      m.utile = true;
      if (n === 1 && !cible.vivant && estEclair(ctx, infos)) { if (++m.grilles === TROIS) defi(ctx, 'trois-plombs', true); } else if (n === 1) m.grilles = -TROIS;
      return;
    }
    if (cible.id !== boss.id || !boss.vivant || source?.camp !== 'artisans' || !(avant > 0)) return;
    if (sort) { m.utile = true; m.touche = n === 2; }
    if (n !== 1) return;
    if (!valeur && m.relais.length && estEclair(ctx, infos)) {
      actions.effet('eclair-barre', { ...(source.case ? { de: source.case } : {}), vers: [boss.case!], texte: 'Slurp ! L\'Éclair le nourrit' });
      actions.soin(boss.id, Math.round(avant * COUP.soin));
    } else if (boss.victuailles <= plancher(ctx)) { lacherLEclair(ctx); montrer(ctx); }
  },
  apresSort(ctx, { lanceur }) {
    const m = memoire(ctx);
    if (lanceur.camp !== 'artisans') return;
    if (m.touche) m.frein++;
    if (m.utile && m.branche === lanceur.id) m.branche = null;
    m.touche = m.utile = false;
    montrer(ctx);
  },
  apresDeplacement(ctx, c, chemin) {
    if (phase(ctx) !== 2) return;
    if (c.monstre === ETINCELLE) { if (!memoire(ctx).auSol.includes(c.id)) return; arriver(ctx, c); } else if (c.genre === 'artisan') parcourir(ctx, c, chemin);
    else return;
    montrer(ctx);
  },
  // On ne le tue pas : à court de jus, il rétrécit en un petit néon.
  avantChute(ctx, c) {
    if (c.id !== ctx.boss.id) return;
    redimensionner(ctx, c.id, 0.7);
    ctx.actions.effet('neon-qui-gresille', { vers: [c.case!], texte: 'Bzz… ? Plus de jus. Il n\'est plus qu\'un petit néon.' });
  },
  apresChute(ctx, c, _par, ou) {
    const m = memoire(ctx), { actions } = ctx;
    if (c.id === ctx.boss.id) {
      for (const k of [...ctx.vivants('monstres')]) if (k.id !== c.id) actions.retirer(k.id, k.monstre === RELAIS ? 'Clic. Le relais s\'éteint' : 'Plus de courant : il rentre chez lui');
      return;
    }
    if (c.monstre === RELAIS) eteindre(ctx, c.id);
    const n = m.portees[c.id];
    if (n && ou) {
      delete m.portees[c.id];
      for (let i = 0; i < n; i++) if (!semer(ctx, ou)) m.avalees.push(1);
    }
    montrer(ctx);
  },
  actionsJoueur(ctx, a) {
    const m = memoire(ctx), n = phase(ctx);
    if (n === 2) {
      const b = but(ctx, a), chemin = b ? route(ctx, a, b.vers) : [];
      return [{
        id: 'courir', nom: b?.foyer ? 'Porter au foyer' : 'Courir vers l\'étincelle', cm: 0, disponible: chemin.length > 0,
        texte: (b?.foyer ? 'Tu files vers le foyer' : 'Tu files vers l\'étincelle la plus proche') + ' avec les Pas qu\'il te reste, et personne ne te retient au passage.',
        ...(chemin.length ? {} : { raison: !b ? 'Rien à prendre ni à porter' : a.pas > 0 ? 'Le chemin est bouché' : 'Plus de Pas' })
      }];
    }
    if (n !== 3) return [];
    const boutons = [{
      id: 'brancher', nom: 'Se brancher', cm: 0, disponible: m.servi !== a.id, texte: 'Ton prochain sort compte comme de l\'Éclair : double dégâts sur le dragon, et un relais grillé d\'un coup. Une fois par tour.',
      ...(m.servi === a.id ? { raison: m.branche === a.id ? 'Le courant passe déjà : frappe !' : 'Une fois par tour' } : {})
    }];
    if (!rueeAnnoncee(ctx)) return boutons;
    const libre = a.pas > 0 && !aEtat(a, 'enracine');
    return [...boutons, {
      id: 'tenir', nom: 'Tenir le foyer', cm: 0, disponible: libre, texte: 'Tu cours vers le foyer et tu n\'en bouges plus de ce tour. Posté dessus, tu arrêtes le dragon net.',
      ...(libre ? {} : { raison: surFoyer(ctx, a) ? 'Tu y es, tiens bon !' : 'Plus de Pas' })
    }];
  },
  agir(ctx, a, id) {
    const m = memoire(ctx), b = id === 'courir' ? but(ctx, a) : null;
    if (id === 'brancher') {
      m.branche = m.servi = a.id;
      ctx.actions.effet('eclair-branche', { de: m.foyer, vers: [a.case!] });
    } else if (id === 'tenir') {
      courir(ctx, a.id, route(ctx, a, m.foyer));
      arreter(ctx, a.id);
    } else if (b) courir(ctx, a.id, route(ctx, a, b.vers));
    else return { ok: false, raison: 'Rien à prendre ni à porter' };
    montrer(ctx);
    return { ok: true, evenements: [] };
  },
  conseilIA(ctx, a) {
    const m = memoire(ctx), n = phase(ctx);
    if (n === 2) return but(ctx, a) && a.pas > 0 ? 'courir' : null;
    if (n !== 3) return null;
    if (rueeAnnoncee(ctx) && a.pas > 0 && gardienPrevu(ctx)?.id === a.id) return 'tenir';
    return m.servi === a.id ? null : 'brancher';
  }
};

// L'Hyper-Hulotte (Les Îles Flottantes, « Le Point Culminant ») : une chouette qui compte les points. Surtout les tiens.
//
// La carte de fidélité. Dès le début, elle tamponne un artisan : il est Marqué, et toute sa troupe le vise d'abord. Quand il relance le même sort
// que la fois d'avant, elle gagne un point (deux en phase 2). À dix points, un bon d'achat : toute sa troupe reprend des Victuailles. On varie donc
// ses sorts, et on passe le tampon en finissant son tour à côté d'un autre artisan. Un sort qui retire les états l'efface, jusqu'à la manche suivante.
// Les îles. À la première manche, la crème monte et coupe la salle en quatre îles, reliées par des ponts de caramel. Un pont se fend au premier
// passage et casse au deuxième (qui s'arrête dessus prend un bain) ; le caramel reprend trois manches plus tard.
// Le vol. Toutes les 3 manches (2 en phase 2), son ombre annonce l'île où elle se posera à la manche suivante : la moins fréquentée. En se
// posant, elle souffle tout autour. Enracinée ou Lestée, elle ne décolle pas.
//
// Fiche attendue : le boss « hyper-hulotte » (2 phases).
// Défis (memoire.defis) : « jamais-dix » (pas un seul bon d'achat), « toujours-varier » (aucun artisan ne lance deux fois de suite le même sort),
// « deux-ponts » (au moins deux ponts debout à la fin).
import type { Case } from '../../types/commun';
import { copieCase, distance, meme } from '../base';
import type { Combattant, ContexteBoss, MecaniqueBoss } from '../types';
import {
  aEtat, annonceDue, artisans, attendu, autour, contient, debout, defi, dirVers, frapperCases, interet, marche, memoireDe, milieu, part, pourcent, terrainEn, voisines
} from './outils';

/** Points pour un bon d'achat, et ce qu'il rend, en % des Victuailles : à elle, à chacun des siens. */
const CARTE = { max: 10, elle: 10, siens: 40 };
const PONT = { passages: 2, reprend: 3, bain: 0.5 };
/** Manches entre deux annonces de vol, selon la phase, et le souffle à l'arrivée. */
const VOL = { premiere: 2, chaque: [3, 2] as const, rayon: 2, puissance: 1.1, pousse: 2 };
const VIOLET = '#8A5FB0', DIRS: Case[] = [[1, 0], [-1, 0], [0, 1], [0, -1]];

interface Pont { case: Case; objet: string; passages: number; /** Manche où il reprend ; 0 : il est debout. */ reprend: number }
interface Memoire {
  porteur: string | null;
  points: number;
  /** Dernier sort lancé par chaque artisan (id et nom). */
  derniers: Record<string, { id: string; nom: string }>;
  /** Le croisement des quatre bras de crème, et les ponts. */
  centre: Case;
  ponts: Pont[];
  vol: Case | null;
}
const memoire = (ctx: ContexteBoss): Memoire => memoireDe<Memoire>(ctx, { porteur: null, points: 0, derniers: {}, centre: [0, 0], ponts: [], vol: null });
const double = (ctx: ContexteBoss): boolean => ctx.etat.boss!.phase >= 2;

// ---------------------------------------------------------------------------------------------------------------------
// Les îles et leurs ponts
// ---------------------------------------------------------------------------------------------------------------------

/** L'île d'une case, de 0 à 3. */
const ile = (ctx: ContexteBoss, c: Case): number => { const [x, y] = memoire(ctx).centre; return (c[0] > x ? 1 : 0) + (c[1] > y ? 2 : 0); };

function dresser(ctx: ContexteBoss, p: Pont): void {
  p.passages = 0;
  p.reprend = 0;
  ctx.actions.terrain(p.case, 'sol');
  p.objet = ctx.actions.poserCase(p.case, { aspect: 'pont-de-caramel', texte: 'Un pont de caramel. Il se fend au premier passage, et casse au deuxième.', tours: 0 });
}
/** La crème monte : une croix au milieu de la salle, un pont par bras, et un de plus vers chaque terre qui serait coupée du reste. */
function inonder(ctx: ContexteBoss): void {
  const m = memoire(ctx), { actions, boss } = ctx, centre = milieu(ctx), avant = marche(ctx, boss.case!), tous = (): Combattant[] => [...ctx.vivants('artisans'), ...ctx.vivants('monstres')];
  const sol = ctx.casesDe({ forme: 'terrain', taille: 0 }, centre).filter(c => avant(c) < Infinity), croix = sol.filter(c => c[0] === centre[0] || c[1] === centre[1]);
  const batir = (c: Case) => m.ponts.push({ case: copieCase(c), objet: '', passages: 0, reprend: 0 }), pont = (c: Case) => m.ponts.some(p => meme(p.case, c));
  m.centre = centre;
  for (const d of DIRS) {
    // Au milieu du bras, là où il y a vraiment deux rives.
    const bras = croix.filter(c => !meme(c, centre) && meme(dirVers(centre, c), d)), loin = 1 + bras.length / 2, rives = (c: Case): Case[] => [[c[0] + d[1], c[1] + d[0]], [c[0] - d[1], c[1] - d[0]]];
    const place = bras.filter(c => distance(c, centre) > 1 && rives(c).every(r => contient(sol, r))).sort((a, b) => Math.abs(distance(a, centre) - loin) - Math.abs(distance(b, centre) - loin))[0];
    if (place) batir(place);
  }
  const creme = croix.filter(c => !pont(c));
  let terres = sol.filter(c => !contient(creme, c));
  actions.effet('creme-monte', { vers: creme, texte: 'La crème monte ! Il ne reste que des îles.' });
  for (const k of tous()) if (contient(creme, k.case)) actions.teleporter(k.id, autour(ctx, k.case!, 8, c => ctx.libre(c) && contient(terres, c) && !pont(c))[0] ?? k.case!);
  for (const c of creme) actions.terrain(c, 'vide');
  for (;;) {
    const pas = marche(ctx, boss.case!), perdue = terres.find(c => pas(c) === Infinity);
    if (!perdue) break;
    const la = marche(ctx, perdue), terre = terres.filter(c => la(c) < Infinity);
    // Un recoin de rien du tout passe sous la crème ; une vraie île a droit à son pont.
    if (terre.length < 5 && !tous().some(k => contient(terre, k.case))) { for (const c of terre) actions.terrain(c, 'vide'); terres = terres.filter(c => !contient(terre, c)); continue; }
    const bord = creme.filter(c => terrainEn(ctx, c) === 'vide' && voisines(c).some(v => contient(terre, v))), passage = bord.find(c => voisines(c).some(v => pas(v) < Infinity));
    if (!bord.length) break;
    actions.terrain(passage ?? bord[0]!, 'sol');
    if (passage) batir(passage); else terres.push(bord[0]!);
  }
  for (const p of m.ponts) dresser(ctx, p);
}
function casser(ctx: ContexteBoss, p: Pont): void {
  const { actions } = ctx, c = [...ctx.vivants('artisans'), ...ctx.vivants('monstres')].find(k => meme(k.case, p.case));
  actions.retirerCase(p.objet);
  p.reprend = ctx.etat.manche + PONT.reprend;
  actions.effet('verre-caramel', { vers: [p.case], texte: 'Crac ! Le pont casse !' });
  if (c) {
    const rive = autour(ctx, p.case, 6, k => ctx.libre(k) && !memoire(ctx).ponts.some(q => meme(q.case, k)))[0];
    if (rive) actions.teleporter(c.id, rive);
    if (c.camp === 'artisans') actions.degats(c.id, PONT.bain, 'E', { puissance: true, raison: 'Tombé dans la crème' });
  }
  actions.terrain(p.case, 'vide');
}
function passerPont(ctx: ContexteBoss, chemin: readonly Case[]): void {
  for (const p of memoire(ctx).ponts) {
    if (p.reprend || !contient(chemin.slice(1), p.case)) continue;
    if (++p.passages >= PONT.passages) { casser(ctx, p); continue; }
    ctx.actions.retirerCase(p.objet);
    p.objet = ctx.actions.poserCase(p.case, { aspect: 'pont-de-caramel-fendu', texte: 'Un pont de caramel fendu. Au prochain passage, il casse.', tours: 0 });
  }
}

// ---------------------------------------------------------------------------------------------------------------------
// Le vol
// ---------------------------------------------------------------------------------------------------------------------

/** Vise l'île la moins fréquentée, au plus près de son milieu. */
function viser(ctx: ContexteBoss): void {
  const m = memoire(ctx), b = ctx.boss.case!, A = artisans(ctx), iles = [0, 1, 2, 3].map(i => ({ i, cases: ctx.casesDe({ forme: 'terrain', taille: 0 }, b).filter(c => ctx.libre(c) && ile(ctx, c) === i && !m.ponts.some(p => meme(p.case, c))) }));
  const choix = ctx.alea.melange(iles.filter(k => k.i !== ile(ctx, b) && k.cases.length >= 9)).sort((x, y) => A.filter(a => ile(ctx, a.case!) === x.i).length - A.filter(a => ile(ctx, a.case!) === y.i).length)[0];
  if (!choix) return;
  const moyen = (k: 0 | 1) => choix.cases.reduce((s, c) => s + c[k], 0) / choix.cases.length, mx = moyen(0), my = moyen(1);
  m.vol = copieCase(choix.cases.sort((c, d) => Math.abs(c[0] - mx) + Math.abs(c[1] - my) - Math.abs(d[0] - mx) - Math.abs(d[1] - my))[0]!);
  ctx.actions.annoncer({ id: 'vol', type: 'danger', cases: ctx.casesDe({ forme: 'rond', taille: VOL.rayon }, m.vol), dansTours: 1, texte: 'Son ombre se pose ici à la prochaine manche. Prends un pont pour l\'attendre, mais pas sous ses ailes !' });
}
function voler(ctx: ContexteBoss): void {
  const m = memoire(ctx), { boss, actions } = ctx, ou = m.vol;
  annonceDue(ctx, 'vol');
  m.vol = null;
  if (!ou) return;
  if (aEtat(boss, 'enracine', 'pesant')) { actions.effet('vent-rate', { vers: [boss.case!], texte: 'Elle bat des ailes, et reste clouée là.' }); return; }
  actions.effet('vent-envol', { de: boss.case!, vers: [ou], texte: 'Hou-hou !' });
  actions.teleporter(boss.id, ou);
  const zone = ctx.casesDe({ forme: 'rond', taille: VOL.rayon }, boss.case!);
  for (const a of frapperCases(ctx, zone, VOL.puissance, 'S', { raison: 'Soufflé par ses ailes' })) if (a.vivant && a.case) actions.pousser(a.id, dirVers(boss.case!, a.case), VOL.pousse);
}

// ---------------------------------------------------------------------------------------------------------------------
// La carte de fidélité
// ---------------------------------------------------------------------------------------------------------------------

/** Le client tamponné, ou null si l'on a effacé sa marque. */
function porteur(ctx: ContexteBoss): Combattant | null { const a = debout(ctx, memoire(ctx).porteur); return a && aEtat(a, 'marque') ? a : null; }
function tamponner(ctx: ContexteBoss, a: Combattant | null | undefined, texte: string): void {
  const m = memoire(ctx), { actions } = ctx;
  if (m.porteur) { actions.retirerEtat(m.porteur, 'marque'); interet(ctx, m.porteur, 1); }
  m.porteur = a?.id ?? null;
  if (!a?.case) return;
  actions.etat(a.id, 'marque', 0);
  interet(ctx, a.id, 1.6);
  actions.effet('page-tampon', { vers: [a.case], texte });
}
function compter(ctx: ContexteBoss, a: Combattant, sort: { id: string; nom: string }): void {
  const m = memoire(ctx), { actions, boss } = ctx, encore = m.derniers[a.id]?.id === sort.id;
  m.derniers[a.id] = { id: sort.id, nom: sort.nom };
  if (!encore) return;
  defi(ctx, 'toujours-varier', false);
  if (a.id !== porteur(ctx)?.id || !boss.vivant) return;
  const n = double(ctx) ? 2 : 1;
  m.points += n;
  actions.effet('ticket-point', { de: a.case ?? boss.case!, vers: [boss.case!], texte: 'Encore le même sort ! ' + (n > 1 ? 'Deux points !' : 'Un point !') });
  if (m.points < CARTE.max) return;
  m.points = 0;
  defi(ctx, 'jamais-dix', false);
  const troupe = ctx.vivants('monstres');
  actions.effet('caisse-bon', { vers: troupe.map(c => c.case!), texte: 'Bon d\'achat ! Toute la troupe se sert !' });
  for (const c of troupe) actions.soin(c.id, pourcent(c, c.id === boss.id ? CARTE.elle : CARTE.siens));
}
function montrer(ctx: ContexteBoss): void {
  const m = memoire(ctx), { actions } = ctx, a = porteur(ctx), dernier = a && m.derniers[a.id], seul = artisans(ctx).length < 2;
  actions.jauge({
    id: 'points', nom: 'Points de fidélité', valeur: m.points, max: CARTE.max, couleur: VIOLET,
    texte: dernier ? 'Dernier sort de ' + a.nom + ' : ' + dernier.nom + '. Le même encore une fois, et elle gagne ' + (double(ctx) ? 'deux points.' : 'un point.') : 'À ' + CARTE.max + ' points, un bon d\'achat soigne toute sa troupe.'
  });
  actions.consigne(!a ? 'Elle a perdu son client fidèle : elle en tamponnera un autre à la prochaine manche.' : seul ? 'Un coup de tampon ! Ne lance jamais deux fois de suite le même sort, sinon elle marque des points.'
    : a.nom + ' porte le tampon : change de sort à chaque fois, ou finis ce tour-là à côté d\'un ami, qui le prendra.');
  defi(ctx, 'deux-ponts', m.ponts.filter(p => !p.reprend).length >= 2);
}

export const hyperHulotte: MecaniqueBoss = {
  id: 'hyper-hulotte',
  preparer(ctx) {
    defi(ctx, 'jamais-dix', true);
    defi(ctx, 'toujours-varier', true);
    montrer(ctx);
  },
  debutManche(ctx) {
    const m = memoire(ctx), { manche } = ctx.etat;
    if (manche === 1) inonder(ctx);
    if (!porteur(ctx)) tamponner(ctx, ctx.alea.choix(artisans(ctx)), 'Clac ! Un coup de tampon !');
    for (const p of m.ponts) if (p.reprend && manche >= p.reprend) { dresser(ctx, p); ctx.actions.effet('sucre-pont', { vers: [p.case], texte: 'Le caramel reprend.' }); }
    voler(ctx);
    if (ctx.boss.vivant && manche >= VOL.premiere && (manche - VOL.premiere) % VOL.chaque[double(ctx) ? 1 : 0] === 0) viser(ctx);
    montrer(ctx);
  },
  finTour(ctx, c) {
    if (c.id !== porteur(ctx)?.id || !c.case) return;
    const ami = artisans(ctx).find(a => a.id !== c.id && contient(voisines(c.case!), a.case));
    if (ami) { tamponner(ctx, ami, 'À toi le tampon !'); montrer(ctx); }
  },
  apresDeplacement(ctx, c, chemin) {
    if (c.id !== ctx.boss.id && ctx.boss.vivant) { passerPont(ctx, chemin); montrer(ctx); }
  },
  apresSort(ctx, { lanceur, sort }) {
    if (lanceur.genre !== 'artisan') return;
    compter(ctx, lanceur, sort);
    montrer(ctx);
  },
  apresDegats(ctx, { cible }) { if (cible.id === ctx.boss.id && cible.vivant && part(cible) <= 0.5 && !double(ctx)) { ctx.actions.phase(2); montrer(ctx); } },
  apresChute(ctx) { if (ctx.boss.vivant) montrer(ctx); },
  demain: ctx => (aEtat(ctx.boss, 'enracine', 'pesant') ? null : attendu(memoire(ctx).vol))
};

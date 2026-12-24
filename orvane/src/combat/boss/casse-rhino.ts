// Le Géant Casse-Rhino (La Steppe-Tartare, « Le Casse du Siècle ») : un rhinocéros en tôle, avec deux rouleaux de tirage à la place des yeux.
//
// Le tirage. À la fin de chacun de ses tours, ses yeux tirent l'attaque qui ouvrira son tour suivant, et les cases visées se voient tout de suite :
// chaque artisan a un tour pour réagir. Trois figures, qui sortent chacune une fois avant de revenir : charge, piétinement (tout à deux cases de
// lui, rochers compris), prix surprise. À la moitié de ses Victuailles, il en tire deux à la fois. Si on le pousse, sa visée le suit.
// La charge. Il fonce droit devant lui, jusqu'au premier rocher ou au bord. S'il n'a touché aucun artisan et finit dans un rocher, il
// s'assomme : il y laisse des Victuailles, perd son tour et ne prépare rien. S'il a touché quelqu'un, le choc est amorti ; le rocher casse quand même.
// Le torchon. Il vise le côté de l'artisan le plus proche ; « Agiter le torchon » (1 CM, de n'importe où) tourne sa charge du côté de qui l'agite.
// Le prix surprise. Un gros lot tombe sur un artisan : un rocher de plus. Une pochette-surprise en sort, et rend des Victuailles à qui la bat.
//
// Fiches attendues : le boss « casse-rhino » (2 phases, sans Rideau : on s'écarte de lui sans rien perdre) et « pochette-surprise ».
// Défis (memoire.defis) : « trois-chocs » (assommé trois fois), « jamais-charge » (aucun artisan touché par une charge), « rochers-debout » (un
// seul rocher brisé au plus ; les gros lots ne comptent pas).
import type { Case } from '../../types/commun';
import { copieCase, distance, meme } from '../base';
import type { Combattant, ContexteBoss, MecaniqueBoss } from '../types';
import {
  aEtat, artisans, autour, contient, debout, defi, dirVers, frapperCases, memoireDe, milieu, parBrigade, part, plusProche, pourcent,
  regarder, retirerAnnonce, terrainEn, voisines
} from './outils';

type Figure = 'charge' | 'sabots' | 'lot';
const FIGURES: readonly Figure[] = ['charge', 'sabots', 'lot'];
/** Force des attaques, en coups du boss. */
const FORCE = { charge: 1.7, sabots: 1.1, lot: 0.9 };
const SABOTS = { rayon: 2, pas: 1 };
/** Ce que lui coûte un rocher en plein nez, en % de ses Victuailles, et le nombre de chocs du défi. */
const CHOC = { perte: 8, defi: 3 };
/** Rochers voulus au début, ceux de la salle compris ; un décor plus grand que `taille` cases est un mur ; cases autour du centre où l'on en ajoute. */
const ROCHERS = { debut: 8, taille: 4, rayon: 8 };
/** Rochers brisés que permet le défi « rochers-debout ». */
const CASSE = 1;
/** Gros lots par tirage et pochettes debout au plus, de 1 à 4 artisans ; gros lots debout au plus ; Victuailles rendues par une pochette, en %. */
const LOTS = [1, 1, 2, 2] as const, POCHETTES = [1, 1, 2, 3] as const, LOTS_DEBOUT = 4, BONBON = 8;
const TORCHON = 1, POCHETTE = 'pochette-surprise';
const GRIS = '#8C969C', ORANGE = '#E0A02E', DIRS: Case[] = [[1, 0], [-1, 0], [0, 1], [0, -1]];

/** `mur` : un décor de la salle, qui barre aussi la vue ; brisé, il devient du sol. */
interface Obstacle { case: Case; objet: string; lot: boolean; mur: boolean }
interface Memoire {
  obstacles: Obstacle[];
  /** Combien de rochers au début. */
  depart: number;
  /** Ce que ses yeux ont tiré pour son prochain tour, et les figures qui restent à sortir. */
  tirage: Figure[];
  sac: Figure[];
  /** La direction de sa charge, et les cases sur lesquelles tomberont les gros lots. */
  sens: Case;
  lots: Case[];
  /** La manche où tout cela part. */
  manche: number;
  pochettes: string[];
  chocs: number;
  /** Rochers brisés, sans compter les gros lots. */
  casses: number;
  /** Assommé, jusqu'à son prochain tour. */
  sonne: boolean;
}
const memoire = (ctx: ContexteBoss): Memoire =>
  memoireDe<Memoire>(ctx, { obstacles: [], depart: 0, tirage: [], sac: ['charge'], sens: [0, 1], lots: [], manche: 0, pochettes: [], chocs: 0, casses: 0, sonne: false });

// ---------------------------------------------------------------------------------------------------------------------
// Les rochers et les gros lots
// ---------------------------------------------------------------------------------------------------------------------

/** Une case dont les huit voisines sont dégagées : un obstacle n'y ferme aucun passage. */
function degagee(ctx: ContexteBoss, c: Case): boolean {
  for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) {
    const k: Case = [c[0] + x, c[1] + y];
    if (terrainEn(ctx, k) !== 'sol' || memoire(ctx).obstacles.some(o => meme(o.case, k))) return false;
  }
  return ctx.libre(c);
}
function dresser(ctx: ContexteBoss, c: Case, lot: boolean): void {
  const mur = terrainEn(ctx, c) === 'plein', objet = ctx.actions.poserCase(c, {
    aspect: lot ? 'gros-lot-colis' : mur ? 'rocher-de-la-salle' : 'butte-rocher', tours: 0, bloque: true,
    texte: (lot ? 'Un gros lot : un lave-linge à pédales.' : 'Un rocher.') + ' Si le Casse-Rhino charge dedans sans toucher d\'artisan, il s\'assomme.'
  });
  memoire(ctx).obstacles.push({ case: copieCase(c), objet, lot, mur });
}
function briser(ctx: ContexteBoss, o: Obstacle): void {
  const m = memoire(ctx), bloc = [o];
  if (!m.obstacles.includes(o)) return;
  // Un décor de plusieurs cases casse d'un seul coup
  if (o.mur) for (const k of bloc) bloc.push(...m.obstacles.filter(v => v.mur && !bloc.includes(v) && distance(v.case, k.case) === 1));
  for (const k of bloc) { ctx.actions.retirerCase(k.objet); if (k.mur) ctx.actions.terrain(k.case, 'sol'); }
  m.obstacles = m.obstacles.filter(k => !bloc.includes(k));
  if (!o.lot && ++m.casses > CASSE) defi(ctx, 'rochers-debout', false);
}
/** Les décors de la salle qui tiennent en quelques cases : ce sont aussi des rochers. Les murs, plus grands, n'en sont pas. */
function decors(ctx: ContexteBoss): Case[] {
  const vus = new Set<string>(), out: Case[] = [];
  ctx.etat.carte.lignes.forEach((l, y) => [...l].forEach((_, x) => {
    if (vus.has(x + ',' + y) || terrainEn(ctx, [x, y]) !== 'plein') return;
    const bloc: Case[] = [[x, y]];
    vus.add(x + ',' + y);
    for (const c of bloc) for (const v of voisines(c)) if (!vus.has(v.join()) && terrainEn(ctx, v) === 'plein') { vus.add(v.join()); bloc.push(v); }
    if (bloc.length <= ROCHERS.taille) out.push(...bloc);
  }));
  return out;
}
/** Les décors isolés de la salle sont des rochers ; on complète. Chaque nouveau a si possible sa rangée et sa colonne : où que soit le rhinocéros, il y en a souvent un en face de lui. */
function semerRochers(ctx: ContexteBoss): void {
  const { carte, depart } = ctx.etat, departs = carte.departs[depart]!.artisans, m = memoire(ctx);
  for (const c of decors(ctx)) dresser(ctx, c, false);
  const bonnes = ctx.alea.melange(autour(ctx, milieu(ctx), ROCHERS.rayon, c => degagee(ctx, c) && distance(c, ctx.boss.case!) > 1 && departs.every(d => distance(d, c) > 1)));
  const seul = (c: Case, ecart: number) => degagee(ctx, c) && m.obstacles.every(o => distance(o.case, c) > ecart);
  for (const c of bonnes) if (m.obstacles.length < ROCHERS.debut && seul(c, 3) && m.obstacles.every(o => o.case[0] !== c[0] && o.case[1] !== c[1])) dresser(ctx, c, false);
  for (const c of bonnes) if (m.obstacles.length < ROCHERS.debut && seul(c, 2)) dresser(ctx, c, false);
  m.depart = m.obstacles.length;
}

// ---------------------------------------------------------------------------------------------------------------------
// Viser
// ---------------------------------------------------------------------------------------------------------------------

/** Sa course dans cette direction : les cases foulées, et l'obstacle qui l'arrête s'il y en a un. */
function course(ctx: ContexteBoss, dir: Case): { cases: Case[]; mur: Obstacle | null } {
  const { obstacles } = memoire(ctx), cases: Case[] = [];
  for (let c = ctx.boss.case!; ;) {
    c = [c[0] + dir[0], c[1] + dir[1]];
    const mur = obstacles.find(o => meme(o.case, c));
    if (mur) return { cases, mur };
    if (terrainEn(ctx, c) !== 'sol') return { cases, mur: null };
    cases.push(c);
  }
}
const sabots = (ctx: ContexteBoss): Case[] => autour(ctx, ctx.boss.case!, SABOTS.rayon, c => terrainEn(ctx, c) === 'sol' && !meme(c, ctx.boss.case));
const sousLot = (ctx: ContexteBoss, centre: Case): Case[] => [centre, ...voisines(centre).filter(c => terrainEn(ctx, c) === 'sol')];

/** Montre tout ce qui se prépare, depuis l'endroit où il se tient maintenant. */
function viser(ctx: ContexteBoss): void {
  const m = memoire(ctx), { actions, boss, etat } = ctx, dansTours = Math.max(0, m.manche - etat.manche);
  if (m.tirage.includes('charge')) {
    const { cases, mur } = course(ctx, m.sens);
    regarder(ctx, boss.id, [boss.case![0] + m.sens[0], boss.case![1] + m.sens[1]]);
    actions.annoncer({
      id: 'charge', type: 'danger', dansTours, cases: mur ? [...cases, mur.case] : cases,
      texte: mur ? 'Charge ! Personne sur sa ligne : un ' + (mur.lot ? 'gros lot' : 'rocher') + ' l\'attend au bout.' : 'Charge ! Quitte sa ligne, ou agite ton torchon du côté d\'un rocher.'
    });
  }
  if (m.tirage.includes('sabots')) actions.annoncer({ id: 'sabots', type: 'danger', dansTours, cases: sabots(ctx), texte: 'Piétinement ! Éloigne-toi à trois cases de lui. Les rochers n\'y survivront pas.' });
  if (m.tirage.includes('lot')) actions.annoncer({ id: 'lot', type: 'danger', dansTours, cases: m.lots.flatMap(c => sousLot(ctx, c)), texte: 'Prix surprise ! Un gros lot tombe ici : pousse-toi.' });
  montrer(ctx);
}
function tirer(ctx: ContexteBoss): void {
  const m = memoire(ctx), { boss, actions, alea, etat } = ctx, A = artisans(ctx), proie = plusProche(A, boss.case!);
  if (!proie) return;
  for (let n = etat.boss!.phase >= 2 ? 2 : 1; n > 0; n--) {
    // Le sac se vide avant de se remplir ; jamais deux fois la même figure à la fois.
    if (!m.sac.some(f => !m.tirage.includes(f))) m.sac.push(...alea.melange(FIGURES.filter(f => !m.tirage.includes(f))));
    m.tirage.push(...m.sac.splice(m.sac.findIndex(f => !m.tirage.includes(f)), 1));
  }
  m.manche = etat.manche + 1;
  const vers = dirVers(boss.case!, proie.case!), fond = (d: Case) => course(ctx, d).cases.length;
  m.sens = fond(vers) ? vers : DIRS.reduce((a, b) => (fond(b) > fond(a) ? b : a));
  m.lots = m.tirage.includes('lot') ? alea.melange(A).slice(0, parBrigade(ctx, LOTS)).map(a => copieCase(a.case!)) : [];
  actions.effet('ding-tirage', { vers: [boss.case!], texte: 'Ding ! ' + m.tirage.map(f => ({ charge: 'Charge', sabots: 'Piétinement', lot: 'Prix surprise' })[f]).join(' et ') + ' !' });
  viser(ctx);
}

// ---------------------------------------------------------------------------------------------------------------------
// Frapper
// ---------------------------------------------------------------------------------------------------------------------

function pietiner(ctx: ContexteBoss): void {
  const cases = sabots(ctx), brises = memoire(ctx).obstacles.filter(o => contient(cases, o.case));
  ctx.actions.effet('boum-sabots', { de: ctx.boss.case!, vers: cases, texte: brises.length ? 'Badaboum ! Du gravier !' : 'Badaboum !' });
  for (const o of brises) briser(ctx, o);
  for (const c of frapperCases(ctx, cases, FORCE.sabots, 'T', { raison: 'Piétiné' })) ctx.actions.retrait(c.id, 'pas', SABOTS.pas);
}
/** Les gros lots tombent, hors de la course déjà annoncée ; une pochette sort de chacun, s'il n'y en a pas déjà trop. */
function livrer(ctx: ContexteBoss, lots: readonly Case[], chemin: readonly Case[]): void {
  const m = memoire(ctx), { actions } = ctx;
  actions.effet('prix-surprise', { vers: [...lots], texte: 'Félicitations !' });
  frapperCases(ctx, lots.flatMap(c => sousLot(ctx, c)), FORCE.lot, 'T', { raison: 'Un lave-linge sur la tête' });
  for (const centre of lots) {
    const place = m.obstacles.filter(o => o.lot).length < LOTS_DEBOUT ? autour(ctx, centre, 3, c => degagee(ctx, c) && !contient(chemin, c))[0] : undefined;
    if (place) dresser(ctx, place, true);
    m.pochettes = m.pochettes.filter(id => debout(ctx, id));
    const sortie = m.pochettes.length < parBrigade(ctx, POCHETTES) ? autour(ctx, centre, 3, c => ctx.libre(c) && !contient(chemin, c))[0] : undefined, id = sortie ? actions.invoquer(POCHETTE, sortie) : null;
    if (id) m.pochettes.push(id);
  }
}
function charger(ctx: ContexteBoss): void {
  const m = memoire(ctx), { actions, boss } = ctx, { cases, mur } = course(ctx, m.sens), depart = copieCase(boss.case!);
  if (aEtat(boss, 'enracine')) { actions.effet('rate-charge', { vers: [depart], texte: 'Il gratte, il gratte… et il reste là.' }); return; }
  actions.effet('charge-corne', { de: depart, vers: cases, texte: 'Tout doit disparaître !' });
  const touche = frapperCases(ctx, cases, FORCE.charge, 'T', { raison: 'Chargé' }).some(c => c.genre === 'artisan');
  if (touche) defi(ctx, 'jamais-charge', false);
  if (!boss.vivant) return;
  // Le passage se libère : les pochettes finissent en confettis, les autres sont écartés.
  for (const c of [...ctx.vivants('artisans'), ...ctx.vivants('monstres')]) {
    if (c.id === boss.id || !contient(cases, c.case)) continue;
    if (m.pochettes.includes(c.id)) { actions.retirer(c.id, 'Des confettis !'); continue; }
    const place = autour(ctx, c.case!, 6, k => ctx.libre(k) && !contient(cases, k))[0];
    if (place) actions.teleporter(c.id, place);
  }
  actions.deplacer(boss.id, cases);
  // Un piège l'a peut-être arrêté en route.
  if (!boss.vivant || !mur || distance(boss.case!, mur.case) !== 1) return;
  briser(ctx, mur);
  if (touche) { actions.effet('boum-gravier', { vers: [mur.case], texte: 'Choc amorti : le rocher casse, pas lui.' }); return; }
  m.sonne = true;
  if (++m.chocs >= CHOC.defi) defi(ctx, 'trois-chocs', true);
  actions.effet('choc-nez', { de: depart, vers: [mur.case], texte: 'BONG ! En plein dans le nez !' });
  actions.etat(boss.id, 'etourdi', 1);
  actions.degats(boss.id, pourcent(boss, CHOC.perte), 'T', { raison: 'Le nez dans le décor' });
}

// ---------------------------------------------------------------------------------------------------------------------
// Dire
// ---------------------------------------------------------------------------------------------------------------------

function consigne(ctx: ContexteBoss): string {
  const m = memoire(ctx), dit: string[] = [];
  if (m.sonne) return 'Il est assommé, et rien ne se prépare : approche, et frappe !';
  if (m.tirage.includes('charge')) dit.push(course(ctx, m.sens).mur ? 'Charge : que personne ne reste sur sa ligne, et il s\'assomme.' : 'Charge : quitte sa ligne, ou agite ton torchon du côté d\'un rocher.');
  if (m.tirage.includes('sabots')) dit.push('Piétinement : recule à trois cases de lui.');
  if (m.tirage.includes('lot')) dit.push('Prix surprise : quitte les cases où tombe le gros lot.');
  return dit.join(' ') || 'Ses yeux tournent : à la fin de son tour, regarde ce qu\'il prépare.';
}
function montrer(ctx: ContexteBoss): void {
  const m = memoire(ctx), { actions } = ctx, lots = m.obstacles.filter(o => o.lot).length, rochers = m.obstacles.length - lots;
  actions.jauge({
    id: 'chocs', nom: 'Bosses sur le nez', valeur: Math.min(m.chocs, CHOC.defi), max: CHOC.defi, couleur: ORANGE,
    texte: 'Assommé ' + m.chocs + ' fois. Chaque choc contre un rocher lui coûte ' + CHOC.perte + ' % de ses Victuailles et un tour.'
  });
  actions.jauge({
    id: 'rochers', nom: 'Rochers et gros lots', valeur: m.obstacles.length, max: m.depart + LOTS_DEBOUT, couleur: GRIS,
    texte: 'Encore debout : ' + rochers + (rochers > 1 ? ' rochers' : ' rocher') + ' et ' + lots + (lots > 1 ? ' gros lots.' : ' gros lot.') + ' Chacun ne sert qu\'une fois.'
  });
  actions.consigne(consigne(ctx));
}

/** Ce que donnerait le torchon agité d'ici : la nouvelle direction, ou la raison qui l'empêche. */
function torchon(ctx: ContexteBoss, a: Combattant): { sens: Case; mur: Obstacle | null; dessus: boolean; non?: string } {
  const m = memoire(ctx), sens = dirVers(ctx.boss.case!, a.case!), { cases, mur } = course(ctx, sens), r = { sens, mur, dessus: contient(cases, a.case) };
  if (meme(sens, m.sens)) return { ...r, non: 'Il regarde déjà de ton côté' };
  if (artisans(ctx).some(b => b.id !== a.id && contient(cases, b.case))) return { ...r, non: 'Un autre artisan serait sur sa route' };
  return r;
}

// ---------------------------------------------------------------------------------------------------------------------
// Le module
// ---------------------------------------------------------------------------------------------------------------------

export const casseRhino: MecaniqueBoss = {
  id: 'casse-rhino',
  preparer(ctx) {
    semerRochers(ctx);
    defi(ctx, 'trois-chocs', false);
    defi(ctx, 'jamais-charge', true);
    defi(ctx, 'rochers-debout', true);
    montrer(ctx);
  },
  // Son tour a pu être retardé : ce qu'il prépare reste affiché jusqu'à ce qu'il parte.
  debutManche(ctx) { if (memoire(ctx).tirage.length) viser(ctx); },
  debutTour(ctx, c) {
    const m = memoire(ctx), { boss, actions } = ctx;
    if (c.id !== boss.id) return;
    const tirage = m.tirage.splice(0), lots = m.lots.splice(0);
    m.sonne = false;
    for (const id of FIGURES) retirerAnnonce(ctx, id);
    if (tirage.length && aEtat(boss, 'etourdi')) actions.effet('rate-tirage', { vers: [boss.case!], texte: 'Ses yeux tournent dans le vide.' });
    else {
      if (tirage.includes('sabots')) pietiner(ctx);
      if (tirage.includes('lot')) livrer(ctx, lots, tirage.includes('charge') ? course(ctx, m.sens).cases : []);
      if (tirage.includes('charge') && boss.vivant) charger(ctx);
    }
    if (boss.vivant) montrer(ctx);
  },
  finTour(ctx, c) { if (c.id === ctx.boss.id && !memoire(ctx).sonne) tirer(ctx); },
  apresDeplacement(ctx, c) { if (c.id === ctx.boss.id && memoire(ctx).tirage.length) viser(ctx); },
  apresDegats(ctx, { cible }) {
    const { boss, etat, actions } = ctx;
    if (cible.id === boss.id && boss.vivant && etat.boss!.phase < 2 && part(boss) <= 0.5) actions.phase(2);
  },
  apresChute(ctx, c, par) {
    const m = memoire(ctx), { actions } = ctx;
    if (c.id === ctx.boss.id) { for (const id of m.pochettes.splice(0)) actions.retirer(id, 'La fête est finie'); return; }
    if (!m.pochettes.includes(c.id)) return;
    m.pochettes = m.pochettes.filter(id => id !== c.id);
    const auteur = debout(ctx, par), a = auteur?.genre === 'artisan' ? auteur : debout(ctx, auteur?.maitre);
    if (a?.genre === 'artisan') actions.soin(a.id, pourcent(a, BONBON), 'À tous les coups l\'on gagne !');
  },
  actionsJoueur(ctx, artisan) {
    const m = memoire(ctx);
    if (!artisan.case) return [];
    const pret = m.tirage.includes('charge'), t = pret ? torchon(ctx, artisan) : null, non = pret ? t!.non : 'Il ne prépare pas de charge';
    return [{
      id: 'torchon', nom: 'Agiter le torchon', cm: TORCHON, disponible: !non, ...(non ? { raison: non } : {}),
      texte: !t || non ? 'Sa charge partira de ton côté, au lieu du côté prévu.'
        : 'Sa charge partira de ton côté : ' + (t.mur ? (t.mur.lot ? 'un gros lot' : 'un rocher') + ' l\'y attend.' : 'pas de rocher par là.') + (t.dessus ? ' Pense à quitter sa ligne ensuite !' : '')
    }];
  },
  agir(ctx, artisan) {
    const m = memoire(ctx), t = m.tirage.includes('charge') ? torchon(ctx, artisan) : null;
    if (!t || t.non) return { ok: false, raison: t?.non ?? 'Il ne prépare pas de charge' };
    m.sens = t.sens;
    ctx.actions.effet('ole-torchon', { de: artisan.case!, vers: [ctx.boss.case!], texte: 'Olé !' });
    viser(ctx);
    return { ok: true, evenements: [] };
  },
  // Quand sa course ne mène à rien et que l'autre finit dans un rocher ; avec de quoi s'écarter ensuite.
  conseilIA(ctx, artisan) {
    const m = memoire(ctx);
    if (!artisan.case || !m.tirage.includes('charge') || course(ctx, m.sens).mur) return null;
    const t = torchon(ctx, artisan);
    return !t.non && t.mur && (!t.dessus || artisan.pas > 0) ? 'torchon' : null;
  }
};

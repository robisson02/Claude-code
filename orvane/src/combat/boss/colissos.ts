// Le Colissos (boss secret, « Le colis que personne n'a commandé ») : un géant de carton et de ficelle. Il ne marche pas, il se fait livrer.
//
// Le tapis. À chaque manche, un tapis roulant sort du sol et le dépose un peu plus loin, près d'un artisan. Ses cases sont montrées une manche avant :
// qui y reste prend un coup, qui attend juste à côté de l'arrivée n'a plus qu'à frapper. Un piège posé sur le tapis se déclenche à son passage.
// Les cartons. Une manche sur deux, un Colis-bri pose un carton (deux à partir de 3 artisans, et un de plus dès qu'il s'est reficelé). À la manche
// suivante, il s'ouvre : l'ancien boss écrit dessus en sort « reconditionné », avec un quart de ses Victuailles et son coup ordinaire, une fois par
// tour. Jamais plus de deux dehors, ni plus de quatre par combat : les autres cartons sont vides. Un artisan à côté du carton à ce moment-là suffit à
// le refuser : il repart, et une des trois ficelles du Colissos casse. Abattre le Colis-bri annule le carton, mais ne casse rien.
// Retour gratuit. Une attaque sur deux ne lui fait rien et revient à son auteur, qui en prend la moitié. Un tampon rouge annonce toujours laquelle ;
// « Signer » (1 CM) l'efface. Nappes, pièges et Brûlé ne reviennent jamais, et ne comptent pas.
// Le cachet. Plus une ficelle : pendant deux manches, le tapis cale, rien ne revient et tout compte double. Puis il se reficelle, et tout recommence.
//
// Les boutons lisent les cartons, le tapis et le tampon dans l'état public (créatures, annonces, cases au sol) : l'écran ne voit pas la mémoire.
//
// Fiches attendues : le boss « colissos » (2 phases, 0 Pas, sans Rideau) ; « colis-bri » (figurant : ni CM ni Pas, sans Rideau) ; les anciens boss
// d'ANCIENS, pris dans le contenu : ceux qui n'y sont pas ne sont pas en stock, et sans stock les cartons sont vides.
// Défis (memoire.defis) : « trois-refus » (trois cartons refusés avant qu'un seul s'ouvre), « aucun-retour » (aucune attaque d'artisan renvoyée).
import { D } from '../../donnees';
import type { Case } from '../../types/commun';
import type { SortDef } from '../../types/contenu';
import { copieCase, distance, meme } from '../base';
import { adaptationBoss } from '../monstres';
import type { AnnonceBoss, Combattant, ContexteBoss, InfosDegats, MecaniqueBoss } from '../types';
import {
  aEtat, annonceDue, arreter, artisans, attendu, autour, casesAnnoncees, contient, courir, debout, defi, frapperCases, horsJeu, interet, marche, meilleurChemin, memoireDe, parBrigade,
  peutLancer, redimensionner, retirerAnnonce, terrainEn, voisines
} from './outils';

const COLIS_BRI = 'colis-bri';
/** Le stock : des dessins qu'on reconnaît de loin, et un coup ordinaire tout simple. Avec l'accord de « reconditionné ». */
const ANCIENS: Record<string, string> = {
  'frankenprix': 'reconditionné', 'champ-pignon': 'reconditionné', 'pic-arctique': 'reconditionné', 'contenant': 'reconditionné', 'lezard-prix': 'reconditionné',
  'al-djinn': 'reconditionné', 'hyper-hulotte': 'reconditionnée', 'grande-frayeur': 'reconditionnée'
};
/** Combien en stock pour un combat (autant de dessins à charger) ; part de leurs Victuailles et de leur taille ; combien dehors au plus. */
const RECONDITIONNE = { stock: 4, victuailles: 0.25, taille: 0.6, max: 2 };
/** Longueur du tapis, en cases ; à combien de cases d'un artisan il le dépose ; ce que coûte d'y rester, en coups du boss. */
const TAPIS = { min: 3, max: 5, devant: 3, puissance: 1.1 };
/** Premier carton, puis tous les combien de manches ; combien à la fois, de 1 à 4 artisans, et en plus une fois reficelé ; écart, en cases, avec un artisan ou un autre carton. */
const CARTON = { premier: 2, chaque: 2, n: [1, 1, 2, 2] as const, ensuite: 1, ecart: 3 };
const FICELLES = 3;
/** Ce qu'une attaque renvoyée rend de ses dégâts, et au plus, en part des Victuailles de son auteur ; ce que coûte une signature, en CM. */
const RETOUR = { part: 0.5, max: 0.25, signer: 1 };
const OUVERT = { manches: 2, degats: 2 };
/** Les deux marques au sol : le tampon rouge, sous le Colissos, et le bout du tapis. */
const TAMPON = 'danger-etiquette-retour', ARRIVEE = 'danger-livraison';
/** La salle se regarde de biais, depuis le bas : ce qu'un dessin cache derrière lui, en demi-rangées d'écran (en haut, de chaque côté). Le géant cache tout un quartier. */
const GEANT = [11, 3] as const, PETIT = [4, 1] as const;
/** Les trois cases juste devant : un muret posé là suffit à cacher un Colis-bri. */
const DEVANT: Case[] = [[1, 0], [0, 1], [1, 1]];
const FICELLE = '#C9A26B', KRAFT = '#B98A56', ROUGE = '#C8372D', CIRE = '#E2A33B';

interface Memoire {
  /** Ce qu'il y a dans le carton de chaque Colis-bri (rien : null) ; la manche des prochains. */
  cartons: Record<string, string | null>;
  prochain: number;
  refuses: number;
  ouverts: number;
  ficelles: number;
  /** Ce que le sort en cours lui a fait, ou lui aurait fait. */
  coup: number;
  /** Cachet décollé : la manche où il se reficelle ; et combien de fois il l'a déjà fait. */
  fin: number;
  noeuds: number;
  /** Les anciens boss encore en stock. */
  stock: string[];
}
const memoire = (ctx: ContexteBoss): Memoire => memoireDe<Memoire>(ctx, {
  cartons: {}, prochain: CARTON.premier, refuses: 0, ouverts: 0, ficelles: FICELLES, coup: 0, fin: 0, noeuds: 0, stock: []
});
const monstres = (ctx: ContexteBoss): Combattant[] => ctx.vivants('monstres');
/** Les Colis-bris qui attendent avec leur carton. */
const enAttente = (ctx: ContexteBoss): Combattant[] => monstres(ctx).filter(c => c.monstre === COLIS_BRI);
const annonce = (ctx: ContexteBoss, id: string): AnnonceBoss | undefined => ctx.etat.boss!.annonces.find(a => a.id === id);
/** Le tapis annoncé, case par case ; la dernière est l'arrivée. */
const tapis = (ctx: ContexteBoss): Case[] => annonce(ctx, 'tapis')?.cases ?? [];
const decolle = (ctx: ContexteBoss): boolean => ctx.etat.boss!.phase === 2;
/** Tampon rouge : la prochaine attaque revient. */
const rouge = (ctx: ContexteBoss): boolean => ctx.etat.sol.some(o => o.aspect === TAMPON);
const effacer = (ctx: ContexteBoss, marque: string): void => { for (const o of ctx.etat.sol.filter(x => x.aspect === marque)) ctx.actions.retirerCase(o.id); };
/** Un sort lancé pendant le tour de son lanceur : ni une nappe, ni un piège, ni un Brûlé. */
const lance = (ctx: ContexteBoss, i: InfosDegats): boolean => !!i.sort && i.source?.camp === 'artisans' && ctx.etat.frise[ctx.etat.indexActif] === i.source.id;
const aCote = (a: Combattant, carton: Case): boolean => distance(a.case!, carton) <= 1;
const garde = (ctx: ContexteBoss, carton: Case): boolean => artisans(ctx).some(a => aCote(a, carton));
/** Quelqu'un de cette taille, debout ici, cacherait-il cette case-là ? */
function cache([x, y]: Case, derriere: Case, [haut, large]: readonly [number, number]): boolean {
  const dx = x - derriere[0], dy = y - derriere[1];
  return dx + dy > 0 && dx + dy <= haut && Math.abs(dx - dy) <= large;
}

// ---------------------------------------------------------------------------------------------------------------------
// Le tapis roulant
// ---------------------------------------------------------------------------------------------------------------------

/** Le chemin jusqu'à cette case, en tournant le moins possible, et le nombre de virages. */
function trajet(pas: (c: Case) => number, vers: Case): { cases: Case[]; virages: number } {
  const cases = [vers];
  let virages = 0, dir: Case | null = null;
  while (pas(cases[0]!) > 1) {
    const [x, y] = cases[0]!, suites = voisines([x, y]).filter(v => pas(v) === pas([x, y]) - 1), tout: Case | null = dir && [x + dir[0], y + dir[1]];
    const v: Case = suites.find(k => meme(k, tout)) ?? suites[0]!;
    if (dir && !meme(v, tout)) virages++;
    dir = [v[0] - x, v[1] - y];
    cases.unshift(v);
  }
  return { cases, virages };
}
/** Le tapis le dépose à quelques cases d'un artisan, par le chemin le plus droit, et si possible là où il ne cache personne. */
function annoncerTapis(ctx: ContexteBoss): void {
  const { boss, actions, alea } = ctx, cible = alea.choix(artisans(ctx)), pas = marche(ctx, boss.case!);
  if (!cible) return;
  const places = (min: number) => autour(ctx, boss.case!, TAPIS.max, c => ctx.libre(c) && pas(c) >= min && pas(c) <= TAPIS.max && voisines(c).filter(ctx.libre).length >= 2);
  const loin = places(TAPIS.min);
  let note = Infinity, mieux: Case[] = [];
  for (const c of alea.melange(loin.length ? loin : places(1))) {
    const { cases, virages } = trajet(pas, c), caches = artisans(ctx).filter(a => cache(c, a.case!, GEANT)).length + (cache(boss.case!, c, GEANT) ? 1 : 0);
    const n = Math.abs(distance(c, cible.case!) - TAPIS.devant) + 2 * virages + 3 * caches;
    if (n < note) { note = n; mieux = cases; }
  }
  const bout = mieux.at(-1);
  if (!bout) return;
  actions.poserCase(bout, { aspect: ARRIVEE, tours: 0, texte: 'Le bout du tapis : le Colissos arrive ici à la prochaine manche.' });
  actions.annoncer({ id: 'tapis', type: 'danger', cases: mieux, dansTours: 1, texte: 'Quitte le tapis : il arrive au bout.' });
}
function livrer(ctx: ContexteBoss): void {
  const { actions, boss, alea } = ctx, cases = annonceDue(ctx, 'tapis')?.cases, bout = cases?.at(-1);
  effacer(ctx, ARRIVEE);
  if (!cases || !bout) return;
  actions.effet('tapis-roulant', { de: boss.case!, vers: cases, texte: alea.choix(['Ding dong !', 'C\'est pour vous !', 'Livraison !', 'Il y a quelqu\'un ?'])! });
  frapperCases(ctx, cases, TAPIS.puissance, 'S', { raison: 'Sur le tapis' });
  actions.deplacer(boss.id, cases);
  // Quelqu'un sur la route, ou il a été poussé entre-temps : on le dépose par-dessus.
  if (boss.vivant && !meme(boss.case, bout)) actions.teleporter(boss.id, bout);
}

// ---------------------------------------------------------------------------------------------------------------------
// Les cartons
// ---------------------------------------------------------------------------------------------------------------------

/** Une case à portée de cet artisan, bien en vue, hors du tapis, et si possible à trois cases du Colissos, de sa prochaine arrivée et des autres cartons. */
function placeDuCarton(ctx: ContexteBoss, a: Combattant): Case | undefined {
  const pas = marche(ctx, a.case!), libre = (c: Case) => ctx.libre(c) && !contient(tapis(ctx), c), autres = enAttente(ctx).map(c => c.case!);
  const ici = ctx.boss.case!, bout = tapis(ctx).at(-1) ?? ici;
  const cachee = (c: Case) => cache(ici, c, GEANT) || cache(bout, c, GEANT) || artisans(ctx).some(q => cache(q.case!, c, PETIT))
    || DEVANT.some(d => terrainEn(ctx, [c[0] + d[0], c[1] + d[1]]) === 'plein');
  const note = (c: Case) => [ici, bout, ...autres].reduce((s, k) => s + Math.abs(distance(k, c) - 3), cachee(c) ? 8 : 0);
  const places = (ecart: number) => autour(ctx, a.case!, a.pasBase, c => libre(c) && pas(c) <= a.pasBase && distance(c, a.case!) >= ecart && voisines(c).filter(libre).length >= 2
    && autres.every(k => distance(k, c) >= CARTON.ecart));
  const bonnes = places(CARTON.ecart);
  return ctx.alea.melange(bonnes.length ? bonnes : places(2)).sort((x, y) => note(x) - note(y))[0];
}
function lacher(ctx: ContexteBoss): void {
  const m = memoire(ctx), { actions, etat } = ctx, A = ctx.alea.melange(artisans(ctx)), n = parBrigade(ctx, CARTON.n) + (m.noeuds ? CARTON.ensuite : 0);
  for (let i = 0; i < n && A.length; i++) {
    // Deux reconditionnés dehors, ou déjà dans leurs cartons : celui-ci est vide.
    const pleins = monstres(ctx).filter(c => m.cartons[c.id] || (c.monstre && ANCIENS[c.monstre])).length;
    const ancien = pleins < RECONDITIONNE.max ? m.stock.shift() ?? null : null, c = placeDuCarton(ctx, A[i % A.length]!);
    const id = c && actions.invoquer(COLIS_BRI, c, { nom: 'Colis-bri (' + (ancien ? D.boss(ancien).nom : 'vide') + ')' });
    if (!id) { if (ancien) m.stock.push(ancien); continue; }
    m.cartons[id] = ancien;
    horsJeu(ctx, id);
    interet(ctx, id, -1);
    actions.etat(id, 'plante', 0);
  }
  m.prochain = etat.manche + CARTON.chaque;
  annoncerCartons(ctx, 1);
}
/** On montre où se mettre : les cases autour de chaque carton, sauf le tapis. Texte court : le bandeau n'a que deux lignes, tapis compris. */
function annoncerCartons(ctx: ContexteBoss, dansTours: number): void {
  const colis = enAttente(ctx), n = colis.length;
  if (!n) { retirerAnnonce(ctx, 'carton'); return; }
  ctx.actions.annoncer({
    id: 'carton', type: 'cible', dansTours, cases: colis.flatMap(k => voisines(k.case!).filter(c => terrainEn(ctx, c) === 'sol' && !contient(tapis(ctx), c))),
    texte: n > 1 ? n + ' cartons : un artisan à côté de chacun, ou abats-les.' : 'Finis ton tour à côté du carton.'
  });
}
/** Les cartons de la manche d'avant : gardés, ils repartent ; sinon ils s'ouvrent. */
function ouvrir(ctx: ContexteBoss): void {
  const m = memoire(ctx), { actions, boss } = ctx, cartons = m.cartons;
  m.cartons = {};
  retirerAnnonce(ctx, 'carton');
  for (const k of enAttente(ctx)) {
    const ancien = cartons[k.id] ?? null, ou = copieCase(k.case!);
    if (!garde(ctx, ou)) {
      m.ouverts++;
      actions.retirer(k.id);
      deballer(ctx, ancien, ou);
      continue;
    }
    if (ancien) m.stock.push(ancien);
    actions.retirer(k.id, 'Refusé ! Il repart d\'où il vient');
    if (++m.refuses === FICELLES && !m.ouverts) defi(ctx, 'trois-refus', true);
    if (!m.ficelles) continue;
    m.ficelles--;
    actions.effet('ficelle-casse', { de: ou, vers: [boss.case!], texte: m.ficelles ? 'Clac ! Une ficelle de moins' : 'Clac ! La dernière ficelle !' });
    if (!m.ficelles) decoller(ctx);
  }
}
function deballer(ctx: ContexteBoss, ancien: string | null, ou: Case): void {
  const { actions, boss, etat } = ctx;
  if (!ancien) { actions.effet('carton-vide', { vers: [ou], texte: 'Vide ! Rupture de stock' }); return; }
  const f = adaptationBoss(etat.combattants.filter(c => c.genre === 'artisan').length).victuailles;
  actions.effet('boum-carton', { vers: [ou], texte: 'Satisfait ou reconditionné !' });
  const c = debout(ctx, actions.invoquer(ancien, ou, { nom: D.boss(ancien).nom + ' ' + ANCIENS[ancien], victuailles: RECONDITIONNE.victuailles * f, niveau: boss.niveau }));
  if (!c) return;
  // Un seul de ses coups, une fois par tour : le premier de sa fiche, toujours le plus simple.
  c.sorts = c.sorts.slice(0, 1).map(s => ({ ...s, parTour: 1 }));
  redimensionner(ctx, c.id, Math.round(c.taille * RECONDITIONNE.taille * 100) / 100);
}

// ---------------------------------------------------------------------------------------------------------------------
// Le cachet et le tampon
// ---------------------------------------------------------------------------------------------------------------------

function decoller(ctx: ContexteBoss): void {
  memoire(ctx).fin = ctx.etat.manche + OUVERT.manches;
  effacer(ctx, TAMPON);
  ctx.actions.phase(2);
}
function reficeler(ctx: ContexteBoss): void {
  const m = memoire(ctx);
  m.noeuds++;
  m.ficelles = FICELLES;
  m.prochain = ctx.etat.manche;
  ctx.actions.phase(1);
}
/** Le tampon rouge se pose sous le Colissos ; déjà là, il le suit. */
function tamponner(ctx: ContexteBoss): void {
  effacer(ctx, TAMPON);
  if (ctx.boss.case) ctx.actions.poserCase(ctx.boss.case, { aspect: TAMPON, tours: 0, texte: 'Tampon rouge : la prochaine attaque revient à son auteur.' });
}

// ---------------------------------------------------------------------------------------------------------------------
// Ce que l'écran montre
// ---------------------------------------------------------------------------------------------------------------------

function montrer(ctx: ContexteBoss): void {
  const m = memoire(ctx), { actions, etat } = ctx, ouvert = decolle(ctx), colis = enAttente(ctx);
  actions.jauge({
    id: 'ficelles', nom: 'Ficelles', valeur: m.ficelles, max: ouvert ? 0 : FICELLES, couleur: FICELLE,
    texte: 'Un carton refusé, une ficelle qui casse. Plus une seule : son cachet se décolle, et tous les coups comptent double.'
  });
  actions.jauge({
    id: 'cachet', nom: 'Cachet décollé', valeur: Math.max(1, m.fin - etat.manche), max: ouvert ? OUVERT.manches : 0, couleur: CIRE,
    texte: 'Tous les coups comptent double, et aucun ne revient. À zéro, il se reficelle.'
  });
  actions.jauge({
    id: 'cartons', nom: 'Cartons gardés', valeur: colis.filter(k => garde(ctx, k.case!)).length, max: colis.length, couleur: KRAFT,
    texte: 'Un artisan juste à côté au début de la prochaine manche, et le carton repart. Personne ? Il s\'ouvre, et ce qu\'il y a dedans en sort.'
  });
  actions.jauge({
    id: 'tampon', nom: 'Tampon rouge', valeur: 1, max: rouge(ctx) ? 1 : 0, couleur: ROUGE,
    texte: 'La prochaine attaque ne lui fait rien, et son auteur en prend la moitié. Signe, ou envoie ton plus petit sort : celle d\'après passera.'
  });
  actions.consigne(ouvert ? 'Cachet décollé : tous les coups comptent double. Sors tes plus gros sorts !'
    : colis.length ? 'Frappe, puis finis ton tour à côté du carton.' : 'Frappe, puis attends-le tout près du bout du tapis.');
}

// ---------------------------------------------------------------------------------------------------------------------
// Le module
// ---------------------------------------------------------------------------------------------------------------------

const faitMal = (s: SortDef): boolean => s.effets.some(b => b.type === 'degats');
/** Qui garde quel carton : les plus proches d'abord, parmi ceux qui ont encore à jouer. `null` : personne ne peut, il faut abattre son Colis-bri. */
function partage(ctx: ContexteBoss): { carton: Combattant; qui: string | null }[] {
  const { frise, indexActif } = ctx.etat, libres = artisans(ctx).filter(a => frise.indexOf(a.id) >= indexActif), joues = artisans(ctx).filter(a => !libres.includes(a));
  const l = enAttente(ctx).map(carton => ({ carton, qui: joues.find(a => aCote(a, carton.case!))?.id ?? null, pas: marche(ctx, carton.case!) }));
  const paires = l.filter(x => !x.qui).flatMap(x => libres.map(a => ({ x, a, pas: x.pas(a.case!) }))).sort((u, v) => u.pas - v.pas);
  for (const { x, a } of paires) if (!x.qui && !l.some(y => y.qui === a.id)) x.qui = a.id;
  return l;
}
const aGarder = (ctx: ContexteBoss, a: Combattant): Combattant | undefined => partage(ctx).find(x => x.qui === a.id)?.carton;
/** Là où court cet artisan : à côté de son carton (sinon du plus proche), hors du tapis. */
function route(ctx: ContexteBoss, a: Combattant): { chemin: Case[]; arrive: boolean } | null {
  const pas = marche(ctx, a.case!), k = (aGarder(ctx, a) ?? enAttente(ctx).sort((x, y) => pas(x.case!) - pas(y.case!))[0])?.case;
  if (!k) return null;
  const reste = marche(ctx, k), bonne = (c: Case) => distance(c, k) === 1 && !contient(tapis(ctx), c);
  const chemin = aEtat(a, 'enracine') ? [] : meilleurChemin(ctx, a.id, a.pas, c => (bonne(c) ? 1 : -reste(c)));
  return { chemin, arrive: bonne(chemin.at(-1) ?? a.case!) };
}

export const colissos: MecaniqueBoss = {
  id: 'colissos',
  preparer(ctx) {
    memoire(ctx).stock = ctx.alea.melange(Object.keys(ANCIENS).filter(id => D.existe('boss', id))).slice(0, RECONDITIONNE.stock);
    defi(ctx, 'trois-refus', false);
    defi(ctx, 'aucun-retour', true);
    montrer(ctx);
  },
  debutManche(ctx) {
    const m = memoire(ctx), { etat, boss } = ctx;
    livrer(ctx);
    if (!boss.vivant) return;
    ouvrir(ctx);
    if (decolle(ctx) && etat.manche >= m.fin) reficeler(ctx);
    if (!decolle(ctx)) {
      annoncerTapis(ctx);
      if (etat.manche >= m.prochain) lacher(ctx);
    }
    montrer(ctx);
  },
  // Un carton que personne ne peut garder : l'ordinateur vise d'abord son Colis-bri.
  debutTour(ctx) {
    memoire(ctx).coup = 0;
    for (const { carton, qui } of partage(ctx)) interet(ctx, carton.id, qui ? -1 : 2);
  },
  // Posté à côté d'un carton, on ne se laisse ni pousser ni tirer.
  finTour(ctx, c) { if (c.genre === 'artisan' && enAttente(ctx).some(k => aCote(c, k.case!))) ctx.actions.etat(c.id, 'plante', 2); },
  modifierDegats(ctx, infos) {
    const { cible, valeur } = infos;
    if (cible.id !== ctx.boss.id || !valeur) return valeur;
    if (decolle(ctx)) return { valeur: valeur * OUVERT.degats, raison: 'Cachet décollé' };
    return rouge(ctx) && lance(ctx, infos) ? { valeur: 0, raison: 'Retour gratuit' } : valeur;
  },
  apresDegats(ctx, infos) { if (infos.cible.id === ctx.boss.id && lance(ctx, infos)) memoire(ctx).coup += infos.avant; },
  apresSort(ctx, { lanceur, sort }) {
    const m = memoire(ctx), { actions, boss } = ctx, coup = m.coup, revient = rouge(ctx);
    m.coup = 0;
    if (!coup || decolle(ctx)) return;
    if (revient && lanceur.vivant) {
      if (lanceur.genre === 'artisan') defi(ctx, 'aucun-retour', false);
      actions.effet('page-retour', { de: boss.case!, vers: [lanceur.case!], texte: 'Retour à l\'expéditeur !' });
      actions.degats(lanceur.id, Math.min(coup * RETOUR.part, lanceur.victuaillesMax * RETOUR.max), sort.element === 'N' ? 'S' : sort.element, { raison: 'Retour gratuit' });
    }
    if (revient) effacer(ctx, TAMPON); else tamponner(ctx);
    montrer(ctx);
  },
  apresDeplacement(ctx, c) {
    if (c.id === ctx.boss.id) { if (rouge(ctx)) tamponner(ctx); } else if (c.genre === 'artisan' && enAttente(ctx).length) montrer(ctx);
  },
  avantChute(ctx, c) { if (c.id === ctx.boss.id) ctx.actions.effet('page-avis', { vers: [c.case!], texte: '« Vous étiez… là. »' }); },
  apresChute(ctx, c) {
    const { actions, etat } = ctx;
    if (c.id === ctx.boss.id) {
      for (const marque of [TAMPON, ARRIVEE]) effacer(ctx, marque);
      for (const k of [...monstres(ctx)]) if (k.id !== c.id) actions.retirer(k.id, 'Retour au dépôt');
      return;
    }
    if (c.monstre === COLIS_BRI) {
      delete memoire(ctx).cartons[c.id];
      annoncerCartons(ctx, (annonce(ctx, 'carton')?.tour ?? etat.manche) - etat.manche);
    }
    montrer(ctx);
  },
  actionsJoueur(ctx, a) {
    const r = route(ctx, a), bouge = !!r && a.pas > 0 && (r.arrive || r.chemin.length > 0), tampon = rouge(ctx);
    return [{
      id: 'signer', nom: 'Signer', cm: RETOUR.signer, disponible: tampon, texte: 'Tu signes à sa place, et le tampon rouge s\'efface : ta prochaine attaque passe.',
      ...(tampon ? {} : { raison: decolle(ctx) ? 'Rien ne revient pour l\'instant : frappe !' : 'Pas de tampon rouge : ta prochaine attaque passe' })
    }, {
      id: 'refuser', nom: 'Refuser le carton', cm: 0, disponible: bouge, texte: 'Tu cours te poster à côté du carton, et tu n\'en bouges plus de ce tour. À la prochaine manche, il repart et une ficelle casse.',
      ...(bouge ? {} : { raison: !r ? 'Aucun carton en vue' : r.arrive ? 'Tu y es, tiens bon !' : a.pas > 0 ? 'Le chemin est bouché' : 'Plus de Pas' })
    }];
  },
  agir(ctx, a, id) {
    const r = id === 'refuser' ? route(ctx, a) : null;
    if (id === 'signer') {
      ctx.actions.effet('page-signature', { de: a.case!, vers: [ctx.boss.case!], texte: 'Signé ! Le tampon s\'efface' });
      effacer(ctx, TAMPON);
    } else if (r) {
      courir(ctx, a.id, r.chemin);
      if (r.arrive) arreter(ctx, a.id);
    } else return { ok: false, raison: 'Aucun carton en vue' };
    montrer(ctx);
    return { ok: true, evenements: [] };
  },
  // Le carton d'abord, et il frappe de là. Il ne signe que s'il a encore de quoi frapper ensuite.
  conseilIA(ctx, a) {
    if (a.pas > 0 && aGarder(ctx, a) && route(ctx, a)?.arrive) return 'refuser';
    const loin = distance(a.case!, ctx.boss.case!) - a.pas;
    return rouge(ctx) && a.sorts.some(s => faitMal(s) && s.cm + RETOUR.signer <= a.cm && loin <= s.rayon.max && peutLancer(ctx, a.id, s.id)) ? 'signer' : null;
  },
  demain: ctx => attendu(casesAnnoncees(ctx, 'tapis').at(-1))
};

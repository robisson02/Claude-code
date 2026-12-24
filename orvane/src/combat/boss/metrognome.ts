// Le Métrognome (Le Grand Fournil, « La Salle des Cadences ») : un gnome minuscule sur un métronome géant. Il bat la mesure, et tout le monde suit.
//
// Tic, tac. Le tour de chaque artisan est une mesure : son premier sort tombe sur le tic, le deuxième sur le tac, le troisième sur le tic… Sur le tic,
// les dégâts comptent double ; sur le tac, moitié moins. Un soin, un bouclier ou un bond valent toujours pareil : c'est pour eux que le tac est fait.
// « Taper du pied » (1 CM) laisse passer le tac. En phase 2, à contretemps : chaque tour commence sur le tac. Les Commis n'ont aucun sens du rythme.
// Le balancier. Une bande de trois cases de large s'allume devant lui ; à la manche suivante, le balancier la balaie. On s'écarte, ou on monte dessus
// pour le retenir (2 CM, et on ne marche plus de ce tour) : un artisan suffit quand on est seul, deux à deux ou trois, trois à quatre. Bloqué, il reste
// coincé sur le tic deux manches : tous les coups comptent double. Le Métrognome peut pousser d'une case ceux
// qui le retiennent : la rangée du milieu est la bonne.
// Les fours. Trois fours éteints. On en rallume un à côté pour 2 CM, ou de loin d'un sort Flambée. Finir son tour dans sa chaleur rend des Victuailles.
// La cadence. À chaque manche, le Minuteur (si le joueur le garde) perd 3 secondes, jusqu'à 25 ; bloquer le balancier le remet à neuf.
//
// Fiche attendue : le boss « metrognome » (2 phases). Aucun invité.
// Défis (memoire.defis) : « sens-du-rythme » (aucun monstre blessé sur le tac), « deux-blocages » (balancier bloqué deux fois), « tous-les-fours ».
import type { Case } from '../../types/commun';
import { copieCase, distance } from '../base';
import type { Combattant, ContexteBoss, MecaniqueBoss } from '../types';
import {
  annonceDue, arreter, artisans, autour, contient, defi, dirVers, espacer, estDe, frapperCases, memoireDe, milieu, parBrigade, part, terrainEn,
  voisines
} from './outils';

/** Dégâts sur le tic et sur le tac, en % ; CM pour laisser passer le tac. */
const TEMPS = { tic: 200, tac: 50, pied: 1 };
/** Première annonce ; manches de repos entre un passage et l'annonce suivante, par phase ; bande : 3 cases sur 2 × `cote` + 1. */
const BALANCIER = { premiere: 2, repos: [2, 1] as const, puissance: 1.4, cote: 4, cm: 2, pour: [1, 2, 2, 3] as const, bloque: 2 };
/** Fours dans la salle ; CM pour en rallumer un ; ce que rend sa chaleur (en coups du boss). */
const FOURS = { nombre: 3, cm: 2, chaleur: 0.45 };
/** Secondes perdues par manche, et le moins qu'il reste. */
const CADENCE = { perte: 3, minimum: 25 };
const OR = '#C9A24A', GRIS = '#7A6A5C', ROUGE = '#C4472F', BRAISE = '#F0742A';

interface Four { case: Case; objet: string; allume: boolean }
interface Memoire {
  /** Le prochain sort tombe sur le tac. */
  tac: boolean;
  /** Manche de la prochaine annonce du balancier. */
  prochain: number;
  /** Ids des artisans qui le retiennent. */
  tenu: string[];
  /** Manche où il repart ; 0 : il bat. */
  repart: number;
  blocages: number;
  fours: Four[];
  /** Le Minuteur du début, en secondes, et la manche d'où l'on compte. */
  minuteur: number;
  depuis: number;
}
const memoire = (ctx: ContexteBoss): Memoire => memoireDe<Memoire>(ctx, { tac: false, prochain: BALANCIER.premiere, tenu: [], repart: 0, blocages: 0, fours: [], minuteur: 0, depuis: 1 });
const phase = (ctx: ContexteBoss): number => ctx.etat.boss!.phase;
const bande = (ctx: ContexteBoss): Case[] => ctx.etat.boss!.annonces.find(a => a.id === 'balancier')?.cases ?? [];
const aSonTour = (ctx: ContexteBoss, c: Combattant | null): boolean => c?.genre === 'artisan' && ctx.etat.frise[ctx.etat.indexActif] === c.id;
/** Combien doivent le retenir ; jamais plus que ceux qui tiennent debout. */
const besoin = (ctx: ContexteBoss): number => Math.max(1, Math.min(parBrigade(ctx, BALANCIER.pour), artisans(ctx).length));

// ---------------------------------------------------------------------------------------------------------------------
// Ce que l'écran montre
// ---------------------------------------------------------------------------------------------------------------------

function montrer(ctx: ContexteBoss): void {
  const m = memoire(ctx), { actions, etat } = ctx, ici = bande(ctx), n = besoin(ctx), tiennent = m.tenu.length, allumes = m.fours.filter(f => f.allume).length;
  const attente = ici.length ? 1 : m.prochain + 1 - Math.max(1, etat.manche), max = BALANCIER.repos[0] + 1;
  actions.jauge({
    id: 'temps', nom: m.repart ? 'Toujours tic' : m.tac ? 'Tac' : 'Tic', valeur: m.tac && !m.repart ? 1 : 2, max: 2, couleur: m.tac && !m.repart ? GRIS : OR,
    texte: m.repart ? 'Le balancier est coincé : tous tes coups comptent double.' : m.tac ? 'Ton prochain sort frappe moitié moins. Joue un sort d\'aide, ou tape du pied.' : 'Ton prochain sort frappe double.'
  });
  actions.jauge(m.repart
    ? { id: 'balancier', nom: 'Balancier coincé', valeur: Math.max(1, m.repart - etat.manche), max: BALANCIER.bloque, couleur: OR, texte: 'Manches avant qu\'il reparte.' }
    : { id: 'balancier', nom: 'Balancier', valeur: Math.max(0, Math.min(max, max + 1 - attente)), max, couleur: ROUGE, texte: ici.length ? 'Il passe à la prochaine manche. Pour le bloquer : ' + tiennent + ' sur ' + n + '.' : 'Il passe dans ' + attente + ' manches.' });
  actions.jauge({ id: 'fours', nom: 'Fours rallumés', valeur: allumes, max: m.fours.length, couleur: BRAISE, texte: 'Finis ton tour dans la chaleur d\'un four rallumé : tu reprends des Victuailles.' });
  actions.consigne(m.repart ? 'Balancier coincé sur le tic ! Frappe : tous tes coups comptent double.'
    : ici.length ? (tiennent >= n ? 'C\'est tenu ! Reste sur les cases rouges jusqu\'à la prochaine manche.'
      : 'Le balancier arrive. Quitte les cases rouges, ou retiens-le dessus (2 CM)' + (n > 1 ? ' : il faut être ' + n + '.' : '.'))
      : phase(ctx) >= 2 ? 'Ton tour commence sur le tac : tape du pied ou joue un sort d\'aide, puis frappe sur le tic.' : 'Frappe sur le tic, aide sur le tac : un sort sur deux compte double.');
}
/** Le premier temps d'un tour : le tic, puis, à contretemps, le tac. */
const recommencer = (ctx: ContexteBoss): void => { memoire(ctx).tac = phase(ctx) >= 2; };

// ---------------------------------------------------------------------------------------------------------------------
// Le balancier
// ---------------------------------------------------------------------------------------------------------------------

/** Trois rangées en travers, centrées sur l'artisan qui en réunit le plus autour de lui (à égalité, le plus proche). */
function annoncer(ctx: ContexteBoss): void {
  const m = memoire(ctx), { boss, actions } = ctx, A = artisans(ctx), n = besoin(ctx);
  let cases: Case[] = [], note = -Infinity;
  for (const a of A) {
    const c = a.case!, d = dirVers(boss.case!, c), t: Case = [Math.abs(d[1]), Math.abs(d[0])], b: Case[] = [];
    for (let i = -1; i <= 1; i++) for (let j = -BALANCIER.cote; j <= BALANCIER.cote; j++) {
      const k: Case = [c[0] + d[0] * i + t[0] * j, c[1] + d[1] * i + t[1] * j];
      if (terrainEn(ctx, k) === 'sol') b.push(k);
    }
    const x = 100 * A.filter(o => contient(b, o.case)).length - distance(boss.case!, c);
    if (x > note) { note = x; cases = b; }
  }
  if (!cases.length) return;
  m.tenu = [];
  actions.annoncer({
    id: 'balancier', type: 'danger', cases, dansTours: 1,
    texte: 'Le balancier passera ici à la prochaine manche. Écarte-toi, ou retiens-le' + (n > 1 ? ' : il faut être ' + n + ' dessus.' : '.')
  });
}
function passer(ctx: ContexteBoss, cases: readonly Case[]): void {
  const m = memoire(ctx), { actions, boss, etat } = ctx, tiennent = artisans(ctx).filter(a => m.tenu.includes(a.id) && contient(cases, a.case));
  m.tenu = [];
  if (tiennent.length >= besoin(ctx)) {
    Object.assign(m, { repart: etat.manche + BALANCIER.bloque, blocages: m.blocages + 1, depuis: etat.manche });
    m.prochain = m.repart + BALANCIER.repos[phase(ctx) >= 2 ? 1 : 0] - 1;
    actions.effet('choc-balancier', { de: boss.case!, vers: tiennent.map(a => a.case!), texte: 'Clonc ! Coincé sur le tic !' });
    if (m.blocages >= 2) defi(ctx, 'deux-blocages', true);
    return;
  }
  m.prochain = etat.manche + BALANCIER.repos[phase(ctx) >= 2 ? 1 : 0];
  actions.effet('charge-balancier', { de: boss.case!, vers: [...cases], texte: tiennent.length ? 'Pas assez nombreux ! Tac !' : 'Tic… TAC !' });
  frapperCases(ctx, cases, BALANCIER.puissance, 'S', { raison: 'Coup de balancier' });
}

// ---------------------------------------------------------------------------------------------------------------------
// Les fours
// ---------------------------------------------------------------------------------------------------------------------

function rallumer(ctx: ContexteBoss, fours: readonly Four[]): void {
  const m = memoire(ctx), { actions } = ctx;
  if (!fours.length) return;
  for (const f of fours) {
    actions.retirerCase(f.objet);
    f.allume = true;
    f.objet = actions.poserCase(f.case, {
      aspect: 'lueur-doree', texte: 'Un four rallumé. Finis ton tour dans sa chaleur : tu reprends des Victuailles.', tours: 0, declenche: 'fin', touche: 'ennemis',
      cases: [f.case, ...voisines(f.case).filter(c => terrainEn(ctx, c) === 'sol')], effets: [{ type: 'soin', puissance: FOURS.chaleur }]
    });
  }
  actions.effet('four-rallume', { vers: fours.map(f => f.case), texte: 'Ça sent déjà le pain !' });
  if (m.fours.every(f => f.allume)) defi(ctx, 'tous-les-fours', true);
}
/** Le four éteint sous ses pieds, ou juste à côté. */
const fourProche = (ctx: ContexteBoss, a: Combattant): Four | undefined => memoire(ctx).fours.find(f => !f.allume && a.case && distance(f.case, a.case) <= 1);

// ---------------------------------------------------------------------------------------------------------------------
// Le module
// ---------------------------------------------------------------------------------------------------------------------

/** A-t-il de quoi blesser le boss avec ces CM, à cette distance ? */
const peutFrapper = (ctx: ContexteBoss, a: Combattant, cm: number, pas: number): boolean => {
  const d = distance(a.case!, ctx.boss.case!);
  return a.sorts.some(s => s.cm <= cm && !s.relance && s.rayon.max + pas >= d && s.effets.some(b => b.type === 'degats'));
};

export const metrognome: MecaniqueBoss = {
  id: 'metrognome',
  preparer(ctx) {
    const m = memoire(ctx), { carte, depart, minuteur } = ctx.etat, departs = carte.departs[depart]!.artisans;
    m.minuteur = minuteur.duree;
    const places = autour(ctx, milieu(ctx), 7, c => ctx.libre(c) && !contient(departs, c) && distance(c, ctx.boss.case!) > 1 && voisines(c).every(v => terrainEn(ctx, v) === 'sol'));
    for (const c of espacer(places, FOURS.nombre, 5)) {
      m.fours.push({ case: copieCase(c), allume: false, objet: ctx.actions.poserCase(c, { aspect: 'gueule-noire', texte: 'Un four éteint. Rallume-le : 2 CM juste à côté, ou un sort Flambée dessus.', tours: 0 }) });
    }
    defi(ctx, 'sens-du-rythme', true);
    defi(ctx, 'deux-blocages', false);
    defi(ctx, 'tous-les-fours', false);
    montrer(ctx);
  },
  debutManche(ctx) {
    const m = memoire(ctx), { etat, boss, actions } = ctx, due = annonceDue(ctx, 'balancier');
    if (m.repart && etat.manche >= m.repart) {
      m.repart = 0;
      actions.effet('horloge-repart', { vers: [boss.case!], texte: 'Tic, tac : c\'est reparti !' });
    }
    if (due) passer(ctx, due.cases);
    if (!boss.vivant) return;
    if (!m.repart && etat.manche >= m.prochain) annoncer(ctx);
    etat.minuteur.duree = Math.min(m.minuteur, Math.max(CADENCE.minimum, m.minuteur - CADENCE.perte * (etat.manche - m.depuis)));
    recommencer(ctx);
    montrer(ctx);
  },
  debutTour(ctx, c) { if (c.genre === 'artisan') { recommencer(ctx); montrer(ctx); } },
  finTour(ctx, c) { if (c.genre === 'artisan') { recommencer(ctx); montrer(ctx); } },
  modifierDegats(ctx, { source, cible, sort, valeur }) {
    const m = memoire(ctx);
    if (!sort || cible.camp !== 'monstres' || !aSonTour(ctx, source)) return valeur;
    if (m.repart) return { valeur: valeur * TEMPS.tic / 100, raison: 'Balancier coincé : coup double' };
    return m.tac ? { valeur: valeur * TEMPS.tac / 100, raison: 'Sur le tac : demi-coup' } : { valeur: valeur * TEMPS.tic / 100, raison: 'Sur le tic : coup double' };
  },
  apresDegats(ctx, { source, cible, sort, valeur }) {
    const m = memoire(ctx), { boss, actions } = ctx;
    if (sort && valeur > 0 && m.tac && !m.repart && cible.camp === 'monstres' && aSonTour(ctx, source)) defi(ctx, 'sens-du-rythme', false);
    if (cible.id === boss.id && boss.vivant && part(boss) <= 0.5 && phase(ctx) < 2) actions.phase(2);
  },
  attraits: (ctx, _, sort) => (estDe(sort, 'F') ? memoire(ctx).fours.filter(f => !f.allume).map(f => ({ case: f.case, valeur: 1 })) : []),
  apresSort(ctx, { lanceur, sort, zone }) {
    const m = memoire(ctx);
    if (lanceur.camp === 'artisans' && estDe(sort, 'F')) rallumer(ctx, m.fours.filter(f => !f.allume && contient(zone, f.case)));
    if (aSonTour(ctx, lanceur)) m.tac = !m.tac;
    montrer(ctx);
  },
  actionsJoueur(ctx, artisan) {
    const m = memoire(ctx), ici = bande(ctx), n = besoin(ctx), four = fourProche(ctx, artisan), pied = m.tac && !m.repart, tient = m.tenu.includes(artisan.id);
    return [
      { id: 'pied', nom: 'Taper du pied', cm: TEMPS.pied, disponible: pied, texte: 'Tu laisses passer le tac : ton prochain sort tombera sur le tic.', ...(pied ? {} : { raison: 'C\'est déjà le tic : frappe !' }) },
      ...(ici.length ? [{
        id: 'retenir', nom: 'Retenir le balancier', cm: BALANCIER.cm, disponible: !tient && contient(ici, artisan.case),
        texte: 'Tu ne marches plus de ce tour. ' + (n > 1 ? 'À ' + n + ' sur les cases rouges' : 'Si tu y es encore à la prochaine manche') + ', le balancier se coince deux manches.',
        ...(tient ? { raison: 'Tu le retiens déjà' } : contient(ici, artisan.case) ? {} : { raison: 'Monte d\'abord sur les cases rouges' })
      }] : []),
      ...(m.fours.some(f => !f.allume) ? [{ id: 'four', nom: 'Rallumer un four', cm: FOURS.cm, disponible: !!four, texte: 'Sa chaleur rend des Victuailles à qui finit son tour à côté.', ...(four ? {} : { raison: 'Pas de four éteint à côté de toi' }) }] : [])
    ];
  },
  agir(ctx, artisan, id) {
    const m = memoire(ctx), { actions, boss } = ctx;
    if (id === 'pied') {
      if (!m.tac || m.repart) return { ok: false, raison: 'C\'est déjà le tic : frappe !' };
      m.tac = false;
      actions.effet('tic-du-pied', { vers: [artisan.case!], texte: 'Tac… et tic !' });
    } else if (id === 'retenir') {
      if (m.tenu.includes(artisan.id)) return { ok: false, raison: 'Tu le retiens déjà' };
      if (!contient(bande(ctx), artisan.case)) return { ok: false, raison: 'Monte d\'abord sur les cases rouges' };
      m.tenu.push(artisan.id);
      arreter(ctx, artisan.id);
      actions.effet('garde-balancier', { de: boss.case!, vers: [artisan.case!], texte: 'Lâche ça tout de suite !' });
    } else {
      const four = fourProche(ctx, artisan);
      if (!four) return { ok: false, raison: 'Pas de four éteint à côté de toi' };
      rallumer(ctx, [four]);
    }
    montrer(ctx);
    return { ok: true, evenements: [] };
  },
  conseilIA(ctx, a) {
    const m = memoire(ctx), ici = bande(ctx);
    if (!a.case) return null;
    // Il retient le balancier si la brigade peut y arriver et s'il a de quoi frapper d'où il est.
    if (!m.tenu.includes(a.id) && contient(ici, a.case) && artisans(ctx).filter(o => contient(ici, o.case)).length >= besoin(ctx) && peutFrapper(ctx, a, a.cm - BALANCIER.cm, 0)) return 'retenir';
    if (m.tac && !m.repart && peutFrapper(ctx, a, a.cm - TEMPS.pied, a.pas)) return 'pied';
    return a.cm < 3 && fourProche(ctx, a) ? 'four' : null;
  }
};

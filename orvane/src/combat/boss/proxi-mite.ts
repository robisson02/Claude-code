// La Proxi-Mite (Astrelier, « La Penderie des Tabliers ») : une mite géante, toujours collée au plus fatigué de la brigade. Premier donjon du
// jeu : une seule grande règle, choisir où l'attendre.
//
// La lumière. Trois portes de penderie s'ouvrent l'une après l'autre et éclairent chacune une tache au sol ; la lumière change de place toutes
// les 3 manches, et la nouvelle s'allume une manche avant que l'ancienne s'éteigne. Comme tout papillon de nuit, la mite se brûle à la lampe :
// si elle finit son tour dans la lumière, elle y laisse une part de ses Victuailles ; dans le noir, elle grignote 1 CM à chacun de ses voisins
// (2 dès qu'elle a perdu la moitié de ses Victuailles). Elle suit sa proie partout, et au milieu d'une tache les quatre voisines sont éclairées :
// l'attendre là suffit, quelle que soit la classe.
// Les cocons. Toutes les 3 manches, elle pond un Cocon-tinu près d'elle. Deux tours pour l'écraser, sinon une Mite-à-jour en sort.
// Le rythme : un cocon à la manche 2, il presse à la 3, une porte s'ouvre à la 4, et on recommence. Une seule chose à faire à la fois.
//
// Fiches attendues : le boss « proxi-mite » (2 phases, sans Rideau : on la quitte sans rien perdre), « cocon-tinu » et « mite-a-jour ».
// Défi (memoire.defis) : « aucun-eclos » (aucun Cocon-tinu n'a éclos). « Manches courtes » et « Nettoyage à sec » viennent du moteur.
import type { Case } from '../../types/commun';
import { DIRS, distance } from '../base';
import type { Combattant, ContexteBoss, MecaniqueBoss } from '../types';
import {
  annonceDue, artisans, autour, contient, debout, defi, horsJeu, interet, marche, memoireDe, parBrigade, part, pourcent, retirerAnnonce, terrainEn, voisines
} from './outils';

const COCON = 'cocon-tinu', PETITE = 'mite-a-jour';
/** Taille d'une tache, Pas du départ à la première porte, manches entre deux portes, et part des Victuailles de la mite brûlée par tour, en %. */
const LUMIERE = { taille: 2, depart: 3, chaque: 3, brule: 10 };
/** CM grignotés dans le noir, puis sous cette part de ses Victuailles. */
const GRIGNOTE = { cm: 1, affamee: 2, faim: 0.5 };
/** Première ponte, manches entre deux pontes, manches avant l'éclosion, et cocons par ponte selon la brigade. */
const PONTE = { premiere: 2, chaque: 3, eclot: 2, nombre: [1, 1, 2, 2] as const };
const DORE = '#F2C14E', LAINE = '#8FA3B8';

interface Memoire {
  /** Milieu des taches de lumière, la porte ouverte, et les objets au sol : celle qui éclaire, celle qui se referme. */
  portes: Case[];
  rang: number;
  lampe: string;
  finissante: string;
  /** Cases éclairées en ce moment. */
  lumiere: Case[];
  cocons: { id: string; reste: number }[];
  petites: string[];
}
const memoire = (ctx: ContexteBoss): Memoire => memoireDe<Memoire>(ctx, { portes: [], rang: 0, lampe: '', finissante: '', lumiere: [], cocons: [], petites: [] });

const tache = (ctx: ContexteBoss, centre: Case): Case[] => ctx.casesDe({ forme: 'rond', taille: LUMIERE.taille }, centre);
/** Celui qu'elle suit : la plus petite part de Victuailles, puis le plus proche. */
function proie(ctx: ContexteBoss): Combattant | null {
  const ici = ctx.boss.case!, loin = (c: Combattant) => distance(c.case!, ici);
  return artisans(ctx).filter(c => c.case).reduce<Combattant | null>((m, c) => (!m || part(c) < part(m) || (part(c) === part(m) && loin(c) < loin(m)) ? c : m), null);
}

// ---------------------------------------------------------------------------------------------------------------------
// Les portes et leur lumière
// ---------------------------------------------------------------------------------------------------------------------

/** Trois taches en triangle, à quatre Pas l'une de l'autre et au large des murs ; la première est devant la brigade. */
function placerPortes(ctx: ContexteBoss): Case[] {
  const { boss, etat } = ctx, departs = etat.carte.departs[etat.depart]!.artisans, pas = marche(ctx, departs[0] ?? boss.case!);
  const degagee = (c: Case) => pas(c) < Infinity && voisines(c).every(v => terrainEn(ctx, v) === 'sol'), eclaire = (c: Case) => tache(ctx, c).length;
  let mieux: Case[] = [], note = -Infinity;
  for (const c of ctx.alea.melange(autour(ctx, boss.case!, 20, degagee))) for (const [x, y] of DIRS) {
    const portes = ([c, [c[0] + 2 * (x - y), c[1] + 2 * (y + x)], [c[0] + 2 * (x + y), c[1] + 2 * (y - x)]] as Case[]).filter(degagee);
    const n = portes.reduce((s, k) => s + eclaire(k), 0) - 3 * Math.abs(Math.min(...departs.map(d => distance(d, c))) - LUMIERE.depart);
    if (n > note) { note = n; mieux = portes; }
  }
  return mieux;
}
const allumer = (ctx: ContexteBoss, centre: Case): string => ctx.actions.poserCase(centre, {
  aspect: 'lumiere', texte: 'Une porte ouverte : si la Proxi-Mite finit son tour dans cette lumière, elle s\'y brûle les ailes et ne grignote rien.', tours: 0, cases: tache(ctx, centre)
});

/** Manches 4, 7, 10… : la porte suivante s'ouvre et l'ancienne faiblit ; elle se referme à la manche d'après. */
function tournerLesPortes(ctx: ContexteBoss): void {
  const m = memoire(ctx), { actions, etat } = ctx, tour = (etat.manche - 1) % LUMIERE.chaque, change = !tour && etat.manche > 1 && m.portes.length > 1;
  if (!m.portes.length) return;
  const ancienne = m.portes[m.rang]!;
  if (m.finissante) { actions.retirerCase(m.finissante); m.finissante = ''; }
  if (change) {
    actions.retirerCase(m.lampe);
    m.finissante = actions.poserCase(ancienne, { aspect: 'lumiere-basse', texte: 'Cette porte se referme à la prochaine manche.', tours: 0, cases: tache(ctx, ancienne) });
    m.rang = (m.rang + 1) % m.portes.length;
    m.lampe = '';
    actions.effet('porte', { vers: [m.portes[m.rang]!], texte: 'Criiic… une porte s\'ouvre' });
  }
  if (!m.lampe) m.lampe = allumer(ctx, m.portes[m.rang]!);
  const coeurs = change ? [ancienne, m.portes[m.rang]!] : [m.portes[m.rang]!];
  m.lumiere = coeurs.flatMap(c => tache(ctx, c));
  actions.annoncer({ id: 'lumiere', texte: 'Attends la Proxi-Mite ici, au milieu de la lumière.', cases: coeurs.flatMap(c => [c, ...voisines(c)]), type: 'sur', dansTours: 1 });
  actions.jauge({ id: 'lumiere', nom: 'Lumière', valeur: LUMIERE.chaque - tour, max: LUMIERE.chaque, couleur: DORE, texte: 'Manches avant qu\'une autre porte s\'ouvre et que celle-ci se referme' });
}

// ---------------------------------------------------------------------------------------------------------------------
// Les cocons
// ---------------------------------------------------------------------------------------------------------------------

function soignerLesCocons(ctx: ContexteBoss): void {
  const m = memoire(ctx), { actions, boss, etat } = ctx;
  for (const c of m.cocons.slice()) {
    const cocon = debout(ctx, c.id);
    if (--c.reste > 0 || !cocon?.case) continue;
    const ou = cocon.case;
    m.cocons = m.cocons.filter(x => x !== c);
    actions.retirer(c.id, 'Le cocon s\'ouvre, sept jours sur sept');
    const id = actions.invoquer(PETITE, ou);
    if (id) m.petites.push(id);
    defi(ctx, 'aucun-eclos', false);
  }
  annonceDue(ctx, 'eclosion');
  const n = etat.manche - PONTE.premiere;
  if (n >= 0 && n % PONTE.chaque === 0) for (let i = 0; i < parBrigade(ctx, PONTE.nombre); i++) {
    const id = actions.invoquer(COCON, boss.case!);
    if (!id) break;
    m.cocons.push({ id, reste: PONTE.eclot });
    horsJeu(ctx, id);
    interet(ctx, id, 2);
  }
  jaugeCocons(ctx);
}
/** Le temps qu'il reste au cocon le plus pressé ; il est montré du doigt une manche avant d'éclore. */
function jaugeCocons(ctx: ContexteBoss): void {
  const m = memoire(ctx), presses = m.cocons.filter(c => c.reste === 1).map(c => debout(ctx, c.id)?.case).filter((c): c is Case => !!c);
  ctx.actions.jauge({
    id: 'cocon', nom: 'Cocon-tinu', valeur: Math.min(...m.cocons.map(c => c.reste), PONTE.eclot), max: m.cocons.length ? PONTE.eclot : 0, couleur: LAINE,
    texte: 'Tours qu\'il te reste pour l\'écraser avant qu\'une Mite-à-jour en sorte'
  });
  if (presses.length) ctx.actions.annoncer({ id: 'eclosion', texte: 'Écrase-le maintenant : il éclot à la prochaine manche.', cases: presses, type: 'cible', dansTours: 1 });
  else retirerAnnonce(ctx, 'eclosion');
}

/** Toujours une seule chose à faire, la plus pressée d'abord. */
function consigne(ctx: ContexteBoss): void {
  const m = memoire(ctx), p = artisans(ctx).length > 1 ? proie(ctx) : null;
  ctx.actions.consigne(m.cocons.some(c => c.reste === 1) ? 'Écrase le Cocon-tinu ce tour-ci, puis retourne au milieu de la lumière.'
    : m.finissante ? 'La lumière change de porte : va au milieu de la nouvelle, la Proxi-Mite te suivra.'
      : p ? 'Elle suit ' + p.nom + ', à bout de forces : attendez-la au milieu de la lumière, elle s\'y brûlera les ailes.'
        : 'Finis ton tour au milieu de la lumière : la Proxi-Mite te suit partout, et elle s\'y brûlera les ailes.');
}

// ---------------------------------------------------------------------------------------------------------------------
// Le module
// ---------------------------------------------------------------------------------------------------------------------

export const proxiMite: MecaniqueBoss = {
  id: 'proxi-mite',
  preparer(ctx) {
    const m = memoire(ctx);
    m.portes = placerPortes(ctx);
    defi(ctx, 'aucun-eclos', true);
    consigne(ctx);
  },
  debutManche(ctx) {
    tournerLesPortes(ctx);
    soignerLesCocons(ctx);
    consigne(ctx);
  },
  // Elle ne lâche pas le plus fatigué : c'est lui qui choisit où elle va.
  debutTour(ctx, c) {
    if (c.id !== ctx.boss.id) return;
    const p = proie(ctx);
    for (const a of artisans(ctx)) interet(ctx, a.id, a === p ? 3 : 1);
  },
  finTour(ctx, c) {
    if (c.id !== ctx.boss.id) return;
    const { actions, boss } = ctx;
    if (contient(memoire(ctx).lumiere, boss.case)) {
      actions.effet('ailes-brulees', { vers: [boss.case!], texte: 'Pschitt ! Mes ailes !' });
      actions.degats(boss.id, pourcent(boss, LUMIERE.brule), 'F', { raison: 'Ailes brûlées' });
      return;
    }
    const serre = voisines(boss.case!), n = part(boss) <= GRIGNOTE.faim ? GRIGNOTE.affamee : GRIGNOTE.cm;
    for (const a of artisans(ctx).filter(x => contient(serre, x.case))) {
      actions.effet('grignote', { de: boss.case!, vers: [a.case!], texte: 'Croc ! −' + n + ' CM' });
      actions.retrait(a.id, 'cm', n);
    }
  },
  apresDegats(ctx, { cible }) { if (cible.id === ctx.boss.id && cible.vivant && part(cible) <= GRIGNOTE.faim) ctx.actions.phase(2); },
  apresChute(ctx, c) {
    const m = memoire(ctx);
    if (c.id === ctx.boss.id) { for (const id of [...m.cocons.map(x => x.id), ...m.petites]) ctx.actions.retirer(id, 'Sans leur mère, elles filent vers la première ampoule'); return; }
    if (!m.cocons.some(x => x.id === c.id)) return;
    m.cocons = m.cocons.filter(x => x.id !== c.id);
    jaugeCocons(ctx);
    consigne(ctx);
  }
};

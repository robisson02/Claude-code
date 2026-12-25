// Le Vivaloup (Prés-Salés, « La Bergerie-Supérette ») : un loup affamé sous une peau de mouton.
//
// Phase 1, « Sous la laine ». Six moutons broutent ; l'un d'eux est le loup. L'indice : en touchant chaque mouton, on lit son étiquette,
// et celle du loup porte un prix ; il est aussi un peu trop gros, et il s'approche au lieu de brouter. Frapper un vrai mouton le fait
// fuir et garde un repas au loup. « Chercher l'étiquette » (2 CM, au contact) ne risque rien. Trouvé, le loup reste sonné un tour ; au
// bout de 3 manches, il se montre tout seul et joue le premier.
// Phase 2, « Le loup est là ». Il hurle et appelle 2 Sali-cornes, qui filent s'il tombe. Les moutons restants le nourrissent toujours si on
// les frappe. Toutes les 3 manches, sa clochette tinte : il saute sur l'artisan le plus loin à la manche suivante ; les cases visées sont
// montrées.
//
// Module modèle : déguisement, figurants hors de la frise, jauges, annonce exécutée une manche plus tard, action d'artisan, renforts, défis.
// Fiches attendues : le boss « vivaloup » (2 phases) et les monstres « mouton-sale » (sans sort, presque sans Victuailles) et « sali-corne ».
// Défis (memoire.defis) : « nez-creux » (loup trouvé sans frapper un vrai mouton), « sans-corne » (vaincu avec ses 2 Sali-cornes debout).
import type { Case } from '../../types/commun';
import { distance } from '../base';
import type { Combattant, ContexteBoss, MecaniqueBoss } from '../types';
import {
  aEtat, annonceDue, approcher, artisans, attendu, autour, casesAnnoncees, debout, defi, deguiser, demasquer, enJeu, espacer, frapperCases, fuir, horsJeu, interet, meilleurChemin, memoireDe,
  plusProche, pourcent, voisines
} from './outils';

const MOUTON = 'mouton-sale', RENFORT = 'sali-corne';
const MOUTONS = 5, RENFORTS = 2;
/** Manches passées sous la laine s'il n'est pas trouvé. */
const CACHETTE = 3;
/** Ses Victuailles au départ (il est affamé), et ce que vaut un mouton, en % de son maximum. */
const FAIM = 75, REPAS = 6;
const RUEE = { chaque: 3, puissance: 1.2 };
const ROUGE = '#C4472F', LAINE = '#EFE6D2', LAITON = '#D9A441';

interface Memoire {
  /** Vrais moutons encore là. */
  moutons: string[];
  /** Moutons effrayés tant qu'il est caché : il les « digère » en se montrant. */
  repas: number;
  cache: boolean;
  /** Manche où il s'est montré, et les Sali-cornes qu'il a appelées. */
  depuis: number;
  renforts: string[];
}
const memoire = (ctx: ContexteBoss): Memoire => memoireDe<Memoire>(ctx, { moutons: [], repas: 0, cache: true, depuis: 0, renforts: [] });

// ---------------------------------------------------------------------------------------------------------------------
// Sous la laine
// ---------------------------------------------------------------------------------------------------------------------

function preparer(ctx: ContexteBoss): void {
  const m = memoire(ctx), { boss, actions, etat } = ctx, ici = boss.case!;
  const departs = etat.carte.departs[etat.depart]!.artisans, loin = (c: Case) => departs.every(d => distance(c, d) >= 4);
  // Six places espacées, tirées au sort : rien ne le trahit dans leur disposition.
  const proches = [ici, ...autour(ctx, ici, 5)], choix = proches.filter(loin);
  const places = ctx.alea.melange(espacer(choix.length > MOUTONS ? choix : proches, MOUTONS + 1, 2));
  actions.teleporter(boss.id, places[0]!);
  for (const c of places.slice(1)) {
    const id = actions.invoquer(MOUTON, c);
    if (!id) continue;
    m.moutons.push(id);
    horsJeu(ctx, id);
    interet(ctx, id, -0.5);
  }
  boss.victuailles = pourcent(boss, FAIM);
  const modele = debout(ctx, m.moutons[0]);
  // Carte trop petite pour un troupeau : il se montre dès la première manche.
  if (!modele) return;
  deguiser(ctx, boss.id, modele, { nom: modele.nom + ' (étiquette : 3 Blé)', taille: Math.round(modele.taille * 115) / 100 });
  horsJeu(ctx, boss.id);
  // Les alliés de l'ordinateur laissent la première manche au flair des joueurs.
  if (artisans(ctx).some(a => a.controle === 'joueur')) interet(ctx, boss.id, 0);
  actions.consigne('L\'un de ces moutons est le loup : touchez-les pour lire leur étiquette, et ne frappez pas les vrais.');
  jaugesCache(ctx);
}

function jaugesCache(ctx: ContexteBoss): void {
  const m = memoire(ctx);
  ctx.actions.jauge({
    id: 'gargouillis', nom: 'Gargouillis', valeur: Math.min(CACHETTE, ctx.etat.manche), max: CACHETTE, couleur: ROUGE,
    texte: 'Après la manche ' + CACHETTE + ', le loup jette sa peau de mouton et joue le premier'
  });
  ctx.actions.jauge({ id: 'repas', nom: 'Moutons frappés', valeur: m.repas, max: MOUTONS, couleur: LAINE, texte: 'Chaque vrai mouton frappé rend ' + REPAS + ' % de ses Victuailles au loup' });
}

/** Le troupeau bouge d'un coup, au début de la manche : les moutons au hasard, le loup vers l'artisan le plus proche. */
function brouter(ctx: ContexteBoss): void {
  const m = memoire(ctx), { boss, actions } = ctx;
  for (const id of m.moutons) actions.deplacer(id, meilleurChemin(ctx, id, 2, () => ctx.alea.suivant()));
  const proie = plusProche(artisans(ctx), boss.case!);
  if (proie) approcher(ctx, boss.id, proie.case!, 2);
  actions.effet('etiquette', { vers: [boss.case!], texte: 'Une étiquette dépasse de sa laine' });
}

/** Un vrai mouton frappé détale ; le loup y gagne un repas. */
function effrayer(ctx: ContexteBoss, id: string): void {
  const m = memoire(ctx), { boss, actions } = ctx;
  m.moutons = m.moutons.filter(x => x !== id);
  actions.retirer(id, 'Un vrai mouton ! Il détale');
  if (!m.cache) { actions.soin(boss.id, pourcent(boss, REPAS), 'Un mouton de plus dans le ventre'); return; }
  m.repas++;
  jaugesCache(ctx);
  if (!m.moutons.length) montrer(ctx, false, 'Un mouton tout seul, ça ne trompe personne');
}

// ---------------------------------------------------------------------------------------------------------------------
// Le loup est là
// ---------------------------------------------------------------------------------------------------------------------

function montrer(ctx: ContexteBoss, sonne: boolean, texte: string): void {
  const m = memoire(ctx), { boss, actions } = ctx;
  if (!m.cache) return;
  m.cache = false;
  m.depuis = ctx.etat.manche;
  demasquer(ctx, boss.id);
  interet(ctx, boss.id, 1);
  enJeu(ctx, boss.id);
  actions.effet('demasque', { vers: [boss.case!], texte });
  actions.phase(2);
  if (m.repas) actions.soin(boss.id, pourcent(boss, REPAS * m.repas), 'Il digère ' + m.repas + (m.repas > 1 ? ' moutons' : ' mouton'));
  if (sonne) {
    actions.etat(boss.id, 'etourdi', 1);
    defi(ctx, 'nez-creux', !m.repas);
  }
  actions.effet('hurlement', { de: boss.case!, texte: 'Aouuuh !' });
  for (const id of m.moutons) fuir(ctx, id, [boss.case!], 3);
  for (let i = 0; i < RENFORTS; i++) { const id = actions.invoquer(RENFORT, boss.case!); if (id) m.renforts.push(id); }
  actions.jauge({ id: 'gargouillis', nom: '', valeur: 0, max: 0, couleur: ROUGE });
  actions.jauge({ id: 'repas', nom: '', valeur: 0, max: 0, couleur: LAINE });
  jaugeClochette(ctx, 0);
  actions.consigne('Sa clochette annonce la Ruée : quittez les cases marquées. Et laissez les moutons tranquilles, ils le nourrissent.');
}
const jaugeClochette = (ctx: ContexteBoss, n: number): void =>
  ctx.actions.jauge({ id: 'clochette', nom: 'Clochette', valeur: n, max: RUEE.chaque, couleur: LAITON, texte: 'Pleine, elle annonce une Ruée sur l\'artisan le plus loin' });

/** 3, 6, 9… manches après l'apparition, la clochette tinte ; à la manche suivante il saute, sauf s'il est sonné ou retenu. */
function ruee(ctx: ContexteBoss): void {
  const { boss, actions, etat } = ctx, n = etat.manche - memoire(ctx).depuis, due = annonceDue(ctx, 'ruee');
  if (due) {
    if (aEtat(boss, 'etourdi', 'enracine')) actions.effet('rate', { vers: [boss.case!], texte: 'La Ruée tombe à l\'eau' });
    else {
      actions.effet('ruee', { de: boss.case!, vers: due.cases, texte: 'Ding dong !' });
      actions.teleporter(boss.id, due.cases[0]!);
      frapperCases(ctx, due.cases, RUEE.puissance, 'T', { raison: 'Ruée' });
    }
  }
  jaugeClochette(ctx, n % RUEE.chaque || (n > 0 ? RUEE.chaque : 0));
  const proie = n % RUEE.chaque === 0 && n > 0 ? plusProche(artisans(ctx), boss.case!, true) : null;
  if (!proie) return;
  const centre = proie.case!, cases = [centre, ...ctx.casesDe({ forme: 'croix', taille: 1 }, centre).filter(c => distance(c, centre) === 1)];
  actions.annoncer({ id: 'ruee', texte: 'La clochette tinte : au prochain tour, le Vivaloup saute ici.', cases, type: 'danger', dansTours: 1 });
}

// ---------------------------------------------------------------------------------------------------------------------
// Le module
// ---------------------------------------------------------------------------------------------------------------------

/** Les moutons au contact de l'artisan, loup compris s'il est caché. */
function moutonsAuContact(ctx: ContexteBoss, artisan: Combattant): Combattant[] {
  const m = memoire(ctx), v = artisan.case ? voisines(artisan.case) : [];
  return [ctx.boss.id, ...m.moutons].map(id => debout(ctx, id)).filter((c): c is Combattant => !!c?.case && v.some(k => distance(k, c.case!) === 0));
}

export const vivaloup: MecaniqueBoss = {
  id: 'vivaloup',
  preparer,
  debutManche(ctx) {
    const m = memoire(ctx), { manche } = ctx.etat;
    if (!m.cache) { ruee(ctx); return; }
    if (!m.moutons.length || manche > CACHETTE) { montrer(ctx, false, 'Le loup jette sa peau de mouton'); return; }
    if (manche > 1) { brouter(ctx); interet(ctx, ctx.boss.id, 1); }
    jaugesCache(ctx);
    if (manche === CACHETTE) ctx.actions.annoncer({ id: 'peau', texte: 'Un ventre gargouille très fort : au prochain tour, le loup se montre.', cases: [], type: 'info', dansTours: 1 });
  },
  // Un vrai mouton ne tombe jamais : il détale (voir apresDegats).
  avantChute: (ctx, c) => (memoire(ctx).moutons.includes(c.id) ? 'annuler' : undefined),
  apresDegats(ctx, { cible }) {
    if (cible.id === ctx.boss.id) { if (cible.vivant) montrer(ctx, true, 'Démasqué ! L\'étiquette a parlé'); } else if (memoire(ctx).moutons.includes(cible.id)) effrayer(ctx, cible.id);
  },
  apresChute(ctx, c) {
    const m = memoire(ctx);
    if (c.id !== ctx.boss.id) return;
    const cornes = m.renforts.filter(id => debout(ctx, id));
    defi(ctx, 'sans-corne', m.renforts.length > 0 && cornes.length === m.renforts.length);
    for (const id of cornes) ctx.actions.retirer(id, 'Sans leur loup, les Sali-cornes filent');
    for (const id of m.moutons) ctx.actions.retirer(id, 'Le troupeau rentre à la bergerie');
    m.moutons = [];
  },
  actionsJoueur(ctx, artisan) {
    if (!memoire(ctx).cache) return [];
    const pres = moutonsAuContact(ctx, artisan).length > 0;
    return [{
      id: 'etiquette', nom: 'Chercher l\'étiquette', cm: 2, disponible: pres, ...(pres ? {} : { raison: 'Aucun mouton au contact' }),
      texte: 'Soulève la laine des moutons au contact. Le loup est démasqué et sonné ; un vrai mouton rentre à la bergerie sans le nourrir.'
    }];
  },
  agir(ctx, artisan, action) {
    const m = memoire(ctx), vus = action === 'etiquette' && m.cache ? moutonsAuContact(ctx, artisan) : [];
    if (!vus.length) return { ok: false, raison: 'Aucun mouton au contact' };
    for (const c of vus) if (c.id !== ctx.boss.id) { m.moutons = m.moutons.filter(x => x !== c.id); ctx.actions.retirer(c.id, 'Rien que de la laine'); }
    if (vus.some(c => c.id === ctx.boss.id)) montrer(ctx, true, 'Trouvé ! L\'étiquette dépassait');
    else if (!m.moutons.length) montrer(ctx, false, 'Un mouton tout seul, ça ne trompe personne');
    return { ok: true, evenements: [] };
  },
  conseilIA: (ctx, artisan) => (memoire(ctx).cache && artisan.cm >= 2 && moutonsAuContact(ctx, artisan).length ? 'etiquette' : null),
  demain: ctx => (aEtat(ctx.boss, 'enracine') ? null : attendu(casesAnnoncees(ctx, 'ruee')[0]))
};

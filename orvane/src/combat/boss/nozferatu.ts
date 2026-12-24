// Le Nozfératu (La Forêt-Noire, « Le Château des Fins de Série ») : un vampire de déstockage, qui dort debout dans un carton de palette.
//
// Les volets. Quatre cordons pendent dans le caveau. À côté de l'un d'eux, un artisan le tire pour 2 CM : un rayon de soleil traverse la salle
// en ligne droite, d'un mur à l'autre. Le Nozfératu ne franchit jamais la lumière : deux ou trois volets bien choisis l'enferment. Un volet ouvert
// pile sur lui (ou une poussée dans la lumière) l'éblouit : il y laisse des Victuailles et passe son tour. Au soleil, les coups portent moitié plus ;
// un sort Éclair aussi, n'importe où. Deux tours de suite sans personne à mordre, et il referme le volet le plus proche ; à la moitié de ses
// Victuailles, il les claque tous.
// Déstockage. Un monstre vaincu à l'ombre se relève à la manche suivante en « invendu », avec moitié moins de Victuailles. Au soleil, jamais.
// Carton surprise. Une manche sur deux, un carton tombe près d'un artisan. Celui qui l'ouvre garde ce qu'il y a dedans : la brigade en le
// frappant, sinon lui au début de la manche suivante. Personne n'en connaît le contenu, pas même lui.
//
// Fiches attendues : le boss « nozferatu » (2 phases, au moins un garde), « zombiscuit » et « carton-surprise ».
// Défis (memoire.defis) : « au-grand-jour » (chaque volet ouvert au moins une fois), « liquidation-totale » (aucun invendu debout au dernier coup).
// « Pas un éclair de génie » vient du moteur (sans-element C).
import type { Case } from '../../types/commun';
import { distance, meme } from '../base';
import type { Combattant, ContexteBoss, MecaniqueBoss } from '../types';
import {
  aEtat, arreter, artisans, autour, bonus, changerDeCamp, contient, debout, defi, horsJeu, interet, ligne, marche, meilleurChemin, memoireDe, milieu, parBrigade, part, plusProche, pourcent, retirerAnnonce, terrainEn, voisines
} from './outils';

const CARTON = 'carton-surprise', ZOMBISCUIT = 'zombiscuit';
/** Volets de la salle, cases entre deux cordons, rayon autour du milieu, et CM pour en tirer un. */
const VOLETS = { n: 4, ecart: 5, rayon: 7, cm: 2 };
/** Ébloui : ce qu'il perd (en % de ses Victuailles), et manches avant qu'il puisse l'être encore. */
const EBLOUI = { perte: 6, repos: 2 };
/** Les coups reçus au soleil et les sorts Éclair, en %. */
const EN_PLEIN = 150;
/** Tours enfermé, sans personne à mordre, avant qu'il referme un volet. */
const PATIENCE = 2;
/** Victuailles d'un invendu, de 1 à 4 artisans : la moitié de celles du monstre. */
const MOITIE = [0.23, 0.35, 0.43, 0.5] as const;
/** Une livraison une manche sur deux, à cette distance d'un artisan. */
const LIVRAISON = { chaque: 2, de: 2, a: 3 };
/** Ce que rapporte le contenu d'un carton : repas (artisan, puis boss) et ail en % de Victuailles, piment en % de dégâts et en tours. */
const PAIN = [12, 4] as const, AIL = 4, PIMENT = { pct: 25, tours: 2 };
const SOLEIL = '#F2C14E';
const TEXTES = {
  cordon: 'Le cordon d\'un volet. Juste à côté, 2 CM suffisent pour faire entrer le soleil sur toute sa ligne.',
  ferme: 'Un volet fermé. Tire son cordon, et le soleil passera par ici.',
  ouvert: 'Un rayon de soleil : le Nozfératu ne le franchit pas, et aucun invendu ne s\'y relève.',
  etiquette: 'Une étiquette « invendu ». Le monstre se relève ici à la prochaine manche, sauf en plein soleil.'
};

type Contenu = 'zombiscuit' | 'pain' | 'piment' | 'ail';
interface Volet { cordon: Case; ligne: Case[]; objet: string; ouvert: boolean; deja: boolean }
interface Memoire {
  volets: Volet[];
  /** Monstres vaincus à l'ombre, et l'étiquette posée là où ils se relèveront. */
  retours: { monstre: string; nom: string; case: Case; objet: string }[];
  /** Ceux qui ne se relèvent plus : invendus et Zombiscuits. */
  invendus: string[];
  carton: string;
  /** Les prochains contenus, mélangés. */
  sac: Contenu[];
  /** Tours enfermé de suite ; manche à partir de laquelle il peut encore être ébloui. */
  enferme: number;
  repos: number;
}
const memoire = (ctx: ContexteBoss): Memoire => memoireDe<Memoire>(ctx, { volets: [], retours: [], invendus: [], carton: '', sac: [], enferme: 0, repos: 0 });

const auSoleil = (ctx: ContexteBoss, c: Case | null): boolean => !!c && memoire(ctx).volets.some(v => v.ouvert && contient(v.ligne, c));
/** Le volet fermé que cet artisan peut ouvrir d'ici. */
const cordonProche = (ctx: ContexteBoss, a: Combattant): Volet | null => (a.case && memoire(ctx).volets.find(v => !v.ouvert && distance(v.cordon, a.case!) <= 1)) || null;
/** Le volet fermé dont la ligne passe sur lui, s'il peut être ébloui. */
const volee = (ctx: ContexteBoss): Volet | null => (ctx.etat.manche >= memoire(ctx).repos && memoire(ctx).volets.find(v => !v.ouvert && contient(v.ligne, ctx.boss.case))) || null;

// ---------------------------------------------------------------------------------------------------------------------
// Les volets
// ---------------------------------------------------------------------------------------------------------------------

/** Deux lignes dans chaque sens, longues et bien séparées. */
function placerVolets(ctx: ContexteBoss): void {
  const m = memoire(ctx), { boss, actions } = ctx, pas = marche(ctx, boss.case!), places = ctx.alea.melange(autour(ctx, milieu(ctx), VOLETS.rayon, c => ctx.libre(c) && pas(c) < Infinity));
  for (let i = 0; i < VOLETS.n; i++) {
    const s = (i % 2) as 0 | 1, sens: Case = s ? [0, 1] : [1, 0], rayon = (c: Case) => [...ligne(ctx, c, [-sens[0], -sens[1]], 40).reverse(), c, ...ligne(ctx, c, sens, 40)];
    let mieux: Case | null = null, note = -Infinity;
    for (const c of places) {
      let n = 0.5 * Math.min(14, rayon(c).length);
      for (const [j, v] of m.volets.entries()) n += Math.min(0, distance(c, v.cordon) - VOLETS.ecart) * 2 + (j % 2 === s ? Math.min(0, Math.abs(v.cordon[1 - s]! - c[1 - s]!) - 4) * 4 : 0);
      if (n > note) { note = n; mieux = c; }
    }
    if (!mieux) return;
    actions.poserCase(mieux, { aspect: 'cordon-de-volet', texte: TEXTES.cordon, tours: 0 });
    m.volets.push({ cordon: mieux, ligne: rayon(mieux), objet: '', ouvert: false, deja: false });
    tendre(ctx, m.volets[i]!, false);
  }
}
/** Redessine sa ligne au sol, ouverte ou fermée. */
function tendre(ctx: ContexteBoss, v: Volet, ouvert: boolean): void {
  if (v.objet) ctx.actions.retirerCase(v.objet);
  v.ouvert = ouvert;
  v.objet = ctx.actions.poserCase(v.cordon, { aspect: ouvert ? 'rayon-de-soleil' : 'volet-ferme', texte: ouvert ? TEXTES.ouvert : TEXTES.ferme, tours: 0, cases: v.ligne });
}
function ouvrir(ctx: ContexteBoss, v: Volet): void {
  const m = memoire(ctx), { boss, actions } = ctx;
  tendre(ctx, v, true);
  v.deja = true;
  if (m.volets.length === VOLETS.n && m.volets.every(x => x.deja)) defi(ctx, 'au-grand-jour', true);
  actions.effet('volet-ouvert', { de: v.cordon, vers: v.ligne, texte: 'Clac ! Le soleil entre.' });
  for (const c of ctx.vivants('monstres')) if (contient(v.ligne, c.case)) { if (c.id === boss.id) eblouir(ctx); else if (c.monstre !== CARTON) actions.etat(c.id, 'aveugle', 1); }
}
function eblouir(ctx: ContexteBoss): void {
  const m = memoire(ctx), { boss, actions } = ctx;
  if (ctx.etat.manche < m.repos || !boss.vivant) return;
  m.repos = ctx.etat.manche + 1 + EBLOUI.repos;
  actions.effet('ebloui', { vers: [boss.case!], texte: 'Aïe ! Mes yeux !' });
  actions.degats(boss.id, pourcent(boss, EBLOUI.perte), 'C', { raison: 'Ébloui' });
  if (boss.vivant) actions.etat(boss.id, 'etourdi', 1);
}

// ---------------------------------------------------------------------------------------------------------------------
// Son tour : il glisse d'ombre en ombre
// ---------------------------------------------------------------------------------------------------------------------

function roder(ctx: ContexteBoss): void {
  const m = memoire(ctx), { boss, actions } = ctx, sombre = (c: Case) => !auSoleil(ctx, c);
  if (!boss.pas || aEtat(boss, 'enracine', 'etourdi')) return;
  // Pris au croisement de deux rayons, il s'envole vers l'ombre la plus proche.
  if (!sombre(boss.case!) && !autour(ctx, boss.case!, 1).some(sombre)) {
    const abri = autour(ctx, boss.case!, 12, c => ctx.libre(c) && sombre(c))[0];
    if (abri) { actions.effet('vent-de-cape', { de: boss.case!, vers: [abri], texte: 'Flap, flap…' }); actions.teleporter(boss.id, abri); }
  }
  const chasse = () => artisans(ctx).map(a => marche(ctx, a.case!, c => sombre(c) || meme(c, boss.case))).reduce<((c: Case) => number) | null>((b, d) => (d(boss.case!) < (b ? b(boss.case!) : Infinity) ? d : b), null);
  let vers = chasse();
  if (vers) m.enferme = 0;
  else if (++m.enferme >= PATIENCE) {
    const v = m.volets.filter(x => x.ouvert).sort((a, b) => distance(a.cordon, boss.case!) - distance(b.cordon, boss.case!))[0];
    if (v) { actions.effet('volet-ferme', { de: boss.case!, vers: v.ligne, texte: 'Avec un cintre, il referme un volet !' }); tendre(ctx, v, false); }
    m.enferme = 0;
    vers = chasse();
  }
  // Personne à mordre : au moins, il s'approche de la vitre.
  const loin = (c: Case) => artisans(ctx).reduce((d, a) => Math.min(d, distance(a.case!, c)), 99);
  actions.deplacer(boss.id, meilleurChemin(ctx, boss.id, boss.pas, c => (sombre(c) ? -(vers ? vers(c) : loin(c)) : -Infinity), sombre));
  arreter(ctx, boss.id);
}

// ---------------------------------------------------------------------------------------------------------------------
// Invendus et cartons
// ---------------------------------------------------------------------------------------------------------------------

function relever(ctx: ContexteBoss): void {
  const m = memoire(ctx), { actions } = ctx;
  for (const r of m.retours.splice(0)) {
    actions.retirerCase(r.objet);
    if (auSoleil(ctx, r.case)) { actions.effet('grille', { vers: [r.case], texte: 'Grillé au soleil !' }); continue; }
    const id = actions.invoquer(r.monstre, r.case, { nom: 'Invendu : ' + r.nom, victuailles: parBrigade(ctx, MOITIE) });
    if (id) { m.invendus.push(id); actions.effet('eclos-invendu', { vers: [r.case], texte: 'Remis en rayon !' }); }
  }
}
function livrer(ctx: ContexteBoss): void {
  const m = memoire(ctx), a = ctx.alea.choix(artisans(ctx)), place = a && ctx.alea.choix(autour(ctx, a.case!, LIVRAISON.a, c => ctx.libre(c) && distance(c, a.case!) >= LIVRAISON.de));
  m.carton = (place && ctx.actions.invoquer(CARTON, place)) || '';
  if (!m.carton) return;
  horsJeu(ctx, m.carton);
  interet(ctx, m.carton, 1.6);
  ctx.actions.effet('carton-livre', { vers: [place!], texte: 'Un carton !' });
}
/** `par` : l'artisan qui l'a ouvert, ou null si c'est lui. */
function deballer(ctx: ContexteBoss, par: Combattant | null, ou: Case): void {
  const m = memoire(ctx), { boss, actions } = ctx, qui = par ?? boss;
  if (!m.sac.length) m.sac = ctx.alea.melange<Contenu>(['zombiscuit', 'pain', 'piment', 'ail']);
  const contenu = m.sac.pop()!, dire = (effet: string, texte: string) => actions.effet(effet, { de: ou, vers: [qui.case ?? ou], texte });
  if (contenu === 'zombiscuit') {
    dire('eclos-carton', par ? 'Un Zombiscuit ! Il est embauché.' : 'Un Zombiscuit ! Il est pour lui.');
    const id = actions.invoquer(ZOMBISCUIT, ou);
    if (id) { m.invendus.push(id); if (par) changerDeCamp(ctx, id, 'artisans'); }
  } else if (contenu === 'pain') {
    actions.soin(qui.id, pourcent(qui, PAIN[par ? 0 : 1]), 'Un casse-croûte encore bon !');
  } else if (contenu === 'piment') {
    dire('feu-piment', 'Du piment ! Ça réveille.');
    bonus(ctx, qui.id, 'degatsPct', PIMENT.pct, PIMENT.tours);
  } else {
    dire('ail', par ? 'De l\'ail ! Il le sent d\'ici.' : 'De l\'ail ? Atchoum !');
    actions.degats(boss.id, pourcent(boss, AIL), 'T', { raison: 'De l\'ail' });
  }
}

// ---------------------------------------------------------------------------------------------------------------------
// Ce qu'on montre
// ---------------------------------------------------------------------------------------------------------------------

function montrer(ctx: ContexteBoss): void {
  const m = memoire(ctx), { boss, actions } = ctx, v = volee(ctx), carton = debout(ctx, m.carton);
  actions.jauge({
    id: 'volets', nom: 'Volets ouverts', valeur: m.volets.filter(x => x.ouvert).length, max: m.volets.length, couleur: SOLEIL,
    texte: 'Il ne franchit jamais un rayon de soleil. À la moitié de ses Victuailles, il claquera tous les volets d\'un coup.'
  });
  // Les cases d'où tirer ce cordon, si un artisan peut y être pendant cette manche.
  const pas = v && marche(ctx, v.cordon), places = v && artisans(ctx).some(a => a.case && pas!(a.case) <= a.pasBase + 1) ? [v.cordon, ...voisines(v.cordon)].filter(c => terrainEn(ctx, c) === 'sol') : [];
  if (places.length) actions.annoncer({ id: 'cordon', texte: 'Il est pile sur la ligne d\'un volet fermé : va tirer ce cordon, il sera ébloui !', type: 'sur', cases: places, dansTours: 0 });
  else retirerAnnonce(ctx, 'cordon');
  actions.consigne(aEtat(boss, 'etourdi') ? 'Il ne voit plus rien : frappe fort tant qu\'il est au soleil !'
    : carton ? 'Frappe le carton pendant cette manche : ce qu\'il y a dedans sera pour toi. Sinon, ce sera pour lui.'
      : m.retours.length ? 'Un invendu va se relever : ouvre un volet dessus avant la prochaine manche, ou prépare-toi.'
        : 'Tire les cordons des volets : il ne franchit jamais la lumière. Enferme-le, ou ouvre un volet pile sur lui.');
}

export const nozferatu: MecaniqueBoss = {
  id: 'nozferatu',
  preparer(ctx) {
    placerVolets(ctx);
    defi(ctx, 'au-grand-jour', false);
    defi(ctx, 'liquidation-totale', false);
    montrer(ctx);
  },
  debutManche(ctx) {
    const m = memoire(ctx), carton = debout(ctx, m.carton);
    relever(ctx);
    if (carton) { const ou = carton.case!; ctx.actions.retirer(carton.id); deballer(ctx, null, ou); }
    m.carton = '';
    if (ctx.boss.vivant && ctx.etat.manche % LIVRAISON.chaque === 0) livrer(ctx);
    if (ctx.boss.vivant) montrer(ctx);
  },
  debutTour(ctx, c) { if (c.id === ctx.boss.id) { roder(ctx); montrer(ctx); } },
  finTour(ctx, c) { if (c.id === ctx.boss.id) montrer(ctx); },
  modifierDegats(ctx, { cible, sort, element, valeur }) {
    if (cible.id !== ctx.boss.id || !sort) return valeur;
    if (auSoleil(ctx, cible.case)) return { valeur: valeur * EN_PLEIN / 100, raison: 'En plein soleil' };
    return element === 'C' ? { valeur: valeur * EN_PLEIN / 100, raison: 'Quel éclair !' } : valeur;
  },
  apresDegats(ctx, { cible }) {
    if (cible.id !== ctx.boss.id || !cible.vivant || part(cible) > 0.5 || ctx.etat.boss!.phase >= 2) return;
    ctx.actions.phase(2);
    const ouverts = memoire(ctx).volets.filter(v => v.ouvert);
    if (ouverts.length) ctx.actions.effet('volets-claques', { de: cible.case!, vers: ouverts.flatMap(v => v.ligne), texte: 'Il claque tous les volets !' });
    for (const v of ouverts) tendre(ctx, v, false);
    montrer(ctx);
  },
  // On l'a poussé ou attiré dans la lumière.
  apresDeplacement(ctx, c) {
    if (c.id !== ctx.boss.id) return;
    if (auSoleil(ctx, c.case)) eblouir(ctx);
    if (c.vivant) montrer(ctx);
  },
  avantChute(ctx, c) {
    const m = memoire(ctx);
    if (c.id === ctx.boss.id) defi(ctx, 'liquidation-totale', !m.retours.length && !m.invendus.some(id => debout(ctx, id)?.camp === 'monstres'));
  },
  apresChute(ctx, c, par, ou) {
    const m = memoire(ctx), { boss, actions } = ctx;
    if (c.id === boss.id) {
      for (const r of m.retours.splice(0)) actions.retirerCase(r.objet);
      for (const id of [m.carton, ...m.invendus]) if (debout(ctx, id)?.camp === 'monstres') actions.retirer(id, 'Liquidation totale !');
      return;
    }
    if (c.genre !== 'monstre' || c.camp !== 'monstres' || !ou) return;
    if (c.id === m.carton) {
      const p = ctx.etat.combattants.find(k => k.id === par);
      m.carton = '';
      deballer(ctx, p?.camp === 'artisans' ? (p.genre === 'artisan' ? p : plusProche(artisans(ctx), ou)) : null, ou);
    } else if (!m.invendus.includes(c.id) && c.monstre) {
      if (auSoleil(ctx, ou)) actions.effet('miettes', { vers: [ou], texte: 'En miettes, et pour de bon !' });
      else m.retours.push({ monstre: c.monstre, nom: c.nom, case: ou, objet: actions.poserCase(ou, { aspect: 'etiquette-invendu', texte: TEXTES.etiquette, tours: 0 }) });
    }
    if (boss.vivant) montrer(ctx);
  },
  actionsJoueur(ctx, artisan) {
    const v = cordonProche(ctx, artisan), tous = memoire(ctx).volets.every(x => x.ouvert);
    return [{
      id: 'volet', nom: 'Tirer le cordon', cm: VOLETS.cm, disponible: !!v, texte: 'Ouvre ce volet : un rayon de soleil traverse la salle, et le Nozfératu ne le franchit pas.',
      ...(v ? {} : { raison: tous ? 'Tous les volets sont ouverts' : 'Mets-toi à côté du cordon d\'un volet fermé' })
    }];
  },
  agir(ctx, artisan) {
    const v = cordonProche(ctx, artisan);
    if (!v) return { ok: false, raison: 'Aucun cordon à portée de main' };
    ouvrir(ctx, v);
    if (ctx.boss.vivant) montrer(ctx);
    return { ok: true, evenements: [] };
  },
  // Pile sur la ligne, c'est maintenant ; sinon avec les CM qui ne servent plus à rien.
  conseilIA(ctx, artisan) {
    const v = cordonProche(ctx, artisan);
    return v && (v === volee(ctx) || artisan.cm < 3) ? 'volet' : null;
  }
};

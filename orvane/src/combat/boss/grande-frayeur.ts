// La Grande Frayeur (Le Marais-Chou, « Le Potager Brumisé ») : un épouvantail. En plein jour il reste planté là ; dans la brume, il se promène.
//
// Une manche sur deux, il fait clair : l'épouvantail ne bouge pas d'un pouce, et il prend son souffle. Au début de la manche suivante, son cri
// touche les cases marquées et fait reculer de 2 cases. On s'en éloigne, ou on se bouche les oreilles (1 CM) : on ne recule pas, et on a moins mal.
// L'autre manche, la brume tombe : tout le monde a 2 de Rayon, l'épouvantail disparaît et chasse, et un légume du marais sort de terre.
// Un sort Flambée, ou une lanterne qu'on rallume (2 CM, à côté), dissipe la brume : surpris en plein pas, il se fige, perd son tour et prend 30 %
// de dégâts en plus jusque-là.
// Les légumes. À la moitié de ses Victuailles, un légume se laisse apaiser (3 CM, à côté ; à 4 cases pour un Légumancien) : il change de camp.
//
// Fiches attendues : le boss « grande-frayeur » (2 phases) et les légumes de sa zone.
// Défis (memoire.defis) : « eclaircies » (brume dissipée trois fois à la Flambée), « retourner-sa-veste » (deux légumes apaisés),
// « meme-pas-peur » (personne n'a reculé d'une case devant son cri).
import type { Case } from '../../types/commun';
import { copieCase, distance, meme } from '../base';
import type { Combattant, ContexteBoss, MecaniqueBoss } from '../types';
import {
  aEtat, annonceDue, arreter, artisans, autour, bonus, changerDeCamp, contient, defi, dirVers, espacer, estDe, marche, memoireDe, milieu, parBrigade,
  part, retirerAnnonce, voisines
} from './outils';

const LEGUMES = ['navet-tueur', 'artichaut-chaud', 'crapotiron', 'brocolin-maillard'];
/** La brume tombe une manche sur deux, à partir de celle-ci ; il y gagne des CM, selon le nombre de proies. */
const BRUME = { premiere: 2, chaque: 2, cm: [0, 0, 3, 6] as const };
const LANTERNE = { n: 3, ecart: 5, rayon: 5, cm: 2 };
/** Dégâts en plus quand il est figé, en %. */
const FIGE = 30;
/** Le cri : rayon par phase, coup, coup oreilles bouchées, recul. */
const CRI = { rayon: [2, 3] as const, puissance: 1, bouche: 0.4, recul: 2, cm: 1 };
const APAISER = { cm: 3, seuil: 0.5, portee: 1, legumancien: 4 };
/** Légumes du camp du boss debout au plus, de 1 à 4 artisans, et leur part de Victuailles. */
const RENFORT = { max: [1, 2, 3, 3] as const, victuailles: [0.35, 0.5, 0.6, 0.7] as const };
const GRIS = '#A9C7C9';

interface Memoire {
  lanternes: { case: Case; objet: string }[];
  brume: boolean;
  /** Brumes dissipées à la Flambée, et légumes apaisés. */
  flambees: number;
  apaises: number;
  /** Ceux qui se sont bouché les oreilles en attendant le cri. */
  bouches: string[];
}
const memoire = (ctx: ContexteBoss): Memoire => memoireDe<Memoire>(ctx, { lanternes: [], brume: false, flambees: 0, apaises: 0, bouches: [] });
const legumes = (ctx: ContexteBoss): Combattant[] => ctx.vivants('monstres').filter(c => c.id !== ctx.boss.id && c.genre !== 'ustensile');
const crie = (ctx: ContexteBoss) => ctx.etat.boss!.annonces.find(a => a.id === 'cri');

// ---------------------------------------------------------------------------------------------------------------------
// La brume et les lanternes
// ---------------------------------------------------------------------------------------------------------------------

function poserLanternes(ctx: ContexteBoss, allumees: boolean, cases: readonly Case[]): void {
  const m = memoire(ctx);
  for (const l of m.lanternes) ctx.actions.retirerCase(l.objet);
  m.lanternes = cases.map(c => ({
    case: copieCase(c), objet: ctx.actions.poserCase(c, {
      aspect: allumees ? 'lanterne-allumee' : 'lanterne-eteinte', tours: 0, bloque: true,
      texte: allumees ? 'Une lanterne de jardin. La brume va la souffler : reste dans les parages.' : 'Une lanterne éteinte. À côté d\'elle, rallume-la pour ' + LANTERNE.cm + ' CM : la brume se dissipe.'
    })
  }));
}
function tomber(ctx: ContexteBoss): void {
  const m = memoire(ctx), { boss, actions } = ctx;
  m.brume = true;
  poserLanternes(ctx, false, m.lanternes.map(l => l.case));
  actions.effet('brume-tombe', { de: boss.case!, vers: m.lanternes.map(l => l.case), texte: 'On n\'y voit plus rien !' });
  actions.etat(boss.id, 'derobe', 0);
  if (parBrigade(ctx, BRUME.cm)) bonus(ctx, boss.id, 'cm', parBrigade(ctx, BRUME.cm), 1);
  for (const a of artisans(ctx)) actions.etat(a.id, 'aveugle', 1);
  actions.annoncer({ id: 'lanternes', type: 'sur', texte: 'La brume ! Un sort Flambée la dissipe. Sinon, mets-toi à côté d\'une lanterne et rallume-la.', cases: m.lanternes.flatMap(l => voisines(l.case).filter(ctx.libre)), dansTours: 0 });
}
function lever(ctx: ContexteBoss): void {
  const m = memoire(ctx);
  m.brume = false;
  retirerAnnonce(ctx, 'lanternes');
  ctx.actions.retirerEtat(ctx.boss.id, 'derobe');
  for (const a of artisans(ctx)) ctx.actions.retirerEtat(a.id, 'aveugle');
  poserLanternes(ctx, true, m.lanternes.map(l => l.case));
}
/** Surpris en pleine promenade : il se fige. */
function dissiper(ctx: ContexteBoss): void {
  lever(ctx);
  ctx.actions.effet('brume-dissipee', { vers: [ctx.boss.case!], texte: 'La brume se lève : il se fige, une jambe en l\'air !' });
  ctx.actions.etat(ctx.boss.id, 'etourdi', 1);
}
/** Un légume sort de terre, pas trop près des artisans. */
function pousser(ctx: ContexteBoss): void {
  if (legumes(ctx).length >= parBrigade(ctx, RENFORT.max)) return;
  const A = artisans(ctx), pas = marche(ctx, ctx.boss.case!), places = autour(ctx, milieu(ctx), 7, c => ctx.libre(c) && pas(c) < Infinity && A.every(a => distance(a.case!, c) > 2)), place = ctx.alea.choix(places);
  if (place) ctx.actions.invoquer(ctx.alea.choix(LEGUMES)!, place, { victuailles: parBrigade(ctx, RENFORT.victuailles) });
}

// ---------------------------------------------------------------------------------------------------------------------
// Le cri et les légumes
// ---------------------------------------------------------------------------------------------------------------------

function crier(ctx: ContexteBoss, cases: readonly Case[]): void {
  const m = memoire(ctx), { boss, actions } = ctx, bouches = m.bouches.splice(0);
  actions.effet('cri-frayeur', { de: boss.case!, vers: [...cases], texte: 'BOUUUH !' });
  for (const a of ctx.vivants('artisans')) {
    if (!a.case || !contient(cases, a.case)) continue;
    const bouche = bouches.includes(a.id), avant = copieCase(a.case);
    actions.degats(a.id, bouche ? CRI.bouche : CRI.puissance, 'S', { puissance: true, raison: bouche ? 'Oreilles bouchées' : 'Une grande frayeur' });
    if (bouche || !a.vivant) continue;
    actions.pousser(a.id, dirVers(boss.case!, avant), CRI.recul);
    if (a.genre === 'artisan' && !meme(a.case, avant)) defi(ctx, 'meme-pas-peur', false);
  }
}
/** Le légume entamé qu'il peut apaiser d'ici : le plus mal en point. */
function apaisable(ctx: ContexteBoss, a: Combattant): Combattant | null {
  const portee = a.classe === 'legumancien' ? APAISER.legumancien : APAISER.portee;
  return legumes(ctx).filter(l => a.case && distance(l.case!, a.case) <= portee && part(l) <= APAISER.seuil).sort((x, y) => part(x) - part(y))[0] ?? null;
}

// ---------------------------------------------------------------------------------------------------------------------
// Ce qu'on montre
// ---------------------------------------------------------------------------------------------------------------------

function montrer(ctx: ContexteBoss): void {
  const { brume } = memoire(ctx);
  ctx.actions.jauge({ id: 'brume', nom: 'Brume', valeur: brume ? 2 : 1, max: 2, couleur: GRIS, texte: brume ? 'Il chasse, invisible. Dissipe-la : il se figera.' : 'Il fait clair : il ne bouge pas. La brume tombe à la prochaine manche.' });
  ctx.actions.consigne(brume ? 'La brume ! Un sort Flambée la dissipe. Sinon, rallume une lanterne : ' + LANTERNE.cm + ' CM, juste à côté.'
    : aEtat(ctx.boss, 'etourdi') ? 'Il est figé, une jambe en l\'air : frappe-le, il prend ' + FIGE + ' % de dégâts en plus !'
      : 'Il ne bouge pas quand il fait clair : frappe-le, puis finis ton tour hors de portée de son cri.');
}

export const grandeFrayeur: MecaniqueBoss = {
  id: 'grande-frayeur',
  preparer(ctx) {
    const pas = marche(ctx, ctx.boss.case!), m = milieu(ctx);
    // Une lanterne ne bouche jamais un passage étroit : il reste au moins trois cases libres autour d'elle.
    const places = autour(ctx, m, LANTERNE.rayon, c => ctx.libre(c) && pas(c) > 1 && pas(c) < Infinity && voisines(c).filter(ctx.libre).length === 4);
    poserLanternes(ctx, true, espacer(ctx.alea.melange(places), LANTERNE.n, LANTERNE.ecart));
    defi(ctx, 'eclaircies', false);
    defi(ctx, 'retourner-sa-veste', false);
    defi(ctx, 'meme-pas-peur', true);
    montrer(ctx);
  },
  debutManche(ctx) {
    const { boss, actions, etat } = ctx, m = memoire(ctx), cri = annonceDue(ctx, 'cri');
    if (cri) crier(ctx, cri.cases);
    if (etat.manche >= BRUME.premiere && (etat.manche - BRUME.premiere) % BRUME.chaque === 0) {
      tomber(ctx);
      pousser(ctx);
    } else {
      if (m.brume) lever(ctx);
      // Planté en terre : on ne le pousse pas, et son cri part d'où il est.
      if (!aEtat(boss, 'etourdi')) {
        actions.etat(boss.id, 'plante', 1);
        actions.annoncer({ id: 'cri', type: 'danger', texte: 'Il prend son souffle ! Quitte ces cases avant la prochaine manche, ou bouche-toi les oreilles.', cases: ctx.casesDe({ forme: 'rond', taille: CRI.rayon[etat.boss!.phase - 1]! }, boss.case!), dansTours: 1 });
      }
    }
    montrer(ctx);
  },
  debutTour(ctx, c) { if (c.id === ctx.boss.id && !memoire(ctx).brume) arreter(ctx, c.id); },
  finTour(ctx, c) { if (c.id === ctx.boss.id) montrer(ctx); },
  // N'importe quel sort Flambée lève la brume, même lancé dans le vide : à défaut de cible, on le jette à côté de soi.
  attraits: (ctx, artisan, sort) => (memoire(ctx).brume && estDe(sort, 'F') && artisan.case
    ? [{ case: null, valeur: 2 }, ...autour(ctx, artisan.case, Math.max(1, sort.rayon.min), () => true).map(c => ({ case: c, valeur: 0 }))] : []),
  apresSort(ctx, { lanceur, sort }) {
    const m = memoire(ctx);
    if (!m.brume || lanceur.camp !== 'artisans' || !estDe(sort, 'F')) return;
    dissiper(ctx);
    if (++m.flambees >= 3) defi(ctx, 'eclaircies', true);
    montrer(ctx);
  },
  modifierDegats(ctx, { cible, sort, valeur }) {
    return cible.id === ctx.boss.id && sort && aEtat(cible, 'etourdi') ? { valeur: valeur * (100 + FIGE) / 100, raison: 'Figé en plein pas' } : valeur;
  },
  apresDegats(ctx, { cible }) {
    const { boss, etat } = ctx;
    if (cible.id !== boss.id || !boss.vivant || part(boss) > 0.5 || etat.boss!.phase >= 2) return;
    ctx.actions.phase(2);
    montrer(ctx);
  },
  apresChute(ctx, c) {
    if (c.id !== ctx.boss.id) return;
    for (const l of legumes(ctx)) ctx.actions.retirer(l.id, 'Il se replante, l\'air de rien.');
  },
  actionsJoueur(ctx, artisan) {
    const m = memoire(ctx), cri = crie(ctx), l = apaisable(ctx, artisan), ici = artisan.case;
    if (!ici) return [];
    const pres = m.lanternes.some(k => distance(k.case, ici) === 1), bouche = m.bouches.includes(artisan.id);
    return [
      ...(m.brume ? [{ id: 'rallumer', nom: 'Rallumer', cm: LANTERNE.cm, disponible: pres, texte: 'Tu rallumes la lanterne : la brume se dissipe, et l\'épouvantail se fige.', ...(pres ? {} : { raison: 'Mets-toi à côté d\'une lanterne' }) }] : []),
      ...(cri ? [{ id: 'boucher', nom: 'Oreilles', cm: CRI.cm, disponible: !bouche, texte: 'Tu te bouches les oreilles jusqu\'à son cri : tu ne recules pas, et tu as bien moins mal.', ...(bouche ? { raison: 'Hein ? Quoi ?' } : {}) }] : []),
      ...(legumes(ctx).length ? [{
        id: 'apaiser', nom: 'Apaiser', cm: APAISER.cm, disponible: !!l, texte: l ? l.nom + ' se calme, et passe de ton côté.' : 'Un légume à la moitié de ses Victuailles ou moins passe de ton côté.',
        ...(l ? {} : { raison: artisan.classe === 'legumancien' ? 'Aucun légume assez entamé à ' + APAISER.legumancien + ' cases' : 'Aucun légume assez entamé à côté de toi' })
      }] : [])
    ];
  },
  agir(ctx, artisan, id) {
    const m = memoire(ctx);
    if (id === 'rallumer') dissiper(ctx);
    else if (id === 'boucher') {
      m.bouches.push(artisan.id);
      ctx.actions.effet('oreilles', { vers: [artisan.case!], texte: 'La la la la la !' });
    } else {
      const l = apaisable(ctx, artisan);
      if (!l) return { ok: false, raison: 'Aucun légume assez entamé par ici' };
      changerDeCamp(ctx, l.id, 'artisans');
      if (++m.apaises >= 2) defi(ctx, 'retourner-sa-veste', true);
      ctx.actions.effet('rire-apaise', { vers: [l.case!], texte: 'Là, là. Tout va bien.' });
    }
    montrer(ctx);
    return { ok: true, evenements: [] };
  },
  conseilIA(ctx, artisan) {
    const m = memoire(ctx), cri = crie(ctx), ici = artisan.case;
    if (!ici) return null;
    if (m.brume && m.lanternes.some(k => distance(k.case, ici) === 1)) return 'rallumer';
    if (apaisable(ctx, artisan)) return 'apaiser';
    // Plus de quoi frapper, et toujours dans les cases du cri : on se bouche les oreilles.
    return cri && artisan.cm < 3 && artisan.pas < 1 && contient(cri.cases, ici) && !m.bouches.includes(artisan.id) ? 'boucher' : null;
  }
};

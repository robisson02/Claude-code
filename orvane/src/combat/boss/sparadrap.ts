// Le Sparadrap (Sables-d'Olonne, « La Pyramide de Conserves ») : un rouleau d'adhésif qui s'attache à tout le monde.
//
// Les bandes. Chacun de ses coups colle une bande sur sa cible. À trois, elle est Adhérente : un élastique la ramène à deux cases de lui dès
// qu'elle s'éloigne (ou qu'il s'éloigne d'elle), et une manche plus tard il arrache tout d'un coup sec, ce qui fait très mal.
// S'en défaire : arracher ses bandes une par une (1 CM, ça pique), se faire décoller par un ami au contact (1 CM, toutes d'un coup), ou se
// trouver sous un sort de Flambée des artisans, qui les fait fondre.
// Le déballage. À la moitié de ses Victuailles, il se déroule : il frappe une case plus loin mais encaisse plus mal. Une manche sur deux, une
// tempête de sablé couvre tout un côté de lui, annoncé la manche d'avant : il faut passer de l'autre côté.
//
// Fiche attendue : le boss « sparadrap » (2 phases) ; aucun invité.
// Défi (memoire.defis) : « aucun-adherent » (personne n'a jamais porté trois bandes).
import type { Case } from '../../types/commun';
import { distance } from '../base';
import type { Combattant, ContexteBoss, MecaniqueBoss } from '../types';
import { aEtat, annonceDue, artisans, bonus, contient, debout, defi, frapperCases, meilleurChemin, memoireDe, part, pourcent, terrainEn } from './outils';

/** Bandes qui font un Adhérent (on n'en porte jamais plus), et longueur de l'élastique. */
const TROIS = 3, ELASTIQUE = 2;
/** En pour cent des Victuailles de l'artisan : arracher une bande, et tout perdre d'un coup sec. */
const PIQUE = 1, SEC = 16;
/** Déballé : ce qu'il encaisse en plus, et la portée qu'il gagne. */
const LAMBEAUX = { encaisse: 1.25, rayon: 1 };
const SABLE = { chaque: 2, puissance: 1.2, atteint: 3 };
const RUBAN = '#D8BE8A';

interface Memoire {
  bandes: Record<string, number>;
  /** Adhérents déjà prévenus : leurs bandes sautent à la prochaine manche. */
  prevenus: string[];
  /** Manche où il s'est déballé (0 : pas encore). */
  deballe: number;
  /** L'élastique est en train de ramener quelqu'un. */
  tire: boolean;
}
const memoire = (ctx: ContexteBoss): Memoire => memoireDe<Memoire>(ctx, { bandes: {}, prevenus: [], deballe: 0, tire: false });
const bandes = (ctx: ContexteBoss, id: string): number => memoire(ctx).bandes[id] ?? 0;
const adherents = (ctx: ContexteBoss): Combattant[] => artisans(ctx).filter(a => bandes(ctx, a.id) >= TROIS);
/** L'ami au contact qui porte le plus de bandes. */
const amiCollant = (ctx: ContexteBoss, a: Combattant): Combattant | undefined =>
  artisans(ctx).filter(x => x.id !== a.id && bandes(ctx, x.id) > 0 && distance(x.case!, a.case!) === 1).sort((x, y) => bandes(ctx, y.id) - bandes(ctx, x.id))[0];

function montrer(ctx: ContexteBoss): void {
  const m = memoire(ctx), { actions, etat } = ctx, tous = etat.combattants.filter(c => c.genre === 'artisan' && c.camp === 'artisans'), seul = tous.length < 2;
  for (const a of tous) {
    actions.jauge({ id: 'bandes-' + a.id, nom: seul ? 'Tes bandes' : 'Bandes de ' + a.nom, valeur: a.vivant ? bandes(ctx, a.id) : 0, max: a.vivant && (seul || bandes(ctx, a.id)) ? TROIS : 0, couleur: RUBAN, texte: 'À trois, on est Adhérent : impossible de s\'éloigner à plus de deux cases' });
  }
  const pris = adherents(ctx)[0];
  actions.consigne(
    pris ? seul ? 'Carte d\'Adhérent ! Arrache au moins une bande avant la prochaine manche, ou il tire d\'un coup sec.' : pris.nom + ' a sa carte d\'Adhérent ! Décolle ses bandes avant la prochaine manche, ou le Sparadrap tire d\'un coup sec.'
      : etat.boss!.annonces.some(a => a.id === 'tempete') ? 'Tempête de sablé à la prochaine manche : passe de l\'autre côté du Sparadrap.'
        : m.deballe ? 'Il part en lambeaux : frappe fort, et garde moins de trois bandes sur toi.' : 'Chaque coup te colle une bande. À trois, tu ne peux plus t\'éloigner : arrache-les avant.');
}

// ---------------------------------------------------------------------------------------------------------------------
// Coller, décoller, rappeler
// ---------------------------------------------------------------------------------------------------------------------

function coller(ctx: ContexteBoss, a: Combattant): void {
  const m = memoire(ctx), n = Math.min(TROIS, bandes(ctx, a.id) + 1);
  if (n === bandes(ctx, a.id)) return;
  m.bandes[a.id] = n;
  if (n === TROIS) defi(ctx, 'aucun-adherent', false);
  ctx.actions.effet('bande-colle', { de: ctx.boss.case!, vers: [a.case!], texte: n === TROIS ? 'Carte d\'Adhérent !' : 'Et une bande !' });
  montrer(ctx);
}
/** Lui laisse `reste` bandes ; sous trois, plus d'élastique ni de coup sec. */
function decoller(ctx: ContexteBoss, id: string, reste = 0): void {
  const m = memoire(ctx);
  m.bandes[id] = reste;
  if (reste < TROIS) m.prevenus = m.prevenus.filter(x => x !== id);
  montrer(ctx);
}
/** L'élastique : un Adhérent trop loin revient à deux cases, par le plus court chemin. */
function rappeler(ctx: ContexteBoss, a: Combattant): void {
  const m = memoire(ctx), { boss, actions } = ctx;
  if (m.tire || !a.case || !boss.case || bandes(ctx, a.id) < TROIS || distance(a.case, boss.case) <= ELASTIQUE || aEtat(a, 'plante')) return;
  const ici = boss.case, chemin = meilleurChemin(ctx, a.id, 12, c => -Math.max(0, distance(c, ici) - ELASTIQUE));
  if (!chemin.length) return;
  m.tire = true;
  actions.effet('elastique-bond', { de: a.case, vers: [chemin[chemin.length - 1]!], texte: 'Boing !' });
  actions.deplacer(a.id, chemin);
  m.tire = false;
}

// ---------------------------------------------------------------------------------------------------------------------
// La tempête de sablé
// ---------------------------------------------------------------------------------------------------------------------

/** Tout un côté de lui : celui d'où le plus d'artisans peuvent sortir en trois Pas, sinon le plus peuplé. */
function cote(ctx: ContexteBoss): Case[] {
  const { largeur, hauteur } = ctx.etat.carte, ici = ctx.boss.case!, ecart = (c: Case, d: Case) => (c[0] - ici[0]) * d[0] + (c[1] - ici[1]) * d[1];
  const note = (d: Case) => artisans(ctx).reduce((s, a) => { const e = ecart(a.case!, d); return s + (e <= 0 ? 0 : e <= SABLE.atteint ? 10 : 1); }, 0);
  const dir = ctx.alea.melange([[1, 0], [-1, 0], [0, 1], [0, -1]] as Case[]).sort((a, b) => note(b) - note(a))[0]!, out: Case[] = [];
  for (let y = 0; y < hauteur; y++) for (let x = 0; x < largeur; x++) if (ecart([x, y], dir) > 0 && terrainEn(ctx, [x, y]) === 'sol') out.push([x, y]);
  return out;
}

export const sparadrap: MecaniqueBoss = {
  id: 'sparadrap',
  preparer(ctx) {
    defi(ctx, 'aucun-adherent', true);
    montrer(ctx);
  },
  debutManche(ctx) {
    const m = memoire(ctx), { actions, boss, etat } = ctx, tempete = annonceDue(ctx, 'tempete');
    if (tempete) {
      actions.effet('tempete-sable', { vers: tempete.cases.filter((_, i) => i % 5 === 0), texte: 'Tempête de sablé !' });
      for (const a of frapperCases(ctx, tempete.cases, SABLE.puissance, 'S', { raison: 'Du sablé plein les yeux' })) if (debout(ctx, a.id)) actions.etat(a.id, 'aveugle', 1);
    }
    for (const a of adherents(ctx)) {
      if (!m.prevenus.includes(a.id) || !debout(ctx, a.id)) continue;
      actions.effet('coup-sec', { de: boss.case!, vers: [a.case!], texte: 'D\'un coup sec !' });
      decoller(ctx, a.id);
      actions.degats(a.id, pourcent(a, SEC), 'T', { raison: 'Arraché d\'un coup sec' });
    }
    m.prevenus = adherents(ctx).map(a => a.id);
    if (m.deballe && (etat.manche - m.deballe) % SABLE.chaque === 1) actions.annoncer({ id: 'tempete', texte: 'Tempête de sablé à la prochaine manche : passe de l\'autre côté de lui.', cases: cote(ctx), type: 'danger', dansTours: 1 });
    montrer(ctx);
  },
  modifierDegats: (ctx, { source, cible, valeur }) => (cible.id === ctx.boss.id && source?.camp === 'artisans' && memoire(ctx).deballe ? Math.round(valeur * LAMBEAUX.encaisse) : valeur),
  apresDegats(ctx, { source, cible, sort, valeur }) {
    const m = memoire(ctx), { boss, actions } = ctx;
    if (sort && valeur > 0 && source?.id === boss.id && cible.genre === 'artisan' && debout(ctx, cible.id)?.case) coller(ctx, cible);
    if (cible.id !== boss.id || m.deballe || !debout(ctx, boss.id) || part(boss) > 0.5) return;
    m.deballe = ctx.etat.manche;
    actions.phase(2);
    actions.effet('colere-deballage', { vers: [boss.case!], texte: 'Scrrratch ! Il se déroule !' });
    bonus(ctx, boss.id, 'rayon', LAMBEAUX.rayon, 0);
    montrer(ctx);
  },
  apresDeplacement(ctx, c) {
    if (c.id === ctx.boss.id) for (const a of adherents(ctx)) rappeler(ctx, a);
    else if (c.genre === 'artisan') rappeler(ctx, c);
  },
  /** Un sort de Flambée fait fondre les bandes de tous les artisans qu'il couvre. */
  attraits: (ctx, _, sort) => (sort.element === 'F' ? artisans(ctx).filter(a => a.case && bandes(ctx, a.id)).map(a => ({ case: a.case!, valeur: bandes(ctx, a.id) >= TROIS ? 3 : 0.6 * bandes(ctx, a.id) })) : []),
  apresSort(ctx, { lanceur, sort, zone }) {
    if (lanceur.camp !== 'artisans' || sort.element !== 'F') return;
    for (const a of artisans(ctx)) if (bandes(ctx, a.id) && contient(zone, a.case)) {
      ctx.actions.effet('flambee-bandes', { vers: [a.case!], texte: 'Les bandes fondent !' });
      decoller(ctx, a.id);
    }
  },
  apresChute: (ctx, c) => { if (c.genre === 'artisan') decoller(ctx, c.id); },
  actionsJoueur(ctx, artisan) {
    const ami = amiCollant(ctx, artisan), autres = artisans(ctx).some(a => a.id !== artisan.id && bandes(ctx, a.id) > 0);
    return [
      ...(bandes(ctx, artisan.id) ? [{ id: 'arracher', nom: 'Arracher une bande', cm: 1, disponible: true, texte: 'Tu arraches une de tes bandes. Ça pique : tu perds ' + PIQUE + ' % de tes Victuailles.' }] : []),
      ...(autres ? [{ id: 'decoller', nom: ami ? 'Décoller ' + ami.nom : 'Décoller un ami', cm: 1, disponible: !!ami, raison: 'Mets-toi à côté d\'un ami qui porte des bandes.', texte: 'Tu enlèves d\'un coup toutes les bandes d\'un ami à côté de toi. Ça le pique : il perd ' + PIQUE + ' % de ses Victuailles.' }] : [])
    ];
  },
  agir(ctx, artisan, action) {
    const qui = action === 'decoller' ? amiCollant(ctx, artisan) : artisan;
    if (!qui || !bandes(ctx, qui.id)) return { ok: false, raison: 'Il n\'y a aucune bande à arracher.' };
    ctx.actions.effet('papier-arrache', { de: artisan.case!, vers: [qui.case!], texte: 'Scratch !' });
    decoller(ctx, qui.id, action === 'decoller' ? 0 : bandes(ctx, qui.id) - 1);
    ctx.actions.degats(qui.id, pourcent(qui, PIQUE), 'T', { raison: 'Aïe !' });
    return { ok: true, evenements: [] };
  },
  // Ne jamais rester Adhérent ; avec un CM de trop, autant s'en servir.
  conseilIA(ctx, artisan) {
    const n = bandes(ctx, artisan.id), ami = amiCollant(ctx, artisan);
    if (ami && bandes(ctx, ami.id) >= TROIS - 1) return 'decoller';
    return n >= TROIS || (n && artisan.cm < 2) ? 'arracher' : null;
  }
};

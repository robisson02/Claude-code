// Le Moineau-Prix (Grand-Étal, en haut du beffroi) : il bâtit son nid brindille par brindille, et il ne résiste pas à une miette.
//
// Le nid. À chaque tour, il vole jusqu'à son nid, y pose une brindille (deux dans la seconde phase), puis il pique. Chaque brindille, huit au
// plus, rend ses coups plus forts. Au contact du nid, un artisan en retire une pour 1 CM.
// Les miettes. Un artisan en sème une poignée à ses pieds (2 CM, une manche sur trois pour toute la brigade). À son tour, le moineau s'y pose
// en battant des ailes : la case et ses voisines, annoncées, sont touchées. Il picore, il oublie son nid, et il ne fait rien d'autre. Le bec
// plein, il encaisse plus jusqu'à son tour suivant.
// La sieste. Deux poignées, une dans chaque main : il dort tout son tour suivant.
//
// Fiche attendue : le boss « moineau-prix » (2 phases, quelques Pas, des coups de près et de loin). Pas d'invité.
// Défis (memoire.defis) : « nid-vide » (plus une brindille au dernier coup), « deux-siestes » (endormi deux fois).
import type { Case } from '../../types/commun';
import { copieCase, distance } from '../base';
import type { Combattant, ContexteBoss, MecaniqueBoss } from '../types';
import { artisans, autour, debout, defi, frapperCases, memoireDe, milieu, part, retirerAnnonce, terrainEn, voisines } from './outils';

const NID = { max: 8, parTour: 1, enGros: 2, degats: 8 };
const MIETTES = { cm: 2, attente: 3, ailes: 0.8, encaisse: 1.4, jabot: 2 };
const DEFAIRE = 1;
const PAILLE = '#C9A05A', JABOT = '#D94A3D';

interface Memoire {
  /** Où est le nid, et ce qu'il compte de brindilles. */
  nid: Case | null;
  brindilles: number;
  /** La poignée au sol : sa case et l'objet posé. */
  miettes: { ou: Case; objet: string } | null;
  /** Manche à partir de laquelle on peut en semer une autre. */
  prochaine: number;
  jabot: number;
  plein: boolean;
  /** Manche de sa dernière sieste. */
  sieste: number;
  siestes: number;
}
const memoire = (ctx: ContexteBoss): Memoire => memoireDe<Memoire>(ctx, { nid: null, brindilles: 0, miettes: null, prochaine: 1, jabot: 0, plein: false, sieste: 0, siestes: 0 });
const peutSemer = (ctx: ContexteBoss): boolean => !memoire(ctx).miettes && ctx.etat.manche >= memoire(ctx).prochaine;
const auNid = (ctx: ContexteBoss, c: Case | null): boolean => { const { nid } = memoire(ctx); return !!nid && !!c && distance(nid, c) === 1; };

function montrer(ctx: ContexteBoss): void {
  const m = memoire(ctx), { actions, etat } = ctx;
  defi(ctx, 'nid-vide', !m.brindilles);
  actions.jauge({ id: 'nid', nom: 'Nid', valeur: m.brindilles, max: NID.max, couleur: PAILLE, texte: `Chaque brindille : ses coups font ${NID.degats} % de plus` });
  actions.jauge({ id: 'jabot', nom: 'Jabot', valeur: m.jabot, max: MIETTES.jabot, couleur: JABOT, texte: 'Deux poignées de miettes, et il fait la sieste' });
  actions.consigne(
    m.sieste === etat.manche ? 'Il fait la sieste, un tour entier : frappe, ou défais son nid !'
      : m.miettes ? 'Il a vu les miettes : il va s\'y poser. Écarte-toi de ses ailes !'
        : m.plein ? 'Il a le bec plein : frappe ! Il encaisse 40 % de plus.'
          : peutSemer(ctx) ? 'Sème des miettes (2 CM) : il ira les picorer et oubliera son nid.'
            : 'Il retourne à son nid. Défais-le, au contact : 1 CM la brindille.'
  );
}

// ---------------------------------------------------------------------------------------------------------------------
// Voler, picorer, bâtir
// ---------------------------------------------------------------------------------------------------------------------

function voler(ctx: ContexteBoss, vers: Case, effet: string): void {
  ctx.actions.effet(effet, { de: ctx.boss.case!, vers: [vers] });
  ctx.actions.teleporter(ctx.boss.id, vers);
}
/** Il se pose sur les miettes, les ailes grandes ouvertes, et il mange. À la deuxième poignée, il s'endort. */
function picorer(ctx: ContexteBoss): void {
  const m = memoire(ctx), { actions, boss, etat } = ctx, { ou, objet } = m.miettes!;
  m.miettes = null;
  voler(ctx, ou, 'bond-miettes');
  retirerAnnonce(ctx, 'miettes');
  frapperCases(ctx, [ou, ...voisines(ou)], MIETTES.ailes, 'S', { raison: 'Coup d\'aile' });
  actions.retirerCase(objet);
  if (!debout(ctx, boss.id)) return;
  m.plein = true;
  m.jabot++;
  actions.effet('croque-miettes', { vers: [boss.case!], texte: 'Cui ! Des miettes !' });
  if (m.jabot < MIETTES.jabot) return;
  m.jabot = 0;
  m.sieste = etat.manche + 1;
  defi(ctx, 'deux-siestes', ++m.siestes >= 2);
  actions.effet('festin-sieste', { vers: [boss.case!], texte: 'Ouf… Je ferme un œil. Les deux, tiens.' });
}
/** Une brindille de plus, s'il trouve une place au bord du nid. */
function batir(ctx: ContexteBoss): void {
  const m = memoire(ctx), { actions, boss, etat } = ctx, cibles = artisans(ctx), nid = m.nid!;
  if (!auNid(ctx, boss.case)) {
    const loin = (c: Case) => Math.min(...cibles.map(a => distance(a.case!, c)), Infinity), place = voisines(nid).filter(ctx.libre).sort((a, b) => loin(a) - loin(b))[0];
    if (!place) { actions.effet('colere-nid', { vers: [nid], texte: 'Hé ! C\'est mon nid !' }); return; }
    voler(ctx, place, 'bond-nid');
  }
  if (m.brindilles >= NID.max) return;
  m.brindilles = Math.min(NID.max, m.brindilles + (etat.boss!.phase > 1 ? NID.enGros : NID.parTour));
  actions.effet('chute-brindille', { vers: [nid], texte: m.brindilles >= NID.max ? 'Le nid est fini !' : 'Une brindille de plus !' });
}

export const moineauPrix: MecaniqueBoss = {
  id: 'moineau-prix',
  preparer(ctx) {
    const m = memoire(ctx), { actions, boss } = ctx, degage = (c: Case) => ctx.libre(c) && voisines(c).every(v => terrainEn(ctx, v) === 'sol'), centre = milieu(ctx);
    m.nid = copieCase(autour(ctx, centre, 5, degage)[0] ?? autour(ctx, centre, 9)[0] ?? centre);
    actions.poserCase(m.nid, { aspect: 'nid-tas-de-brindilles', texte: 'Le Nid-de-Prix', tours: 0, bloque: true });
    const place = voisines(m.nid).filter(ctx.libre).sort((a, b) => distance(a, boss.case!) - distance(b, boss.case!))[0];
    if (place) actions.teleporter(boss.id, place);
    defi(ctx, 'deux-siestes', false);
    montrer(ctx);
  },
  debutManche(ctx) {
    const m = memoire(ctx);
    if (m.sieste === ctx.etat.manche) ctx.actions.etat(ctx.boss.id, 'etourdi', 1);
    montrer(ctx);
  },
  jouer(ctx) {
    const m = memoire(ctx), picore = !!m.miettes;
    m.plein = false;
    if (picore) picorer(ctx); else batir(ctx);
    if (debout(ctx, ctx.boss.id)) montrer(ctx);
    return picore;
  },
  modifierDegats(ctx, { source, cible, valeur }) {
    const m = memoire(ctx), { boss } = ctx;
    if (cible.id === boss.id && m.plein && source?.camp === 'artisans') return { valeur: Math.round(valeur * MIETTES.encaisse), raison: 'Bec plein' };
    return source?.id === boss.id && cible.camp === 'artisans' ? Math.round(valeur * (1 + m.brindilles * NID.degats / 100)) : valeur;
  },
  apresDegats(ctx, { cible }) {
    const { boss, actions, etat } = ctx;
    if (cible.id !== boss.id || etat.boss!.phase > 1 || part(boss) > 0.5 || !debout(ctx, boss.id)) return;
    actions.phase(2);
    actions.effet('colere-moineau', { vers: [boss.case!], texte: 'Puisque c\'est ça, j\'achète en gros !' });
  },
  apresChute(ctx, c, _par, ou) {
    if (c.id === ctx.boss.id && ou) ctx.actions.effet('envol-moineau', { de: ou, texte: 'Cui ! Bon. Je vais nicher ailleurs.' });
  },
  actionsJoueur(ctx, artisan) {
    const m = memoire(ctx), pret = peutSemer(ctx), pres = auNid(ctx, artisan.case);
    return [
      {
        id: 'semer', nom: 'Semer des miettes', cm: MIETTES.cm, disponible: pret, raison: m.miettes ? 'Il y a déjà des miettes au sol.' : `Plus de miettes avant la manche ${m.prochaine}.`,
        texte: 'Une poignée tombe à tes pieds. À son tour, il s\'y pose en battant des ailes, il picore, et il oublie son nid. Écarte-toi !'
      },
      {
        id: 'defaire', nom: 'Défaire le nid', cm: DEFAIRE, disponible: pres && m.brindilles > 0, raison: pres ? 'Le nid est vide.' : 'Mets-toi à côté du nid.',
        texte: `Tu retires une brindille du nid : ses coups font ${NID.degats} % de moins.`
      }
    ];
  },
  agir(ctx, artisan, id) {
    const m = memoire(ctx), { actions, etat } = ctx;
    if (id === 'semer') {
      if (!peutSemer(ctx)) return { ok: false, raison: 'Plus de miettes pour le moment.' };
      const ou = copieCase(artisan.case!);
      m.miettes = { ou, objet: actions.poserCase(ou, { aspect: 'miettes-par-terre', texte: 'Des miettes', tours: 0 }) };
      m.prochaine = etat.manche + MIETTES.attente;
      actions.effet('poudre-miettes', { vers: [ou] });
      actions.annoncer({ id: 'miettes', texte: 'Il va se poser ici : gare aux ailes !', cases: [ou, ...voisines(ou)].filter(c => terrainEn(ctx, c) === 'sol'), type: 'danger', dansTours: 0 });
    } else {
      if (!auNid(ctx, artisan.case) || !m.brindilles) return { ok: false, raison: 'Il n\'y a rien à défaire ici.' };
      m.brindilles--;
      actions.effet('chute-brindille', { vers: [m.nid!], texte: 'Crac ! Une brindille de moins' });
    }
    montrer(ctx);
    return { ok: true, evenements: [] };
  },
  // Semer dès qu'on peut ; défaire le nid quand il pèse, ou avec les derniers CM.
  conseilIA(ctx, artisan: Combattant) {
    if (peutSemer(ctx)) return 'semer';
    return auNid(ctx, artisan.case) && memoire(ctx).brindilles > (artisan.cm < 3 ? 0 : 2) ? 'defaire' : null;
  }
};

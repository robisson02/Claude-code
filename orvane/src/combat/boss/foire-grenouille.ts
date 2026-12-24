// La Foire-Grenouille (Hauts-de-Cuisse, « La Mare au Bazar ») : la Reine du Fourbi tient un vide-grenier, et elle garde tout.
//
// Les tas. Cinq Tas-de-Bonnes-Affaires traînent dans la salle. Elle saute de tas en tas ; collée à l'un d'eux, elle se cache derrière et
// n'encaisse que la moitié des coups. Au contact, un artisan fouille un tas pour 1 CM : il disparaît, avec ce qu'il cachait dedans (bonne
// affaire, piège à souris ou têtard). On peut aussi le casser de loin : plus de piège, plus d'affaire, mais le têtard sort quand même.
// La langue. Elle gobe un objet du sac et s'en sert à son tour suivant. Lui faire perdre assez de Victuailles d'ici là : elle le recrache.
// Les têtards. Un Tôt-ou-Têtard qui passe trois manches debout devient grenouille : bien plus costaud.
// À la moitié de ses Victuailles, tout doit disparaître : elle vide son grenier, trois tas de plus.
// Personne à sa portée pendant deux manches : elle s'impatiente, quitte ses tas et saute droit sur le client le plus proche.
//
// Fiches attendues : le boss « foire-grenouille » (2 phases, sans Pas : elle saute ; un sort « Langue de belle-mère »), « tas-de-bonnes-affaires »
// (fragile, immobile) et « tot-ou-tetard ».
// Défis (memoire.defis) : « range-ta-chambre » (plus un tas au dernier coup), « aucune-grenouille », « rien-dans-les-poches » (aucun objet volé utilisé).
import type { Case } from '../../types/commun';
import { copieCase, distance } from '../base';
import { objetDeCombat } from '../objets';
import type { Combattant, ContexteBoss, MecaniqueBoss } from '../types';
import {
  artisans, autour, bonus, bouclier, debout, defi, donnerObjet, espacer, horsJeu, interet, marche, memoireDe, milieu, part, pourcent, terrainEn, voisines, volerObjet
} from './outils';

const TAS = 'tas-de-bonnes-affaires', TETARD = 'tot-ou-tetard', LANGUE = 'langue-de-belle-mere';
type Cachette = 'affaire' | 'piege' | 'tetard';
/** Ce que cachent les cinq premiers tas (seul, ou à plusieurs), puis les trois du grenier. */
const FOURBI: Record<'seul' | 'brigade' | 'grenier', Cachette[]> = {
  seul: ['affaire', 'affaire', 'affaire', 'piege', 'tetard'], brigade: ['affaire', 'affaire', 'piege', 'tetard', 'tetard'], grenier: ['affaire', 'piege', 'tetard']
};
const PLACE = { rayon: 5, ecart: 3 };
/** Part d'un coup qui passe quand elle est cachée, et portée de ses sauts. */
const CACHEE = 0.5, SAUT = 5;
/** Personne à moins de `portee` cases pendant `manches` manches : elle perd patience et quitte ses tas (sinon, deux joueurs prudents danseraient sans fin). */
const PATIENCE = { portee: 4, manches: 2 };
/** Le vol, en pour cent de ses Victuailles à elle : ce qu'il faut lui faire perdre, et ce que l'objet lui rend. */
const VOL = { recrache: 6, rend: 9 };
const CROISSANCE = { manches: 3, victuailles: 2, degats: 60 };
/** Fouiller, en pour cent des Victuailles de l'artisan : le piège, le panier, la poêle ; et le bonus de la bougie. */
const FOUILLE = { cm: 1, piege: 8, panier: 12, poele: 12, bougie: 40 };
const OSIER = '#C99A5B', LANGUE_ROSE = '#C4606A', MARE = '#7FA650';

interface Memoire {
  /** Ce que cache chaque tas encore debout. */
  tas: Record<string, Cachette>;
  poses: number;
  /** Manche où chaque têtard devient grenouille. */
  tetards: Record<string, number>;
  poche: { de: string; ref: string | null; nom: string; perdu: number } | null;
  grenier: boolean;
  /** Manches de suite sans personne à sa portée. */
  seule: number;
}
const memoire = (ctx: ContexteBoss): Memoire => memoireDe<Memoire>(ctx, { tas: {}, poses: 0, tetards: {}, poche: null, grenier: false, seule: 0 });

/** Les tas collés à cette case. */
const tasPres = (ctx: ContexteBoss, c: Case | null): string[] => (c ? Object.keys(memoire(ctx).tas).filter(id => { const t = debout(ctx, id); return !!t?.case && distance(t.case, c) === 1; }) : []);
const cachee = (ctx: ContexteBoss): boolean => tasPres(ctx, ctx.boss.case).length > 0;
const seuil = (ctx: ContexteBoss): number => pourcent(ctx.boss, VOL.recrache);

// ---------------------------------------------------------------------------------------------------------------------
// Ce que l'écran dit
// ---------------------------------------------------------------------------------------------------------------------

function montrer(ctx: ContexteBoss): void {
  const m = memoire(ctx), { actions, etat } = ctx, tas = Object.keys(m.tas).length, tetards = Object.entries(m.tetards).filter(([id]) => debout(ctx, id));
  // Seul un tas qui la cache intéresse l'ordinateur.
  const devant = tasPres(ctx, ctx.boss.case);
  for (const id of Object.keys(m.tas)) interet(ctx, id, devant.includes(id) ? 1 : 0);
  defi(ctx, 'range-ta-chambre', !tas);
  actions.jauge({ id: 'tas', nom: 'Tas à fouiller', valeur: tas, max: m.poses, couleur: OSIER, texte: 'Collée à un tas, elle n\'encaisse que la moitié des coups' });
  actions.jauge({ id: 'poche', nom: 'Recrache !', valeur: Math.min(seuil(ctx), m.poche?.perdu ?? 0), max: m.poche ? seuil(ctx) : 0, couleur: LANGUE_ROSE, texte: 'Jauge pleine avant son tour : elle recrache ce qu\'elle a volé' });
  const reste = Math.min(...tetards.map(([, n]) => n)) - etat.manche;
  actions.jauge({ id: 'tetards', nom: 'Têtard pressé', valeur: tetards.length ? CROISSANCE.manches - reste : 0, max: tetards.length ? CROISSANCE.manches : 0, couleur: MARE, texte: 'Jauge pleine : il devient grenouille' });
  actions.consigne(
    m.poche ? 'Elle a gobé : ' + m.poche.nom + '. Fais-lui perdre ' + Math.max(1, seuil(ctx) - m.poche.perdu) + ' Victuailles avant son tour, elle le recrachera !'
      : tetards.length && reste <= 1 ? 'Le têtard devient grenouille à la prochaine manche : bats-le vite !'
        : devant.length ? 'Elle se cache derrière un tas : fouille-le (1 CM, au contact) ou casse-le, puis frappe.'
          : tas ? 'Elle est à découvert : frappe ! Puis fouille les autres tas, avant qu\'elle y saute.' : 'Plus un tas où se cacher : frappe fort !');
}

// ---------------------------------------------------------------------------------------------------------------------
// Le fourbi
// ---------------------------------------------------------------------------------------------------------------------

function poser(ctx: ContexteBoss, quoi: readonly Cachette[], centre: Case): void {
  const m = memoire(ctx), { actions, boss, etat } = ctx, pas = marche(ctx, boss.case!), departs = etat.carte.departs[etat.depart]!.artisans, occupees = Object.keys(m.tas).map(id => debout(ctx, id)!.case!);
  const places = autour(ctx, centre, PLACE.rayon, c => ctx.libre(c) && pas(c) < Infinity && voisines(c).filter(v => terrainEn(ctx, v) === 'sol').length === 4
    && !departs.some(d => distance(d, c) < 2) && occupees.every(o => distance(o, c) >= PLACE.ecart - 1));
  const cachettes = ctx.alea.melange(quoi);
  espacer(ctx.alea.melange(places), quoi.length, PLACE.ecart).forEach((c, i) => {
    const id = actions.invoquer(TAS, c);
    if (!id) return;
    m.tas[id] = cachettes[i]!;
    m.poses++;
    horsJeu(ctx, id);
    interet(ctx, id, 0);
    actions.etat(id, 'plante', 0);
  });
}
/** Un tas disparaît : fouillé par `qui`, ou cassé de loin. */
function vider(ctx: ContexteBoss, id: string, ou: Case, qui: Combattant | null): void {
  const m = memoire(ctx), { actions } = ctx, cachette = m.tas[id];
  if (!cachette) return;
  delete m.tas[id];
  if (cachette === 'tetard') {
    const t = actions.invoquer(TETARD, ou);
    actions.effet('naissance-tetard', { vers: [ou], texte: 'Coucou ! J\'arrive trop tôt ?' });
    if (t) m.tetards[t] = ctx.etat.manche + CROISSANCE.manches;
  } else if (!qui) actions.effet('papier-casse', { vers: [ou], texte: 'Crac ! Vendu en l\'état' });
  else if (cachette === 'piege') {
    actions.effet('piege-souris', { de: ou, vers: [qui.case!], texte: 'Clac ! Un piège à souris' });
    actions.degats(qui.id, pourcent(qui, FOUILLE.piege), 'T', { raison: 'Piège à souris' });
  } else {
    const dire = (texte: string) => actions.effet('papier-trouvaille', { de: ou, vers: [qui.case!], texte });
    ctx.alea.choix([
      () => { dire('Une bougie parfumée : ça réchauffe !'); bonus(ctx, qui.id, 'degatsPct', FOUILLE.bougie, 1); },
      () => { dire('Un panier garni !'); actions.soin(qui.id, pourcent(qui, FOUILLE.panier), 'Panier garni'); },
      () => { dire('Une poêle en cuivre : quel bouclier !'); bouclier(ctx, qui.id, pourcent(qui, FOUILLE.poele), 2); }
    ])!();
  }
  montrer(ctx);
}

// ---------------------------------------------------------------------------------------------------------------------
// Sauter, gober, recracher
// ---------------------------------------------------------------------------------------------------------------------

/** D'un tas à un autre, au plus près d'un artisan ; sans autre tas à portée, ou lasse d'attendre un client, elle saute droit vers lui. */
function sauter(ctx: ContexteBoss): void {
  const { boss, actions } = ctx, ici = boss.case!, avant = tasPres(ctx, ici), cibles = artisans(ctx);
  if (!cibles.length) return;
  const loin = (c: Case) => Math.min(...cibles.map(a => distance(a.case!, c))), libres = autour(ctx, ici, SAUT);
  const m = memoire(ctx), lasse = m.seule >= PATIENCE.manches;
  const autres = lasse ? [] : libres.filter(c => tasPres(ctx, c).some(id => !avant.includes(id))), choix = autres.length ? autres : avant.length && !lasse ? [] : libres;
  const mieux = choix.reduce<Case | null>((m, c) => (!m || loin(c) < loin(m) ? c : m), null);
  m.seule = loin(mieux ?? ici) > PATIENCE.portee ? m.seule + 1 : 0;
  if (!mieux || distance(mieux, ici) === 0) return;
  actions.effet('bond-tas', { de: ici, vers: [mieux] });
  actions.teleporter(boss.id, mieux);
}
function gober(ctx: ContexteBoss, a: Combattant): void {
  const m = memoire(ctx), ref = volerObjet(ctx, a.id);
  m.poche = { de: a.id, ref, nom: (ref && objetDeCombat(ref)?.nom) || 'le goûter de ' + a.nom, perdu: 0 };
  ctx.actions.effet('langue-gobe', { de: ctx.boss.case!, vers: [a.case!], texte: 'Gloup ! ' + m.poche.nom });
}
/** Ce qu'elle a volé lui profite, au début de son tour. */
function profiter(ctx: ContexteBoss): void {
  const m = memoire(ctx), { boss, actions } = ctx;
  if (!m.poche) return;
  defi(ctx, 'rien-dans-les-poches', false);
  actions.effet('repas-vole', { vers: [boss.case!], texte: 'Miam ! ' + m.poche.nom });
  m.poche = null;
  actions.soin(boss.id, pourcent(boss, VOL.rend), 'Pris dans ton sac');
}
function recracher(ctx: ContexteBoss): void {
  const m = memoire(ctx), { de, ref, nom } = m.poche!, a = debout(ctx, de);
  m.poche = null;
  ctx.actions.effet('chute-objet', { de: ctx.boss.case!, vers: a?.case ? [a.case] : [], texte: 'Beurk ! Elle recrache : ' + nom });
  if (a && ref) donnerObjet(ctx, de, ref);
}

export const foireGrenouille: MecaniqueBoss = {
  id: 'foire-grenouille',
  preparer(ctx) {
    const { boss, actions, etat } = ctx;
    for (const cle of ['aucune-grenouille', 'rien-dans-les-poches']) defi(ctx, cle, true);
    poser(ctx, etat.combattants.filter(c => c.genre === 'artisan').length > 1 ? FOURBI.brigade : FOURBI.seul, milieu(ctx));
    // Elle commence derrière le tas le plus proche.
    const cachette = autour(ctx, boss.case!, 12, c => ctx.libre(c) && tasPres(ctx, c).length > 0)[0];
    if (cachette) actions.teleporter(boss.id, cachette);
    montrer(ctx);
  },
  debutManche(ctx) {
    const m = memoire(ctx), { actions, etat } = ctx;
    for (const [id, n] of Object.entries(m.tetards)) {
      const t = debout(ctx, id);
      if (t && n > etat.manche) continue;
      delete m.tetards[id];
      if (!t?.case) continue;
      const ou = copieCase(t.case);
      defi(ctx, 'aucune-grenouille', false);
      actions.effet('mue-grenouille', { vers: [ou], texte: 'Croâ ! Ça y est, je suis grand !' });
      actions.retirer(id);
      const g = actions.invoquer(TETARD, ou, { nom: 'Grenouille toute neuve' });
      if (g) { const k = debout(ctx, g)!; k.victuaillesMax *= CROISSANCE.victuailles; k.victuailles = k.victuaillesMax; bonus(ctx, g, 'degatsPct', CROISSANCE.degats, 0); }
    }
    montrer(ctx);
  },
  jouer(ctx) {
    profiter(ctx);
    sauter(ctx);
    montrer(ctx);
    return false;
  },
  modifierDegats: (ctx, { source, cible, valeur }) => (cible.id === ctx.boss.id && source?.camp === 'artisans' && cachee(ctx) ? { valeur: Math.round(valeur * CACHEE), raison: 'Cachée derrière son fourbi' } : valeur),
  apresDegats(ctx, { source, cible, sort, perdu }) {
    const m = memoire(ctx), { boss, actions } = ctx;
    if (sort?.id.endsWith(LANGUE) && source?.id === boss.id && cible.genre === 'artisan' && debout(ctx, cible.id)?.case && !m.poche) { gober(ctx, cible); montrer(ctx); }
    if (cible.id !== boss.id || !debout(ctx, boss.id) || perdu <= 0) return;
    if (m.poche && source?.camp === 'artisans' && (m.poche.perdu += perdu) >= seuil(ctx)) recracher(ctx);
    if (!m.grenier && part(boss) <= 0.5) {
      m.grenier = true;
      actions.phase(2);
      actions.effet('solde-grenier', { vers: [boss.case!], texte: 'Tout doit disparaître !' });
      poser(ctx, FOURBI.grenier, boss.case!);
    }
    montrer(ctx);
  },
  apresChute(ctx, c, _par, ou) {
    const m = memoire(ctx);
    if (c.id === ctx.boss.id) { for (const id of [...Object.keys(m.tas), ...Object.keys(m.tetards)]) if (debout(ctx, id)) ctx.actions.retirer(id); return; }
    if (m.tas[c.id] && ou) vider(ctx, c.id, ou, null);
    else if (c.id in m.tetards) { delete m.tetards[c.id]; montrer(ctx); }
  },
  actionsJoueur(ctx, artisan) {
    if (!Object.keys(memoire(ctx).tas).length) return [];
    return [{
      id: 'fouiller', nom: 'Fouiller le tas', cm: FOUILLE.cm, disponible: tasPres(ctx, artisan.case).length > 0, raison: 'Mets-toi à côté d\'un tas.',
      texte: 'Tu vides un tas à côté de toi : une bonne affaire, un piège à souris, ou un têtard. Et la Foire-Grenouille perd une cachette.'
    }];
  },
  agir(ctx, artisan) {
    const pres = tasPres(ctx, artisan.case), devant = tasPres(ctx, ctx.boss.case), id = pres.find(x => devant.includes(x)) ?? pres[0], ou = id ? copieCase(debout(ctx, id)!.case!) : null;
    if (!id || !ou) return { ok: false, raison: 'Aucun tas à côté de toi.' };
    ctx.actions.effet('papier-fouille', { de: artisan.case!, vers: [ou] });
    ctx.actions.retirer(id);
    vider(ctx, id, ou, artisan);
    return { ok: true, evenements: [] };
  },
  // Fouiller le tas qui la cache, tant qu'il reste de quoi frapper ensuite ; les autres, avec un CM de trop.
  conseilIA(ctx, artisan) {
    const pres = tasPres(ctx, artisan.case), devant = tasPres(ctx, ctx.boss.case);
    return pres.some(id => devant.includes(id)) || (pres.length && artisan.cm < 3) ? 'fouiller' : null;
  }
};

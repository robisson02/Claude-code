// Le Mammoutarde (La Côte de Bœuf, « Le Fond du Pot ») : un colosse de moutarde forte, figé dans du gros sel. Elle lui monte au nez.
//
// La moutarde au nez. Chaque sort d'artisan qui le blesse fait monter la jauge d'un cran. Pleine au début d'une manche, il retient son souffle : il ne
// bouge plus, et tout ce qui va prendre se voit. À la manche suivante, il éternue devant lui, il part en arrière, et ça le soulage : il reprend 5 % de
// ses Victuailles. On se met sur le côté, ou on le mouche (2 CM, juste à côté de lui) : quatre crans de moins, l'éternuement passe, et le mouchoir de
// cet artisan sèche 3 manches. En phase 2, il éternue toujours deux fois, à une manche d'écart.
// Le nuage. Devant lui, la moutarde fait mal, aveugle, et reste au sol jusqu'à la fin de la manche suivante : qui y commence son tour est aveuglé.
// Les croûtes de sel. Quatre au départ ; une vague en emporte une à la fin de son tour, sauf s'il retient son souffle. Chacune lui épargne 8 % des
// dégâts, mais lui coûte 1 Pas et 2 CM, et raccourcit son recul de 2 cases. Un sort Terroir ou « Le saler » (1 CM) en remet une, un sort Eaudace en
// retire une : une fois par artisan et par manche.
//
// Fiche attendue : le boss « mammoutarde » (2 phases ; ses CM et ses Pas sont ceux qu'il a sous quatre croûtes).
// Défis (memoire.defis) : « avant-trois » (moins de trois éternuements), « sans-aveugle » (aucun artisan aveuglé par la moutarde).
// « Sans Eaudace » vient du moteur.
import type { Case } from '../../types/commun';
import type { SortDef } from '../../types/contenu';
import { copieCase, distance, meme } from '../base';
import type { Combattant, ContexteBoss, MecaniqueBoss } from '../types';
import {
  aEtat, annonceDue, arreter, artisans, autour, bonus, contient, defi, dirVers, frapperCases, ligne, memoireDe, parBrigade, part, plusProche, pourcent, regarder, retirerAnnonce
} from './outils';

/** Crans de la jauge, de 1 à 4 artisans. */
const NEZ = [6, 9, 12, 15] as const;
/** Le mouchoir : son prix, ce qu'il enlève, et les manches qu'il met à sécher. */
const MOUCHER = { cm: 2, crans: 4, seche: 3 };
/** Croûtes au départ ; ce que coûte le saler. Par croûte : dégâts qu'elle lui épargne, en %, CM qu'elle lui coûte (et 1 Pas), cases de recul en moins. */
const SEL = { max: 4, prix: 1, epargne: 8, cm: 2, recul: 2 };
/** Longueur du nuage, force du nuage et du recul (en coups du boss), manches où la moutarde reste au sol, Victuailles qu'il reprend, en %. */
const ATCHOUM = { longueur: 4, nuage: 1.4, recul: 1.4, tenue: 2, soulage: 5, defi: 3 };
const MOUTARDE = '#D9A21B', GRIS = '#C9D2D6';

interface Memoire {
  nez: number;
  sel: number;
  /** Là où il va éternuer ; null : il respire. */
  sens: Case | null;
  /** Phase 2 : le premier des deux est parti, l'autre arrive. */
  second: boolean;
  atchoums: number;
  nuages: { cases: Case[]; objet: string; fin: number }[];
  /** Le sort en cours l'a blessé. */
  pique: boolean;
  /** Dernière manche où chaque artisan l'a mouché, et où il a touché au sel. */
  mouche: Record<string, number>;
  sale: Record<string, number>;
}
const memoire = (ctx: ContexteBoss): Memoire =>
  memoireDe<Memoire>(ctx, { nez: 0, sel: SEL.max, sens: null, second: false, atchoums: 0, nuages: [], pique: false, mouche: {}, sale: {} });
const plein = (ctx: ContexteBoss): number => parBrigade(ctx, NEZ);

// ---------------------------------------------------------------------------------------------------------------------
// L'éternuement
// ---------------------------------------------------------------------------------------------------------------------

const nuage = (ctx: ContexteBoss, sens: Case): Case[] => ctx.casesDe({ forme: 'cone', taille: ATCHOUM.longueur, tailleMin: 1 }, ctx.boss.case!, sens);
const recul = (ctx: ContexteBoss, sens: Case): Case[] => ligne(ctx, ctx.boss.case!, [-sens[0] || 0, -sens[1] || 0], SEL.recul * (SEL.max - memoire(ctx).sel));
const regarderDevant = (ctx: ContexteBoss, sens: Case): void => { const [x, y] = ctx.boss.case!; regarder(ctx, ctx.boss.id, [x + sens[0], y + sens[1]]); };

/** Montre tout ce qui va prendre. À refaire dès qu'on le pousse, ou que le sel change. */
function viser(ctx: ContexteBoss): void {
  const { sens } = memoire(ctx), { actions } = ctx;
  if (!sens) return;
  regarderDevant(ctx, sens);
  retirerAnnonce(ctx, 'recul');
  actions.annoncer({ id: 'atchoum', type: 'danger', dansTours: 1, cases: nuage(ctx, sens), texte: 'Il va éternuer par ici ! Mets-toi sur le côté, ou va le moucher.' });
  const derriere = recul(ctx, sens);
  if (derriere.length) actions.annoncer({ id: 'recul', type: 'danger', dansTours: 1, cases: derriere, texte: 'En éternuant, il partira en arrière jusqu\'ici. Le saler raccourcit son recul.' });
}
function respirer(ctx: ContexteBoss): void {
  const m = memoire(ctx);
  m.sens = null;
  m.second = false;
  retirerAnnonce(ctx, 'atchoum');
  retirerAnnonce(ctx, 'recul');
}
function eternuer(ctx: ContexteBoss): void {
  const m = memoire(ctx), { boss, actions, etat } = ctx, devant = annonceDue(ctx, 'atchoum'), derriere = annonceDue(ctx, 'recul')?.cases ?? [], sens = m.sens;
  if (!devant || !sens) return;
  m.sens = null;
  m.atchoums++;
  if (m.atchoums >= ATCHOUM.defi) defi(ctx, 'avant-trois', false);
  actions.effet('souffle-atchoum', { de: boss.case!, vers: devant.cases, texte: m.second ? 'Re-atchoum !' : 'Atchoum !' });
  for (const c of frapperCases(ctx, devant.cases, ATCHOUM.nuage, 'F', { raison: 'En plein nuage' })) aveugler(ctx, c);
  m.nuages.push({
    cases: devant.cases.map(copieCase), fin: etat.manche + ATCHOUM.tenue - 1,
    objet: actions.poserCase(devant.cases[0] ?? boss.case!, { aspect: 'danger-moutarde', texte: 'De la moutarde extra-forte. Commence ton tour dedans, et tu es aveuglé : ton Rayon tombe à 2.', tours: 0, cases: devant.cases })
  });
  if (derriere.length) reculer(ctx, derriere, sens);
  if (boss.vivant) actions.soin(boss.id, pourcent(boss, ATCHOUM.soulage), 'Ça soulage');
  // Jamais un sans deux : en phase 2, la jauge reste pleine après le premier.
  m.second = etat.boss!.phase >= 2 && !m.second;
  if (!m.second) m.nez = 0;
}
/** Il part en marche arrière, sans quitter des yeux ce qu'il a éternué ; qui est en travers est heurté, puis écarté. */
function reculer(ctx: ContexteBoss, route: Case[], sens: Case): void {
  const { boss, actions } = ctx;
  actions.effet('recul-atchoum', { de: boss.case!, vers: route });
  frapperCases(ctx, route, ATCHOUM.recul, 'T', { raison: 'Il recule' });
  for (const c of [...ctx.vivants('artisans'), ...ctx.vivants('monstres')]) {
    if (c.id === boss.id || !contient(route, c.case)) continue;
    const place = autour(ctx, c.case!, 6, k => ctx.libre(k) && !contient(route, k))[0];
    if (place) actions.teleporter(c.id, place);
  }
  if (!boss.vivant) return;
  actions.deplacer(boss.id, route);
  regarderDevant(ctx, sens);
}
function aveugler(ctx: ContexteBoss, c: Combattant): void {
  if (!c.vivant || aEtat(c, 'aveugle')) return;
  ctx.actions.etat(c.id, 'aveugle', 1);
  if (c.genre === 'artisan') defi(ctx, 'sans-aveugle', false);
}

// ---------------------------------------------------------------------------------------------------------------------
// Le sel et le mouchoir
// ---------------------------------------------------------------------------------------------------------------------

const dejaSale = (ctx: ContexteBoss, id: string): boolean => memoire(ctx).sale[id] === ctx.etat.manche;
/** Manches avant que son mouchoir soit sec ; 0 : il peut servir. */
function sechage(ctx: ContexteBoss, id: string): number {
  const quand = memoire(ctx).mouche[id];
  return quand === undefined ? 0 : Math.max(0, quand + MOUCHER.seche - ctx.etat.manche);
}
/** Une croûte de plus ou de moins ; faux si rien ne change. */
function croute(ctx: ContexteBoss, n: 1 | -1): boolean {
  const m = memoire(ctx), avant = m.sel;
  m.sel = Math.min(SEL.max, Math.max(0, m.sel + n));
  if (m.sel === avant) return false;
  viser(ctx);
  return true;
}
const frappeEn = (sort: SortDef, el: 'T' | 'E'): boolean => sort.effets.some(b => b.type === 'degats' && (b.element ?? sort.element) === el);

/** Pourquoi il ne peut pas le moucher, ou le saler ; null : il peut. */
function refus(ctx: ContexteBoss, a: Combattant, quoi: string): string | null {
  const m = memoire(ctx);
  if (quoi === 'moucher') {
    const n = sechage(ctx, a.id);
    return n ? 'Ton mouchoir sèche encore ' + n + (n > 1 ? ' manches' : ' manche') : !m.nez ? 'Il a le nez propre'
      : !a.case || distance(a.case, ctx.boss.case!) > 1 ? 'Va juste à côté de lui' : null;
  }
  return m.sel >= SEL.max ? 'Il a déjà ses ' + SEL.max + ' croûtes de sel' : dejaSale(ctx, a.id) ? 'Tu as déjà touché à son sel à cette manche' : null;
}

function montrer(ctx: ContexteBoss): void {
  const m = memoire(ctx), { actions } = ctx, max = plein(ctx), libre = SEL.max - m.sel;
  actions.jauge({
    id: 'nez', nom: 'Moutarde au nez', valeur: m.nez, max, couleur: MOUTARDE,
    texte: m.sens ? 'Il va éternuer au début de la prochaine manche. Un mouchage, et ça passe.' : m.nez >= max ? 'Pleine ! Si personne ne le mouche, il prend son souffle à la prochaine manche.'
      : 'Un cran par sort qui le blesse. Le moucher en retire ' + MOUCHER.crans + '.'
  });
  actions.jauge({
    id: 'sel', nom: 'Croûtes de sel', valeur: m.sel, max: SEL.max, couleur: GRIS,
    texte: (m.sel ? 'Tes coups lui font ' + SEL.epargne * m.sel + ' % de mal en moins' : 'Tes coups portent à plein') + (libre ? '. Lui, il a gagné ' + libre + ' Pas et ' + SEL.cm * libre + ' CM.' : ', mais il se traîne.')
  });
  actions.consigne(m.sens ? 'Il retient son souffle ! Mets-toi sur son côté, ou mouche-le pour ' + MOUCHER.cm + ' CM.'
    : m.nez >= max ? 'La moutarde lui est montée au nez : mouche-le avant la prochaine manche.'
      : m.nuages.length ? 'Ne finis pas ton tour dans la moutarde : elle aveugle.'
        : m.sel <= 1 ? 'Presque plus de sel : tendre, mais rapide. Frappe fort, ou sale-le pour le ralentir.'
          : 'Chaque sort lui fait monter la moutarde au nez. Mouche-le avant que la jauge soit pleine.');
}

export const mammoutarde: MecaniqueBoss = {
  id: 'mammoutarde',
  preparer(ctx) {
    memoire(ctx);
    defi(ctx, 'avant-trois', true);
    defi(ctx, 'sans-aveugle', true);
    montrer(ctx);
  },
  debutManche(ctx) {
    const m = memoire(ctx), { actions, boss, etat } = ctx;
    for (const n of m.nuages.filter(k => k.fin < etat.manche)) actions.retirerCase(n.objet);
    m.nuages = m.nuages.filter(k => k.fin >= etat.manche);
    eternuer(ctx);
    if (!boss.vivant) return;
    if (m.nez >= plein(ctx)) {
      const cible = plusProche(artisans(ctx), boss.case!);
      m.sens = cible ? dirVers(boss.case!, cible.case!) : copieCase(boss.orientation);
      actions.effet('souffle-retenu', { vers: [boss.case!], texte: m.second ? 'Et de deux… Aaah…' : 'Ah… Aaah…' });
      viser(ctx);
    }
    montrer(ctx);
  },
  debutTour(ctx, c) {
    const m = memoire(ctx);
    if (c.id === ctx.boss.id) {
      const n = SEL.max - m.sel;
      if (n) { bonus(ctx, c.id, 'cm', SEL.cm * n, 1); bonus(ctx, c.id, 'pas', n, 1); }
      if (m.sens) arreter(ctx, c.id);
    } else if (c.genre === 'artisan' && m.nuages.some(n => contient(n.cases, c.case))) aveugler(ctx, c);
  },
  finTour(ctx, c) {
    const m = memoire(ctx);
    m.pique = false;
    if (c.id !== ctx.boss.id) return;
    // Il a tourné la tête pour frapper : son nez revient où il va éternuer. Pas de vague à ce moment-là : elle allongerait un recul déjà annoncé.
    if (m.sens) regarderDevant(ctx, m.sens);
    else if (croute(ctx, -1)) { ctx.actions.effet('vague-sel', { vers: [c.case!], texte: 'Une vague : une croûte de moins' }); montrer(ctx); }
  },
  apresDeplacement(ctx, c) { if (c.id === ctx.boss.id) viser(ctx); },
  modifierDegats(ctx, { cible, source, valeur }) {
    const { sel } = memoire(ctx);
    return cible.id === ctx.boss.id && source?.camp === 'artisans' && sel ? { valeur: valeur * (100 - SEL.epargne * sel) / 100, raison: 'Pris dans le sel' } : valeur;
  },
  apresDegats(ctx, { cible, source, sort, perdu }) {
    if (cible.id !== ctx.boss.id || !cible.vivant) return;
    if (sort && perdu > 0 && source?.genre === 'artisan') memoire(ctx).pique = true;
    if (part(cible) <= 0.5 && ctx.etat.boss!.phase < 2) ctx.actions.phase(2);
  },
  apresSort(ctx, { lanceur, sort }) {
    const m = memoire(ctx), { actions, boss, etat } = ctx, pique = m.pique;
    m.pique = false;
    if (!pique || lanceur.genre !== 'artisan' || !boss.vivant) return;
    const max = plein(ctx), avant = m.nez;
    m.nez = Math.min(max, m.nez + 1);
    if (m.nez === max && avant < max) actions.effet('colere-nez', { vers: [boss.case!], texte: 'Elle lui monte au nez !' });
    const terroir = frappeEn(sort, 'T'), eaudace = frappeEn(sort, 'E');
    if (terroir !== eaudace && !dejaSale(ctx, lanceur.id) && croute(ctx, terroir ? 1 : -1)) {
      m.sale[lanceur.id] = etat.manche;
      actions.effet(terroir ? 'roche-sel' : 'eau-sel', { vers: [boss.case!], texte: terroir ? 'Une croûte de plus' : 'Une croûte de moins' });
    }
    montrer(ctx);
  },
  actionsJoueur(ctx, artisan) {
    return ([
      ['moucher', 'Le moucher', MOUCHER.cm, 'Tu lui tends un très grand mouchoir : ' + MOUCHER.crans + ' crans de moins, et il n\'éternue plus. Le mouchoir sèche ensuite ' + MOUCHER.seche + ' manches.'],
      ['saler', 'Le saler', SEL.prix, 'Une poignée de gros sel, d\'où que tu sois : une croûte de plus. Il encaisse mieux, mais il perd 1 Pas et ' + SEL.cm + ' CM.']
    ] as const).map(([id, nom, cm, texte]) => { const raison = refus(ctx, artisan, id); return { id, nom, cm, texte, disponible: !raison, ...(raison ? { raison } : {}) }; });
  },
  agir(ctx, artisan, id) {
    const m = memoire(ctx), { actions, boss, etat } = ctx, raison = refus(ctx, artisan, id);
    if (raison) return { ok: false, raison };
    if (id === 'moucher') {
      m.mouche[artisan.id] = etat.manche;
      m.nez = Math.max(0, m.nez - MOUCHER.crans);
      respirer(ctx);
      actions.effet('vent-mouchoir', { vers: [boss.case!], texte: 'Prrrout ! Merci.' });
    } else {
      m.sale[artisan.id] = etat.manche;
      croute(ctx, 1);
      actions.effet('roche-sel', { vers: [boss.case!], texte: 'Une croûte de plus' });
    }
    montrer(ctx);
    return { ok: true, evenements: [] };
  },
  // Il mouche quand ça presse ; fatigué, il ralentit la bête avec les CM qui ne servent plus à frapper.
  conseilIA(ctx, artisan) {
    const m = memoire(ctx);
    if (m.nez >= plein(ctx) && !refus(ctx, artisan, 'moucher')) return 'moucher';
    return m.sel <= 2 && !refus(ctx, artisan, 'saler') ? 'saler' : null;
  }
};

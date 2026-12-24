// Le générateur de cartes. generer(contexte) est déterministe : même contexte, même carte.
// On compose, on vérifie, et si le tirage est mauvais on recommence avec une graine dérivée ; à la fin, une carte simple et sûre.
import type { CarteJouable } from '../../types/api';
import type { Bord } from '../../types/commun';
import { creerAlea, graineDe } from '../../noyau/alea';
import { creerCatalogue, genreDecor, matiereDuPont } from './catalogue';
import type { Contexte } from './contexte';
import { type Ebauche, auBord, casesSortie, pointSortie, reserverSorties } from './ebauche';
import { CASES, CU, CV, caseDe, creerBruit, indice, xDe, yDe } from './geometrie';
import { adoucirRelief, decorsMalPlaces, eclaircir, elargirGoulots, exporter, peindreSols, relierLeSol, retirerOrphelins, semer } from './finitions';
import { type Attendu, verifierCarte } from './garanties';
import { composerCanaux, composerCaverne, composerHalle, composerIles, composerInterieur, composerSalle, composerVille } from './bati';
import { composerLarge, deriver, ouvrirLaMer } from './mer';
import { composerNature } from './pays';
import { poserAbris, poserCadre } from './masses';
import { placer } from './placements';
import { type LuPlan, decalagePlan, lirePlan } from './plans';
import { styleDe } from './styles';
import { ARENE, CHEMIN, MASSE, PLEIN, SOL, SORTIE, Toile, VIDE } from './toile';

export { verifierCarte, compterAbris } from './garanties';
export { planDepuisEcran } from './plans';

/** Une carte et tout ce qui a servi à la faire (tests, outils). */
export interface Detail {
  carte: CarteJouable;
  ebauche: Ebauche;
  /** Numéro du tirage retenu ; -1 : la carte de secours. */
  essai: number;
  /** Ce qui reste à redire à la carte retenue (vide, sauf plan fait main bancal). */
  defauts: string[];
  /** Pourquoi les tirages précédents ont été rejetés. */
  rejets: string[];
}
const ESSAIS = 10;

function ebaucher(ctx: Contexte, graine: string, simple = false): Ebauche {
  const alea = creerAlea(graine), style = styleDe(ctx.biome.style), s = ctx.biome.sols, second = s.secondaires[0] ?? s.base;
  const e: Ebauche = {
    ctx, t: new Toile(alea), alea, bruit: creerBruit(graineDe(`${graine}/bruit`)), cat: creerCatalogue(ctx.biome, style.masses, ctx.zone, style.navigable), style,
    sols: { base: s.base, second, tiers: s.secondaires[1] ?? second, chemin: s.chemin ?? second, eau: s.eau ?? 'eau', flancs: ctx.biome.flancs, pont: s.pont ?? matiereDuPont(ctx.biome.style) },
    traits: new Set(ctx.traits), fermes: (['N', 'E', 'S', 'O'] as Bord[]).filter(b => !ctx.sorties.some(x => x.bord === b)),
    centre: { u: 0, v: 27, r: 8 }, arenes: [], traces: [], fosse: null, travaux: [], poids: new Array<number>(8).fill(0.5), pris: [], places: [], scenes: {}
  };
  if (!simple && !ctx.plan) for (const [nom, p] of style.habitudes) if (alea.chance(p)) e.traits.add(nom);
  if (!ctx.plan) reserverSorties(e);
  return e;
}

/** Chaque carte a son squelette : d'abord selon son rôle, puis selon le pays. */
function composer(e: Ebauche): void {
  const { role } = e.ctx;
  if (role === 'salle' || role === 'boss') return composerSalle(e);
  if (role === 'interieur') return composerInterieur(e);
  if (role === 'ile') return composerIles(e);
  if (e.traits.has('large')) return composerLarge(e);
  switch (e.style.squelette) {
    case 'ville': return composerVille(e);
    case 'canaux': return composerCanaux(e);
    case 'iles': return composerIles(e);
    case 'caverne': return composerCaverne(e);
    case 'hall': return composerHalle(e);
    default: return composerNature(e);
  }
}

/** La carte de secours : une clairière ronde, des chemins droits, un cadre bas, quelques abris. Rien n'y peut mal tourner. */
function composerSecours(e: Ebauche): void {
  const { t, ctx, cat } = e, clos = ctx.role === 'salle' || ctx.role === 'boss' || ctx.role === 'interieur';
  e.centre = { u: 0, v: 27, r: 9 }; e.arenes = [e.centre];
  if (clos) {
    for (const i of CASES) {
      const x = xDe(i) - 20, y = yDe(i) - 21, m = Math.max(Math.abs(x), Math.abs(y));
      if (m > 8) t.t[i] = VIDE;
      else if (m === 8) { t.t[i] = PLEIN; t.franche[i] = e.sols.flancs; if (x === -8 || y === -8) t.relief[i] = 2; }
      else t.marquer(i, ARENE);
    }
    for (const [x, y] of [[-4, 0], [0, -4], [4, 0], [0, 4], [-4, -4]] as const) t.poser(cat.colonne, indice(20 + x, 21 + y), { force: true, flou: 0 });
    t.mesurerRecul();
    return;
  }
  for (const s of ctx.sorties) {
    const [au, av] = pointSortie(s, -1), bu = e.centre.u - au, bv = e.centre.v - av, l2 = bu * bu + bv * bv;
    t.ouvrir((u, v) => { const k = Math.max(0, Math.min(1, ((u - au) * bu + (v - av) * bv) / l2)); return Math.hypot(u - au - k * bu, v - av - k * bv) - 1.9; }, CHEMIN);
    e.traces.push({ pts: [[au, av], [e.centre.u, e.centre.v]], demi: [1.7, 1.7] });
  }
  t.ouvrir((u, v) => Math.hypot(u - e.centre.u, v - e.centre.v) - e.centre.r, ARENE);
  t.mesurerRecul();
  poserAbris(e, e.centre, 6);
  poserCadre(e);
  for (const i of CASES) if (t.t[i] === SOL && !t.dessus[i] && auBord(i) < 1.5 && t.ouvert[i]! > 2 && !t.a(i, MASSE)) t.marquer(i, MASSE);
}

/** Les décors que le contenu impose, à leur case. */
function poserFixes(e: Ebauche): void {
  const { t, ctx } = e;
  for (const f of ctx.decorsFixes) {
    const i = indice(f.case[0] + ctx.decalage[0], f.case[1] + ctx.decalage[1]), du = ctx.biome.decors.find(d => d.id === f.id);
    if (i < 0 || t.t[i] === VIDE || t.a(i, SORTIE)) continue;
    if (t.dessus[i]) t.retirer(i);
    t.t[i] = SOL;
    t.poser({ id: f.id, genre: genreDecor(f.id, f.bloquant), usage: du?.usage ?? 'obstacle', bloquant: f.bloquant, hauteur: du?.hauteur ?? (f.bloquant ? 1.2 : 0.4), taille: du?.taille ?? [1, 1], densite: 1 }, i, { force: true, flou: 0, garde: true });
  }
}

function essayer(ctx0: Contexte, graine: string, simple: boolean): { carte: CarteJouable; e: Ebauche; defauts: string[] } {
  const ctx = ctx0.plan ? { ...ctx0, decalage: decalagePlan(ctx0.plan).decalage } : ctx0, e = ebaucher(ctx, graine, simple);
  let lu: LuPlan | null = null;
  if (ctx.plan) lu = lirePlan(e, ctx.plan, ctx.legende ?? {});
  else if (simple) composerSecours(e);
  else composer(e);
  poserFixes(e);
  ouvrirLaMer(e);
  if (!lu) { relierLeSol(e); adoucirRelief(e); eclaircir(e); retirerOrphelins(e); if (ctx.role === 'salle' || ctx.role === 'boss') elargirGoulots(e); adoucirRelief(e); }
  const vie = placer(e, lu ? { a: lu.departs.a, m: lu.departs.m } : undefined);
  peindreSols(e);
  semer(e, vie.pris);
  if (!e.traits.has('large')) deriver(e, e.cat.flottants, 5, vie.pris);
  const sorties = ctx.sorties.map(x => ({ bord: x.bord, vers: x.vers, cases: (lu ? lu.sorties[x.bord] ?? [] : casesSortie(x)).map(caseDe) }));
  const { pris: _, ...reste } = vie, carte: CarteJouable = { ...exporter(e), sorties, ...reste };
  const paisible = ctx.role === 'interieur' || (!!e.style.navigable && !ctx.groupes), attendu: Attendu = { sorties: ctx.sorties.length, pnj: ctx.pnj.length, passages: ctx.passages.length, groupes: ctx.groupes, departs: paisible ? 0 : 2 };
  const defauts = verifierCarte(carte, attendu);
  if (!lu && !simple && ctx.role === 'entree-donjon' && !e.scenes.porte) defauts.push('pas de porte de donjon');
  if (!lu) for (const i of decorsMalPlaces(e)) { defauts.push(`décor mal placé en (${caseDe(i).join(', ')}) : u ${CU[i]}, v ${CV[i]}`); break; }
  return { carte, e, defauts };
}

export function genererEnDetail(ctx: Contexte, premier = 0): Detail {
  const rejets: string[] = [];
  let mieux: ReturnType<typeof essayer> | null = null, essai = premier;
  // Un plan fait main ne change pas d'un tirage à l'autre : on s'y tient.
  for (let k = premier; k < (ctx.plan ? premier + 1 : ESSAIS); k++) {
    try {
      const r = essayer(ctx, k ? `${ctx.graine}/${k}` : `${ctx.graine}`, false);
      if (!r.defauts.length) return { carte: r.carte, ebauche: r.e, essai: k, defauts: [], rejets };
      rejets.push(`${k} : ${r.defauts.join(' ; ')}`);
      if (!mieux || r.defauts.length < mieux.defauts.length) { mieux = r; essai = k; }
    } catch (erreur) { rejets.push(`${k} : ${erreur instanceof Error ? erreur.message : String(erreur)}`); }
  }
  if (ctx.plan && mieux) return { carte: mieux.carte, ebauche: mieux.e, essai, defauts: mieux.defauts, rejets };
  for (let k = 0; k < 4; k++) {
    const r = essayer(ctx, `${ctx.graine}/secours/${k}`, true);
    if (!r.defauts.length) return { carte: r.carte, ebauche: r.e, essai: -1, defauts: [], rejets };
    rejets.push(`secours ${k} : ${r.defauts.join(' ; ')}`);
    if (!mieux || r.defauts.length < mieux.defauts.length) { mieux = r; essai = -1; }
  }
  return { carte: mieux!.carte, ebauche: mieux!.e, essai, defauts: mieux!.defauts, rejets };
}

export const generer = (ctx: Contexte): CarteJouable => genererEnDetail(ctx).carte;

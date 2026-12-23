// Le générateur de cartes. generer(contexte) est déterministe : même contexte, même carte.
import type { CarteJouable } from '../../types/api';
import type { Bord } from '../../types/commun';
import { creerAlea, graineDe } from '../../noyau/alea';
import { creerCatalogue } from './catalogue';
import type { Contexte } from './contexte';
import { type Ebauche, casesSortie, reserverSorties } from './ebauche';
import { caseDe, creerBruit } from './geometrie';
import { adoucirRelief, exporter, peindreSols, relierLeSol, semer } from './finitions';
import { composerCanaux, composerCaverne, composerHalle, composerIles, composerInterieur, composerSalle, composerVille } from './bati';
import { composerNature } from './pays';
import { styleDe } from './styles';
import { Toile } from './toile';

function ebaucher(ctx: Contexte, graine: string): Ebauche {
  const alea = creerAlea(graine), style = styleDe(ctx.biome.style), s = ctx.biome.sols, second = s.secondaires[0] ?? s.base;
  const e: Ebauche = {
    ctx, t: new Toile(alea), alea, bruit: creerBruit(graineDe(`${graine}/bruit`)), cat: creerCatalogue(ctx.biome, style.masses), style,
    sols: { base: s.base, second, tiers: s.secondaires[1] ?? second, chemin: s.chemin ?? second, eau: s.eau ?? 'eau', flancs: ctx.biome.flancs },
    traits: new Set(ctx.traits), fermes: (['N', 'E', 'S', 'O'] as Bord[]).filter(b => !ctx.sorties.some(x => x.bord === b)),
    centre: { u: 0, v: 27, r: 8 }, arenes: [], traces: [], fosse: null, travaux: [], poids: new Array<number>(8).fill(0.5), pris: [], places: [], scenes: {}
  };
  for (const [nom, p] of style.habitudes) if (alea.chance(p)) e.traits.add(nom);
  reserverSorties(e);
  return e;
}

/** Chaque carte a son squelette : d'abord selon son rôle, puis selon le pays. */
function composer(e: Ebauche): void {
  const { role } = e.ctx;
  if (role === 'salle' || role === 'boss') return composerSalle(e);
  if (role === 'interieur') return composerInterieur(e);
  if (role === 'ile') return composerIles(e);
  switch (e.style.squelette) {
    case 'ville': return composerVille(e);
    case 'canaux': return composerCanaux(e);
    case 'iles': return composerIles(e);
    case 'caverne': return composerCaverne(e);
    case 'hall': return composerHalle(e);
    default: return composerNature(e);
  }
}

export function generer(ctx: Contexte): CarteJouable {
  const e = ebaucher(ctx, `${ctx.graine}`);
  composer(e);
  relierLeSol(e);
  adoucirRelief(e);
  peindreSols(e);
  semer(e);
  return {
    ...exporter(e),
    sorties: ctx.sorties.map(x => ({ bord: x.bord, vers: x.vers, cases: casesSortie(x).map(caseDe) })),
    departs: [], recoltes: [], pnj: [], passages: [], groupes: [], depart: caseDe(0)
  };
}

// Les pays de plein air : ce que chaque style et chaque trait ajoutent au squelette de nature.ts.
import type { Bord } from '../../types/commun';
import { COMMUNS, tirer } from './catalogue';
import { type Arene, type Ebauche, type Rect, casesRect, centreRect, occuper, peserLesBords, placeLibre, rectLibre } from './ebauche';
import { amarrage, aplanirEaux, butte, creuserRond, falaise, ligneBrisee, massif, paroi, planFosse, ponton, rivage, ruisseau } from './formes';
import { CASES, TOUR, VOISINES, borne, indice, indiceUV, paveDe, xDe, yDe } from './geometrie';
import { grappe, poserAbris, poserCadre, poserDansEau } from './masses';
import { choisirArenes, ouvrir, tracerChemins } from './nature';
import { ACCES, ARENE, EAU, PLEIN, RESERVE, SOL, STRUCTURE } from './toile';
import {
  amenagerPlace, border, borderDeMaisons, cercle, cloturer, creuserTombes, dansRect, deposer, dessinerJardin, dresserMerveille, dresserPorte, eleverRuines, equiperVillage, fermerCour,
  planterChamps, rangDEtals, tirerMur
} from './structures';
import { courbe, distanceTrace } from './traces';

interface Pays {
  /** Avant tout : niveaux de départ, traits ajoutés. */
  avant?: (e: Ebauche) => void;
  relief?: (e: Ebauche) => void;
  /** La mer et ses bras, avant tout ce que l'on bâtit. */
  eaux?: (e: Ebauche) => void;
  /** Les grandes formes et les structures du pays, avant les masses. */
  apres?: (e: Ebauche) => void;
  /** Une fois les masses posées. */
  fin?: (e: Ebauche) => void;
  ondulation?: number;
  /** Les chemins sont des routes : elles vont tout droit à la place, sans allée vers les recoins. */
  routes?: boolean;
  large?: (e: Ebauche, bord: Bord) => number;
}

// ---------------------------------------------------------------------------------------------------------------------
// Petites compositions partagées
// ---------------------------------------------------------------------------------------------------------------------

const bosquets = (e: Ebauche, n: number, de: number, a: number, m = e.cat.masse, r = 2.4): void => {
  for (let k = 0; k < n; k++) { const p = placeLibre(e, r, { min: 1.4, bord: 0.2 }); if (p && grappe(e, p.u, p.v, e.alea.entier(de, a), m, { menus: e.cat.menus })) e.pris.push(p); }
};
/** Rochers les pieds dans l'eau et sur la grève. */
function rochersDeRive(e: Ebauche, n: number): void {
  const { t, alea, cat } = e, rive = [...CASES].filter(i => t.t[i] === EAU && [0, 1, 2, 3].some(d => { const q = VOISINES[i * 4 + d]!; return q >= 0 && t.t[q] === SOL; }));
  for (let k = 0; k < n; k++) {
    const i = alea.choix(rive); if (i === undefined) return;
    if (t.hautMax(i) < 1.2) continue;
    if (!poserDansEau(e, i, cat.roche, cat.roche.taille[0] + alea.suivant() * 0.4)) continue;
    for (let j = i * 8; j < i * 8 + 8; j++) if (alea.chance(0.28)) poserDansEau(e, TOUR[j]!, tirer(alea, cat.menus) ?? cat.roche, 0.75);
  }
}
/** Une baie prend un coin de la carte quand aucun bord n'est fermé. */
function anse(e: Ebauche, r: number, plage: number): void {
  const p = placeLibre(e, r, { min: 4, bord: 0.12, marge: 1 });
  if (p) creuserRond(e, { ...p, r: p.r * 1.25, irregulier: 0.22 }, 'eau', plage);
}
const mer = (e: Ebauche, largeur: number, plage: number): boolean => {
  let fait = false;
  for (const b of e.fermes.filter(x => x !== 'S' || e.fermes.length < 3).slice(0, 2)) { rivage(e, b, 'eau', largeur, { plage }); fait = true; }
  return fait;
};
/** Une grande forme de sable ou d'herbe que l'on gravit, loin du centre. */
function buttes(e: Ebauche, n: number, rayons: readonly number[], pans: boolean): void {
  const { alea } = e, faites: Arene[] = [];
  for (let k = 0, essai = 0; k < n && essai < 40; essai++) {
    const u = alea.entier(-12, 12), v = alea.entier(8, 47), r = rayons[0]!;
    if (Math.hypot(u - e.centre.u, v - e.centre.v) < e.centre.r * 0.75 + r * 0.6 || faites.some(f => Math.hypot(f.u - u, f.v - v) < r * 1.7)) continue;
    const g = 0.85 + alea.suivant() * 0.3;
    butte(e, u, v, rayons.map(x => x * g), pans, 1.2);
    faites.push({ u, v, r }); k++;
  }
}
/** Des rochers perchés sur les parois : elles paraissent plus hautes, et moins nues. */
function couronner(e: Ebauche, part: number): void {
  const { t, alea, cat } = e;
  for (const i of CASES) {
    if (t.t[i] !== PLEIN || t.dessus[i] || t.relief[i]! < 2 || !alea.chance(part) || t.hautMax(i) < 1.5) continue;
    if ([0, 1, 2, 3].some(d => { const q = VOISINES[i * 4 + d]!; return q >= 0 && t.t[q] === SOL; })) continue;
    t.t[i] = SOL; t.poser(tirer(alea, cat.obstacles) ?? cat.roche, i, { force: true, flou: 6 }); t.t[i] = PLEIN;
  }
}
/** Un renfoncement dans la roche : un abri à trois murs, ouvert vers le bas. */
function alcove(e: Ebauche): void {
  const p = placeLibre(e, 5.4, { min: 3.8, bord: 0.5, prefere: (_u, v) => (v < 34 ? 1.5 : 0.4) }), { t, bruit } = e;
  if (!p) return;
  for (const i of CASES) {
    const [u, v] = paveDe(i), d = Math.hypot(u - p.u, v - p.v), creux = Math.hypot(u - p.u, (v - p.v - 0.8) / 1.1) < p.r * 0.46 || (v > p.v && Math.abs(u - p.u) < p.r * 0.36);
    if (d > p.r + bruit(u, v, 3) || t.t[i] !== SOL || t.a(i, RESERVE | STRUCTURE | ARENE)) continue;
    if (creux) { t.marquer(i, STRUCTURE); continue; }
    if (v > p.v + p.r * 0.72) continue;
    massif(e, i, v < p.v ? (d > p.r * 0.8 ? 2 : 3) : 1);
  }
  e.t.peindre(e.sols.second, (u, v) => Math.hypot(u - p.u, v - p.v) - p.r * 0.7, 1, 0.9);
  e.pris.push(p);
}
/** Un ponton, une barque amarrée et des caisses ; creuse une anse s'il n'y a pas d'eau. */
function quai(e: Ebauche): void {
  const { t, alea, cat } = e;
  if (![...CASES].some(i => t.t[i] === EAU)) anse(e, 7.5, 1.4);
  const a = amarrage(e, 3, e.centre);
  if (!a) return;
  const cases = ponton(e, a.i, a.dir, a.longueur + 1), bout = cases[cases.length - 1];
  for (let k = a.i * 8; k < a.i * 8 + 8; k++) t.marquer(TOUR[k]!, ACCES);
  if (bout !== undefined) e.places.push({ genre: 'quai', i: bout });
  // Pas de barque pour rire là où l'une d'elles sert à voyager
  if (!e.ctx.passages.some(p => p.moyen === 'barque')) {
    const flots = (q: number): boolean => q >= 0 && t.t[q] === EAU && !t.dessus[q], large = (q: number): number => [0, 1, 2, 3].filter(d => flots(VOISINES[q * 4 + d]!)).length;
    const bords = cases.flatMap(c => [0, 1, 2, 3].map(d => VOISINES[c * 4 + d]!)).filter(q => flots(q) && large(q) >= 2);
    for (let k = alea.chance(0.35) ? 2 : 1; k > 0 && bords.length; k--) t.poser(COMMUNS.barque, bords.splice(alea.entier(0, bords.length - 1), 1)[0]!, { flou: 3 });
  }
  for (let k = a.i * 8; k < a.i * 8 + 8; k++) { const q = TOUR[k]!; if (t.libre(q) && !t.franche[q] && t.issues(q) === 4 && alea.chance(0.3)) t.poser(tirer(alea, cat.caisses) ?? COMMUNS.caisse, q, { flou: 3 }); }
}
/** Un parterre de places de parking (ou d'entrepôt) : des rangées droites, à demi vides. */
function rangees(e: Ebauche, r: Rect, pas: number, part: number, bordure = true): void {
  const { t, alea, cat, sols } = e, long = r.l >= r.h, dedans = dansRect(r);
  t.peindreCases(sols.chemin, i => dedans(i) && ((long ? yDe(i) - r.y : xDe(i) - r.x) % pas !== 0), 0.85);
  // Des files serrées, trouées de places vides
  for (let rang = 0; rang < (long ? r.h : r.l); rang += pas) {
    const m = tirer(alea, cat.empilables), n = long ? r.l : r.h;
    for (let k = alea.entier(0, 1); m && k < n; k++) {
      if (!alea.chance(part)) { k += alea.entier(0, 1); continue; }
      const i = long ? indice(r.x + k, r.y + rang) : indice(r.x + rang, r.y + k);
      if (m.hauteur <= t.hautMax(i) + 0.5) t.poser(m, i, { flou: 0, miroir: !long, echelle: (m.taille[0] + m.taille[1]) / 2 });
    }
  }
  if (bordure) cloturer(e, { x: r.x - 1, y: r.y - 1, l: r.l + 2, h: r.h + 2 }, cat.mur, { ne: 0.8, no: 0.8 }, { portes: 2 });
  occuper(e, r);
}
/** Un entrepôt, une halle, un socle : un bloc plein et haut, au sommet plat. */
export function batir(e: Ebauche, r: Rect, haut: number, matiere = e.sols.flancs): void {
  for (const i of casesRect(r)) if (e.t.libre(i)) massif(e, i, haut, matiere);
  occuper(e, r);
}

// ---------------------------------------------------------------------------------------------------------------------
// Les styles
// ---------------------------------------------------------------------------------------------------------------------

const ctxVillage = (e: Ebauche): boolean => e.ctx.role === 'village';
const PAYS: Record<string, Pays> = {
  champs: { apres: e => { if (!e.traits.has('champs')) planterChamps(e, 2); } },
  cote: { eaux: e => { if (!mer(e, 5.4, 2.6)) anse(e, 8, 2.6); }, apres: e => { rochersDeRive(e, 4); } },
  desert: {
    relief: e => buttes(e, 2, [8.6, 5.2], false),
    fin: e => { if (e.traits.has('lac')) for (const p of e.pris.slice(0, 1)) for (let k = 0; k < 4; k++) { const w = e.alea.suivant() * 6.28; grappe(e, p.u + Math.cos(w) * (p.r + 1.6), p.v + Math.sin(w) * (p.r + 1.6), 2, e.cat.arbre, { grand: false }); } }
  },
  plateau: {
    relief: e => falaise(e, ligneBrisee(e, e.alea.chance(0.5) ? 14 : 39, 2.4), 1),
    apres: e => { if (!e.traits.has('mur')) tirerMur(e, e.cat.mur, { breches: 2 }); }
  },
  landes: { apres: e => { for (let k = e.alea.entier(2, 3); k > 0; k--) { const p = placeLibre(e, 3.6, { min: 1.9, bord: 0.1 }); if (p) creuserRond(e, { ...p, irregulier: 0.3 }, 'eau', 1.2); } } },
  foret: {},
  lac: { apres: e => { if (!e.traits.has('lac')) return; quai(e); rochersDeRive(e, 2); } },
  montagne: { relief: e => { if (e.traits.has('falaise-N') || e.traits.has('falaise-S') || e.traits.has('sommet')) return; falaise(e, ligneBrisee(e, e.centre.v - e.centre.r - 3, 1.8), 2); falaise(e, ligneBrisee(e, e.centre.v + e.centre.r + 3.5, 1.8), 1); } },
  canyon: { apres: e => { for (const b of ['O', 'E'] as Bord[]) paroi(e, b, 4 + e.alea.suivant() * 1.8); if (e.fermes.includes('N')) paroi(e, 'N', 5); couronner(e, 0.1); } },
  savane: {
    apres: e => {
      const { t, alea, cat } = e;
      for (let k = alea.entier(2, 3); k > 0; k--) {
        const p = placeLibre(e, 2.6, { min: 1.5, bord: 0, prefere: (u, v) => (t.hautMax(indiceUV(u, v + ((u + v) & 1))) > 2.4 ? 1 : 0.02) });
        if (!p) continue;
        t.poserLarge(cat.arbre, indiceUV(p.u, p.v), 2, 2, { echelle: 1.65 + alea.suivant() * 0.25, flou: 3 });
        t.peindre(e.sols.second, (u, v) => Math.hypot(u - p.u, v - p.v + 1) - 3.6, 1.6, 0.85);
        e.pris.push({ ...p, r: 4 });
      }
    }
  },
  neige: { relief: e => { if (e.traits.has('falaise-N') || e.traits.has('sommet')) return; falaise(e, ligneBrisee(e, e.alea.chance(0.6) ? e.centre.v - e.centre.r - 3 : e.centre.v + e.centre.r + 3.5, 2), 2); } },
  route: {
    ondulation: 0.5, routes: true,
    large: (e, b) => (b === 'E' || b === 'O' ? (e.fermes.includes('E') && e.fermes.includes('O') ? 1 : 1.55) : e.traits.has('chemin-NS') || e.traits.has('croisement') ? 1.5 : 0.85),
    apres: e => {
      for (const tr of e.traces) if (tr.demi[0]! > e.style.chemin * 1.25) border(e, tr, 5.4, 1.5, e.cat.arbre);
      if (!e.traits.has('champs')) planterChamps(e, 2, { haies: 0.3 });
    }
  },
  abysses: {
    apres: e => { if (!e.traits.has('gouffre') && e.alea.chance(0.5)) { const p = placeLibre(e, 4.4, { min: 2.6, bord: 0.3 }); if (p) creuserRond(e, { ...p, aplat: 1.3, irregulier: 0.3 }, 'vide'); } },
    fin: e => { bosquets(e, 3, 4, 7, e.cat.arbre); bosquets(e, 2, 3, 5, e.cat.roche); }
  },
  steppe: {
    relief: e => buttes(e, e.alea.entier(2, 3), [6.6, 3.6], false),
    apres: e => { const p = e.alea.chance(0.55) ? placeLibre(e, 4.2, { min: 3.2, bord: 0 }) : null; if (p) { cercle(e, { ...p, r: p.r * 0.85 }, 7, e.cat.obstacles[0]!, { echelle: 0.8 }); e.pris.push(p); } }
  },
  baie: {
    eaux: e => {
      const { alea, centre } = e;
      mer(e, 4.6, 3);
      for (let k = 0, s = alea.chance(0.5) ? 1 : -1; k < 2; k++, s = -s) {
        const u0 = s * (centre.r + 1.5 + alea.suivant() * 2) + centre.u * 0.4, tr = courbe([[s * 5 + alea.entier(-3, 3), -2], [borne(u0, -12, 12), 17], [borne(u0 + alea.entier(-2, 2), -12, 12), 34], [s * alea.entier(2, 9), 56]], x => 0.75 + 0.45 * Math.sin(x * 9 + k) ** 2);
        ruisseau(e, (u, v) => distanceTrace(tr, u, v));
        e.t.peindre(e.sols.second, (u, v) => distanceTrace(tr, u, v) - 1.5, 1.2, 1);
      }
    },
    apres: e => {
      const { alea } = e;
      // Les pieux à moules : des lignes droites dans le sable mouillé
      for (let k = 0; k < 2; k++) {
        const r = rectLibre(e, [[8, 5], [5, 8], [6, 5], [5, 6], [5, 3], [3, 5]]);
        if (!r) break;
        const long = r.l >= r.h, pieu = e.cat.obstacles.find(m => m.genre === 'cloture') ?? COMMUNS.barriere;
        e.t.peindreCases(e.sols.second, dansRect(r), 1);
        for (let y = 0; y < r.h; y += long ? 2 : 1) for (let x = 0; x < r.l; x += long ? 1 : 2) if ((long ? x : y) % 4 !== 3) e.t.poser(pieu, indice(r.x + x, r.y + y), { flou: 1, miroir: !long, echelle: 0.75 + alea.suivant() * 0.1 });
        occuper(e, r);
      }
    }
  },
  falaises: {
    avant: e => { for (const i of CASES) e.t.relief[i] = 2; },
    eaux: e => {
      const { t } = e;
      const large = mer(e, 6, 0), p = placeLibre(e, 8, { min: 4, bord: 0.1, prefere: (_u, v) => (v > 24 ? 1 : 0.15) });
      if (p && (!large || !e.fermes.includes('S'))) creuserRond(e, { ...p, r: p.r * 1.3, irregulier: 0.3 }, 'eau', 0);
      for (const i of CASES) if (t.t[i] === EAU) t.relief[i] = 0;
    },
    apres: e => {
      const { t } = e;
      for (const i of CASES) if (t.t[i] === EAU) t.relief[i] = 0;
      // Une bordure de roche nue au bord du vide, une barrière par endroits
      t.peindreCases(e.sols.second, i => t.t[i] === SOL && [0, 1, 2, 3].some(d => { const q = VOISINES[i * 4 + d]!; return q >= 0 && t.t[q] === EAU; }), 0.95);
      rochersDeRive(e, 3);
      if (!e.traits.has('mur')) tirerMur(e, e.cat.haie, { breches: 2 });
    }
  },
  friches: {
    routes: true,
    apres: e => {
      for (let k = 0; k < 2; k++) { const r = rectLibre(e, [[10, 7], [7, 10], [8, 7], [7, 8], [7, 7], [7, 4], [4, 7]], { marge: 0 }); if (r) rangees(e, r, 3, 0.7); }
    }
  },
  beton: {
    ondulation: 1, routes: true,
    apres: e => {
      const { alea, cat, t } = e;
      for (let k = 0; k < 3; k++) {
        const r = rectLibre(e, [[6, 5], [5, 6], [5, 4], [4, 5], [4, 3], [3, 4]], { marge: 0, note: q => { const [u, v] = centreRect(q); return (v < 36 ? 5 : 0) + Math.abs(u) * 0.2; } });
        if (!r) break;
        const [, v] = centreRect(r);
        if (v < 38) { batir(e, r, 3); for (const i of casesRect(r)) if (alea.chance(0.16) && !t.dessus[i]) { t.t[i] = SOL; t.poser(cat.obstacles.at(-1)!, i, { force: true, flou: 2 }); } } else rangees(e, r, 2, 0.8, false);
      }
      for (let k = 0; k < 2; k++) { const r = rectLibre(e, [[7, 5], [5, 7], [5, 5], [5, 3], [3, 5]]); if (r) rangees(e, r, 2, 0.75, false); }
      borderDeMaisons(e, ctxVillage(e) ? 0 : 3, { recul: 1.8 });
    }
  }
};

// ---------------------------------------------------------------------------------------------------------------------
// Rôles et traits
// ---------------------------------------------------------------------------------------------------------------------

export function installerVillage(e: Ebauche, maisons: number, etals: number, air = true): void {
  const place = { ...e.centre, r: e.centre.r * 0.92 };
  amenagerPlace(e, place);
  equiperVillage(e, place);
  if (etals) rangDEtals(e, etals, place);
  borderDeMaisons(e, maisons, { autour: e.centre, rayon: 9, recul: 1.6, air });
  deposer(e, 4);
}

/** Traits qui posent quelque chose dans les espaces libres. */
export function appliquerTraits(e: Ebauche): void {
  const { traits: T, cat, alea, ctx } = e, village = ctx.role === 'village';
  if (T.has('lac')) {
    const grand = e.style.bordFerme === 'eau' && ctx.biome.style === 'lac', p = placeLibre(e, grand ? 10 : 7.5, { min: 3.4, bord: grand ? 0.12 : 0.3 });
    if (p) creuserRond(e, { ...p, r: p.r * (grand ? 1.3 : 1.12) }, 'eau', 1.7);
  }
  if (T.has('plage') && !(ctx.biome.style === 'cote' || ctx.biome.style === 'baie')) { if (!mer(e, 5, 3)) anse(e, 7.5, 3); }
  if (T.has('quai')) quai(e);
  if (T.has('gouffre')) { const p = placeLibre(e, 6.4, { min: 3, bord: 0.35 }); if (p) { creuserRond(e, { ...p, irregulier: 0.28 }, 'vide'); for (let k = 0; k < 5; k++) { const w = alea.suivant() * 6.28; grappe(e, p.u + Math.cos(w) * (p.r + 1.8), p.v + Math.sin(w) * (p.r + 1.8), 2, cat.roche, { menus: cat.menus, grand: false }); } } }
  if (T.has('cour') && !fermerCour(e)) eleverRuines(e, 1);
  if (T.has('jardin')) dessinerJardin(e);
  if (T.has('cimetiere')) creuserTombes(e);
  if (T.has('champs')) planterChamps(e, 3);
  if (T.has('ruines')) eleverRuines(e, ctx.role === 'remarquable' ? 2 : 3);
  if (T.has('grotte')) alcove(e);
  if (T.has('mur')) tirerMur(e, cat.mur, { breches: 2 });
  if (T.has('etals') && !village) rangDEtals(e, 4, e.centre);
  if (T.has('place') && !village && ctx.role !== 'remarquable') amenagerPlace(e, { ...e.centre, r: e.centre.r * 0.85 });
  if (T.has('rochers')) bosquets(e, 4, 4, 7, cat.roche, 2.8);
  if (T.has('bosquet')) bosquets(e, 3, 6, 9, cat.arbre, 3);
}

/** De quoi pêcher là où le contenu le demande et où rien ne coule : une mare, ou un bassin droit en ville et sous terre. */
export function creuserMare(e: Ebauche): void {
  const { t, ctx, style } = e;
  if (!ctx.recoltes.some(r => r.metier === 'pecheur') || CASES.some(i => t.t[i] === EAU)) return;
  if (style.squelette === 'nature' || style.squelette === 'iles') {
    const p = placeLibre(e, 3.8, { min: 2.1, bord: 0.5, marge: 0.5 });
    if (p) { creuserRond(e, p, 'eau', 1.1); return; }
  }
  const r = rectLibre(e, [[5, 4], [4, 5], [4, 4], [4, 3], [3, 4], [3, 3]]) ?? rectLibre(e, [[4, 3], [3, 4], [3, 3]], { souple: true });
  if (r) for (const i of casesRect(r)) t.t[i] = EAU;
}

/** Les rivières et les failles que demandent les traits. */
export function prevoirRiviere(e: Ebauche): void {
  const { traits: T, alea, style } = e, sec = style.bordFerme === 'vide' || style.bordFerme === 'paroi' || !e.ctx.biome.sols.eau;
  const ns = T.has('riviere-NS'), eo = T.has('riviere-EO');
  if (ns || eo) planFosse(e, ns ? 'NS' : 'EO', { demi: 1.5 + alea.suivant() * 0.6, gue: !T.has('pont') && !style.bergesFranches && alea.chance(0.5), pans: !!style.bergesFranches });
  else if (T.has('pont')) planFosse(e, alea.chance(0.5) ? 'NS' : 'EO', { demi: sec ? 2.3 : 1.7, vide: sec, pans: sec });
}

/** Le relief que demandent les traits. */
export function leverRelief(e: Ebauche): void {
  const { traits: T, centre, alea } = e;
  if (T.has('sommet')) butte(e, centre.u, centre.v, [centre.r + 5.5, centre.r + 2.6, centre.r * 0.62], true);
  if (T.has('falaise-N')) falaise(e, ligneBrisee(e, borne(centre.v - centre.r - 2.4, 9, 24), 2), 2);
  if (T.has('falaise-S')) falaise(e, ligneBrisee(e, borne(centre.v + centre.r + 3, 32, 45), 2), 2);
  if (T.has('colline')) { const s = alea.chance(0.5) ? 1 : -1; butte(e, s * 7.5, centre.v - centre.r - 1, [9.5, 6.4, 3.4], true, 1.1); }
}

/** Ce que devient le pays au-delà d'un bord fermé. Sur les côtes, la mer s'en charge. */
export function fermerBords(e: Ebauche): void {
  const { style, alea } = e;
  if (style.bordFerme === 'masse' || ['cote', 'baie', 'falaises'].includes(e.ctx.biome.style)) return;
  for (const b of e.fermes) {
    if (style.bordFerme === 'paroi') { if (b !== 'E' && b !== 'O') paroi(e, b, 4); } else rivage(e, b, style.bordFerme as 'eau' | 'vide', (style.bordFerme === 'eau' ? 4 : 2.6) + alea.suivant() * 1.4, { rude: style.bordFerme === 'vide', plage: style.bordFerme === 'eau' ? 1.6 : 0 });
  }
}

/** Un pays de plein air, du squelette aux derniers bosquets. */
export function composerNature(e: Ebauche): void {
  const { alea, ctx, style } = e, pays = PAYS[ctx.biome.style] ?? {}, role = ctx.role;
  pays.avant?.(e);
  peserLesBords(e);
  choisirArenes(e);
  prevoirRiviere(e);
  tracerChemins(e, { routes: !!pays.routes, ...(pays.ondulation !== undefined ? { ondulation: pays.ondulation } : {}), ...(pays.large ? { large: b => pays.large!(e, b) } : {}) });
  ouvrir(e, role === 'village' || role === 'remarquable');
  pays.relief?.(e);
  leverRelief(e);
  fermerBords(e);
  pays.eaux?.(e);
  if (role === 'entree-donjon') dresserPorte(e, e.arenes[1]!);
  if (role === 'remarquable') dresserMerveille(e, e.centre, { socle: !e.traits.has('sommet') });
  if (role === 'village') installerVillage(e, 7, e.traits.has('etals') ? 4 : 2);
  appliquerTraits(e);
  pays.apres?.(e);
  creuserMare(e);
  aplanirEaux(e);
  poserCadre(e);
  pays.fin?.(e);
  if (role === 'village') return;
  for (const a of e.arenes) poserAbris(e, a, a === e.centre ? alea.entier(...style.abris) : role === 'entree-donjon' ? 0 : alea.entier(1, 2));
  bosquets(e, alea.entier(...style.grappes), 3, 6);
}

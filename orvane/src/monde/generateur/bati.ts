// Les lieux taillés et bâtis : ville, canaux, îles, cavernes, catacombes, halle, salles de donjon, intérieurs.
import type { Bord } from '../../types/commun';
import { COMMUNS, MATIERE_PLANCHES, MATIERE_TAPIS, type Modele, tirer } from './catalogue';
import { type Arene, type Ebauche, type Rect, centreRect, peserLesBords, placeLibre, pointSortie, rectLibre } from './ebauche';
import { aplanirEaux, creuserFosse, distanceFosse, franchir, massif, planFosse } from './formes';
import { CASES, CU, CV, TOUR, VOISINES, indice, indiceProche, indiceUV, paveDe, xDe, yDe } from './geometrie';
import { poserAbris, poserCadre, poserDansEau, remplirMasse } from './masses';
import { mettreAFlot } from './mer';
import { choisirArenes } from './nature';
import { appliquerTraits, creuserMare, installerVillage, leverRelief, prevoirRiviere } from './pays';
import {
  amenagerPlace, borderDeMaisons, cercle, dansRect, deposer, devantures, dresserMerveille, dresserPorte, eleverRuines, equiperVillage, fermerCour, planterChamps, poserMaison, rangDEtals
} from './structures';
import { ARENE, BORDURE, CHEMIN, EAU, MASSE, PLEIN, PONT, RESERVE, SOL, STRUCTURE, VIDE } from './toile';
import { type Point, type Trace, courbe, distanceTrace, ligne } from './traces';

const RAC = Math.SQRT2;

// ---------------------------------------------------------------------------------------------------------------------
// Outils : rectangles et rues le long des axes de la grille
// ---------------------------------------------------------------------------------------------------------------------

/** Distance (repère u, v) au bord d'un rectangle de cases ; négative dedans. */
const distanceRect = (r: Rect) => (u: number, v: number): number => {
  const x = (v + 14 + u) / 2, y = (v + 14 - u) / 2;
  return Math.max(Math.abs(x - r.x - (r.l - 1) / 2) - r.l / 2, Math.abs(y - r.y - (r.h - 1) / 2) - r.h / 2) * RAC;
};
const autourDe = (u: number, v: number, l: number, h: number): Rect => { const i = indiceProche(u, v); return { x: xDe(i) - (l >> 1), y: yDe(i) - (h >> 1), l, h }; };
/** L'arène inscrite dans un rectangle. */
const areneDe = (r: Rect): Arene => { const [u, v] = centreRect(r); return { u, v, r: Math.min(r.l, r.h) * 0.5 * RAC * 0.96 }; };

function ouvrirRect(e: Ebauche, r: Rect): Arene {
  e.t.ouvrir(distanceRect(r), ARENE);
  const a = areneDe(r);
  e.arenes.push(a);
  return a;
}

/** Une rue d'un point à l'autre, en deux ou trois tronçons droits le long des axes. */
function rue(e: Ebauche, a: Point, b: Point, demi: number, peint = true): Trace {
  const ia = indiceProche(a[0], a[1]), ib = indiceProche(b[0], b[1]), A = [xDe(ia), yDe(ia)] as const, dx = xDe(ib) - A[0], dy = yDe(ib) - A[1], uv = (x: number, y: number): Point => [x - y, x + y - 14];
  let mieux: Point[] = [], pire = Infinity;
  for (const premier of [0, 1] as const) for (const part of [0.35, 0.5, 0.65]) {
    const p = Math.round((premier === 0 ? dx : dy) * part);
    const pts = premier === 0 ? [uv(A[0], A[1]), uv(A[0] + p, A[1]), uv(A[0] + p, A[1] + dy), uv(A[0] + dx, A[1] + dy)] : [uv(A[0], A[1]), uv(A[0], A[1] + p), uv(A[0] + dx, A[1] + p), uv(A[0] + dx, A[1] + dy)];
    const max = Math.max(...pts.map(q => Math.abs(q[0]))) + Math.max(0, ...pts.map(q => Math.max(-q[1] + 2, q[1] - 52))) * 3 + e.alea.suivant() * 2.5;
    if (max < pire) { pire = max; mieux = pts; }
  }
  const tr = ligne(mieux, demi);
  if (peint) e.traces.push(tr);
  e.t.ouvrir((u, v) => distanceTrace(tr, u, v), CHEMIN);
  return tr;
}
/** Une rue qui passe la rivière sur un pont, s'il y en a une entre les deux points. */
function rueAvecPont(e: Ebauche, a: Point, b: Point, demi: number, peint = true): void {
  const pont = franchir(e, a, b);
  if (pont.length === 2) { rue(e, a, pont[0]!, demi, peint); rue(e, pont[0]!, pont[1]!, demi * 0.8, false); rue(e, pont[1]!, b, demi, peint); } else rue(e, a, b, demi, peint);
}

/**
 * Tout ce qui n'est pas sol devient mur ou vide : hauts murs au fond et sur les côtés, muret devant, noir au-delà.
 * On voit la salle comme une maison de poupée.
 */
function murer(e: Ebauche, o: { epais?: number; pave?: number; rebord?: number } = {}): void {
  const { t } = e, epais = o.epais ?? 2.4;
  const ouvert = (i: number): number => { if (!o.pave) return t.ouvert[i]!; const [u, v] = paveDe(i, o.pave), q = indiceUV(u, v); return q >= 0 ? Math.max(t.ouvert[q]!, t.ouvert[i]! - 1) : t.ouvert[i]!; };
  for (const i of CASES) {
    if (t.a(i, RESERVE) || t.ouvert[i]! <= 0.05 || t.t[i] === EAU) continue;
    if (ouvert(i) > epais) { t.t[i] = VIDE; continue; }
    // Devant le sol (recul court), un simple rebord ; ailleurs un vrai mur.
    const devant = t.recul[i]! <= 3 * epais + 2 && t.recul[i]! >= 0;
    let toucheDevant = false;
    for (const d of [2, 3]) { const q = VOISINES[i * 4 + d]!; if (q >= 0 && (t.ouvert[q]! <= 0.05 || t.a(q, RESERVE))) toucheDevant = true; }
    if (devant) { if (toucheDevant && (o.rebord ?? 1) > 0) { massif(e, i, o.rebord ?? 1); } else t.t[i] = VIDE; continue; }
    massif(e, i, 3);
  }
}
/** Adosse des décors aux murs du fond, à intervalles réguliers. */
function adosser(e: Ebauche, pas: number, modeles: readonly (typeof e.cat.masse)[], part = 1): number {
  const { t, alea } = e; let poses = 0;
  for (const i of CASES) {
    if (!t.libre(i) || t.a(i, STRUCTURE)) continue;
    const no = VOISINES[i * 4 + 2]!, ne = VOISINES[i * 4 + 3]!, murNO = no >= 0 && t.t[no] === PLEIN && !t.dessus[no] && t.relief[no]! >= 2, murNE = ne >= 0 && t.t[ne] === PLEIN && !t.dessus[ne] && t.relief[ne]! >= 2;
    if (murNO === murNE || (murNO ? yDe(i) : xDe(i)) % pas !== 0 || !alea.chance(part)) continue;
    const m = tirer(alea, modeles); if (m && t.poser(m, i, { flou: 1, miroir: murNO })) poses++;
  }
  return poses;
}
/** Adosse de grands décors (2 × 2) aux murs du fond, façade vers la salle : fours, échoppes, foudres. Renvoie leur nombre. */
function adosserLarge(e: Ebauche, m: Modele, n: number, o: { echelle?: number; places?: boolean } = {}): number {
  const { t, alea } = e, rang = new Map<number, boolean>(); let faits = 0;
  while (faits < n) {
    let mieux = -1, sens = false, note = -Infinity;
    for (const i of CASES) {
      if (t.t[i] !== SOL || t.dessus[i] || !t.tient(i, 2, 2)) continue;
      const x = xDe(i), y = yDe(i);
      if ([i, indice(x - 1, y), indice(x, y - 1), indice(x - 1, y - 1)].some(q => t.a(q, STRUCTURE))) continue;
      for (const miroir of [false, true]) {
        const fond = miroir ? [indice(x - 2, y), indice(x - 2, y - 1)] : [indice(x, y - 2), indice(x - 1, y - 2)], dev = devantures(i, miroir);
        if (fond.some(q => q < 0 || t.t[q] !== PLEIN || t.dessus[q] !== 0 || t.relief[q]! < 2) || dev.some(q => !t.estSol(q) || t.dessus[q] !== 0)) continue;
        const voisines = miroir ? [indice(x, y - 2), indice(x, y + 2)] : [indice(x - 2, y), indice(x + 2, y)];
        const s = (voisines.some(q => q >= 0 && rang.get(q) === miroir) ? 2.2 : 0) + alea.suivant() * 2.4 - Math.hypot(CU[i]! - e.centre.u, CV[i]! - e.centre.v) * 0.12;
        if (s > note) { note = s; mieux = i; sens = miroir; }
      }
    }
    if (mieux < 0) break;
    if (o.places === false) { t.poserLarge(m, mieux, 2, 2, { miroir: sens, flou: 0, echelle: o.echelle ?? m.taille[1] }); for (const q of devantures(mieux, sens)) t.marquer(q, STRUCTURE); }
    else if (!poserMaison(e, mieux, sens, m)) break;
    rang.set(mieux, sens); faits++;
  }
  return faits;
}
/** Des files droites de tonneaux, de caisses ou de tas, avec un passage tout autour. */
function files(e: Ebauche, n: number, modeles = e.cat.empilables): void {
  const { t, alea } = e;
  for (let k = 0; k < n; k++) {
    const tailles: [number, number][] = k % 2 ? [[1, 6], [6, 1], [1, 5], [5, 1], [1, 4], [4, 1], [1, 3], [3, 1]] : [[6, 1], [1, 6], [5, 1], [1, 5], [4, 1], [1, 4], [3, 1], [1, 3]];
    const r = rectLibre(e, tailles, { souple: true, marge: 1, note: q => { const [u, v] = centreRect(q); return Math.hypot(u - e.centre.u, v - e.centre.v) * 0.3; } }), m = tirer(alea, modeles);
    if (!r || !m) return;
    const long = r.l > r.h;
    for (let j = 0; j < Math.max(r.l, r.h); j++) t.poser(m, long ? indice(r.x + j, r.y) : indice(r.x, r.y + j), { flou: 0, miroir: !long, echelle: (m.taille[0] + m.taille[1]) / 2 });
    for (let y = -1; y <= r.h; y++) for (let x = -1; x <= r.l; x++) t.marquer(indice(r.x + x, r.y + y), STRUCTURE);
  }
}
/** Une forme ronde tout entière sur du sol libre, loin du centre. */
function discLibre(e: Ebauche, r: number, min: number): Arene | null {
  const { t, alea } = e;
  for (let q = r; q >= min; q -= 0.5) {
    const choix: { valeur: Arene; poids: number }[] = [];
    for (const i of CASES) {
      if (!t.libre(i) || t.a(i, STRUCTURE)) continue;
      const u = CU[i]!, v = CV[i]!; let bon = true;
      for (let dv = -Math.floor(q); bon && dv <= q; dv++) for (let du = -Math.floor(q); du <= q; du++) { if ((du + dv) & 1 || Math.hypot(du, dv) > q) continue; const j = indiceUV(u + du, v + dv); if (!t.libre(j) || t.a(j, STRUCTURE)) { bon = false; break; } }
      if (bon) choix.push({ valeur: { u, v, r: q }, poids: 1 + Math.hypot(u - e.centre.u, v - e.centre.v) ** 2 });
    }
    const c = alea.pondere(choix);
    if (c) return c;
  }
  return null;
}
/** Colonnes sur une trame, là où le sol est large. */
function colonnade(e: Ebauche, r: Rect, pas: number, m = e.cat.colonne, retrait = 2): number {
  const { t } = e; let poses = 0;
  for (let y = retrait; y < r.h - retrait + 1; y += Math.max(2, Math.min(pas, r.h - 1 - 2 * retrait))) for (let x = retrait; x < r.l - retrait + 1; x += Math.max(2, Math.min(pas, r.l - 1 - 2 * retrait))) {
    const i = indice(r.x + x, r.y + y);
    if (t.libre(i) && !t.a(i, STRUCTURE) && t.poser(m, i, { flou: 0, echelle: 1 })) poses++;
  }
  return poses;
}

// ---------------------------------------------------------------------------------------------------------------------
// La ville
// ---------------------------------------------------------------------------------------------------------------------

export function composerVille(e: Ebauche): void {
  const { t, alea, ctx, cat, sols, bruit } = e, role = ctx.role, village = role === 'village';
  peserLesBords(e);
  choisirArenes(e);
  const c = e.centre, esplanade = role === 'entree-donjon' ? e.arenes[1]! : null;
  e.arenes = [];
  prevoirRiviere(e);
  const large = village || role === 'remarquable' ? 11 : e.traits.has('place') || e.traits.has('croisement') ? 9 : 8, place = autourDe(c.u, c.v, large - alea.entier(0, 1), large - alea.entier(0, 1));
  e.centre = ouvrirRect(e, place);
  for (const s of ctx.sorties) rueAvecPont(e, pointSortie(s, 1), [e.centre.u, e.centre.v], e.style.chemin);
  if (esplanade) { const r = autourDe(esplanade.u, esplanade.v, 7, 6); ouvrirRect(e, r); rue(e, centreRect(r), [e.centre.u, e.centre.v], 1.2); }
  // Une seconde petite place au bord d'une rue
  if (!village && !esplanade && role !== 'remarquable') { const s = e.centre.u > 0 ? -1 : 1, r = autourDe(s * 5.5, alea.chance(0.5) ? 11 : 44, 6, 6); ouvrirRect(e, r); rue(e, centreRect(r), [e.centre.u, e.centre.v], 1.2); }
  creuserFosse(e);
  for (const f of e.travaux) f();
  e.travaux = [];
  t.mesurerRecul();
  // Le pavé de la place, plus clair
  t.peindre(sols.chemin, (u, v) => distanceRect(place)(u, v) + 1.2 + bruit(u, v, 3) * 0.3, 0.5, 1);
  if (esplanade) dresserPorte(e, e.arenes[1]!);
  if (role === 'remarquable') dresserMerveille(e, e.centre);
  if (village) installerVillage(e, 6, e.traits.has('etals') ? 5 : 3, false);
  appliquerTraits(e);
  creuserMare(e);
  // Les façades sur rue, puis les toits serrés derrière
  borderDeMaisons(e, village ? 6 : 12, { recul: 1.6 });
  borderDeMaisons(e, 8, { recul: 6 });
  borderDeMaisons(e, 9, { recul: 40 });
  murets(e, 0.75);
  // Ce qui reste devient jardin : herbe, arbres, caisses
  if (sols.tiers !== sols.second) t.peindreCases(sols.tiers, i => t.t[i] === SOL && !t.dessus[i] && t.ouvert[i]! > 1.2 && !t.a(i, STRUCTURE), 0.95);
  for (const i of CASES) {
    if (!t.libre(i) || t.a(i, STRUCTURE) || t.ouvert[i]! < 1.6) continue;
    const m = alea.chance(0.35) ? cat.arbre : null;
    if (m && m.hauteur * m.taille[0] <= t.hautMax(i) + 0.3 && bruit(CU[i]!, CV[i]!, 4) > -0.35) t.poser(m, i, { flou: 4 });
  }
  deposer(e, 7);
  if (!village) { for (const a of e.arenes) poserAbris(e, a, a === e.centre ? alea.entier(...e.style.abris) : 1, { modeles: [...cat.obstacles.filter(m => m.hauteur <= 1.4), COMMUNS.caisse, COMMUNS.tonneau] }); }
  lampadaires(e, 9);
}
/** Des murets le long des rues, du côté du spectateur, par pans. */
function murets(e: Ebauche, part: number): void {
  const { t, cat, bruit } = e;
  for (const i of CASES) {
    if (!t.libre(i) || t.a(i, STRUCTURE | ARENE)) continue;
    const no = VOISINES[i * 4 + 2]!, ne = VOISINES[i * 4 + 3]!, rueNO = t.estSol(no) && t.a(no, BORDURE | ARENE), rueNE = t.estSol(ne) && t.a(ne, BORDURE | ARENE);
    if (rueNO === rueNE || bruit(CU[i]!, CV[i]!, 5) > part * 2 - 1.25) continue;
    t.poser(cat.mur, i, { flou: 0, miroir: rueNO });
  }
}
/** Des lampadaires réguliers au bord des rues. */
function lampadaires(e: Ebauche, pas: number): void {
  const { t, cat } = e, poses: number[] = [];
  for (const i of CASES) {
    if (!t.libre(i) || t.a(i, STRUCTURE) || t.issues(i) < 2 || cat.lampe.hauteur > t.hautMax(i) + 1.4) continue;
    if (t.ouvert[i]! > 2.3 || t.ouvert[i]! < -0.9 || poses.some(p => Math.hypot(CU[p]! - CU[i]!, CV[p]! - CV[i]!) < pas)) continue;
    if (t.poser(cat.lampe, i, { flou: 0 })) poses.push(i);
  }
}

// ---------------------------------------------------------------------------------------------------------------------
// Les canaux : des parcelles carrées entre des fossés droits
// ---------------------------------------------------------------------------------------------------------------------

const LEGUMES = /chou|legume|courge|artichaut|poiro|poireau|carotte|navet|citrouille/;

export function composerCanaux(e: Ebauche): void {
  const { t, alea, ctx, cat, style } = e, role = ctx.role;
  for (const i of CASES) t.relief[i] = 1;
  peserLesBords(e);
  choisirArenes(e);
  const c = e.centre, autre = role === 'entree-donjon' ? e.arenes[1]! : null;
  e.arenes = [];
  const n = Math.round(c.r * 1.15), place = autourDe(c.u, c.v, n, n);
  e.centre = ouvrirRect(e, place);
  for (const s of ctx.sorties) rue(e, pointSortie(s, 1), [e.centre.u, e.centre.v], style.chemin);
  if (autre) { const r = autourDe(autre.u, autre.v, 7, 6); ouvrirRect(e, r); rue(e, centreRect(r), [e.centre.u, e.centre.v], 1.5); }
  t.mesurerRecul();
  // Les fossés : un quadrillage irrégulier ; quelques tronçons manquent, les parcelles s'y rejoignent
  const coupes = (de: number, l: number): [number, number][] => { const out: [number, number][] = []; for (let k = de - alea.entier(1, 2); k > 0; k -= alea.entier(6, 8)) out.push([k, alea.chance(0.35) ? 2 : 1]); for (let k = de + l + alea.entier(0, 1); k < 42; k += alea.entier(6, 8)) out.push([k, alea.chance(0.35) ? 2 : 1]); return out; };
  const X = coupes(place.x, place.l), Y = coupes(place.y, place.h), larges = e.traits.has('riviere-NS') || e.traits.has('riviere-EO') || e.traits.has('lac');
  const comble = (a: number, b: number) => Math.abs(Math.sin(a * 12.9898 + b * 78.233) * 43758.5453) % 1 < 0.12;
  const eau: number[] = [];
  for (const i of CASES) {
    const x = xDe(i), y = yDe(i), fx = X.findIndex(([k, w]) => x >= k && x < k + w + (larges ? 1 : 0)), fy = Y.findIndex(([k, w]) => y >= k && y < k + w + (larges ? 1 : 0));
    if (fx < 0 && fy < 0) continue;
    if (fx >= 0 && fy < 0 && comble(fx, Math.floor((y - place.y) / 7) + 20)) continue;
    if (fy >= 0 && fx < 0 && comble(fy + 50, Math.floor((x - place.x) / 7) + 20)) continue;
    if (t.a(i, RESERVE)) { if (!e.ctx.sorties.length || t.ouvert[i]! <= 0) { t.franche[i] = MATIERE_PLANCHES; t.marquer(i, PONT); } continue; }
    if (t.ouvert[i]! <= -0.2) continue;
    t.t[i] = EAU; t.relief[i] = 0; eau.push(i);
  }
  if (e.traits.has('lac')) { const p = placeLibre(e, 7, { min: 4, bord: 0.2 }); if (p) for (const i of CASES) { const [u, v] = paveDe(i); if (Math.hypot(u - p.u, v - p.v) < p.r && !t.a(i, RESERVE) && t.t[i] === SOL) { t.t[i] = EAU; t.relief[i] = 0; } } }
  if (autre) dresserPorte(e, e.arenes[1]!);
  if (role === 'remarquable') dresserMerveille(e, e.centre);
  if (role === 'village') installerVillage(e, 7, 3);
  for (const x of ['lac', 'champs']) e.traits.delete(x);
  appliquerTraits(e);
  planterChamps(e, role === 'village' ? 2 : 5, { bloquant: cat.obstacles.findLast(m => LEGUMES.test(m.id.replace(`${ctx.zone}-`, ''))) ?? null, haies: 0.25 });
  // Des arbres têtards en rang le long de l'eau, des nénuphars dessus
  for (const i of CASES) {
    if (t.t[i] === EAU) { if (alea.chance(0.05)) t.poser(COMMUNS.nenuphar, i, { flou: 8 }); continue; }
    if (!t.libre(i) || t.a(i, STRUCTURE | ARENE)) continue;
    const bord = [0, 1, 2, 3].filter(d => { const q = VOISINES[i * 4 + d]!; return q >= 0 && t.t[q] === EAU; });
    if (bord.length === 1 && (bord[0]! % 2 ? xDe(i) : yDe(i)) % 3 === 0 && cat.arbre.hauteur <= t.hautMax(i) + 0.3 && alea.chance(0.75)) t.poser(cat.arbre, i, { flou: 1 });
  }
  poserCadre(e);
  if (role !== 'village') poserAbris(e, e.centre, alea.entier(...style.abris));
}

// ---------------------------------------------------------------------------------------------------------------------
// Les îles : au milieu de l'eau ou du vide
// ---------------------------------------------------------------------------------------------------------------------

/** Le milieu de la plus large étendue d'eau entre les îles. */
function auLarge(e: Ebauche): Arene {
  let mieux: Arene = { u: 0, v: 44, r: 4.4 }, note = -Infinity;
  for (const i of CASES) {
    const u = CU[i]!, v = CV[i]!;
    if (Math.abs(u) > 8 || v < 8 || v > 46) continue;
    const n = Math.min(9, ...e.arenes.map(a => Math.hypot(u - a.u, v - a.v) - a.r), ...e.ctx.sorties.map(s => { const [a, b] = pointSortie(s, 2.5); return Math.hypot(u - a, v - b) - 1; })) - Math.hypot(u, v - 27) * 0.02;
    if (n > note) { note = n; mieux = { u, v, r: 4.4 }; }
  }
  return mieux;
}

export function composerIles(e: Ebauche): void {
  const { t, alea, ctx, cat, sols, style, bruit } = e, role = ctx.role, nom = ctx.biome.style, seule = nom === 'ile' || role === 'ile', racines = nom === 'mangrove';
  const fond = style.bordFerme === 'vide' ? VIDE : EAU, haut = racines ? 0 : 1;
  peserLesBords(e);
  choisirArenes(e);
  const autre = role === 'entree-donjon' ? e.arenes[1]! : null, T = e.traits;
  // Une île que coupe une rivière ou une faille : la clairière d'un côté, un bout de terre de l'autre, un pont entre les deux
  const coupe = !seule || role === 'village' ? null : T.has('riviere-NS') ? 'NS' : T.has('riviere-EO') || T.has('pont') ? 'EO' : null, sens = coupe && alea.chance(0.5) ? -1 : 1;
  if (seule) {
    e.centre = { u: coupe === 'NS' ? sens * 3.2 : 0, v: coupe === 'EO' ? 27 + sens * 4.5 : 27, r: coupe ? 7.4 : 8.6 };
    e.arenes = [e.centre];
    if (autre) e.arenes.push({ ...autre, u: autre.u * 0.6 });
    if (coupe) planFosse(e, coupe, { demi: 1.8, vide: fond === VIDE && !T.has('riviere-NS') && !T.has('riviere-EO'), pans: fond === VIDE, cote: -sens });
  }
  // Champs, cour, ruines… ont leur île, à la place de la petite clairière ou là où l'eau est la plus large
  const seconde = e.arenes.find(a => a !== e.centre && a !== autre), large = !seule && role !== 'village' && ['champs', 'cour', 'ruines', 'jardin', 'cimetiere', 'grotte'].some(x => T.has(x)) ? seconde ?? auLarge(e) : null;
  if (large) e.arenes = e.arenes.filter(a => a !== large);
  const c = e.centre, terres: (Arene & { aplat: number })[] = seule ? [{ u: 0, v: 26.5, r: 12.6, aplat: 1.55 }] : [{ ...c, r: c.r + 1.6, aplat: 1.15 }];
  for (const a of e.arenes) if (a !== c) terres.push({ ...a, r: a.r + 1.6, aplat: 1.1 });
  if (large) terres.push({ ...large, r: Math.max(7.2, large.r + 2), aplat: 1.12 });
  if (!seule) for (const s of ctx.sorties.filter(x => !x.mer)) { const [u, v] = pointSortie(s, 2.5); terres.push({ u, v, r: 4.4, aplat: 1 }); }
  for (const a of e.arenes) t.ouvrir((u, v) => Math.hypot(u - a.u, (v - a.v) / 1.1) - a.r * (1 + 0.12 * bruit(u, v, 6)), ARENE);
  // Les ponts filent droit d'une île à l'autre
  const but: Point = [c.u, c.v], chemins: Trace[] = [], chenaux = ctx.sorties.filter(s => s.mer).map(s => ligne([pointSortie(s, -1), but], 1.9));
  for (const k of chenaux) t.ouvrir((u, v) => distanceTrace(k, u, v), CHEMIN);
  for (const s of ctx.sorties.filter(x => !x.mer)) { if (racines) { const p = pointSortie(s, 1), tr = courbe([p, [(p[0] + but[0]) / 2 + alea.entier(-3, 3), (p[1] + but[1]) / 2], but], style.chemin); e.traces.push(tr); t.ouvrir((u, v) => distanceTrace(tr, u, v), CHEMIN); chemins.push(tr); } else chemins.push(rue(e, pointSortie(s, 2), but, 1.5)); }
  for (const a of e.arenes) if (a !== c) chemins.push(rue(e, [a.u, a.v], but, 1.5));
  if (large) { const d = Math.hypot(c.u - large.u, c.v - large.v) || 1, k = 6.4 / d; rue(e, [large.u + (c.u - large.u) * k, large.v + (c.v - large.v) * k], but, 1.5); }
  if (coupe) { const w = e.fosse!.axe(coupe === 'EO' ? 0 : 27) - sens * (e.fosse!.demi + 3.6); rueAvecPont(e, coupe === 'EO' ? [0, w] : [w, 27], but, 1.5); }
  else if (seule) for (const s of [-1, 1]) { if (T.has('chemin-NS')) rue(e, [0, 27 + s * 18], but, 1.5); if (T.has('chemin-EO')) rue(e, [s * 11, 27], but, 1.5); }
  const terre = (u: number, v: number): number => Math.min(...terres.map(a => Math.hypot(u - a.u, (v - a.v) / a.aplat) - a.r * (1 + (seule ? 0.13 : 0.2) * bruit(u + a.v, v - a.u, seule ? 7 : 4.5))));
  for (const i of CASES) {
    const [u, v] = racines ? [CU[i]!, CV[i]!] : paveDe(i), d = terre(u, v);
    t.relief[i] = haut;
    if (d <= 0) continue;
    if (t.a(i, RESERVE)) {
      // Une rue enjambe l'eau sur des planches ; un chenal, on le prend en barque
      if (chemins.some(k => distanceTrace(k, CU[i]!, CV[i]!) <= 0.1) || !chenaux.length) { if (!racines || d > 1.2) { t.franche[i] = MATIERE_PLANCHES; t.marquer(i, PONT); } } else mettreAFlot(e, i);
      continue;
    }
    if (t.a(i, ARENE)) continue;
    t.t[i] = fond; if (fond === EAU) t.relief[i] = 0;
  }
  if (coupe) { creuserFosse(e); for (const f of e.travaux) f(); e.travaux = []; }
  t.mesurerRecul();
  leverRelief(e);
  t.peindre(sols.second, (u, v) => (fond === EAU ? -terre(u, v) - 1.7 : -terre(u, v) - 1), 1.3, 0.95);
  if (autre) dresserPorte(e, e.arenes[1]!);
  if (role === 'remarquable') dresserMerveille(e, c, { socle: !e.traits.has('sommet') });
  if (role === 'village' || (seule && e.traits.has('place'))) installerVillage(e, seule ? 6 : 5, e.traits.has('etals') ? 3 : 2);
  for (const x of ['plage']) e.traits.delete(x);
  appliquerTraits(e);
  creuserMare(e);
  aplanirEaux(e);
  // Îlots perdus et arbres les pieds dans l'eau : la mer n'est pas vide
  if (fond === EAU) {
    for (let k = 0; k < (racines ? 26 : 5); k++) {
      const eau = [...CASES].filter(i => t.t[i] === EAU && !t.dessus[i] && (racines || (Math.abs(CU[i]!) < 12 && CV[i]! > 3 && CV[i]! < 51 && TOUR.subarray(i * 8, i * 8 + 8).every(q => q >= 0 && t.t[q] === EAU)))), i = alea.choix(eau), m = racines ? (alea.chance(0.7) ? cat.arbre : tirer(alea, cat.menus)) : tirer(alea, cat.obstacles);
      if (i === undefined || !m) break;
      if (m.hauteur > t.hautMax(i) + 0.2) continue;
      if (racines) { poserDansEau(e, i, m); if (alea.chance(0.5)) poserDansEau(e, TOUR[i * 8 + alea.entier(0, 7)]!, m); continue; }
      for (const q of [i, ...TOUR.subarray(i * 8, i * 8 + 8)]) if (q === i || alea.chance(0.45)) { t.t[q] = PLEIN; t.relief[q] = 1; t.franche[q] = sols.base; }
      t.t[i] = SOL; t.poser(m, i, { force: true, flou: 3 });
    }
  }
  poserCadreIle(e, terre, seule ? 3.4 : 2.2);
  if (role === 'village' || (seule && e.traits.has('place'))) return;
  for (const a of e.arenes) poserAbris(e, a, a === c ? alea.entier(...style.abris) : autre ? 0 : 1);
}
/** Sur une île, les masses suivent le rivage : denses au fond, éparses devant. */
function poserCadreIle(e: Ebauche, terre: (u: number, v: number) => number, epais: number): void {
  const { t, bruit } = e, dedans: number[] = [];
  for (const i of CASES) {
    if (!t.libre(i) || t.a(i, STRUCTURE | ARENE) || t.ouvert[i]! < 0.9) continue;
    const d = -terre(CU[i]!, CV[i]!), u = CU[i]!, v = CV[i]!;
    if (d > 0.6 && d < epais + bruit(u, v, 5) * 2.2 + (v < e.centre.v ? 1.2 : -0.8)) { t.marquer(i, MASSE); dedans.push(i); }
  }
  remplirMasse(e, dedans, { plein: 0.7, grands: 0.4 });
}

// ---------------------------------------------------------------------------------------------------------------------
// Sous terre : cavernes, catacombes, halle
// ---------------------------------------------------------------------------------------------------------------------

const pocheCreuse = ({ traits: T, fosse }: Ebauche): boolean => T.has('lac') || (T.has('gouffre') && !fosse?.vide);
const veutUnePoche = (e: Ebauche): boolean => pocheCreuse(e) || e.traits.has('ruines') || e.traits.has('cour');
/** Un lac, un gouffre, une ruine ou une cour ont leur poche dans la roche : ouverte sur une salle, à l'écart des passages et de la clairière. */
function ouvrirPoche(e: Ebauche, carree: boolean): Arene | null {
  const { t, alea } = e, creux = pocheCreuse(e);
  if (!veutUnePoche(e)) return null;
  for (const r of [6.4, 5.7, 5, 4.2]) {
    const choix: { valeur: Arene; poids: number }[] = [];
    for (const i of CASES) {
      const u = CU[i]!, v = CV[i]!, d = t.ouvert[i]!;
      if (Math.abs(u) > 14.6 - r || v < r + 0.5 || v > 53.5 - r || d < 1.6 || d > r - 1.6 || (e.fosse && distanceFosse(e.fosse, u, v) < r + 1)) continue;
      let pris = 0;
      for (let dv = -5; dv <= 5; dv++) for (let du = -5; du <= 5; du++) { if ((du + dv) & 1 || Math.hypot(du, dv) > r - 0.8) continue; const q = indiceUV(u + du, v + dv); if (q >= 0 && t.a(q, RESERVE | ARENE)) pris++; }
      // Un lac, un gouffre se voient de la salle, sur un long côté ; une ruine, une cour ont besoin de toute leur place
      if (pris <= (creux ? 11 : 6)) choix.push({ valeur: { u, v, r }, poids: creux ? (1 + pris) ** 2 : (7 - pris) * d });
    }
    const p = alea.pondere(choix);
    if (!p) continue;
    const pave = distanceRect(autourDe(p.u, p.v, Math.round(r * 1.25), Math.round(r * 1.25)));
    t.ouvrir(carree ? pave : (u, v) => Math.hypot(u - p.u, (v - p.v) / 1.08) - r * (1 + 0.14 * e.bruit(u - p.v, v + p.u, 5)), 0);
    return p;
  }
  return null;
}

export function composerCaverne(e: Ebauche): void {
  const { t, alea, ctx, cat, sols, style } = e, role = ctx.role, carre = ctx.biome.style === 'catacombes';
  choisirArenes(e);
  prevoirRiviere(e);
  const c = e.centre, voulues = e.arenes.slice(), autre = role === 'entree-donjon' ? voulues[1]! : null, salles: Rect[] = [];
  let poche: Arene | null = null;
  if (carre) {
    e.arenes = [];
    const n = role === 'village' || role === 'remarquable' ? 11 : 9;
    for (const a of voulues) { const r = a === c ? autourDe(c.u, c.v, n + alea.entier(0, 1), n + alea.entier(-1, 1)) : autourDe(a.u, a.v, alea.entier(6, 7), alea.entier(5, 6)); salles.push(r); const s = ouvrirRect(e, r); if (a === c) e.centre = s; }
    // Une chapelle de côté
    if (!autre && role !== 'remarquable') { const s = e.centre.u > 0 ? -1 : 1, r = autourDe(s * 9.4, e.centre.v + alea.entier(-2, 2), 5, 5); salles.push(r); ouvrirRect(e, r); rue(e, centreRect(r), [e.centre.u, e.centre.v], 1.3, false); }
    for (const a of e.arenes) if (a !== e.centre) rueAvecPont(e, [a.u, a.v], [e.centre.u, e.centre.v], 1.7);
    for (const s of ctx.sorties) { const but = s.bord === 'N' || s.bord === 'S' ? e.arenes.find(a => a !== e.centre && !autre && Math.abs(a.v - (s.bord === 'N' ? 10 : 44)) < 5) ?? e.centre : e.centre; rueAvecPont(e, pointSortie(s, 1), [but.u, but.v], style.chemin); }
    poche = ouvrirPoche(e, true);
  } else {
    const relier = (a: Point, b: Point, w: number): void => {
      const pont = franchir(e, a, b), pts: Point[] = pont.length ? [a, pont[0]!, pont[1]!, b] : [a, [(a[0] + b[0]) / 2 + alea.entier(-3, 3), (a[1] + b[1]) / 2 + alea.entier(-2, 2)], b], tr = courbe(pts, x => w * (0.9 + 0.25 * Math.sin(x * 7 + a[0]) ** 2));
      e.traces.push(tr); t.ouvrir((u, v) => distanceTrace(tr, u, v), CHEMIN);
    };
    for (const a of voulues) if (a !== c) relier([a.u, a.v], [c.u, c.v], style.chemin);
    for (const s of ctx.sorties) { const but = voulues.find(a => a !== c && !autre && Math.abs(a.v - (s.bord === 'N' ? 10 : s.bord === 'S' ? 44 : -99)) < 5) ?? c; relier(pointSortie(s, -1), pointSortie(s, 4), style.chemin); relier(pointSortie(s, 4), [but.u, but.v], style.chemin); }
    // Des niches de côté, où dorment les tonneaux
    for (const s of [-1, 1]) if (alea.chance(0.75)) { const a = { u: s * 9.6, v: c.v + alea.entier(-9, 9), r: 3.6 }; e.arenes.push(a); relier([a.u, a.v], [c.u, c.v], 1.5); }
    for (const a of e.arenes) t.ouvrir((u, v) => Math.hypot(u - a.u, (v - a.v) / 1.12) - (a.r + 0.8) * (1 + 0.16 * e.bruit(u + a.v, v - a.u, 5)), ARENE);
    poche = ouvrirPoche(e, false);
    // Des parois à grands pans : on ouvre par blocs de quatre cases
    for (const i of CASES) { const [u, v] = paveDe(i), q = indiceUV(u, v); if (q >= 0 && t.ouvert[i]! > 0 && t.ouvert[i]! < 1.1 && t.ouvert[q]! <= 0.2) { t.ouvert[i] = 0; } }
  }
  creuserFosse(e);
  for (const f of e.travaux) f();
  e.travaux = [];
  t.mesurerRecul();
  murer(e, { epais: 2.6 });
  if (autre) dresserPorte(e, e.arenes[1]!);
  if (role === 'remarquable') dresserMerveille(e, e.centre);
  garnirPoche(e, poche);
  if (role === 'village') { const p = { ...e.centre, r: e.centre.r * 0.9 }; amenagerPlace(e, p); equiperVillage(e, p); adosserLarge(e, cat.maison, 5); rangDEtals(e, 3, p); }
  else if (!carre) adosserLarge(e, cat.obstacles.find(m => m.genre === 'tonneau') ?? cat.masse, alea.entier(3, 5), { echelle: 1.7, places: false });
  for (const x of ['grotte', 'bosquet', 'plage']) e.traits.delete(x);
  appliquerTraitsSombres(e, salles);
  if (!carre) files(e, role === 'village' ? 1 : 3);
  if (carre) { adosser(e, 2, [cat.colonne, cat.tombe, ...cat.obstacles], 0.75); for (const r of salles) if (Math.min(r.l, r.h) >= 8 && role !== 'village') colonnade(e, r, 4, cat.colonne, 2); }
  else { adosser(e, 1, [...cat.empilables, ...cat.obstacles], 0.42); for (const a of e.arenes) if (a !== e.centre && a.r > 3 && !autre) cercle(e, { ...a, r: a.r * 0.75 }, 3, cat.roche); }
  if (role !== 'village') poserAbris(e, e.centre, alea.entier(...style.abris));
  t.peindre(sols.second, (u, v) => { const q = indiceUV(u, v); return q >= 0 ? -t.ouvert[q]! - 1.6 : 9; }, 1.4, 0.75);
}
/** Ce que la poche abrite, avant que les murs se garnissent. */
function garnirPoche(e: Ebauche, poche: Arene | null): void {
  const { t, traits: T } = e;
  if (pocheCreuse(e)) {
    const a = poche ? { ...poche, r: poche.r * 1.25 } : discLibre(e, 4.2, 1.5);
    if (a) {
      const lac = T.has('lac'), dedans = new Set(Array.from(CASES).filter(i => Math.hypot(CU[i]! - a.u, CV[i]! - a.v) <= a.r && t.libre(i) && !t.a(i, ARENE)));
      // Au bord d'un lac, une rive d'une case du côté de la clairière : on en fait le tour pour pêcher
      const du = e.centre.u - a.u, dv = e.centre.v - a.v, x = dv + du, y = dv - du, vers = [...(Math.abs(x) > Math.abs(y) * 0.4 ? [x > 0 ? 0 : 2] : []), ...(Math.abs(y) > Math.abs(x) * 0.4 ? [y > 0 ? 1 : 3] : [])];
      for (const i of dedans) if (!lac || vers.every(d => dedans.has(VOISINES[i * 4 + d]!))) t.t[i] = lac ? EAU : VIDE;
      e.pris.push(a);
    }
  }
  if (T.has('cour') && !(e.ctx.biome.style === 'fournil' && fermerCour(e))) eleverRuines(e, 1);
  if (T.has('ruines')) eleverRuines(e, 1);
}
/** Les autres traits qui ont un sens sous terre. */
function appliquerTraitsSombres(e: Ebauche, salles: readonly Rect[]): void {
  const { t, alea, cat, traits: T } = e;
  if (T.has('cimetiere')) for (const r of salles.slice(1)) for (let y = 1; y < r.h - 1; y += 2) for (let x = 1; x < r.l - 1; x += 2) { const i = indice(r.x + x, r.y + y); if (t.libre(i) && alea.chance(0.85)) t.poser(cat.tombe, i, { flou: 1, miroir: false }); }
  if (T.has('mur')) files(e, 2, [cat.mur]);
  if (T.has('etals')) rangDEtals(e, 4, e.centre);
  if (T.has('place') && e.ctx.role !== 'village' && e.ctx.role !== 'remarquable') amenagerPlace(e, { ...e.centre, r: e.centre.r * 0.8 });
  creuserMare(e);
}

/** Le fournil : une halle de briques, des fours au fond, des tapis roulants, des piliers. */
export function composerHalle(e: Ebauche): void {
  const { t, alea, ctx, cat, style } = e, role = ctx.role;
  choisirArenes(e);
  prevoirRiviere(e);
  const c = e.centre, autre = role === 'entree-donjon' ? e.arenes[1]! : null;
  e.arenes = [];
  const nef = autourDe(c.u * 0.5, c.v, 14, 13), salles: Rect[] = [nef];
  e.centre = ouvrirRect(e, nef);
  const s = alea.chance(0.5) ? 1 : -1;
  const cotes: Point[] = autre ? [[autre.u, autre.v], [-autre.u, 41]] : [[s * 6, 12], [-s * 6, 42]];
  // Un lac, un gouffre, une ruine ou une cour prennent la salle de côté que les sorties traversent le moins
  const passage = ([u]: Point, b: Bord): number => Math.min(20, ...ctx.sorties.filter(x => x.bord === b).map(x => Math.abs(x.centre - u)));
  const prise = !veutUnePoche(e) ? -1 : autre || passage(cotes[1]!, 'S') >= passage(cotes[0]!, 'N') ? 1 : 0;
  let poche: Arene | null = null;
  cotes.forEach(([u, v], k) => {
    // Un bassin ou un gouffre touche la nef sur toute sa largeur ; les autres salles s'y relient par un couloir
    const r = k === prise && pocheCreuse(e) ? autourDe(u * 0.83, v + (v < 27 ? 2 : -2), 8, 7) : autourDe(u, v, 8, 7), [cu, cv] = centreRect(r), d = Math.hypot(e.centre.u - cu, e.centre.v - cv);
    if (k !== prise) { salles.push(r); ouvrirRect(e, r); rueAvecPont(e, [cu, cv], [e.centre.u, e.centre.v], 2.4, false); return; }
    t.ouvrir(distanceRect(r), 0);
    poche = { u: cu, v: cv, r: 5.6 };
    rueAvecPont(e, [cu + (e.centre.u - cu) / d * 5.4, cv + (e.centre.v - cv) / d * 5.4], [e.centre.u, e.centre.v], 1.8, false);
  });
  for (const x of ctx.sorties) rueAvecPont(e, pointSortie(x, 1), [e.centre.u, e.centre.v], style.chemin);
  creuserFosse(e);
  for (const f of e.travaux) f();
  e.travaux = [];
  t.mesurerRecul();
  murer(e, { epais: 2.4 });
  if (autre) dresserPorte(e, e.arenes[1]!);
  if (role === 'remarquable') dresserMerveille(e, e.centre);
  garnirPoche(e, poche);
  if (role === 'village') { const p = { ...e.centre, r: e.centre.r * 0.75 }; amenagerPlace(e, p); equiperVillage(e, p); rangDEtals(e, 3, p); }
  // Les fours en rang contre les murs du fond
  adosserLarge(e, cat.maison, role === 'village' ? 5 : 7);
  // Les tapis roulants : des bandes droites qui traversent la halle
  for (let k = 0; k < (role === 'village' ? 1 : 2); k++) {
    const r = rectLibre(e, k % 2 ? [[1, 11], [1, 9], [1, 7]] : [[11, 1], [9, 1], [7, 1]], { souple: true, note: q => { const [u, v] = centreRect(q); return -Math.abs(Math.hypot(u - e.centre.u, v - e.centre.v) - 6); } });
    if (!r) continue;
    for (let j = 0; j < Math.max(r.l, r.h); j++) { const i = r.l > 1 ? indice(r.x + j, r.y) : indice(r.x, r.y + j); t.franche[i] = MATIERE_TAPIS; t.marquer(i, STRUCTURE); }
    // De quoi charger le tapis, au bout
    const bout = indice(r.x, r.y), q = bout >= 0 ? VOISINES[bout * 4 + (r.l > 1 ? 2 : 3)]! : -1;
    if (t.libre(q)) t.poser(tirer(alea, cat.empilables) ?? COMMUNS.sacs, q, { flou: 0 });
  }
  if (role !== 'village' && role !== 'remarquable') colonnade(e, nef, 5, cat.obstacles.find(m => m.genre === 'colonne') ?? COMMUNS.pilier, 2);
  appliquerTraitsSombres(e, salles);
  files(e, role === 'village' ? 1 : 2);
  adosser(e, 2, cat.empilables, 0.5);
  if (role !== 'village') for (const a of e.arenes) poserAbris(e, a, a === e.centre ? 3 : autre && a === e.arenes[1] ? 0 : 2, { modeles: cat.empilables });
}

// ---------------------------------------------------------------------------------------------------------------------
// Salles de donjon et intérieurs
// ---------------------------------------------------------------------------------------------------------------------

/** Une salle fermée : deux camps face à face le long d'une allée, des piliers en rangs, un trait qui la rend unique. */
export function composerSalle(e: Ebauche): void {
  const { t, alea, ctx, cat, sols, traits: T } = e, boss = ctx.role === 'boss';
  const forme = boss ? 0 : alea.entier(0, 3), n = boss ? 14 : 13, r = autourDe(0, 27, forme === 1 ? 15 : n, forme === 1 ? 11 : forme === 2 ? 15 : n);
  if (forme === 2) { r.l = 11; r.x += 2; }
  e.arenes = [];
  e.centre = ouvrirRect(e, r);
  // L'allée va de l'entrée (en bas) au fond : le long de y, ou de x
  const suivantY = forme === 1 ? false : forme === 2 ? true : alea.chance(0.5), mx = r.x + (r.l - 1) / 2, my = r.y + (r.h - 1) / 2;
  const seuil = suivantY ? { x: Math.floor(mx) - 1, y: r.y + r.h, l: 3, h: 2 } : { x: r.x + r.l, y: Math.floor(my) - 1, l: 2, h: 3 };
  t.ouvrir(distanceRect(seuil), CHEMIN);
  if (boss || alea.chance(0.5)) { const fond = suivantY ? { x: Math.floor(mx) - 2, y: r.y - 2, l: 5, h: 2 } : { x: r.x - 2, y: Math.floor(my) - 2, l: 2, h: 5 }; t.ouvrir(distanceRect(fond), ARENE); }
  t.mesurerRecul();
  // Une salle aux coins coupés, ou carrée
  const coupe = forme === 3 ? 3 : 0, coins = (i: number): boolean => { const dx = Math.min(xDe(i) - r.x, r.x + r.l - 1 - xDe(i)), dy = Math.min(yDe(i) - r.y, r.y + r.h - 1 - yDe(i)); return dansRect(r)(i) && dx + dy < coupe; };
  if (coupe) for (const i of CASES) if (coins(i)) { t.ouvert[i] = 1; t.marque[i]! &= ~ARENE; }
  if (coupe) t.mesurerRecul();
  murer(e, { epais: 2 });
  if (suivantY) entree(e, indice(seuil.x + 1, seuil.y + 1), indice(seuil.x + 1, seuil.y + 2)); else entree(e, indice(seuil.x + 1, seuil.y + 1), indice(seuil.x + 2, seuil.y + 1));
  const allee = (i: number): boolean => t.t[i] === SOL && (suivantY ? Math.abs(xDe(i) - Math.floor(mx)) <= 1 : Math.abs(yDe(i) - Math.floor(my)) <= 1);
  t.peindreCases(sols.chemin, allee, 1);
  t.peindreCases(sols.second, i => t.t[i] === SOL && !allee(i) && (Math.min(xDe(i) - r.x, yDe(i) - r.y, r.x + r.l - 1 - xDe(i), r.y + r.h - 1 - yDe(i)) < 1), 0.9);
  for (const i of CASES) if (allee(i)) t.marquer(i, STRUCTURE);
  // Le fond de scène : le trône ou l'autel du boss, entre deux feux
  const dos = suivantY ? indice(Math.floor(mx) + 1, r.y) : indice(r.x, Math.floor(my) + 1);
  if (boss && dos >= 0) {
    const i = suivantY ? indice(Math.floor(mx) + 1, r.y - 1) : indice(r.x - 1, Math.floor(my) + 1), k = suivantY ? [3, 1] : [1, 3];
    if (t.tient(i, k[0]!, Math.min(2, k[1]!), true)) t.poserLarge({ ...cat.remarquable, taille: [0.8, 0.8] }, i, Math.min(2, k[0]!), Math.min(2, k[1]!), { force: true, flou: 0, echelle: 0.85, miroir: !suivantY });
  }
  const feux = suivantY ? [[Math.floor(mx) - 3, r.y], [Math.floor(mx) + 3, r.y], [Math.floor(mx) - 3, r.y + r.h - 1], [Math.floor(mx) + 3, r.y + r.h - 1]] : [[r.x, Math.floor(my) - 3], [r.x, Math.floor(my) + 3], [r.x + r.l - 1, Math.floor(my) - 3], [r.x + r.l - 1, Math.floor(my) + 3]];
  for (const [x, y] of feux) t.poser(COMMUNS.torche, indice(x!, y!), { flou: 0 });
  // Le trait de la salle
  if (T.has('gouffre') || T.has('lac') || T.has('riviere-NS') || T.has('riviere-EO')) {
    const fond = T.has('gouffre') ? VIDE : EAU;
    for (const [dx, dy] of suivantY ? [[-4, 0], [4, 0]] : [[0, -4], [0, 4]]) for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) { const i = indice(Math.round(mx + dx! + x), Math.round(my + dy! + y)); if (i >= 0 && t.libre(i)) t.t[i] = fond; }
  }
  if (T.has('ruines')) { for (let k = 0; k < 7; k++) { const i = indice(r.x + alea.entier(1, r.l - 2), r.y + alea.entier(1, r.h - 2)); if (t.libre(i) && !t.a(i, STRUCTURE) && t.issues(i) === 4) t.poser(alea.chance(0.5) ? cat.colonne : cat.mur, i, { flou: 1, echelle: 0.55 + alea.suivant() * 0.4 }); } }
  if (T.has('mur')) for (const s of [-1, 1]) for (let k = -1; k <= 1; k++) { const i = suivantY ? indice(Math.round(mx + s * 4 + k), Math.round(my)) : indice(Math.round(mx), Math.round(my + s * 4 + k)); if (t.libre(i)) t.poser(cat.mur, i, { flou: 0, miroir: !suivantY }); }
  if (T.has('cimetiere')) for (const s of [-1, 1]) for (let k = -4; k <= 4; k += 2) { const i = suivantY ? indice(Math.round(mx + s * 4), Math.round(my + k)) : indice(Math.round(mx + k), Math.round(my + s * 4)); if (t.libre(i)) t.poser(cat.tombe, i, { flou: 0 }); }
  // Deux rangs de piliers de part et d'autre de l'allée
  const pilier = cat.obstacles.find(m => m.genre === 'colonne') ?? (cat.masse.genre === 'arbre' ? cat.masse : COMMUNS.colonne), long = suivantY ? r.h : r.l, pas = alea.entier(3, 4);
  if (!T.has('mur') && !T.has('cimetiere')) for (const s of [-1, 1]) for (let k = 2; k < long - 1; k += pas) { const i = suivantY ? indice(Math.floor(mx) + s * 3, r.y + k) : indice(r.x + k, Math.floor(my) + s * 3); if (t.libre(i) && !t.a(i, STRUCTURE)) t.poser(pilier, i, { flou: 0, echelle: Math.min(1, pilier.taille[1]) }); }
  adosser(e, 2, [...cat.empilables, ...cat.obstacles.filter(m => m.hauteur < 1.9)], boss ? 0.35 : 0.6);
  poserAbris(e, { ...e.centre, r: e.centre.r * 1.05 }, boss ? 3 : 4, { modeles: cat.obstacles.filter(m => m.hauteur <= 1.6) });
}

/** Par où l'on est entré : le seuil et le mur juste derrière. */
function entree(e: Ebauche, seuil: number, mur: number): void {
  if (seuil < 0 || mur < 0 || e.t.t[seuil] !== SOL) return;
  if (e.t.t[mur] === VIDE) { e.t.t[mur] = PLEIN; e.t.franche[mur] = e.sols.flancs; }
  if (e.t.t[mur] === PLEIN) e.scenes.porte = { i: mur, acces: seuil };
}

/** Une pièce : comptoir au fond, étagères le long des murs, établi, tapis. Large ou profonde, dans un sens ou dans l'autre. */
export function composerInterieur(e: Ebauche): void {
  const { t, cat, sols, ctx, alea } = e, l = alea.entier(8, 10), h = alea.entier(7, 9), retourne = alea.chance(0.5), r = retourne ? autourDe(0, 27, h, l) : autourDe(0, 27, l, h);
  // (a, b) : a le long du mur du fond, b vers la porte
  const en = (a: number, b: number): number => (retourne ? indice(r.x + b, r.y + a) : indice(r.x + a, r.y + b)), seuil = alea.entier(2, l - 3), cote = alea.chance(0.5);
  e.arenes = [];
  e.centre = ouvrirRect(e, r);
  t.ouvrir(distanceRect(retourne ? { x: r.x + h, y: r.y + seuil, l: 1, h: 2 } : { x: r.x + seuil, y: r.y + h, l: 2, h: 1 }), CHEMIN);
  t.mesurerRecul();
  murer(e, { epais: 1.6 });
  entree(e, en(seuil, h), en(seuil, h + 1));
  if (!ctx.biome.sols.base.includes('dalle')) for (const i of CASES) if (t.t[i] === SOL) t.franche[i] = MATIERE_PLANCHES;
  // Un tapis devant l'entrée : la matière des chemins du pays
  const tapis = new Set<number>(); for (let b = h - 4; b < h - 1; b++) for (let a = seuil - 1; a < seuil + 3; a++) tapis.add(en(a, b));
  for (const i of tapis) if (i >= 0 && t.t[i] === SOL) t.franche[i] = '';
  t.peindreCases(sols.chemin, i => tapis.has(i), 1);
  // Le comptoir part d'un mur ; le marchand se tient au bout
  const place = (a: number): number => (cote ? a : l - 1 - a);
  for (let k = 0; k < 4; k++) t.poser(k % 3 === 0 ? COMMUNS.caisse : cat.etal, en(place(1 + k), 2), { flou: 0, miroir: retourne, echelle: 0.8 });
  e.places.push({ genre: 'etal', i: en(place(5), 2) });
  adosser(e, 1, [...cat.caisses, ...cat.empilables], 0.75);
  const bout = place(l - 3); let etabli = -1;
  for (const [a, b] of [[bout, h - 3], [bout, h - 2], [place(1), h - 2]] as const) if (etabli < 0 && !t.a(en(a, b), CHEMIN) && t.poser(COMMUNS.etabli, en(a, b), { flou: 0 })) etabli = en(a, b);
  if (etabli >= 0) for (const i of [VOISINES[etabli * 4 + 3]!, VOISINES[etabli * 4 + 2]!, VOISINES[etabli * 4 + 1]!]) if (t.libre(i)) e.places.push({ genre: 'etabli', i });
  t.poser(cat.lampe.hauteur < 2 ? cat.lampe : COMMUNS.lanterne, en(place(0), h - 1), { flou: 0 });
}

/** Les fosses et leurs bords dans les lieux taillés : distance exportée pour les placements. */
export const versFosse = (e: Ebauche, u: number, v: number): number => (e.fosse ? distanceFosse(e.fosse, u, v) : 99);
export type { Bord };

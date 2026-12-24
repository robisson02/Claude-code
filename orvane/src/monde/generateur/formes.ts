// Les grandes formes du terrain : rivières, failles, lacs, rivages, parois, falaises et buttes.
import type { Bord } from '../../types/commun';
import { matiereDuPont } from './catalogue';
import { type Ebauche, type Fosse, auBord } from './ebauche';
import { CASES, CU, CV, UM, VM, TOUR, VOISINES, borne, indice, indiceProche, lisse, paveDe, xDe, yDe } from './geometrie';
import { ACCES, ARENE, CHEMIN, EAU, GUE, MASSE, PLEIN, PONT, RESERVE, SOL, SORTIE, STRUCTURE, VIDE } from './toile';
import type { Point } from './traces';

const GRAINE_BORD: Record<Bord, number> = { N: 31, E: 77, S: 113, O: 159 };

// ---------------------------------------------------------------------------------------------------------------------
// Rivières et failles : décidées avant les chemins, qui les franchissent par un pont ou un gué
// ---------------------------------------------------------------------------------------------------------------------

/** Décide le cours d'une rivière (ou d'une faille) d'un bord à l'autre, à côté de la clairière. */
export function planFosse(e: Ebauche, sens: 'NS' | 'EO', o: { demi: number; vide?: boolean; gue?: boolean; ecart?: number; pans?: boolean; cote?: number }): Fosse {
  const { alea, centre } = e, ns = sens === 'NS';
  const bouts = (ns ? ['N', 'S'] : ['O', 'E']) as [Bord, Bord];
  const a = bouts.map(b => {
    const s = e.ctx.sorties.find(x => x.bord === b);
    if (!s) return ns ? alea.entier(-9, 9) : alea.entier(14, 42);
    // Ni sur le chemin de la sortie, ni dans un coin de l'écran
    if (Math.abs(s.riviere - s.centre) >= (ns ? 5 : 8) && (ns || (s.riviere >= 10 && s.riviere <= 44))) return s.riviere;
    return ns ? s.centre + (s.centre > 0 ? -7 : 7) : s.centre + (s.centre > 27 ? -11 : 11);
  }) as [number, number];
  const c = ns ? centre.u : centre.v, s = ns ? centre.v : centre.u, debut = ns ? 0 : -UM, fin = ns ? VM : UM;
  // Elle passe du côté où elle a le moins à tourner, et laisse la clairière entière.
  const ecart = o.ecart ?? centre.r + o.demi + 1.4, limite = UM - 2.4 - o.demi;
  let cote = o.cote ?? ((a[0] + a[1]) / 2 >= c ? 1 : -1);
  if (ns && !o.cote && Math.abs(c + cote * ecart) > limite && Math.abs(c - cote * ecart) < Math.abs(c + cote * ecart)) cote = -cote;
  const milieu = ns ? borne(c + cote * ecart, -limite, limite) : borne(c + cote * ecart, 8, 46);
  const phase = alea.suivant() * 6.28, amp = o.pans ? 0 : ns ? 0.9 : 1.3, tm = borne((s - debut) / (fin - debut), 0.28, 0.72);
  const souple = (x: number): number => {
    const t = borne((x - debut) / (fin - debut), 0, 1);
    const base = t < tm ? a[0] + (milieu - a[0]) * lisse(0, tm * 0.9, t) : milieu + (a[1] - milieu) * lisse(tm + (1 - tm) * 0.1, 1, t);
    return base + Math.sin(x * 0.42 + phase) * amp;
  };
  let axe = souple;
  if (o.pans) {
    // Le même cours, en grands pans droits le long des axes de la grille : un canal, une gorge taillée
    const table: number[] = []; let w = Math.round(a[0]), pente = souple(debut + 6) >= a[0] ? 1 : -1, tenu = 0;
    for (let x = debut - 1; x <= fin + 1; x++) {
      table.push(w); w += pente; tenu++;
      if (tenu >= 5 && (w - souple(x + 3)) * pente > 1.5) { pente = -pente; tenu = 0; }
    }
    axe = x => { const k = borne(x - debut + 1, 0, table.length - 1.001), i = Math.floor(k); return table[i]! + (table[i + 1]! - table[i]!) * (k - i); };
  }
  return (e.fosse = { sens, axe, demi: o.demi, vide: !!o.vide, gue: !!o.gue, passages: [] });
}

export function distanceFosse(f: Fosse, u: number, v: number): number {
  const [s, w] = f.sens === 'NS' ? [v, u] : [u, v], pente = f.axe(s + 0.5) - f.axe(s - 0.5);
  return Math.abs(w - f.axe(s)) / Math.sqrt(1 + pente * pente) - f.demi;
}
export const coteFosse = (f: Fosse, p: Point): number => ((f.sens === 'NS' ? p[0] - f.axe(p[1]) : p[1] - f.axe(p[0])) >= 0 ? 1 : -1);

/** Écarte un point de la rivière, du côté voulu : un chemin longe la rive, il ne tombe pas à l'eau. */
export function surLaRive(e: Ebauche, p: Point, cote: number, marge: number): Point {
  const f = e.fosse;
  if (!f) return p;
  const ns = f.sens === 'NS', s = ns ? p[1] : p[0], w = ns ? p[0] : p[1], pente = f.axe(s + 0.5) - f.axe(s - 0.5), besoin = (f.demi + marge) * Math.sqrt(1 + pente * pente);
  if ((w - f.axe(s)) * cote >= besoin) return p;
  const q = f.axe(s) + cote * besoin;
  return ns ? [borne(q, -UM, UM), s] : [s, borne(q, 0, VM)];
}

/** Points de passage pour aller de a à b par-dessus la rivière : un pont droit (ou un gué), partagé si l'un est déjà tout près. */
export function franchir(e: Ebauche, a: Point, b: Point): Point[] {
  const f = e.fosse;
  if (!f || coteFosse(f, a) === coteFosse(f, b)) return [];
  const { t } = e, ca = coteFosse(f, a);
  const sensDe = (p: { avant: Point; apres: Point }): Point[] => (coteFosse(f, p.avant) === ca ? [p.avant, p.apres] : [p.apres, p.avant]);
  let p: Point = a, mieux = Infinity;
  for (let k = 0; k <= 40; k++) {
    const q: Point = [a[0] + (b[0] - a[0]) * k / 40, a[1] + (b[1] - a[1]) * k / 40], d = Math.abs(distanceFosse(f, q[0], q[1]) + f.demi);
    if (d < mieux) { mieux = d; p = q; }
  }
  const s = f.sens === 'NS' ? borne(p[1], 7, 47) : borne(p[0], -9, 9);
  p = f.sens === 'NS' ? [f.axe(s), s] : [s, f.axe(s)];
  const proche = f.passages.find(q => Math.hypot((q.avant[0] + q.apres[0]) / 2 - p[0], (q.avant[1] + q.apres[1]) / 2 - p[1]) < 13);
  if (proche) return sensDe(proche);
  // Le pont suit un axe de la grille (x : vers le bas à droite, y : vers le bas à gauche). On le jette là où l'eau est la moins large sans trop s'écarter du trajet,
  // un peu plus volontiers dans le sens où il penche : jamais dans la longueur de la rivière.
  const penche = (b[0] - a[0]) * (b[1] - a[1]) >= 0;
  const essayer = (ecart: number, suivantX: boolean) => {
    const w0 = f.sens === 'NS' ? borne(s + ecart, 7, 47) : borne(s + ecart, -9, 9), c = f.sens === 'NS' ? indiceProche(f.axe(w0), w0) : indiceProche(w0, f.axe(w0)), cx = xDe(c), cy = yDe(c);
    const en = (k: number, w: number): number => (suivantX ? indice(cx + k, cy + w) : indice(cx + w, cy + k));
    const mouille = (k: number): boolean => [0, 1].some(w => { const i = en(k, w); return i >= 0 && distanceFosse(f, CU[i]!, CV[i]!) < 0.35; });
    let k0 = 0, k1 = 0;
    while (k0 > -9 && mouille(k0 - 1)) k0--;
    while (k1 < 9 && mouille(k1 + 1)) k1++;
    const bout = (k: number): Point => { const x = suivantX ? cx + k : cx + 0.5, y = suivantX ? cy + 0.5 : cy + k; return [x - y, x + y - 14]; };
    // Les deux bouts tombent chacun sur sa rive, et bien dans la carte
    const bouts = [bout(k0 - 2), bout(k1 + 2)] as const, bon = coteFosse(f, bouts[0]) !== coteFosse(f, bouts[1]) && bouts.every(q => Math.abs(q[0]) < UM && q[1] > 1 && q[1] < VM - 1);
    return { en, bout, k0, k1, cout: k1 - k0 + Math.abs(ecart) * 0.45 + (suivantX === penche ? 0 : 1.2) + (bon ? 0 : 20) };
  };
  let choix = essayer(0, penche);
  for (let ecart = -8; ecart <= 8; ecart++) for (const suivantX of [true, false]) { const q = essayer(ecart, suivantX); if (q.cout < choix.cout) choix = q; }
  const { en, bout, k0, k1 } = choix;
  const tablier: number[] = [];
  for (let k = k0 - 1; k <= k1 + 1; k++) for (const w of [0, 1]) {
    const i = en(k, w);
    if (i < 0) continue;
    tablier.push(i);
    t.marquer(i, (f.gue ? GUE : PONT) | CHEMIN);
  }
  for (const k of [k0 - 2, k1 + 2]) { const [u, v] = bout(k); for (const i of CASES) if (Math.hypot(CU[i]! - u, CV[i]! - v) <= 2.1) t.marquer(i, ACCES | CHEMIN); }
  const passage = { avant: bout(k0 - 2), apres: bout(k1 + 2) };
  f.passages.push(passage);
  if (!f.gue) e.travaux.push(() => { for (const i of tablier) if (t.t[i] === SOL) t.franche[i] = matiereDuPont(e.ctx.biome.style); });
  return sensDe(passage);
}

/**
 * Creuse le lit ; les ponts, les gués et les sorties restent. Ce qui déborde d'un chemin est emporté : le long d'un pont, en langue, en îlot.
 * Là où un chemin joint les deux rives loin de tout pont, il devient un gué (ou des planches au-dessus d'une faille).
 */
export function creuserFosse(e: Ebauche): void {
  const f = e.fosse, { t } = e;
  if (!f) return;
  const fond = f.vide ? VIDE : EAU, creux = (i: number): number => distanceFosse(f, CU[i]!, CV[i]!), noyer = (i: number): void => { t.t[i] = fond; t.marque[i]! &= ~(CHEMIN | ACCES | ARENE); };
  const pont = Array.from(CASES).filter(i => t.a(i, PONT | GUE)), pres = new Set(pont);
  for (let tour = 0; tour < 2; tour++) for (const i of [...pres]) for (let k = i * 8; k < i * 8 + 8; k++) if (TOUR[k]! >= 0) pres.add(TOUR[k]!);
  let deborde: number[] = [];
  for (const i of CASES) {
    if (t.t[i] !== SOL || creux(i) > 0 || t.a(i, PONT | GUE | SORTIE)) continue;
    if (t.a(i, RESERVE) && !pres.has(i)) deborde.push(i); else noyer(i);
  }
  for (let use = true; use;) {
    use = false;
    deborde = deborde.filter(i => { if ([0, 1, 2, 3].filter(d => t.estSol(VOISINES[i * 4 + d]!)).length > 1) return true; noyer(i); use = true; return false; });
  }
  const vu = new Uint8Array(t.t.length);
  for (const i of CASES) {
    if (vu[i] || t.t[i] !== SOL) continue;
    const ile = [i]; vu[i] = 1;
    for (let k = 0; k < ile.length; k++) for (let j = ile[k]! * 4; j < ile[k]! * 4 + 4; j++) { const q = VOISINES[j]!; if (t.estSol(q) && !vu[q]) { vu[q] = 1; ile.push(q); } }
    if (ile.length < 9 && !ile.some(q => t.a(q, SORTIE | PONT | GUE))) ile.forEach(noyer);
  }
  for (const i of deborde) if (t.t[i] === SOL && creux(i) < -0.7) {
    t.marquer(i, f.vide ? PONT : GUE);
    if (f.vide) e.travaux.push(() => { if (t.t[i] === SOL) t.franche[i] = matiereDuPont(e.ctx.biome.style); });
  }
}

// ---------------------------------------------------------------------------------------------------------------------
// Lacs, mares, gouffres
// ---------------------------------------------------------------------------------------------------------------------

export interface Rond { u: number; v: number; r: number; aplat?: number; irregulier?: number }
/** Distance au bord d'une forme ronde irrégulière. */
export const distanceRond = (e: Ebauche, o: Rond) => (u: number, v: number): number => {
  const du = u - o.u, dv = (v - o.v) / (o.aplat ?? 1), d = Math.hypot(du, dv);
  return d - o.r * (1 + (o.irregulier ?? 0.16) * e.bruit(u + o.u * 7, v + o.v * 3, 5));
};
export function creuserRond(e: Ebauche, o: Rond, fond: 'eau' | 'vide', plage = 1.4): (u: number, v: number) => number {
  const { t } = e, d = distanceRond(e, o);
  for (const i of CASES) {
    const [u, v] = fond === 'vide' ? paveDe(i) : [CU[i]!, CV[i]!];
    if (d(u, v) <= 0 && t.t[i] === SOL && !t.dessus[i] && !t.a(i, RESERVE | STRUCTURE) && t.ouvert[i]! > 0.4) t.t[i] = fond === 'eau' ? EAU : VIDE;
  }
  if (fond === 'eau' && plage > 0) t.peindre(e.sols.second, (u, v) => d(u, v) - plage, 1.1, 0.85);
  e.pris.push({ u: o.u, v: o.v, r: o.r });
  return d;
}

/** L'eau dormante est plate : la surface prend le niveau le plus bas de ses rives. Un torrent garde ses chutes ; un lac ou la mer n'en ont pas. */
export function aplanirEaux(e: Ebauche): void {
  const { t } = e, eau = (i: number): boolean => t.t[i] === EAU || (t.franche[i] === e.sols.eau && t.t[i] !== VIDE);   // un décor les pieds dans l'eau en fait partie
  const nappes = (ecart: number): number[][] => {
    const vu = new Uint8Array(t.t.length), l: number[][] = [];
    for (const i of CASES) {
      if (!eau(i) || vu[i]) continue;
      const nappe = [i]; vu[i] = 1;
      for (let k = 0; k < nappe.length; k++) for (let d = 0; d < 4; d++) {
        const q = VOISINES[nappe[k]! * 4 + d]!;
        if (q >= 0 && eau(q) && !vu[q] && Math.abs(t.relief[q]! - t.relief[nappe[k]!]!) < ecart) { vu[q] = 1; nappe.push(q); }
      }
      l.push(nappe);
    }
    return l;
  };
  const aplanir = (nappe: readonly number[]): void => { const bas = Math.min(...nappe.map(q => t.relief[q]!)); for (const q of nappe) t.relief[q] = bas; };
  nappes(2).forEach(aplanir);
  for (const n of nappes(9)) if (n.length > GRANDE_EAU) aplanir(n);
}
/** En cases : au-delà, une étendue d'eau est un lac ou la mer. */
const GRANDE_EAU = 90;

/** Un filet d'eau peu profond : les chemins le passent à gué, les clairières le repoussent. */
export function ruisseau(e: Ebauche, distance: (u: number, v: number) => number): void {
  const { t } = e;
  for (const i of CASES) {
    if (t.t[i] !== SOL || t.dessus[i] || t.a(i, STRUCTURE | PONT) || distance(CU[i]!, CV[i]!) > 0) continue;
    if (t.a(i, RESERVE)) { if (!t.a(i, ACCES) || t.a(i, CHEMIN)) t.marquer(i, GUE); } else if (t.ouvert[i]! > 0.3) t.t[i] = EAU;
  }
}

// ---------------------------------------------------------------------------------------------------------------------
// Bords : mer, vide, paroi
// ---------------------------------------------------------------------------------------------------------------------

/** Distance d'un point au bord donné du rectangle. */
export const depuisBord = (b: Bord, u: number, v: number): number => (b === 'N' ? v : b === 'S' ? VM - v : b === 'E' ? UM - u : UM + u);
export const leLong = (b: Bord, u: number, v: number): number => (b === 'N' || b === 'S' ? u : v);

/** Une bande de mer ou de vide le long d'un bord, au tracé irrégulier ; elle s'écarte des chemins. Renvoie la distance au rivage. */
export function rivage(e: Ebauche, b: Bord, fond: 'eau' | 'vide', largeur: number, o: { plage?: number; rude?: boolean; pousse?: (s: number) => number } = {}): (u: number, v: number) => number {
  const { bruit, t } = e, g = GRAINE_BORD[b];
  const large = (s: number): number => largeur + (o.pousse?.(s) ?? 0) + bruit(s + g, g, 9) * 2 + bruit(s, g + 5, 3.5) * (o.rude ? 1.2 : 0.6);
  const d = (u: number, v: number): number => depuisBord(b, u, v) - large(leLong(b, u, v));
  for (const i of CASES) {
    const [u, v] = fond === 'vide' ? paveDe(i) : [CU[i]!, CV[i]!];
    if (d(u, v) <= 0 && (t.t[i] === SOL || t.t[i] === PLEIN) && !t.dessus[i] && !t.a(i, RESERVE | STRUCTURE) && t.ouvert[i]! > 0.8) { t.t[i] = fond === 'eau' ? EAU : VIDE; t.franche[i] = ''; }
  }
  if (o.plage) t.peindre(e.sols.second, (u, v) => d(u, v) - o.plage!, 1.8, 1);
  return d;
}

/** Une paroi de roche le long d'un bord : haute au fond et sur les côtés, basse devant. */
export function paroi(e: Ebauche, b: Bord, largeur: number, o: { libre?: number } = {}): void {
  const { bruit, t } = e, g = GRAINE_BORD[b];
  for (const i of CASES) {
    const [u, v] = paveDe(i), s = leLong(b, u, v), prof = largeur + bruit(s + g, g, 7) * 2.2 + bruit(s, g, 3) * 0.6 - depuisBord(b, u, v);
    if (prof <= 0 || t.t[i] !== SOL || t.dessus[i] || t.a(i, RESERVE | STRUCTURE) || t.ouvert[i]! < (o.libre ?? 0.7)) continue;
    const haut = Math.min(3, 1 + Math.floor(prof / 1.9) + (b === 'N' ? 1 : 0));
    massif(e, i, b === 'S' ? 1 : t.hautMax(i) < 1.2 ? Math.min(haut, 1) : haut);
  }
}
/** Une case de roche pleine, surélevée. */
export function massif(e: Ebauche, i: number, relief: number, matiere = e.sols.flancs): void {
  e.t.t[i] = PLEIN; e.t.franche[i] = matiere; e.t.relief[i] = Math.min(3, Math.max(relief, e.t.relief[i]! + 1)); e.t.marquer(i, MASSE);
}

// ---------------------------------------------------------------------------------------------------------------------
// Falaises et buttes : une marche d'un palier se franchit, deux arrêtent
// ---------------------------------------------------------------------------------------------------------------------

/** Ligne de crête en grands pans droits, le long des axes de la grille : v en fonction de u, pente toujours de ±1. */
export function ligneBrisee(e: Ebauche, vMoyen: number, ampleur: number): (u: number) => number {
  const { alea } = e, table = new Int16Array(2 * UM + 5);
  let v = Math.round(vMoyen + alea.entier(-1, 1)), pente = alea.chance(0.5) ? 1 : -1, reste = alea.entier(2, 5);
  for (let k = 0; k < table.length; k++) {
    table[k] = v;
    v += pente;
    if (--reste <= 0 || Math.abs(v - vMoyen) > ampleur) {
      if (Math.sign(v - vMoyen) === pente || alea.chance(0.7)) pente = -pente;
      reste = alea.entier(2, 5);
    }
  }
  return u => table[borne(Math.round(u) + UM + 2, 0, table.length - 1)]!;
}

/** Une falaise en travers de la carte : au-dessus de la ligne, le sol monte de `h` paliers. Les chemins la passent par des marches. */
export function falaise(e: Ebauche, ligne: (u: number) => number, h: number): void {
  const { t } = e, crete = 2 * (h - 1);
  for (const i of CASES) {
    const s = ligne(CU[i]!) - CV[i]!;
    if (s <= 0) continue;
    if (t.a(i, RESERVE) || (t.a(i, ARENE) && t.t[i] === SOL)) { t.relief[i] = Math.min(3, t.relief[i]! + Math.min(h, Math.floor((s - 1) / 2) + 1)); continue; }
    t.relief[i] = Math.min(3, t.relief[i]! + h);
    if (s <= crete && t.t[i] === SOL && !t.dessus[i] && !t.a(i, STRUCTURE)) { t.t[i] = PLEIN; t.franche[i] = e.sols.flancs; }
  }
}

/** Une butte en gradins d'un palier, que l'on gravit de partout. `pans` : contours droits (roche) ou ronds (terre, sable). */
export function butte(e: Ebauche, u: number, v: number, rayons: readonly number[], pans: boolean, aplat = 1): void {
  const { t } = e;
  for (const i of CASES) {
    if (t.t[i] === EAU) continue;
    const [pu, pv] = paveDe(i), du = pu - u, dv = (pv - v) / aplat, dx = Math.abs(du + dv) / 2, dy = Math.abs(dv - du) / 2;
    const d = pans ? Math.max(dx, dy, (dx + dy) * 0.68) * 1.3 : Math.hypot(du, dv) * (1 + 0.14 * e.bruit(pu, pv, 6));
    for (const r of rayons) if (d <= r && t.relief[i]! < 3) t.relief[i]!++;
  }
}

/** Une avancée de planches dans l'eau, à partir du rivage. Renvoie ses cases, de la terre vers le large. */
export function ponton(e: Ebauche, depuis: number, dir: readonly [number, number], longueur: number): number[] {
  const { t } = e, [dx, dy] = dir, x0 = xDe(depuis), y0 = yDe(depuis), cases: number[] = [];
  for (let k = 0; k < longueur; k++) for (const w of [0, 1]) {
    const i = indice(x0 + dx * k + (dy ? w : 0), y0 + dy * k + (dx ? w : 0));
    if (i < 0 || t.dessus[i] || (t.t[i] !== EAU && t.t[i] !== SOL)) continue;
    t.t[i] = SOL; t.franche[i] = matiereDuPont(e.ctx.biome.style); t.marquer(i, PONT);
    cases.push(i);
  }
  return cases;
}

/** Cherche où planter un ponton de deux cases de large : une berge bien en vue, d'où l'on avance d'au moins `n` cases sur l'eau. */
export function amarrage(e: Ebauche, n: number, pres?: { u: number; v: number }): { i: number; dir: [number, number]; longueur: number } | null {
  const { t, alea } = e, choix: { valeur: { i: number; dir: [number, number]; longueur: number }; poids: number }[] = [];
  const DIRS: [number, number][] = [[1, 0], [0, 1], [-1, 0], [0, -1]];
  for (const i of CASES) {
    if (t.t[i] !== SOL || t.dessus[i] || auBord(i) < 3 || t.a(i, SORTIE | CHEMIN)) continue;
    const x = xDe(i), y = yDe(i);
    DIRS.forEach(([dx, dy]) => {
      const cote = indice(x + (dy ? 1 : 0), y + (dx ? 1 : 0)), eau = (k: number, w: number): boolean => { const q = indice(x + dx * k + (dy ? w : 0), y + dy * k + (dx ? w : 0)); return q >= 0 && t.t[q] === EAU && !t.dessus[q] && auBord(q) >= 1.5; };
      if (cote < 0 || t.t[cote] !== SOL || t.dessus[cote]) return;
      let k = 0;
      while (k < 7 && eau(k + 1, 0) && eau(k + 1, 1)) k++;
      if (k >= n) choix.push({ valeur: { i, dir: [dx, dy], longueur: Math.min(k, 6) }, poids: k / Math.pow(1 + (pres ? Math.hypot(CU[i]! - pres.u, CV[i]! - pres.v) * 0.2 : 0), 3) });
    });
  }
  return alea.pondere(choix) ?? null;
}

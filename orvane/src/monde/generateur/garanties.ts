// Ce que toute carte doit tenir, vérifié sur la carte finie : on peut aller partout, rien ne bouche rien, on peut se battre.
import type { CarteJouable } from '../../types/api';
import type { Case } from '../../types/commun';
import { CASES, CU, CV, DANS, N, TOUR, VOISINES, caseDe, distance, indice } from './geometrie';

/** Ce que la carte devait contenir. */
export interface Attendu { sorties: number; pnj: number; passages: number; groupes: number; departs: number }

export const ABRIS_MIN = 3;
const CAMP_MIN = 6, ECART_MIN = 5, ECART_MAX = 9;
const VIDE = 0, SOL = 1, PLEIN = 2, EAU = 3;
const CODE = { vide: VIDE, sol: SOL, plein: PLEIN, eau: EAU } as const;
const FILE = new Int16Array(N);

function inonder(de: number, marche: Uint8Array, vu: Uint8Array): number {
  vu.fill(0);
  if (de < 0 || !marche[de]) return 0;
  let tete = 0, queue = 0;
  FILE[queue++] = de; vu[de] = 1;
  while (tete < queue) {
    const i = FILE[tete++]!;
    for (let k = i * 4; k < i * 4 + 4; k++) { const q = VOISINES[k]!; if (q >= 0 && marche[q] && !vu[q]) { vu[q] = 1; FILE[queue++] = q; } }
  }
  return queue;
}
const nom = (i: number): string => (i < 0 ? 'hors carte' : `(${caseDe(i).join(', ')})`);

/** Obstacles qui coupent la vue autour d'un point : décors bloquants et pans de mur, chacun compté une fois. */
export function compterAbris(c: CarteJouable, u: number, v: number, rayon = 10): number {
  const vus = new Uint8Array(N); let n = 0;
  for (const d of c.decors) {
    if (!d.bloquant) continue;
    const [ex, ey] = d.emprise ?? [1, 1]; let pres = false;
    for (let a = 0; a < ex; a++) for (let b = 0; b < ey; b++) { const q = indice(d.case[0] - a, d.case[1] - b); if (q < 0) continue; vus[q] = 1; if (Math.hypot(CU[q]! - u, CV[q]! - v) <= rayon) pres = true; }
    if (pres) n++;
  }
  for (const i of CASES) {
    if (vus[i] || c.terrain[(i / 42) | 0]![i % 42] !== 'plein') continue;
    const bloc = [i]; let pres = false; vus[i] = 1;
    for (let k = 0; k < bloc.length; k++) {
      if (Math.hypot(CU[bloc[k]!]! - u, CV[bloc[k]!]! - v) <= rayon) pres = true;
      for (let j = bloc[k]! * 4; j < bloc[k]! * 4 + 4; j++) { const q = VOISINES[j]!; if (q >= 0 && !vus[q] && c.terrain[(q / 42) | 0]![q % 42] === 'plein') { vus[q] = 1; bloc.push(q); } }
    }
    if (pres) n++;
  }
  return n;
}

/** Les défauts d'une carte, en clair ; liste vide si elle tient toutes ses promesses. */
export function verifierCarte(c: CarteJouable, attendu?: Attendu): string[] {
  const d: string[] = [], T = new Uint8Array(N), marche = new Uint8Array(N), vu = new Uint8Array(N);
  if (c.terrain.length !== 42 || c.terrain.some(l => l.length !== 42)) return ['grille de mauvaise taille'];
  for (let i = 0; i < N; i++) {
    const t = CODE[c.terrain[(i / 42) | 0]![i % 42]!];
    if (!DANS[i]) { if (t !== VIDE) d.push(`terrain hors de l'écran en (${i % 42}, ${(i / 42) | 0})`); continue; }
    T[i] = t; marche[i] = t === SOL ? 1 : 0;
  }
  const en = (q: Case): number => indice(q[0], q[1]), relief = (i: number): number => c.relief[(i / 42) | 0]![i % 42]!;

  // Le sol d'un seul tenant, sans marche trop haute
  const total = CASES.reduce((s, i) => s + marche[i]!, 0), origine = CASES.find(i => marche[i] === 1) ?? -1;
  if (total < (c.role === 'interieur' || c.role === 'ile' ? 36 : 60)) d.push(`trop peu de sol (${total} cases)`);
  if (inonder(origine, marche, vu) !== total) d.push('du sol inaccessible');
  for (const i of CASES) if (marche[i]) for (const k of [0, 1]) { const q = VOISINES[i * 4 + k]!; if (q >= 0 && marche[q] && Math.abs(relief(i) - relief(q)) > 1) { d.push(`marche trop haute en ${nom(i)}`); break; } }

  // Les décors tiennent sur la carte
  const couvert = new Uint8Array(N);
  for (const p of c.decors) {
    const [ex, ey] = p.emprise ?? [1, 1];
    for (let a = 0; a < ex; a++) for (let b = 0; b < ey; b++) {
      const q = indice(p.case[0] - a, p.case[1] - b);
      if (q < 0 || T[q] === VIDE) d.push(`décor ${p.id} dans le vide`);
      else if (p.bloquant && T[q] !== PLEIN) d.push(`décor bloquant ${p.id} sur une case où l'on marche ${nom(q)}`);
      else if (p.bloquant) { if (couvert[q]) d.push(`deux décors sur ${nom(q)}`); couvert[q] = 1; }
    }
  }

  // Ce qu'on pose ne bouche rien : on retire ces cases, tout doit rester relié
  const poses: [string, number][] = [...c.pnj.map(p => [`PNJ ${p.id}`, en(p.case)] as [string, number]), ...c.recoltes.map(r => [`récolte ${r.uid}`, en(r.case)] as [string, number])];
  const places = new Set<number>();
  for (const [n, i] of poses) {
    if (i < 0 || T[i] !== SOL) { d.push(`${n} n'est pas sur du sol`); continue; }
    if (places.has(i)) d.push(`${n} sur une place déjà prise`);
    places.add(i);
  }
  for (const i of places) marche[i] = 0;
  const reste = CASES.reduce((s, i) => s + marche[i]!, 0), sortie = c.sorties[0] ? c.sorties[0].cases.map(en).find(i => i >= 0 && marche[i]) ?? -1 : -1;
  const accueil = sortie >= 0 ? sortie : en(c.depart);
  if (inonder(accueil, marche, vu) !== reste) d.push('un PNJ ou une récolte bouche un passage');
  const atteint = (i: number): boolean => i >= 0 && vu[i] === 1, pres = (i: number): boolean => i >= 0 && [0, 1, 2, 3].some(k => atteint(VOISINES[i * 4 + k]!));
  for (const [n, i] of poses) if (!pres(i)) d.push(`${n} hors d'atteinte`);
  for (const r of c.recoltes) if (r.eau) { const w = en(r.eau); if (w < 0 || (T[w] !== EAU && !(c.flot && c.matieres[r.eau[1]]![r.eau[0]] === c.flot)) || distance(w, en(r.case)) !== 1) d.push(`pêche ${r.uid} sans eau`); }
  for (const p of c.passages) {
    const i = en(p.case), a = en(p.acces);
    if (!atteint(a)) d.push(`passage ${p.passage.id} hors d'atteinte`);
    if (i < 0 || (i !== a && marche[i])) d.push(`passage ${p.passage.id} dessiné sur une case où l'on marche`);
    if (i >= 0 && a >= 0 && distance(i, a) > 3) d.push(`passage ${p.passage.id} loin de son accès`);
  }
  if (!atteint(en(c.depart))) d.push("case d'apparition hors d'atteinte");

  // Les sorties : libres, sans rien de bloquant tout contre
  for (const s of c.sorties) {
    if (s.cases.length < 2) d.push(`sortie ${s.bord} trop étroite`);
    for (const q of s.cases) {
      const i = en(q);
      if (!atteint(i)) { d.push(`sortie ${s.bord} bouchée en (${q.join(', ')})`); continue; }
      for (let k = i * 8; k < i * 8 + 8; k++) if (TOUR[k]! >= 0 && couvert[TOUR[k]!]) { d.push(`décor bloquant collé à la sortie ${s.bord}`); break; }
    }
  }

  // Les combats
  let abris = 0;
  c.departs.forEach((s, k) => {
    const a = s.artisans.map(en), m = s.monstres.map(en), tout = [...a, ...m];
    if (a.length < CAMP_MIN || m.length < CAMP_MIN) d.push(`départ ${k + 1} : camp trop petit`);
    if (tout.some(i => i < 0 || T[i] !== SOL)) d.push(`départ ${k + 1} : case hors du sol`);
    if (new Set(tout).size !== tout.length) d.push(`départ ${k + 1} : case en double`);
    let ecart = 99;
    for (const p of a) for (const q of m) ecart = Math.min(ecart, distance(p, q));
    if (ecart < ECART_MIN || ecart > ECART_MAX) d.push(`départ ${k + 1} : camps à ${ecart} cases`);
    abris = Math.max(abris, compterAbris(c, tout.reduce((x, i) => x + CU[i]!, 0) / tout.length, tout.reduce((x, i) => x + CV[i]!, 0) / tout.length));
  });
  for (const g of c.groupes) {
    const i = en(g.maison); let air = 0;
    if (!atteint(i)) { d.push(`maison de groupe ${g.uid} hors d'atteinte`); continue; }
    for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) if (atteint(en([g.maison[0] + a, g.maison[1] + b]))) air++;
    if (air < 12) d.push(`maison de groupe ${g.uid} trop à l'étroit`);
  }
  if (attendu) {
    if (c.sorties.length !== attendu.sorties) d.push(`${c.sorties.length} sorties sur ${attendu.sorties}`);
    if (c.pnj.length !== attendu.pnj) d.push(`${c.pnj.length} PNJ sur ${attendu.pnj}`);
    if (c.passages.length !== attendu.passages) d.push(`${c.passages.length} passages sur ${attendu.passages}`);
    if (c.groupes.length < Math.min(attendu.groupes, 2)) d.push(`${c.groupes.length} maisons de groupe sur ${attendu.groupes}`);
    if (c.departs.length < attendu.departs) d.push(`${c.departs.length} départs de combat sur ${attendu.departs}`);
    if (attendu.departs > 0 && abris < ABRIS_MIN) d.push(`${abris} abris près de la clairière`);
  }
  return d;
}

// Les plans faits main (CarteDef.plan, format dans docs/ARCHITECTURE.md §3) : on suit le dessin, et on complète ce qu'il ne dit pas.
//   .  sol    ~ ou espace  vide    =  eau    #  mur    a m  départs    < > ^ v  sorties    1 à 9  habitants    P  passages
//   Toute lettre de la légende : 'decor', '.decor' (qu'on traverse), ':matiere' (sol particulier), 'decor:matiere' (les deux).
import type { Bord, Case } from '../../types/commun';
import { COMMUNS, MATIERE_PLANCHES, type Modele, genreDecor } from './catalogue';
import type { Contexte } from './contexte';
import type { Ebauche } from './ebauche';
import { massif } from './formes';
import { CASES, CU, CV, TOUR, UM, VM, VOISINES, indice, xDe, yDe } from './geometrie';
import { ACCES, ARENE, EAU, PLEIN, PONT, SOL, SORTIE, STRUCTURE, VIDE } from './toile';

const BORD: Record<string, Bord> = { '<': 'O', '>': 'E', '^': 'N', v: 'S' };
export interface LuPlan {
  sorties: Partial<Record<Bord, number[]>>;
  departs: { a: number[]; m: number[] };
}
export const mesuresPlan = (plan: readonly string[]): { l: number; h: number } => ({ l: Math.max(1, ...plan.map(s => s.length)), h: Math.max(1, plan.length) });

/** Où poser le coin du plan dans la bande d'une carte, pour qu'il y tienne et soit centré. */
export function decalagePlan(plan: readonly string[]): { decalage: [number, number]; tient: boolean } {
  let u0 = 99, u1 = -99, v0 = 999, v1 = -999;
  plan.forEach((ligne, y) => [...ligne].forEach((c, x) => { if (c !== '~' && c !== ' ') { u0 = Math.min(u0, x - y); u1 = Math.max(u1, x - y); v0 = Math.min(v0, x + y); v1 = Math.max(v1, x + y); } }));
  if (u0 > u1) return { decalage: [0, 0], tient: false };
  // (dx, dy) déplace u de dx − dy et v de dx + dy − 14
  const du = Math.round(-(u0 + u1) / 2), voulu = Math.round(VM / 2 - (v0 + v1) / 2) + 14, dv = voulu + ((voulu + du) & 1);
  const decalage: [number, number] = [(dv + du) / 2, (dv - du) / 2];
  return { decalage, tient: u0 + du >= -UM && u1 + du <= UM && v0 + dv - 14 >= 0 && v1 + dv - 14 <= VM };
}

function modeleDe(e: Ebauche, id: string, traverse: boolean): Modele {
  const du = e.ctx.biome.decors.find(d => d.id === id), commun = Object.values(COMMUNS).find(m => m.id === id), bloquant = traverse ? false : du?.bloquant ?? commun?.bloquant ?? true;
  if (commun && !du) return { ...commun, bloquant };
  return { id, genre: genreDecor(id, bloquant), usage: du?.usage ?? 'obstacle', bloquant, hauteur: du?.hauteur ?? (bloquant ? 1.2 : 0.4), taille: du?.taille ?? [0.95, 1.05], densite: 1 };
}

/** Un dessin d'écran (une ligne par demi-rangée, une colonne par demi-colonne, une place sur deux) devient un plan de cases. */
export function planDepuisEcran(lignes: readonly string[]): string[] {
  const cases: [number, number, string][] = []; let x0 = 999, y0 = 999, x1 = -999, y1 = -999;
  const parite = ((): number => { let n = 0; lignes.forEach((s, v) => [...s].forEach((c, u) => { if (c !== ' ') n += (u + v) & 1 ? 1 : -1; })); return n > 0 ? 1 : 0; })();
  lignes.forEach((s, v) => [...s].forEach((c, u) => {
    if (((u + v) & 1) !== parite || c === ' ') return;
    const x = (v + u - parite) / 2, y = (v - u + parite) / 2;
    cases.push([x, y, c]); x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y);
  }));
  const plan = Array.from({ length: Math.max(0, y1 - y0 + 1) }, () => new Array<string>(Math.max(0, x1 - x0 + 1)).fill('~'));
  for (const [x, y, c] of cases) plan[y - y0]![x - x0] = c;
  return plan.map(l => l.join(''));
}

/** Pose le plan sur la toile. */
export function lirePlan(e: Ebauche, plan: readonly string[], legende: Record<string, string>): LuPlan {
  const { t, ctx } = e, [dx, dy] = ctx.decalage, lu: LuPlan = { sorties: {}, departs: { a: [], m: [] } };
  const chiffres: [number, number][] = [], passages: number[] = [], large = new Set<number>();
  for (const i of CASES) { t.t[i] = VIDE; t.relief[i] = 0; }
  const lettre = (x: number, y: number): string => plan[y]?.[x] ?? '~';
  plan.forEach((ligne, y) => [...ligne].forEach((c, x) => {
    const i = indice(x + dx, y + dy);
    if (i < 0 || c === '~' || c === ' ' || large.has(i)) return;
    t.t[i] = SOL;
    const regle = legende[c];
    if (regle !== undefined) {
      const k = regle.indexOf(':'), nom = k < 0 ? regle : regle.slice(0, k), sol = k < 0 ? '' : regle.slice(k + 1);
      if (sol) t.franche[i] = sol;
      if (!nom) return;
      const m = modeleDe(e, nom.replace(/^\./, ''), nom.startsWith('.'));
      // Un bloc de la même lettre : une seule grande chose (maison, porte, monument)
      const grand = m.bloquant && (['maison', 'porte', 'four'].includes(m.genre) || ['village', 'donjon', 'remarquable'].includes(m.usage));
      for (const n of grand ? [3, 2] : []) {
        let plein = true;
        for (let b = 0; plein && b < n; b++) for (let a = 0; a < n; a++) if (lettre(x + a, y + b) !== c || indice(x + a + dx, y + b + dy) < 0 || large.has(indice(x + a + dx, y + b + dy))) { plein = false; break; }
        if (!plein) continue;
        for (let b = 0; b < n; b++) for (let a = 0; a < n; a++) { const q = indice(x + a + dx, y + b + dy); large.add(q); t.t[q] = SOL; if (sol) t.franche[q] = sol; }
        t.poserLarge(m, indice(x + n - 1 + dx, y + n - 1 + dy), n, n, { flou: 0, miroir: false, echelle: 1, force: true });
        return;
      }
      t.poser(m, i, { force: true, flou: ['mur', 'haie', 'cloture', 'maison', 'etal', 'porte'].includes(m.genre) || m.usage !== 'obstacle' ? 0 : 4, ...(m.genre === 'mur' || m.genre === 'cloture' || m.genre === 'haie' ? { miroir: lettre(x - 1, y) !== c && lettre(x + 1, y) !== c && (lettre(x, y - 1) === c || lettre(x, y + 1) === c), echelle: 1 } : {}) });
      return;
    }
    if (c === '=') { t.t[i] = EAU; return; }
    if (c === '#') { t.t[i] = PLEIN; return; }
    if (c === 'a') { lu.departs.a.push(i); return; }
    if (c === 'm') { lu.departs.m.push(i); return; }
    if (c >= '1' && c <= '9') { chiffres.push([Number(c), i]); return; }
    if (c === 'P') { passages.push(i); return; }
    const bord = BORD[c];
    if (bord) { (lu.sorties[bord] ??= []).push(i); t.marquer(i, SORTIE | ACCES); }
  }));
  // Les murs montent au fond, restent bas devant : on voit la pièce
  for (const i of CASES) if (t.t[i] === PLEIN && !t.dessus[i]) { const fond = [0, 1].some(d => { const q = VOISINES[i * 4 + d]!; return q >= 0 && t.t[q] === SOL; }); massif(e, i, fond ? 2 : 1); }
  // Un ponton : du sol étroit entre deux eaux
  for (const i of CASES) if (t.t[i] === SOL && !t.franche[i] && !t.dessus[i]) { const v = [0, 1, 2, 3].map(d => { const q = VOISINES[i * 4 + d]!; return q < 0 ? VIDE : t.t[q]!; }); if ((v[0] === EAU && v[2] === EAU) || (v[1] === EAU && v[3] === EAU)) { t.franche[i] = MATIERE_PLANCHES; t.marquer(i, PONT); } }
  // Du sol que le dessin enferme derrière ses décors : on le voit, on n'y va pas
  const vus = new Uint8Array(t.t.length), morceaux: number[][] = [];
  for (const i of CASES) {
    if (vus[i] || !t.estSol(i)) continue;
    const m = [i]; vus[i] = 1;
    for (let k = 0; k < m.length; k++) for (let d = 0; d < 4; d++) { const q = VOISINES[m[k]! * 4 + d]!; if (q >= 0 && !vus[q] && t.estSol(q)) { vus[q] = 1; m.push(q); } }
    morceaux.push(m);
  }
  for (const m of morceaux.sort((a, b) => b.length - a.length).slice(1)) for (const i of m) t.t[i] = PLEIN;
  // L'endroit le plus dégagé sert de clairière
  let centre = CASES.find(i => t.estSol(i)) ?? CASES[0]!, air = -1;
  for (const i of CASES) {
    if (!t.estSol(i)) continue;
    let r = 0;
    while (r < 9 && [[r, 0], [-r, 0], [0, r], [0, -r], [r >> 1, r >> 1], [-(r >> 1), r >> 1], [r >> 1, -(r >> 1)], [-(r >> 1), -(r >> 1)]].every(([a, b]) => t.estSol(indice(xDe(i) + a!, yDe(i) + b!)))) r++;
    if (r > air) { air = r; centre = i; }
  }
  e.centre = { u: CU[centre]!, v: CV[centre]!, r: Math.max(3, air * 1.3) };
  e.arenes = [e.centre];
  t.ouvrir((u, v) => Math.hypot(u - e.centre.u, v - e.centre.v) - e.centre.r, ARENE);
  // Les bords que le plan ne montre pas : le bout de sol le plus proche de ce bord
  for (const s of ctx.sorties) {
    if (lu.sorties[s.bord]?.length) continue;
    // Un décor collé à la sortie la boucherait à l'œil : on préfère un bout de sol dégagé
    const colle = (i: number): boolean => TOUR.subarray(i * 8, i * 8 + 8).some(q => q >= 0 && t.pose(q)?.bloquant === true);
    const loin = (i: number): number => (s.bord === 'N' ? CV[i]! : s.bord === 'S' ? -CV[i]! : s.bord === 'E' ? -CU[i]! : CU[i]!) + (colle(i) ? 4 : 0);
    const sol = [...CASES].filter(i => t.estSol(i) && !t.a(i, SORTIE)).sort((a, b) => loin(a) - loin(b)), tete = sol[0];
    if (tete === undefined) continue;
    const cases = sol.filter(i => loin(i) <= loin(tete) + 1 && Math.abs(xDe(i) - xDe(tete)) + Math.abs(yDe(i) - yDe(tete)) <= 4).slice(0, 5);
    lu.sorties[s.bord] = cases;
    for (const i of cases) t.marquer(i, SORTIE | ACCES);
  }
  t.mesurerRecul();
  // Les chiffres et les « P » donnent leur case aux habitants et aux passages
  const enPlan = (i: number): Case => [xDe(i) - dx, yDe(i) - dy];
  e.ctx = {
    ...ctx,
    pnj: ctx.pnj.map((p, k) => { const c = chiffres.find(([n]) => n === k + 1); return c && !p.case ? { ...p, case: enPlan(c[1]) } : p; }),
    passages: ((): Contexte['passages'] => { const reste = passages.slice(); return ctx.passages.map(p => { if (p.case) return p; const i = reste.shift(); return i === undefined ? p : { ...p, case: enPlan(i) }; }); })()
  };
  for (const [, i] of chiffres) t.marquer(i, STRUCTURE);
  return lu;
}

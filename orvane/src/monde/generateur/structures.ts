// Les structures : ce que des mains ont bâti ou rangé. Maisons, étals, places, champs, murs, ruines, tombes, porte de donjon.
import { COMMUNS, type Modele, tirer } from './catalogue';
import { type Arene, type Ebauche, type Rect, casesRect, centreRect, occuper, rectLibre } from './ebauche';
import { CASES, COTE, CU, CV, TOUR, VOISINES, indice, indiceUV, paveDe, xDe, yDe } from './geometrie';
import { massif } from './formes';
import { ACCES, ARENE, PLEIN, RESERVE, SOL, STRUCTURE } from './toile';
import type { Trace } from './traces';

const proche = (u: number, v: number): number => { const a = Math.round(u), b = Math.round(v); return indiceUV(a, b + ((a + b) & 1)); };

// ---------------------------------------------------------------------------------------------------------------------
// Maisons
// ---------------------------------------------------------------------------------------------------------------------

/** Les deux cases devant la façade : au sud-ouest (+y), ou au sud-est (+x) si `miroir`. `i` est la case de devant. */
export const devantures = (i: number, miroir: boolean): [number, number] => {
  const x = xDe(i), y = yDe(i);
  return miroir ? [indice(x + 1, y), indice(x + 1, y - 1)] : [indice(x, y + 1), indice(x - 1, y + 1)];
};
export function poserMaison(e: Ebauche, i: number, miroir: boolean, m: Modele = e.cat.maison): boolean {
  const { t, alea } = e;
  if (!t.poserLarge(m, i, 2, 2, { miroir, flou: 0, echelle: m.taille[0] + (m.taille[1] - m.taille[0]) * alea.suivant() })) return false;
  const [a, b] = devantures(i, miroir), porte = alea.chance(0.5) && b >= 0 ? b : a;
  for (const q of [a, b]) if (q >= 0) t.marquer(q, STRUCTURE);
  if (porte >= 0) { t.marquer(porte, ACCES); e.places.push({ genre: 'maison', i: porte }); }
  return true;
}

/** Pose jusqu'à `n` maisons en rang, façade sur les chemins et les places : mur contre mur en ville, avec de l'air entre elles au village. Renvoie leur nombre. */
export function borderDeMaisons(e: Ebauche, n: number, o: { autour?: Arene; rayon?: number; modele?: Modele; recul?: number; air?: boolean } = {}): number {
  const { t, alea, bruit } = e, m = o.modele ?? e.cat.maison, rang = new Map<number, boolean>(), pas = o.air ? 3 : 2;
  const etals = o.air ? e.places.filter(p => p.genre === 'etal').map(p => p.i) : [];
  let faites = 0;
  while (faites < n) {
    let mieux = -1, sens = false, note = -Infinity;
    for (const i of CASES) {
      if (t.t[i] !== SOL || t.dessus[i] || m.hauteur > t.hautMax(i) + 0.55 || !t.tient(i, 2, 2) || t.tropSerre(i, 2, 2)) continue;
      const x = xDe(i), y = yDe(i);
      if ([i, indice(x - 1, y), indice(x, y - 1), indice(x - 1, y - 1)].some(q => t.a(q, ARENE | STRUCTURE))) continue;
      if (o.air && [...rang.keys()].some(q => Math.max(Math.abs(xDe(q) - x), Math.abs(yDe(q) - y)) < pas)) continue;
      // Vu de biais, ce qui est juste devant cache : ni étal devant la porte, ni maison devant une autre ou devant un étal.
      const devant = (q: number, portee: number) => { const p = xDe(q) + yDe(q) - x - y; return Math.abs(p) <= portee && Math.abs(xDe(q) - yDe(q) - x + y) <= 2; };
      const genes = o.air ? etals.filter(q => devant(q, 6)).length + [...rang.keys()].filter(q => devant(q, 5)).length : 0;
      for (const miroir of [false, true]) {
        const [a, b] = devantures(i, miroir);
        if (!t.estSol(a) || !t.estSol(b) || t.dessus[a] || t.dessus[b] || Math.max(t.ouvert[a]!, t.ouvert[b]!) > (o.recul ?? 1.3)) continue;
        const d = o.autour ? Math.hypot(CU[i]! - o.autour.u, CV[i]! - o.autour.v) - o.autour.r : 0;
        if (o.autour && d > (o.rayon ?? 7)) continue;
        // Mitoyenne de la voisine : une rue se bâtit en rang, avec une venelle de temps en temps.
        const voisines = miroir ? [indice(x, y - pas), indice(x, y + pas)] : [indice(x - pas, y), indice(x + pas, y)];
        const enRang = voisines.filter(q => q >= 0 && rang.get(q) === miroir).length;
        const s = -d * 0.5 + (enRang ? 2.4 : 0) + bruit(CU[i]!, CV[i]!, 4) * 1.6 + alea.suivant() * 1.2 - Math.max(t.ouvert[a]!, t.ouvert[b]!) * 0.8 - genes * 2.5;
        if (s > note) { note = s; mieux = i; sens = miroir; }
      }
    }
    if (mieux < 0 || !poserMaison(e, mieux, sens, m)) break;
    rang.set(mieux, sens); faites++;
  }
  return faites;
}

/** Caisses, tonneaux et sacs, par petits tas au pied des murs. */
export function deposer(e: Ebauche, n: number, modeles: readonly Modele[] = e.cat.caisses): void {
  const { t, alea } = e;
  for (let k = 0; k < n; k++) {
    const choix = [...CASES].filter(i => t.libre(i) && !t.a(i, ARENE) && t.issues(i) >= 2 && [0, 1, 2, 3].some(d => { const q = VOISINES[i * 4 + d]!; return q >= 0 && t.t[q] === PLEIN; }));
    const i = alea.choix(choix), m = tirer(alea, modeles);
    if (i === undefined || !m) return;
    t.poser(m, i, { flou: 3 });
    const j = VOISINES[i * 4 + alea.entier(0, 3)]!, m2 = tirer(alea, modeles);
    if (m2 && t.libre(j) && !t.a(j, ARENE) && t.issues(j) >= 3 && alea.chance(0.6)) t.poser(m2, j, { flou: 3 });
  }
}

// ---------------------------------------------------------------------------------------------------------------------
// Places et marchés
// ---------------------------------------------------------------------------------------------------------------------

/** Une place : sol clair, l'objet du pays au milieu, des lampes et des bancs autour. */
export function amenagerPlace(e: Ebauche, a: Arene, o: { objet?: Modele | null; lampes?: number } = {}): void {
  const { t, cat, bruit } = e;
  t.peindre(e.sols.chemin, (u, v) => Math.hypot(u - a.u, (v - a.v) / 1.06) - a.r * 0.86 + bruit(u, v, 3) * 0.5, 0.8, 1);
  const c = proche(a.u, a.v - 0.5), objet = o.objet === undefined ? cat.objetPlace : o.objet;
  if (objet && c >= 0) { t.dechemin(c); for (let k = c * 8; k < c * 8 + 8; k++) t.dechemin(TOUR[k]!); }
  if (objet && c >= 0) {
    if (t.poser(objet, c, { force: true, flou: 0 })) { t.marquer(c, STRUCTURE); e.pris.push({ u: a.u, v: a.v, r: 1.5 }); }
    for (const d of [0, 1]) { const q = VOISINES[c * 4 + d]!; if (q >= 0) e.places.push({ genre: 'place', i: q }); }
  }
  const n = o.lampes ?? 4, angles = [0.8, 2.35, 3.9, 5.5].slice(0, n);
  for (const w of angles) {
    const i = proche(a.u + Math.cos(w) * a.r * 0.66, a.v + Math.sin(w) * a.r * 0.66);
    if (i >= 0 && t.libre(i) && !t.a(i, STRUCTURE)) t.poser(cat.lampe, i, { flou: 0 });
  }
  for (const w of [1.55, 3.14, 0]) {
    const i = proche(a.u + Math.cos(w) * a.r * 0.5, a.v + Math.sin(w) * a.r * 0.5);
    if (i >= 0 && t.libre(i) && !t.a(i, STRUCTURE) && e.alea.chance(0.6)) { t.poser(COMMUNS.banc, i, { flou: 0 }); }
  }
}

/** Un rang d'étals ; le passage devant reste libre. Renvoie le nombre d'étals. */
export function rangDEtals(e: Ebauche, n: number, pres: Arene): number {
  const { t, alea, cat } = e, tailles: [number, number][] = [];
  for (let k = n; k >= 2; k--) { const l = 2 * k - 1; if (alea.chance(0.5)) tailles.push([l, 3], [3, l]); else tailles.push([3, l], [l, 3]); }
  const r = rectLibre(e, tailles, { souple: true, note: q => { const [u, v] = centreRect(q); return -Math.abs(Math.hypot(u - pres.u, v - pres.v) - pres.r * 0.78) - (v > pres.v ? 1.5 : 0); } });
  if (!r) return 0;
  const long = r.l > r.h;                                       // rang le long de x : on vend vers le sud-ouest
  let faits = 0;
  for (let k = 0; k < (long ? r.l : r.h); k += 2) {
    const i = long ? indice(r.x + k, r.y + 1) : indice(r.x + 1, r.y + k), devant = long ? indice(r.x + k, r.y + 2) : indice(r.x + 2, r.y + k);
    if (t.poser(cat.etal, i, { miroir: !long, flou: 0 })) { faits++; if (devant >= 0) e.places.push({ genre: 'etal', i: devant }); }
  }
  for (const i of casesRect(r)) t.marquer(i, STRUCTURE);
  for (let k = 0; k < Math.max(r.l, r.h); k++) t.marquer(long ? indice(r.x + k, r.y + 2) : indice(r.x + 2, r.y + k), ACCES);
  return faits;
}

/** Un établi et un Four banal au bord de la place, du côté du fond. */
export function equiperVillage(e: Ebauche, a: Arene): void {
  const { t, alea } = e, monument = (e.cat.objetPlace?.hauteur ?? 0) >= 1.6;
  const bord = (n: number, haut: boolean): number => {
    let mieux = -1, note = -Infinity;
    for (const i of CASES) {
      const d = Math.hypot(CU[i]! - a.u, CV[i]! - a.v), sud = VOISINES[i * 4 + 1]!, est = VOISINES[i * 4]!;
      if (!t.libre(i) || t.a(i, STRUCTURE) || d > a.r + 1.5 || d < a.r * 0.5 || !t.estSol(sud) || !t.estSol(est) || t.issues(i) < 3) continue;
      const s = (haut ? -CV[i]! : 0) * 0.35 - Math.abs(d - a.r * 0.9) + alea.suivant() * 2.5 - (e.pris.some(p => p.r === n && Math.hypot(p.u - CU[i]!, p.v - CV[i]!) < 5) ? 6 : 0)
        - (haut && monument && Math.abs(CU[i]! - 1 - a.u) < 3.2 ? 5 : 0);   // le four n'est jamais caché derrière le monument de la place
      if (s > note) { note = s; mieux = i; }
    }
    return mieux;
  };
  const four = bord(1.01, true);
  if (four >= 0 && e.ctx.passages.some(p => p.moyen === 'four-banal')) {
    const acces = VOISINES[four * 4 + 1]!;
    t.t[four] = PLEIN; t.marquer(four, STRUCTURE); t.marquer(acces, ACCES);
    e.scenes.four = { i: four, acces };
    e.pris.push({ u: CU[four]!, v: CV[four]!, r: 1.01 });
  }
  const etabli = bord(1.01, false);
  if (etabli >= 0 && t.poser(COMMUNS.etabli, etabli, { flou: 0, miroir: alea.chance(0.5) })) {
    const acces = VOISINES[etabli * 4 + 1]!;
    t.marquer(acces, ACCES); t.marquer(etabli, STRUCTURE);
    e.places.push({ genre: 'etabli', i: acces });
    e.pris.push({ u: CU[etabli]!, v: CV[etabli]!, r: 1.01 });
  }
}

// ---------------------------------------------------------------------------------------------------------------------
// Clôtures, champs, jardins, tombes, ruines
// ---------------------------------------------------------------------------------------------------------------------

/** Entoure un rectangle : chaque côté (NO, NE, SO, SE) a sa part de morceaux présents ; `portes` reste ouvert au milieu. */
export function cloturer(e: Ebauche, r: Rect, m: Modele, parts: { no?: number; ne?: number; so?: number; se?: number }, o: { portes?: number } = {}): void {
  const { t, alea } = e, trou = (k: number, n: number) => Math.abs(k - (n - 1) / 2) < (o.portes ?? 0) / 2;
  const cote = (n: number, en: (k: number) => number, part: number | undefined, miroir: boolean): void => {
    for (let k = 0; k < n; k++) { const i = en(k); if (part && i >= 0 && t.libre(i) && !trou(k, n) && alea.chance(part)) t.poser(m, i, { flou: 0, miroir }); }
  };
  cote(r.l, k => indice(r.x + k, r.y), parts.ne, false);
  cote(r.h, k => indice(r.x, r.y + k), parts.no, true);
  cote(r.l, k => indice(r.x + k, r.y + r.h - 1), parts.so, false);
  cote(r.h, k => indice(r.x + r.l - 1, r.y + k), parts.se, true);
}

/** Un damier de champs : chacun ses rangs, sa terre, son sens ; une haie basse sur les bords du fond. */
export function planterChamps(e: Ebauche, n: number, o: { bloquant?: Modele | null; terres?: readonly string[]; haies?: number } = {}): number {
  const { t, alea, cat, sols } = e, terres = o.terres ?? [sols.second, sols.tiers, sols.second], pousses = cat.pousses;
  let faits = 0;
  for (; faits < n; faits++) {
    const r = rectLibre(e, alea.chance(0.5) ? [[8, 6], [6, 8], [7, 5], [5, 7], [6, 5], [5, 5], [5, 4], [4, 5]] : [[6, 8], [8, 6], [5, 7], [7, 5], [5, 6], [5, 5], [4, 5], [5, 4]],
      { souple: false, note: q => { const [u, v] = centreRect(q); return 14 - Math.hypot(u - e.centre.u, v - e.centre.v) * 0.55 + (e.pris.some(p => Math.hypot(p.u - u, p.v - v) < 9) ? 3 : 0); } });
    if (!r) break;
    const long = faits % 2 === 0, terre = terres[faits % terres.length]!, pousse = pousses[faits % pousses.length]!;
    t.peindreCases(terre, i => { const x = xDe(i), y = yDe(i); return x >= r.x && x < r.x + r.l && y >= r.y && y < r.y + r.h; }, 1);
    for (let y = 1; y < r.h; y++) for (let x = 1; x < r.l; x++) {
      if ((long ? y : x) % 2 === 0) continue;
      const i = indice(r.x + x, r.y + y);
      if (o.bloquant && (long ? x : y) % 4 !== 2 && t.hautMax(i) >= o.bloquant.hauteur * 0.9 && t.libre(i)) t.poser(o.bloquant, i, { flou: 1 });
      else if (alea.chance(0.94)) t.poser(pousse, i, { flou: 2, echelle: 0.9 + alea.suivant() * 0.2 });
    }
    const haie = alea.chance(0.5) ? cat.haie : cat.cloture;
    if (alea.chance(o.haies ?? 0.75)) cloturer(e, r, haie, { ne: 0.9, no: 0.9 }, { portes: 1 });
    occuper(e, r);
  }
  return faits;
}

/** Un cimetière : des tombes en rangs, un mur bas au fond, l'entrée devant. */
export function creuserTombes(e: Ebauche): Rect | null {
  const { t, alea, cat, sols } = e, r = rectLibre(e, [[9, 7], [7, 9], [8, 6], [6, 8], [7, 6], [6, 6], [6, 5], [5, 5]], { note: noteCote(e) });
  if (!r) return null;
  t.peindreCases(sols.second, dansRect(r), 0.9);
  for (let y = 2; y < r.h; y += 2) for (let x = 2; x < r.l; x += 2) { const i = indice(r.x + x, r.y + y); if (alea.chance(0.88)) t.poser(cat.tombe, i, { flou: 2, miroir: r.l >= r.h ? false : true }); }
  cloturer(e, r, cat.mur, { ne: 1, no: 1, so: 0.35, se: 0.35 }, { portes: 2 });
  occuper(e, r);
  return r;
}

/** Un jardin : haies taillées, plates-bandes, une chose au milieu. */
export function dessinerJardin(e: Ebauche): Rect | null {
  const { t, alea, cat, sols } = e, r = rectLibre(e, [[9, 9], [8, 8], [9, 7], [7, 9], [7, 7], [6, 6], [5, 5]], { note: noteCote(e) });
  if (!r) return null;
  const mx = (r.l - 1) / 2, my = (r.h - 1) / 2, dedans = dansRect(r);
  t.peindreCases(sols.tiers, i => dedans(i) && Math.abs(xDe(i) - r.x - mx) > 0.6 && Math.abs(yDe(i) - r.y - my) > 0.6, 1);
  t.peindreCases(sols.chemin, i => dedans(i) && (Math.abs(xDe(i) - r.x - mx) <= 0.6 || Math.abs(yDe(i) - r.y - my) <= 0.6), 1);
  cloturer(e, r, cat.haie, { ne: 1, no: 1, so: 1, se: 1 }, { portes: 2 });
  for (let y = 1; y < r.h - 1; y++) for (let x = 1; x < r.l - 1; x++) {
    if (Math.abs(x - mx) <= 0.6 || Math.abs(y - my) <= 0.6 || (x + y) % 2) continue;
    t.poser(cat.pousses[(x < mx ? 0 : 1) % cat.pousses.length]!, indice(r.x + x, r.y + y), { flou: 2 });
  }
  if (r.l >= 7 && r.h >= 7) t.poser(alea.chance(0.5) ? cat.objetPlace : cat.arbre, indice(Math.round(r.x + mx), Math.round(r.y + my)), { flou: 0 });
  occuper(e, r);
  return r;
}

/** Des ruines : le plan d'une maison disparue, dalles, murs mangés, colonnes debout. */
export function eleverRuines(e: Ebauche, n: number): number {
  const { t, alea, cat, sols } = e;
  let faites = 0;
  for (; faites < n; faites++) {
    const r = rectLibre(e, faites ? [[5, 4], [4, 5], [4, 4]] : [[8, 6], [6, 8], [7, 5], [5, 7], [6, 5], [5, 5], [4, 4]], { note: q => { const [u, v] = centreRect(q); return 12 - Math.abs(Math.hypot(u - e.centre.u, v - e.centre.v) - e.centre.r - 3) - (v > 40 ? 3 : 0); } });
    if (!r) break;
    t.peindreCases(sols.second === sols.tiers ? sols.chemin : sols.tiers, i => dansRect(r)(i) && alea.chance(0.86), 1);
    cloturer(e, r, cat.mur, { ne: 0.82, no: 0.82, so: 0.3, se: 0.3 }, { portes: 1 });
    for (let y = 2; y < r.h - 1; y += 2) for (let x = 2; x < r.l - 1; x += 3) { const i = indice(r.x + x, r.y + y); if (alea.chance(0.6)) t.poser(cat.colonne, i, { flou: 0, echelle: 0.6 + alea.suivant() * 0.5 }); }
    occuper(e, r);
  }
  return faites;
}

/** Une cour fermée : murs au fond, une maison dans l'angle, le portail devant. */
export function fermerCour(e: Ebauche): Rect | null {
  const { t, alea, cat, sols } = e, r = rectLibre(e, [[9, 8], [8, 9], [8, 7], [7, 8], [7, 7], [6, 7], [7, 6], [6, 6], [6, 5], [5, 6], [5, 5]], { note: noteCote(e) });
  if (!r) return null;
  t.peindreCases(sols.second, dansRect(r), 0.9);
  const gauche = alea.chance(0.5), i = gauche ? indice(r.x + 2, r.y + 2) : indice(r.x + r.l - 2, r.y + 2);
  if (cat.maison.hauteur <= t.hautMax(i) + 1) poserMaison(e, i, false);
  cloturer(e, r, cat.mur, { ne: 1, no: 1 });
  cloturer(e, r, cat.cloture, { so: 1, se: 1 }, { portes: 2 });
  for (let k = 0; k < 3; k++) { const q = indice(r.x + alea.entier(1, r.l - 2), r.y + alea.entier(1, r.h - 2)); if (t.libre(q) && t.issues(q) === 4 && !t.a(q, STRUCTURE)) t.poser(tirer(alea, cat.caisses) ?? COMMUNS.caisse, q, { flou: 3 }); }
  occuper(e, r);
  return r;
}

/** Un long mur le long d'un axe, ouvert aux chemins, ébréché ici et là. */
export function tirerMur(e: Ebauche, m: Modele, o: { breches?: number; vers?: 'x' | 'y' } = {}): number {
  const { t, alea, centre } = e;
  const candidats: { valeur: { x: number; sens: 'x' | 'y' }; poids: number }[] = [];
  for (const sens of o.vers ? [o.vers] : (['x', 'y'] as const)) for (let c = 0; c < COTE; c++) {
    let n = 0, ecart = 0;
    for (let s = 0; s < COTE; s++) { const i = sens === 'x' ? indice(s, c) : indice(c, s); if (i >= 0 && t.libre(i) && !t.a(i, STRUCTURE | ARENE)) { n++; ecart += Math.hypot(CU[i]! - centre.u, CV[i]! - centre.v); } }
    if (n >= 7) candidats.push({ valeur: { x: c, sens }, poids: n * n / (1 + Math.abs(ecart / n - centre.r - 4)) });
  }
  const c = alea.pondere(candidats);
  if (!c) return 0;
  const cases: number[] = [];
  for (let s = 0; s < COTE; s++) { const i = c.sens === 'x' ? indice(s, c.x) : indice(c.x, s); if (i >= 0 && t.libre(i) && !t.a(i, STRUCTURE | ARENE)) cases.push(i); }
  const breches = new Set(Array.from({ length: o.breches ?? 1 }, () => alea.entier(2, Math.max(2, cases.length - 3))));
  let poses = 0;
  cases.forEach((i, k) => { if (!breches.has(k) && !breches.has(k - 1) && alea.chance(0.97) && t.poser(m, i, { flou: 0, miroir: c.sens === 'y' })) { t.marquer(i, STRUCTURE); poses++; } });
  return poses;
}

/** Un cercle de pierres levées (ou de colonnes, de piquets…). */
export function cercle(e: Ebauche, a: Arene, n: number, m: Modele, o: { depart?: number; echelle?: number } = {}): number {
  const { t } = e; let poses = 0;
  for (let k = 0; k < n; k++) {
    const w = (o.depart ?? 0.4) + k * Math.PI * 2 / n, i = proche(a.u + Math.cos(w) * a.r, a.v + Math.sin(w) * a.r);
    if (i >= 0 && t.libre(i) && !t.a(i, STRUCTURE) && t.poser(m, i, { flou: 1, ...(o.echelle ? { echelle: o.echelle } : {}) })) poses++;
  }
  return poses;
}

/** Une rangée d'arbres (ou de bornes) de chaque côté d'un chemin, à intervalles réguliers. */
export function border(e: Ebauche, tr: Trace, pas: number, ecart: number, m: Modele, o: { cotes?: readonly number[]; part?: number; grand?: boolean } = {}): number {
  const { t, alea } = e; let reste = pas * 0.5, poses = 0;
  for (let k = 0; k + 1 < tr.pts.length; k++) {
    const [au, av] = tr.pts[k]!, [bu, bv] = tr.pts[k + 1]!, l = Math.hypot(bu - au, bv - av) || 1, nu = -(bv - av) / l, nv = (bu - au) / l;
    for (reste -= l; reste <= 0; reste += pas) {
      const f = 1 + reste / l, u = au + (bu - au) * f, v = av + (bv - av) * f;
      for (const c of o.cotes ?? [-1, 1]) {
        const d = c * (tr.demi[k]! + ecart), i = proche(u + nu * d, v + nv * d);
        if (i < 0 || !t.libre(i) || t.a(i, STRUCTURE | ARENE) || !alea.chance(o.part ?? 1)) continue;
        if (m.hauteur * m.taille[0] > t.hautMax(i) + 1.6 || t.tropSerre(i)) continue;
        if (o.grand ? t.poserLarge(m, i, 2, 2, { flou: 1, echelle: 1.3 * m.taille[1] }) : t.poser(m, i, { flou: 1, echelle: m.taille[1] })) { t.marquer(i, STRUCTURE); poses++; }
      }
    }
  }
  return poses;
}

// ---------------------------------------------------------------------------------------------------------------------
// Les deux grandes mises en scène : la porte du donjon, la chose remarquable
// ---------------------------------------------------------------------------------------------------------------------

/** La porte du donjon, enchâssée dans un massif au fond de son esplanade. */
export function dresserPorte(e: Ebauche, a: Arene): void {
  const { t, alea, cat, bruit } = e;
  let mieux = -1, miroir = false, note = -Infinity;
  // Tout au fond si possible ; dans une salle étroite, un peu plus près
  for (const marge of [0, 3, 7]) for (const i of mieux < 0 ? CASES : []) {
    const d = CV[i]! - (a.v - a.r);
    if (Math.abs(CU[i]! - a.u) > a.r + marge || d > 2 + marge || d < -4 - marge) continue;
    const x = xDe(i), y = yDe(i);
    for (const m of [false, true]) {
      const cases = [i, indice(x - 1, y), indice(x, y - 1), indice(x - 1, y - 1)], dev = devantures(i, m);
      if (!t.tient(i, 2, 2, true) || cases.some(q => t.a(q, RESERVE)) || dev.some(q => q < 0 || t.t[q] !== SOL || t.dessus[q])) continue;
      const s = -Math.abs(CU[i]! - a.u) * 0.7 - Math.abs(d) * 0.6 + (m === a.u < 0 ? 0.8 : 0) + alea.suivant() * 0.5;
      if (s > note) { note = s; mieux = i; miroir = m; }
    }
  }
  if (mieux < 0 || !t.poserLarge(cat.porte, mieux, 2, 2, { miroir, flou: 0, echelle: 1, force: true, garde: true })) return;
  const [d1, d2] = devantures(mieux, miroir), pu = CU[mieux]!, pv = CV[mieux]!;
  for (const q of [d1, d2]) t.marquer(q, ACCES | STRUCTURE);
  e.scenes.porte = { i: mieux, acces: d1 };
  e.places.push({ genre: 'porte', i: miroir ? indice(xDe(mieux) + 2, yDe(mieux) + 1) : indice(xDe(mieux) + 1, yDe(mieux) + 2) });
  // Le massif : haut derrière la porte, il descend sur les côtés
  for (const i of CASES) {
    const [u, v] = paveDe(i), du = u - pu, dv = v - (pv - 3), d = Math.hypot(du * 0.8, dv * 1.05) + bruit(u, v, 3.5) * 1.3, devant = miroir ? xDe(i) > xDe(mieux) : yDe(i) > yDe(mieux);
    if (devant || d > 7.2 || t.t[i] !== SOL || t.dessus[i] || t.a(i, RESERVE | ARENE)) continue;
    massif(e, i, Math.min(3, Math.max(1, Math.round((8 - d) * 0.55))));
  }
  // Deux gardiens de pierre ou de feu, de part et d'autre
  const x = xDe(mieux), y = yDe(mieux);
  for (const q of miroir ? [indice(x + 1, y + 2), indice(x + 1, y - 3)] : [indice(x + 2, y + 1), indice(x - 3, y + 1)]) if (t.libre(q)) t.poser(cat.lampe.id === 'lanterne' ? COMMUNS.torche : cat.lampe, q, { flou: 0 });
  t.peindre(e.sols.chemin, (u, v) => Math.hypot(u - a.u, v - a.v) - a.r * 0.8 + bruit(u, v, 3) * 0.8, 1.2, 0.95);
}

/** La grande chose du pays, sur son socle, au fond de la clairière. Renvoie sa taille en cases. */
export function dresserMerveille(e: Ebauche, a: Arene, o: { socle?: boolean; couronne?: Modele | null } = {}): number {
  const { t, cat, bruit } = e, m = cat.remarquable, n = m.hauteur >= 2.8 ? 3 : 2;
  const i = proche(a.u, a.v - a.r * 0.12);
  if (i < 0) return 0;
  const x = xDe(i), y = yDe(i);
  for (let dy = 0; dy < n; dy++) for (let dx = 0; dx < n; dx++) { const q = indice(x - dx, y - dy); if (q >= 0) { if (t.dessus[q]) t.retirer(q); t.marque[q]! &= ~RESERVE; if (t.t[q] !== SOL) t.t[q] = SOL; } }
  if (!t.poserLarge(m, i, n, n, { flou: 0, miroir: false, echelle: 1, force: true })) return 0;
  const cu = CU[i]!, cv = CV[i]! - (n - 1);
  // Le chemin s'arrête au pied du socle : on en fait le tour
  for (const q of CASES) if (Math.max(Math.abs(xDe(q) - (x - (n - 1) / 2)), Math.abs(yDe(q) - (y - (n - 1) / 2))) <= n / 2 + 1.5) t.dechemin(q);
  if (o.socle !== false) for (const q of CASES) { const dx = Math.abs(xDe(q) - (x - (n - 1) / 2)), dy = Math.abs(yDe(q) - (y - (n - 1) / 2)); if (Math.max(dx, dy) <= n / 2 + 1 && t.relief[q]! < 3 && t.t[q] !== 0) { t.relief[q]!++; t.marquer(q, STRUCTURE); } }
  t.peindre(e.sols.chemin, (u, v) => Math.hypot(u - cu, v - cv) - (n + 3.2) + bruit(u, v, 3) * 0.6, 0.9, 1);
  if (o.couronne !== null) cercle(e, { u: cu, v: cv, r: n + 4.2 }, 6, o.couronne ?? cat.lampe, { depart: 0.52 });
  e.pris.push({ u: cu, v: cv, r: n + 2 });
  return n;
}

export const dansRect = (r: Rect) => (i: number): boolean => { const x = xDe(i), y = yDe(i); return x >= r.x && x < r.x + r.l && y >= r.y && y < r.y + r.h; };
/** Préfère les côtés de la carte, sans s'y coller, et le haut plutôt que le bas. */
export const noteCote = (e: Ebauche) => (r: Rect): number => { const [u, v] = centreRect(r); return Math.abs(u) * 0.25 - Math.abs(v - 24) * 0.12 - (e.pris.some(p => Math.hypot(p.u - u, p.v - v) < p.r + 4) ? 4 : 0); };

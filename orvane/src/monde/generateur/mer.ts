// Le large : une carte où tout est eau, et que l'on traverse en barque. Des écueils pour abris, des bouées de part et d'autre des sorties,
// un radeau pour ce qui se pose. Et, partout ailleurs, l'eau qu'on peut prendre en barque : celle d'un pays marin, ou le chenal d'une sortie vers le large.
import { COMMUNS, type Modele, tirer } from './catalogue';
import { type Ebauche, casesRect, centreRect, placeLibre, pointSortie, rectLibre } from './ebauche';
import { CASES, CU, CV, TOUR, VOISINES, distance, indice, xDe, yDe } from './geometrie';
import { ARENE, BORDURE, CHEMIN, EAU, MER, SOL, SORTIE, STRUCTURE } from './toile';
import { type Point, type Trace, distanceTrace, ligne } from './traces';

/** Cette case devient de l'eau où l'on navigue. */
export function mettreAFlot(e: Ebauche, i: number): void {
  const { t } = e;
  t.t[i] = SOL; t.franche[i] = e.sols.eau; t.relief[i] = 0; t.marquer(i, MER);
}
/** Et celle-ci redevient de l'eau ordinaire, où l'on ne passe pas. */
export function mouiller(e: Ebauche, i: number): void {
  const { t } = e;
  t.t[i] = EAU; t.franche[i] = ''; t.relief[i] = 0; t.marque[i]! &= ~MER;
}
/** Dans un pays marin, et sur toute île d'où l'on gagne le large, l'eau libre se prend en barque ; un rocher ou une barque amarrée gardent leur case. */
export function ouvrirLaMer(e: Ebauche): void {
  if (!e.style.navigable && !e.ctx.sorties.some(s => s.mer)) return;
  for (const i of CASES) if (e.t.t[i] === EAU && !e.t.dessus[i]) mettreAFlot(e, i);
}
/** Ce qui dérive : quelques-uns en pleine eau, jamais deux qui se touchent, ni devant une sortie, ni contre la terre. */
export function deriver(e: Ebauche, liste: readonly Modele[], n: number, pris?: Uint8Array): void {
  const { t, alea } = e, places: number[] = [];
  for (let k = n; k > 0 && liste.length; k--) {
    const i = alea.choix([...CASES].filter(q => t.libre(q) && t.a(q, MER) && !pris?.[q] && !t.a(q, STRUCTURE | SORTIE | BORDURE) && CV[q]! > 3 && CV[q]! < 51 && Math.abs(CU[q]!) < 13 && !t.tropSerre(q) && places.every(o => distance(o, q) >= 6)
      && [0, 1, 2, 3].every(d => { const w = VOISINES[q * 4 + d]!; return w < 0 || (!t.dessus[w] && t.a(w, MER)); })));
    if (i === undefined) break;
    const m = tirer(alea, liste)!;
    if (t.poser(flottant(m), i, { flou: 6 })) places.push(i);
  }
}

/** Ce qui flotte arrête une barque : on tourne autour, même quand on l'enjamberait à terre. */
const flottant = (m: Modele): Modele => ({ ...m, bloquant: true });

/** Un écueil les pieds dans l'eau, et ses éclats autour. Renvoie le nombre de décors posés. */
function ecueil(e: Ebauche, u: number, v: number, m: Modele, n: number, menus: readonly Modele[], o: { grand?: number } = {}): number {
  const { t, alea } = e;
  let mieux = -1, note = Infinity;
  for (const i of CASES) { const d = Math.hypot(CU[i]! - u, CV[i]! - v); if (d < note && t.libre(i) && !t.a(i, ARENE | STRUCTURE)) { note = d; mieux = i; } }
  if (mieux < 0 || note > 2.5) return 0;
  // Le plus gros prend deux cases sur deux quand il est haut : il tient la mer à lui seul
  const large = m.hauteur >= 1.6 && t.tient(mieux, 2, 2) && !t.tropSerre(mieux, 2, 2);
  if (!(large ? t.poserLarge(m, mieux, 2, 2, { flou: 3, echelle: o.grand ?? 1.25 }) : !t.tropSerre(mieux) && t.poser(m, mieux, { flou: 4, echelle: o.grand ?? m.taille[1] }))) return 0;
  let poses = 1;
  const tour = alea.melange(Array.from(TOUR.subarray(mieux * 8, mieux * 8 + 8)));
  if (large) { const q = indice(xDe(mieux) - 2, yDe(mieux)), r = indice(xDe(mieux) + 1, yDe(mieux) - 1); tour.unshift(q, r); }
  for (const q of tour) {
    if (poses >= n) break;
    if (!t.libre(q) || t.a(q, ARENE | STRUCTURE) || t.tropSerre(q)) continue;
    const p = tirer(alea, menus) ?? m;
    if (t.poser(flottant(p), q, { flou: 9, echelle: p.taille[0] * (0.62 + alea.suivant() * 0.25) })) poses++;
  }
  return poses;
}

/** Trois cases sur trois de terre ferme au milieu de l'eau : de quoi poser le pied, et ce qui attend dessus. */
function radeau(e: Ebauche): void {
  const { t } = e, r = rectLibre(e, [[4, 4], [4, 3], [3, 4], [3, 3]], { marge: 1, note: q => { const [u, v] = centreRect(q); return -Math.abs(Math.hypot(u - e.centre.u, v - e.centre.v) - e.centre.r - 3.4) * 1.2 - (v > e.centre.v + 6 ? 3 : 0); } });
  if (!r) return;
  for (const i of casesRect(r)) { t.franche[i] = ''; t.relief[i] = 0; t.marque[i] = (t.marque[i]! & ~MER) | STRUCTURE; }
  // Ce qu'on y pose est au fond ; on s'en approche par devant
  const i = indice(r.x + 1, r.y + 1), acces = indice(r.x + 1, r.y + 2);
  if (i >= 0 && acces >= 0) { e.scenes.radeau = { i, acces }; const [u, v] = centreRect(r); e.pris.push({ u, v, r: 3 }); }
}

export function composerLarge(e: Ebauche): void {
  const { t, ctx, alea, traits: T } = e, siens = ctx.biome.decors.map(d => d.id);
  const pays = (l: readonly Modele[]): Modele[] => l.filter(m => siens.includes(m.id));
  for (const i of CASES) mettreAFlot(e, i);
  e.centre = { u: 0, v: 27, r: T.has('calme') ? 10 : T.has('tourbillon') ? 9.4 : 8.4 }; e.arenes = [e.centre];
  t.ouvrir((u, v) => Math.hypot(u, (v - 27) / 1.15) - e.centre.r, ARENE);
  // Un chenal sans écueil de chaque sortie jusqu'au milieu
  const chenaux: Trace[] = ctx.sorties.map(s => ligne([pointSortie(s, -1), [e.centre.u, e.centre.v] as Point], 2.3));
  for (const c of chenaux) t.ouvrir((u, v) => distanceTrace(c, u, v), CHEMIN);
  t.mesurerRecul();
  if (ctx.passages.length) radeau(e);

  const ecueils = pays(e.cat.obstacles), menus = pays([...e.cat.flottants, ...e.cat.obstacles]), flottants = pays(e.cat.flottants), un = (mot: RegExp): Modele => ecueils.find(m => mot.test(m.id)) ?? alea.choix(ecueils) ?? COMMUNS.caisse;
  // Ce que dit le nom du lieu
  if (T.has('detroit')) {
    // Deux falaises qui se regardent, dans les coins que les chenaux laissent libres
    const m = un(/falaise/), coins = ([[10, 9], [-10, 9], [10, 45], [-10, 45]] as Point[]).map(p => ({ p, d: Math.min(...chenaux.map(c => distanceTrace(c, p[0], p[1]))) })).sort((a, b) => b.d - a.d).slice(0, 2);
    for (const { p: [u, v] } of coins) for (const [du, dv] of [[0, 0], [-3, -3], [3, 3], [3.5, -2.5], [-3.5, 2.5], [0, -5], [0, 5]] as const) ecueil(e, u + du + alea.entier(-1, 1), v + dv, m, alea.entier(1, 2), [m], { grand: 1.15 + alea.suivant() * 0.25 });
  }
  if (T.has('recifs')) for (const a of [-90, 30, 150]) { const w = (a * Math.PI) / 180, r = e.centre.r + 2.6; ecueil(e, Math.cos(w) * r, 27 + Math.sin(w) * r * 1.25, un(/recif/), 3, menus, { grand: 1.5 }); }
  const nombre = T.has('calme') ? 2 : T.has('detroit') ? 2 : T.has('rochers') ? 9 : T.has('recifs') ? 3 : 5;
  for (let k = 0; k < nombre; k++) {
    const p = placeLibre(e, 2.6, { min: 1.3, bord: 0.25 });
    if (!p) break;
    ecueil(e, p.u, p.v, tirer(alea, ecueils.filter(m => !/falaise|recif/.test(m.id) || alea.chance(0.35))) ?? un(/./), alea.entier(1, T.has('rochers') ? 4 : 3), menus);
    e.pris.push(p);
  }
  // Des bouées de part et d'autre de chaque sortie : on voit de loin par où continuer
  const bouee = flottants.find(m => /bouee/.test(m.id));
  if (bouee) for (const s of ctx.sorties) for (const cote of [-1, 1]) {
    const [u, v] = pointSortie(s, 4), ecart = 4.2 * cote, but: Point = s.bord === 'N' || s.bord === 'S' ? [u + ecart, v] : [u, v + ecart];
    const i = CASES.reduce((m, q) => (t.libre(q) && !t.a(q, ARENE | STRUCTURE) && Math.hypot(CU[q]! - but[0], CV[q]! - but[1]) < (m < 0 ? 2.2 : Math.hypot(CU[m]! - but[0], CV[m]! - but[1])) ? q : m), -1);
    if (i >= 0) t.poser(flottant(bouee), i, { flou: 2, echelle: 1 });
  }
  deriver(e, flottants.filter(m => m !== bouee), T.has('calme') ? 9 : 6);
}

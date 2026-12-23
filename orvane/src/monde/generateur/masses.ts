// Les masses : ce qui remplit les bords et les coins (forêt, éboulis…), les bosquets, les abris de la clairière.
// Règle de vue : rien de haut juste devant un chemin ou une clairière (Toile.hautMax), le joueur doit voir où il marche.
import { HAUT, type Modele, type Pres, tirer } from './catalogue';
import { type Arene, type Ebauche, auBord, poidsSecteur } from './ebauche';
import { CASES, CU, CV, TOUR, indice, indiceUV, xDe, yDe } from './geometrie';
import { ARENE, BORDURE, EAU, MASSE, PLEIN, RESERVE, SOL, STRUCTURE } from './toile';

/** Hauteur permise à cet endroit : ni devant un chemin, ni au troisième rang d'une masse. */
const plafond = (e: Ebauche, i: number, marge = 0): number => Math.min(e.t.hautMax(i) + marge, e.t.tropSerre(i) ? HAUT : 99);
/** Un modèle qui ne cache rien, posé à cet endroit. */
function quiTient(e: Ebauche, i: number, premier: Modele, autres: readonly Modele[], marge = 0): Modele | null {
  const max = plafond(e, i, marge);
  if (premier.hauteur * premier.taille[0] <= max) return premier;
  const bas = autres.filter(m => m.hauteur * m.taille[0] <= max);
  return bas.length ? tirer(e.alea, bas) ?? null : null;
}
const taillePour = (e: Ebauche, i: number, m: Modele, t: number, marge = 0): number => Math.max(m.taille[0] * 0.8, Math.min(m.taille[0] + (m.taille[1] - m.taille[0]) * t, plafond(e, i, marge) / m.hauteur));

/** Le cadre : des masses au bord de la carte, épaisses dans les coins lourds, ouvertes ailleurs. */
export function poserCadre(e: Ebauche): void {
  const { t, style, bruit } = e, [mince, epais] = style.cadre, dedans: number[] = [];
  for (const i of CASES) {
    if (t.t[i] !== SOL || (t.marque[i]! & (RESERVE | STRUCTURE | ARENE)) !== 0 || t.dessus[i]) continue;
    const u = CU[i]!, v = CV[i]!, ep = mince + (epais - mince) * Math.pow(poidsSecteur(e, i), 1.3) + bruit(u, v, 8) * 2.4 + bruit(u + 90, v, 2.8) * 0.8;
    if (auBord(i) < ep && t.ouvert[i]! > 0.8 + bruit(u, v + 50, 4) * 0.7) { t.marquer(i, MASSE); dedans.push(i); }
  }
  // Une masse d'une case n'en est pas une.
  for (const i of dedans) {
    let n = 0;
    for (let k = i * 8; k < i * 8 + 8; k++) if (t.a(TOUR[k]!, MASSE)) n++;
    if (n < 2) t.marque[i]! &= ~MASSE;
  }
  remplirMasse(e, dedans.filter(i => t.a(i, MASSE)));
}

/** Remplit des cases d'un seul tenant : grands sujets à l'intérieur, petits et variés sur la lisière, plus bas devant ce qu'on doit voir. */
export function remplirMasse(e: Ebauche, cases: readonly number[], o: { masse?: Modele; menus?: readonly Modele[]; grands?: number; plein?: number } = {}): void {
  const { t, alea, cat, style } = e, masse = o.masse ?? cat.masse, menus = o.menus ?? cat.menus, grands = o.grands ?? style.grands, dans = new Set(cases), range = masse.genre === 'caisse';
  for (const i of alea.melange(cases)) {
    if (!alea.chance(masse.genre === 'arbre' ? grands : grands * 0.45)) continue;
    const x = xDe(i), y = yDe(i), bloc = [i, indice(x - 1, y), indice(x, y - 1), indice(x - 1, y - 1)], echelle = ((masse.genre === 'arbre' ? 1.25 : 1.12) + alea.suivant() * 0.28) * masse.taille[1];
    if (!bloc.every(q => dans.has(q) && t.libre(q)) || masse.hauteur * echelle > t.hautMax(i) + 0.3 || t.tropSerre(i, 2, 2)) continue;
    t.poserLarge(masse, i, 2, 2, { echelle, flou: 7 });
  }
  for (const i of cases) {
    if (!t.libre(i) || !alea.chance(o.plein ?? 0.94)) continue;
    let lisiere = 0;
    for (let k = i * 8; k < i * 8 + 8; k++) { const q = TOUR[k]!; if (q >= 0 && t.t[q] === SOL && !dans.has(q)) lisiere++; }
    const voulu = alea.chance(lisiere ? 0.5 : 0.82) ? masse : tirer(alea, menus) ?? masse, m = quiTient(e, i, voulu, menus);
    if (m) t.poser(m, i, { flou: range ? 1 : 9, ...(range ? { miroir: false } : {}), echelle: taillePour(e, i, m, lisiere ? alea.suivant() * 0.8 : 0.3 + alea.suivant()) });
  }
}

/** Un bosquet (ou un éboulis) : un chef plus grand, ses seconds derrière, les petits sur le devant. Renvoie le nombre de décors. */
export function grappe(e: Ebauche, u: number, v: number, n: number, m: Modele, o: { menus?: readonly Modele[]; grand?: boolean } = {}): number {
  const { t, alea } = e, ru = Math.round(u), rv = Math.round(v), c = indiceUV(ru, rv + ((ru + rv) & 1));
  if (c < 0 || !t.libre(c)) return 0;
  const chef = quiTient(e, c, m, o.menus ?? [], 0.3);
  if (!chef) return 0;
  let poses = 0;
  const grandeur = (1.28 + alea.suivant() * 0.25) * chef.taille[1];
  if (o.grand !== false && n >= 4 && chef.hauteur * grandeur <= t.hautMax(c) + 0.4 && !t.tropSerre(c, 2, 2) && t.poserLarge(chef, c, 2, 2, { echelle: grandeur, flou: 4 })) poses++;
  else if (t.poser(chef, c, { echelle: taillePour(e, c, chef, 1.2, 0.3), flou: 4 })) poses++;
  if (!poses) return 0;
  // De proche en proche, étiré dans une direction
  const angle = alea.suivant() * Math.PI, eu = Math.cos(angle), ev = Math.sin(angle), file = [c];
  while (poses < n) {
    const choix: { valeur: number; poids: number }[] = [];
    for (const i of file) for (let k = i * 8; k < i * 8 + 8; k++) {
      const q = TOUR[k]!;
      if (!t.libre(q) || t.a(q, STRUCTURE)) continue;
      const du = CU[q]! - u, dv = CV[q]! - v;
      choix.push({ valeur: q, poids: 1 / (1 + Math.abs(du * eu + dv * ev) * 0.35 + Math.abs(-du * ev + dv * eu) * 1.1) });
    }
    const q = alea.pondere(choix);
    if (q === undefined) break;
    file.push(q); poses++;
    const petit = CV[q]! > v + 1 || poses > n * 0.6, voulu = petit && o.menus?.length ? tirer(alea, o.menus) ?? m : m, x = quiTient(e, q, voulu, o.menus ?? [], 0.2);
    if (x) { t.poser(x, q, { echelle: taillePour(e, q, x, petit ? alea.suivant() * 0.6 : 0.5 + alea.suivant() * 0.5, 0.2), flou: 8 }); t.marquer(q, MASSE); }
  }
  return poses;
}

/** Quelques obstacles bien espacés dans une clairière, jamais au milieu ni sur les chemins. Renvoie leur nombre. */
export function poserAbris(e: Ebauche, a: Arene, n: number, o: { modeles?: readonly Modele[]; pres?: Pres } = {}): number {
  const { t, alea, cat } = e, poses: [number, number][] = [], modeles = o.modeles ?? cat.obstacles;
  // Ce qui se trouve déjà là compte aussi
  for (const i of CASES) if (t.t[i] === PLEIN && t.dessus[i] && Math.hypot(CU[i]! - a.u, CV[i]! - a.v) < a.r) poses.push([CU[i]!, CV[i]!]);
  let faits = 0;
  for (let essai = 0; essai < 110 && faits < n; essai++) {
    const angle = alea.suivant() * Math.PI * 2, d = a.r * (0.4 + 0.66 * Math.sqrt(alea.suivant())), u = a.u + Math.cos(angle) * d, v = a.v + Math.sin(angle) * d;
    const i = indiceUV(Math.round(u), Math.round(v) + ((Math.round(u) + Math.round(v)) & 1));
    if (i < 0 || !t.libre(i) || t.a(i, STRUCTURE) || poses.some(([pu, pv]) => Math.hypot(pu - CU[i]!, pv - CV[i]!) < 3.8)) continue;
    // Dans la moitié basse, rien de haut : la clairière reste visible.
    const bas = v > a.v + 1 || t.tropSerre(i), liste = bas ? modeles.filter(m => m.hauteur <= 1.45) : modeles, m = tirer(alea, liste.length ? liste : modeles, o.pres);
    if (!m) continue;
    if (m.genre === 'mur' || m.genre === 'cloture' || m.genre === 'haie') {
      // Un pan de mur : deux ou trois morceaux en ligne
      const miroir = alea.chance(0.5), x = xDe(i), y = yDe(i);
      for (let k = 0; k < alea.entier(2, 3); k++) { const q = miroir ? indice(x, y - k) : indice(x - k, y); if (!t.libre(q) || !t.poser(m, q, { flou: 0, miroir })) break; }
      poses.push([CU[i]!, CV[i]!]); faits++; continue;
    }
    if (alea.chance(0.36) && !bas) grappe(e, CU[i]!, CV[i]!, alea.entier(2, 3), m, { menus: cat.menus, grand: false });
    if (t.libre(i)) t.poser(m, i, { flou: 4, echelle: bas ? Math.min(m.taille[1], 1.35 / m.hauteur) : m.taille[0] + (m.taille[1] - m.taille[0]) * alea.suivant() });
    poses.push([CU[i]!, CV[i]!]); faits++;
  }
  return faits;
}

/** Un décor posé les pieds dans l'eau : la case devient pleine, et garde la matière de l'eau. */
export function poserDansEau(e: Ebauche, i: number, m: Modele, echelle?: number): boolean {
  const { t } = e;
  if (i < 0 || t.t[i] !== EAU || t.dessus[i] || t.a(i, BORDURE) || t.tropSerre(i)) return false;
  t.t[i] = SOL;
  const ok = t.poser(m, i, { force: true, flou: 7, ...(echelle ? { echelle } : {}) });
  if (ok) t.franche[i] = e.sols.eau; else t.t[i] = EAU;
  return ok;
}

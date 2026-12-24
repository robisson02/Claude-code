// De la carte d'exploration à la carte de combat : toute la carte, et des départs autour du groupe engagé.
import type { Case } from '../types/commun';
import type { CarteJouable } from '../types/api';
import { DIRS, distance } from './base';
import type { CarteCombat } from './types';

/** Cases proposées à chaque camp, au plus et au moins (la bible en veut six). */
const CASES = 8, CASES_MIN = 6;
const JEUX_MAX = 4;
/** Le groupe reste à trois Pas de chez lui ; la brigade part à portée de marche, jamais au contact. */
const MONSTRES_LOIN = 3;
const ESSAIS = [{ min: 6, max: 9, ecart: 5 }, { min: 5, max: 10, ecart: 4 }, { min: 4, max: 12, ecart: 3 }, { min: 2, max: 40, ecart: 2 }, { min: 1, max: 400, ecart: 1 }];

export function carteDeCombat(carte: CarteJouable, autour: Case): CarteCombat {
  const { largeur: L, hauteur: H } = carte;
  // On navigue peut-être sur cette eau-là, mais personne ne se bat en barque
  const flots = (x: number, y: number) => !!carte.flot && carte.matieres[y]![x] === carte.flot;
  const lignes = carte.terrain.map((ligne, y) => ligne.map((t, x) => (t === 'sol' && !flots(x, y) ? '.' : t === 'plein' ? '#' : '~')).join(''));
  const sol = (x: number, y: number) => x >= 0 && y >= 0 && x < L && y < H && carte.terrain[y]![x] === 'sol' && !flots(x, y);

  /** Cases accessibles à pied depuis `d`, de la plus proche à la plus lointaine, et leur distance. */
  const inonder = (d: Case, permis: (c: Case) => boolean = () => true): { cases: Case[]; pas: Int32Array } => {
    const pas = new Int32Array(L * H).fill(-1), cases: Case[] = [];
    if (!sol(d[0], d[1])) return { cases, pas };
    pas[d[1] * L + d[0]] = 0;
    cases.push([d[0], d[1]]);
    for (let i = 0; i < cases.length; i++) {
      const [x, y] = cases[i]!;
      for (const [dx, dy] of DIRS) {
        const n: Case = [x + dx, y + dy], j = n[1] * L + n[0];
        if (!sol(n[0], n[1]) || pas[j]! >= 0 || !permis(n)) continue;
        pas[j] = pas[y * L + x]! + 1;
        cases.push(n);
      }
    }
    return { cases, pas };
  };
  const { cases: region, pas } = inonder(solProche(autour, L, H, sol));
  const nom = carte.nom, loin = (c: Case) => pas[c[1] * L + c[0]]!;

  // Salles de donjon et arènes : les départs prévus par la carte, s'ils tiennent debout.
  if (carte.role === 'salle' || carte.role === 'boss') {
    const prevus = carte.departs.map(d => ({ artisans: d.artisans.filter(c => sol(c[0], c[1]) && loin(c) >= 0), monstres: d.monstres.filter(c => sol(c[0], c[1]) && loin(c) >= 0) }))
      .filter(d => d.artisans.length >= CASES_MIN && d.monstres.length >= CASES_MIN);
    if (prevus.length) return { nom, lignes, departs: prevus.slice(0, JEUX_MAX) };
  }

  // Un damier d'abord : les monstres ne se gênent pas pour sortir.
  const monstres = region.filter(c => loin(c) <= MONSTRES_LOIN).sort((a, b) => ((a[0] + a[1]) & 1) - ((b[0] + b[1]) & 1) || loin(a) - loin(b)).slice(0, CASES);
  for (const c of region) { if (monstres.length >= CASES) break; if (!monstres.includes(c)) monstres.push(c); }

  const departs: CarteCombat['departs'] = [], centres: Case[] = [];
  for (const e of ESSAIS) {
    const permis = (c: Case) => loin(c) >= e.min && loin(c) <= e.max && monstres.every(m => distance(m, c) >= e.ecart);
    const possibles = region.filter(permis);
    // Un jeu par grande direction, du côté le plus dégagé d'abord.
    for (const [dx, dy] of [[1, 1], [-1, -1], [1, -1], [-1, 1], [1, 0], [-1, 0], [0, 1], [0, -1]] as Case[]) {
      if (departs.length >= JEUX_MAX) break;
      const o = region[0]!, cote = possibles.filter(c => { const x = c[0] - o[0], y = c[1] - o[1]; return x * dx + y * dy > 0 && (dx && dy ? Math.abs(x * dy - y * dx) <= x * dx + y * dy : true); });
      const milieu = (e.min + e.max) / 2, tries = cote.sort((a, b) => Math.abs(loin(a) - milieu) - Math.abs(loin(b) - milieu) || a[1] - b[1] || a[0] - b[0]);
      const centre = tries.find(c => centres.every(k => distance(k, c) >= 5));
      if (!centre) continue;
      const artisans = inonder(centre, permis).cases.slice(0, CASES);
      if (artisans.length < CASES_MIN) continue;
      centres.push(centre);
      departs.push({ artisans, monstres });
    }
    if (departs.length) break;
  }
  // Une carte minuscule : on partage ce qu'il y a, les plus loin pour la brigade.
  if (!departs.length) {
    const reste = region.filter(c => !monstres.includes(c)).reverse();
    departs.push(reste.length ? { artisans: reste.slice(0, CASES), monstres } : { artisans: region.slice(Math.ceil(region.length / 2)), monstres: region.slice(0, Math.ceil(region.length / 2)) });
  }
  return { nom, lignes, departs };
}

/** La case de sol la plus proche de `c`. */
function solProche(c: Case, L: number, H: number, sol: (x: number, y: number) => boolean): Case {
  for (let r = 0; r < L + H; r++) for (let dx = -r; dx <= r; dx++) for (const dy of [Math.abs(dx) - r, r - Math.abs(dx)]) if (sol(c[0] + dx, c[1] + dy)) return [c[0] + dx, c[1] + dy];
  return c;
}

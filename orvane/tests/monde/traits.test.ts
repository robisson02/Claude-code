// Chaque trait de CarteDef.traits change la carte d'une façon qu'on voit : on compare la même carte avec et sans lui, sur plusieurs graines.
import { beforeAll, describe, expect, it } from 'vitest';
import { type Detail, genererEnDetail } from '../../src/monde/generateur';
import { CASES, COTE, CU, CV } from '../../src/monde/generateur/geometrie';
import { ACCES, ARENE, CHEMIN, GUE, PONT } from '../../src/monde/generateur/toile';
import { contexteDe } from '../../src/monde/graphe';
import { cle, installerEssai, toutesLesCases } from './outils';

const GRAINES = 10;

interface Mesures { eau: number; nappe: { n: number; u: number; v: number }; trou: number; planches: number; genres: Record<string, number>; reliefMax: number; reliefNord: number; reliefSud: number; reliefCentre: number; reliefBord: number; place: number; clairiere: number; route: { NS: number; EO: number }; cultures: number; roche: number }

function mesurer(d: Detail): Mesures {
  const { carte: c, ebauche: e } = d, { t } = e, eau = new Set(toutesLesCases(c, 'eau').map(cle)), genres: Record<string, number> = {};
  for (const p of t.poses) if (p) genres[p.genre] = (genres[p.genre] ?? 0) + 1;
  // La plus grande nappe d'eau, et ce qu'elle traverse de la carte (un pont, un gué et leurs abords ne la coupent pas)
  let nappe = { n: 0, u: 0, v: 0 };
  const vues = new Set<number>();
  const mouille = (i: number): boolean => eau.has(`${i % COTE},${Math.floor(i / COTE)}`) || t.a(i, PONT | GUE | ACCES);
  for (const i of CASES) {
    if (vues.has(i) || !eau.has(`${i % COTE},${Math.floor(i / COTE)}`)) continue;
    const l = [i]; vues.add(i); let n = 0, u0 = 99, u1 = -99, v0 = 99, v1 = -99;
    for (let k = 0; k < l.length; k++) {
      const q = l[k]!, x = q % COTE, y = Math.floor(q / COTE);
      if (eau.has(`${x},${y}`)) n++;
      u0 = Math.min(u0, CU[q]!); u1 = Math.max(u1, CU[q]!); v0 = Math.min(v0, CV[q]!); v1 = Math.max(v1, CV[q]!);
      for (const [dx, dy] of [[1, 0], [0, 1], [-1, 0], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]] as const) { const w = (y + dy) * COTE + x + dx; if (CASES.includes(w) && !vues.has(w) && mouille(w)) { vues.add(w); l.push(w); } }
    }
    if (n > nappe.n) nappe = { n, u: u1 - u0, v: v1 - v0 };
  }
  const moyenne = (f: (i: number) => boolean): number => { const l = [...CASES].filter(i => f(i) && c.terrain[Math.floor(i / COTE)]![i % COTE] === 'sol'); return l.length ? l.reduce((s, i) => s + c.relief[Math.floor(i / COTE)]![i % COTE]!, 0) / l.length : 0; };
  const chemin = c.melange?.find(m => m.matiere === e.sols.chemin)?.poids, fort = (i: number): boolean => (chemin?.[Math.floor(i / COTE)]?.[i % COTE] ?? 0) >= 0.5;
  const rangs = new Set([...CASES].filter(i => t.a(i, CHEMIN)).map(i => CV[i]!)), colonnes = new Set([...CASES].filter(i => t.a(i, CHEMIN)).map(i => CU[i]!));
  return {
    eau: eau.size, nappe, planches: [...CASES].filter(i => t.a(i, PONT)).length, genres,
    trou: [...CASES].filter(i => c.terrain[Math.floor(i / COTE)]![i % COTE] === 'vide' && Math.abs(CU[i]!) < 12 && CV[i]! > 3 && CV[i]! < 51).length,
    reliefMax: Math.max(...c.relief.flat()), reliefNord: moyenne(i => CV[i]! < 14), reliefSud: moyenne(i => CV[i]! > 42),
    reliefCentre: moyenne(i => Math.hypot(CU[i]! - e.centre.u, CV[i]! - e.centre.v) < 3), reliefBord: moyenne(i => Math.abs(CU[i]!) > 12 || CV[i]! < 3 || CV[i]! > 51),
    place: [...CASES].filter(i => fort(i) && Math.hypot(CU[i]! - e.centre.u, CV[i]! - e.centre.v) < e.centre.r * 0.8).length,
    clairiere: [...CASES].filter(i => t.a(i, ARENE)).length, route: { NS: rangs.size, EO: colonnes.size },
    cultures: t.poses.filter(p => p && !p.bloquant && p.genre === 'plante').length, roche: genres.roche ?? 0
  };
}
const n = (m: Mesures, ...g: string[]): number => g.reduce((s, x) => s + (m.genres[x] ?? 0), 0);

/** Ce qu'on doit voir, trait par trait : avec (a), sans (s). */
const EFFETS: Record<string, { zone?: string; voit: (a: Mesures, s: Mesures) => boolean }> = {
  'riviere-NS': { voit: a => a.nappe.v >= 40 && a.eau >= 60 },
  'riviere-EO': { voit: a => a.nappe.u >= 20 && a.eau >= 40 },
  'chemin-NS': { voit: a => a.route.NS >= 50 },
  'chemin-EO': { voit: a => a.route.EO >= 26 },
  croisement: { voit: a => a.route.NS >= 48 && a.route.EO >= 25 },
  place: { voit: (a, s) => a.place > s.place + 8 },
  clairiere: { voit: (a, s) => a.clairiere > s.clairiere * 1.15 },
  bosquet: { voit: (a, s) => n(a, 'arbre') > n(s, 'arbre') },
  champs: { voit: (a, s) => a.cultures > s.cultures + 15 },
  ruines: { voit: (a, s) => n(a, 'mur', 'colonne') >= n(s, 'mur', 'colonne') + 5 },
  rochers: { voit: (a, s) => a.roche > s.roche },
  'falaise-N': { voit: (a, s) => a.reliefNord - a.reliefSud >= 1 && a.reliefNord - a.reliefSud > s.reliefNord - s.reliefSud },
  'falaise-S': { voit: (a, s) => a.reliefNord - a.reliefSud >= 1 && a.reliefNord - a.reliefSud > s.reliefNord - s.reliefSud },
  lac: { voit: (a, s) => a.nappe.n >= 18 && a.eau > s.eau },
  pont: { voit: a => a.planches >= 4 },
  colline: { voit: (a, s) => a.reliefMax >= 2 && a.reliefMax > s.reliefMax },
  gouffre: { voit: (a, s) => a.trou >= s.trou + 10 },
  mur: { voit: (a, s) => n(a, 'mur') >= n(s, 'mur') + 4 },
  etals: { voit: a => n(a, 'etal') >= 2 },
  cour: { voit: (a, s) => n(a, 'mur', 'cloture', 'haie') >= n(s, 'mur', 'cloture', 'haie') + 8 },
  grotte: { voit: (a, s) => a.reliefMax >= 3 && a.reliefMax > s.reliefMax },
  sommet: { voit: a => a.reliefCentre >= 2 && a.reliefCentre > a.reliefBord + 1 },
  plage: { voit: (a, s) => a.nappe.n >= 20 && a.eau > s.eau },
  quai: { voit: a => a.planches >= 5 && a.eau >= 15 },
  jardin: { voit: (a, s) => n(a, 'haie') >= n(s, 'haie') + 6 },
  cimetiere: { voit: a => n(a, 'tombe') >= 4 }
};

describe('les traits', () => {
  beforeAll(() => { installerEssai(['landes', 'pres', 'foret']); });
  for (const [trait, { voit }] of Object.entries(EFFETS)) it(`« ${trait} » se voit`, () => {
    const base = { ...contexteDe('landes.carte-5'), role: 'sauvage' as const, pnj: [], passages: [], sorties: contexteDe('pres.carte-5').sorties };
    let vus = 0;
    for (let g = 0; g < GRAINES; g++) {
      const graine = `trait/${g}`, avec = genererEnDetail({ ...base, traits: [trait], graine }), sans = genererEnDetail({ ...base, traits: [], graine });
      expect(avec.defauts).toEqual([]);
      if (voit(mesurer(avec), mesurer(sans))) vus++;
    }
    // Quand la place manque, un trait peut se faire discret ; presque toujours, il saute aux yeux
    expect(vus).toBeGreaterThanOrEqual(GRAINES * 0.8);
  });
});

/** Là où la place est comptée, le trait a sa poche, son île ou sa rivière à lui. */
const LIEUX: { carte: string; ou: string; role: 'sauvage' | 'ile'; traits: string[][] }[] = [
  { carte: 'caves.carte-6', ou: 'dans les caves', role: 'sauvage', traits: [['lac'], ['gouffre'], ['ruines'], ['cour']] },
  { carte: 'patacombes.carte-2', ou: 'dans les catacombes', role: 'sauvage', traits: [['lac'], ['gouffre'], ['ruines'], ['cour']] },
  { carte: 'fournil.carte-1', ou: 'dans le fournil', role: 'sauvage', traits: [['lac'], ['gouffre'], ['ruines'], ['cour']] },
  { carte: 'astrelier.carte-2', ou: 'sur une île du ciel', role: 'ile', traits: [['lac'], ['cour'], ['ruines'], ['riviere-EO', 'pont'], ['riviere-NS', 'pont']] },
  { carte: 'bayou.carte-8', ou: 'dans la mangrove', role: 'sauvage', traits: [['ruines'], ['cour'], ['jardin']] }
];
/** Le vide creusé dans la poche du trait (tout autour, le noir du dehors est du vide aussi : on ne compte que la poche). */
const videDeLaPoche = ({ carte: c, ebauche: { pris } }: Detail): number => Math.max(0, ...pris.map(p => toutesLesCases(c, 'vide').filter(([x, y]) => Math.hypot(x - y - p.u, x + y - 14 - p.v) < p.r * 0.8).length));

describe('les traits, là où la place est comptée', () => {
  beforeAll(() => { installerEssai([...new Set(LIEUX.map(l => l.carte.split('.')[0]!)), 'etal', 'centrale']); });
  for (const { carte, ou, role, traits } of LIEUX) for (const demande of traits) it(`« ${demande.join(' + ')} » se voit ${ou}`, () => {
    const base = { ...contexteDe(carte), role, pnj: [], passages: [] };
    let vus = 0;
    for (let g = 0; g < GRAINES; g++) {
      const graine = `lieu/${g}`, avec = genererEnDetail({ ...base, traits: demande, graine }), sans = genererEnDetail({ ...base, traits: [], graine }), a = mesurer(avec), s = mesurer(sans);
      expect(avec.defauts).toEqual([]);
      if (demande[0] === 'gouffre' ? videDeLaPoche(avec) >= 16 : demande[0]!.startsWith('riviere') ? a.planches >= 4 && a.nappe.n >= 15 : demande[0] === 'lac' ? a.nappe.n >= 12 && a.eau > s.eau
        // Sous la roche, une cour n'est qu'un enclos de murs bas
        : EFFETS[demande[0] === 'cour' && !['fournil', 'bayou', 'astrelier'].includes(carte.split('.')[0]!) ? 'ruines' : demande[0]!]!.voit(a, s)) vus++;
    }
    expect(vus).toBeGreaterThanOrEqual(GRAINES * 0.8);
  });
});

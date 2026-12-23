// Les plans faits main (docs/ARCHITECTURE.md §3) : le dessin est suivi case par case, et ce qu'il ne dit pas est complété.
import { beforeAll, describe, expect, it } from 'vitest';
import { genererEnDetail, planDepuisEcran } from '../../src/monde/generateur';
import { contexteDe } from '../../src/monde/graphe';
import { monde } from '../../src/monde';
import type { CarteJouable } from '../../src/types/api';
import type { Case } from '../../src/types/commun';
import { atteintes, cle, couvre, installerEssai, terrain, toutesLesCases } from './outils';

const CARTE = 'pres.carte-5';
const LEGENDE = { T: 'pres-pommier', M: 'maison', f: '.fleur', p: ':dalle', B: 'tonneau:farine', H: 'haie', L: 'lanterne' };
const PLAN = [
  '~~~~~~~~^^^~~~~~~~~',
  '~~~~~TT.pp...~~~~~~',
  '~~~~T...pp....T~~~~',
  '~~~T..m.pp.m...T~~~',
  '~~T..m..pp..MMM..~~',
  '~~...f.mpp.mMMM..~~',
  '~.T...m.pp..MMM...~',
  '<..B....pppppp....~',
  '<..B..ppppp1..f...~',
  '<.....ppP...L.....~',
  '~..===pp====..BB..~',
  '~~.===pp=====.BB.~~',
  '~~....pp...==...~~~',
  '~~HHH.ppa.a...T~~~~',
  '~~~...pp.a.aaT~~~~~',
  '~~~~T.pp...T~~~~~~~',
  '~~~~~~vv~~~~~~~~~~~'
];

/** Dessine la carte du milieu des prés d'essai et la compose. */
function composer(plan: string[], legende: Record<string, string> = LEGENDE, quoi: 'nature' | 'ile' = 'nature') {
  installerEssai(['pres'], c => {
    const { carte } = c.cartes.get(CARTE)!, z = c.zones.get('pres')!;
    Object.assign(carte, { plan, legende, role: quoi === 'ile' ? 'ile' : 'sauvage', traits: [], recoltes: quoi === 'ile' ? [] : undefined });
    for (const p of c.pnj.values()) if (p.id === 'pres-pnj-marchand') p.carte = CARTE;
    z.passages = [{ id: 'trappe', moyen: 'escalier', carte: CARTE, vers: 'pres.interieur', texte: 'Descendre' }];
  });
  return genererEnDetail(contexteDe(CARTE));
}
/** Où le coin du plan a été posé : le seul décalage pour lequel l'eau et le vide tombent juste. */
function coin(c: CarteJouable, plan: string[]): Case {
  const bons: Case[] = [];
  for (let dy = 0; dy + plan.length <= c.hauteur; dy++) for (let dx = 0; dx + plan[0]!.length <= c.largeur; dx++) {
    if (plan.every((l, y) => [...l].every((q, x) => { const t = terrain(c, [x + dx, y + dy]); return q === '~' ? t === 'vide' : q === '=' ? t === 'eau' : q === '.' ? t !== 'vide' && t !== 'eau' : true; }))) bons.push([dx, dy]);
  }
  expect(bons).toHaveLength(1);
  return bons[0]!;
}

describe('un plan fait main', () => {
  let c: CarteJouable, defauts: string[], dx = 0, dy = 0;
  const ou = (lettre: string): Case[] => PLAN.flatMap((l, y) => [...l].flatMap((q, x) => (q === lettre ? [[x + dx, y + dy] as Case] : [])));
  const decorEn = (q: Case) => c.decors.find(d => couvre(d).some(k => cle(k) === cle(q)));
  beforeAll(() => { const d = composer(PLAN); c = d.carte; defauts = d.defauts; [dx, dy] = coin(c, PLAN); });

  it('tient toutes les promesses des autres cartes', () => { expect(defauts).toEqual([]); });

  it('garde le terrain dessiné', () => {
    for (const [lettre, quoi] of [['~', 'vide'], ['=', 'eau'], ['.', 'sol'], ['p', 'sol'], ['f', 'sol'], ['a', 'sol'], ['m', 'sol'], ['1', 'sol'], ['T', 'plein'], ['H', 'plein'], ['M', 'plein'], ['B', 'plein'], ['L', 'plein']] as const) {
      const cases = ou(lettre);
      expect(cases.length, lettre).toBeGreaterThan(0);
      // L'escalier du passage prend sa case : le « P » du plan est la case de la chose
      expect(cases.filter(q => terrain(c, q) !== quoi).map(cle), `« ${lettre} » devrait être ${quoi}`).toEqual([]);
    }
  });

  it('pose chaque décor de la légende à sa case', () => {
    for (const [lettre, id, bloquant] of [['T', 'pres-pommier', true], ['H', 'haie', true], ['L', 'lanterne', true], ['f', 'fleur', false]] as const) for (const q of ou(lettre)) expect(decorEn(q)).toMatchObject({ id, bloquant, case: q });
    for (const q of ou('.')) expect(decorEn(q)?.bloquant ?? false).toBe(false);
  });

  it('réunit un bloc de la même lettre en une seule grande chose, sa case devant', () => {
    const maisons = c.decors.filter(d => d.id === 'maison'), bloc = ou('M');
    expect(maisons).toHaveLength(1);
    expect(maisons[0]).toMatchObject({ emprise: [3, 3], case: bloc[bloc.length - 1] });
    expect(couvre(maisons[0]!).map(cle).sort()).toEqual(bloc.map(cle).sort());
    // Des tonneaux côte à côte restent des tonneaux
    expect(c.decors.filter(d => d.id === 'tonneau')).toHaveLength(ou('B').length);
  });

  it('donne leur matière aux cases qui en ont une', () => {
    for (const [x, y] of ou('p')) expect(c.matieres[y]![x]).toBe('dalle');
    for (const [x, y] of ou('B')) expect(c.matieres[y]![x]).toBe('farine');
    for (const [x, y] of ou('=')) expect(c.matieres[y]![x]).toBe(monde.zoneDe(CARTE).biome.sols.eau ?? 'eau');
  });

  it('place les départs, l\'habitant et le passage où le dessin les met', () => {
    const { artisans, monstres } = c.departs[0]!;
    // Cinq « a » seulement : le camp est complété par des cases voisines
    expect(ou('a')).toHaveLength(5);
    expect(artisans.length).toBeGreaterThanOrEqual(6);
    for (const q of ou('a')) expect(artisans.map(cle)).toContain(cle(q));
    for (const q of ou('m')) expect(monstres.map(cle)).toContain(cle(q));
    expect(c.pnj.find(p => p.id === 'pres-pnj-marchand')?.case).toEqual(ou('1')[0]);
    expect(c.passages.find(p => p.passage.id === 'trappe')?.case).toEqual(ou('P')[0]);
  });

  it('ouvre les sorties dessinées, et complète celles qui manquent', () => {
    for (const [bord, signe] of [['N', '^'], ['S', 'v'], ['O', '<']] as const) expect(c.sorties.find(s => s.bord === bord)!.cases.map(cle).sort()).toEqual(ou(signe).map(cle).sort());
    const est = c.sorties.find(s => s.bord === 'E')!, sol = toutesLesCases(c, 'sol'), loin = Math.max(...sol.map(([x, y]) => x - y));
    expect(est.vers).toBe('pres.carte-6');
    expect(est.cases.length).toBeGreaterThanOrEqual(2);
    for (const [x, y] of est.cases) expect(x - y).toBeGreaterThanOrEqual(loin - 3);
    const vues = atteintes(c, est.cases[0]!);
    for (const s of c.sorties) for (const q of s.cases) expect(vues.has(cle(q))).toBe(true);
  });

  it('ne change pas d\'une fois à l\'autre', () => { expect(composer(PLAN).carte).toEqual(c); });
});

describe('les plans particuliers', () => {
  it('montrent sans y laisser entrer le sol que le dessin enferme', () => {
    const plan = PLAN.map((l, y) => (y === 5 ? l.slice(0, 2) + '.HHH' + l.slice(6) : y === 6 ? l.slice(0, 1) + '..H.H' + l.slice(6) : y === 7 ? l.slice(0, 2) + '.HHH' + l.slice(6) : l)), d = composer(plan), [dx, dy] = coin(d.carte, plan);
    expect(d.defauts).toEqual([]);
    expect(terrain(d.carte, [4 + dx, 6 + dy])).toBe('plein');
    expect(d.carte.decors.some(q => q.bloquant && cle(q.case) === cle([4 + dx, 6 + dy]))).toBe(false);
  });

  it('acceptent une petite île dessinée comme à l\'écran', () => {
    // Une place sur deux : la case suivante à l'écran est décalée d'un demi-pas
    const ecran = [
      '      . . .      ',
      '     . T . .     ',
      '    . . . . .    ',
      '   . . . . . .   ',
      '  . T . . . . .  ',
      '   . . . . . .   ',
      '  . . . . . T .  ',
      '   . . . . . .   ',
      '    . . . . .    ',
      '     . . T .     ',
      '      . . .      '
    ];
    const plan = planDepuisEcran(ecran), total = ecran.join('').replace(/ /g, '').length;
    expect(plan.join('').replace(/~/g, '')).toHaveLength(total);
    expect(plan.join('').split('T')).toHaveLength(5);
    const d = composer(plan, { T: 'pres-pommier' }, 'ile');
    expect(toutesLesCases(d.carte, 'sol').length + toutesLesCases(d.carte, 'plein').length).toBe(total);
    expect(d.carte.decors.filter(q => q.id === 'pres-pommier')).toHaveLength(4);
    // L'orientation ne bouge pas : les deux arbres du haut restent plus haut que ceux du bas
    const hauts = d.carte.decors.filter(q => q.id === 'pres-pommier').map(q => [q.case[0] - q.case[1], q.case[0] + q.case[1]]).sort((p, q) => p[1]! - q[1]!);
    expect(hauts.map(q => q[1]! - hauts[0]![1]!)).toEqual([0, 3, 5, 8]);
    expect(hauts[1]![0]).toBeLessThan(hauts[2]![0]!);
  });

  it('respectent un dessin maladroit et disent ce qui cloche', () => {
    // Un arbre planté dans l'entrée nord : on le laisse, mais le défaut est signalé
    const plan = PLAN.map((l, y) => (y === 1 ? '~~~~~TT.pTT..~~~~~~' : l)), d = composer(plan);
    expect(d.carte.decors.filter(q => q.id === 'pres-pommier').length).toBe(PLAN.join('').split('T').length - 1 + 2);
    expect(d.defauts.join()).toContain('collé à la sortie N');
  });
});

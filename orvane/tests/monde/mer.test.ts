// La Mer de Crème anglaise : on y navigue. Ce que ça change pour la carte, les chemins, le combat et le sol que l'on peint.
import { beforeAll, describe, expect, it } from 'vitest';
import { chargerDisque } from '../../outils/charge-disque';
import { carteDeCombat } from '../../src/combat/cartes';
import { D, installer } from '../../src/donnees';
import { monde } from '../../src/monde';
import { aFlot, chemin } from '../../src/monde/chemins';
import { graphe } from '../../src/monde/graphe';
import { poserDecors } from '../../src/rendu/pose';
import { hauteurDe } from '../../src/rendu/constantes';
import { COTE_DONNEES, DECALAGE_DONNEES } from '../../src/rendu/sol/nuanceur';
import { preparerSol } from '../../src/rendu/sol/donnees-sol';
import type { CarteJouable } from '../../src/types/api';
import type { Case } from '../../src/types/commun';
import { cle, couvre, terrain, toutesLesCases } from './outils';

const MER = 'mer-de-creme', AUTOUR: readonly Case[] = [[1, 0], [0, 1], [-1, 0], [0, -1]];
let cartes: CarteJouable[] = [];
const carte = (nom: string): CarteJouable => cartes.find(c => c.id === `${MER}.${nom}`)!;
const flots = (c: CarteJouable): Case[] => toutesLesCases(c, 'sol').filter(([x, y]) => aFlot(c, x, y));

beforeAll(() => { installer(chargerDisque()); cartes = D.zone(MER).cartes.map(c => monde.carte(c.id)); });

describe('la Mer de Crème anglaise', () => {
  it('a neuf cartes où l\'on navigue, au large comme au port', () => {
    expect(cartes).toHaveLength(9);
    for (const c of cartes) {
      expect(c.flot, c.id).toBe(D.zone(MER).biome.sols.eau);
      const eau = flots(c).length, terre = toutesLesCases(c, 'sol').length - eau, large = D.carte(c.id).carte.traits.includes('large');
      expect(eau, c.id).toBeGreaterThan(large ? 330 : 90);
      if (!large) expect(terre, `${c.id} : de quoi poser le pied`).toBeGreaterThan(110);
    }
  });
  it('touche trois pays : par le quai, par la cloche et par le bord', () => {
    const vers = (id: string) => { const n = graphe().noeuds.get(id)!; return [...Object.values(n.voisines), ...n.passages.map(p => p.vers)]; };
    expect(vers(`${MER}.port-ridge`)).toContain('pointe-de-brie.cap-de-bonne-pitance');
    expect(vers(`${MER}.mer-d-huile`)).toContain('abyscuits.cafe-allonge');
    expect(vers(`${MER}.soupcon-de-lait`)).toContain('iles-flottantes.ile-luminee');
    expect(vers('iles-flottantes.ile-luminee')).toContain(`${MER}.soupcon-de-lait`);
    expect(flots(monde.carte('iles-flottantes.ile-luminee')).length, 'on arrive à l\'île par la crème').toBeGreaterThan(100);
  });
  it('ne laisse rien dériver sur la terre, ni flotter contre la rive', () => {
    const flottants = new Set(D.zone(MER).biome.decors.filter(d => d.pres === 'eau').map(d => d.id));
    expect(flottants.size).toBe(3);
    let n = 0;
    for (const c of cartes) for (const d of c.decors) if (flottants.has(d.id)) for (const [x, y] of couvre(d)) { n++; expect(c.matieres[y]![x], `${c.id} : ${d.id} en (${x}, ${y})`).toBe(c.flot); }
    expect(n).toBeGreaterThan(20);
  });
  it('a un grand tourbillon au milieu du Pot au Noir, en pleine eau, et nulle part ailleurs', () => {
    expect(cartes.filter(c => c.remous).map(c => c.id)).toEqual([`${MER}.pot-au-noir`]);
    const c = carte('pot-au-noir'), { case: [a, b], rayon } = c.remous!;
    const dedans = c.decors.filter(d => d.bloquant && couvre(d).some(([x, y]) => Math.hypot(x - a, y - b) < rayon * 0.8)).map(d => d.id);
    expect(dedans).toEqual([]);
    expect(aFlot(c, a, b)).toBe(true);
  });
});

describe('ce que la mer change', () => {
  it('une barque va plus bas que le quai', () => {
    const c = carte('port-ridge'), [x, y] = flots(c)[0]!, [u, v] = toutesLesCases(c, 'sol').find(([p, q]) => !aFlot(c, p, q) && c.relief[q]![p] === 0)!;
    expect(hauteurDe(c, x, y)).toBeLessThan(hauteurDe(c, u, v));
  });
  it('on ne prend pas la mer pour couper un virage, mais on y va quand le détour est long', () => {
    // Une baie dans un quai : cinq cases d'eau à traverser, ou un tour à pied
    const baie = (profonde: number): CarteJouable => {
      const l = 11, h = 14, eau = (x: number, y: number) => x > 2 && x < 8 && y < profonde;
      return {
        ...carte('port-ridge'), largeur: l, hauteur: h, flot: 'creme', terrain: Array.from({ length: h }, () => Array.from({ length: l }, () => 'sol')),
        matieres: Array.from({ length: h }, (_, y) => Array.from({ length: l }, (_v, x) => (eau(x, y) ? 'creme' : 'ponton'))), relief: Array.from({ length: h }, () => Array.from({ length: l }, () => 0))
      } as unknown as CarteJouable;
    };
    const navigue = (c: CarteJouable) => chemin(c, [1, 0], [9, 0])!.some(([x, y]) => aFlot(c, x, y));
    expect(navigue(baie(3))).toBe(false);
    expect(navigue(baie(12))).toBe(true);
  });
  it('personne ne se bat en barque', () => {
    const c = monde.carte('iles-flottantes.ile-luminee'), a = toutesLesCases(c, 'sol').find(([x, y]) => !aFlot(c, x, y))!, { lignes, departs } = carteDeCombat(c, a);
    for (const [x, y] of flots(c)) expect(lignes[y]![x]).toBe('~');
    for (const d of departs) for (const [x, y] of [...d.artisans, ...d.monstres]) expect(aFlot(c, x, y)).toBe(false);
  });
  it('se peint comme de l\'eau là où l\'on navigue ; ailleurs, où l\'on marche reste sec', () => {
    const mouillees = (c: CarteJouable, cases: Case[]) => { const d = preparerSol(c); return cases.filter(([x, y]) => d.cases[((y + DECALAGE_DONNEES) * COTE_DONNEES + x + DECALAGE_DONNEES) * 4] === 180).length; };
    const p = carte('port-ridge'), eau = flots(p);
    expect(preparerSol(p).mer).toBe(true);
    expect(mouillees(p, eau)).toBe(eau.length);
    const g = monde.carte('bayou-baisse.yeux-du-bouillon'), m = D.zone('bayou-baisse').biome.sols.eau, racines = toutesLesCases(g, 'plein').filter(([x, y]) => g.matieres[y]![x] === m);
    expect(preparerSol(g).mer).toBe(false);
    expect(mouillees(g, toutesLesCases(g, 'sol'))).toBe(0);
    expect(racines.length).toBeGreaterThan(20);
    expect(mouillees(g, racines), 'un arbre les pieds dans l\'eau').toBe(racines.length);
  });
  it('donne aux rochers posés à terre leur dessin sans rides d\'eau', () => {
    let secs = 0, trempes = 0;
    for (const c of cartes) for (const p of poserDecors(c)) {
      const nom = p.image.nom, a = `${nom}`.includes('--sec');
      if (!a && !/ecueil|recif|falaise/.test(nom)) continue;
      const [x, y] = p.case, terre = c.matieres[y]![x] !== c.flot;
      if (a) { secs++; expect(terre, `${c.id} : ${nom}`).toBe(true); } else { trempes++; expect(terre, `${c.id} : ${nom}`).toBe(false); }
    }
    expect(secs).toBeGreaterThan(5); expect(trempes).toBeGreaterThan(20);
  });
  it('chaque habitant, chaque poisson et chaque passage s\'atteint depuis l\'arrivée', () => {
    for (const c of cartes) {
      const pris = new Set([...c.pnj.map(p => cle(p.case)), ...c.recoltes.map(r => cle(r.case))]), occupee = (q: Case) => pris.has(cle(q));
      for (const p of c.passages) expect(chemin(c, c.depart, p.acces, occupee), `${c.id} : ${p.passage.id}`).not.toBeNull();
      for (const { case: [x, y] } of [...c.pnj, ...c.recoltes]) {
        const pres = AUTOUR.map(([a, b]): Case => [x + a, y + b]).filter(q => terrain(c, q) === 'sol' && !occupee(q));
        expect(pres.some(q => cle(q) === cle(c.depart) || chemin(c, c.depart, q, occupee)), `${c.id} : (${x}, ${y})`).toBe(true);
      }
    }
  });
});

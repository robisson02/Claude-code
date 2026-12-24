// Un village avant et après la victoire : ses étals, sa réclame, et jamais une case de moins pour marcher.
import { beforeAll, describe, expect, it } from 'vitest';
import { chargerDisque } from '../../outils/charge-disque';
import { D } from '../../src/donnees';
import { monde } from '../../src/monde';
import { parer } from '../../src/monde/village';
import { tendre, type Point } from '../../src/rendu/guirlandes';
import type { CarteJouable } from '../../src/types/api';
import type { Case } from '../../src/types/commun';

const villages = (): CarteJouable[] => D.tout.zones.filter(z => z.texteLiberee).flatMap(z => z.cartes.filter(c => c.role === 'village' || (c.role === 'remarquable' && z.biome.style === 'ville')).map(c => monde.carte(c.id)));
const maisons = (c: CarteJouable) => new Set(c.decors.filter(d => (d.emprise?.[0] ?? 1) > 1 && (D.zone(c.zone).biome.decors.find(x => x.id === d.id)?.usage ?? 'village') === 'village').map(d => d.id));
const marchands = (c: CarteJouable): Case[] => c.pnj.filter(p => D.pnj(p.id).boutique).map(p => p.case);
const tenu = (c: CarteJouable) => parer(c, { tenu: true, marchands: marchands(c), maisons: maisons(c), chemin: D.zone(c.zone).biome.sols.chemin });

beforeAll(() => { chargerDisque(); });
describe('un village et son Enseigne', () => {
  it('tenu : la réclame s\'affiche partout, des étals ferment, chaque marchand garde le sien', () => {
    const sansAffiche: string[] = [];
    let fermes = 0;
    for (const c of villages()) {
      const p = tenu(c), f = p.decors.filter(d => d.id === 'etal-ferme'), o = p.decors.filter(d => d.id === 'etal'), a = p.decors.filter(d => d.id === 'affiche');
      expect(f.length + o.length, c.id).toBe(c.decors.filter(d => d.id === 'etal').length);
      expect(f.every(d => !d.miroir), 'la réclame se lit à l\'endroit').toBe(true);
      if (!a.length) sansAffiche.push(c.id);
      fermes += f.length;
    }
    expect(sansAffiche).toEqual([]);
    expect(fermes).toBeGreaterThan(40);
  }, 60_000);
  it('ne prend aucune case à personne', () => {
    for (const c of villages()) {
      const p = tenu(c), a = p.decors.filter(d => d.id === 'affiche'), pris = [c.depart, ...c.pnj.map(q => q.case), ...c.recoltes.map(r => r.case), ...c.passages.flatMap(q => [q.case, q.acces]), ...c.sorties.flatMap(s => s.cases)].map(String);
      expect(a.every(d => !d.bloquant && !pris.includes(String(d.case)) && c.terrain[d.case[1]]![d.case[0]] === 'sol'), c.id).toBe(true);
      expect(p.terrain).toBe(c.terrain);
      expect(c.decors.some(d => d.id === 'affiche' || d.id === 'etal-ferme'), 'la carte d\'origine ne change pas').toBe(false);
    }
  }, 60_000);
  it('libéré : tel quel ; le nid du Moineau-Prix ne ferme que l\'étal de son marchand', () => {
    const c = monde.carte('grand-etal.halles'), m = c.pnj.find(p => D.pnj(p.id).boutique)!, rien = { tenu: false, marchands: marchands(c), maisons: maisons(c) };
    expect(parer(c, rien)).toBe(c);
    expect(parer(c, { ...rien, ferme: m.case }).decors.filter(d => d.id === 'etal-ferme').length).toBe(1);
  });
});
describe('les guirlandes', () => {
  it('ne se croisent pas, ne tombent pas, et restent peu nombreuses', () => {
    const p: Point[] = [[0, 0], [200, 20], [210, 180], [10, 200], [900, 900], [100, 90], [60, -260]].map(([x, y]) => ({ x: x!, y: y! })), l = tendre(p, { x: 100, y: 100 });
    expect(l.length).toBeGreaterThan(1); expect(l.length).toBeLessThanOrEqual(5);
    const fois = new Map<Point, number>(); for (const c of l) for (const q of c) fois.set(q, (fois.get(q) ?? 0) + 1);
    expect(Math.max(...fois.values())).toBeLessThanOrEqual(2);
    expect(l.flat()).not.toContain(p[4]);
    expect(l.every(([a, b]) => Math.abs(a.y - b.y) < Math.abs(a.x - b.x) * 1.1)).toBe(true);
    expect(tendre([], { x: 0, y: 0 })).toEqual([]);
  });
});

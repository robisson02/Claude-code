// La boussole de quête : où se pose le médaillon, et vers où pointe-t-il.
import { describe, expect, it } from 'vitest';
import { place, placeDuMot, RAYON, seVoit } from '../../src/ui/hud/boussole-place';

const telephone = { gauche: 0, haut: 135, droite: 412, bas: 809 };
const dedans = (p: { x: number; y: number }, c = telephone) => p.x - RAYON >= c.gauche && p.x + RAYON <= c.droite && p.y - RAYON >= c.haut && p.y + RAYON <= c.bas;

describe('le médaillon', () => {
  it('se pose au-dessus d\'une cible qu\'on voit, la pointe vers le bas', () => {
    const p = place({ x: 200, y: 500 }, telephone);
    expect(p).toMatchObject({ x: 200, angle: 90, surPlace: true });
    expect(p.y + RAYON).toBeLessThan(500);
  });

  it('reste entier à l\'écran, où que soit la cible, et la montre du doigt', () => {
    for (let i = 0; i < 72; i++) {
      const a = (i / 72) * 2 * Math.PI, cible = { x: 206 + Math.cos(a) * 1500, y: 470 + Math.sin(a) * 1500 }, p = place(cible, telephone);
      expect(p.surPlace).toBe(false); expect(dedans(p), JSON.stringify(p)).toBe(true);
      const vise = (p.angle * Math.PI) / 180, vrai = Math.atan2(cible.y - p.y, cible.x - p.x);
      expect(Math.cos(vise - vrai)).toBeCloseTo(1, 6);
    }
  });

  it('glisse le long du bord sans sauter quand la cible bouge un peu', () => {
    let avant = place({ x: 700, y: -900 }, telephone);
    for (let y = -890; y <= 1900; y += 10) { const p = place({ x: 700, y }, telephone); expect(Math.hypot(p.x - avant.x, p.y - avant.y)).toBeLessThan(12); avant = p; }
  });

  it('tient encore dans un cadre minuscule', () => {
    const p = place({ x: 900, y: 40 }, { gauche: 0, haut: 100, droite: 60, bas: 130 });
    expect(Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.angle)).toBe(true);
  });

  it('sait qu\'on voit quelqu\'un tout au bord, mais pas derrière les plaques', () => {
    expect(seVoit({ x: 37, y: 430 }, telephone)).toBe(true);
    expect(seVoit({ x: 4, y: 430 }, telephone)).toBe(false);
    expect(seVoit({ x: 200, y: 120 }, telephone)).toBe(false);
  });
});

describe('le mot', () => {
  it('reste à l\'écran sans cacher le médaillon, où que soit la cible', () => {
    for (const [large, l, h] of [[412, 190, 48], [360, 173, 48], [360, 90, 29], [320, 154, 48]] as const) {
      const c = { gauche: 0, haut: 135, droite: large, bas: 560 };
      for (let x = -200; x <= large + 200; x += 9) for (let y = -100; y <= 800; y += 9) {
        const p = place({ x, y }, c), m = placeDuMot(p, c, l, h), vrai = Math.min(l, m.place), ou = JSON.stringify({ large, x, y, p, m });
        const g = m.cote === 'dessus' ? p.x + m.glisse - l / 2 : m.cote === 'droite' ? p.x - RAYON - 8 - vrai : p.x + RAYON + 8;
        expect(g, ou).toBeGreaterThanOrEqual(c.gauche); expect(g + vrai, ou).toBeLessThanOrEqual(c.droite); expect(vrai, ou).toBeGreaterThanOrEqual(Math.min(l, 95));
        if (m.cote === 'dessus') expect(p.y - RAYON - 8 - h, ou).toBeGreaterThanOrEqual(c.haut);
      }
    }
  });

  it('s\'écrit au-dessus quand il y a la place, sinon à côté', () => {
    expect(placeDuMot(place({ x: 200, y: 500 }, telephone), telephone, 150, 29)).toMatchObject({ cote: 'dessus', glisse: 0 });
    expect(placeDuMot(place({ x: 60, y: 500 }, telephone), telephone, 150, 29)).toMatchObject({ cote: 'dessus', glisse: 21 });
    expect(placeDuMot(place({ x: 60, y: 235 }, telephone), telephone, 150, 29).cote).toBe('gauche');
  });
});

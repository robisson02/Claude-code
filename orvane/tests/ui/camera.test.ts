// La caméra d'un combat : un boss doit tenir en entier sous sa barre, même au fond de sa salle.
import { describe, expect, it } from 'vitest';
import { CameraCarte, DEBORD, DEBORD_COMBAT } from '../../src/rendu/camera';

const LARGE = 412, HAUT = 892, SALLE = { x: -400, y: 0, w: 800, h: 520 }, MARGES = { haut: 185, bas: 205, gauche: 0, droite: 0 };
function camera(debord = DEBORD_COMBAT): CameraCarte {
  const scene = { scale: { width: LARGE, height: HAUT }, cameras: { main: { setZoom: () => {}, centerOn: () => {} } } };
  const c = new CameraCarte(scene as never, SALLE, 1);
  c.debord = debord; c.reglerMarges(MARGES);
  return c;
}
/** Le cadre, en pixels de page, quand la caméra est arrivée. */
function aLEcran(c: CameraCarte, b: { x: number; y: number; w: number; h: number }) {
  c.poser(c.centre.x, c.centre.y, c.zoom);
  const a = c.versPage(b.x, b.y), z = c.versPage(b.x + b.w, b.y + b.h);
  return { gauche: a.x, haut: a.y, droite: z.x, bas: z.y };
}

describe('caméra', () => {
  it('fait tenir tout un corps entre la barre du boss et la barre des sorts', () => {
    for (const b of [{ x: -60, y: -120, w: 240, h: 230 }, { x: -380, y: 90, w: 150, h: 160 }, { x: 250, y: 300, w: 140, h: 190 }]) {
      const c = camera(); c.montrer({ x: b.x + b.w / 2, y: b.y + b.h / 2 }, 62); c.contenir(b);
      const e = aLEcran(c, b);
      expect(e.gauche).toBeGreaterThanOrEqual(0); expect(e.droite).toBeLessThanOrEqual(LARGE);
      expect(e.haut).toBeGreaterThanOrEqual(MARGES.haut); expect(e.bas).toBeLessThanOrEqual(HAUT - MARGES.bas);
    }
  });
  it('garde le haut d\'un corps trop grand, et le centre s\'il est trop large', () => {
    const c = camera(), b = { x: -400, y: 0, w: 800, h: 900 };
    c.contenir(b);
    const e = aLEcran(c, b);
    expect(e.haut).toBeGreaterThanOrEqual(MARGES.haut); expect(e.haut).toBeLessThan(MARGES.haut + 40);
    expect(Math.abs((e.gauche + e.droite) / 2 - LARGE / 2)).toBeLessThan(2);
  });
  it('ne bouge pas pour un corps déjà en vue, et reste plus près du décor hors combat', () => {
    const c = camera(), avant = c.centre;
    c.contenir({ x: avant.x - 20, y: avant.y - 40, w: 40, h: 60 });
    expect(c.centre).toEqual(avant);
    const p = camera(DEBORD); p.poser(0, -900);
    const q = camera(); q.poser(0, -900);
    expect(p.centre.y).toBeGreaterThan(q.centre.y);
  });
  it('donne ce qu\'on verra vraiment, sous les cadres du haut', () => {
    const c = camera(); c.aller(30, 200, 0.9);
    for (const haut of [0, 260]) {
      const b = c.bords(haut), e = aLEcran(c, b);
      expect(e.gauche).toBeCloseTo(0, 3); expect(e.droite).toBeCloseTo(LARGE, 3);
      expect(e.haut).toBeCloseTo(Math.max(haut, MARGES.haut), 3); expect(e.bas).toBeCloseTo(HAUT - MARGES.bas, 3);
    }
  });
});

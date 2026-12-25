// Les gestes des boss : chaque effet que joue un module de boss a sa scène, jamais le repli.
import { expect, it, vi } from 'vitest';
import { effetsDeBoss } from '../combat/effets-de-boss';

vi.mock('phaser', () => ({ Renderer: { WebGL: { RenderNodes: { BatchHandlerQuad: class {} } } } }));

it('chaque effet de boss a sa scène', async () => {
  const { aSaScene } = await import('../../src/rendu/fx/boss'), noms = effetsDeBoss();
  expect(noms.length).toBeGreaterThan(180);
  expect(noms.filter(n => !aSaScene(n))).toEqual([]);
  expect(aSaScene('jamais-vu')).toBe(false);
});

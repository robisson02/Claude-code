// La mémoire des images : le pays où l'on est et celui d'avant restent prêts, les plus anciens sont oubliés, et tout se recharge au besoin.
import { beforeAll, describe, expect, it } from 'vitest';
import type { Scene } from 'phaser';

const demandees: string[] = [];
class FausseImage {
  onload: (() => void) | null = null; onerror: (() => void) | null = null; decoding = '';
  set src(v: string) { demandees.push(v); queueMicrotask(() => this.onload?.()); }
  decode(): Promise<void> { return Promise.resolve(); }
}
const textures = new Map<string, Set<string>>();
const scene = { textures: {
  exists: (c: string) => textures.has(c), addImage: (c: string) => { textures.set(c, new Set()); }, remove: (c: string) => { textures.delete(c); },
  get: (c: string) => ({ has: (n: string) => textures.get(c)!.has(n), add: (n: string) => { textures.get(c)!.add(n); } })
} } as unknown as Scene;
let m: typeof import('../../src/rendu/images');
beforeAll(async () => { (globalThis as { Image?: unknown }).Image = FausseImage; m = await import('../../src/rendu/images'); });

const visiter = async (pays: string, sols: string[]): Promise<string[]> => {
  m.changerDePays();
  await Promise.all([m.chargerAtlas(scene, ['communs', 'effets', `d-${pays}`, `c-${pays}`]), m.chargerSols(scene, sols)]);
  return m.oublierImages(scene);
};
const gardes = () => [...textures.keys()].sort();

describe('la mémoire des images', () => {
  it('le pays d’avant reste prêt, celui d’encore avant rend sa mémoire, les images communes ne bougent pas', async () => {
    expect(await visiter('astrelier', ['farine', 'pave'])).toEqual([]);
    expect(await visiter('grand-etal', ['pave', 'planches'])).toEqual([]);
    expect(gardes()).toEqual(['atlas:c-astrelier', 'atlas:c-grand-etal', 'atlas:communs', 'atlas:d-astrelier', 'atlas:d-grand-etal', 'atlas:effets', 'sol:farine', 'sol:pave', 'sol:planches']);
    // Troisième pays : l'Astrelier s'en va, sauf le pavé que Grand-Étal vient d'employer
    expect((await visiter('pres-sales', ['herbe'])).sort()).toEqual(['atlas:c-astrelier', 'atlas:d-astrelier', 'sol:farine']);
    expect(gardes()).toEqual(['atlas:c-grand-etal', 'atlas:c-pres-sales', 'atlas:communs', 'atlas:d-grand-etal', 'atlas:d-pres-sales', 'atlas:effets', 'sol:herbe', 'sol:pave', 'sol:planches']);
  });
  it('un aller-retour entre deux pays voisins ne recharge rien', async () => {
    const avant = demandees.length;
    await visiter('grand-etal', ['pave', 'planches']); await visiter('pres-sales', ['herbe']); await visiter('grand-etal', ['pave', 'planches']);
    expect(demandees.length).toBe(avant);
  });
  it('on peut revenir dans un pays oublié : ses images reviennent, découpées comme la première fois', async () => {
    const avant = demandees.length;
    await visiter('astrelier', ['farine']);
    expect(demandees.slice(avant).sort()).toEqual(['./ressources/atlas/c-astrelier.webp', './ressources/atlas/d-astrelier.webp', './ressources/sols/farine.webp']);
    expect(textures.get('atlas:d-astrelier')!.size).toBe(m.imagesDe('d-astrelier').length);
  });
  it('onze pays de suite n’en gardent jamais plus de deux', async () => {
    for (const p of ['causses-croutes', 'faubourguignons', 'foret-noire', 'lac-tose', 'monts-d-or', 'purenees', 'abyscuits', 'patacombes', 'steppe-tartare', 'caves-de-roquefort-knox', 'grand-fournil']) await visiter(p, [`sol-${p}`]);
    expect(gardes().filter(c => /:[cd]-|^sol:/.test(c))).toHaveLength(6);
  });
});

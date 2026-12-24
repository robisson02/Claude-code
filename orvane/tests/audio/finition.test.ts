// La finition et le découpage : calcul pur, sans navigateur.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CRETE, NIVEAUX, crete, finir, force } from '../../src/audio/finition';
import { attendre as attendreDans, derouler, dUneTraite, paquets } from '../../src/audio/souffle';

const SR = 48000;
/** Une note qui meurt, entourée de silence. */
function son(o: { hz?: number; g?: number; tient?: number; avant?: number; apres?: number } = {}): Float32Array {
  const { hz = 440, g = 0.3, tient = 0.15, avant = 0.2, apres = 0.5 } = o, x = new Float32Array(Math.round((avant + 1 + apres) * SR)), d = Math.round(avant * SR);
  for (let i = 0; i < SR; i++) x[d + i] = g * Math.cos((2 * Math.PI * hz * i) / SR) * Math.exp(-i / (tient * SR));
  return x;
}
afterEach(() => { vi.useRealTimers(); });

describe('la finition', () => {
  it('coupe le silence, éteint les deux bouts et met à niveau', () => {
    for (const niveau of ['discret', 'normal', 'fort'] as const) {
      const [x] = finir([son()], SR, NIVEAUX[niveau]);
      expect(x!.length / SR).toBeLessThan(1.05);
      expect([x![0], x![x!.length - 1]].map(Math.abs)).toEqual([0, 0]);
      expect(Math.abs(force([x!], SR) - NIVEAUX[niveau])).toBeLessThan(0.5);
    }
  });
  it('ne claque ni en partant ni en s’arrêtant net', () => {
    const [x] = finir([son({ avant: 0, apres: 0, tient: 9 })], SR, -18.5), n = x!.length, saut = (i: number): number => Math.abs(x![i]! - (x![i - 1] ?? 0));
    expect(Math.max(...Array.from({ length: 12 }, (_, i) => Math.max(saut(i), saut(n - 1 - i)), Math.abs(x![n - 1]!)))).toBeLessThan(0.01);
  });
  it('amène au même niveau un son faible, un son saturé et un son en deux canaux', () => {
    const forces = [[son({ g: 0.001 })], [son({ g: 3 })], [son(), son({ g: 0.1 })]].map(c => force(finir(c, SR, -18.5), SR));
    for (const f of forces) expect(Math.abs(f + 18.5)).toBeLessThan(0.5);
  });
  it('ne dépasse jamais la crête, même pour un claquement', () => {
    const [x] = finir([son({ tient: 0.004, hz: 1800 })], SR, NIVEAUX.fort);
    expect(crete([x!])).toBeLessThanOrEqual(CRETE + 1e-6);
    expect(crete([x!])).toBeGreaterThan(0.6);
  });
  it('ne touche pas à ce qu’on lui donne, et rend vide un son muet', () => {
    const x = son(), copie = x.slice();
    finir([x], SR, -18.5);
    expect(x).toEqual(copie);
    expect(finir([new Float32Array(SR)], SR, -18.5)).toEqual([]);
  });
  it('mesure comme une oreille : un grave compte moins qu’un médium', () => { expect(force([son({ hz: 2000 })], SR) - force([son({ hz: 90 })], SR)).toBeGreaterThan(10); });
});

describe('le découpage', () => {
  it('parcourt tout, une seule fois', () => {
    expect([...paquets(3, 20, 8)]).toEqual([[3, 11], [11, 19], [19, 20]]);
    expect([...paquets(5, 5)]).toEqual([]);
  });
  it('rend la main avant dix millisecondes, quel que soit le travail', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    for (const presse of [false, true]) {
      // Chaque pas coûte une milliseconde ; on compte les pas faits d'une traite, entre deux pauses.
      let horloge = 0, pas = 0;
      const traites: number[] = [], poser = globalThis.setTimeout;
      vi.spyOn(performance, 'now').mockImplementation(() => horloge);
      vi.spyOn(globalThis, 'setTimeout').mockImplementation(((...a: Parameters<typeof setTimeout>) => { traites.push(pas); pas = 0; return poser(...a); }) as typeof setTimeout);
      const p = derouler((function* () { for (let i = 0; i < 200; i++) { horloge++; pas++; yield; } return 'fini'; })(), () => presse);
      await vi.advanceTimersByTimeAsync(2000);
      expect(await p).toBe('fini');
      expect(Math.max(...traites, pas)).toBeLessThanOrEqual(presse ? 8 : 4);
      expect(traites.length).toBeGreaterThan(20);
      vi.restoreAllMocks();
    }
  });
  it('se glisse dans les creux du navigateur, et ne prend qu’un dixième du temps quand il n’y en a pas', async () => {
    // Un creux de `reste` ms ou, s'il est nul, le délai de secours tombé après `attente` ms ; chaque pas coûte une demi-milliseconde.
    const traite = async (reste: number, attente: number): Promise<number> => {
      let horloge = 0, pas = 0;
      const traites: number[] = [];
      vi.spyOn(performance, 'now').mockImplementation(() => horloge);
      vi.stubGlobal('requestIdleCallback', (f: IdleRequestCallback, o?: IdleRequestOptions) => { expect(o?.timeout).toBeLessThanOrEqual(100); traites.push(pas); pas = 0; queueMicrotask(() => { horloge += attente; f({ didTimeout: reste === 0, timeRemaining: () => reste }); }); return 0; });
      try { await derouler((function* () { for (let i = 0; i < 300; i++) { horloge += 0.5; pas++; yield; } })()); } finally { vi.unstubAllGlobals(); vi.restoreAllMocks(); }
      return Math.max(...traites) / 2;
    };
    expect(await traite(50, 5)).toBeLessThanOrEqual(8);
    expect(await traite(9, 5)).toBeLessThanOrEqual(6);
    expect(await traite(2, 5)).toBeLessThanOrEqual(1);
    expect(await traite(0, 60)).toBeCloseTo(6);
    expect(await traite(0, 100)).toBeCloseTo(10);
    expect(await traite(0, 900)).toBeCloseTo(16);
  });
  it('ramasse un rendu déjà fini sans redemander un creux', async () => {
    let creux = 0;
    vi.stubGlobal('requestIdleCallback', (f: IdleRequestCallback) => { creux++; queueMicrotask(() => { f({ didTimeout: false, timeRemaining: () => 50 }); }); return 0; });
    vi.spyOn(performance, 'now').mockImplementation(() => 0);
    const somme = await derouler((function* (): Generator<unknown, number, unknown> { let s = 0; for (let i = 0; i < 30; i++) s += yield* attendreDans(Promise.resolve(i)); return s; })());
    vi.unstubAllGlobals(); vi.restoreAllMocks();
    expect([somme, creux]).toEqual([435, 1]);
  });
  it('attend une promesse en route et transmet les erreurs', async () => {
    const bon = function* (): Generator<unknown, number, unknown> { return (yield* attendreDans(Promise.resolve(20))) + 1; }, rate = function* (): Generator<void, void> { yield; throw new Error('raté'); };
    expect(await derouler(bon())).toBe(21);
    await expect(derouler(rate())).rejects.toThrow('raté');
    expect(dUneTraite((function* () { yield; return 3; })())).toBe(3);
  });
});

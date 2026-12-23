// La régie : douze voix au plus, rien ne fuit, et rien ne casse là où il n'y a pas de son.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Banque } from '../../src/audio/banque';
import { Regie, VOIX_MAX } from '../../src/audio/regie';
import { FauxContexte, attendre, cacher, fermerPage, note, ouvrirPage, toucher } from './faux';

beforeEach(() => { ouvrirPage(); });
afterEach(fermerPage);

const tampon = (d: number): AudioBuffer => note(d) as unknown as AudioBuffer;
/** Une banque où tout est prêt (ou n'arrive qu'au bout de `retard`). */
function banque(d = 0.4, retard = 0): Banque {
  const b = tampon(d);
  return { prendre: () => (retard ? null : b), demander: () => new Promise(ok => { setTimeout(ok, retard, b); }), preparer: () => { /* tout y est */ }, pause: vi.fn(), poids: 0 } as unknown as Banque;
}
/** Une régie éveillée par un premier geste. */
async function eveillee(b = banque()): Promise<{ r: Regie; ctx: FauxContexte }> {
  const r = new Regie();
  r.debloquer(); r.banque = b; toucher();
  await attendre(20);
  return { r, ctx: FauxContexte.dernier! };
}
const noms = (r: Regie): string[] => [...r.voix].map(v => v.nom);

describe('s’éveiller', () => {
  it('attend le premier geste, et ce geste s’entend déjà', async () => {
    const r = new Regie();
    r.jouer('toucher'); r.debloquer(); r.banque = banque(); r.jouer('toucher');
    await attendre(2000);
    expect(FauxContexte.dernier?.state).toBe('suspended');
    expect(r.voix.size).toBe(0);
    toucher(); r.jouer('toucher');
    expect(FauxContexte.dernier?.state).toBe('running');
    expect(noms(r)).toEqual(['toucher']);
  });
  it('se passe de Web Audio, de page et de navigateur', async () => {
    fermerPage(); ouvrirPage({ audio: false });
    const r = new Regie();
    r.debloquer(); toucher(); r.volumes(0.5, 0.5); r.jouer('toucher'); r.volumes(0, 0); cacher(true); cacher(false);
    await attendre(1000);
    expect(r.ctx).toBeNull();
    fermerPage();
    new Regie().debloquer();
  });
  it('se tait page cachée, contexte endormi, et repart au retour', async () => {
    const { r, ctx } = await eveillee();
    cacher(true); r.jouer('toucher'); await attendre(100);
    expect([ctx.state, r.voix.size]).toEqual(['suspended', 0]);
    cacher(false); await attendre(20); r.jouer('toucher');
    expect([ctx.state, r.voix.size]).toEqual(['running', 1]);
  });
  it('s’endort quand les deux volumes sont à zéro, et cesse de fabriquer sans les bruitages', async () => {
    const { r, ctx } = await eveillee(), pause = r.banque!.pause as ReturnType<typeof vi.fn>;
    r.volumes(0, 0); await attendre(100);
    expect([ctx.state, pause.mock.lastCall]).toEqual(['suspended', [true]]);
    r.volumes(0.5, 0); await attendre(20); r.jouer('toucher');
    expect([ctx.state, r.voix.size, r.volumeMusique]).toEqual(['running', 0, 0.25]);
    r.volumes(0, 0.5); r.jouer('toucher');
    expect([r.voix.size, pause.mock.lastCall]).toEqual([1, [false]]);
    r.volumes(Number.NaN, 7);
    expect(r.volumeMusique).toBe(0);
  });
});

describe('les voix', () => {
  it('n’en fait jamais entendre plus de douze : les pas cèdent la place, la musique jamais', async () => {
    const { r, ctx } = await eveillee(banque(5));
    r.tenir(tampon(60), { nom: 'nappe', bus: 'musique', volume: 1, entree: 1 });
    for (let i = 0; i < 20; i++) { r.jouer('pas-herbe'); await attendre(50); expect(r.voix.size).toBeLessThanOrEqual(VOIX_MAX); }
    expect(r.voix.size).toBe(VOIX_MAX);
    r.jouer('impact-flambee'); await attendre(50);
    expect(noms(r)).toContain('impact-flambee');
    expect(noms(r).filter(n => n === 'pas-herbe')).toHaveLength(VOIX_MAX - 2);
    for (let i = 0; i < 14; i++) { r.jouer('victoire'); await attendre(50); }
    expect(noms(r)).toEqual(['nappe', ...Array<string>(VOIX_MAX - 1).fill('victoire')]);
    // Tout ce qui joue compte plus : le petit bruit se tait. Un son coupé s'éteint en douceur, puis disparaît.
    r.jouer('toucher');
    expect(noms(r)).not.toContain('toucher');
    expect(ctx.entendus).toBeLessThanOrEqual(VOIX_MAX + 1);
  });
  it('débranche tout ce qui a fini de jouer', async () => {
    const { r, ctx } = await eveillee(), avant = ctx.branches.size;
    for (let i = 0; i < 300; i++) { r.jouer(['toucher', 'impact-eaudace', 'pas-bois', 'victoire'][i % 4]!, { pan: (i % 3) - 1 }); await attendre(15); }
    expect(ctx.branches.size).toBeGreaterThan(avant);
    await attendre(3000);
    expect([ctx.branches.size, ctx.entendus, r.voix.size]).toEqual([avant, 0, 0]);
  });
  it('transmet hauteur et côté, en les bornant', async () => {
    const { r, ctx } = await eveillee();
    r.jouer('refus', { hauteur: 12, pan: -7, volume: 0 });
    const [s] = [...ctx.sources], cotes = [...ctx.branches].filter(n => n.genre === 'côté');
    expect([s!.playbackRate.value, cotes.map(n => n.pan.value)]).toEqual([2, [-1]]);
  });
  it('attend le délai demandé', async () => {
    const { r } = await eveillee();
    r.jouer('tic', { delai: 500 }); await attendre(450);
    expect(r.voix.size).toBe(0);
    await attendre(80);
    expect(noms(r)).toEqual(['tic']);
  });
  it('étale trois fois le même bruit et s’arrête là', async () => {
    const { r } = await eveillee();
    for (let i = 0; i < 6; i++) r.jouer('impact-flambee');
    expect(r.voix.size).toBe(3);
    expect(new Set([...r.voix].map(v => v.debut)).size).toBe(3);
  });
  it('se tait plutôt que de tomber à côté du geste ; un jingle, lui, peut attendre', async () => {
    const { r } = await eveillee(banque(2, 500));
    r.jouer('toucher'); r.jouer('victoire'); await attendre(600);
    expect(noms(r)).toEqual(['victoire']);
  });
  it('efface la musique derrière un jingle, le temps qu’il dure', async () => {
    const { r } = await eveillee(banque(2)), t = performance.now();
    r.jouer('toucher'); expect(r.finEfface).toBe(0);
    r.jouer('victoire'); expect(r.finEfface - t).toBeCloseTo(1400, -2);
  });
  it('signale une seule fois un bruitage inconnu', async () => {
    const { r } = await eveillee(), dit = vi.spyOn(console, 'warn').mockImplementation(() => { /* muet */ });
    r.jouer('pouet'); r.jouer('pouet');
    expect(dit).toHaveBeenCalledTimes(1);
  });
});

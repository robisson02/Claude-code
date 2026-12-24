// Toutes les recettes, les fonds et les nappes, montés sur un contexte de papier aussi pointilleux qu'un vrai navigateur.
import { afterEach, beforeEach, describe, expect, it, test, vi } from 'vitest';
import { TOUCHES, rendreLit } from '../../src/audio/ambiances';
import { Atelier } from '../../src/audio/atelier';
import { Banque, rendre } from '../../src/audio/banque';
import { crete } from '../../src/audio/finition';
import { AMBIANCES, EFFETS, MUSIQUES, NOMS_EFFETS, ficheEffet, versionsDe, type NomAmbiance, type NomMusique } from '../../src/audio/manifeste';
import { Nappes, rendrePiece } from '../../src/audio/nappes';
import { RECETTES, type Recette } from '../../src/audio/recettes';
import { dUneTraite } from '../../src/audio/souffle';
import { FauxHorsLigne, FauxParam, attendre, fermerPage, ouvrirPage } from './faux';

beforeEach(() => { ouvrirPage(); });
afterEach(fermerPage);

/** Monte une recette ; renvoie son contexte. */
function monter(r: Recette, v: number, graine = 'essai'): FauxHorsLigne {
  const c = new FauxHorsLigne(r.stereo ? 2 : 1, Math.ceil(r.d * 48000), 48000), a = new Atelier(c as unknown as BaseAudioContext, `${graine}#${v}`, r.stereo === true);
  r.faire(a, v);
  dUneTraite(a.batir());
  return c;
}
/** Monte toutes les versions : chaque source part à temps, s'entend, et finit. */
function verifier(r: Recette, versions: number): void {
  for (let v = 0; v < versions; v++) {
    const c = monter(r, v);
    expect(c.sources.size).toBeGreaterThan(0);
    for (const s of c.sources) {
      expect(s.atteint(c.destination), `${s.genre} à ${s.debut}`).not.toBeNull();
      expect(s.debut).toBeLessThan(r.d);
      if (s.loop || s.genre === 'oscillateur') expect(s.arret).toBeLessThan(r.d + 40);
    }
  }
}
const empreinte = (c: FauxHorsLigne): string => [...c.branches].map(n => `${n.genre} ${n.debut} ${Object.values(n).filter(p => p instanceof FauxParam).map(p => p.value.toFixed(4) + p.gestes.join()).join()}`).join('\n');

describe('les recettes', () => {
  test.each(NOMS_EFFETS)('« %s » se monte, et chaque source s’entend', nom => { verifier(RECETTES[nom], ficheEffet(nom)?.variantes ?? 1); });
  test.each(Object.keys(TOUCHES) as NomAmbiance[])('les touches de « %s » aussi, à toute heure', nom => {
    const { pause, liste } = TOUCHES[nom];
    expect(pause[0]).toBeGreaterThan(1);
    for (const t of liste) { verifier(t, t.variantes ?? 1); expect(t.force).toBeLessThan(-30); }
  });
  it('rend toujours le même son pour la même graine, et un autre pour une autre version', () => {
    expect(empreinte(monter(RECETTES['pas-herbe'], 1))).toBe(empreinte(monter(RECETTES['pas-herbe'], 1)));
    expect(empreinte(monter(RECETTES['pas-herbe'], 1))).not.toBe(empreinte(monter(RECETTES['pas-herbe'], 2)));
  });
});

describe('la banque', () => {
  const finir = async <T>(p: Promise<T>): Promise<T> => { await attendre(4000); return p; };
  it('fabrique une fois, garde, et sert une autre version en attendant', async () => {
    const b = new Banque(48000), p = b.demander('pas-bois', 2);
    expect(b.prendre('pas-bois', 2)).toBeNull();
    expect(b.demander('pas-bois', 2)).toBe(p);
    const son = await finir(p);
    expect(son!.duration).toBeGreaterThan(0.05);
    expect([b.prendre('pas-bois', 2), b.prendre('pas-bois', 0)]).toEqual([son, son]);
    expect(b.poids).toBe(son!.length * 4);
  });
  it('prépare une famille, s’arrête en pause, et repart', async () => {
    const b = new Banque(48000), noms = ['toucher', 'craie', 'onglet'] as const, prets = (): number => noms.reduce((n, x) => n + Array.from({ length: versionsDe(EFFETS[x]) }, (_, v) => b.prendre(x, v)).filter(Boolean).length, 0);
    b.pause(true); b.preparer(noms); await attendre(3000);
    expect(prets()).toBe(0);
    b.pause(false); await attendre(6000);
    expect(prets()).toBe(4);
  });
  it('se tait si le navigateur ne sait pas fabriquer', async () => { fermerPage(); ouvrirPage({ audio: false }); expect(await finir(new Banque(48000).demander('toucher'))).toBeNull(); });
  it('rend le vide pour une recette muette', async () => { expect(crete([(await finir(rendre('rien', { d: 0.2, faire: () => { /* rien */ } }, 0, 48000)))!.getChannelData(0)])).toBe(0); });
});

describe('les fonds et les nappes', () => {
  test.each(Object.keys(AMBIANCES) as NomAmbiance[])('le fond « %s » se monte et tourne en rond', async nom => {
    for (const nuit of nom === 'foret' || nom === 'marche' ? [false, true] : [false]) {
      const p = rendreLit(nom, nuit); await attendre(5000);
      const b = (await p)!;
      expect(b.numberOfChannels).toBe(2);
      expect(b.duration).toBeGreaterThan(7);
      expect(crete([b.getChannelData(0)])).toBeGreaterThan(0.001);
    }
  });
  test.each(Object.keys(MUSIQUES) as NomMusique[])('la nappe « %s » se monte', async nom => {
    const p = rendrePiece(nom); await attendre(8000);
    const b = (await p)!, x = crete([b.getChannelData(0), b.getChannelData(1)]);
    expect(b.duration).toBeGreaterThan(8);
    expect(b.duration).toBeLessThan(60);
    expect(x).toBeGreaterThan(0.001);
  });
  it('garde les nappes qu’on attend, puis les deux dernières', async () => {
    const n = new Nappes(), a = n.demander('titre'), b = n.demander('paisible'), c = n.demander('donjon');
    await attendre(20_000);
    expect((await Promise.all([a, b, c])).every(Boolean)).toBe(true);
    const d = n.demander('donjon');
    expect([d === c, n.demander('paisible') === b, n.demander('titre') === a]).toEqual([true, true, false]);
  });
  it('cesse de fabriquer une nappe dont on ne veut plus', async () => {
    // Chaque regard à la montre coûte une milliseconde : la fabrication prend du temps, on peut l'arrêter en route.
    const vraie = performance.now.bind(performance);
    let cout = 0;
    vi.spyOn(performance, 'now').mockImplementation(() => vraie() + cout++);
    const n = new Nappes(), p = n.demander('grand-etal'), q = n.demander('titre');
    await attendre(60);
    n.laisser('grand-etal'); n.laisser('inconnue');
    // On compare des oui et des non : montrer des millions d'échantillons dans un message d'erreur prendrait des minutes.
    expect((await Promise.all([p, attendre(60_000).then(() => q)])).map(Boolean)).toEqual([false, true]);
    const faits = FauxHorsLigne.tous.length;
    n.laisser('titre');
    expect(n.demander('titre')).toBe(q);
    await n.demander('titre');
    expect(FauxHorsLigne.tous.length).toBe(faits);
  });
});

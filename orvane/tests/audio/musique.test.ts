// La musique et les fonds : fichier ou nappe, silences, reprises, et tout ce qui peut mal tourner.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Ambiances } from '../../src/audio/ambiances';
import type { Banque } from '../../src/audio/banque';
import { Musique, rangerFichiers } from '../../src/audio/musique';
import { Regie } from '../../src/audio/regie';
import { FauxAudio, attendre, cacher, fermerPage, ouvrirPage, toucher } from './faux';

// Les vraies nappes sont essayées dans recettes.test.ts ; ici, vingt secondes de n'importe quoi suffisent, prêtes en une seconde.
const nappes = vi.hoisted(() => ({ demandees: [] as string[], laissees: [] as string[], lenteur: 0 }));
vi.mock('../../src/audio/nappes', async () => {
  const { note } = await import('./faux');
  return { Nappes: class {
    demander = (nom: string) => { nappes.demandees.push(nom); return new Promise(ok => { setTimeout(() => { ok(note(20, 8000)); }, nappes.lenteur); }); };
    laisser = (nom: string) => { nappes.laissees.push(nom); };
  } };
});
afterEach(() => { fermerPage(); nappes.demandees.length = 0; nappes.laissees.length = 0; nappes.lenteur = 0; });

const vide = { prendre: () => null, demander: () => Promise.resolve(null), preparer: () => { /* rien */ }, pause: () => { /* rien */ }, poids: 0 } as unknown as Banque;
/** Un jeu éveillé. `servis` : durée des fichiers qui existent ; `listes` : ceux que la construction a relevés. */
async function jeu(servis: Record<string, number> = {}, o: { listes?: string[]; audio?: boolean; geste?: boolean } = {}): Promise<{ r: Regie; m: Musique; secourir: ReturnType<typeof vi.fn> }> {
  ouvrirPage({ fichiers: servis, audio: o.audio });
  const r = new Regie(), secourir = vi.fn(), m = new Musique(r, { secourir } as unknown as Ambiances, rangerFichiers((o.listes ?? Object.keys(servis)).map(f => `/musiques/${f}.mp3`)));
  r.suiveurs.push(m); r.debloquer(); if (o.audio !== false) r.banque = vide;
  if (o.geste !== false) toucher();
  await attendre(20);
  return { r, m, secourir };
}
const joue = (): string[] => FauxAudio.tous.filter(a => !a.paused).map(a => a.nom!);
const noms = (r: Regie): string[] => [...r.voix].map(v => v.nom);

describe('la musique', () => {
  it('remplace un morceau absent par sa nappe et son fond, sans rien demander au réseau', async () => {
    const { r, m, secourir } = await jeu();
    m.changer('pays-paisible'); await attendre(100);
    expect([FauxAudio.demandes, noms(r), secourir.mock.lastCall, m.etat]).toEqual([[], ['nappe paisible'], ['foret'], 'paisible : nappe']);
    m.changer('paisible'); await attendre(100);
    expect(noms(r)).toEqual(['nappe paisible']);
    // Vingt secondes de musique, un silence, et elle revient.
    await attendre(21_000);
    expect([noms(r), m.etat]).toEqual([[], 'paisible : silence']);
    await attendre(28_000);
    expect(noms(r)).toEqual(['nappe paisible']);
  });
  it('joue le fichier, se tait entre deux passages, puis recommence', async () => {
    const { m, secourir } = await jeu({ titre: 30 });
    m.changer('titre'); await attendre(500);
    expect([FauxAudio.demandes, joue(), secourir.mock.lastCall]).toEqual([['./ressources/musiques/titre.mp3'], ['titre'], [null]]);
    await attendre(30_000);
    expect([joue(), m.etat]).toEqual([[], 'titre : silence']);
    await attendre(8000);
    expect(joue()).toEqual(['titre']);
  });
  it('trouve un fichier nommé comme la zone l’écrit', async () => {
    const { m } = await jeu({ 'pays-sombre': 30 });
    m.changer('sombre'); await attendre(100);
    expect(FauxAudio.demandes).toEqual(['./ressources/musiques/pays-sombre.mp3']);
  });
  it('enchaîne la boucle du combat sans un trou', async () => {
    const { m } = await jeu({ combat: 20 });
    m.changer('combat'); await attendre(300);
    const ensemble: number[] = [];
    for (let i = 0; i < 600; i++) { await attendre(100); ensemble.push(joue().length); }
    // Trois passages en une minute, et chaque fois un peu plus d'une seconde où la fin et le début se recouvrent.
    expect([Math.min(...ensemble), Math.max(...ensemble)]).toEqual([1, 2]);
    expect(ensemble.filter(n => n === 2).length).toBeGreaterThan(30);
    expect(FauxAudio.tous.length).toBeLessThanOrEqual(3);
  });
  it.each([['tout de suite', false], ['après le silence de l’addition', true]])('reprend la musique de la zone où elle en était avant le combat, %s', async (_, silence) => {
    const { m } = await jeu({ paisible: 120, combat: 20 });
    m.changer('pays-paisible'); await attendre(40_000);
    m.changer('combat'); await attendre(15_000);
    expect(joue().every(n => n === 'combat')).toBe(true);
    if (silence) { m.changer(null); await attendre(9000); expect(joue()).toEqual([]); }
    m.changer('pays-paisible'); await attendre(1600);
    const zone = FauxAudio.dernier('paisible')!;
    expect(joue()).toEqual(['paisible']);
    expect(zone.currentTime).toBeGreaterThan(40);
    expect(zone.currentTime).toBeLessThan(43);
    expect(FauxAudio.demandes.filter(u => u.includes('paisible'))).toHaveLength(1);
  });
  it('oublie la zone d’avant si le combat mène ailleurs', async () => {
    const { m } = await jeu({ paisible: 120, combat: 20, sombre: 120 });
    m.changer('paisible'); await attendre(20_000); m.changer('combat'); await attendre(5000); m.changer(null); await attendre(3000);
    m.changer('sombre'); await attendre(3000); m.changer('paisible'); await attendre(3000);
    expect(joue()).toEqual(['paisible']);
    expect(FauxAudio.dernier('paisible')!.currentTime).toBeLessThan(4);
  });
  it('fabrique la nappe avant le premier geste, et la fait partir avec lui', async () => {
    const { r, m } = await jeu({}, { geste: false });
    nappes.lenteur = 1000;
    m.changer('titre'); await attendre(3000);
    expect([nappes.demandees, noms(r)]).toEqual([['titre'], []]);
    toucher(); await attendre(20);
    expect([nappes.demandees, noms(r)]).toEqual([['titre'], ['nappe titre']]);
  });
  it('ne fabrique rien d’avance si la musique est coupée ou si le fichier est là', async () => {
    const muette = await jeu({}, { geste: false });
    muette.r.volumes(0, 0.8); muette.m.changer('titre'); await attendre(3000);
    fermerPage();
    const servie = await jeu({ titre: 30 }, { geste: false });
    servie.m.changer('titre'); await attendre(3000);
    expect([nappes.demandees, FauxAudio.demandes]).toEqual([[], []]);
  });
  it('laisse tomber une nappe de zone dont on ne veut plus, pas celle d’un combat', async () => {
    const { r, m } = await jeu();
    nappes.lenteur = 3000;
    m.changer('titre'); await attendre(500); m.changer('paisible'); await attendre(500);
    expect(nappes.laissees).toEqual(['titre']);
    m.changer('combat'); await attendre(500); m.changer('sauvage'); await attendre(3500);
    expect([nappes.laissees, noms(r)]).toEqual([['titre', 'paisible'], ['nappe sauvage']]);
  });
  it('passe à la nappe si le fichier est abîmé, et le retente cinq minutes plus tard', async () => {
    const { r, m } = await jeu({}, { listes: ['sauvage'] });
    m.changer('sauvage'); await attendre(300);
    expect([FauxAudio.demandes.length, noms(r)]).toEqual([1, ['nappe sauvage']]);
    m.changer(null); await attendre(60_000); m.changer('sauvage'); await attendre(300);
    expect(FauxAudio.demandes).toHaveLength(1);
    m.changer(null); await attendre(300_000); m.changer('sauvage'); await attendre(300);
    expect(FauxAudio.demandes).toHaveLength(2);
  });
  it('attend un geste quand le navigateur refuse de jouer, même après avoir changé d’avis', async () => {
    const { m } = await jeu({ titre: 30, paisible: 30 });
    FauxAudio.refuse = true;
    m.changer('titre'); await attendre(200);
    expect([joue(), m.etat]).toEqual([[], 'titre : attend un geste']);
    m.changer('paisible'); await attendre(2000);
    expect(joue()).toEqual([]);
    FauxAudio.refuse = false; toucher(); await attendre(200);
    expect([joue(), m.etat]).toEqual([['paisible'], 'paisible : fichier']);
  });
  it('oublie ce refus en passant à une nappe', async () => {
    const { m } = await jeu({ titre: 30 });
    FauxAudio.refuse = true;
    m.changer('titre'); await attendre(200); m.changer('sombre'); await attendre(200);
    expect(m.etat).toBe('sombre : nappe');
  });
  it('ne crée jamais plus de quatre éléments audio, même en changeant sans arrêt', async () => {
    const { r, m } = await jeu({ titre: 30, combat: 20, donjon: 30, sauvage: 30 });
    for (let i = 0; i < 60; i++) { m.changer(['titre', 'combat', 'donjon', 'sauvage'][(i * 7) % 4]!); await attendre(20 + (i % 5) * 60); }
    m.changer('titre'); await attendre(3000);
    expect(FauxAudio.tous.length).toBeLessThanOrEqual(4);
    expect([joue(), noms(r)]).toEqual([['titre'], ['musique']]);
  });
  it('s’arrête page cachée ou volume à zéro, et reprend au même endroit', async () => {
    const { r, m } = await jeu({ paisible: 120 });
    m.changer('paisible'); await attendre(10_000);
    const el = FauxAudio.dernier('paisible')!, t = el.currentTime;
    cacher(true); await attendre(30_000);
    expect([joue(), el.currentTime - t < 0.1]).toEqual([[], true]);
    cacher(false); await attendre(1000);
    expect([joue(), el.currentTime - t < 1.2]).toEqual([['paisible'], true]);
    r.volumes(0, 0.8); await attendre(30_000);
    expect(joue()).toEqual([]);
    r.volumes(0.5, 0.8); await attendre(100);
    expect([joue(), el.currentTime - t < 2]).toEqual([['paisible'], true]);
  });
  it('se tait quand on le lui demande', async () => {
    const { r, m } = await jeu({ titre: 30 });
    m.changer('titre'); await attendre(1000); m.changer(null); await attendre(2000);
    expect([joue(), noms(r), m.etat]).toEqual([[], [], 'rien']);
  });
  it('règle le volume de l’élément lui-même là où Web Audio manque', async () => {
    const { r, m } = await jeu({ titre: 30 }, { audio: false });
    m.changer('titre'); await attendre(3000);
    const el = FauxAudio.dernier('titre')!;
    expect(joue()).toEqual(['titre']);
    expect(el.volume).toBeCloseTo(0.5 * 0.36, 2);
    r.volumes(1, 1); await attendre(200);
    expect(el.volume).toBeCloseTo(0.5, 2);
  });
});

describe('les fonds', () => {
  async function monde(): Promise<{ r: Regie; a: Ambiances }> {
    const { r } = await jeu(), a = new Ambiances(r);
    r.suiveurs.push(a);
    return { r, a };
  }
  it('accepte un nom ou un style de carte, et ne se plaint qu’une fois d’un inconnu', async () => {
    const { r, a } = await monde(), dit = vi.spyOn(console, 'warn').mockImplementation(() => { /* muet */ });
    a.demander('cote'); await attendre(3000);
    expect([a.enCours, noms(r)]).toEqual(['mer', ['fond mer']]);
    a.demander('zinzin'); a.demander(null); a.demander('zinzin'); await attendre(3000);
    expect([a.enCours, noms(r), dit.mock.calls.length]).toEqual([null, [], 1]);
  });
  it('préfère la demande de la scène au fond de la nappe', async () => {
    const { a } = await monde();
    a.secourir('foret'); expect(a.enCours).toBe('foret');
    a.demander('grotte'); expect(a.enCours).toBe('grotte');
    a.demander(null); expect(a.enCours).toBe('foret');
    a.secourir(null); expect(a.enCours).toBeNull();
  });
  it('change la forêt à la tombée du jour, pas la grotte', async () => {
    const { a } = await monde();
    a.demander('foret'); a.regler('nuit'); expect(a.enCours).toBe('foret#nuit');
    a.regler('aube'); expect(a.enCours).toBe('foret');
    a.demander('grotte'); a.regler('nuit'); expect(a.enCours).toBe('grotte');
  });
  it('fait passer de temps en temps un oiseau, mais pas page cachée ni sons coupés', async () => {
    const { r, a } = await monde();
    let passages = 0;
    const vrai = r.passer.bind(r);
    r.passer = (...x) => { passages++; vrai(...x); };
    a.demander('foret'); await attendre(90_000);
    expect(passages).toBeGreaterThan(2);
    // Page cachée, le fond reste posé là où il est : au retour, c'est la même voix.
    const [fond] = [...r.voix].filter(v => v.priorite === 9);
    cacher(true); passages = 0; await attendre(90_000);
    expect(a.enCours).toBe('foret');
    cacher(false); expect(r.voix.has(fond!)).toBe(true);
    r.volumes(0.5, 0); await attendre(90_000);
    expect([passages, a.enCours]).toEqual([0, null]);
  });
});

describe('le module entier', () => {
  it('se charge et s’appelle hors d’un navigateur sans rien casser', async () => {
    const { son } = await import('../../src/audio');
    son.volumes(0.5, 0.5); son.debloquer(); son.musique('titre'); son.ambiance('foret'); son.moment('nuit'); son.preparer('combat', 'boss');
    son.jouer('toucher'); son.jouer(null); son.jouer(son.effetPour({ type: 'pret', id: 'a' }), { delai: 100 }); son.ambiance(null); son.musique(null);
    expect(son.etat()).toEqual({ contexte: 'aucun', voix: [], musique: 'rien', ambiance: null, memoire: 0 });
  });
});

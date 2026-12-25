// Le bruit des combats : tout événement a une réponse, et les cas particuliers disent la bonne chose.
import { describe, expect, it, test } from 'vitest';
import { effetPour } from '../../src/audio/evenements';
import { EFFETS } from '../../src/audio/manifeste';
import { effetsDeBoss } from '../combat/effets-de-boss';
import type { Addition, AnnonceBoss, Evenement } from '../../src/combat/types';

/** Les champs de l'événement `T` (plusieurs noms peuvent partager une forme). */
type De<T extends Evenement['type'], E = Evenement> = E extends { type: infer U } ? (T extends U ? Omit<E, 'type'> : never) : never;
const c = [3, 4] as [number, number], gens = { source: 'a', cible: 'b' };
/** Un exemple de chaque : la compilation échoue si un événement nouveau n'y est pas. */
const EXEMPLES: { readonly [T in Evenement['type']]: De<T> } = {
  placement: { id: 'a', case: c }, rejoint: { id: 'a' }, pret: { id: 'a' }, debut: { frise: ['a', 'b'], depart: 0, commande: null, minuteur: { actif: true, duree: 30 } }, manche: { n: 1 }, 'heure-de-pointe': { pct: 10, debut: true },
  tour: { id: 'a', manche: 1, cm: 6, pas: 3, retraits: { cm: 0, pas: 0 }, minuteur: 30 }, 'fin-tour': { id: 'a' }, deplacement: { id: 'a', chemin: [c] }, rideau: { id: 'a', case: c, cmPerdus: 1, pasPerdus: 1 },
  bute: { id: 'a', case: c }, revele: { id: 'a', case: c }, lancer: { id: 'a', sortId: 's', nom: 'Sort', element: 'F', case: c, maitre: false, cm: 3 },
  degats: { ...gens, valeur: 10, absorbe: 0, perdu: 10, entame: 0, victuailles: 90, max: 100, element: 'E', maitre: false, sortId: 's' }, soin: { ...gens, valeur: 5, brut: 5, maitre: false, victuailles: 95, max: 100, sortId: 's' },
  bouclier: { ...gens, valeur: 10, total: 10, tours: 2 }, pousse: { ...gens, chemin: [c] }, attire: { ...gens, chemin: [c] }, ramene: { ...gens, chemin: [c] }, ecrasement: { ...gens, cases: 2, valeur: 12, heurte: null },
  resiste: { cible: 'b', etat: 'derobe' }, bond: { id: 'a', de: c, vers: c }, echange: { id: 'a', avec: 'b', de: c, vers: c }, 'dans-le-dos': { id: 'a', cible: 'b', de: c, vers: c },
  etat: { action: 'pose', cible: 'b', etat: 'derobe', tours: 2, couches: 1, source: 'a' }, retrait: { cible: 'b', quoi: 'cm', n: 1, demande: 2 }, bonus: { action: 'pose', cible: 'b', carac: 'cm', valeur: 10, tours: 2 },
  'gain-cm': { cible: 'a', n: 1, cause: null }, entame: { cible: 'b', part: 0.1, tours: 2 }, rebond: { de: 'b', vers: 'd', case: c, n: 1 }, renforce: { id: 'a', quoi: 'x', valeur: 1, tours: 2, fois: 1 }, maree: { id: 'a', etat: 'maree-haute' },
  pose: { objet: 'o', quoi: 'piege', case: c, cases: [c], poseur: 'a', camp: 'artisans', tours: 3, cache: true, entite: null, sortId: 's' }, cuisson: { objet: 'o', reste: 1 }, declenchement: { objet: 'o', quoi: 'piege', case: c },
  disparait: { objet: 'o', quoi: 'piege', entite: null, raison: 'temps', poseur: 'a', camp: 'artisans' }, invoque: { id: 'i', maitre: 'a', nom: 'Pâton', case: c, victuailles: 10, dessin: null }, tombe: { id: 'b', genre: 'monstre', case: c, par: 'a' },
  objet: { id: 'a', ref: 'pain', reste: 1, cm: 2 }, absent: { id: 'a', n: 1, max: null }, quitte: { id: 'a' }, commande: { commande: 'c' },
  'boss-phase': { phase: 2, nom: 'Soldes', annonce: '' }, 'boss-annonce': { annonce: {} as AnnonceBoss }, 'boss-jauges': { jauges: [], consigne: '' }, 'boss-effet': { effet: 'soldes' }, apparition: { id: 'm', case: c },
  fin: { vainqueur: 'artisans', manche: 5, addition: {} as Addition }
};
const un = <T extends Evenement['type']>(type: T, plus: Partial<De<T>> = {}): string | null => effetPour({ type, ...EXEMPLES[type], ...plus } as unknown as Evenement);

describe('le bruit d’un événement', () => {
  test.each(Object.keys(EXEMPLES) as Evenement['type'][])('« %s » rend un bruitage du catalogue ou rien', type => { const r = un(type); if (r !== null) expect(r in EFFETS).toBe(true); });
  it('suit l’élément du sort, et le coup de maître passe devant', () => {
    expect((['F', 'E', 'T', 'S', 'C', 'N'] as const).map(element => un('lancer', { element }))).toEqual(['lancer-flambee', 'lancer-eaudace', 'lancer-terroir', 'lancer-souffle', 'lancer-eclair', 'lancer-neutre']);
    expect((['F', 'E', 'T', 'S', 'C', 'N'] as const).map(element => un('degats', { element }))).toEqual(['impact-flambee', 'impact-eaudace', 'impact-terroir', 'impact-souffle', 'impact-eclair', 'impact-neutre']);
    expect(un('lancer', { maitre: true })).toBe('coup-de-maitre');
  });
  it('distingue le coup qui passe, celui qu’on arrête et celui qu’on a déjà entendu', () => { expect([un('degats'), un('degats', { perdu: 0 }), un('degats', { ecrasement: true })]).toEqual(['impact-eaudace', 'parade', null]); });
  it('ne trahit pas un piège ennemi', () => { expect([un('pose'), un('pose', { camp: 'monstres' }), un('pose', { camp: 'monstres', cache: false })]).toEqual(['piege-pose', null, 'piege-pose']); });
  it('marche sur le bon sol', () => { expect(effetPour({ type: 'deplacement', id: 'a', chemin: [c, c] }, 'monts-d-or-planches')).toBe('pas-bois'); });
  it('fête la victoire, plaint la défaite, se réjouit d’un bien et regrette un mal', () => {
    expect([un('fin'), un('fin', { vainqueur: 'monstres' })]).toEqual(['victoire', 'defaite']);
    expect([un('etat'), un('etat', { action: 'fini' }), un('bonus'), un('bonus', { valeur: -5 })]).toEqual(['bonus', null, 'bonus', 'malus']);
  });
  it('chaque effet que joue un boss a son bruit à lui', () => {
    const noms = effetsDeBoss(); expect(noms.length).toBeGreaterThan(180);
    expect(noms.filter(effet => un('boss-effet', { effet }) === 'lancer-neutre')).toEqual([]);
    expect(['terre-barrage', 'choc-barrage', 'envol-moineau', 'recharge-ventre', 'ding-tirage'].map(effet => un('boss-effet', { effet }))).toEqual(['impact-terroir', 'choc', 'bond', 'soin', 'tour']);
  });
  it('trouve un bruit aux effets de boss, même inconnus', () => { expect(['soldes', 'rugissement', 'vague-de-lait', 'ruee', 'jamais-vu', 'soin'].map(effet => un('boss-effet', { effet }))).toEqual(['boss-rire', 'boss-grondement', 'impact-eaudace', 'choc', 'lancer-neutre', null]); });
  it('laisse passer sans bruit un événement qu’il ne connaît pas', () => { expect(effetPour({ type: 'nouveaute' } as unknown as Evenement)).toBeNull(); });
});

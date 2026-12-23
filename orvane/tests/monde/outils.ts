// Aides communes aux essais du monde. Les vérifications sont réécrites ici sans rien prendre au générateur : il ne se juge pas lui-même.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { coutAffinite } from '../../src/combat/artisan';
import { D, installer } from '../../src/donnees';
import type { Contenu } from '../../src/donnees/charge';
import type { Detail } from '../../src/monde/generateur';
import { xDe, yDe } from '../../src/monde/generateur/geometrie';
import { systeme } from '../../src/systeme';
import type { CarteJouable } from '../../src/types/api';
import type { Case } from '../../src/types/commun';
import type { Compte } from '../../src/types/etat';
import { contenuEssai } from './zones';

/** Installe les zones d'essai (toutes, ou quelques-unes), avec les vraies courbes. `retoucher` change le contenu avant de l'installer. */
export function installerEssai(seulement?: readonly string[], retoucher?: (c: Contenu) => void): Contenu {
  const c = contenuEssai(seulement);
  c.courbes = JSON.parse(readFileSync(fileURLToPath(new URL('../../donnees/communs/courbes.json', import.meta.url)), 'utf8')) as Contenu['courbes'];
  retoucher?.(c);
  installer(c);
  return c;
}

const CLASSES = ['bouchevalier', 'fromagicien', 'merlanceur', 'patissorcier'] as const;
/** Un compte dont la brigade compte un artisan par niveau donné. */
export function compteDe(...niveaux: number[]): Compte {
  const compte = systeme.nouveauCompte();
  niveaux.forEach((niveau, k) => systeme.creerArtisan(compte, { nom: `Artisan ${'abcd'[k]}`, classe: CLASSES[k]!, niveau, apparence: { sexe: 'f', peau: '#eeccaa', cheveux: '#333333', yeux: '#333333', tenue: ['#ffffff', '#ffffff', '#ffffff'] } }));
  systeme.definirBrigade(compte, compte.artisans.map(a => a.id));
  return compte;
}

/** Une brigade habillée comme le prévoit la courbe de son niveau : deux tiers des points dans une affinité, le reste en Victuailles. */
export function compteHabille(...niveaux: number[]): Compte {
  const compte = compteDe(...niveaux);
  for (const a of compte.artisans) {
    const points = 5 * (a.niveau - 1), eq = D.courbes.EQUIPEMENT[a.niveau]!;
    let n = 0;
    while (coutAffinite(n + 1) <= points * 2 / 3) n++;
    // Pas d'objets dans le monde d'essai : ce qu'apporte l'équipement est ajouté au capital
    a.capital = { affinites: { ...a.capital.affinites, T: n + eq.affinite }, victuailles: points - coutAffinite(n) + eq.victuailles };
  }
  return compte;
}

export const cle = (c: Case): string => `${c[0]},${c[1]}`;
export const terrain = (c: CarteJouable, [x, y]: Case): string => c.terrain[y]?.[x] ?? 'vide';
export const PAS: readonly Case[] = [[1, 0], [0, 1], [-1, 0], [0, -1]];

/** Les cases où l'on marche, atteintes depuis une case, sans passer par `bouchees`. */
export function atteintes(c: CarteJouable, de: Case, bouchees: ReadonlySet<string> = new Set()): Set<string> {
  const vues = new Set<string>(), file: Case[] = [];
  const voir = (q: Case): void => { if (terrain(c, q) === 'sol' && !vues.has(cle(q)) && !bouchees.has(cle(q))) { vues.add(cle(q)); file.push(q); } };
  voir(de);
  for (let k = 0; k < file.length; k++) for (const [dx, dy] of PAS) voir([file[k]![0] + dx, file[k]![1] + dy]);
  return vues;
}
export const toutesLesCases = (c: CarteJouable, quoi: string): Case[] => c.terrain.flatMap((l, y) => l.flatMap((t, x) => (t === quoi ? [[x, y] as Case] : [])));

/** Les cases que couvre un décor. */
export function couvre(d: CarteJouable['decors'][number]): Case[] {
  const [ex, ey] = d.emprise ?? [1, 1];
  return Array.from({ length: ex * ey }, (_, k) => [d.case[0] - (k % ex), d.case[1] - Math.floor(k / ex)] as Case);
}

/** Part d'une chose (largeur × hauteur, en unités monde) posée sur une case que cachent les décors hauts dressés devant elle, mesurée point par point comme à l'écran. */
export function partCachee({ carte, ebauche }: Detail, [x, y]: Case, largeur: number, hauteur: number): number {
  const sol = (a: number, b: number): number => (carte.relief[b]?.[a] ?? 0) * 14, X = (x - y) * 32, Y = (x + y) * 16 - sol(x, y);
  const hauts = ebauche.t.poses.flatMap(p => {
    if (!p || p.hauteur * p.echelle < 0.7) return [];
    const [a, b] = [xDe(p.i), yDe(p.i)], h = p.hauteur * p.echelle * 64, large = p.ex > 1 || p.ey > 1;
    if (a + b <= x + y) return [];
    const l = large ? (p.ex + p.ey) * 29 : p.genre === 'arbre' ? Math.max(44, h * 0.75) : p.genre === 'lampe' ? 20 : p.genre === 'colonne' ? 34 : 58 * p.echelle;
    return [{ x: (a - b - (p.ex - p.ey) / 2) * 32, pied: (a + b) * 16 + 6 - sol(a, b), h, l, tronc: p.genre === 'arbre' && !large ? h * 0.3 : 0 }];
  });
  let n = 0;
  for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) {
    const px = X + largeur * ((i + 0.5) / 6 - 0.5), py = Y + 4 - hauteur * (j + 0.5) / 6;
    if (hauts.some(q => py < q.pied && py > q.pied - q.h && Math.abs(px - q.x) < (py > q.pied - q.tronc ? 5 : q.l / 2))) n++;
  }
  return n / 36;
}

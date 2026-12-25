// Le sens d'un pion qui marche : quatre dessins pour huit directions, sans se retourner à chaque pas.
import { describe, expect, it, vi } from 'vitest';
vi.mock('phaser', () => ({ default: {}, Scene: class {}, GameObjects: {}, Textures: {}, Math: {}, Renderer: {}, Display: {}, Geom: {} }));
import { directionPas } from '../../src/rendu/pion';
import type { Case, Direction } from '../../src/types/commun';

const pas = (dx: number, dy: number, avant: Direction): Direction => directionPas([5, 5], [5 + dx, 5 + dy], avant);
const TOUTES: Direction[] = ['SE', 'SO', 'NO', 'NE'];

describe('le sens de la marche', () => {
  it('suit les quatre côtés de la case, d\'où qu\'on vienne', () => {
    for (const avant of TOUTES) for (const [dx, dy, sens] of [[1, 0, 'SE'], [0, 1, 'SO'], [-1, 0, 'NO'], [0, -1, 'NE']] as const) expect(pas(dx, dy, avant)).toBe(sens);
  });

  it('en biais, garde le côté qu\'il montrait', () => {
    // Vers le bas et vers le haut de l'écran
    expect(TOUTES.map(d => pas(1, 1, d))).toEqual(['SE', 'SO', 'SO', 'SE']);
    expect(TOUTES.map(d => pas(-1, -1, d))).toEqual(['NE', 'NO', 'NO', 'NE']);
    // Vers la droite et vers la gauche
    expect(TOUTES.map(d => pas(1, -1, d))).toEqual(['SE', 'SE', 'NE', 'NE']);
    expect(TOUTES.map(d => pas(-1, 1, d))).toEqual(['SO', 'SO', 'NO', 'NO']);
  });

  it('ne se retourne pas quand un chemin alterne pas droits et pas en biais', () => {
    const chemin: Case[] = [[0, 0], [1, 1], [2, 1], [3, 2], [4, 2], [5, 3], [6, 3]]; let sens: Direction = 'NO', tours = 0;
    for (let k = 1; k < chemin.length; k++) { const s = directionPas(chemin[k - 1]!, chemin[k]!, sens); if (s !== sens) tours++; sens = s; }
    expect(sens).toBe('SE'); expect(tours).toBeLessThanOrEqual(2);
  });
});

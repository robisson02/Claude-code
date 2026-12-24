// Bruitages de l'exploration : les pas selon le sol, la récolte de chaque métier, la porte, le four, le coffre.
import type { Atelier } from '../atelier';
import { celesta, kalimba } from '../instruments';
import type { Recettes } from './index';

/** Le poids du marcheur : un appui sourd, à peine audible sur un téléphone, qui donne du corps. */
const appui = (a: Atelier, t: number, g: number, f = 190): void => a.bruit({ t, couleur: 'brun', g, a: 0.006, r: 0.022, filtres: [['lowpass', f]] });
/** Deux temps du pas : le talon, puis la pointe. */
const deuxTemps = (x: number): number => Math.max(Math.exp(-((x - 0.16) ** 2) / 0.012), 0.75 * Math.exp(-((x - 0.62) ** 2) / 0.02));
/** Un pied gauche, un pied droit. */
const cote = (v: number): number => (v % 2 ? 1.06 : 0.95);

/** Une feuille, une tige, un épi qu'on froisse. */
function froisser(a: Atelier, t: number, d: number, n: number, g: number, f = 2900): void {
  a.grains({ t, genre: 'paille', d, n, f: [1000, 4000], tient: [0.0015, 0.007], g, filtres: [['bandpass', f, 0.7], ['lowpass', 6200]] });
}

export const EXPLORATION: Recettes<'exploration'> = {
  'pas-herbe': { d: 0.4, faire(a, v) {
    appui(a, 0.01, 0.8);
    a.grains({ genre: 'paille', d: 0.19, n: 80, f: [1000, 4000], tient: [0.0015, 0.006], profil: deuxTemps, g: 0.7, filtres: [['bandpass', 2500 * cote(v), 0.6], ['lowpass', 5400]] });
    a.bruit({ couleur: 'rose', g: 0.4, env: [[0, 0], [0.025, 1], [0.06, 0.35], [0.11, 0.7], [0.2, 0]], tremble: [60, 0.7], filtres: [['bandpass', 1500 * cote(v), 0.9]] });
  } },
  'pas-pierre': { d: 0.35, faire(a, v) {
    const f = a.environ(560, 0.06) * cote(v);
    a.frappe('bois', { t: 0.004, f, g: 0.8, duree: 0.6, eclat: 0.6, contact: 0.8 });
    a.frappe('pierre', { t: 0.004, f: 1050 * cote(v), g: 0.35, eclat: 0.7 });
    appui(a, 0, 0.7);
    a.frappe('bois', { t: 0.004 + a.entre(0.058, 0.075), f: f * 1.22, g: 0.3, duree: 0.5, eclat: 0.5 });
    a.grains({ t: 0.03, d: 0.09, n: 9, f: [1500, 3600], tient: [0.0006, 0.0018], g: 0.14 });
    a.piece(0.16, 0.16, 2600);
  } },
  'pas-bois': { d: 0.45, faire(a, v) {
    const f = a.environ(172, 0.05) * cote(v);
    a.frappe('planche', { t: 0.003, f, g: 0.8, eclat: 0.85, contact: 0.7 });
    a.frappe('bois', { t: 0.003, f: f * 3.1, g: 0.5, duree: 0.75, eclat: 0.5 });
    a.frappe('planche', { t: 0.003 + a.entre(0.066, 0.084), f: f * 1.18, g: 0.38, eclat: 0.6, duree: 0.8 });
    appui(a, 0, 0.5);
    if (v === 2) a.frottement({ t: 0.06, d: 0.1, cadence: [[0, 90], [0.1, 150]], g: 0.05, a: 0.03, r: 0.02, filtres: [['bandpass', 780, 5]] });
    a.piece(0.2, 0.16, 2200);
  } },
  'pas-sable': { d: 0.45, faire(a, v) {
    appui(a, 0.01, 0.6, 160);
    a.bruit({ g: 0.6, env: [[0, 0], [0.03, 0.9], [0.075, 0.4], [0.12, 0.75], [0.17, 0.3], [0.27, 0]], tremble: [130, 0.75], filtres: [['bandpass', [[0, 1300 * cote(v)], [0.1, 2100 * cote(v)], [0.27, 1500]], 0.75], ['lowpass', 5000]] });
    a.grains({ d: 0.22, n: 70, f: [1400, 4200], tient: [0.0004, 0.0014], profil: deuxTemps, g: 0.4 });
  } },
  'pas-neige': { d: 0.5, faire(a, v) {
    appui(a, 0.015, 0.7);
    // La neige qui se tasse : des dizaines de petites cassures serrées, un peu creuses.
    const creux = a.corps([[620 * cote(v), 1.6, 1], [1250 * cote(v), 1.8, 0.9], [2300, 1.4, 0.55]]);
    a.grains({ d: 0.2, n: 150, f: [500, 2600], tient: [0.0008, 0.0035], profil: x => Math.sin(Math.PI * Math.min(1, x * 1.05)) ** 1.5, ecart: 1.3, g: 0.9, vers: creux });
    a.bruit({ couleur: 'rose', g: 0.35, env: [[0, 0], [0.06, 1], [0.14, 0.7], [0.24, 0]], tremble: [85, 0.8], filtres: [['bandpass', 1100, 0.9]] });
  } },
  'pas-eau': { d: 0.6, faire(a, v) {
    a.bruit({ g: 0.6, a: 0.008, r: 0.035, filtres: [['bandpass', [[0, 700], [0.05, 1700 * cote(v)], [0.2, 900]], 0.8], ['lowpass', 4200]] });
    a.bruit({ t: 0.05, g: 0.25, a: 0.02, r: 0.05, tremble: [50, 0.7], filtres: [['bandpass', 2600, 0.9]] });
    a.grains({ t: 0.02, genre: 'bulle', d: 0.24, n: 9, f: [480, 1700], tient: [0.006, 0.02], profil: x => 1 - x * 0.8, g: 0.6 });
    a.ton({ t: 0.01, f: [[0, 170], [0.07, 330 * cote(v)]], g: 0.35, a: 0.008, r: 0.025 });
    a.piece(0.16, 0.12);
  } },

  'recolte-moissonneur': { d: 1, faire(a) {
    const fauche = (t: number, k: number, g: number): void => {
      a.bruit({ t, g: 0.5 * g, env: [[0, 0], [0.09, 0.4], [0.15, 1], [0.24, 0]], filtres: [['bandpass', [[0, 900 * k], [0.15, 2600 * k], [0.24, 1500 * k]], 1.6], ['lowpass', 5600]] });
      a.frappe('lame', { t: t + 0.13, f: 1420 * k, g: 0.05 * g, duree: 0.5, eclat: 0.5, contact: 0 });
      froisser(a, t + 0.13, 0.2, 90, 0.8 * g, 2300);
      a.bruit({ t: t + 0.12, couleur: 'rose', g: 0.45 * g, a: 0.02, r: 0.05, tremble: [80, 0.8], filtres: [['bandpass', 1200, 0.8]] });
    };
    fauche(0, 1, 0.85); fauche(0.36, 1.1, 1);
    a.piece(0.16, 0.08);
  } },
  'recolte-cueilleur': { d: 1, faire(a) {
    froisser(a, 0, 0.26, 70, 0.55, 2700);
    a.bruit({ couleur: 'rose', g: 0.22, env: [[0, 0], [0.1, 1], [0.27, 0]], tremble: [30, 0.8], filtres: [['bandpass', 1500, 0.8]] });
    // la tige
    a.frappe('bois', { t: 0.29, f: 1180, g: 0.42, duree: 0.4, eclat: 0.8, contact: 0.9 });
    a.grains({ t: 0.283, d: 0.024, n: 7, f: [1300, 3200], tient: [0.001, 0.003], g: 0.3 });
    // le fruit dans l'osier
    a.frappe('pate', { t: 0.52, f: 205, g: 0.8, eclat: 0.9, contact: 0.6 });
    a.frappe('planche', { t: 0.522, f: 330, g: 0.28, duree: 0.6 });
    a.frottement({ t: 0.53, d: 0.12, cadence: [[0, 160], [0.12, 90]], jeu: 0.4, g: 0.1, a: 0.01, r: 0.03, filtres: [['bandpass', 1150, 3]] });
    a.frappe('pate', { t: 0.63, f: 230, g: 0.25, eclat: 0.7, contact: 0.5 });
    a.piece(0.14, 0.12);
  } },
  'recolte-pecheur': { d: 1.5, faire(a) {
    // le cliquet du moulinet, qui ralentit
    let t = 0;
    for (let i = 0; i < 15; i++) { a.frappe('ferblanc', { t, f: 1500 * (i % 2 ? 1.07 : 1), g: 0.26 * (0.75 + 0.25 * Math.sin(i)), duree: 0.28, eclat: 0.6, contact: 0.7 }); t += 0.026 + i * 0.0017; }
    a.bruit({ g: 0.07, env: [[0, 0], [0.05, 1], [0.4, 0.8], [0.52, 0]], filtres: [['bandpass', [[0, 3400], [0.5, 2300]], 3]] });
    // le bouchon plonge
    a.ton({ t: 0.62, f: [[0, 260], [0.03, 215], [0.1, 520]], g: 0.75, a: 0.004, r: 0.032 });
    a.bruit({ t: 0.615, g: 0.4, a: 0.003, r: 0.03, filtres: [['bandpass', [[0, 1000], [0.08, 2200]], 0.8]] });
    a.grains({ t: 0.66, genre: 'bulle', d: 0.4, n: 12, f: [520, 1900], tient: [0.006, 0.02], profil: x => (1 - x) ** 1.4, g: 0.5 });
    a.piece(0.22, 0.16);
  } },
  'recolte-saunier': { d: 1.3, faire(a) {
    a.frappe('pierre', { f: 1000, g: 1, duree: 1.4 });
    a.frappe('lame', { f: 1250, g: 0.26, duree: 0.4, eclat: 0.8 });
    a.frappe('terre', { f: 230, g: 0.6 });
    a.grains({ t: 0.03, genre: 'verre', d: 0.62, n: 34, f: [1700, 4300], tient: [0.008, 0.035], profil: x => Math.exp(-3 * x), g: 0.5, filtres: [['lowpass', 6500]] });
    a.grains({ t: 0.02, d: 0.5, n: 60, f: [900, 3600], tient: [0.0006, 0.003], profil: x => Math.exp(-3.4 * x), g: 0.5 });
    a.piece(0.22, 0.14);
  } },
  'recolte-bucheron': { d: 1.2, faire(a) {
    const coup = (t: number, g: number, k: number): void => {
      a.frappe('planche', { t, f: 172 * k, g: 0.9 * g, eclat: 1, contact: 1 });
      a.frappe('bois', { t, f: 470 * k, g: 0.8 * g, duree: 1.1, eclat: 0.9 });
      a.grains({ t: t + 0.002, d: 0.05, n: 16, f: [1100, 3600], tient: [0.0008, 0.004], profil: x => 1 - x, g: 0.6 * g });
    };
    coup(0, 0.8, 1); coup(0.33, 1, 1.08);
    // l'éclat qui retombe
    a.frappe('bois', { t: 0.58, f: 1180, g: 0.2, duree: 0.6, eclat: 0.6 }); a.frappe('bois', { t: 0.655, f: 1320, g: 0.12, duree: 0.5, eclat: 0.6 }); a.frappe('bois', { t: 0.7, f: 1260, g: 0.07, duree: 0.5, eclat: 0.6 });
    a.piece(0.32, 0.16, 2400);
  } },

  'trot': { d: 0.4, faire(a, v) {
    const f = a.environ(610, 0.05) * cote(v), t = 0.003 + a.entre(0.062, 0.078);
    a.frappe('bois', { t: 0.003, f, g: 0.85, duree: 0.55, eclat: 0.45, contact: 0.7 });
    a.frappe('bois', { t, f: f * 0.8, g: 0.62, duree: 0.55, eclat: 0.4, contact: 0.55 });
    appui(a, 0, 0.6, 170); appui(a, t, 0.45, 170);
    a.grains({ t: 0.02, d: 0.12, n: 9, f: [1300, 3000], tient: [0.0006, 0.002], g: 0.1 });
    a.piece(0.15, 0.14, 2400);
  } },
  'roues': { d: 0.5, faire(a, v) {
    a.frappe('planche', { t: 0.004, f: a.environ(210, 0.06) * cote(v), g: 0.6, eclat: 0.6, duree: 0.6 });
    a.frappe('bois', { t: 0.004 + a.entre(0.05, 0.08), f: a.environ(520, 0.08), g: 0.35, duree: 0.4, eclat: 0.5 });
    a.grains({ t: 0.01, d: 0.24, n: 26, f: [500, 1900], tient: [0.001, 0.004], profil: x => 1 - x, g: 0.32 });
    // l'essieu
    if (v % 2) a.frottement({ t: 0.06, d: 0.16, cadence: [[0, 170], [0.16, 260]], g: 0.07, a: 0.04, r: 0.03, filtres: [['bandpass', 1150, 6]] });
    a.piece(0.16, 0.12, 2200);
  } },
  'calin': { d: 0.6, faire(a, v) {
    const k = [1, 1.12, 0.9][v % 3]!;
    ([[0, 1], [0.13, 1.16]] as const).forEach(([t, h], i) => {
      a.ton({ t, onde: 'triangle', f: [[0, 640 * k * h], [0.05, 1080 * k * h], [0.11, 880 * k * h]], g: 0.6 - 0.12 * i, a: 0.012, m: 0.05, r: 0.026 });
      a.bruit({ t, g: 0.05, a: 0.01, r: 0.03, filtres: [['bandpass', 2600, 1.2]] });
    });
    a.piece(0.2, 0.16, 3000);
  } },

  'porte': { d: 1.5, faire(a) {
    a.frappe('ferblanc', { f: 820, g: 0.4, duree: 0.6, eclat: 0.7 });
    a.frappe('fonte', { t: 0.045, f: 610, g: 0.35, duree: 0.5, eclat: 0.6 });
    // le gond : accroche et lâche, dans le corps de la porte
    const porte = a.corps([[330, 7, 1], [610, 9, 0.9], [1020, 10, 0.55], [1650, 10, 0.22]]);
    a.frottement({ t: 0.14, d: 0.5, cadence: [[0, 48], [0.16, 105], [0.34, 86], [0.5, 150]], jeu: 0.1, g: 0.5, env: [[0, 0], [0.06, 0.7], [0.2, 1], [0.36, 0.7], [0.5, 0]], vers: porte });
    a.bruit({ t: 0.16, couleur: 'rose', g: 0.1, env: [[0, 0], [0.2, 1], [0.5, 0]], filtres: [['bandpass', 700, 0.7]] });
    a.frappe('planche', { t: 0.76, f: 118, g: 1, duree: 1.2, eclat: 0.8, contact: 0.7 });
    a.frappe('bois', { t: 0.764, f: 390, g: 0.35, eclat: 0.5 });
    a.piece(0.4, 0.2, 2000);
  } },
  'four': { d: 2.3, stereo: true, faire(a) {
    // la porte de fonte
    a.frappe('fonte', { f: 330, g: 0.55, duree: 1.3, eclat: 0.7 }); a.frappe('fonte', { t: 0.09, f: 365, g: 0.3, duree: 1, eclat: 0.6 });
    // la flamme qui prend
    a.bruit({ t: 0.3, couleur: 'rose', g: 0.95, env: [[0, 0], [0.09, 0.8], [0.16, 1], [0.38, 0.5], [0.8, 0.3], [1.5, 0]], tremble: [13, 0.5], filtres: [['lowpass', [[0, 260], [0.13, 2300], [0.45, 800], [1.5, 420]]], ['highpass', 70]] });
    a.ton({ t: 0.32, f: [[0, 95], [0.25, 62]], g: 0.45, a: 0.04, r: 0.11 });
    a.bruit({ t: 0.42, g: 0.1, env: [[0, 0], [0.15, 1], [1.3, 0]], tremble: [22, 0.8], filtres: [['bandpass', 2700, 0.6]] });
    a.grains({ t: 0.42, d: 1.2, n: 34, f: [900, 3600], tient: [0.0008, 0.0045], ecart: 3, g: 0.6, pan: 0.2 });
    a.piece(0.45, 0.2, 2200);
  } },
  'coffre': { d: 1.8, stereo: true, faire(a) {
    a.frappe('ferblanc', { f: 760, g: 0.55, duree: 0.8, eclat: 0.8 }); a.frappe('fonte', { t: 0.05, f: 520, g: 0.45, duree: 0.7, eclat: 0.6 });
    const couvercle = a.corps([[420, 8, 1], [790, 9, 0.7], [1300, 10, 0.35]]);
    a.frottement({ t: 0.13, d: 0.3, cadence: [[0, 60], [0.3, 170]], jeu: 0.12, g: 0.36, env: [[0, 0], [0.08, 0.8], [0.24, 1], [0.3, 0]], vers: couvercle });
    a.frappe('planche', { t: 0.43, f: 170, g: 0.55, eclat: 0.6 });
    ([[0.44, 're5', -0.3], [0.51, 'fa#5', 0], [0.58, 'la5', 0.3], [0.68, 're6', 0.1]] as const).forEach(([t, f, pan], i) => { celesta(a, { t, f, g: 0.2 + i * 0.03, pan }); kalimba(a, { t, f, g: 0.16, pan }); });
    a.grains({ t: 0.5, genre: 'verre', d: 0.7, n: 16, f: [2300, 4600], tient: [0.02, 0.06], g: 0.12, pan: -0.2 });
    a.piece(0.7, 0.26, 3600);
  } }
};

// Bruitages du combat : la conduite du tour, les cinq éléments (et le neutre), les gestes.
import type { Atelier } from '../atelier';
import { celesta, cor, flute, kalimba, marimba, sonnette } from '../instruments';
import type { Recettes } from './index';

const retombe = (k: number) => (x: number): number => Math.exp(-k * x);

/** De la croûte qui casse : une nuée de petites fractures dans une miche creuse. */
function croustiller(a: Atelier, t: number, d: number, n: number, g: number, k = 3): void {
  const mie = a.corps([[780, 1.1, 1], [1900, 1.2, 0.85], [3500, 1.5, 0.35]]);
  a.grains({ t, d, n, f: [600, 3900], tient: [0.0006, 0.0034], profil: retombe(k), ecart: 1.8, g, vers: mie });
}
/** Un coup de vent : bruit étroit qui monte puis redescend. */
function filer(a: Atelier, t: number, d: number, de: number, haut: number, g: number, q = 1.4, pan = 0): void {
  a.bruit({ t, couleur: 'rose', g, pan, env: [[0, 0], [d * 0.35, 0.55], [d * 0.55, 1], [d * 0.72, 0.45], [d, 0]], filtres: [['bandpass', [[0, de], [d * 0.55, haut], [d, de * 1.3]], q]] });
}
/** Une étoffe qui claque. */
const claquer = (a: Atelier, t: number, g: number, f = 900): void => a.bruit({ t, couleur: 'rose', g, a: 0.004, r: 0.016, filtres: [['lowpass', f * 2.2], ['peaking', f, 1, 5]] });

export const COMBAT: Recettes<'combat'> = {
  'engager': { d: 2, stereo: true, faire(a) {
    ([[0, 293.7, 0.75, -0.15], [0.19, 329.6, 1, 0.15]] as const).forEach(([t, f, g, pan]) => {
      a.frappe('marmite', { t, f, g: 0.6 * g, pan }); a.frappe('fonte', { t, f: f * 2.02, g: 0.3 * g, pan }); a.frappe('bois', { t, f: 640, g: 0.42 * g, eclat: 0.6, pan });
      a.bruit({ t, couleur: 'brun', g: 0.8 * g, a: 0.003, r: 0.04, filtres: [['lowpass', 500]] });
    });
    cor(a, { t: 0.2, f: 're4', g: 0.2, d: 0.5, pan: -0.25 }); cor(a, { t: 0.22, f: 'la4', g: 0.18, d: 0.5, pan: 0.25 });
    a.piece(0.6, 0.2, 2600);
  } },
  'tour': { d: 1.4, faire(a) {
    a.frappe('bois', { f: 880, g: 0.14, duree: 0.6, eclat: 0.5 });
    sonnette(a, { t: 0.012, f: 'la6', g: 0.4, d: 0.62 }); sonnette(a, { t: 0.012, f: 'la5', g: 0.12, d: 0.5 });
    a.piece(0.3, 0.16, 3600);
  } },
  'dix-secondes': { d: 1.6, faire(a) {
    for (let i = 0; i < 4; i++) { a.frappe('bois', { t: i * 0.105, f: i % 2 ? 1180 : 1330, g: 0.5, duree: 0.45, eclat: 0.5 }); a.frappe('ferblanc', { t: i * 0.105, f: 1650, g: 0.09, duree: 0.3, eclat: 0.5 }); }
    for (let i = 0; i < 9; i++) sonnette(a, { t: 0.43 + i * 0.046, f: 1480, g: 0.17 * (i < 7 ? 0.7 + i * 0.05 : 1), d: i < 8 ? 0.22 : 0.6 });
    a.piece(0.2, 0.14, 3400);
  } },
  'tic': { d: 0.3, faire(a) {
    a.frappe('bois', { f: 1290, g: 0.6, duree: 0.45, eclat: 0.45 }); a.frappe('ferblanc', { t: 0.001, f: 1650, g: 0.08, duree: 0.3, eclat: 0.5 });
    a.frappe('planche', { f: 340, g: 0.2, duree: 0.4, eclat: 0.4, contact: 0 });
    a.piece(0.1, 0.12);
  } },

  // Flambée : la poêle qui prend feu
  'lancer-flambee': { d: 1.2, stereo: true, faire(a) {
    a.bruit({ couleur: 'rose', g: 1, env: [[0, 0], [0.1, 1], [0.2, 0.75], [0.45, 0.35], [0.85, 0]], tremble: [17, 0.55], filtres: [['lowpass', [[0, 320], [0.12, 2500], [0.35, 1100], [0.85, 420]]], ['highpass', 90]] });
    a.bruit({ g: 0.13, env: [[0, 0], [0.1, 1], [0.5, 0.3], [0.8, 0]], tremble: [26, 0.8], filtres: [['bandpass', [[0, 1800], [0.12, 3200], [0.7, 2200]], 0.7]], pan: 0.25 });
    a.ton({ f: [[0, 125], [0.3, 66]], g: 0.35, a: 0.05, r: 0.1 });
    a.grains({ t: 0.08, d: 0.65, n: 24, f: [900, 3400], tient: [0.0008, 0.004], ecart: 3, g: 0.55, pan: -0.25 });
    a.piece(0.3, 0.14, 2600);
  } },
  'impact-flambee': { d: 1.2, stereo: true, faire(a) {
    a.bruit({ couleur: 'rose', g: 1, a: 0.005, r: 0.065, filtres: [['lowpass', [[0, 2600], [0.2, 420]]]] });
    a.ton({ f: [[0, 175], [0.05, 95], [0.25, 58]], g: 0.55, a: 0.003, r: 0.06 });
    a.bruit({ t: 0.03, couleur: 'rose', g: 0.4, env: [[0, 0], [0.06, 1], [0.25, 0.5], [0.6, 0]], tremble: [19, 0.6], filtres: [['lowpass', [[0, 1600], [0.6, 480]]], ['highpass', 110]] });
    // le beurre qui grésille
    a.bruit({ t: 0.06, g: 0.2, env: [[0, 0], [0.05, 1], [0.3, 0.55], [0.75, 0]], tremble: [140, 0.9], filtres: [['bandpass', 3300, 0.8]], pan: 0.2 });
    a.grains({ t: 0.05, d: 0.65, n: 46, f: [1300, 4000], tient: [0.0005, 0.0026], profil: retombe(2), g: 0.42, pan: -0.2 });
    a.piece(0.26, 0.13, 2800);
  } },

  // Eaudace : l'eau
  'lancer-eaudace': { d: 1, stereo: true, faire(a) {
    a.bruit({ couleur: 'rose', g: 0.8, env: [[0, 0], [0.16, 0.6], [0.25, 1], [0.36, 0.4], [0.58, 0]], tremble: [30, 0.5], filtres: [['bandpass', [[0, 420], [0.25, 1500], [0.58, 760]], 0.9]] });
    a.grains({ genre: 'bulle', d: 0.52, n: 22, f: [330, 1500], tient: [0.008, 0.028], profil: x => Math.sin(Math.PI * x), g: 0.75, pan: -0.2 });
    a.ton({ f: [[0, 185], [0.13, 390], [0.24, 290]], g: 0.34, a: 0.02, r: 0.05 });
    a.bruit({ t: 0.14, g: 0.12, env: [[0, 0], [0.12, 1], [0.4, 0]], tremble: [50, 0.7], filtres: [['bandpass', 2900, 0.9]], pan: 0.3 });
    a.piece(0.28, 0.14, 2800);
  } },
  'impact-eaudace': { d: 1.3, stereo: true, faire(a) {
    a.bruit({ g: 0.95, a: 0.003, r: 0.042, filtres: [['bandpass', [[0, 850], [0.04, 1450], [0.3, 700]], 0.6], ['lowpass', 4800]] });
    a.bruit({ t: 0.03, g: 0.42, env: [[0, 0], [0.045, 1], [0.16, 0.45], [0.45, 0]], tremble: [48, 0.7], filtres: [['bandpass', [[0, 2200], [0.4, 3100]], 0.7], ['lowpass', 5800]], pan: 0.2 });
    a.ton({ f: [[0, 150], [0.04, 105], [0.14, 235]], g: 0.65, a: 0.003, r: 0.04 });
    a.grains({ t: 0.07, genre: 'bulle', d: 0.62, n: 34, f: [420, 2000], tient: [0.006, 0.024], profil: retombe(2.6), g: 0.7, pan: -0.15 });
    a.piece(0.3, 0.16, 3000);
  } },

  // Terroir : la terre
  'lancer-terroir': { d: 1.1, stereo: true, faire(a) {
    const sol = a.chaleur(1.6);
    a.bruit({ couleur: 'brun', g: 0.42, env: [[0, 0], [0.28, 0.75], [0.44, 1], [0.6, 0.45], [0.78, 0]], tremble: [19, 0.7], filtres: [['lowpass', [[0, 220], [0.44, 520], [0.78, 260]]]], vers: sol });
    a.bruit({ couleur: 'rose', g: 0.42, env: [[0, 0], [0.3, 0.6], [0.45, 1], [0.76, 0]], tremble: [23, 0.8], filtres: [['bandpass', [[0, 330], [0.45, 760], [0.76, 420]], 1]] });
    a.grains({ d: 0.66, n: 90, f: [330, 1700], tient: [0.003, 0.011], profil: x => x ** 1.2, g: 0.9 });
    a.frottement({ t: 0.12, d: 0.42, cadence: [[0, 34], [0.42, 72]], jeu: 0.28, g: 0.3, env: [[0, 0], [0.2, 0.7], [0.34, 1], [0.42, 0]], filtres: [['bandpass', 640, 2]] });
    a.piece(0.3, 0.13, 1800);
  } },
  'impact-terroir': { d: 1.2, stereo: true, faire(a) {
    a.ton({ f: [[0, 160], [0.05, 86], [0.3, 52]], g: 0.75, a: 0.003, r: 0.07 });
    a.frappe('terre', { f: 235, g: 1, duree: 1.3, contact: 1.2 }); a.frappe('terre', { t: 0.02, f: 390, g: 0.75 }); a.frappe('planche', { f: 260, g: 0.3, duree: 0.6, eclat: 0.5 });
    a.bruit({ couleur: 'brun', g: 0.9, a: 0.003, r: 0.045, filtres: [['lowpass', 1100]] });
    a.grains({ t: 0.07, d: 0.55, n: 34, f: [260, 1400], tient: [0.004, 0.014], profil: retombe(2.4), g: 0.7, pan: 0.2 });
    a.grains({ t: 0.05, d: 0.5, n: 50, f: [900, 3000], tient: [0.0006, 0.002], profil: retombe(2.6), g: 0.32, pan: -0.25 });
    a.piece(0.3, 0.14, 1900);
  } },

  // Soufflé : l'air et la farine
  'lancer-souffle': { d: 1.1, stereo: true, faire(a) {
    filer(a, 0, 0.72, 480, 1700, 0.9, 1.2, -0.4);
    filer(a, 0.03, 0.75, 850, 2500, 0.5, 6, 0.4);
    a.bruit({ g: 0.1, env: [[0, 0], [0.35, 1], [0.75, 0]], filtres: [['highpass', 2600], ['lowpass', 6000]] });
    a.piece(0.4, 0.18, 3000);
  } },
  'impact-souffle': { d: 1, stereo: true, faire(a) {
    a.bruit({ couleur: 'rose', g: 1, a: 0.004, r: 0.05, filtres: [['lowpass', [[0, 2200], [0.15, 460]]]] });
    a.ton({ f: [[0, 200], [0.1, 86]], g: 0.5, a: 0.003, r: 0.035 }); a.frappe('pate', { f: 220, g: 0.6, contact: 0.8 });
    // la farine qui retombe
    a.bruit({ t: 0.03, g: 0.26, env: [[0, 0], [0.05, 1], [0.2, 0.42], [0.58, 0]], tremble: [22, 0.5], filtres: [['highpass', 1400], ['lowpass', [[0, 5600], [0.58, 2400]]]] });
    a.piece(0.25, 0.14, 2600);
  } },

  // Éclair : le sucre et l'orage
  'lancer-eclair': { d: 0.9, stereo: true, faire(a) {
    const fil = a.corps([[1150, 1.5, 1], [2300, 1.8, 0.55]]);
    a.frottement({ d: 0.55, cadence: [[0, 52], [0.55, 196]], jeu: 0.3, g: 0.4, env: [[0, 0], [0.34, 0.65], [0.5, 1], [0.56, 0]], vers: fil });
    a.grains({ d: 0.56, n: 48, f: [1600, 4400], tient: [0.0005, 0.0018], profil: x => x ** 1.6, g: 0.6, pan: 0.25 });
    a.fm({ f: 294, rapport: 1.5, indice: [[0, 0.2], [0.5, 2.2]], g: 0.13, env: [[0, 0], [0.45, 1], [0.57, 0]], filtres: [['lowpass', 3000]] });
    ([[0.4, 'la5'], [0.47, 're6']] as const).forEach(([t, f]) => celesta(a, { t, f, g: 0.09, d: 0.5, pan: -0.3 }));
    a.piece(0.3, 0.16, 3800);
  } },
  'impact-eclair': { d: 1.2, stereo: true, faire(a) {
    a.bruit({ g: 0.9, a: 0.001, r: 0.012, filtres: [['bandpass', 1900, 0.5], ['lowpass', 5200]] });
    a.grains({ d: 0.09, n: 24, f: [1100, 4000], tient: [0.0007, 0.003], profil: x => 1 - x, g: 0.85 });
    a.frottement({ t: 0.015, d: 0.34, cadence: [[0, 128], [0.34, 92]], jeu: 0.18, g: 0.5, env: [[0, 1], [0.12, 0.5], [0.34, 0]], filtres: [['bandpass', 1700, 0.9]] });
    a.ton({ f: [[0, 230], [0.06, 82]], g: 0.7, a: 0.002, r: 0.045 });
    ([[0.07, 2349, -0.4], [0.115, 2960, 0.3], [0.18, 2637, -0.1], [0.27, 3520, 0.45]] as const).forEach(([t, f, pan], i) => a.frappe('verre', { t, f, g: 0.2 - i * 0.03, pan, eclat: 0.7 }));
    a.piece(0.4, 0.2, 3800);
  } },

  // Neutre : l'ustensile et le pâton
  'lancer-neutre': { d: 0.6, faire(a) {
    filer(a, 0, 0.3, 380, 1350, 1, 1.3);
    a.bruit({ t: 0.04, g: 0.14, env: [[0, 0], [0.12, 1], [0.24, 0]], tremble: [46, 0.9], filtres: [['bandpass', [[0, 1600], [0.13, 2900], [0.24, 1700]], 1.6]] });
    a.piece(0.16, 0.12, 2600);
  } },
  'impact-neutre': { d: 0.6, faire(a) {
    a.frappe('pate', { f: 172, g: 1, contact: 1.2 }); a.frappe('planche', { f: 225, g: 0.4, duree: 0.7, eclat: 0.7 }); a.frappe('pierre', { f: 920, g: 0.25 });
    a.bruit({ g: 0.55, a: 0.0015, r: 0.016, filtres: [['lowpass', 2500]] });
    a.piece(0.16, 0.15, 2600);
  } },

  // Les gestes
  'coup-de-maitre': { d: 2.2, stereo: true, faire(a) {
    // la lame sort
    a.bruit({ g: 0.26, env: [[0, 0], [0.075, 1], [0.17, 0]], filtres: [['bandpass', [[0, 1700], [0.1, 4600]], 2.4]] });
    a.frappe('lame', { t: 0.06, f: 1174.7, g: 0.2, duree: 1.5, eclat: 0.5, contact: 0.3 });
    // le coup porte
    a.ton({ t: 0.11, f: [[0, 160], [0.2, 62]], g: 0.7, a: 0.004, r: 0.085 }); a.bruit({ t: 0.11, couleur: 'rose', g: 0.6, a: 0.004, r: 0.05, filtres: [['lowpass', 1900]] });
    // trois notes d'or
    ([[0.13, 'la5', -0.3], [0.2, 're6', 0], [0.28, 'fa#6', 0.3]] as const).forEach(([t, f, pan], i) => { celesta(a, { t, f, g: 0.26 + 0.04 * i, pan }); marimba(a, { t, f, g: 0.2, pan }); });
    cor(a, { t: 0.13, f: 're4', g: 0.13, d: 0.42, pan: -0.2 }); cor(a, { t: 0.13, f: 'la4', g: 0.12, d: 0.42, pan: 0.2 });
    a.grains({ t: 0.3, genre: 'verre', d: 0.5, n: 12, f: [2400, 4700], tient: [0.02, 0.05], g: 0.1 });
    a.piece(0.7, 0.24, 4000);
  } },
  'soin': { d: 2.2, stereo: true, faire(a) {
    ([[0, 're5', -0.25], [0.12, 'fa#5', 0.1], [0.24, 'la5', 0.25], [0.38, 're6', 0]] as const).forEach(([t, f, pan], i) => {
      flute(a, { t, f, g: 0.17, d: 0.22 + (i === 3 ? 0.25 : 0), pan }); kalimba(a, { t, f, g: 0.26, pan });
    });
    // la vapeur et le petit bouillon
    a.bruit({ g: 0.08, env: [[0, 0], [0.3, 1], [0.95, 0]], tremble: [6, 0.4], filtres: [['bandpass', [[0, 1500], [0.9, 3000]], 0.7]] });
    a.grains({ t: 0.05, genre: 'bulle', d: 0.7, n: 16, f: [420, 1100], tient: [0.008, 0.022], g: 0.14 });
    a.piece(0.7, 0.24, 3400);
  } },
  'bouclier': { d: 1.9, stereo: true, faire(a) {
    a.frappe('couvercle', { f: 392, g: 0.55, eclat: 0.66, duree: 0.9 }); a.frappe('marmite', { f: 293.7, g: 0.3, eclat: 0.8 });
    a.bruit({ couleur: 'brun', g: 0.7, a: 0.003, r: 0.03, filtres: [['lowpass', 600]] });
    ([[0.05, 're5', -0.3], [0.09, 'la5', 0.3]] as const).forEach(([t, f, pan]) => flute(a, { t, f, g: 0.075, d: 0.5, pan }));
    a.piece(0.5, 0.18, 2800);
  } },
  'parade': { d: 0.8, faire(a) {
    a.frappe('couvercle', { f: 494, g: 0.62, duree: 0.24, eclat: 0.66 }); a.frappe('fonte', { f: 415, g: 0.5, duree: 0.7, eclat: 0.7 });
    a.frappe('pate', { f: 195, g: 0.7, contact: 1 });
    a.piece(0.2, 0.15, 2600);
  } },
  'bond': { d: 0.9, faire(a) {
    claquer(a, 0, 0.75, 700); claquer(a, 0.05, 0.4, 950);
    a.bruit({ t: 0.03, couleur: 'rose', g: 0.85, env: [[0, 0], [0.09, 0.8], [0.16, 1], [0.32, 0.18], [0.38, 0]], filtres: [['bandpass', [[0, 420], [0.17, 1350], [0.38, 760]], 1.5]] });
    a.frappe('planche', { t: 0.415, f: 150, g: 0.75, duree: 0.7, eclat: 0.6, contact: 0.7 }); a.frappe('pate', { t: 0.415, f: 190, g: 0.6 });
    claquer(a, 0.42, 0.3, 800);
    a.piece(0.2, 0.13, 2400);
  } },
  'poussee': { d: 0.9, faire(a) {
    a.frappe('pate', { f: 165, g: 1, contact: 0.9 }); claquer(a, 0.005, 0.5, 620);
    a.bruit({ t: 0.05, couleur: 'rose', g: 0.8, env: [[0, 0], [0.05, 1], [0.2, 0.7], [0.4, 0]], tremble: [62, 0.85], filtres: [['bandpass', [[0, 980], [0.4, 560]], 1.1], ['lowpass', 3600]] });
    a.frottement({ t: 0.06, d: 0.34, cadence: [[0, 95], [0.34, 46]], jeu: 0.35, g: 0.22, env: [[0, 0], [0.05, 1], [0.34, 0]], filtres: [['bandpass', 720, 2]] });
    a.piece(0.18, 0.12, 2200);
  } },
  'choc': { d: 1.1, faire(a) {
    a.ton({ f: [[0, 160], [0.06, 86]], g: 0.5, a: 0.002, r: 0.045 });
    ([[0, 176, 1], [0.022, 252, 0.7], [0.12, 286, 0.42], [0.21, 222, 0.3], [0.33, 310, 0.16]] as const).forEach(([t, f, g]) => { a.frappe('planche', { t, f, g: g * 0.85, eclat: 0.95 }); a.frappe('bois', { t, f: f * 2.7, g: g * 0.6, eclat: 0.6 }); });
    a.grains({ t: 0.03, d: 0.4, n: 30, f: [500, 2600], tient: [0.001, 0.006], profil: retombe(2.5), g: 0.45 });
    a.piece(0.26, 0.17, 2200);
  } },
  'piege-pose': { d: 0.9, faire(a) {
    // le ressort se tend cran par cran
    for (let i = 0; i < 4; i++) a.frappe('ferblanc', { t: i * 0.062, f: 980 * 1.09 ** i, g: 0.3 + i * 0.05, duree: 0.35, eclat: 0.7 });
    a.frottement({ d: 0.26, cadence: [[0, 75], [0.26, 190]], jeu: 0.1, g: 0.3, env: [[0, 0], [0.1, 0.7], [0.24, 1], [0.26, 0]], filtres: [['bandpass', [[0, 760], [0.26, 1250]], 6]] });
    a.frappe('bois', { t: 0.31, f: 560, g: 0.75, eclat: 0.6 }); a.frappe('ferblanc', { t: 0.312, f: 1300, g: 0.3, duree: 0.5, eclat: 0.6 }); a.frappe('planche', { t: 0.31, f: 200, g: 0.4, duree: 0.6 });
    a.piece(0.15, 0.13);
  } },
  'piege-declenche': { d: 0.9, faire(a) {
    // le ressort qui se détend, puis la planchette
    a.ton({ f: [[0, 620], [0.02, 1500], [0.03, 1250]], onde: 'triangle', g: 0.16, a: 0.002, r: 0.016 });
    a.frappe('planche', { t: 0.018, f: 212, g: 1, eclat: 1, contact: 1.2 }); a.frappe('bois', { t: 0.018, f: 640, g: 0.95, duree: 1.1, eclat: 0.9, contact: 1.2 });
    a.frappe('ferblanc', { t: 0.02, f: 1080, g: 0.42, duree: 0.9, eclat: 0.7 });
    a.frappe('bois', { t: 0.105, f: 690, g: 0.26, eclat: 0.6 }); a.frappe('bois', { t: 0.16, f: 670, g: 0.13, eclat: 0.6 }); a.frappe('ferblanc', { t: 0.107, f: 1160, g: 0.12, duree: 0.5, eclat: 0.6 });
    a.piece(0.22, 0.17, 2800);
  } },
  'fournee': { d: 1.7, stereo: true, faire(a) {
    a.ton({ f: [[0, 175], [0.06, 84], [0.35, 46]], g: 0.9, a: 0.003, r: 0.09 });
    a.bruit({ couleur: 'rose', g: 0.95, a: 0.004, r: 0.075, filtres: [['lowpass', [[0, 2900], [0.3, 420]]]] });
    croustiller(a, 0.004, 0.5, 190, 1.1, 3.4);
    // la vapeur, puis les miettes
    a.bruit({ t: 0.05, g: 0.2, env: [[0, 0], [0.07, 1], [0.3, 0.45], [0.85, 0]], tremble: [12, 0.4], filtres: [['bandpass', [[0, 3000], [0.8, 1900]], 0.7]], pan: 0.2 });
    a.grains({ t: 0.25, d: 0.75, n: 38, f: [900, 3400], tient: [0.0007, 0.0035], profil: retombe(1.8), g: 0.45, pan: -0.3 }); a.grains({ t: 0.3, d: 0.6, n: 16, f: [420, 1200], tient: [0.003, 0.01], profil: retombe(1.5), g: 0.35, pan: 0.35 });
    a.piece(0.42, 0.17, 2600);
  } },
  'invocation': { d: 1.7, stereo: true, faire(a) {
    // la pâte lève : des bulles de plus en plus serrées et aiguës
    let t = 0;
    for (let i = 0; i < 6; i++) { const f = 185 * 1.17 ** i; a.ton({ t, f: [[0, f], [0.07, f * 1.75]], g: 0.4 + i * 0.05, a: 0.008, r: 0.02, pan: i % 2 ? 0.2 : -0.2 }); a.bruit({ t, couleur: 'rose', g: 0.12, a: 0.01, r: 0.018, filtres: [['bandpass', f * 2.4, 1.5]] }); t += 0.115 - i * 0.012; }
    // hop
    a.ton({ t: 0.53, f: [[0, 360], [0.045, 980]], g: 0.8, a: 0.002, r: 0.02 }); a.bruit({ t: 0.53, g: 0.45, a: 0.001, r: 0.01, filtres: [['bandpass', 1500, 0.8]] }); a.frappe('pate', { t: 0.53, f: 210, g: 0.45 });
    ([[0.58, 'la5', -0.3], [0.64, 'si5', 0], [0.7, 'mi6', 0.3]] as const).forEach(([u, f, pan]) => celesta(a, { t: u, f, g: 0.2, pan }));
    a.bruit({ t: 0.54, g: 0.1, env: [[0, 0], [0.04, 1], [0.35, 0]], filtres: [['highpass', 2200], ['lowpass', 5600]] });
    a.piece(0.42, 0.18, 3400);
  } },
  'chute': { d: 1.6, stereo: true, faire(a) {
    // le souffle qui s'en va
    a.ton({ f: [[0, 392], [0.34, 220]], onde: 'triangle', g: 0.13, env: [[0, 0], [0.04, 1], [0.24, 0.6], [0.36, 0]], filtres: [['lowpass', 1400]] });
    claquer(a, 0.04, 0.4, 800);
    // genoux, puis tout le corps
    a.frappe('pate', { t: 0.2, f: 178, g: 0.6 }); a.frappe('planche', { t: 0.2, f: 190, g: 0.3, duree: 0.6, eclat: 0.6 });
    a.frappe('pate', { t: 0.38, f: 165, g: 1, contact: 1.2 }); a.frappe('planche', { t: 0.38, f: 172, g: 0.6, eclat: 0.75 }); a.ton({ t: 0.38, f: [[0, 125], [0.1, 66]], g: 0.45, a: 0.004, r: 0.045 });
    a.bruit({ t: 0.38, couleur: 'rose', g: 0.4, a: 0.006, r: 0.05, filtres: [['lowpass', 1500]] });
    // la cuillère
    ([[0.52, 0.26], [0.63, 0.17], [0.715, 0.11], [0.775, 0.075], [0.82, 0.05]] as const).forEach(([t, g], i) => a.frappe('ferblanc', { t, f: 1380 + i * 45, g, duree: 0.8, eclat: 0.6, pan: 0.2 + i * 0.1 }));
    a.piece(0.32, 0.15, 2600);
  } },
  'bonus': { d: 1.1, stereo: true, faire(a) {
    ([[0, 'fa#5', -0.2], [0.07, 'si5', 0.2]] as const).forEach(([t, f, pan]) => { kalimba(a, { t, f, g: 0.4, pan }); celesta(a, { t, f, g: 0.14, d: 0.6, pan }); });
    a.ton({ f: [[0, 520], [0.12, 1050]], g: 0.07, env: [[0, 0], [0.06, 1], [0.15, 0]] });
    a.piece(0.32, 0.2, 3600);
  } },
  'malus': { d: 0.8, faire(a) {
    a.ton({ f: [[0, 700], [0.05, 520], [0.2, 262]], g: 0.75, a: 0.006, r: 0.045 });
    marimba(a, { f: 'la4', t: 0.005, g: 0.2, d: 0.3 });
    a.bruit({ couleur: 'rose', g: 0.4, a: 0.006, r: 0.03, filtres: [['bandpass', [[0, 1200], [0.14, 520]], 1.6]] });
    a.grains({ t: 0.05, genre: 'bulle', d: 0.16, n: 5, f: [420, 860], tient: [0.01, 0.022], g: 0.26 });
    a.piece(0.2, 0.14, 2000);
  } },
  'croquer': { d: 0.9, faire(a, v) {
    a.frappe('croute', { f: 250 * (v ? 1.1 : 1), g: 0.7, contact: 1 });
    croustiller(a, 0, 0.15, 95, 1.1, 2.2);
    // on mâche
    croustiller(a, v ? 0.27 : 0.25, 0.1, 38, 0.6, 1.4); a.frappe('croute', { t: v ? 0.27 : 0.25, f: 215, g: 0.3, contact: 0.6 });
    a.bruit({ t: 0.24, couleur: 'rose', g: 0.14, env: [[0, 0], [0.05, 1], [0.14, 0]], filtres: [['lowpass', 900]] });
    a.piece(0.1, 0.08);
  } }
};

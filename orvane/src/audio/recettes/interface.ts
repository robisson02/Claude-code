// Bruitages de l'interface : la planche à découper, le tiroir du comptoir, le carton, le papier, la craie.
import type { Atelier } from '../atelier';
import { celesta, marimba } from '../instruments';
import type { Recettes } from './index';

/** Un tiroir de bois qui glisse sur ses tasseaux. */
function tiroir(a: Atelier, t: number, d: number, de: number, vers: number, g: number): void {
  a.bruit({ t, couleur: 'rose', g, env: [[0, 0], [d * 0.35, 0.8], [d * 0.8, 1], [d, 0]], tremble: [55, 0.75], filtres: [['bandpass', [[0, de], [d, vers]], 1.1], ['lowpass', 3800]] });
  a.frottement({ t, d: d * 0.9, cadence: [[0, 70], [d, 120]], jeu: 0.3, g: g * 0.22, filtres: [['bandpass', de * 0.8, 3]] });
}

export const INTERFACE: Recettes<'interface'> = {
  'toucher': { d: 0.25, faire(a) {
    a.frappe('bois', { f: 760, g: 0.8, duree: 0.6, eclat: 0.45, contact: 0.5 });
    a.frappe('planche', { f: 255, g: 0.4, duree: 0.45, eclat: 0.5, contact: 0 });
    a.piece(0.09, 0.12);
  } },
  'ouvrir': { d: 0.6, faire(a) {
    tiroir(a, 0, 0.17, 520, 1050, 0.5);
    a.frappe('bois', { t: 0.165, f: 590, g: 0.5, duree: 0.8, eclat: 0.5 });
    a.frappe('planche', { t: 0.165, f: 210, g: 0.35, duree: 0.6, eclat: 0.6, contact: 0.4 });
    celesta(a, { t: 0.17, f: 'la5', g: 0.09, d: 0.5 });
    a.piece(0.14, 0.14);
  } },
  'fermer': { d: 0.6, faire(a) {
    tiroir(a, 0, 0.13, 980, 480, 0.42);
    a.frappe('planche', { t: 0.125, f: 200, g: 0.65, duree: 0.7, eclat: 0.7, contact: 0.7 });
    a.frappe('bois', { t: 0.128, f: 490, g: 0.55, duree: 0.7, eclat: 0.45 });
    a.piece(0.14, 0.14);
  } },
  'onglet': { d: 0.3, faire(a) {
    a.bruit({ g: 0.5, a: 0.006, r: 0.012, filtres: [['bandpass', [[0, 1500], [0.04, 3000]], 0.9], ['lowpass', 5200]] });
    a.frappe('pate', { t: 0.022, f: 520, g: 0.7, duree: 0.4, eclat: 0.9, contact: 0.9 });
    a.frappe('bois', { t: 0.022, f: 980, g: 0.22, duree: 0.4, eclat: 0.4 });
    a.piece(0.09, 0.1);
  } },
  'refus': { d: 0.6, faire(a) {
    ([[0, 'la4', 1, 640], [0.135, 'mi4', 0.9, 540]] as const).forEach(([t, f, g, bois]) => {
      marimba(a, { t, f, g: 0.4 * g, d: 0.28 });
      a.frappe('planche', { t, f: 196, g: 0.45 * g, duree: 0.7, eclat: 0.7, contact: 0.8 });
      a.frappe('bois', { t, f: bois, g: 0.5 * g, duree: 0.75, eclat: 0.45 });
    });
    a.piece(0.12, 0.12, 2200);
  } },
  'valider': { d: 0.9, faire(a) {
    ([[0, 're5', 0.8], [0.085, 'la5', 1]] as const).forEach(([t, f, g]) => { marimba(a, { t, f, g: 0.6 * g }); celesta(a, { t, f, g: 0.12 * g, d: 0.7 }); });
    a.frappe('bois', { f: 640, g: 0.2, duree: 0.6, eclat: 0.4 });
    a.piece(0.22, 0.2);
  } },
  'ble': { d: 0.9, faire(a, v) {
    const f = v ? 2230 : 2380;
    a.frappe('piece', { f, g: 0.7, eclat: 0.8 });
    a.frappe('piece', { t: 0.062, f: f * 1.19, g: 0.8, eclat: 0.8, duree: 1.2 });
    a.frappe('piece', { t: 0.15 + a.entre(0, 0.02), f: f * 1.05, g: 0.28, eclat: 0.6, duree: 0.7 });
    a.frappe('bois', { t: 0.06, f: 540, g: 0.25, duree: 0.5, eclat: 0.3 });
    a.grains({ t: 0.05, d: 0.3, n: 26, f: [1700, 4200], tient: [0.0006, 0.002], profil: x => (1 - x) ** 1.5, g: 0.4, filtres: [['lowpass', 5500]] });
    a.piece(0.18, 0.14);
  } },
  'objet': { d: 1, faire(a) {
    a.grains({ genre: 'paille', d: 0.17, n: 60, f: [1000, 3000], tient: [0.002, 0.007], profil: x => 0.35 + 0.65 * Math.sin(Math.PI * x), g: 0.75, filtres: [['bandpass', [[0, 1700], [0.2, 2900]], 0.7], ['lowpass', 5200]] });
    a.ton({ t: 0.14, f: [[0, 330], [0.045, 720]], g: 0.45, a: 0.003, r: 0.018 });
    ([[0.17, 'la5', 0.8], [0.26, 're6', 1]] as const).forEach(([t, f, g]) => { marimba(a, { t, f, g: 0.42 * g }); celesta(a, { t, f, g: 0.2 * g }); });
    a.piece(0.25, 0.2);
  } },
  'equiper': { d: 0.8, faire(a) {
    const toile = (t: number, d: number, g: number, f: number): void => a.bruit({ t, couleur: 'rose', g, env: [[0, 0], [d * 0.3, 1], [d * 0.6, 0.5], [d, 0]], tremble: [42, 0.8], filtres: [['bandpass', [[0, f], [d, f * 0.6]], 0.8], ['lowpass', 4200]] });
    toile(0, 0.15, 0.7, 1500); toile(0.13, 0.17, 0.85, 1150);
    a.frappe('ferblanc', { t: 0.33, f: 1250, g: 0.34, duree: 0.45, eclat: 0.7 });
    a.frappe('ferblanc', { t: 0.352, f: 1010, g: 0.42, duree: 0.55, eclat: 0.6 });
    a.frappe('pate', { t: 0.35, f: 240, g: 0.7, duree: 0.8 });
    a.piece(0.13, 0.13);
  } },
  'page': { d: 0.7, faire(a, v) {
    const k = v ? 1.12 : 1;
    a.bruit({ g: 0.7, env: [[0, 0], [0.03, 0.3], [0.09, 0.14], [0.17, 0.75], [0.215, 1], [0.26, 0.12], [0.34, 0]], tremble: [70, 0.55], filtres: [['bandpass', [[0, 1700 * k], [0.2, 3600 * k], [0.32, 1200]], 0.7], ['lowpass', 6200]] });
    a.grains({ genre: 'paille', d: 0.26, n: 22, f: [1200, 3600], tient: [0.001, 0.004], g: 0.5, filtres: [['bandpass', 2700 * k, 0.8]] });
    a.frappe('pate', { t: 0.235, f: 330, g: 0.4, duree: 0.6, eclat: 0.8, contact: 1 });
    a.piece(0.12, 0.1);
  } },
  'craie': { d: 0.7, faire(a, v) {
    const trait = (t: number, d: number, f: number, g: number): void => {
      a.frappe('pierre', { t, f: 1250, g: 0.3 * g, duree: 1.2, eclat: 0.6 });
      a.bruit({ t, g: 0.5 * g, env: [[0, 0], [0.008, 1], [d * 0.7, 0.75], [d, 0]], tremble: [95, 0.85], filtres: [['bandpass', [[0, f], [d, f * 1.15]], 1.3], ['lowpass', 5200]] });
      a.bruit({ t, couleur: 'rose', g: 0.35 * g, env: [[0, 0], [0.01, 1], [d, 0]], tremble: [60, 0.8], filtres: [['bandpass', 900, 1]] });
    };
    if (v) { trait(0, 0.13, 2500, 1); trait(0.19, 0.06, 2900, 0.8); trait(0.29, 0.09, 2300, 0.9); } else { trait(0, 0.07, 2700, 0.9); trait(0.11, 0.06, 3000, 0.8); trait(0.22, 0.16, 2300, 1); }
    a.piece(0.1, 0.1);
  } },
  'tampon': { d: 0.6, faire(a) {
    a.frappe('bois', { f: 820, g: 0.2, duree: 0.7, eclat: 0.6 });
    a.frappe('pate', { t: 0.055, f: 138, g: 1, eclat: 1.1, contact: 1.2 });
    a.frappe('planche', { t: 0.056, f: 190, g: 0.7, duree: 0.8, eclat: 0.8 });
    a.bruit({ t: 0.055, g: 0.4, a: 0.001, r: 0.014, filtres: [['lowpass', 2400]] });
    a.bruit({ t: 0.2, g: 0.13, env: [[0, 0], [0.02, 1], [0.045, 0]], filtres: [['bandpass', [[0, 900], [0.045, 1900]], 1.4]] });
    a.frappe('bois', { t: 0.245, f: 700, g: 0.13, duree: 0.7, eclat: 0.5 });
    a.piece(0.15, 0.15);
  } }
};

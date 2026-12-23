// Les gestes de l'établi : pétrir, marteler, coudre.
import type { Recettes } from './index';

export const ARTISANAT: Recettes<'artisanat'> = {
  'petrir': { d: 1.2, faire(a, v) {
    const k = v ? 1.1 : 1;
    // La pâte colle et se décolle : un bruit humide dont la bouche s'ouvre et se ferme.
    const plier = (t: number, d: number, de: number, haut: number, g: number): void => {
      const bouche = a.corps([[[[0, de], [d * 0.6, haut], [d, de * 0.9]], 2.6, 1], [[[0, de * 2.3], [d * 0.6, haut * 2.1], [d, de * 2]], 3, 0.5]], undefined, t);
      a.bruit({ t, couleur: 'rose', g, env: [[0, 0], [d * 0.3, 0.7], [d * 0.65, 1], [d, 0]], tremble: [32, 0.75], vers: bouche });
      a.grains({ t: t + d * 0.2, genre: 'bulle', d: d * 0.8, n: 9, f: [190, 760], tient: [0.006, 0.02], g: g * 0.4 });
    };
    a.frappe('pate', { f: 148 * k, g: 0.85, contact: 1.1 }); a.frappe('planche', { f: 178 * k, g: 0.3, duree: 0.7, eclat: 0.6 });
    plier(0.12, 0.27, 420 * k, 950 * k, 0.9); plier(0.42, 0.25, 520 * k, 820 * k, 0.75);
    a.frappe('pate', { t: 0.72, f: 165 * k, g: 1, contact: 1.3 }); a.frappe('planche', { t: 0.72, f: 190 * k, g: 0.4, duree: 0.7, eclat: 0.7 });
    a.piece(0.18, 0.13, 2200);
  } },
  'marteler': { d: 1.4, faire(a) {
    ([[0, 0.8, 1], [0.26, 1, 1.035], [0.5, 0.75, 0.985]] as const).forEach(([t, g, k]) => {
      a.frappe('ferblanc', { t, f: 840 * k, g: 0.75 * g, duree: 1.25, eclat: 0.6 }); a.frappe('fonte', { t, f: 392 * k, g: 0.5 * g, duree: 0.9, eclat: 0.6 });
      a.frappe('planche', { t, f: 170, g: 0.4 * g, duree: 0.7, eclat: 0.6 });
    });
    // le marteau rebondit
    a.frappe('ferblanc', { t: 0.6, f: 850, g: 0.17, duree: 0.6, eclat: 0.5 }); a.frappe('ferblanc', { t: 0.665, f: 850, g: 0.08, duree: 0.6, eclat: 0.5 });
    a.piece(0.3, 0.16, 2800);
  } },
  'coudre': { d: 1.3, faire(a) {
    [0, 0.21, 0.42].forEach((t, i) => {
      a.frappe('pate', { t, f: 560, g: 0.5, duree: 0.4, eclat: 0.8, contact: 0.8 });
      a.bruit({ t: t + 0.03, g: 0.5, env: [[0, 0], [0.05, 0.6], [0.11, 1], [0.15, 0]], tremble: [120, 0.8], filtres: [['bandpass', [[0, 1500 + i * 120], [0.15, 3000 + i * 150]], 2], ['lowpass', 5200]] });
      a.frottement({ t: t + 0.03, d: 0.13, cadence: [[0, 150], [0.13, 300]], jeu: 0.15, g: 0.16, env: [[0, 0], [0.08, 1], [0.13, 0]], filtres: [['bandpass', 1500, 2]] });
    });
    // les ciseaux
    a.bruit({ t: 0.66, g: 0.4, env: [[0, 0], [0.05, 1], [0.075, 0]], filtres: [['bandpass', [[0, 2100], [0.07, 4200]], 2.4]] });
    a.frappe('lame', { t: 0.725, f: 1480, g: 0.26, duree: 0.22, eclat: 0.6 }); a.frappe('ferblanc', { t: 0.727, f: 1220, g: 0.42, duree: 0.45, eclat: 0.7 });
    a.piece(0.14, 0.12, 3200);
  } }
};

// Les petits airs : victoire, défaite, niveau, succès, quêtes, zone libérée. Tous en ré, sur des ustensiles accordés.
import type { Atelier } from '../atelier';
import { accordeon, basse, celesta, cor, flute, kalimba, marimba, pincee, sonnette } from '../instruments';
import type { Recettes } from './index';

/** Un accord tenu, réparti de gauche à droite. */
const accord = (joue: (a: Atelier, j: { t: number; f: string; g: number; d: number; pan: number }) => void, a: Atelier, t: number, notes: readonly string[], g: number, d: number): void =>
  notes.forEach((f, i) => joue(a, { t: t + i * 0.008, f, g, d, pan: notes.length > 1 ? -0.4 + (0.8 * i) / (notes.length - 1) : 0 }));
/** Le carton-pâte d'un tampon de bois sur la table. */
function tamponner(a: Atelier, t: number, g: number): void {
  a.frappe('pate', { t, f: 140, g, contact: 1.2 }); a.frappe('planche', { t, f: 195, g: g * 0.6, duree: 0.8, eclat: 0.8 });
  a.bruit({ t, g: g * 0.35, a: 0.001, r: 0.014, filtres: [['lowpass', 2300]] });
}

export const JINGLES: Recettes<'jingle'> = {
  'victoire': { d: 2.5, stereo: true, faire(a) {
    const air = [[0, 're5', 0.1], [0.11, 'fa#5', 0.1], [0.22, 'la5', 0.1], [0.33, 're6', 0.19], [0.55, 'do#6', 0.1], [0.66, 'mi6', 0.1], [0.77, 're6', 0.62]] as const;
    air.forEach(([t, f, d]) => { accordeon(a, { t, f, g: 0.2, d, pan: -0.12 }); marimba(a, { t, f, g: 0.42, pan: 0.18 }); });
    accord(accordeon, a, 0.33, ['si4', 'sol5'], 0.1, 0.17); accord(accordeon, a, 0.55, ['la4', 'mi5'], 0.1, 0.18); accord(accordeon, a, 0.77, ['la4', 're5', 'fa#5'], 0.1, 0.6);
    ([[0, 're3'], [0.33, 'sol2'], [0.55, 'la2'], [0.77, 're3']] as const).forEach(([t, f]) => basse(a, { t, f, g: 0.55, d: 0.8 }));
    [0.11, 0.22, 0.44, 0.66].forEach((t, i) => a.frappe('bois', { t, f: i % 2 ? 980 : 860, g: 0.16, duree: 0.5, eclat: 0.5, pan: 0.4 }));
    celesta(a, { t: 0.77, f: 'fa#6', g: 0.16 }); sonnette(a, { t: 0.99, f: 'la6', g: 0.13, d: 0.8, pan: 0.3 });
    a.piece(0.6, 0.2, 3600);
  } },
  'defaite': { d: 2.5, stereo: true, faire(a) {
    ([[0, 'fa#5', 0.12], [0.15, 'mi5', 0.12], [0.3, 're5', 0.14], [0.49, 'si4', 0.5]] as const).forEach(([t, f, d], i) => {
      marimba(a, { t, f, g: 0.46, pan: 0.12 }); cor(a, { t, f, g: 0.13, d, pan: -0.15 });
      if (i === 3) { cor(a, { t, f: 're4', g: 0.1, d: 0.5, pan: 0.2 }); basse(a, { t, f: 'si2', g: 0.5 }); }
    });
    // le couvercle tourne sur le carrelage, de plus en plus vite, puis se couche
    let t = 0.82, pas = 0.135;
    for (let i = 0; t < 2.02; i++) {
      const g = 0.3 * (1 - (t - 0.82) / 1.7);
      a.frappe('couvercle', { t, f: i % 2 ? 520 : 494, g, duree: 0.13, eclat: 0.7, contact: 0.5, pan: i % 2 ? 0.22 : -0.22 });
      t += pas; pas = Math.max(0.021, pas * 0.93);
    }
    a.frappe('couvercle', { t: t + 0.02, f: 440, g: 0.24, duree: 0.2, eclat: 0.6 });
    a.piece(0.45, 0.17, 2800);
  } },
  'niveau': { d: 2.5, stereo: true, faire(a) {
    // la pâte monte
    a.bruit({ couleur: 'rose', g: 0.3, env: [[0, 0], [0.4, 1], [0.58, 0]], filtres: [['bandpass', [[0, 350], [0.5, 1900]], 1.6]] });
    ['re5', 'mi5', 'fa#5', 'la5', 'si5', 're6'].forEach((f, i) => { const t = i * 0.078; kalimba(a, { t, f, g: 0.3 + i * 0.03, pan: -0.4 + i * 0.16 }); celesta(a, { t, f, g: 0.09, pan: 0.4 - i * 0.16 }); });
    // et tout s'ouvre
    accord(cor, a, 0.5, ['re4', 'la4', 'fa#5'], 0.17, 0.75); accord(flute, a, 0.52, ['la5', 're6'], 0.09, 0.75);
    basse(a, { t: 0.5, f: 're3', g: 0.6, d: 1.1 }); celesta(a, { t: 0.5, f: 'fa#6', g: 0.24 }); marimba(a, { t: 0.5, f: 're6', g: 0.32 });
    (['la6', 'fa#6', 're7', 'la6'] as const).forEach((f, i) => celesta(a, { t: 0.72 + i * 0.13, f, g: 0.09, d: 0.7, pan: i % 2 ? 0.5 : -0.5 }));
    a.piece(0.8, 0.24, 3800);
  } },
  'succes': { d: 2.1, stereo: true, faire(a) {
    accord(accordeon, a, 0, ['la4', 'do#5', 'mi5'], 0.13, 0.08); accord(marimba, a, 0, ['do#5', 'mi5'], 0.32, 1); basse(a, { t: 0, f: 'la2', g: 0.45, d: 0.4 });
    accord(accordeon, a, 0.14, ['re5', 'fa#5', 'la5'], 0.14, 0.52); accord(marimba, a, 0.14, ['fa#5', 'la5', 're6'], 0.34, 1); basse(a, { t: 0.14, f: 're3', g: 0.6, d: 1 });
    a.frappe('bois', { t: 0.14, f: 720, g: 0.2, duree: 0.6, eclat: 0.5 });
    sonnette(a, { t: 0.46, f: 'la6', g: 0.24, d: 0.8, pan: 0.15 });
    a.piece(0.55, 0.2, 3600);
  } },
  'quete-acceptee': { d: 1.9, stereo: true, faire(a) {
    // le bon de commande se déroule
    a.bruit({ g: 0.42, env: [[0, 0], [0.05, 0.6], [0.16, 1], [0.27, 0.5], [0.34, 0]], tremble: [64, 0.75], filtres: [['bandpass', [[0, 1500], [0.3, 3000]], 0.7], ['lowpass', 5200]] });
    a.frappe('pate', { t: 0.33, f: 310, g: 0.3, duree: 0.6, eclat: 0.8, contact: 1 });
    ([[0.3, 'la4', 0.14, -0.2], [0.47, 'mi5', 0.42, 0.2]] as const).forEach(([t, f, d, pan]) => { flute(a, { t, f, g: 0.17, d, pan }); kalimba(a, { t, f, g: 0.36, pan }); cor(a, { t, f, g: 0.08, d }); });
    pincee(a, { t: 0.47, f: 'la3', g: 0.24, d: 1 });
    a.piece(0.55, 0.2, 3400);
  } },
  'quete-finie': { d: 2.3, stereo: true, faire(a) {
    tamponner(a, 0, 0.75);
    ([[0.2, 'mi5'], [0.3, 'fa#5'], [0.4, 'la5'], [0.54, 're6']] as const).forEach(([t, f], i) => { marimba(a, { t, f, g: 0.42, pan: -0.3 + i * 0.2 }); celesta(a, { t, f, g: 0.14, pan: 0.3 - i * 0.2 }); });
    accord(cor, a, 0.54, ['re4', 'la4', 'fa#5'], 0.13, 0.5); basse(a, { t: 0.2, f: 'la2', g: 0.4, d: 0.5 }); basse(a, { t: 0.54, f: 're3', g: 0.55, d: 1 });
    celesta(a, { t: 0.76, f: 'fa#6', g: 0.12, d: 0.8 });
    a.piece(0.6, 0.2, 3600);
  } },
  'zone-liberee': { d: 2.5, stereo: true, faire(a) {
    // les volets se lèvent
    let t = 0;
    for (let i = 0; i < 16; i++) { a.frappe('ferblanc', { t, f: 560 * 1.045 ** i, g: 0.2, duree: 0.4, eclat: 0.6, pan: -0.5 + i * 0.06 }); t += 0.037 - i * 0.0009; }
    a.bruit({ couleur: 'rose', g: 0.3, env: [[0, 0], [0.1, 0.8], [0.4, 1], [0.48, 0]], tremble: [44, 0.7], filtres: [['bandpass', [[0, 600], [0.45, 1700]], 1]] });
    a.frappe('planche', { t: 0.47, f: 180, g: 0.4, duree: 0.7 });
    // les cloches répondent
    ([[0.5, 587.3, 0.5, -0.3], [0.74, 440, 0.46, 0.35], [0.96, 740, 0.42, 0], [1.2, 587.3, 0.46, -0.3], [1.42, 880, 0.3, 0.35]] as const).forEach(([u, f, g, pan]) => a.frappe('cloche', { t: u, f, g, duree: 0.7, eclat: 0.6, pan }));
    accord(cor, a, 0.5, ['re4', 'la4'], 0.17, 0.42); accord(cor, a, 0.96, ['sol4', 'si4'], 0.16, 0.22); accord(cor, a, 1.2, ['la4', 're5', 'fa#5'], 0.17, 0.6);
    basse(a, { t: 0.5, f: 're3', g: 0.55 }); basse(a, { t: 0.96, f: 'sol2', g: 0.5, d: 0.5 }); basse(a, { t: 1.2, f: 're3', g: 0.6, d: 1.2 });
    a.piece(0.8, 0.22, 3600);
  } }
};

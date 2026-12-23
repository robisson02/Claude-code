// Ce que répond chaque matière quand on la frappe : ses modes propres [rapport de fréquence, force, durée en secondes] et le
// bruit du contact [fréquence, durée, force]. Le bois et la terre s'éteignent vite, le métal et le verre tiennent ; les
// rapports sont ceux des corps réels (barre libre pour une lame, plaque ronde pour un couvercle, cloche accordée…).

export interface FicheMatiere {
  /** Fréquence du premier mode, si la recette n'en donne pas. */
  f: number;
  modes: readonly (readonly [number, number, number])[];
  contact: readonly [number, number, number];
  /** Désaccord au hasard de chaque mode : deux coups ne sont jamais les mêmes. */
  ecart: number;
}

export const MATIERES = {
  // Corps qui s'éteignent vite
  bois: { f: 620, modes: [[1, 1, 0.042], [1.43, 0.45, 0.034], [1.86, 0.6, 0.03], [2.71, 0.5, 0.022], [3.32, 0.3, 0.018], [3.9, 0.3, 0.015], [5.3, 0.18, 0.01], [7.2, 0.09, 0.007]], contact: [2100, 0.003, 0.5], ecart: 0.02 },
  planche: { f: 150, modes: [[1, 0.5, 0.06], [1.52, 0.65, 0.05], [2.05, 0.72, 0.044], [2.71, 0.7, 0.038], [3.4, 0.62, 0.032], [4.2, 0.5, 0.026], [5.3, 0.4, 0.02], [6.6, 0.28, 0.016], [8.1, 0.18, 0.012], [10.2, 0.1, 0.009]], contact: [1300, 0.005, 0.7], ecart: 0.03 },
  pierre: { f: 1100, modes: [[1, 0.8, 0.014], [1.7, 0.6, 0.011], [2.6, 0.45, 0.008], [3.9, 0.25, 0.006]], contact: [2500, 0.004, 1.1], ecart: 0.04 },
  terre: { f: 190, modes: [[1, 0.6, 0.036], [1.6, 0.45, 0.028], [2.5, 0.3, 0.02], [3.7, 0.18, 0.013]], contact: [560, 0.02, 1.3], ecart: 0.05 },
  pate: { f: 150, modes: [[1, 0.5, 0.042], [1.7, 0.45, 0.034], [2.6, 0.35, 0.025], [3.8, 0.2, 0.017]], contact: [760, 0.019, 1.3], ecart: 0.04 },
  croute: { f: 230, modes: [[1, 0.8, 0.046], [1.9, 0.65, 0.034], [3.1, 0.45, 0.022], [4.4, 0.28, 0.014], [6.2, 0.16, 0.009]], contact: [1800, 0.007, 1], ecart: 0.03 },
  // Corps qui tiennent
  couvercle: { f: 330, modes: [[1, 0.7, 0.7], [1.007, 0.45, 0.62], [2.08, 0.9, 0.5], [2.095, 0.4, 0.46], [3.41, 0.6, 0.32], [4.2, 0.36, 0.25], [5, 0.28, 0.2], [5.93, 0.2, 0.15], [7.1, 0.12, 0.1]], contact: [2400, 0.003, 0.25], ecart: 0.006 },
  marmite: { f: 196, modes: [[1, 1, 0.42], [1.62, 0.35, 0.3], [2.43, 0.55, 0.28], [3.8, 0.35, 0.18], [5.1, 0.22, 0.12], [6.9, 0.12, 0.08]], contact: [1500, 0.004, 0.35], ecart: 0.008 },
  fonte: { f: 360, modes: [[1, 1, 0.16], [2.3, 0.6, 0.11], [3.7, 0.4, 0.075], [5.2, 0.25, 0.05], [6.9, 0.13, 0.035]], contact: [2000, 0.004, 0.45], ecart: 0.01 },
  lame: { f: 1300, modes: [[1, 1, 0.42], [2.756, 0.55, 0.24], [5.404, 0.26, 0.12], [8.93, 0.1, 0.06]], contact: [4200, 0.002, 0.22], ecart: 0.008 },
  ferblanc: { f: 900, modes: [[1, 1, 0.12], [1.47, 0.7, 0.1], [2.21, 0.6, 0.08], [3.3, 0.45, 0.06], [4.6, 0.25, 0.04], [6.1, 0.12, 0.03]], contact: [3400, 0.002, 0.4], ecart: 0.015 },
  piece: { f: 2350, modes: [[1, 1, 0.12], [1.51, 0.6, 0.1], [2.27, 0.42, 0.07], [3.1, 0.18, 0.045]], contact: [5200, 0.001, 0.2], ecart: 0.012 },
  sonnette: { f: 1760, modes: [[1, 1, 0.5], [1.003, 0.4, 0.44], [2.41, 0.3, 0.26], [3.87, 0.12, 0.14], [5.4, 0.05, 0.08]], contact: [3600, 0.0015, 0.12], ecart: 0.002 },
  cloche: { f: 440, modes: [[0.5, 0.45, 1.3], [1, 0.7, 0.95], [1.19, 0.5, 0.75], [1.5, 0.28, 0.55], [2, 0.9, 0.55], [2.51, 0.3, 0.33], [3.01, 0.24, 0.26], [4.1, 0.14, 0.17]], contact: [2600, 0.003, 0.14], ecart: 0.003 },
  verre: { f: 2100, modes: [[1, 1, 0.2], [2.32, 0.42, 0.12], [4.25, 0.16, 0.07]], contact: [5000, 0.001, 0.16], ecart: 0.01 },
  // Les instruments à lames
  marimba: { f: 440, modes: [[1, 1, 0.26], [3.98, 0.2, 0.06], [9.7, 0.05, 0.02]], contact: [900, 0.006, 0.14], ecart: 0.0015 },
  celesta: { f: 880, modes: [[1, 1, 0.5], [2.001, 0.1, 0.34], [3.98, 0.12, 0.14], [6.7, 0.03, 0.06]], contact: [1800, 0.004, 0.05], ecart: 0.001 },
  kalimba: { f: 440, modes: [[1, 1, 0.42], [2.003, 0.06, 0.25], [5.92, 0.13, 0.06], [10.4, 0.03, 0.02]], contact: [1300, 0.004, 0.18], ecart: 0.002 }
} as const satisfies Record<string, FicheMatiere>;

export type Matiere = keyof typeof MATIERES;

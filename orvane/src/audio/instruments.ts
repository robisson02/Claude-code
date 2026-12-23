// Les instruments des jingles et des nappes : des ustensiles de cuisine accordés, un accordéon de comptoir, une contrebasse.
// Tout le jeu chante dans la gamme de ré majeur (ré mi fa# sol la si do#) : deux sons qui se croisent s'accordent toujours.
import { Atelier, note } from './atelier';

export interface Jeu { t: number; f: number | string; g?: number; d?: number; pan?: number; vers?: AudioNode }
const hz = (f: number | string): number => (typeof f === 'string' ? note(f) : f);
/** Une lame courte (aiguë) s'éteint plus vite. */
const tenue = (f: number, ref: number): number => Math.max(0.35, Math.min(1.8, (ref / f) ** 0.6));

export function marimba(a: Atelier, { t, f, g = 0.5, pan, vers, d = 1 }: Jeu): void { const h = hz(f); a.frappe('marimba', { t, f: h, g, pan, vers, duree: d * tenue(h, 440) }); }
export function celesta(a: Atelier, { t, f, g = 0.3, pan, vers, d = 1 }: Jeu): void { const h = hz(f); a.frappe('celesta', { t, f: h, g, pan, vers, duree: d * tenue(h, 880) }); }
export function kalimba(a: Atelier, { t, f, g = 0.4, pan, vers, d = 1 }: Jeu): void { const h = hz(f); a.frappe('kalimba', { t, f: h, g, pan, vers, duree: d * tenue(h, 440) }); }
export function sonnette(a: Atelier, { t, f = 1760, g = 0.3, pan, vers, d = 1 }: Partial<Jeu> & { t: number }): void { a.frappe('sonnette', { t, f: hz(f), g, pan, vers, duree: d }); }

/** Accordéon musette : deux anches un peu désaccordées, qui battent doucement. */
export function accordeon(a: Atelier, { t, f, g = 0.16, d = 0.3, pan, vers }: Jeu): void {
  const h = hz(f), onde = a.onde('anche', () => [1, 0.7, 0.52, 0.4, 0.28, 0.2, 0.14, 0.09, 0.06, 0.04]);
  for (const k of [0.9972, 1.0031]) {
    a.ton({ t, f: h * k, onde, g: g * 0.5, a: 0.028, m: Math.max(0, d - 0.03), r: 0.035, pan, vers, filtres: [['lowpass', Math.min(5200, 900 + h * 3.2)], ['peaking', 1150, 1, 3]] });
  }
}
/** Flûte de cuisine : presque un sinus, avec du souffle. */
export function flute(a: Atelier, { t, f, g = 0.2, d = 0.4, pan, vers }: Jeu): void {
  const h = hz(f), onde = a.onde('flute', () => [1, 0.16, 0.07, 0.02]);
  a.ton({ t, f: [[0, h * 0.985], [0.05, h]], onde, g, a: 0.045, m: Math.max(0, d - 0.045), r: 0.06, pan, vers, vibrato: [5.2, 14, 0.18] });
  a.bruit({ t, g: g * 0.055, env: [[0, 0], [0.025, 1], [0.12, 0.45], [Math.max(0.14, d), 0.3], [Math.max(0.14, d) + 0.08, 0]], pan, vers, filtres: [['bandpass', h * 1.5, 2.5], ['lowpass', 5000]] });
}
/** Cor feutré : l'éclat vient avec le souffle, puis s'arrondit. */
export function cor(a: Atelier, { t, f, g = 0.22, d = 0.5, pan, vers }: Jeu): void {
  const h = hz(f), onde = a.onde('cor', () => [1, 0.8, 0.6, 0.42, 0.27, 0.17, 0.1, 0.06, 0.035]);
  for (const k of [0.9985, 1.0016]) {
    a.ton({ t, f: [[0, h * k * 0.99], [0.07, h * k]], onde, g: g * 0.5, a: 0.06, m: Math.max(0, d - 0.06), r: 0.09, pan, vers, filtres: [['lowpass', [[0, h * 1.6], [0.12, h * 4], [d + 0.2, h * 2]]]] });
  }
}
/** Contrebasse pincée. */
export function basse(a: Atelier, { t, f, g = 0.5, d = 0.9, pan, vers }: Jeu): void {
  const h = hz(f);
  a.corde({ t, f: h, g, tient: d, clarte: 0.22, pan, vers });
  a.ton({ t, f: h * 2, onde: 'triangle', g: g * 0.12, a: 0.006, r: d * 0.16, pan, vers });
}
/** Harpe, guitare à dos rond : une corde pincée. */
export function pincee(a: Atelier, { t, f, g = 0.4, d = 1.4, pan, vers }: Jeu): void { a.corde({ t, f: hz(f), g, tient: d, clarte: 0.42, pan, vers }); }

/** Nappe : trois voix lentes et feutrées par note, qui respirent. */
export function nappe(a: Atelier, { t, f, g = 0.1, d = 4, pan = 0, vers, eclat = 1, attaque = 1.1 }: Jeu & { eclat?: number; attaque?: number }): void {
  const h = hz(f), onde = a.onde('nappe', () => [1, 0.42, 0.24, 0.15, 0.09, 0.06, 0.04, 0.025]), coupe = (420 + h * 1.4) * eclat;
  [0.9965, 1.0005, 1.0042].forEach((k, i) => {
    a.ton({ t, f: h * k, onde, g: g * 0.42, a: attaque, m: Math.max(0.05, d - attaque), r: 0.7, pan: pan + (i - 1) * 0.35, vers, filtres: [['lowpass', [[0, coupe * 0.6], [d * 0.45, coupe], [d + 1, coupe * 0.55]]]] });
  });
}
/** Chœur bouche fermée, pour les grands lieux et les boss. */
export function choeur(a: Atelier, { t, f, g = 0.12, d = 3, pan = 0, vers }: Jeu): void {
  const h = hz(f), onde = a.onde('voix', () => [1, 0.62, 0.45, 0.36, 0.3, 0.24, 0.2, 0.16, 0.13, 0.1, 0.08, 0.06]), sortie = a.ctx.createGain();
  sortie.connect(vers ?? a.sortie);
  const gorge = a.corps([[420, 4, 1], [760, 6, 0.7], [2400, 7, 0.16]], sortie);
  [0.994, 1.0015, 1.007].forEach((k, i) => a.ton({ t, f: h * k, onde, g: g * 0.6, a: 0.5, m: Math.max(0.05, d - 0.5), r: 0.5, pan: pan + (i - 1) * 0.3, vers: gorge, vibrato: [4.6 + i * 0.5, 13, 0.6] }));
}

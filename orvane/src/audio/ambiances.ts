// Les fonds naturels, à bas volume : un lit de quelques secondes qui tourne sans couture (vent, vagues, feu, rumeur), et de
// petites touches qui passent au hasard (oiseau, goutte, mouette, chouette, pièce qui tinte). L'heure change ce qu'on entend.
import { Atelier } from './atelier';
import { canauxDe, fabriquer, horsLigne, lire } from './banque';
import { moyenneDe } from './finition';
import { sonnette } from './instruments';
import { AMBIANCES, ambiancePour, type NomAmbiance } from './manifeste';
import type { Recette } from './recettes';
import { FREQUENCE, type Regie, type Suiveur, type Voix } from './regie';
import { attendre, derouler, paquets } from './souffle';

export type Moment = 'aube' | 'jour' | 'soir' | 'nuit';
interface Lit { /** Durée de la boucle, en secondes. */ d: number; faire(a: Atelier, d: number, nuit: boolean): void }
interface Touche extends Recette { variantes?: number; /** Poids au tirage. */ part: number; /** Force, en dB (les bruitages ordinaires sont à −18,5). */ force: number; quand?: readonly Moment[] }

const SR = 24000;
/** La fin du lit se fond dans son début. */
const COUTURE = 1.6;
/** Force moyenne d'un lit, en dB : on le remarque surtout quand il s'arrête. */
const NIVEAU_LIT = -33;
const JOUR: readonly Moment[] = ['aube', 'jour'], SOIR: readonly Moment[] = ['soir', 'nuit'];

// --- De quoi composer un lit --------------------------------------------------------------------------------------------

/** Un vent : une bande de bruit qui se promène et respire. */
function vent(a: Atelier, d: number, f: number, g: number, o: { q?: number; vitesse?: number; creux?: number; pan?: number } = {}): void {
  const { q = 0.8, vitesse = 0.35, creux = 0.7, pan = 0 } = o, n = Math.ceil(d / 1.7), marche = Array.from({ length: n + 1 }, (_, i): [number, number] => [(i * d) / n, f * a.entre(0.72, 1.38)]);
  a.bruit({ couleur: 'rose', g, env: [[0, 1], [d, 1]], tremble: [vitesse, creux], filtres: [['bandpass', marche, q]], pan });
}
/** Des grillons : trois petits coups serrés, une pause, chacun à son allure. */
function grillons(a: Atelier, d: number, g: number): void {
  for (const [f, rythme, part, pan] of [[4150, 0.62, 1, -0.6], [4480, 0.78, 0.65, 0.55], [3900, 0.95, 0.45, 0.05]] as const) a.plus(() => {
    const sr = a.ctx.sampleRate, n = Math.floor(0.024 * sr), coup = Float32Array.from({ length: n }, (_, i) => Math.sin((Math.PI * i) / n) ** 2 * Math.sin((2 * Math.PI * f * i) / sr)), x = new Float32Array(Math.ceil(d * sr));
    for (let t = a.entre(0, rythme); t < d - 0.2; t += a.environ(rythme, 0.08)) {
      const force = a.entre(0.6, 1);
      for (let k = 0; k < 3; k++) for (let i = 0, de = Math.floor((t + k * 0.034) * sr); i < n; i++) x[de + i]! += force * coup[i]!;
    }
    a.jouer(x, { g: g * part, pan });
  });
}
/** Des feuilles qui frémissent par rafales, à gauche puis à droite. */
const feuilles = (a: Atelier, d: number, g: number): void => { for (const pan of [-0.7, 0.7]) a.bruit({ g, env: [[0, 1], [d, 1]], tremble: [0.7, 1], pan, filtres: [['bandpass', 3000, 0.7], ['lowpass', 5600]] }); };
/** Une foule lointaine : chacun dit sa phrase sur son ton, se tait, reprend. On n'en comprend pas un mot. */
function rumeur(a: Atelier, d: number, bavards: number, g: number): void {
  const loin = a.salle(0.9, 0.8, 1700), onde = a.onde('foule', () => [1, 0.85, 0.75, 0.62, 0.5, 0.42, 0.36, 0.3, 0.25, 0.2, 0.16, 0.12]);
  for (let i = 0; i < bavards; i++) {
    const pan = a.entre(-0.9, 0.9), grave = i % 2 ? a.entre(170, 235) : a.entre(100, 140), force = g * a.entre(0.5, 1);
    for (let t = a.entre(-1, 1.5); t < d - 0.6; t += a.entre(0.5, 2.6)) {
      const syllabes = a.alea.entier(3, 9), env: [number, number][] = [[0, 0]], ton: [number, number][] = [[0, grave * 1.1]], voyelle: [number, number][] = [[0, 480]], debut = Math.max(0, t);
      let u = 0;
      for (let k = 0; k < syllabes; k++) {
        const s = a.entre(0.13, 0.25);
        env.push([u + s * 0.3, a.entre(0.55, 1)], [u + s * 0.75, 0.5], [u + s, 0.08]); ton.push([u + s * 0.5, grave * a.entre(0.95, 1.28) * (1 - (0.16 * k) / syllabes)]); voyelle.push([u + s * 0.5, a.entre(360, 760)]);
        u += s;
      }
      a.plus(() => { a.ton({ t: debut, f: ton, onde, g: force, env, pan, vers: a.corps([[voyelle, 2.6, 1], [a.entre(1000, 1700), 4, 0.5]], loin, debut) }); });
      t = debut + u;
    }
  }
}

const LITS: Readonly<Record<NomAmbiance, Lit>> = {
  foret: { d: 15, faire(a, d, nuit) {
    vent(a, d, 430, 0.5, { pan: -0.6, creux: 0.95 }); vent(a, d, 700, 0.4, { pan: 0.6, vitesse: 0.45, creux: 1 });
    feuilles(a, d, nuit ? 0.06 : 0.16);
    if (nuit) grillons(a, d, 0.3);
  } },
  mer: { d: 19, faire(a, d) {
    for (const pan of [-0.5, 0.5]) a.bruit({ couleur: 'rose', g: 0.16, env: [[0, 1], [d, 1]], tremble: [0.3, 0.8], pan, filtres: [['bandpass', 380, 0.7]] });
    // trois vagues : elles enflent, se brisent, et l'écume se retire
    for (const [t, g, pan] of [[0.4, 0.9, -0.35], [6.6, 0.7, 0.4], [12.6, 0.8, 0]] as const) for (const cote of [-0.45, 0.45]) {
      a.bruit({ t, couleur: 'rose', g: 0.4 * g, pan: pan + cote, env: [[0, 0], [1.6, 0.3], [2.5, 1], [3.6, 0.5], [6.4, 0]], filtres: [['lowpass', [[0, 340], [2.5, 1900], [6.4, 440]]], ['highpass', 200]] });
      a.bruit({ t: t + 1.9, g: 0.2 * g, pan: cote - pan * 0.5, env: [[0, 0], [0.7, 1], [1.8, 0.45], [4.6, 0]], tremble: [9, 0.5], filtres: [['bandpass', [[0, 2100], [1, 3300], [4.6, 2500]], 0.6]] });
      a.grains({ t: t + 2.6, genre: 'bulle', d: 3, n: 26, f: [900, 2600], tient: [0.003, 0.01], profil: x => 1 - x, g: 0.09 * g, pan: cote });
    }
  } },
  marche: { d: 16, faire(a, d, nuit) {
    rumeur(a, d, nuit ? 3 : 9, nuit ? 0.16 : 0.12);
    for (const pan of [-0.6, 0.6]) a.bruit({ couleur: 'rose', g: nuit ? 0.05 : 0.08, env: [[0, 1], [d, 1]], tremble: [1.6, 0.8], pan, filtres: [['bandpass', 560, 0.8]] });
    if (nuit) grillons(a, d, 0.12);
  } },
  grotte: { d: 17, faire(a, d) {
    vent(a, d, 230, 0.34, { q: 1.1, vitesse: 0.2, creux: 0.8, pan: -0.4 }); vent(a, d, 260, 0.34, { q: 1.1, vitesse: 0.2, creux: 0.8, pan: 0.4 });
    vent(a, d, 430, 0.3, { q: 6, vitesse: 0.25, creux: 1, pan: -0.5 }); vent(a, d, 640, 0.24, { q: 8, vitesse: 0.3, creux: 1, pan: 0.5 });
    const echo = a.salle(1.6, 0.9, 2600);
    for (let i = 0; i < 6; i++) { const f = a.entre(700, 1500), t = a.entre(0.3, d - 1.2); a.ton({ t, f: [[0, f], [0.03, f * 1.5]], g: a.entre(0.25, 0.6), a: 0.001, r: 0.014, pan: a.entre(-0.8, 0.8), vers: echo }); }
  } },
  neige: { d: 16, faire(a, d) {
    vent(a, d, 600, 0.55, { q: 2.6, vitesse: 0.28, creux: 1, pan: -0.55 }); vent(a, d, 840, 0.42, { q: 4, vitesse: 0.34, creux: 1, pan: 0.55 }); vent(a, d, 360, 0.26, { q: 1, vitesse: 0.2, creux: 0.8 });
    a.bruit({ g: 0.05, env: [[0, 1], [d, 1]], tremble: [0.5, 1], pan: 0.3, filtres: [['highpass', 2400], ['lowpass', 4800]] });
  } },
  nuit: { d: 17, faire(a, d) { grillons(a, d, 0.5); vent(a, d, 400, 0.3, { vitesse: 0.22, creux: 1, pan: -0.5 }); vent(a, d, 560, 0.22, { vitesse: 0.3, creux: 1, pan: 0.5 }); feuilles(a, d, 0.035); } },
  usine: { d: 8, faire(a, d) {
    // le tapis tourne : un moteur rond, et des rouleaux qui cliquettent deux fois par seconde
    ([[98, 0.13, 0], [196.625, 0.12, -0.4], [294.25, 0.1, 0.4], [392.75, 0.05, 0]] as const).forEach(([f, g, pan], i) => { a.ton({ f, onde: 'triangle', g, env: [[0, 1], [d, 1]], tremble: [3 + i, 0.5], pan }); });
    for (const pan of [-0.6, 0.6]) a.bruit({ couleur: 'rose', g: 0.1, env: [[0, 1], [d, 1]], tremble: [5, 0.7], pan, filtres: [['bandpass', 620, 0.8]] });
    for (let k = 0; k * 0.5 < d; k++) {
      const t = k * 0.5, fort = k % 4 === 0;
      a.frappe('fonte', { t, f: fort ? 370 : 392, g: fort ? 0.2 : 0.11, duree: 0.6, eclat: 0.7, pan: 0.35 }); a.frappe('bois', { t: t + 0.13, f: 640, g: 0.06, eclat: 0.5, pan: -0.35 });
      a.bruit({ t: t + 0.24, g: 0.09, a: 0.03, r: 0.035, pan: -0.35, filtres: [['bandpass', 1500, 1]] });
    }
    a.bruit({ t: 3.5, g: 0.16, env: [[0, 0], [0.05, 1], [0.9, 0]], pan: -0.6, filtres: [['bandpass', [[0, 3000], [0.9, 1800]], 0.7]] });
  } },
  four: { d: 14, faire(a, d) {
    for (const pan of [-0.5, 0.5]) {
      a.bruit({ couleur: 'brun', g: 0.2, env: [[0, 1], [d, 1]], tremble: [7, 0.8], pan, filtres: [['lowpass', 420]] }); a.bruit({ couleur: 'rose', g: 0.2, env: [[0, 1], [d, 1]], tremble: [9, 1], pan, filtres: [['bandpass', 620, 0.8]] });
      a.grains({ d: d - 0.1, n: 60, f: [900, 3800], tient: [0.0006, 0.004], ecart: 4.5, g: 0.7, pan: pan * 1.4 }); a.grains({ d: d - 0.1, n: 34, f: [450, 1700], tient: [0.001, 0.006], ecart: 4.5, g: 0.6, pan });
    }
  } }
};

// --- Les touches --------------------------------------------------------------------------------------------------------

/** Un trait d'oiseau : des syllabes sifflées, un peu d'écho de sous-bois. */
function siffler(a: Atelier, notes: readonly (readonly [t: number, de: number, vers: number, d: number])[], g = 0.5): void {
  for (const [t, de, vers, d] of notes) a.ton({ t, f: [[0, de], [d, vers]], g, env: [[0, 0], [Math.min(0.012, d * 0.3), 1], [d * 0.6, 0.7], [d, 0]] });
  a.piece(0.9, 0.4, 4200);
}
const hulule = (a: Atelier, t: number, d: number, g: number): void => {
  a.ton({ t, f: [[0, 355], [d * 0.3, 392], [d, 370]], g, env: [[0, 0], [0.07, 1], [d * 0.7, 0.8], [d, 0]], vibrato: [6, 10] }); a.bruit({ t, g: g * 0.05, env: [[0, 0], [0.08, 1], [d, 0]], filtres: [['bandpass', 760, 3]] });
};
const goutte = (a: Atelier, t: number, f: number, g: number): void => { a.ton({ t, f: [[0, f], [0.035, f * 1.7]], g, a: 0.001, r: 0.016 }); a.bruit({ t, g: g * 0.2, a: 0.001, r: 0.004, filtres: [['bandpass', f * 2, 1]] }); };

const OISEAUX: readonly Touche[] = [
  { part: 3, force: -33, quand: JOUR, d: 1.8, variantes: 3, faire(a, v) { // mésange : deux notes qui se répondent
    const h = [3700, 4100, 3400][v]!, b = h * 0.79; siffler(a, [0, 1, 2].flatMap(i => [[i * 0.3, h, h * 0.98, 0.09], [i * 0.3 + 0.13, b, b * 0.99, 0.11]] as const)); } },
  { part: 3, force: -34, quand: JOUR, d: 2, variantes: 3, faire(a) { // merle : une petite phrase ronde
    let t = 0; siffler(a, Array.from({ length: 6 }, () => { const f = a.entre(1750, 2900), d = a.entre(0.06, 0.19), n = [t, f, f * a.entre(0.82, 1.24), d] as const; t += d + a.entre(0.02, 0.09); return n; })); } },
  { part: 2, force: -35, quand: JOUR, d: 1.7, variantes: 2, faire(a) { // pinson : un trille qui descend
    siffler(a, Array.from({ length: 11 }, (_, i) => [i * 0.066, 4300 - i * 150 + a.entre(-60, 60), 3500 - i * 120, 0.05] as const)); } },
  { part: 1, force: -33, quand: JOUR, d: 2.4, faire(a) { // coucou, en ré
    for (const t of [0, 1.05]) { a.ton({ t, f: 740, g: 0.5, env: [[0, 0], [0.03, 1], [0.17, 0.7], [0.24, 0]] }); a.ton({ t: t + 0.32, f: 587.3, g: 0.5, env: [[0, 0], [0.03, 1], [0.26, 0.7], [0.36, 0]] }); } a.piece(1.2, 0.6, 2400); } }
];
const CHOUETTE: Touche = { part: 2, force: -33, quand: SOIR, d: 3.4, variantes: 2, faire(a, v) { hulule(a, 0, 0.42, 0.5); hulule(a, v ? 0.9 : 0.75, 0.18, 0.35); hulule(a, v ? 1.2 : 1.02, 0.18, 0.4); hulule(a, v ? 1.5 : 1.3, 0.62, 0.5); a.piece(1.4, 0.7, 1500); } };
const GOUTTES: Touche = { part: 3, force: -31, d: 2.6, variantes: 4, faire(a, v) { goutte(a, 0, a.entre(620, 1300), 0.6); if (v % 2) goutte(a, a.entre(0.16, 0.4), a.entre(700, 1500), 0.35); a.piece(1.9, 0.9, 2600); } };

export const TOUCHES: Readonly<Record<NomAmbiance, { /** Secondes entre deux touches. */ pause: readonly [number, number]; liste: readonly Touche[] }>> = {
  foret: { pause: [3.5, 9], liste: [...OISEAUX, CHOUETTE] },
  mer: { pause: [8, 20], liste: [{ part: 1, force: -34, quand: ['aube', 'jour', 'soir'], d: 2.8, variantes: 3, faire(a, v) { // mouettes au loin
    const bec = a.corps([[1250, 3, 1], [2500, 4, 0.5]]), onde = a.onde('mouette', () => [1, 0.8, 0.7, 0.5, 0.35, 0.2]);
    let t = 0; for (let i = 0; i < 2 + v; i++) { const d = i ? 0.22 : 0.42; a.ton({ t, onde, f: [[0, 820], [d * 0.25, 1180], [d, 760]], g: 0.4, env: [[0, 0], [0.04, 1], [d * 0.6, 0.7], [d, 0]], vers: bec }); t += d + a.entre(0.05, 0.12); }
    a.piece(1.3, 0.8, 2600); } }] },
  marche: { pause: [3, 8], liste: [
    { part: 3, force: -34, quand: ['aube', 'jour', 'soir'], d: 1, variantes: 2, faire(a, v) { a.frappe('piece', { f: v ? 2300 : 2600, g: 0.6 }); a.frappe('piece', { t: 0.07, f: 2900, g: 0.5 }); a.piece(0.7, 0.6, 2600); } },
    { part: 3, force: -34, quand: ['aube', 'jour', 'soir'], d: 1.2, variantes: 2, faire(a, v) { a.frappe('planche', { f: v ? 190 : 230, g: 0.8 }); a.frappe('bois', { t: 0.03, f: 520, g: 0.4 }); a.frappe('planche', { t: 0.16, f: 250, g: 0.3 }); a.piece(0.7, 0.6, 1800); } },
    { part: 1, force: -36, quand: ['aube', 'jour'], d: 1.6, faire(a) { sonnette(a, { t: 0, f: 'la6', g: 0.4, d: 0.8 }); a.piece(0.9, 0.8, 2600); } }, { ...CHOUETTE, force: -37 }] },
  grotte: { pause: [2.5, 8], liste: [GOUTTES, { part: 1, force: -34, d: 2.4, variantes: 2, faire(a) { // un caillou qui roule
    let t = 0; for (let i = 0; i < 6; i++) { a.frappe('pierre', { t, f: a.entre(800, 1500), g: 0.6 * 0.72 ** i }); t += a.entre(0.07, 0.19); } a.piece(1.7, 0.8, 2200); } }] },
  neige: { pause: [7, 18], liste: [{ part: 2, force: -32, d: 1.6, variantes: 2, faire(a) { // un paquet de neige tombe
    a.bruit({ couleur: 'rose', g: 0.5, env: [[0, 0], [0.18, 1], [0.24, 0.2], [0.5, 0]], filtres: [['bandpass', 1300, 0.7]] }); a.frappe('pate', { t: 0.22, f: 170, g: 0.9, contact: 1 }); a.grains({ t: 0.24, d: 0.4, n: 40, f: [600, 2600], tient: [0.0008, 0.003], profil: x => 1 - x, g: 0.4 }); a.piece(0.5, 0.25, 1800); } }] },
  nuit: { pause: [8, 20], liste: [CHOUETTE] },
  usine: { pause: [5, 14], liste: [{ part: 1, force: -34, d: 2, variantes: 3, faire(a, v) { // une tôle, loin
    a.frappe('fonte', { f: [220, 294, 247][v]!, g: 0.7, duree: 1.4 }); a.frappe('ferblanc', { t: 0.02, f: 700, g: 0.3 }); a.piece(1.5, 0.9, 1600); } }] },
  four: { pause: [6, 16], liste: [{ part: 1, force: -31, d: 1.4, variantes: 2, faire(a) { // une bûche glisse
    a.grains({ d: 0.35, n: 30, f: [700, 3200], tient: [0.0008, 0.004], profil: x => Math.sin(Math.PI * x), g: 0.7 }); a.frappe('planche', { t: 0.14, f: 210, g: 0.5, duree: 0.6 }); a.bruit({ t: 0.1, couleur: 'rose', g: 0.4, env: [[0, 0], [0.12, 1], [0.7, 0]], tremble: [14, 0.6], filtres: [['lowpass', 900]] }); a.piece(0.4, 0.2, 2000); } }] }
};

/** Rend un lit (ou lit l'enregistrement qui le remplace) et noue sa boucle : ce qui dépasse la fin se fond dans le début. */
export async function rendreLit(nom: NomAmbiance, nuit: boolean): Promise<AudioBuffer | null> {
  const fiche = AMBIANCES[nom], fichier = nuit ? fiche.fichierNuit : fiche.fichier, lu = fichier ? await lire(fichier, SR) : null;
  return horsLigne() && derouler(faireLit(nom, nuit, lu && lu.duration > 3 * COUTURE ? canauxDe(lu) : null));
}
function* faireLit(nom: NomAmbiance, nuit: boolean, lu: Float32Array[] | null): Generator<unknown, AudioBuffer, unknown> {
  const Hors = horsLigne()!, lit = LITS[nom], k = Math.round(COUTURE * SR);
  let brut = lu;
  if (!brut) {
    const ctx = new Hors(2, Math.round(lit.d * SR) + k, SR), a = new Atelier(ctx, `${nom}${nuit ? ' nuit' : ''}`, true);
    lit.faire(a, lit.d + COUTURE, nuit);
    yield* a.batir();
    brut = canauxDe(yield* attendre(ctx.startRendering()));
  }
  const n = brut[0]!.length - k, gain = 10 ** ((NIVEAU_LIT - (yield* moyenneDe(brut, SR))) / 20), noue = new AudioBuffer({ numberOfChannels: brut.length, length: n, sampleRate: SR });
  for (const [c, x] of brut.entries()) {
    const y = noue.getChannelData(c);
    for (const [de, fin] of paquets(0, n)) {
      for (let i = de; i < fin; i++) { const u = (i / k) * (Math.PI / 2); y[i] = gain * (i < k ? x[i]! * Math.sin(u) + x[n + i]! * Math.cos(u) : x[i]!); }
      yield;
    }
  }
  return noue;
}

export class Ambiances implements Suiveur {
  /** Demandée par la scène ; à défaut, celle qui accompagne la nappe de secours. */
  private voulue: NomAmbiance | null = null;
  private secours: NomAmbiance | null = null;
  private moment: Moment = 'jour';
  private joue: { cle: string; nom: NomAmbiance; voix: Voix | null } | null = null;
  private minuteur: ReturnType<typeof setTimeout> | undefined;
  private readonly lits = new Map<string, Promise<AudioBuffer | null>>();
  private readonly touches = new Map<string, Promise<AudioBuffer | null>>();
  private readonly inconnues = new Set<string>();

  constructor(private readonly regie: Regie) {}
  get enCours(): string | null { return this.joue?.cle ?? null; }

  /** Accepte un nom d'ambiance ou un style de carte. */
  demander(nom: string | null): void {
    this.voulue = nom === null ? null : nom in AMBIANCES ? (nom as NomAmbiance) : ambiancePour(nom);
    if (nom !== null && !this.voulue && !this.inconnues.has(nom)) { this.inconnues.add(nom); console.warn(`Ambiance inconnue : ${nom}`); }
    this.accorder();
  }
  secourir(nom: NomAmbiance | null): void { if (nom !== this.secours) { this.secours = nom; this.accorder(); } }
  regler(m: Moment): void { if (m !== this.moment) { this.moment = m; this.accorder(); } }

  accorder(): void {
    // Page cachée : le contexte dort, tout reprendra où c'en était.
    if (this.regie.cachee) { clearTimeout(this.minuteur); return; }
    const nom = this.regie.actif('sons') ? this.voulue ?? this.secours : null, nuit = SOIR.includes(this.moment) && (nom === 'foret' || nom === 'marche'), cle = nom && `${nom}${nuit ? '#nuit' : ''}`;
    if (cle !== (this.joue?.cle ?? null)) {
      this.joue?.voix?.couper(2);
      const j: Ambiances['joue'] = nom && cle ? { cle, nom, voix: null } : null;
      this.joue = j;
      if (j) void this.lit(j.nom, nuit, j.cle).then(b => { if (b && this.joue === j) j.voix = this.regie.tenir(b, { nom: `fond ${j.cle}`, bus: 'fonds', volume: 1, entree: 2.2, boucle: true, depart: Math.random() * b.duration }); });
    }
    clearTimeout(this.minuteur);
    if (this.joue) this.attendre();
  }
  /** Deux lits en mémoire au plus. */
  private lit(nom: NomAmbiance, nuit: boolean, cle: string): Promise<AudioBuffer | null> {
    const p = this.lits.get(cle) ?? rendreLit(nom, nuit).catch((e: unknown) => { console.warn(`Ambiance « ${nom} » impossible à jouer`, e); return null; });
    this.lits.delete(cle); this.lits.set(cle, p);
    for (const vieux of this.lits.keys()) { if (this.lits.size <= 2) break; this.lits.delete(vieux); }
    return p;
  }
  private attendre(): void {
    const j = this.joue;
    if (!j) return;
    const { pause: [min, max] } = TOUCHES[j.nom];
    this.minuteur = setTimeout(() => { this.toucher(j.nom); this.attendre(); }, (min + Math.random() * (max - min)) * 1000);
  }
  private toucher(nom: NomAmbiance): void {
    const { ctx } = this.regie, liste = TOUCHES[nom].liste.map((t, i) => ({ t, i })).filter(({ t }) => !t.quand || t.quand.includes(this.moment));
    let x = Math.random() * liste.reduce((s, { t }) => s + t.part, 0);
    const choix = liste.find(({ t }) => (x -= t.part) <= 0);
    if (!ctx || !choix) return;
    const { t, i } = choix, v = Math.floor(Math.random() * (t.variantes ?? 1)), cle = `${nom} ${i}#${v}`;
    let p = this.touches.get(cle);
    if (!p) this.touches.set(cle, (p = fabriquer(cle, t, v, FREQUENCE, t.force).catch(() => null)));
    // Jamais au même endroit, jamais à la même distance.
    void p.then(b => { if (b && this.joue?.nom === nom && !this.regie.cachee) this.regie.passer(b, `touche ${nom}`, 0.55 + Math.random() * 0.55, Math.random() * 1.6 - 0.8, 2 ** ((Math.random() - 0.5) / 6)); });
  }
}

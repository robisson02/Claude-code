// Les nappes : dix petites pièces jouées par le code quand le morceau n'est pas là, pour que le jeu ne soit jamais muet. Un même
// air (la ré mi fa#) passe d'un lieu à l'autre, en majeur au marché, en mineur dans les pays éteints. Chaque pièce est calculée
// une fois, hors ligne et par petites tranches, puis rejouée comme un disque.
import { creerAlea } from '../noyau/alea';
import type { Alea } from '../types/commun';
import { Atelier } from './atelier';
import { canauxDe, horsLigne } from './banque';
import { accordeon, basse, celesta, choeur, cor, flute, kalimba, marimba, nappe, pincee, type Jeu } from './instruments';
import { MUSIQUES, type NomMusique } from './manifeste';
import { PAQUET, attendre, derouler, paquets } from './souffle';

/** Un instrument : ce qu'il joue, les secondes qui restent après la note, s'il est frappé (il sonne tout seul), s'il est large. */
interface Instrument { joue: (a: Atelier, j: Jeu) => void; reste: number; frappe?: true; large?: true }
const INSTRUMENTS = {
  marimba: { joue: marimba, reste: 1.4, frappe: true }, celesta: { joue: celesta, reste: 3, frappe: true }, kalimba: { joue: kalimba, reste: 2.6, frappe: true },
  accordeon: { joue: accordeon, reste: 0.25 }, flute: { joue: flute, reste: 0.4 }, cor: { joue: cor, reste: 0.55 }, basse: { joue: basse, reste: 0.05 }, pincee: { joue: pincee, reste: 0.05 },
  nappe: { joue: nappe, reste: 3.2, large: true }, choeur: { joue: choeur, reste: 2.6, large: true }
} as const satisfies Record<string, Instrument>;
type NomInstrument = keyof typeof INSTRUMENTS;

interface Piece {
  bpm: number;
  /** Longueur, en temps. */
  temps: number;
  /** Volume de la pièce finie : toutes se valent à l'oreille (réglé d'après mesure). */
  gain: number;
  /** Écho de la pièce : [durée, part, coupure des aigus]. */
  echo: readonly [number, number, number];
  faire(p: Partition): void;
}
/** Fréquence de rendu : la moitié de l'ordinaire suffit à ces timbres feutrés. */
const SR = 24000;

/** Une note ou un coup, fabriqué une seule fois et rejoué partout où il revient. */
interface Son { d: number; large: boolean; faire(a: Atelier): void }

/** De quoi écrire de la musique : le temps se compte en temps de mesure, les notes par leur nom. */
class Partition {
  readonly sons = new Map<string, Son>();
  readonly coups: { son: string; t: number; g: number; pan: number }[] = [];
  private readonly alea: Alea;
  constructor(graine: string, readonly pas: number) { this.alea = creerAlea(graine); }
  private entre(min: number, max: number): number { return min + this.alea.suivant() * (max - min); }

  /** Joue une ligne écrite : « la4:2 si4 - re5:1.5 | mi5:3 » (durée en temps, 1 par défaut ; - : silence ; | : pour l'œil). */
  ligne(joue: NomInstrument, de: number, texte: string, g: number, pan = 0, lie = 0.96): void {
    let u = de;
    for (const mot of texte.trim().split(/\s+/)) {
      if (mot === '|') continue;
      const [f = '-', d = '1'] = mot.split(':'), n = Number(d);
      if (f !== '-') this.une(joue, u, f, g, n * lie, pan);
      u += n;
    }
  }
  /** Une note, à peine en avance ou en retard, à peine plus forte ou plus douce : quelqu'un joue. */
  une(joue: NomInstrument, temps: number, f: string, g: number, d = 1, pan = 0): void {
    const i: Instrument = INSTRUMENTS[joue], s = Math.round((i.frappe ? Math.max(0.7, Math.min(1.7, d * this.pas * 1.3)) : d * this.pas) * 10) / 10;
    this.coup(`${joue} ${f} ${s}`, { d: (i.frappe ? 0 : s) + i.reste, large: i.large === true, faire: a => { i.joue(a, { t: 0, f, g: 1, d: s }); } }, temps, g, pan);
  }
  coup(cle: string, son: Son, temps: number, g: number, pan = 0): void {
    if (!this.sons.has(cle)) this.sons.set(cle, son);
    this.coups.push({ son: cle, t: Math.max(0, temps * this.pas + this.entre(-0.006, 0.01)), g: g * this.entre(0.88, 1.08), pan });
  }
  /** Un accord, étalé de gauche à droite. */
  accord(joue: NomInstrument, temps: number, notes: string, g: number, d: number, large = 0.5): void {
    const n = notes.split(' ');
    n.forEach((f, i) => { this.une(joue, temps, f, g, d, n.length > 1 ? large * ((2 * i) / (n.length - 1) - 1) : 0); });
  }

  // La batterie de cuisine
  marmite(temps: number, g: number, f = 98): void {
    this.coup(`marmite ${f}`, { d: 0.6, large: false, faire: a => { a.ton({ f: [[0, f * 1.9], [0.05, f * 1.05], [0.3, f * 0.9]], a: 0.002, r: 0.075 }); a.frappe('marmite', { f: f * 2.4, g: 0.3, duree: 0.35, eclat: 0.8 }); } }, temps, g);
  }
  planche(temps: number, g: number, pan = 0): void {
    this.coup('planche', { d: 0.35, large: false, faire: a => { a.frappe('planche', { f: 228, g: 0.8, duree: 0.7, eclat: 0.95 }); a.bruit({ g: 0.42, a: 0.001, r: 0.03, filtres: [['bandpass', 1500, 0.6]] }); } }, temps, g, pan);
  }
  cuillere(temps: number, g: number, f = 980, pan = 0.35): void { this.coup(`cuillere ${f}`, { d: 0.25, large: false, faire: a => { a.frappe('bois', { f, duree: 0.55, eclat: 0.55 }); } }, temps, g, pan); }
  /** Trois secousses différentes, tirées au sort. */
  saliere(temps: number, g: number, pan = -0.35): void {
    this.coup(`saliere ${this.alea.entier(0, 2)}`, { d: 0.12, large: false, faire: a => { a.grains({ d: 0.05, n: 16, f: [2600, 6000], tient: [0.0008, 0.003], filtres: [['highpass', 2200]] }); } }, temps, g, pan);
  }
  couvercle(temps: number, g: number, duree = 0.5, f = 370): void { this.coup(`couvercle ${f}`, { d: 3 * duree + 0.3, large: false, faire: a => { a.frappe('couvercle', { f, duree, eclat: 0.75 }); } }, temps, g, 0.2); }
  cloche(temps: number, g: number, f: number, pan = 0): void { this.coup(`cloche ${f}`, { d: 5, large: false, faire: a => { a.frappe('cloche', { f, eclat: 0.6 }); } }, temps, g, pan); }
  enclume(temps: number, g: number, pan = 0): void { this.coup('enclume', { d: 0.8, large: false, faire: a => { a.frappe('fonte', { f: 494 }); } }, temps, g, pan); }
  /** Une pincée de sucre qui tinte. */
  sucre(temps: number, g: number, pan: number): void { this.coup('sucre', { d: 1.6, large: false, faire: a => { a.grains({ genre: 'verre', d: 0.9, n: 7, f: [2300, 5200], tient: [0.03, 0.09] }); } }, temps, g, pan); }
}

const PIECES: Readonly<Record<NomMusique, Piece>> = {
  // Une valse lente : la clochette chante, la harpe répond.
  'titre': { bpm: 76, temps: 48, gain: 0.83, echo: [2.6, 0.42, 3400], faire(p) {
    const suite = ['re3 la3 re4 fa#4', 're3 la3 do#4 fa#4', 'sol2 re3 si3 re4', 'la2 mi3 la3 re4', 'si2 fa#3 la3 re4', 'fa#2 do#3 la3 mi4', 'sol2 re3 si3 re4', 'la2 mi3 la3 do#4',
      're3 la3 re4 fa#4', 're3 la3 do#4 fa#4', 'sol2 re3 si3 re4', 'mi3 si3 re4 sol4', 'fa#2 do#3 la3 mi4', 'si2 fa#3 la3 re4', 'la2 mi3 sol3 si3', 're3 la3 re4 fa#4'];
    for (const [i, s] of suite.entries()) {
      const n = s.split(' ');
      p.accord('nappe', i * 3, n.slice(1).join(' '), 0.07, 3);
      p.une('pincee', i * 3, n[0]!, 0.3, 4, -0.1); [1, 2, 3].forEach(k => { p.une('pincee', i * 3 + 0.5 + k * 0.5, n[k]!, 0.17, 3, -0.3 + k * 0.2); });
    }
    const air = 'la4 re5 mi5 | fa#5:3 | mi5 re5 si4 | la4:3 | la4 re5 mi5 | la5:3 | fa#5 mi5 re5 | mi5:3 | la4 re5 mi5 | fa#5:2 la5 | si5:2 la5 | sol5 fa#5 mi5 | fa#5:2 mi5 | re5:2 si4 | mi5 re5 do#5 | re5:3';
    p.ligne('celesta', 0, air, 0.2, 0.15); p.ligne('kalimba', 0, air, 0.11, -0.15);
    p.ligne('flute', 24, 'la4 re5 mi5 | fa#5:2 la5 | si5:2 la5 | sol5 fa#5 mi5 | fa#5:2 mi5 | re5:2 si4 | mi5 re5 do#5 | re5:3', 0.07);
  } },
  // Sol lydien : tout flotte, rien ne pèse.
  'astrelier': { bpm: 66, temps: 40, gain: 0.92, echo: [3.2, 0.6, 4200], faire(p) {
    const suite = ['sol2 re4 la4 si4', 'sol2 do#4 mi4 la4', 'mi3 si3 re4 fa#4', 'fa#2 la3 re4 fa#4', 'sol2 la3 si3 re4', 'sol2 do#4 mi4 la4', 'fa#3 la3 do#4 mi4', 'si2 la3 re4 fa#4', 'mi3 si3 re4 sol4', 'sol2 la3 si3 mi4'];
    for (const [i, s] of suite.entries()) {
      const n = s.split(' ');
      p.accord('nappe', i * 4, n.slice(1).join(' '), 0.085, 4, 0.7); p.une('nappe', i * 4, n[0]!, 0.06, 4);
      [1, 2, 3, 2, 3, 1, 2, 3].forEach((k, j) => { if (j) p.une('celesta', i * 4 + j / 2, n[k]!.replace(/\d$/, o => String(Number(o) + 1)), 0.055, 2, j % 2 ? 0.55 : -0.55); });
    }
    p.ligne('celesta', 0, '- re5 sol5 la5 | si5:3 la5 | sol5:2 fa#5 mi5 | re5:4 | - re5 sol5 la5 | do#6:3 si5 | la5:2 mi5:2 | fa#5:4 | si5 la5 sol5 fa#5 | sol5:4', 0.24);
    // le sucre des étoiles
    for (let i = 0; i < 9; i++) p.sucre(1.5 + i * 4.1, 0.035, i % 2 ? 0.7 : -0.7);
  } },
  // Une valse de comptoir : accordéon, contrebasse, et la main gauche qui fait poum-tchac-tchac.
  'grand-etal': { bpm: 150, temps: 96, gain: 1.15, echo: [0.9, 0.24, 3200], faire(p) {
    const main: Record<string, string> = { D: 'la3 re4 fa#4', E: 'sol3 si3 mi4', A: 'sol3 do#4 mi4', B: 'fa#3 si3 re4', G: 'sol3 si3 re4', F: 'fa#3 la3 do#4' };
    const pied: Record<string, readonly [string, string]> = { D: ['re3', 'la2'], E: ['mi3', 'si2'], A: ['la2', 'mi3'], B: ['si2', 'fa#2'], G: ['sol2', 're3'], F: ['fa#2', 'do#3'] };
    for (const [i, m] of [...'DDEADBEADDEAGADDBBFFGDEADDEAGADD'].entries()) {
      p.une('basse', i * 3, pied[m]![i % 2]!, 0.42, 1.6);
      for (const k of [1, 2]) { p.accord('accordeon', i * 3 + k, main[m]!, 0.045, 0.3, 0.4); p.accord('pincee', i * 3 + k, main[m]!, 0.07, 1.2, 0.4); }
      if (i % 2) p.cuillere(i * 3 + 2, 0.09, 1040); p.cuillere(i * 3 + 1, 0.07, 860);
    }
    const refrain = 'la4 re5 mi5 | fa#5:2 re5 | sol5 fa#5 mi5 | do#5:2 la4 | si4 re5 sol5 | fa#5 mi5 do#5 | re5:3 | -:3';
    const air = `la4 re5 mi5 | fa#5:2 re5 | sol5 fa#5 mi5 | do#5:2 la4 | re5 fa#5 la5 | fa#5:2 re5 | mi5:0.5 fa#5:0.5 sol5 si4 | mi5:3 | ${refrain} | fa#5:1.5 sol5:0.5 fa#5 | re5:3 | mi5:1.5 fa#5:0.5 mi5 | do#5:3 | re5:1.5 mi5:0.5 re5 | la4:2 re5 | si4 re5 sol5 | fa#5 mi5:2 | ${refrain}`;
    p.ligne('accordeon', 0, air, 0.2, 0.12, 0.88);
    p.ligne('marimba', 0, air, 0.1, -0.25);
  } },
  // Au pas de promenade : une sanza, une guitare ronde, une flûte qui passe.
  'paisible': { bpm: 88, temps: 48, gain: 0.82, echo: [1.7, 0.34, 3400], faire(p) {
    const suite = ['re3 la3 re4 fa#4', 'si2 fa#3 la3 re4', 'sol2 re3 si3 re4', 'la2 mi3 la3 re4', 're3 la3 re4 fa#4', 'fa#2 do#3 la3 mi4', 'sol2 re3 si3 re4', 'la2 mi3 la3 do#4', 'si2 fa#3 la3 re4', 'sol2 re3 si3 re4', 'mi3 si3 re4 sol4', 're3 la3 re4 fa#4'];
    for (const [i, s] of suite.entries()) {
      const n = s.split(' ');
      p.accord('nappe', i * 4, n.slice(1).join(' '), 0.05, 4);
      [0, 2, 1, 3, 2, 3, 1, 2].forEach((k, j) => { p.une(j % 2 ? 'kalimba' : 'pincee', i * 4 + j / 2, n[k]!, j ? 0.15 : 0.3, j ? 2 : 4, -0.35 + k * 0.23); });
    }
    p.ligne('flute', 8, 'fa#5:3 mi5 | re5:2 mi5:2 | la5:3 fa#5 | mi5:3 - | re5 mi5 fa#5 la5 | mi5:3 - | fa#5:2 re5:2 | si4:3 re5 | mi5 sol5 fa#5 mi5 | re5:4', 0.15, 0.2);
    p.ligne('celesta', 0, '-:3 la5 | fa#5:3 la5 | -:4 | -:3 la5 | -:4 | -:2 do#6 la5 | -:4 | -:3 mi5 | -:4 | -:3 si5 | -:4 | la5:4', 0.09, -0.4);
  } },
  // Mi dorien : un bourdon, un tambour au loin, une flûte dans le vent.
  'sauvage': { bpm: 76, temps: 48, gain: 0.72, echo: [2.8, 0.5, 2600], faire(p) {
    for (let i = 0; i < 12; i++) {
      p.accord('nappe', i * 4, i % 4 < 2 ? 'mi3 si3 mi4 sol4' : i < 4 ? 'mi3 la3 do#4 mi4' : 'mi3 la3 re4 fa#4', 0.075, 4, 0.7);
      p.marmite(i * 4, 0.42, 92); p.marmite(i * 4 + 1.5, 0.16, 104); p.marmite(i * 4 + 2, 0.27, 92);
      if (i % 2) { p.marmite(i * 4 + 3, 0.16, 116); p.marmite(i * 4 + 3.5, 0.2, 104); }
      p.saliere(i * 4 + 1, 0.06); p.saliere(i * 4 + 3, 0.05, 0.4);
    }
    p.ligne('flute', 0, '-:2 mi5 sol5 | fa#5:1.5 re5:0.5 mi5:2 | mi5 la5:1.5 sol5:0.5 fa#5 | mi5:3 - | si5:2 la5 sol5 | fa#5:1.5 sol5:0.5 mi5:2 | re5 fa#5:1.5 mi5:0.5 re5 | si4:3', 0.19, 0.25);
    p.ligne('cor', 32, 'mi4:2 si4:2 | la4 sol4 fa#4:2 | la4 fa#4 re4 fa#4 | mi4:4', 0.13, -0.3); p.ligne('flute', 40, 'la5:2 fa#5:2 | si5:4', 0.1, 0.3);
  } },
  // Si mineur : le même air, éteint.
  'sombre': { bpm: 58, temps: 40, gain: 0.8, echo: [3.4, 0.6, 2200], faire(p) {
    const suite = ['si2 fa#3 do#4 re4', 'sol2 re3 si3 fa#4', 'mi3 sol3 si3 re4', 'fa#2 do#3 la3 mi4', 'si2 fa#3 do#4 re4', 'sol2 re3 si3 fa#4', 'mi3 si3 re4 sol4', 'la2 mi3 la3 re4', 'fa#2 do#3 la3 mi4', 'si2 fa#3 do#4 re4'];
    for (const [i, s] of suite.entries()) { p.accord('nappe', i * 4, s, 0.085, 4, 0.7); if (i % 5 === 0) p.cloche(i * 4, 0.11, 246.9, -0.3); }
    p.ligne('kalimba', 0, '- fa#4 si4 do#5 | re5:4 | do#5 si4 sol4:2 | la4:4 | - fa#4 si4 do#5 | fa#5:4 | mi5 re5 si4:2 | mi5:4 | do#5:2 la4:2 | si4:4', 0.3, 0.1);
    p.ligne('celesta', 4, '-:2 fa#5:2 | -:4 | -:2 mi5 do#5 | -:4 | -:2 si5:2 | -:4 | -:2 la5 mi5 | -:4 | -:2 fa#5:2', 0.08, -0.45);
  } },
  // Des pas feutrés, des lames de bois, une goutte.
  'donjon': { bpm: 84, temps: 48, gain: 1.3, echo: [2.4, 0.42, 2600], faire(p) {
    const suite = ['si2 si3 re4 fa#4', 'si2 si3 re4 fa#4', 'sol2 si3 re4 sol4', 'sol2 si3 re4 fa#4', 'mi3 si3 re4 sol4', 'mi3 si3 mi4 sol4', 'fa#2 la3 do#4 fa#4', 'fa#2 la3 do#4 mi4', 'si2 si3 re4 fa#4', 'sol2 si3 re4 sol4', 'mi3 si3 re4 sol4', 'fa#2 la3 do#4 fa#4'];
    for (const [i, s] of suite.entries()) {
      const n = s.split(' ');
      p.accord('nappe', i * 4, n.slice(1).join(' '), 0.05, 4, 0.7);
      p.une('basse', i * 4, n[0]!, 0.42, 1.5); p.une('basse', i * 4 + 2, i % 2 ? n[0]! : ({ si2: 'fa#2', sol2: 're3', mi3: 'si2', 'fa#2': 'do#3' } as Record<string, string>)[n[0]!]!, 0.3, 1.2);
      ([[0.5, 1], [1.5, 2], [2.5, 3], [3, 2]] as const).forEach(([u, k]) => { p.une('marimba', i * 4 + u, n[k]!, 0.17, 0.6, k * 0.2 - 0.4); });
      p.cuillere(i * 4 + 1, 0.07, 720, -0.5); p.cuillere(i * 4 + 3.5, 0.05, 860, 0.5);
    }
    p.ligne('celesta', 16, '-:3 si5 | -:4 | -:2 fa#5 la5 | -:4 | fa#5 si5 do#6 - | re6:3 - | si5:2 sol5:2 | la5:4', 0.13, 0.35);
  } },
  // Les ustensiles en mesure. Mi dorien ; le refrain reprend l'air d'Orvane, plus vif.
  'combat': { bpm: 118, temps: 64, gain: 0.9, echo: [0.7, 0.18, 3000], faire(p) {
    const racine = ['mi', 'mi', 'la', 'la', 'mi', 'sol', 'la', 'si', 'sol', 'fa#', 'mi', 'la', 'sol', 'fa#', 'la', 'si'], quinte: Record<string, string> = { mi: 'si2', la: 'mi3', sol: 're3', si: 'fa#3', 'fa#': 'la2' };
    const haut: Record<string, string> = { mi: 'si3 mi4 sol4', la: 'do#4 mi4 la4', sol: 'si3 re4 sol4', si: 'si3 re4 fa#4', 'fa#': 'la3 re4 fa#4' };
    for (const [i, r] of racine.entries()) {
      const b = i * 4, grave = r === 'mi' ? 'mi3' : `${r}2`;
      ([[0, grave], [1, grave], [1.5, quinte[r]!], [2.5, grave], [3, quinte[r]!], [3.5, grave]] as const).forEach(([u, f]) => { p.une('basse', b + u, f, 0.42, 0.75); });
      p.marmite(b, 0.46); p.marmite(b + 1.5, 0.26); p.marmite(b + 2, 0.4); if (i % 4 === 3) p.marmite(b + 3.5, 0.3, 116);
      p.planche(b + 1, 0.3, -0.1); p.planche(b + 3, 0.34, 0.1);
      for (let k = 0; k < 8; k++) p.saliere(b + k / 2, k % 2 ? 0.11 : 0.06);
      (i % 2 ? [0.75, 1.5, 2.25, 3.25, 3.5, 3.75] : [0.75, 1.5, 2.75, 3.5]).forEach((u, k) => { p.cuillere(b + u, 0.11, k % 2 ? 1240 : 980); });
      p.accord('accordeon', b + 0.5, haut[r]!, 0.045, 0.22, 0.5); p.accord('accordeon', b + 2.5, haut[r]!, 0.045, 0.4, 0.5);
      if (i % 8 === 0) p.couvercle(b, 0.13, 0.7);
    }
    p.ligne('marimba', 0, `mi4:0.5 sol4:0.5 si4:0.5 mi4:0.5 la4:0.5 sol4:0.5 - | mi4:0.5 sol4:0.5 si4:0.5 re5:0.5 si4:0.5 la4:0.5 sol4:0.5 fa#4:0.5
      | mi4:0.5 la4:0.5 do#5:0.5 mi4:0.5 si4:0.5 la4:0.5 - | mi4:0.5 la4:0.5 do#5:0.5 mi5:0.5 do#5:0.5 si4:0.5 la4:0.5 fa#4:0.5
      | mi4:0.5 sol4:0.5 si4:0.5 mi4:0.5 la4:0.5 sol4:0.5 - | sol4:0.5 si4:0.5 re5:0.5 sol4:0.5 re5:0.5 si4:0.5 la4:0.5 si4:0.5
      | do#5:0.5 la4:0.5 mi4:0.5 la4:0.5 do#5:0.5 mi5:0.5 - | re5:0.5 si4:0.5 fa#4:0.5 si4:0.5 re5:0.5 do#5:0.5 si4:0.5 la4:0.5`, 0.26, 0.2);
    const refrain = 'la4 re5 mi5 fa#5 | fa#5:2 mi5 re5 | si4 re5 mi5 sol5 | mi5:3 do#5 | la4 re5 mi5 fa#5 | la5:2 fa#5:2 | mi5 fa#5 mi5 do#5 | re5:2 si4:2';
    p.ligne('accordeon', 32, refrain, 0.15, -0.15, 0.85); p.ligne('marimba', 32, refrain, 0.24, 0.2); p.ligne('cor', 32, refrain.replace(/[45]\b/g, o => String(Number(o) - 1)), 0.07, -0.35);
  } },
  // Si mineur : la grande marmite, les voix de l'Enseigne.
  'boss': { bpm: 126, temps: 64, gain: 1, echo: [1.3, 0.22, 2400], faire(p) {
    const suite = ['si', 'si', 'sol', 'sol', 'mi', 'mi', 'fa#', 'fa#', 'si', 'la', 'sol', 'la', 'mi', 'fa#', 'sol', 'fa#'];
    const voix: Record<string, string> = { si: 'fa#3 si3 re4', sol: 'sol3 si3 re4', mi: 'sol3 si3 mi4', 'fa#': 'fa#3 la3 do#4', la: 'mi3 la3 do#4' }, tierce: Record<string, string> = { si: 're3', sol: 'si2', mi: 'sol3', 'fa#': 'la2', la: 'do#3' };
    const quinte: Record<string, string> = { si: 'fa#3', sol: 're3', mi: 'si3', 'fa#': 'do#3', la: 'mi3' };
    for (const [i, r] of suite.entries()) {
      const b = i * 4, grave = r === 'mi' ? 'mi3' : `${r}2`;
      if (i % 2 === 0 || i > 7) p.accord('choeur', b, voix[r]!, i % 2 ? 0.032 : 0.045, i < 8 ? 6 : 3.4, 0.6);
      [grave, grave, tierce[r]!, grave, quinte[r]!, grave, tierce[r]!, grave].forEach((f, k) => { p.une('basse', b + k / 2, f, k % 2 ? 0.2 : 0.34, 0.5); });
      [0, 0.75, 1.5, 2.75].forEach((u, k) => { p.marmite(b + u, k ? 0.2 : 0.42, k === 2 ? 104 : 86); });
      p.planche(b + 1, 0.26, -0.2); p.planche(b + 3, 0.32, 0.2); if (i % 4 === 3) { p.planche(b + 3.5, 0.24); p.planche(b + 3.75, 0.28); }
      p.enclume(b + 3, 0.1, 0.4); if (i % 8 === 0) p.couvercle(b, 0.2, 1.1, 294);
      for (let k = 0; k < 8; k++) p.saliere(b + k / 2, k % 2 ? 0.07 : 0.045);
    }
    p.ligne('cor', 32, 'fa#4 si4 do#5:2 | mi5:3 do#5 | re5:2 si4:2 | do#5:3 mi5 | sol5:2 fa#5 mi5 | fa#5:2 do#5:2 | re5:2 mi5 re5 | do#5:4', 0.17, -0.1);
    p.ligne('marimba', 0, 'fa#4:0.5 si4:0.5 - fa#4:0.5 re5:0.5 do#5 | si4:0.5 fa#4:0.5 -:3 | sol4:0.5 si4:0.5 - sol4:0.5 re5:0.5 do#5 | si4:0.5 sol4:0.5 -:3 | sol4:0.5 si4:0.5 - sol4:0.5 mi5:0.5 re5 | si4:0.5 sol4:0.5 -:3 | la4:0.5 do#5:0.5 - la4:0.5 fa#5:0.5 mi5 | do#5:0.5 la4:0.5 -:3', 0.2, 0.3);
  } },
  // De si mineur à ré majeur : l'air d'Orvane, enfin debout.
  'final': { bpm: 132, temps: 64, gain: 0.98, echo: [1.4, 0.24, 3000], faire(p) {
    const suite = ['si', 'sol', 're', 'la', 'si', 'sol', 'mi', 'fa#', 're', 'la', 'si', 'sol', 're', 'la', 'sol', 'la'];
    const voix: Record<string, string> = { si: 'fa#3 si3 re4', sol: 'sol3 si3 re4', re: 'fa#3 la3 re4', la: 'mi3 la3 do#4', mi: 'sol3 si3 mi4', 'fa#': 'fa#3 la3 do#4' }, quinte: Record<string, string> = { si: 'fa#3', sol: 're3', re: 'la3', la: 'mi3', mi: 'si3', 'fa#': 'do#3' };
    for (const [i, r] of suite.entries()) {
      const b = i * 4, grave = r === 'mi' || r === 're' ? `${r}3` : `${r}2`, n = voix[r]!.split(' ').map(f => f.replace('3', '5').replace('4', '6'));
      p.accord('choeur', b, voix[r]!, i < 8 ? 0.024 : 0.036, 3.4, 0.6);
      [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5].forEach((u, k) => { p.une('basse', b + u, k === 3 || k === 6 ? quinte[r]! : grave, k % 2 ? 0.2 : 0.34, 0.5); });
      p.marmite(b, 0.42, 90); p.marmite(b + 1.5, 0.2, 90); p.marmite(b + 2.5, 0.3, 90); if (i % 2) p.marmite(b + 3.5, 0.2, 112);
      p.planche(b + 1, 0.32, -0.12); p.planche(b + 3, 0.36, 0.12); if (i % 4 === 3) [3.25, 3.5, 3.75].forEach(u => { p.planche(b + u, 0.24, u - 3.5); });
      for (let k = 0; k < 8; k++) { p.saliere(b + k / 2, k % 2 ? 0.1 : 0.05); p.une('celesta', b + k / 2, n[[0, 1, 2, 1][k % 4]!]!, 0.06, 1, k % 2 ? 0.5 : -0.5); }
      if (i % 8 === 0) p.couvercle(b, 0.2, 1);
    }
    const air = 'fa#4 si4 do#5 re5 | re5:2 si4 re5 | la4 re5 mi5 fa#5 | mi5:4 | fa#5 re5 si4 re5 | sol5:2 fa#5 re5 | mi5:2 sol5 mi5 | do#5:4 | la4 re5 mi5 fa#5 | mi5:2 do#5 la4 | re5 fa#5 la5 fa#5 | si5:2 la5 sol5 | fa#5:2 re5 fa#5 | mi5:2 la5 mi5 | si4 re5 mi5 sol5 | mi5:2 do#5:2';
    p.ligne('cor', 0, air, 0.18, -0.12); p.ligne('marimba', 0, air, 0.18, 0.22); p.ligne('accordeon', 32, air.split('|').slice(8).join('|'), 0.09, 0.1);
  } }
};

/** Rend une pièce : chaque son une fois, puis leur mélange par simple addition, puis l'écho sur le tout. Une boucle (combat, boss,
 *  final) garde sa queue : la fin déborde sur le début, sans couture. null si `encore` dit qu'on n'en veut plus. */
export async function rendrePiece(nom: NomMusique, encore: () => boolean = () => true): Promise<AudioBuffer | null> { return horsLigne() && derouler(jouerPiece(nom, encore)); }
function* jouerPiece(nom: NomMusique, encore: () => boolean): Generator<unknown, AudioBuffer | null, unknown> {
  const Hors = horsLigne()!, piece = PIECES[nom], pas = 60 / piece.bpm, p = new Partition(nom, pas);
  piece.faire(p);
  yield;
  const prets = new Map<string, Float32Array[]>(), enVol: [string, Promise<AudioBuffer>][] = [];
  // Trois rendus en même temps, pendant qu'on prépare le suivant.
  const ranger = function* (): Generator<unknown, void, unknown> { const [cle, b] = enVol.shift()!; prets.set(cle, yield* raccourcir(canauxDe(yield* attendre(b)))); };
  for (const [cle, son] of p.sons) {
    if (!encore()) return null;
    const ctx = new Hors(son.large ? 2 : 1, Math.ceil(son.d * SR), SR), a = new Atelier(ctx, `${nom} ${cle}`, son.large);
    son.faire(a);
    yield* a.batir();
    enVol.push([cle, ctx.startRendering()]);
    if (enVol.length > 2) yield* ranger();
  }
  while (enVol.length) yield* ranger();
  const n = Math.round(piece.temps * pas * SR), queue = Math.round((piece.echo[0] + 0.8) * SR), sec = new AudioBuffer({ numberOfChannels: 2, length: n + queue, sampleRate: SR }), melange = canauxDe(sec);
  for (const c of p.coups) {
    if (!encore()) return null;
    const son = prets.get(c.son)!, de = Math.round(c.t * SR), angle = ((c.pan + 1) * Math.PI) / 4;
    // Un son large garde sa largeur et penche ; un son simple se place.
    for (const cote of [0, 1] as const) yield* ajouter(melange[cote]!, son[Math.min(cote, son.length - 1)]!, de, c.g * (cote ? Math.sin(angle) : Math.cos(angle)) * Math.SQRT2 * 0.8);
  }
  const ctx = new Hors(2, n + queue, SR), a = new Atelier(ctx, nom, true), s = ctx.createBufferSource();
  s.buffer = sec; s.connect(a.sortie); s.start();
  a.sortie.gain.value = piece.gain; a.piece(...piece.echo);
  yield* a.batir();
  const b = yield* attendre(ctx.startRendering());
  if (MUSIQUES[nom].silence[1] > 0) return b;
  const boucle = new AudioBuffer({ numberOfChannels: 2, length: n, sampleRate: SR });
  for (const [c, x] of canauxDe(b).entries()) {
    const y = boucle.getChannelData(c);
    for (const [de, fin] of paquets(0, n, 16 * PAQUET)) { y.set(x.subarray(de, fin), de); yield; }
    yield* ajouter(y, x.subarray(n), 0, 1);
  }
  return boucle;
}
/** Ajoute `x` à `y`, à partir de `de`, au volume `g`. */
function* ajouter(y: Float32Array, x: Float32Array, de: number, g: number): Generator<void, void> {
  for (const [i0, i1] of paquets(0, Math.min(x.length, y.length - de), 4 * PAQUET)) { for (let i = i0; i < i1; i++) y[de + i]! += x[i]! * g; yield; }
}
/** Enlève la fin inaudible, avec un court fondu. */
function* raccourcir(canaux: Float32Array[]): Generator<void, Float32Array[]> {
  // La crête de chaque tranche de 10 ms, puis la dernière tranche qui s'entend.
  const pics: number[] = [];
  for (const x of canaux) for (const [de, fin] of paquets(0, x.length)) {
    for (let i = de; i < fin; i += 512) { let m = 0; for (let j = i; j < Math.min(fin, i + 512); j++) m = Math.max(m, Math.abs(x[j]!)); pics[i >> 9] = Math.max(pics[i >> 9] ?? 0, m); }
    yield;
  }
  const seuil = Math.max(...pics) * 0.0008;
  let k = pics.length;
  while (k > 0 && !(pics[k - 1]! > seuil)) k--;
  const n = Math.min(canaux[0]!.length, k * 512), f = Math.min(n, 240);
  return canaux.map(x => { const y = x.subarray(0, n); for (let i = 0; i < f; i++) y[n - 1 - i]! *= i / f; return y; });
}

/** Les deux dernières pièces rendues restent en mémoire : la zone et son combat. */
export class Nappes {
  private readonly pretes = new Map<NomMusique, { b: Promise<AudioBuffer | null>; finie: boolean }>();
  demander(nom: NomMusique): Promise<AudioBuffer | null> {
    let p = this.pretes.get(nom);
    if (!p) {
      const n = { b: Promise.resolve<AudioBuffer | null>(null), finie: false };
      n.b = rendrePiece(nom, () => this.pretes.get(nom) === n).catch((e: unknown) => { console.warn(`Nappe « ${nom} » impossible à jouer`, e); return null; }).finally(() => { n.finie = true; });
      p = n;
    }
    this.pretes.delete(nom); this.pretes.set(nom, p);
    for (const [cle, vieille] of this.pretes) { if (this.pretes.size <= 2) break; if (vieille.finie && cle !== nom) this.pretes.delete(cle); }
    return p.b;
  }
  /** On n'en veut plus : si elle n'est pas finie, on arrête de la fabriquer. */
  laisser(nom: string): void { const p = this.pretes.get(nom as NomMusique); if (p && !p.finie) this.pretes.delete(nom as NomMusique); }
}

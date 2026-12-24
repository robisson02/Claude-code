// L'atelier sonore : les outils avec lesquels chaque bruitage est fabriqué, dans un contexte hors ligne. Cinq gestes :
// souffler (bruit filtré), frapper (corps résonant), égrener (pluie de petits grains), frotter (accroche et lâche), chanter
// (sinus, FM, corde pincée). Les couches s'ajoutent ; piece() met le tout dans une pièce. Temps en secondes.
// Une recette ne fait que commander : chaque geste est noté (plus) puis exécuté à son tour par batir(), en rendant la main.
import { creerAlea } from '../noyau/alea';
import type { Alea } from '../types/commun';
import { carresDe, creteDe, doser } from './finition';
import { MATIERES, type Matiere } from './matieres';
import { PAQUET, dUneTraite, paquets } from './souffle';

/** Suite de points [instant, valeur], l'instant compté depuis le début de la couche. */
export type Points = readonly (readonly [number, number])[];
export type Courbe = number | Points;
export type Filtre = readonly [type: BiquadFilterType, f: Courbe, q?: number, gain?: number];

export interface Couche {
  /** Début. */
  t?: number;
  /** Volume de crête. */
  g?: number;
  /** Attaque, tenue, puis constante de temps de l'extinction. */
  a?: number; m?: number; r?: number;
  /** Ou l'enveloppe point par point (elle finit la couche). */
  env?: Points;
  filtres?: readonly Filtre[];
  /** Tremblement irrégulier du volume : [vitesse en Hz, profondeur 0 à 1]. */
  tremble?: readonly [number, number];
  /** -1 (gauche) à 1 (droite) ; sans effet sur un son mono. */
  pan?: number;
  vers?: AudioNode;
}

type Couleur = 'blanc' | 'rose' | 'brun';
const bruits = new Map<string, AudioBuffer>();
const DUREE_BRUIT = 3;

/** Trois secondes de bruit, gardées : blanc, rose (−3 dB par octave) ou brun (−6 dB). */
function* faireBruit(sr: number, couleur: Couleur): Generator<void, void> {
  const n = Math.round(sr * DUREE_BRUIT), tampon = new AudioBuffer({ length: n, numberOfChannels: 1, sampleRate: sr }), x = tampon.getChannelData(0), h = creerAlea(`${couleur}${sr}`);
  let a = 0, b = 0, c = 0, brun = 0, e = 0;
  for (const [de, fin] of paquets(0, n)) {
    for (let i = de; i < fin; i++) {
      const w = h.suivant() * 2 - 1;
      if (couleur === 'blanc') x[i] = w;
      else if (couleur === 'rose') { a = 0.99765 * a + w * 0.099046; b = 0.963 * b + w * 0.2965164; c = 0.57 * c + w * 1.0526913; x[i] = a + b + c + w * 0.1848; }
      else { brun += (w - brun) * 0.012; x[i] = brun; }
      e += x[i]! * x[i]!;
    }
    yield;
  }
  yield* doser(x, 0.35 / Math.sqrt(e / n));
  // La fin rejoint le début : le bruit se répète sans saut.
  const f = Math.round(sr * 0.05);
  for (let i = 0; i < f; i++) { const k = i / f; x[n - f + i] = x[n - f + i]! * Math.sqrt(1 - k) + x[i]! * Math.sqrt(k); }
  bruits.set(`${couleur}${sr}`, tampon);
}
function bruitDe(sr: number, couleur: Couleur): AudioBuffer {
  const cle = `${couleur}${sr}`;
  if (!bruits.has(cle)) dUneTraite(faireBruit(sr, couleur));
  return bruits.get(cle)!;
}

const milieu = (c: Courbe): number => (typeof c === 'number' ? c : Math.exp(c.reduce((s, [, v]) => s + Math.log(v), 0) / c.length));
/** Ce qu'il reste d'un bruit après ses filtres (0 à 1). On le compense : `g` veut dire la même force à l'oreille pour un souffle
 *  étroit, un grondement ou une note tenue. */
function reste(couleur: Couleur, filtres: readonly Filtre[], sr: number): number {
  let dedans = 0, total = 0;
  for (let i = 0; i < 64; i++) {
    const f = 25 * (sr / 50) ** (i / 63), p = f * (couleur === 'blanc' ? 1 : couleur === 'rose' ? 1 / f : 1 / (1 + (f / 92) ** 2));
    let h = 1;
    for (const [type, c, q = 1] of filtres) {
      const x = f / milieu(c);
      if (type === 'bandpass') h /= 1 + (q * (x - 1 / x)) ** 2; else if (type === 'lowpass') h /= 1 + x ** 4; else if (type === 'highpass') h /= 1 + x ** -4;
    }
    total += p; dedans += p * h;
  }
  return Math.sqrt(dedans / total);
}

export const demiTons = (n: number): number => 2 ** (n / 12);
const NOTES: Record<string, number> = { do: 0, re: 2, mi: 4, fa: 5, sol: 7, la: 9, si: 11 };
/** Fréquence d'une note : note('la4') = 440, note('fa#5'), note('sib3'). */
export function note(nom: string): number {
  const m = /^(do|re|mi|fa|sol|la|si)([#b]?)(-?\d)$/.exec(nom);
  if (!m) throw new Error(`Note inconnue : ${nom}`);
  return 440 * demiTons(NOTES[m[1]!]! + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) - 9 + (Number(m[3]) - 4) * 12);
}

const ondes = new WeakMap<BaseAudioContext, Map<string, PeriodicWave>>();

export class Atelier {
  readonly alea: Alea;
  /** Tirage à part, pour le bruit des coups. */
  private readonly contacts: Alea;
  /** Tout ce qui n'a pas de destination arrive ici. */
  readonly sortie: GainNode;
  private readonly bout: BiquadFilterNode;
  private readonly commandes: (() => Generator<void, void> | void)[] = [];
  /** Tenues jusqu'à la fin du rendu : une fois les sources muettes, le ramasse-miettes jetterait la chaîne, et son écho avec. */
  private readonly sources: AudioNode[] = [];

  constructor(readonly ctx: BaseAudioContext, graine: string, readonly stereo = false) {
    this.alea = creerAlea(graine); this.contacts = creerAlea(`${graine} contact`);
    this.sortie = ctx.createGain();
    this.bout = ctx.createBiquadFilter();
    this.bout.type = 'highpass'; this.bout.frequency.value = 38; this.bout.Q.value = -3;
    this.sortie.connect(this.bout); this.bout.connect(ctx.destination);
  }

  /** Note un geste à faire en son temps. */
  plus(geste: () => Generator<void, void> | void): void { this.commandes.push(geste); }
  /** Exécute les gestes notés, l'un après l'autre (un geste peut en commander d'autres). */
  *batir(): Generator<void, void> {
    for (let i = 0; i < this.commandes.length; i++) { const suite = this.commandes[i]!(); if (suite) yield* suite; yield; }
    this.commandes.length = 0;
  }

  /** Rend ce qui a été bâti. */
  async rendre(): Promise<AudioBuffer> { const b = await (this.ctx as OfflineAudioContext).startRendering(); this.sources.length = 0; return b; }
  private tenir<T extends AudioNode>(s: T): T { this.sources.push(s); return s; }

  entre(min: number, max: number): number { return min + this.alea.suivant() * (max - min); }
  /** La valeur, à ± `part` près. */
  environ(v: number, part = 0.05): number { return v * this.entre(1 - part, 1 + part); }

  // --- Branchements -------------------------------------------------------------------------------------------------

  /** Pose une courbe sur un réglage : en exponentielle pour une fréquence, en droite pour un volume. */
  courbe(p: AudioParam, t: number, c: Courbe, exp = true): void {
    if (typeof c === 'number') { p.value = c; return; }
    c.forEach(([x, v], i) => {
      if (i === 0) { p.value = v; p.setValueAtTime(v, t + x); } else if (exp) p.exponentialRampToValueAtTime(Math.max(1e-4, v), t + x);
      else p.linearRampToValueAtTime(v, t + x);
    });
  }
  /** Pose l'enveloppe d'une couche ; renvoie l'instant où elle est éteinte. */
  private enveloppe(p: AudioParam, t: number, c: Couche): number {
    const g = c.g ?? 1;
    p.value = 0;
    if (c.env) {
      const e = c.env, dernier = e[e.length - 1]!;
      e.forEach(([x, v], i) => { if (i === 0) p.setValueAtTime(v * g, t + x); else p.linearRampToValueAtTime(v * g, t + x); });
      return t + dernier[0] + 0.005;
    }
    const a = c.a ?? 0.002, m = c.m ?? 0, r = c.r ?? 0.1;
    p.setValueAtTime(0, t); p.linearRampToValueAtTime(g, t + a);
    if (m) p.setValueAtTime(g, t + a + m);
    p.setTargetAtTime(0, t + a + m, r);
    return t + a + m + r * 7;
  }
  /** Volume → tremblement → filtres → côté → destination. Renvoie l'instant de fin. */
  private couche(source: AudioNode, t: number, c: Couche): number {
    const g = this.ctx.createGain(), fin = this.enveloppe(g.gain, t, c);
    source.connect(g);
    let n: AudioNode = g;
    if (c.tremble) { const v = this.ctx.createGain(); this.trembler(v.gain, t, fin - t, c.tremble[0], 1 - c.tremble[1] / 2, c.tremble[1] / 2); n.connect(v); n = v; }
    for (const f of c.filtres ?? []) { const x = this.filtre(f, t); n.connect(x); n = x; }
    if (c.pan && this.stereo) { const p = this.ctx.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, c.pan)); n.connect(p); n = p; }
    n.connect(c.vers ?? this.sortie);
    return fin;
  }
  filtre([type, f, q, gain]: Filtre, t = 0): BiquadFilterNode {
    const x = this.ctx.createBiquadFilter();
    x.type = type;
    // Le Q des passe-bas et passe-haut se compte en décibels : −3 = sans bosse.
    x.Q.value = q ?? (type === 'lowpass' || type === 'highpass' ? -3 : 1);
    if (gain !== undefined) x.gain.value = gain;
    this.courbe(x.frequency, t, f);
    return x;
  }
  /** Fait varier un réglage au hasard et en douceur autour de `centre`. */
  trembler(p: AudioParam, t: number, d: number, vitesse: number, centre: number, ampleur: number): void {
    // Un tableau ordinaire : le navigateur lirait un Float32Array point par point, cinq fois plus lentement.
    const n = Math.max(2, Math.min(4096, Math.ceil(d * vitesse) + 1)), pas = Math.max(1, Math.min(16, Math.floor(4096 / n))), points: number[] = [];
    let v = this.entre(-1, 1);
    for (let i = 0; i < n - 1; i++) {
      const w = this.entre(-1, 1);
      for (let k = 0; k < pas; k++) points.push(centre + ampleur * (v + (w - v) * (0.5 - 0.5 * Math.cos((Math.PI * k) / pas))));
      v = w;
    }
    points.push(centre + ampleur * v);
    p.setValueCurveAtTime(points, t, Math.max(0.01, d));
  }
  /** Battement régulier d'un réglage (vibrato, trémolo). */
  onduler(p: AudioParam, t: number, d: number, vitesse: number, ampleur: number, apres = 0): void {
    const o = this.tenir(this.ctx.createOscillator()), g = this.ctx.createGain();
    o.frequency.value = vitesse;
    g.gain.value = 0; g.gain.setValueAtTime(0, t + apres); g.gain.linearRampToValueAtTime(ampleur, t + apres + 0.15);
    o.connect(g); g.connect(p); o.start(t); o.stop(t + d);
  }
  /** Joue un signal calculé échantillon par échantillon. */
  jouer(x: Float32Array<ArrayBuffer>, c: Couche): void {
    this.plus(() => {
      const s = this.tenir(this.ctx.createBufferSource()), b = this.ctx.createBuffer(1, x.length, this.ctx.sampleRate), t = c.t ?? 0;
      b.copyToChannel(x, 0); s.buffer = b;
      this.couche(s, t, c.env || c.r !== undefined ? c : { ...c, a: 0.0005, m: x.length / this.ctx.sampleRate, r: 0.002 });
      s.start(t);
    });
  }

  // --- Les gestes ---------------------------------------------------------------------------------------------------

  /** Souffler : du bruit, sculpté par ses filtres et son enveloppe. */
  bruit(c: Couche & { couleur?: Couleur } = {}): void {
    const { ctx } = this, couleur = c.couleur ?? 'blanc';
    if (!bruits.has(`${couleur}${ctx.sampleRate}`)) this.plus(() => faireBruit(ctx.sampleRate, couleur));
    this.plus(() => {
      const s = this.tenir(ctx.createBufferSource()), t = c.t ?? 0;
      s.buffer = bruitDe(ctx.sampleRate, couleur); s.loop = true;
      const fin = this.couche(s, t, { ...c, g: (c.g ?? 1) * Math.min(30, 1.4 / reste(couleur, c.filtres ?? [], ctx.sampleRate)) });
      s.start(t, this.alea.suivant() * (DUREE_BRUIT - 0.2)); s.stop(fin);
    });
  }

  /** Chanter une note tenue : sinus, triangle ou onde douce. */
  ton(c: Couche & { f: Courbe; onde?: OscillatorType | PeriodicWave; vibrato?: readonly [number, number, number?] }): void {
    this.plus(() => {
      const o = this.tenir(this.ctx.createOscillator()), t = c.t ?? 0;
      if (typeof c.onde === 'object') o.setPeriodicWave(c.onde); else o.type = c.onde ?? 'sine';
      this.courbe(o.frequency, t, c.f);
      const fin = this.couche(o, t, c);
      if (c.vibrato) this.onduler(o.detune, t, fin - t, c.vibrato[0], c.vibrato[1], c.vibrato[2] ?? 0);
      o.start(t); o.stop(fin);
    });
  }

  /** Chanter en FM : une porteuse que `rapport` fois sa fréquence fait briller, selon la courbe `indice`. */
  fm(c: Couche & { f: number; rapport: number; indice: Courbe }): void {
    this.plus(() => {
      const { ctx } = this, t = c.t ?? 0, p = this.tenir(ctx.createOscillator()), m = this.tenir(ctx.createOscillator()), i = ctx.createGain(), k = c.f * c.rapport;
      p.frequency.value = c.f; m.frequency.value = k;
      this.courbe(i.gain, t, typeof c.indice === 'number' ? c.indice * k : c.indice.map(([x, v]) => [x, v * k] as const));
      m.connect(i); i.connect(p.frequency);
      const fin = this.couche(p, t, c);
      p.start(t); m.start(t); p.stop(fin); m.stop(fin);
    });
  }

  /** Frapper un corps : chaque mode est une sinusoïde amortie, plus le bruit bref du contact.
   *  `duree` : tient plus ou moins longtemps ; `eclat` : aigus plus ou moins forts ; `contact` : dureté de la mailloche. */
  frappe(matiere: Matiere, c: { t?: number; f?: number; g?: number; duree?: number; eclat?: number; contact?: number; pan?: number; vers?: AudioNode } = {}): void { this.plus(() => this.frapper(matiere, c)); }
  /** Tout le coup est calculé en un seul signal, sans oscillateur ni filtre : cinq fois moins de nœuds à créer, et surtout à détruire
   *  (le ramasse-miettes du navigateur les détruit par milliers, d'un seul coup, et l'image saute). */
  private *frapper(matiere: Matiere, c: Parameters<Atelier['frappe']>[1] & object): Generator<void, void> {
    const { ctx } = this, sr = ctx.sampleRate, m = MATIERES[matiere], g = c.g ?? 1, f = c.f ?? m.f, eclat = c.eclat ?? 1, dest = c.vers ?? this.sortie, debut = Math.round((c.t ?? 0) * sr);
    const modes = m.modes.map(([rapport, force, tient], i) => ({ w: (2 * Math.PI * f * this.environ(rapport, m.ecart)) / sr, v: g * this.environ(force, 0.12) * eclat ** (i / 2), n: tient * (c.duree ?? 1) * sr })).filter(o => o.w < 0.9 * Math.PI && o.v >= 0.002);
    const [fc, rc, gc] = m.contact, contact = g * gc * (c.contact ?? 1), montee = 0.0006 * sr, nc = contact > 0 ? Math.ceil(montee + rc * 7 * sr) : 0;
    const x = new Float32Array(Math.max(1, Math.min('length' in ctx ? (ctx as OfflineAudioContext).length - debut : Infinity, Math.ceil(Math.max(nc, ...modes.map(o => o.n * 7))))));
    for (const { w, v, n } of modes) {
      const q = Math.exp(-1 / n), a = 2 * q * Math.cos(w), b = q * q;
      let y = 0, z = v * q * Math.sin(w);
      for (const [de, fin] of paquets(0, Math.min(x.length, Math.ceil(n * 7)))) { for (let i = de; i < fin; i++) { x[i]! += y; const u = a * z - b * y; y = z; z = u; } yield; }
    }
    if (nc) {
      // Le contact : un souffle de quelques millisecondes dans un filtre étroit, aux formules du navigateur.
      const bande = Math.min(fc * eclat ** 0.5, 8000), w = (2 * Math.PI * bande) / sr, al = Math.sin(w) / 1.6, b = al / (1 + al), a1 = (-2 * Math.cos(w)) / (1 + al), a2 = (1 - al) / (1 + al), q = Math.exp(-1 / (rc * sr));
      const v = contact * (0.35 * Math.sqrt(3)) * Math.min(30, 1.4 / reste('blanc', [['bandpass', bande, 0.8]], sr));
      for (let i = 0, e = v, u1 = 0, u2 = 0, y1 = 0, y2 = 0; i < Math.min(nc, x.length); i++) {
        if (i > montee) e *= q;
        const u = (this.contacts.suivant() * 2 - 1) * (i < montee ? (v * i) / montee : e), y = b * (u - u2) - a1 * y1 - a2 * y2;
        u2 = u1; u1 = u; y2 = y1; y1 = y; x[i]! += y;
      }
      yield;
    }
    const s = this.tenir(ctx.createBufferSource()), tampon = ctx.createBuffer(1, x.length, sr);
    tampon.copyToChannel(x, 0); s.buffer = tampon; s.start(debut / sr);
    if (c.pan && this.stereo) { const p = ctx.createStereoPanner(); p.pan.value = c.pan; s.connect(p); p.connect(dest); } else s.connect(dest);
  }

  /** Égrener : `n` petits grains au hasard sur la durée `d`. Genres : sec (craquement), bulle (goutte, plus aiguë en mourant),
   *  verre (cristal), paille (froissement). `profil` : densité de 0 à 1 le long de la durée. */
  grains(c: Couche & {
    d: number; n: number; f: readonly [number, number]; tient: readonly [number, number]; genre?: 'sec' | 'bulle' | 'verre' | 'paille';
    profil?: (x: number) => number; ecart?: number;
  }): void { this.plus(() => this.egrener(c)); }
  private *egrener(c: Parameters<Atelier['grains']>[0]): Generator<void, void> {
    const sr = this.ctx.sampleRate, x = new Float32Array(Math.ceil((c.d + c.tient[1] * 6) * sr)), genre = c.genre ?? 'sec', { alea } = this;
    let faits = 0;
    for (let i = 0; i < c.n; i++) {
      let u = alea.suivant();
      if (c.profil) for (let k = 0; k < 20 && alea.suivant() > c.profil(u); k++) u = alea.suivant();
      // Beaucoup de petits, quelques gros ; les graves tiennent plus longtemps.
      const h = alea.suivant(), f = c.f[0] * (c.f[1] / c.f[0]) ** h, tient = c.tient[1] + (c.tient[0] - c.tient[1]) * h * alea.suivant() ** 0.5;
      const v = 0.12 + 0.88 * alea.suivant() ** (c.ecart ?? 2.2), debut = Math.floor(u * c.d * sr), n = Math.min(x.length - debut, Math.floor(tient * 6 * sr)), w = (2 * Math.PI * f) / sr;
      const montee = Math.max(3, (genre === 'paille' ? tient * 0.5 : genre === 'bulle' ? 0.0008 : 0.00012) * sr), phase = genre === 'sec' ? alea.suivant() * 6.28 : 0;
      // Sinus et extinctions par récurrence : dix fois moins de calcul qu'un sinus par échantillon.
      const meurt = Math.exp(-1 / (tient * sr)), c1 = 2 * Math.cos(w), c2 = 2 * Math.cos(w * 2.32);
      let e = v, e2 = 1, p = 0, q = 0, s1 = Math.sin(phase), s0 = Math.sin(phase - w), r1 = 0, r0 = Math.sin(-w * 2.32);
      for (let k = 0; k < n; k++, e *= meurt) {
        const g = k < montee ? (e * k) / montee : e;
        if (genre === 'bulle') { p += w * (1 + 0.16 * (k / (tient * sr))); x[debut + k]! += Math.sin(p) * g; continue; }
        if (genre === 'paille') { q += (alea.suivant() * 2 - 1 - q) * 0.75; x[debut + k]! += q * g; continue; }
        const s = c1 * s1 - s0; s0 = s1; s1 = s;
        if (genre === 'verre') { const r = c2 * r1 - r0; r0 = r1; r1 = r; x[debut + k]! += (s + 0.4 * r * e2) * g * 0.7; e2 *= meurt; } else x[debut + k]! += (s * 0.55 + (alea.suivant() - 0.5) * 0.9) * g;
      }
      if ((faits += Math.max(0, n)) > PAQUET) { faits = 0; yield; }
    }
    const max = yield* creteDe([x]);
    if (max > 0) yield* doser(x, 1 / max);
    this.jouer(x, c);
  }

  /** Frotter : une suite d'accroches et de lâchers irréguliers, à faire résonner par ses filtres (gond, craie, corde). */
  frottement(c: Couche & { d: number; cadence: Courbe; jeu?: number }): void { this.plus(() => this.frotter(c)); }
  private *frotter(c: Parameters<Atelier['frottement']>[0]): Generator<void, void> {
    const sr = this.ctx.sampleRate, x = new Float32Array(Math.ceil(c.d * sr)), jeu = c.jeu ?? 0.08, cadence = c.cadence;
    const a = (s: number): number => {
      if (typeof cadence === 'number') return cadence;
      const i = cadence.findIndex(p => p[0] > s);
      if (i <= 0) return cadence[i < 0 ? cadence.length - 1 : 0]![1];
      const [x0, y0] = cadence[i - 1]!, [x1, y1] = cadence[i]!;
      return y0 * (y1 / y0) ** ((s - x0) / (x1 - x0));
    };
    for (let s = 0, n = 0; s < c.d; n++) {
      if (n % 200 === 199) yield;
      const v = 0.55 + 0.45 * this.alea.suivant(), i = Math.floor(s * sr);
      for (let k = 0; k < 24 && i + k < x.length; k++) x[i + k]! += v * Math.exp(-k / 6) * (0.7 + 0.6 * (this.alea.suivant() - 0.5));
      s += (1 + jeu * (this.alea.suivant() + this.alea.suivant() - 1) * 2) / a(s);
    }
    yield* doser(x, 0.7 / Math.sqrt((yield* carresDe(x)) / x.length || 1));
    this.jouer(x, c);
  }

  /** Pincer une corde (Karplus-Strong). `clarte` : attaque brillante (1) ou ronde (0) ; `tient` : secondes. */
  corde(c: Couche & { f: number; tient?: number; clarte?: number }): void { this.plus(() => this.pincer(c)); }
  private *pincer(c: Parameters<Atelier['corde']>[0]): Generator<void, void> {
    const sr = this.ctx.sampleRate, tient = c.tient ?? 1.2, periode = sr / c.f - 0.5, n = Math.floor(periode), frac = periode - n, clarte = c.clarte ?? 0.5;
    const x = new Float32Array(Math.ceil(tient * sr)), l = new Float32Array(n + 1), perte = Math.exp((-6.9 / (tient * 0.9)) / c.f);
    let lisse = 0, moyenne = 0;
    for (let i = 0; i <= n; i++) { lisse += (this.alea.suivant() * 2 - 1 - lisse) * (0.12 + 0.8 * clarte); l[i] = lisse; moyenne += lisse; }
    moyenne /= n + 1;
    // Pincée au cinquième de la corde : un creux naturel dans le timbre.
    const cran = Math.max(1, Math.round(n / 5)), depart = Float32Array.from(l, (v, i) => v - moyenne - (l[(i + cran) % (n + 1)]! - moyenne) * 0.8);
    l.set(depart);
    let i = 0, prec = 0;
    for (const [de, fin] of paquets(0, x.length)) {
      for (let k = de; k < fin; k++) {
        const j = i === n ? 0 : i + 1, v = l[i]! * (1 - frac) + l[j]! * frac;
        x[k] = v; l[i] = (v + prec) * 0.5 * perte; prec = v; i = j;
      }
      yield;
    }
    const f = Math.floor(sr * 0.03);
    for (let k = 0; k < f; k++) x[x.length - 1 - k]! *= k / f;
    this.jouer(x, c);
  }

  // --- La pièce, le corps -------------------------------------------------------------------------------------------

  /** La réponse d'une pièce : quelques murs, puis un bruit qui s'éteint en s'assourdissant. */
  private *reponse(duree: number, clarte: number): Generator<void, Float32Array[]> {
    // Coupée aux trois quarts : le reste, 40 dB plus bas, ne s'entend plus et coûte autant à calculer.
    const sr = this.ctx.sampleRate, tout = duree * sr, n = Math.ceil(tout * 0.75), canaux: Float32Array[] = [];
    for (let c = 0; c < (this.stereo ? 2 : 1); c++) {
      const x = new Float32Array(n), retard = Math.floor(sr * this.entre(0.004, 0.009)), meurt = Math.exp(-6.2 / tout), ouvre = (2 * Math.PI * clarte) / sr, montee = sr * 0.003;
      let y = 0, v = 1;
      for (const [de, fin] of paquets(retard, n)) {
        for (let i = de; i < fin; i++, v *= meurt) {
          const j = i - retard;
          y += ((this.alea.suivant() * 2 - 1) * (j < montee ? (v * j) / montee : v) - y) * Math.min(1, ouvre * (1 - (0.75 * j) / tout));
          x[i] = i < n - 480 ? y : (y * (n - 1 - i)) / 480;
        }
        yield;
      }
      for (let m = 0; m < 5; m++) { const i = Math.floor(sr * this.entre(0.006, Math.min(0.045, duree * 0.4))); if (i < n) x[i]! += this.entre(-0.5, 0.5); }
      yield* doser(x, 1 / Math.sqrt(yield* carresDe(x)));
      canaux.push(x);
    }
    return canaux;
  }
  /** Une porte vers `sortie` à travers une pièce : `duree` de l'écho, `part` de l'écho face au son direct, `clarte` (coupure en Hz). */
  salle(duree: number, part: number, clarte = 3200, sortie: AudioNode = this.sortie): GainNode {
    const { ctx } = this, entree = ctx.createGain(), g = ctx.createGain();
    g.gain.value = part; entree.connect(sortie); g.connect(sortie);
    this.plus(() => this.poserEcho(entree, g, duree, clarte));
    return entree;
  }
  /** Un long écho se pose par morceaux, chacun dans son convolueur, l'un après l'autre : la somme est la même, sans long calcul. */
  private *poserEcho(entree: AudioNode, sortie: AudioNode, duree: number, clarte: number): Generator<void, void> {
    const { ctx } = this, canaux = yield* this.reponse(duree, clarte), n = canaux[0]!.length;
    for (const [de, fin] of paquets(0, n, 10240)) {
      const echo = ctx.createConvolver(), b = ctx.createBuffer(canaux.length, fin - de, ctx.sampleRate), retard = de / ctx.sampleRate;
      canaux.forEach((x, c) => { b.copyToChannel(x.subarray(de, fin) as Float32Array<ArrayBuffer>, c); });
      echo.normalize = false; echo.buffer = b; echo.connect(sortie);
      if (de) { const d = ctx.createDelay(retard + 0.1); d.delayTime.value = retard; entree.connect(d); d.connect(echo); } else entree.connect(echo);
      yield;
    }
  }
  /** Met tout le bruitage dans une pièce. À appeler une fois. */
  piece(duree: number, part: number, clarte = 3200): void {
    this.sortie.disconnect();
    this.sortie.connect(this.salle(duree, part, clarte, this.bout));
  }

  /** Un corps qui résonne : filtres étroits en parallèle [fréquence, finesse, volume]. Renvoie l'entrée ; la force est conservée. */
  corps(bandes: readonly (readonly [Courbe, number, number])[], vers: AudioNode = this.sortie, t = 0): GainNode {
    const entree = this.ctx.createGain(), sr = this.ctx.sampleRate;
    entree.gain.value = Math.min(12, 1 / Math.sqrt(bandes.reduce((s, [f, q, v]) => s + v * v * reste('blanc', [['bandpass', f, q]], sr) ** 2, 0)));
    for (const [f, q, v] of bandes) { const x = this.filtre(['bandpass', f, q], t), g = this.ctx.createGain(); g.gain.value = v; entree.connect(x); x.connect(g); g.connect(vers); }
    return entree;
  }
  /** Une chaleur de lampe : arrondit les crêtes et ajoute des harmoniques douces. Renvoie l'entrée. */
  chaleur(force: number, vers: AudioNode = this.sortie): GainNode {
    const entree = this.ctx.createGain(), s = this.ctx.createWaveShaper(), n = 1025, courbe = new Float32Array(n), k = Math.tanh(force);
    for (let i = 0; i < n; i++) courbe[i] = Math.tanh(force * ((2 * i) / (n - 1) - 1)) / k;
    s.curve = courbe; s.oversample = '2x';
    entree.connect(s); s.connect(vers);
    return entree;
  }
  /** Onde tenue à harmoniques choisies (forces des harmoniques 1, 2, 3…). */
  onde(nom: string, harmoniques: () => readonly number[]): PeriodicWave {
    let m = ondes.get(this.ctx);
    if (!m) ondes.set(this.ctx, (m = new Map()));
    let o = m.get(nom);
    if (!o) { const h = [0, ...harmoniques()]; m.set(nom, (o = this.ctx.createPeriodicWave(h.map(() => 0), h))); }
    return o;
  }
}

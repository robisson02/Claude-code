// Un navigateur de papier : juste assez d'audio, de page et d'horloge pour faire vivre le module son sans rien entendre. Il refuse
// ce qu'un vrai refuserait (valeur non finie, rampe vers zéro, instant négatif) et compte les nœuds encore branchés.
import { vi } from 'vitest';

const verifier = (...v: number[]): void => { for (const x of v) if (!Number.isFinite(x)) throw new TypeError(`valeur non finie : ${v.join(', ')}`); };
/** Une « séquence » : un vrai navigateur accepte un Float32Array, mais le lit point par point, cinq fois plus lentement. */
const suite = (c: readonly number[]): void => { if (!Array.isArray(c)) throw new TypeError('séquence : donner un tableau ordinaire'); verifier(...c.slice(0, 64)); };
const instant = (t: number): void => { verifier(t); if (t < 0) throw new RangeError(`instant négatif : ${t}`); };

/** Un réglage : sa valeur saute tout de suite au but de la dernière courbe posée. */
export class FauxParam {
  readonly gestes: string[] = [];
  constructor(private v = 0) {}
  get value(): number { return this.v; }
  set value(x: number) { verifier(x); this.v = x; }
  private poser(geste: string, v: number, t: number): this { verifier(v); instant(t); this.v = v; this.gestes.push(`${geste} ${v.toFixed(5)} ${t.toFixed(5)}`); return this; }
  setValueAtTime(v: number, t: number): this { return this.poser('=', v, t); }
  linearRampToValueAtTime(v: number, t: number): this { return this.poser('/', v, t); }
  exponentialRampToValueAtTime(v: number, t: number): this { if (v <= 0) throw new RangeError('rampe exponentielle vers zéro'); return this.poser('^', v, t); }
  setTargetAtTime(v: number, t: number, c: number): this { verifier(c); if (c < 0) throw new RangeError('constante négative'); return this.poser('~', v, t); }
  setValueCurveAtTime(c: readonly number[], t: number, d: number): this { suite(c); if (c.length < 2 || !(d > 0)) throw new RangeError('courbe trop courte'); return this.poser('c', c[c.length - 1]!, t); }
  cancelScheduledValues(t: number): this { verifier(t); return this; }
}

export class FauxNoeud {
  readonly vers = new Set<FauxNoeud | FauxParam>();
  readonly gain = new FauxParam(1); readonly frequency = new FauxParam(440); readonly detune = new FauxParam(); readonly Q = new FauxParam(1); readonly pan = new FauxParam();
  readonly delayTime = new FauxParam(); readonly playbackRate = new FauxParam(1);
  readonly threshold = new FauxParam(-24); readonly knee = new FauxParam(30); readonly ratio = new FauxParam(12); readonly attack = new FauxParam(0.003); readonly release = new FauxParam(0.25);
  type = ''; buffer: FauxTampon | null = null; loop = false; normalize = true; curve: Float32Array | null = null; oversample = 'none';
  onended: (() => void) | null = null;
  debut = NaN; depart = 0; arret = Infinity;
  constructor(readonly ctx: FauxBase, readonly genre: string) {}
  connect<T extends FauxNoeud | FauxParam>(x: T): T { this.vers.add(x); this.ctx.branches.add(this); return x; }
  disconnect(): void { this.vers.clear(); this.ctx.branches.delete(this); }
  setPeriodicWave(): void { this.type = 'custom'; }
  start(t = 0, depart = 0): void {
    instant(t); instant(depart);
    if (!Number.isNaN(this.debut)) throw new Error('déjà parti');
    this.debut = Math.max(t, this.ctx.currentTime); this.depart = depart; this.ctx.sources.add(this);
  }
  stop(t = 0): void { instant(t); if (Number.isNaN(this.debut)) throw new Error('arrêté avant de partir'); this.arret = t; }
  /** Quand la source se tait. */
  get fin(): number { return Math.min(this.arret, this.loop || !this.buffer ? Infinity : this.debut + (this.buffer.duration - this.depart) / this.playbackRate.value); }
  /** Le son arrive-t-il jusqu'à la sortie ? (Une source peut aussi ne servir qu'à faire bouger un réglage.) */
  atteint(but: FauxNoeud, vus = new Set<FauxNoeud>()): 'sortie' | 'reglage' | null {
    if (this === but) return 'sortie';
    if (vus.has(this)) return null;
    vus.add(this);
    let r: 'reglage' | null = null;
    for (const x of this.vers) { if (x instanceof FauxParam) r = 'reglage'; else { const y = x.atteint(but, vus); if (y === 'sortie') return y; r = y ?? r; } }
    return r;
  }
}

export class FauxTampon {
  readonly length: number; readonly numberOfChannels: number; readonly sampleRate: number;
  private readonly canaux: Float32Array[];
  constructor(o: { length: number; numberOfChannels?: number; sampleRate: number }) {
    if (!Number.isInteger(o.length) || o.length < 1) throw new RangeError(`tampon de ${o.length} échantillons`);
    this.length = o.length; this.numberOfChannels = o.numberOfChannels ?? 1; this.sampleRate = o.sampleRate;
    this.canaux = Array.from({ length: this.numberOfChannels }, () => new Float32Array(o.length));
  }
  get duration(): number { return this.length / this.sampleRate; }
  getChannelData(i: number): Float32Array { return this.canaux[i]!; }
  copyToChannel(x: Float32Array, i: number): void { this.canaux[i]!.set(x.length > this.length ? x.subarray(0, this.length) : x); }
}
/** Une note qui s'éteint, pour avoir quelque chose à jouer. */
export function note(d = 0.4, sr = 48000, canaux = 1): FauxTampon {
  const b = new FauxTampon({ length: Math.ceil(d * sr), numberOfChannels: canaux, sampleRate: sr });
  for (let c = 0; c < canaux; c++) { const x = b.getChannelData(c); for (let i = 0; i < x.length; i++) x[i] = 0.5 * Math.sin((2 * Math.PI * 440 * i) / sr) * (1 - i / x.length); }
  return b;
}

export abstract class FauxBase {
  readonly destination: FauxNoeud;
  readonly branches = new Set<FauxNoeud>();
  readonly sources = new Set<FauxNoeud>();
  abstract readonly currentTime: number;
  constructor(readonly sampleRate: number) { this.destination = new FauxNoeud(this, 'sortie'); }
  private noeud(genre: string): FauxNoeud { return new FauxNoeud(this, genre); }
  createGain(): FauxNoeud { return this.noeud('gain'); }
  createBufferSource(): FauxNoeud { return this.noeud('tampon'); }
  createOscillator(): FauxNoeud { return this.noeud('oscillateur'); }
  createBiquadFilter(): FauxNoeud { return this.noeud('filtre'); }
  createConvolver(): FauxNoeud { return this.noeud('écho'); }
  createDelay(): FauxNoeud { return this.noeud('retard'); }
  createStereoPanner(): FauxNoeud { return this.noeud('côté'); }
  createWaveShaper(): FauxNoeud { return this.noeud('arrondi'); }
  createDynamicsCompressor(): FauxNoeud { return this.noeud('compresseur'); }
  createMediaElementSource(): FauxNoeud { return this.noeud('élément'); }
  createPeriodicWave(re: readonly number[], im: readonly number[]): object { suite(re); suite(im); if (re.length !== im.length || re.length < 2) throw new RangeError('onde mal formée'); return {}; }
  createBuffer(numberOfChannels: number, length: number, sampleRate: number): FauxTampon { return new FauxTampon({ numberOfChannels, length, sampleRate }); }
}
/** Le contexte qu'on entend : il dort jusqu'à resume(), et son temps suit l'horloge de papier. */
export class FauxContexte extends FauxBase {
  static dernier: FauxContexte | null = null;
  state: 'suspended' | 'running' = 'suspended';
  private ecoule = 0;
  private depuis = 0;
  private readonly oreilles: (() => void)[] = [];
  constructor() { super(48000); FauxContexte.dernier = this; }
  get currentTime(): number { return this.ecoule + (this.state === 'running' ? (performance.now() - this.depuis) / 1000 : 0); }
  addEventListener(_: string, f: () => void): void { this.oreilles.push(f); }
  private passer(etat: 'suspended' | 'running'): Promise<void> {
    if (etat !== this.state) { this.ecoule = this.currentTime; this.depuis = performance.now(); this.state = etat; for (const f of this.oreilles) f(); }
    return Promise.resolve();
  }
  resume(): Promise<void> { return this.passer('running'); }
  suspend(): Promise<void> { return this.passer('suspended'); }
  /** Prévient les sources arrivées au bout. */
  battre(): void { for (const s of this.sources) if (this.currentTime >= s.fin) { this.sources.delete(s); s.onended?.(); } }
  /** Ce qui s'entend en ce moment. */
  get entendus(): number { return this.sources.size; }
}
/** Le contexte de fabrication : rend une note, ou du silence si rien n'arrive à la sortie. */
export class FauxHorsLigne extends FauxBase {
  static readonly tous: FauxHorsLigne[] = [];
  readonly currentTime = 0;
  get length(): number { return this.longueur; }
  constructor(readonly canaux: number, readonly longueur: number, sr: number) { super(sr); if (!Number.isInteger(longueur) || longueur < 1) throw new RangeError(`rendu de ${longueur} échantillons`); FauxHorsLigne.tous.push(this); }
  startRendering(): Promise<FauxTampon> {
    const joue = [...this.sources].some(s => s.atteint(this.destination) === 'sortie');
    return Promise.resolve(joue ? note(this.longueur / this.sampleRate, this.sampleRate, this.canaux) : new FauxTampon({ length: this.longueur, numberOfChannels: this.canaux, sampleRate: this.sampleRate }));
  }
}

/** Un élément audio : les fichiers servis et leur durée sont dans `fichiers` ; un autre nom finit en erreur. */
export class FauxAudio extends EventTarget {
  static tous: FauxAudio[] = [];
  static demandes: string[] = [];
  static fichiers: Readonly<Record<string, number>> = {};
  /** Le navigateur attend un geste. */
  static refuse = false;
  preload = ''; volume = 1; paused = true; currentTime = 0; duration = NaN;
  private url: string | null = null;
  private attentes: { ok: () => void; non: (e: Error) => void }[] = [];
  private bat = 0;
  constructor() { super(); FauxAudio.tous.push(this); }
  static dernier(nom: string): FauxAudio | undefined { return FauxAudio.tous.find(a => a.nom === nom); }
  get nom(): string | null { return this.url && this.url.slice(this.url.lastIndexOf('/') + 1).replace('.mp3', ''); }
  get src(): string { return this.url ?? ''; }
  set src(u: string) {
    this.load(); this.url = u; FauxAudio.demandes.push(u);
    setTimeout(() => {
      if (this.url !== u) return;
      const d = FauxAudio.fichiers[this.nom!];
      if (d === undefined) { this.lacher('NotSupportedError'); this.dispatchEvent(new Event('error')); return; }
      this.duration = d; for (const { ok } of this.attentes.splice(0)) ok();
    }, 30);
  }
  hasAttribute(): boolean { return this.url !== null; }
  removeAttribute(): void { this.url = null; }
  load(): void { this.paused = true; this.currentTime = 0; this.duration = NaN; this.lacher('AbortError'); }
  private lacher(name: string): void { for (const { non } of this.attentes.splice(0)) non(Object.assign(new Error(name), { name })); }
  play(): Promise<void> {
    if (FauxAudio.refuse) return Promise.reject(Object.assign(new Error('attend un geste'), { name: 'NotAllowedError' }));
    this.paused = false;
    return Number.isNaN(this.duration) ? new Promise((ok, non) => { this.attentes.push({ ok, non }); }) : Promise.resolve();
  }
  pause(): void { this.paused = true; this.lacher('AbortError'); }
  battre(ms: number): void {
    if (this.paused || Number.isNaN(this.duration)) return;
    this.currentTime = Math.min(this.duration, this.currentTime + ms / 1000);
    if (++this.bat % 20 === 0) this.dispatchEvent(new Event('timeupdate'));
    if (this.currentTime >= this.duration) { this.paused = true; this.dispatchEvent(new Event('ended')); }
  }
}

const PAS = 10;
let fenetre = new EventTarget(), page = Object.assign(new EventTarget(), { hidden: false }), activation = { hasBeenActive: false };
/** Ouvre la page de papier. `audio: false` : un navigateur sans Web Audio. */
export function ouvrirPage(o: { audio?: boolean; fichiers?: Readonly<Record<string, number>> } = {}): void {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'performance', 'Date'] });
  fenetre = new EventTarget(); page = Object.assign(new EventTarget(), { hidden: false }); activation = { hasBeenActive: false };
  FauxContexte.dernier = null; FauxHorsLigne.tous.length = 0;
  FauxAudio.tous = []; FauxAudio.demandes = []; FauxAudio.fichiers = o.fichiers ?? {}; FauxAudio.refuse = false;
  const web = o.audio !== false;
  for (const [nom, valeur] of Object.entries({
    document: page, navigator: { userActivation: activation }, location: { protocol: 'https:' }, self: { origin: 'https://orvane.test' },
    addEventListener: fenetre.addEventListener.bind(fenetre), removeEventListener: fenetre.removeEventListener.bind(fenetre),
    AudioContext: web ? FauxContexte : undefined, OfflineAudioContext: web ? FauxHorsLigne : undefined, AudioBuffer: web ? FauxTampon : undefined, Audio: FauxAudio
  })) vi.stubGlobal(nom, valeur);
  setInterval(() => { FauxContexte.dernier?.battre(); for (const a of [...FauxAudio.tous]) a.battre(PAS); }, PAS);
}
export function fermerPage(): void { vi.unstubAllGlobals(); vi.useRealTimers(); vi.restoreAllMocks(); }
/** Laisse passer le temps. */
export const attendre = (ms: number): Promise<unknown> => vi.advanceTimersByTimeAsync(ms);
/** Un doigt touche l'écran. */
export function toucher(): void { activation.hasBeenActive = true; fenetre.dispatchEvent(new Event('pointerdown')); }
/** Le joueur change d'application, ou revient. */
export function cacher(oui: boolean): void { page.hidden = oui; page.dispatchEvent(new Event('visibilitychange')); }

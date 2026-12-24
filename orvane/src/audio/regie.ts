// La régie : le contexte audio, les volumes, les douze voix. Elle s'éveille au premier geste, se tait quand la page se cache,
// et se fait oublier là où il n'y a pas de son.
import { Banque } from './banque';
import { NOMS_EFFETS, ficheEffet, versionsDe, type NomEffet } from './manifeste';

/** Jamais plus de voix à la fois, musique et fonds compris. */
export const VOIX_MAX = 12;
/** Fréquence des bruitages : celle de presque tous les téléphones (ailleurs, le navigateur convertit). */
export const FREQUENCE = 48000;
export interface OptionsSon {
  /** 1 par défaut. */
  volume?: number;
  /** Millisecondes avant de l'entendre. */
  delai?: number;
  /** Demi-tons : −12 à l'octave grave, 12 à l'octave aiguë. */
  hauteur?: number;
  /** −1 à gauche, 1 à droite. */
  pan?: number;
}
export interface Voix {
  readonly nom: string;
  /** 0 pas, 1 ordinaire, 2 important, 3 jingle, 9 fond (jamais coupé par un bruitage). */
  readonly priorite: number;
  readonly debut: number;
  /** S'éteint en `d` secondes. */
  couper(d: number): void;
}
/** Ce qui suit la régie (musique, fonds) : accorder() remet ce qui joue en accord avec ce qui est voulu et permis. */
export interface Suiveur { accorder(): void }
export type Bus = 'effets' | 'fonds' | 'musique';
interface Tenue { nom: string; bus: Bus; volume: number; entree: number; boucle?: boolean; depart?: number; fin?: () => void }

const GESTES = ['pointerdown', 'pointerup', 'touchend', 'mousedown', 'keydown', 'click'] as const;
type Fabrique = new (o?: AudioContextOptions) => AudioContext;
const fabrique = (): Fabrique | null => { const g = globalThis as unknown as { AudioContext?: Fabrique; webkitAudioContext?: Fabrique }; return g.AudioContext ?? g.webkitAudioContext ?? null; };
/** L'oreille compte en puissances : un curseur à moitié s'entend à moitié. */
export const gainDe = (v: number): number => v * v;
const borne = (v: number): number => (Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 0);

/** La sortie : un petit compresseur, puis un arrondi qui empêche toute saturation. Renvoie l'entrée. */
export function brancherSortie(ctx: BaseAudioContext, vers: AudioNode = ctx.destination): GainNode {
  const entree = ctx.createGain(), comp = ctx.createDynamicsCompressor(), avant = ctx.createGain(), rond = ctx.createWaveShaper(), n = 2049, courbe = new Float32Array(n);
  comp.threshold.value = -13; comp.knee.value = 10; comp.ratio.value = 3.5; comp.attack.value = 0.004; comp.release.value = 0.16;
  // Le compresseur du navigateur remonte tout de quelques décibels : on les reprend ici. La courbe couvre des crêtes jusqu'à 2.
  avant.gain.value = 0.5 * 0.66;
  for (let i = 0; i < n; i++) { const v = 2 * ((2 * i) / (n - 1) - 1), a = Math.abs(v); courbe[i] = a <= 0.7 ? v : Math.sign(v) * (0.7 + 0.27 * Math.tanh((a - 0.7) / 0.27)); }
  rond.curve = courbe;
  entree.connect(comp); comp.connect(avant); avant.connect(rond); rond.connect(vers);
  return entree;
}

export class Regie {
  ctx: AudioContext | null = null;
  banque: Banque | null = null;
  /** Le premier geste a eu lieu. */
  debloque = false;
  cachee = false;
  /** Instant (horloge de la page) où la musique cesse d'être effacée par un jingle. */
  finEfface = 0;
  readonly suiveurs: Suiveur[] = [];
  readonly voix = new Set<Voix>();
  private readonly v = { musique: 0.6, sons: 0.8 };
  private bus: Record<Bus | 'maitre' | 'efface', GainNode> | null = null;
  private branchee = false;
  private armee = false;
  private bloque = false;
  private reveil = 0;
  private mise: ReturnType<typeof setTimeout> | undefined;
  private readonly recents = new Map<string, number[]>();
  private readonly tirage = new Map<string, number>();
  private readonly inconnus = new Set<string>();

  // --- S'éveiller, s'endormir ---------------------------------------------------------------------------------------

  /** À appeler au tout début, avant la première image ; on peut le rappeler autant qu'on veut. */
  debloquer(): void {
    if (typeof document === 'undefined') return;
    if (!this.branchee) {
      this.branchee = true;
      this.cachee = document.hidden;
      document.addEventListener('visibilitychange', () => { this.cacher(document.hidden); });
      addEventListener('pagehide', () => { this.cacher(true, true); });
      addEventListener('pageshow', () => { this.cacher(document.hidden); });
      // Contexte et bruitages se préparent sans attendre le geste : le tout premier toucher s'entend déjà. Le contexte tout de suite,
      // car le navigateur bloque la page le temps d'ouvrir le son (50 ms) : autant que ce soit avant la première image.
      if (fabrique()) { this.construire(); this.banque = new Banque(FREQUENCE); this.accorder(); this.banque.preparer(['toucher']); setTimeout(() => { this.banque?.preparer(NOMS_EFFETS); }, 300); }
    }
    // Hors d'un geste, le navigateur refuserait : on attend le prochain.
    if (navigator.userActivation && !navigator.userActivation.hasBeenActive) this.armer(); else this.eveiller();
  }
  /** Un élément audio attend un geste pour partir : chaque geste le retente. */
  attendre(oui: boolean): void { this.bloque = oui; if (oui) this.armer(); else if (!this.ctx || this.ctx.state === 'running') this.desarmer(); }
  /** Se tenir prêt à repartir au prochain geste. */
  private armer(): void {
    if (this.armee || typeof document === 'undefined') return;
    this.armee = true;
    for (const g of GESTES) addEventListener(g, this.eveiller, { capture: true, passive: true });
  }
  private desarmer(): void {
    if (!this.armee) return;
    this.armee = false;
    for (const g of GESTES) removeEventListener(g, this.eveiller, { capture: true });
  }
  private readonly eveiller = (): void => {
    if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return;
    const premier = !this.debloque;
    this.debloque = true;
    if (!this.ctx) this.construire();
    if (!this.ctx && !this.bloque) this.desarmer(); // pas de Web Audio : seule la musique en fichier peut jouer
    this.reprendre();
    if (premier || this.bloque) this.accorder();
  };
  private construire(): void {
    const Contexte = fabrique();
    if (!Contexte) return;
    try {
      const ctx = new Contexte({ latencyHint: 'interactive' }), g = (vers: AudioNode, v = 1): GainNode => { const x = ctx.createGain(); x.gain.value = v; x.connect(vers); return x; };
      const maitre = g(brancherSortie(ctx)), efface = g(maitre);
      this.bus = { maitre, efface, musique: g(efface, gainDe(this.v.musique)), effets: g(maitre, gainDe(this.v.sons)), fonds: g(maitre, gainDe(this.v.sons)) };
      this.ctx = ctx;
      ctx.addEventListener('statechange', () => { if (ctx.state === 'running') { if (!this.bloque) this.desarmer(); if (!this.debloque) { this.debloque = true; this.accorder(); } } else if (this.audible) this.armer(); });
    } catch (e) { console.warn('Son indisponible', e); this.ctx = null; }
  }
  /** Le jeu est à l'écran et au moins un volume est ouvert. */
  private get audible(): boolean { return this.debloque && !this.cachee && this.v.musique + this.v.sons > 0; }
  /** Il ne manque que le premier geste : ce qu'on fabrique maintenant partira avec lui. */
  get attendGeste(): boolean { return this.banque !== null && !this.debloque && !this.cachee; }
  /** La musique, ou les sons, ont le droit de s'entendre. */
  actif(quoi: 'musique' | 'sons'): boolean { return this.debloque && !this.cachee && this.v[quoi] > 0; }
  private reprendre(): void {
    const { ctx, bus } = this;
    clearTimeout(this.mise); this.mise = undefined;
    if (!ctx || !bus || !this.audible) return;
    this.reveil = performance.now();
    if (ctx.state !== 'running') { this.armer(); ctx.resume().catch(() => { /* un geste viendra */ }); }
    const t = ctx.currentTime, g = bus.maitre.gain;
    g.cancelScheduledValues(t); g.setTargetAtTime(1, t, 0.06);
  }
  /** Endort le contexte après un fondu très court. */
  private endormir(vite = false): void {
    const { ctx, bus } = this;
    if (!ctx || !bus) return;
    const t = ctx.currentTime, g = bus.maitre.gain;
    g.cancelScheduledValues(t); g.setTargetAtTime(0, t, 0.008);
    clearTimeout(this.mise);
    const dormir = (): void => { ctx.suspend().catch(() => { /* déjà fermé */ }); };
    if (vite) dormir(); else this.mise = setTimeout(dormir, 50);
  }
  private cacher(oui: boolean, vite = false): void {
    if (oui === this.cachee && !vite) return;
    this.cachee = oui;
    if (oui) this.endormir(vite); else this.reprendre();
    this.accorder();
  }
  private accorder(): void {
    this.banque?.pause(this.cachee || this.v.sons <= 0);
    for (const s of this.suiveurs) s.accorder();
  }

  /** Volumes de 0 à 1. Les deux à zéro : tout s'endort. */
  volumes(musique: number, sons: number): void {
    const { v, ctx, bus } = this, avant = this.audible;
    v.musique = borne(musique); v.sons = borne(sons);
    if (ctx && bus) {
      const t = ctx.currentTime;
      for (const [b, x] of [['musique', v.musique], ['effets', v.sons], ['fonds', v.sons]] as const) bus[b].gain.setTargetAtTime(gainDe(x), t, 0.03);
    }
    if (this.audible !== avant) { if (avant) this.endormir(); else this.reprendre(); }
    this.accorder();
  }
  get volumeMusique(): number { return gainDe(this.v.musique); }

  // --- Les voix -----------------------------------------------------------------------------------------------------

  /** Fait de la place pour une voix. Renvoie l'attente (en secondes) avant de la faire entendre, ou null : tout ce qui joue compte plus. */
  private placer(priorite: number): number | null {
    if (this.voix.size < VOIX_MAX) return 0;
    let v: Voix | null = null;
    for (const x of this.voix) if (x.priorite <= priorite && x.priorite < 9 && (!v || x.priorite < v.priorite || (x.priorite === v.priorite && x.debut < v.debut))) v = x;
    if (!v) return null;
    v.couper(0.012); this.voix.delete(v);
    return 0.015;
  }
  /** Compte une voix faite ailleurs (un fichier de musique). */
  compter(v: Voix): void { if (!this.voix.has(v)) { this.placer(v.priorite); this.voix.add(v); } }
  liberer(v: Voix): void { this.voix.delete(v); }

  private emettre(b: AudioBuffer, o: Tenue & { priorite: number; vitesse?: number; pan?: number; attente?: number }): Voix | null {
    const { ctx, bus } = this, place = ctx && bus ? this.placer(o.priorite) : null;
    if (!ctx || !bus || place === null) return null;
    const t = ctx.currentTime + place + (o.attente ?? 0), s = ctx.createBufferSource(), g = ctx.createGain(), noeuds: AudioNode[] = [s, g];
    s.buffer = b; s.loop = o.boucle === true; s.playbackRate.value = o.vitesse ?? 1;
    if (o.entree > 0) { g.gain.value = 0; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(o.volume, t + o.entree); } else g.gain.value = o.volume;
    s.connect(g);
    if (o.pan && 'createStereoPanner' in ctx) { const p = ctx.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, o.pan)); g.connect(p); p.connect(bus[o.bus]); noeuds.push(p); } else g.connect(bus[o.bus]);
    let coupee = false;
    const v: Voix = {
      nom: o.nom, priorite: o.priorite, debut: t,
      couper: d => {
        if (coupee) return;
        coupee = true;
        const u = ctx.currentTime, x = g.gain.value;
        g.gain.cancelScheduledValues(u); g.gain.setValueAtTime(x, u); g.gain.linearRampToValueAtTime(0, u + d); s.stop(u + d + 0.005);
      }
    };
    s.onended = () => { s.onended = null; for (const n of noeuds) n.disconnect(); this.voix.delete(v); if (!coupee) o.fin?.(); };
    s.start(t, o.depart ?? 0);
    this.voix.add(v);
    return v;
  }
  /** Fait tenir un fond : musique de secours, vent, vagues. */
  tenir(b: AudioBuffer, o: Tenue): Voix | null { return this.emettre(b, { ...o, priorite: 9 }); }
  /** Une petite touche du décor : la première à céder sa place. */
  passer(b: AudioBuffer, nom: string, volume: number, pan: number, vitesse: number): void { if (this.entend()) this.emettre(b, { nom, bus: 'fonds', priorite: 0, volume, entree: 0, pan, vitesse }); }

  // --- Les bruitages ------------------------------------------------------------------------------------------------

  jouer(nom: string, o: OptionsSon = {}): void {
    const fiche = ficheEffet(nom), { banque } = this;
    if (!fiche) { if (!this.inconnus.has(nom)) { this.inconnus.add(nom); console.warn(`Bruitage inconnu : ${nom}`); } return; }
    if (!banque || !this.entend()) return;
    const effet = nom as NomEffet, n = versionsDe(fiche), delai = Math.max(0, o.delai ?? 0);
    // Jamais deux fois de suite la même version.
    let v = 0;
    if (n > 1) { const dernier = this.tirage.get(nom); v = Math.floor(Math.random() * (dernier === undefined ? n : n - 1)); if (dernier !== undefined && v >= dernier) v++; this.tirage.set(nom, v); }
    if (delai > 60) { void banque.demander(effet, v, true); setTimeout(() => { this.jouer(nom, { ...o, delai: 0 }); }, delai); return; }
    // Cinq cibles touchées ensemble ne font pas cinq fois le même bruit : les suivantes s'étalent, plus doux ; au-delà de trois, rien.
    const t0 = performance.now(), recents = (this.recents.get(nom) ?? []).filter(t => t0 - t < 45), rang = recents.length;
    if (rang >= 3) return;
    recents.push(t0); this.recents.set(nom, recents);
    const flou = fiche.flou ?? 0.5, demi = (o.hauteur ?? 0) + (Math.random() * 2 - 1) * flou;
    const emettre = (b: AudioBuffer | null): void => {
      // Un son fabriqué trop tard ne tomberait plus sur le geste : on se tait, il sera prêt la prochaine fois.
      if (!b || !this.entend() || performance.now() - t0 > ((fiche.priorite ?? 1) >= 3 ? 1200 : 260)) return;
      const vitesse = 2 ** (demi / 12), volume = Math.max(0, o.volume ?? 1) * 10 ** ((Math.random() * 2 - 1) / 20) * (rang ? 0.7 : 1);
      const joue = this.emettre(b, { nom, bus: 'effets', priorite: fiche.priorite ?? 1, volume, entree: 0, vitesse, pan: o.pan, attente: delai / 1000 + (rang ? rang * 0.011 + Math.random() * 0.01 : 0) });
      if (joue && fiche.efface) this.effacer(b.duration / vitesse);
    };
    const pret = banque.prendre(effet, v);
    if (pret) emettre(pret); else void banque.demander(effet, v, true).then(emettre);
  }
  private entend(): boolean { return this.actif('sons') && (this.ctx?.state === 'running' || performance.now() - this.reveil < 1000); }
  /** La musique se retire derrière un jingle, puis revient. */
  private effacer(d: number): void {
    const { ctx, bus } = this;
    if (!ctx || !bus) return;
    this.finEfface = Math.max(this.finEfface, performance.now() + Math.max(0.3, d - 0.6) * 1000);
    const t = ctx.currentTime, g = bus.efface.gain;
    g.cancelScheduledValues(t); g.setTargetAtTime(0.12, t, 0.05); g.setTargetAtTime(1, t + (this.finEfface - performance.now()) / 1000, 0.5);
  }

  /** Relie un élément audio au bus de la musique, pour de bon : renvoie son volume, ou null s'il faut régler l'élément lui-même. */
  brancher(el: HTMLAudioElement): AudioParam | null {
    const { ctx, bus } = this;
    // Ouvert depuis un fichier local ou un cadre isolé, l'élément branché resterait muet.
    if (!ctx || !bus || !/^https?:$/.test(location.protocol) || self.origin === 'null') return null;
    const g = ctx.createGain();
    g.gain.value = 0; ctx.createMediaElementSource(el).connect(g); g.connect(bus.musique);
    return g.gain;
  }
}

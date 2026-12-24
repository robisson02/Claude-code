// La musique : un morceau à la fois, en fondu. Le fichier s'il est là, sinon la nappe du même nom, jouée par le code. Entre deux
// passages, un silence : on entend le lieu. Page cachée, on pose le disque ; il reprend au même endroit.
import type { Ambiances } from './ambiances';
import { ficheMusique, nomMusique, type FicheMusique, type NomMusique } from './manifeste';
import { Nappes } from './nappes';
import type { Regie, Suiveur, Voix } from './regie';

/** Les morceaux de public/ressources/musiques, relevés par Vite à la construction : un absent n'est jamais demandé au réseau. */
let presents: string[] = [];
try { presents = Object.keys(import.meta.glob('../../public/ressources/musiques/*.mp3')); } catch { /* outils Node */ }
const FICHIERS = rangerFichiers(presents);
/** Nom du morceau → nom du fichier. */
export function rangerFichiers(chemins: readonly string[]): ReadonlyMap<string, string> { return new Map(chemins.map(c => c.slice(c.lastIndexOf('/') + 1, -4)).map(f => [nomMusique(f), f])); }

/** Une boucle enchaîne sur son début ces quelques secondes avant sa fin. */
const RACCORD = 1.4;
/** Un fichier qui n'a pas voulu jouer est retenté au bout de cinq minutes. */
const RANCUNE = 300_000;
const PLATINES_MAX = 4;
/** Un morceau du commerce est gravé bien plus fort que nos nappes : on le ramène à leur niveau. */
const VOLUME_FICHIER = 0.5;
const INCONNUE: FicheMusique = { texte: '', silence: [12, 28], entree: 2, fond: null };
const ficheDe = (id: string): FicheMusique => ficheMusique(id) ?? INCONNUE;

/** Un morceau posé sur le tourne-disque, fichier ou nappe. */
interface Disque {
  readonly id: string;
  readonly nappe: boolean;
  readonly boucle: boolean;
  /** Part, ou repart d'où il s'était arrêté, en montant sur `d` secondes. */
  jouer(d: number): void;
  /** Descend sur `d` secondes et s'arrête là. */
  poser(d: number): void;
  /** Descend et disparaît. */
  jeter(d: number): void;
}

class DisqueNappe implements Disque {
  readonly nappe = true;
  private voix: Voix | null = null;
  private debut = 0;
  private depart = 0;
  constructor(readonly id: string, readonly boucle: boolean, private readonly b: AudioBuffer, private readonly m: Musique) {}
  jouer(d: number): void {
    const { regie } = this.m;
    if (!regie.ctx || this.voix) return;
    this.debut = regie.ctx.currentTime - this.depart;
    this.voix = regie.tenir(this.b, { nom: `nappe ${this.id}`, bus: 'musique', volume: 1, entree: d, boucle: this.boucle, depart: this.depart, fin: () => { this.voix = null; this.depart = 0; this.m.fini(this); } });
  }
  poser(d: number): void {
    if (!this.voix) return;
    this.depart = ((this.m.regie.ctx?.currentTime ?? 0) - this.debut) % this.b.duration;
    this.jeter(d);
  }
  jeter(d: number): void { this.voix?.couper(d); this.voix = null; }
}

/** Une platine : un élément audio et son volume. On les réemploie : certains téléphones débloquent chaque élément au doigt. */
class Platine {
  private readonly el = new Audio();
  /** Volume dans le contexte audio ; null : on règle l'élément lui-même, par petits pas. */
  private readonly gain: AudioParam | null;
  private readonly voix: Voix = { nom: 'musique', priorite: 9, debut: 0, couper: () => { /* les bruitages ne la coupent jamais */ } };
  private client: DisqueFichier | null = null;
  private tour = 0;
  private arret: (() => void) | null = null;
  private aVider = false;
  private minuteur: ReturnType<typeof setTimeout> | undefined;
  private reglage: ReturnType<typeof setInterval> | undefined;
  private niveau = 0;
  private cible = 0;
  private pente = 0;
  private efface = 1;

  constructor(private readonly regie: Regie) {
    this.gain = regie.brancher(this.el);
    this.el.preload = 'auto';
    this.el.addEventListener('ended', () => { this.client?.fini(this); });
    this.el.addEventListener('timeupdate', () => { const { duration: n, currentTime: t } = this.el; if (n > 12 && Number.isFinite(n)) this.client?.reste(this, n - t); });
    this.el.addEventListener('error', () => { if (this.el.hasAttribute('src')) this.client?.rater(this); });
  }
  get libre(): boolean { return !this.client; }
  get descend(): boolean { return this.arret !== null; }
  /** Finit sa descente et sera libre après. */
  get partante(): boolean { return this.arret !== null && this.aVider; }

  charger(client: DisqueFichier, url: string): void { this.client = client; this.niveau = 0; if (this.gain) this.gain.value = 0; else this.el.volume = 0; this.el.src = url; }
  /** `issue` : le navigateur attend-il un geste ? */
  monter(d: number, volume: number, issue: (bloquee: boolean) => void): void {
    const tour = ++this.tour;
    clearTimeout(this.minuteur); this.arret = null;
    this.regie.compter(this.voix);
    if (!this.gain) this.reglage ??= setInterval(this.regler, 50);
    // On ne monte le son qu'une fois le disque parti : un réseau lent ne mange pas le fondu.
    this.el.play().then(() => { if (tour === this.tour) { this.vers(volume, d); issue(false); } },
      (e: unknown) => { if (tour === this.tour && (e as Error).name === 'NotAllowedError') { this.regie.liberer(this.voix); issue(true); } });
  }
  /** Descend, s'arrête, puis se vide si on n'en veut plus. */
  descendre(d: number, vider: boolean): void {
    this.tour++;
    clearTimeout(this.minuteur);
    this.aVider = vider;
    this.arret = () => { this.arret = null; clearTimeout(this.minuteur); clearInterval(this.reglage); this.reglage = undefined; this.el.pause(); this.regie.liberer(this.voix); if (vider) this.vider(); };
    if (d <= 0) { this.arret(); return; }
    this.vers(0, d); this.minuteur = setTimeout(this.arret, d * 1000 + 30);
  }
  /** Finit tout de suite sa descente (page cachée, platine réclamée). */
  presser(): void { this.arret?.(); }
  private vider(): void { this.client = null; this.el.removeAttribute('src'); this.el.load(); }

  private vers(v: number, d: number): void {
    const t = this.regie.ctx?.currentTime ?? 0, g = this.gain;
    if (g) { const x = g.value; g.cancelScheduledValues(t); g.setValueAtTime(x, t); g.linearRampToValueAtTime(v, t + Math.max(0.01, d)); return; }
    this.cible = v; this.pente = Math.abs(v - this.niveau) / Math.max(1, d * 20);
  }
  private readonly regler = (): void => {
    this.niveau += Math.max(-this.pente, Math.min(this.pente, this.cible - this.niveau));
    this.efface += ((performance.now() < this.regie.finEfface ? 0.12 : 1) - this.efface) * 0.3;
    this.el.volume = Math.max(0, Math.min(1, this.niveau * this.efface * this.regie.volumeMusique));
  };
}

class DisqueFichier implements Disque {
  readonly nappe = false;
  readonly boucle: boolean;
  private platine: Platine | null = null;
  constructor(readonly id: string, private readonly fiche: FicheMusique, private readonly m: Musique) { this.boucle = fiche.silence[1] === 0; }
  private prendre(): Platine { const p = this.m.platine(); p.charger(this, this.m.adresse(this.id)); return p; }
  jouer(d: number): void {
    const p = (this.platine ??= this.prendre());
    p.monter(d, VOLUME_FICHIER * (this.fiche.volume ?? 1), b => { if (p === this.platine) this.m.bloquer(this, b); });
  }
  poser(d: number): void { this.platine?.descendre(d, false); }
  jeter(d: number): void { this.platine?.descendre(d, true); this.platine = null; }

  // Ce que dit la platine
  reste(p: Platine, s: number): void {
    if (!this.boucle || s > RACCORD || p !== this.platine || p.descend) return;
    this.jeter(s);
    this.jouer(s);
  }
  fini(p: Platine): void {
    if (p !== this.platine) return;
    this.jeter(0);
    if (this.boucle) this.jouer(0.05); else this.m.fini(this);
  }
  rater(p: Platine): void {
    if (p !== this.platine) { p.descendre(0, true); return; }
    this.jeter(0);
    this.m.echouer(this);
  }
}

export class Musique implements Suiveur {
  private voulue: string | null = null;
  private disque: Disque | null = null;
  /** Le disque de la zone, posé le temps d'un combat. */
  private reserve: Disque | null = null;
  private tourne = false;
  private bloquee = false;
  private silence: ReturnType<typeof setTimeout> | undefined;
  private charge: string | null = null;
  private readonly rates = new Map<string, number>();
  private readonly platines: Platine[] = [];
  private readonly nappes = new Nappes();

  constructor(readonly regie: Regie, private readonly ambiances: Ambiances, private readonly fichiers: ReadonlyMap<string, string> = FICHIERS) {}

  /** Change de morceau ; redemander celui qui joue ne fait rien. */
  changer(nom: string | null): void {
    const id = nom === null ? null : nomMusique(nom);
    if (id === this.voulue) return;
    const avant = this.disque, enchaine = id !== null && ficheDe(id).silence[1] === 0, d = enchaine ? 0.5 : 1.4;
    this.voulue = id; this.disque = null; this.tourne = false;
    this.taire();
    // Une nappe de zone pas encore finie ne servira plus ; celle d'un combat, si, au prochain.
    if (this.charge !== null && this.charge !== id && ficheDe(this.charge).silence[1] > 0) this.nappes.laisser(this.charge);
    if (this.bloquee) { this.bloquee = false; this.regie.attendre(false); }
    if (avant && enchaine && !avant.boucle) { this.reserve?.jeter(0); avant.poser(d); this.reserve = avant; } else avant?.jeter(d);
    // Un silence (l'addition, après un combat) laisse le disque de la zone où il est.
    if (this.reserve && !enchaine && id !== null) { if (this.reserve.id === id) this.disque = this.reserve; else this.reserve.jeter(0); this.reserve = null; }
    this.accorder();
  }
  accorder(): void {
    const id = this.voulue, fiche = id === null ? null : ficheDe(id);
    this.ambiances.secourir(id !== null && fiche && (this.disque ? this.disque.nappe : !this.aFichier(id)) ? fiche.fond : null);
    if (id === null || !fiche || !this.regie.actif('musique')) {
      this.taire();
      if (this.tourne) { this.tourne = false; this.disque?.poser(this.regie.cachee ? 0 : 0.3); }
      if (this.regie.cachee) for (const p of this.platines) p.presser();
      if (id !== null && fiche && !this.disque && this.regie.attendGeste && this.regie.volumeMusique > 0 && !this.aFichier(id)) this.charger(id, fiche);
      return;
    }
    if (this.tourne || this.silence !== undefined) return;
    if (!this.disque && this.aFichier(id)) this.disque = new DisqueFichier(id, fiche, this);
    if (this.disque) { this.tourne = true; this.disque.jouer(fiche.entree); } else this.charger(id, fiche);
  }
  /** Calcule ces nappes d'avance, au calme, si leur fichier manque. */
  async preparer(ids: readonly NomMusique[]): Promise<void> { for (const id of ids) if (!this.aFichier(id)) await this.nappes.demander(id); }
  get etat(): string { return this.voulue === null ? 'rien' : `${this.voulue} : ${this.bloquee ? 'attend un geste' : this.silence !== undefined ? 'silence' : !this.disque ? (this.charge ? 'se prépare' : 'muet') : `${this.disque.nappe ? 'nappe' : 'fichier'}${this.tourne ? '' : ', posé'}`}`; }

  adresse(id: string): string { return `./ressources/musiques/${encodeURIComponent(this.fichiers.get(id) ?? id)}.mp3`; }
  private aFichier(id: string): boolean { return this.fichiers.has(id) && performance.now() - (this.rates.get(id) ?? -RANCUNE) >= RANCUNE; }
  private taire(): void { clearTimeout(this.silence); this.silence = undefined; }
  private charger(id: string, fiche: FicheMusique): void {
    if (this.charge === id) return;
    this.charge = id;
    void this.nappes.demander(ficheMusique(id) ? (id as NomMusique) : 'paisible').then(b => {
      if (this.charge === id) this.charge = null;
      if (!b || this.voulue !== id || this.disque) return;
      const boucle = fiche.silence[1] === 0;
      this.disque = new DisqueNappe(id, boucle, b, this);
      this.accorder();
      // Le premier combat ne doit pas attendre sa musique.
      if (!boucle && id !== 'titre') void this.preparer(['combat']);
    });
  }

  // Ce que disent les disques
  fini(d: Disque): void {
    if (d !== this.disque) return;
    const [min, max] = ficheDe(d.id).silence;
    this.tourne = false;
    this.silence = setTimeout(() => { this.silence = undefined; this.accorder(); }, (min + Math.random() * (max - min)) * 1000);
  }
  bloquer(d: Disque, oui: boolean): void {
    if (d !== this.disque) return;
    this.bloquee = oui;
    if (oui) this.tourne = false;
    this.regie.attendre(oui);
  }
  echouer(d: Disque): void {
    this.rates.set(d.id, performance.now());
    if (d === this.reserve) this.reserve = null;
    if (d !== this.disque) return;
    this.disque = null; this.tourne = false;
    this.accorder();
  }
  platine(): Platine {
    let p = this.platines.find(x => x.libre);
    if (!p && this.platines.length >= PLATINES_MAX) { this.platines.find(x => x.partante)?.presser(); p = this.platines.find(x => x.libre); }
    if (!p) this.platines.push((p = new Platine(this.regie)));
    return p;
  }
}

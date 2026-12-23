// La banque des bruitages : chaque son est fabriqué une seule fois, hors ligne, puis gardé en mémoire et rejoué. On le fabrique à
// la première demande, ou avant, au temps mort (preparer).
import { Atelier } from './atelier';
import { NIVEAUX, finir } from './finition';
import { ficheEffet, type NomEffet } from './manifeste';
import { RECETTES, type Recette } from './recettes';

type HorsLigne = new (canaux: number, longueur: number, sr: number) => OfflineAudioContext;
export function horsLigne(): HorsLigne | null {
  const g = globalThis as unknown as { OfflineAudioContext?: HorsLigne; webkitOfflineAudioContext?: HorsLigne };
  return g.OfflineAudioContext ?? g.webkitOfflineAudioContext ?? null;
}

/** Rend une recette telle quelle, sans finition. */
export async function rendre(graine: string, r: Recette, variante: number, sr: number): Promise<AudioBuffer | null> {
  const Hors = horsLigne();
  if (!Hors) return null;
  const ctx = new Hors(r.stereo ? 2 : 1, Math.ceil(r.d * sr), sr);
  r.faire(new Atelier(ctx, `${graine}#${variante}`, r.stereo === true), variante);
  return ctx.startRendering();
}
export const canauxDe = (b: AudioBuffer): Float32Array[] => Array.from({ length: b.numberOfChannels }, (_, i) => b.getChannelData(i));
export function enTampon(canaux: readonly Float32Array<ArrayBuffer>[], sr: number): AudioBuffer {
  const b = new AudioBuffer({ numberOfChannels: canaux.length, length: canaux[0]!.length, sampleRate: sr });
  canaux.forEach((x, i) => b.copyToChannel(x, i));
  return b;
}
/** Rend une recette et la finit : prête à jouer. null si le navigateur ne sait pas faire. */
export async function fabriquer(graine: string, r: Recette, variante: number, sr: number, cible: number): Promise<AudioBuffer | null> {
  const brut = await rendre(graine, r, variante, sr);
  if (!brut) return null;
  const canaux = finir(canauxDe(brut), sr, cible);
  return canaux.length ? enTampon(canaux, sr) : null;
}

const variantesDe = (nom: NomEffet): number => ficheEffet(nom)?.variantes ?? 1;
/** Laisse passer le jeu d'abord : au prochain temps mort, ou au plus tard une demi-seconde après. */
const tempsMort = (f: () => void): void => {
  if (typeof requestIdleCallback === 'function') requestIdleCallback(f, { timeout: 500 }); else setTimeout(f, 40);
};

export class Banque {
  private readonly sons = new Map<string, AudioBuffer | null>();
  private readonly enCours = new Map<string, Promise<AudioBuffer | null>>();
  private readonly file: [NomEffet, number][] = [];
  private actif = false;
  private enPause = false;

  constructor(private readonly sr: number) {}

  /** Le son, s'il est déjà fabriqué ; sinon une autre version du même ; sinon null. */
  prendre(nom: NomEffet, variante: number): AudioBuffer | null {
    const n = variantesDe(nom);
    for (let i = 0; i < n; i++) { const b = this.sons.get(`${nom}#${(variante + i) % n}`); if (b) return b; }
    return null;
  }
  demander(nom: NomEffet, variante = 0): Promise<AudioBuffer | null> {
    const cle = `${nom}#${variante}`, connu = this.sons.get(cle);
    if (connu !== undefined) return Promise.resolve(connu);
    let p = this.enCours.get(cle);
    if (!p) {
      p = fabriquer(nom, RECETTES[nom], variante, this.sr, NIVEAUX[ficheEffet(nom)?.niveau ?? 'normal'])
        .catch((e: unknown) => { console.warn(`Bruitage « ${nom} » impossible à fabriquer`, e); return null; })
        .then(b => { this.sons.set(cle, b); this.enCours.delete(cle); return b; });
      this.enCours.set(cle, p);
    }
    return p;
  }
  /** Fabrique ces sons au temps mort, l'un après l'autre. `vite` : avant ceux qui attendent déjà. */
  preparer(noms: readonly NomEffet[], vite = false): void {
    const ajout = noms.flatMap(nom => Array.from({ length: variantesDe(nom) }, (_, v): [NomEffet, number] => [nom, v])).filter(([n, v]) => !this.sons.has(`${n}#${v}`));
    if (vite) this.file.unshift(...ajout); else this.file.push(...ajout);
    this.suite();
  }
  /** Met la fabrication en veille, ou la relance. */
  pause(oui: boolean): void { this.enPause = oui; this.suite(); }
  private suite(): void {
    if (this.actif || this.enPause || !this.file.length) return;
    this.actif = true;
    tempsMort(() => {
      const [nom, v] = this.file.shift() ?? [];
      const apres = (): void => { this.actif = false; this.suite(); };
      // Un souffle entre deux sons : le jeu passe d'abord.
      if (nom === undefined) apres(); else void this.demander(nom, v).then(() => setTimeout(apres, 40));
    });
  }
  /** Mémoire occupée, en octets (pour la page d'essai). */
  get poids(): number { let n = 0; for (const b of this.sons.values()) if (b) n += b.length * b.numberOfChannels * 4; return n; }
}

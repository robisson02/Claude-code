// La banque des bruitages : chaque son est fabriqué une seule fois, hors ligne, puis gardé en mémoire et rejoué. On le fabrique à
// la première demande, ou avant, au temps mort (preparer). Un enregistrement cité au manifeste passe devant la recette.
import { Atelier } from './atelier';
import { NIVEAUX, finition } from './finition';
import { ficheEffet, versionsDe, type NomEffet } from './manifeste';
import { RECETTES, type Recette } from './recettes';
import { derouler } from './souffle';

type HorsLigne = new (canaux: number, longueur: number, sr: number) => OfflineAudioContext;
export function horsLigne(): HorsLigne | null {
  const g = globalThis as unknown as { OfflineAudioContext?: HorsLigne; webkitOfflineAudioContext?: HorsLigne };
  return g.OfflineAudioContext ?? g.webkitOfflineAudioContext ?? null;
}

/** Lit un enregistrement de public/ressources/sons ; null s'il manque ou ne se lit pas. */
export async function lire(fichier: string, sr: number): Promise<AudioBuffer | null> {
  const Hors = horsLigne();
  if (!Hors) return null;
  try {
    const r = await fetch(`./ressources/sons/${fichier}`);
    if (!r.ok) throw new Error(`réponse ${r.status}`);
    return await new Hors(1, 1, sr).decodeAudioData(await r.arrayBuffer());
  } catch (e) { console.warn(`Enregistrement « ${fichier} » illisible, la recette le remplace`, e); return null; }
}

type Presse = () => boolean;
const jamais: Presse = () => false;
/** Rend une recette telle quelle, sans finition. `presse` : quelqu'un attend ce son. */
export async function rendre(graine: string, r: Recette, variante: number, sr: number, presse = jamais): Promise<AudioBuffer | null> {
  const Hors = horsLigne();
  if (!Hors) return null;
  const ctx = new Hors(r.stereo ? 2 : 1, Math.ceil(r.d * sr), sr), a = new Atelier(ctx, `${graine}#${variante}`, r.stereo === true);
  r.faire(a, variante);
  await derouler(a.batir(), presse);
  return ctx.startRendering();
}
export const canauxDe = (b: AudioBuffer): Float32Array[] => Array.from({ length: b.numberOfChannels }, (_, i) => b.getChannelData(i));
export function enTampon(canaux: readonly Float32Array<ArrayBuffer>[], sr: number): AudioBuffer {
  const b = new AudioBuffer({ numberOfChannels: canaux.length, length: canaux[0]!.length, sampleRate: sr });
  canaux.forEach((x, i) => b.copyToChannel(x, i));
  return b;
}
/** Rend une recette (ou lit l'enregistrement qui la remplace) et la finit : prête à jouer. null si le navigateur ne sait pas faire. */
export async function fabriquer(graine: string, r: Recette, variante: number, sr: number, cible: number, presse = jamais, fichier?: string): Promise<AudioBuffer | null> {
  const brut = (fichier ? await lire(fichier, sr) : null) ?? (await rendre(graine, r, variante, sr, presse));
  if (!brut) return null;
  const canaux = await derouler(finition(canauxDe(brut), sr, cible), presse);
  return canaux.length ? enTampon(canaux, sr) : null;
}
/** Fabrique la version `v` d'un bruitage du manifeste. */
export function fabriquerEffet(nom: NomEffet, v: number, sr: number, presse = jamais): Promise<AudioBuffer | null> {
  const f = ficheEffet(nom), fichier = typeof f?.fichier === 'string' ? f.fichier : f?.fichier?.[v];
  return fabriquer(nom, RECETTES[nom], v % (f?.variantes ?? 1), sr, NIVEAUX[f?.niveau ?? 'normal'], presse, fichier);
}

export class Banque {
  private readonly sons = new Map<string, AudioBuffer | null>();
  private readonly enCours = new Map<string, Promise<AudioBuffer | null>>();
  /** Sons qu'un geste attend : la fabrication presse le pas. */
  private readonly attendus = new Set<string>();
  private readonly file: [NomEffet, number][] = [];
  private actif = false;
  private enPause = false;

  constructor(private readonly sr: number) {}

  /** Le son, s'il est déjà fabriqué ; sinon une autre version du même ; sinon null. */
  prendre(nom: NomEffet, variante: number): AudioBuffer | null {
    const n = versionsDe(ficheEffet(nom));
    for (let i = 0; i < n; i++) { const b = this.sons.get(`${nom}#${(variante + i) % n}`); if (b) return b; }
    return null;
  }
  /** `presse` : on veut l'entendre maintenant. */
  demander(nom: NomEffet, variante = 0, presse = false): Promise<AudioBuffer | null> {
    const cle = `${nom}#${variante}`, connu = this.sons.get(cle);
    if (connu !== undefined) return Promise.resolve(connu);
    if (presse) this.attendus.add(cle);
    let p = this.enCours.get(cle);
    if (!p) {
      p = fabriquerEffet(nom, variante, this.sr, () => this.attendus.has(cle))
        .catch((e: unknown) => { console.warn(`Bruitage « ${nom} » impossible à fabriquer`, e); return null; })
        .then(b => { this.sons.set(cle, b); this.enCours.delete(cle); this.attendus.delete(cle); return b; });
      this.enCours.set(cle, p);
    }
    return p;
  }
  /** Fabrique ces sons au temps mort, l'un après l'autre. `vite` : avant ceux qui attendent déjà. */
  preparer(noms: readonly NomEffet[], vite = false): void {
    const ajout = noms.flatMap(nom => Array.from({ length: versionsDe(ficheEffet(nom)) }, (_, v): [NomEffet, number] => [nom, v])).filter(([n, v]) => !this.sons.has(`${n}#${v}`));
    if (vite) this.file.unshift(...ajout); else this.file.push(...ajout);
    this.suite();
  }
  /** Met la fabrication en veille, ou la relance. */
  pause(oui: boolean): void { this.enPause = oui; this.suite(); }
  private suite(): void {
    if (this.actif || this.enPause) return;
    const [nom, v] = this.file.shift() ?? [];
    if (nom === undefined) return;
    this.actif = true;
    void this.demander(nom, v).then(() => { this.actif = false; this.suite(); });
  }
  /** Mémoire occupée, en octets (pour la page d'essai). */
  get poids(): number { let n = 0; for (const b of this.sons.values()) if (b) n += b.length * b.numberOfChannels * 4; return n; }
}

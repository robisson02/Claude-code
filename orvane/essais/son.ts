// Page d'essai du son (développement seulement).
import { fabriquer } from '../src/audio/banque';
import { rendreLit } from '../src/audio/ambiances';
import { rendrePiece } from '../src/audio/nappes';
import { NIVEAUX } from '../src/audio/finition';
import { NOMS_EFFETS, ficheEffet, type NomAmbiance, type NomEffet, type NomMusique } from '../src/audio/manifeste';
import { RECETTES } from '../src/audio/recettes';

const enBase64 = (x: Float32Array): string => { const o = new Uint8Array(x.buffer, x.byteOffset, x.byteLength); let s = ''; for (let i = 0; i < o.length; i += 0x8000) s += String.fromCharCode(...o.subarray(i, i + 0x8000)); return btoa(s); };
Object.assign(window, {
  effets: NOMS_EFFETS.map(nom => ({ nom, variantes: ficheEffet(nom)?.variantes ?? 1, niveau: ficheEffet(nom)?.niveau ?? 'normal', famille: ficheEffet(nom)?.famille })),
  async rendreEffet(nom: NomEffet, v = 0, sr = 48000) {
    const t = performance.now(), b = await fabriquer(nom, RECETTES[nom], v, sr, NIVEAUX[ficheEffet(nom)?.niveau ?? 'normal']);
    return b && { ms: performance.now() - t, sr, canaux: Array.from({ length: b.numberOfChannels }, (_, i) => enBase64(b.getChannelData(i))) };
  },
  async rendreNappe(nom: NomMusique) {
    const t = performance.now(), b = await rendrePiece(nom);
    return b && { ms: performance.now() - t, sr: b.sampleRate, canaux: Array.from({ length: b.numberOfChannels }, (_, i) => enBase64(b.getChannelData(i))) };
  },
  async rendreLit(cle: string) {
    const [nom, nuit] = cle.split('#'), t = performance.now(), b = await rendreLit(nom as NomAmbiance, nuit !== undefined);
    return b && { ms: performance.now() - t, sr: b.sampleRate, canaux: Array.from({ length: b.numberOfChannels }, (_, i) => enBase64(b.getChannelData(i))) };
  },
  pret: true
});

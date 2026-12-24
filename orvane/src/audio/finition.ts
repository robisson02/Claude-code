// La finition : chaque bruitage rendu est coupé au plus juste, fondu aux deux bouts (jamais de clic), amené au même niveau à
// l'oreille que les autres et ses crêtes sont arrondies. Calcul pur sur des échantillons : testé sans navigateur. Les fonctions
// génératrices rendent la main en route (voir souffle.ts).
import { PAQUET, dUneTraite, paquets } from './souffle';

/** Force voulue, en décibels (mesure « rapide » d'un sonomètre, voir force()). */
export const NIVEAUX = { discret: -24, normal: -18.5, fort: -15.5 } as const;
/** Aucun échantillon ne dépasse cette valeur. */
export const CRETE = 0.88;
const COUDE = 0.6;

// Trois calculs tout bêtes sur un long signal, en rendant la main.
/** La plus grande valeur, sans signe. */
export function* creteDe(canaux: readonly Float32Array[]): Generator<void, number> {
  let m = 0;
  for (const x of canaux) for (const [de, fin] of paquets(0, x.length, 2 * PAQUET)) { for (let i = de; i < fin; i++) { const v = Math.abs(x[i]!); if (v > m) m = v; } yield; }
  return m;
}
/** La somme des carrés. */
export function* carresDe(x: Float32Array): Generator<void, number> {
  let e = 0;
  for (const [de, fin] of paquets(0, x.length, 2 * PAQUET)) { for (let i = de; i < fin; i++) e += x[i]! * x[i]!; yield; }
  return e;
}
/** Multiplie sur place. */
export function* doser(x: Float32Array, k: number): Generator<void, void> { for (const [de, fin] of paquets(0, x.length, 2 * PAQUET)) { for (let i = de; i < fin; i++) x[i]! *= k; yield; } }
export const crete = (canaux: readonly Float32Array[]): number => dUneTraite(creteDe(canaux));

/** Énergie, échantillon par échantillon, de ce qu'entend un joueur au bout d'un petit haut-parleur : les graves s'effacent (passe-haut
 *  à 190 Hz), la présence ressort (+4 dB au-dessus de 1 500 Hz). Moyenne des canaux. */
function* energie(canaux: readonly Float32Array[], sr: number): Generator<void, Float32Array> {
  let w = (2 * Math.PI * 190) / sr, c = Math.cos(w), al = Math.sin(w) / Math.SQRT2, a0 = 1 + al;
  const b = (1 + c) / 2 / a0, p1 = (-2 * c) / a0, p2 = (1 - al) / a0, A = 10 ** (4 / 40), r = 2 * Math.sqrt(A);
  w = (2 * Math.PI * 1500) / sr; c = Math.cos(w); al = Math.sin(w) / Math.SQRT2; a0 = A + 1 - (A - 1) * c + r * al;
  const h0 = (A * (A + 1 + (A - 1) * c + r * al)) / a0, h1 = (-2 * A * (A - 1 + (A + 1) * c)) / a0, h2 = (A * (A + 1 + (A - 1) * c - r * al)) / a0, q1 = (2 * (A - 1 - (A + 1) * c)) / a0, q2 = (A + 1 - (A - 1) * c - r * al) / a0;
  const e = new Float32Array(canaux[0]?.length ?? 0), part = 1 / canaux.length;
  for (const x of canaux) {
    let u1 = 0, u2 = 0, v1 = 0, v2 = 0;
    for (const [de, fin] of paquets(0, e.length)) {
      for (let i = de; i < fin; i++) {
        const y = b * x[i]! + u1; u1 = -2 * b * x[i]! - p1 * y + u2; u2 = b * x[i]! - p2 * y;
        const z = h0 * y + v1; v1 = h1 * y - q1 * z + v2; v2 = h2 * y - q2 * z;
        e[i]! += z * z * part;
      }
      yield;
    }
  }
  return e;
}
/** Force à l'oreille : maximum de l'énergie pondérée, moyennée sur 125 ms comme un sonomètre en position « rapide ». En dB. */
export function* forceDe(canaux: readonly Float32Array[], sr: number): Generator<void, number> {
  const x = yield* energie(canaux, sr), k = 1 / (0.125 * sr);
  let e = 0, max = 0;
  for (const [de, fin] of paquets(0, x.length, 2 * PAQUET)) { for (let i = de; i < fin; i++) { e += (x[i]! - e) * k; if (e > max) max = e; } yield; }
  return max > 0 ? 10 * Math.log10(max) : -120;
}
export const force = (canaux: readonly Float32Array[], sr: number): number => dUneTraite(forceDe(canaux, sr));
/** Niveau moyen à l'oreille, en dB : pour les fonds, qui durent. */
export function* moyenneDe(canaux: readonly Float32Array[], sr: number): Generator<void, number> {
  let e = 0;
  const x = yield* energie(canaux, sr);
  for (const [de, fin] of paquets(0, x.length, 2 * PAQUET)) { for (let i = de; i < fin; i++) e += x[i]!; yield; }
  return e > 0 ? 10 * Math.log10(e / x.length) : -120;
}

/** Les bords utiles du son : tout ce qui dépasse le silence, avec un peu d'air. */
function bords(canaux: readonly Float32Array[], sr: number, max: number): [number, number] {
  const n = canaux[0]!.length;
  let debut = n, fin = 0;
  for (const x of canaux) {
    let i = 0, j = n - 1;
    while (i < n && Math.abs(x[i]!) < max * 0.004) i++;
    while (j > i && Math.abs(x[j]!) < max * 0.0018) j--;
    debut = Math.min(debut, i); fin = Math.max(fin, j);
  }
  return [Math.max(0, debut - Math.round(sr * 0.001)), Math.min(n, fin + Math.round(sr * 0.012))];
}

/** Coupe, fond et met à niveau. `cible` : force voulue, en dB. Renvoie de nouveaux canaux (vides si le son est muet). */
export function* finition(canaux: readonly Float32Array[], sr: number, cible: number): Generator<void, Float32Array<ArrayBuffer>[]> {
  const max = yield* creteDe(canaux);
  if (!(max > 1e-5)) return [];
  const [debut, fin] = bords(canaux, sr, max), sorties = canaux.map(x => x.slice(debut, fin) as Float32Array<ArrayBuffer>), n = fin - debut;
  const montee = Math.min(Math.round(sr * 0.001), n >> 2), descente = Math.min(Math.round(sr * 0.3), Math.round(n * 0.35));
  for (const x of sorties) {
    for (let i = 0; i < montee; i++) x[i]! *= 0.5 - 0.5 * Math.cos((Math.PI * i) / montee);
    for (let i = 0; i < descente; i++) x[n - 1 - i]! *= 0.5 - 0.5 * Math.cos((Math.PI * i) / descente);
  }
  yield;
  let gain = 10 ** ((cible - (yield* forceDe(sorties, sr))) / 20);
  if (max * gain <= COUDE) return yield* arrondir(sorties, gain);
  // Arrondir une crête enlève un peu de force : deux passages suffisent.
  for (let tour = 0; tour < 2; tour++) {
    const essai = yield* arrondir(sorties, gain), ecart = cible - (yield* forceDe(essai, sr));
    if (Math.abs(ecart) < 0.3) return essai;
    gain *= 10 ** (Math.min(4, ecart) / 20);
  }
  return yield* arrondir(sorties, gain);
}
export const finir = (canaux: readonly Float32Array[], sr: number, cible: number): Float32Array<ArrayBuffer>[] => dUneTraite(finition(canaux, sr, cible));
/** Volume, puis arrondi au-dessus du coude : jamais plus que CRETE, sans arête. */
function* arrondir(canaux: readonly Float32Array[], gain: number): Generator<void, Float32Array<ArrayBuffer>[]> {
  const h = CRETE - COUDE, sorties: Float32Array<ArrayBuffer>[] = [];
  for (const x of canaux) {
    const y = new Float32Array(x.length);
    for (const [de, fin] of paquets(0, x.length)) {
      for (let i = de; i < fin; i++) { const v = x[i]! * gain, a = Math.abs(v); y[i] = a <= COUDE ? v : Math.sign(v) * (COUDE + h * Math.tanh((a - COUDE) / h)); }
      yield;
    }
    sorties.push(y);
  }
  return sorties;
}

// La finition : chaque bruitage rendu est coupé au plus juste, fondu aux deux bouts (jamais de clic), amené au même niveau à
// l'oreille que les autres et ses crêtes sont arrondies. Calcul pur sur des échantillons : testé sans navigateur.

/** Force voulue, en décibels (mesure « rapide » d'un sonomètre, voir force()). */
export const NIVEAUX = { discret: -24, normal: -18.5, fort: -15.5 } as const;
/** Aucun échantillon ne dépasse cette valeur. */
export const CRETE = 0.88;
const COUDE = 0.6;

/** Filtre du second ordre appliqué sur place à une copie. */
function filtrer(x: Float32Array, b0: number, b1: number, b2: number, a1: number, a2: number): Float32Array {
  const y = new Float32Array(x.length);
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < x.length; i++) {
    const v = x[i]!, s = b0 * v + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
    x2 = x1; x1 = v; y2 = y1; y1 = s; y[i] = s;
  }
  return y;
}
/** Ce qu'entend un joueur au bout d'un petit haut-parleur : les graves s'effacent, la présence ressort. */
function oreille(x: Float32Array, sr: number): Float32Array {
  // Passe-haut à 190 Hz…
  let w = (2 * Math.PI * 190) / sr, c = Math.cos(w), al = Math.sin(w) / Math.SQRT2, a0 = 1 + al;
  const y = filtrer(x, (1 + c) / 2 / a0, -(1 + c) / a0, (1 + c) / 2 / a0, (-2 * c) / a0, (1 - al) / a0);
  // … puis +4 dB au-dessus de 1 500 Hz.
  const A = 10 ** (4 / 40), r = 2 * Math.sqrt(A);
  w = (2 * Math.PI * 1500) / sr; c = Math.cos(w); al = Math.sin(w) / Math.SQRT2; a0 = A + 1 - (A - 1) * c + r * al;
  return filtrer(y, (A * (A + 1 + (A - 1) * c + r * al)) / a0, (-2 * A * (A - 1 + (A + 1) * c)) / a0, (A * (A + 1 + (A - 1) * c - r * al)) / a0,
    (2 * (A - 1 - (A + 1) * c)) / a0, (A + 1 - (A - 1) * c - r * al) / a0);
}
/** Force à l'oreille : maximum de l'énergie pondérée, moyennée sur 125 ms comme un sonomètre en position « rapide ». En dB. */
export function force(canaux: readonly Float32Array[], sr: number): number {
  const ys = canaux.map(x => oreille(x, sr)), k = 1 / (0.125 * sr), n = ys[0]?.length ?? 0;
  let e = 0, max = 0;
  for (let i = 0; i < n; i++) {
    let s = 0;
    for (const y of ys) s += y[i]! * y[i]!;
    e += (s / ys.length - e) * k;
    if (e > max) max = e;
  }
  return max > 0 ? 10 * Math.log10(max) : -120;
}
/** Niveau moyen à l'oreille, en dB : pour les fonds, qui durent. */
export function moyenne(canaux: readonly Float32Array[], sr: number): number {
  let e = 0, n = 0;
  for (const x of canaux) { const y = oreille(x, sr); for (let i = 0; i < y.length; i++) e += y[i]! * y[i]!; n += y.length; }
  return e > 0 ? 10 * Math.log10(e / n) : -120;
}
export function crete(canaux: readonly Float32Array[]): number {
  let m = 0;
  for (const x of canaux) for (let i = 0; i < x.length; i++) { const v = Math.abs(x[i]!); if (v > m) m = v; }
  return m;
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
export function finir(canaux: readonly Float32Array[], sr: number, cible: number): Float32Array<ArrayBuffer>[] {
  const max = crete(canaux);
  if (!(max > 1e-5)) return [];
  const [debut, fin] = bords(canaux, sr, max), sorties = canaux.map(x => x.slice(debut, fin) as Float32Array<ArrayBuffer>), n = fin - debut;
  const montee = Math.min(Math.round(sr * 0.001), n >> 2), descente = Math.min(Math.round(sr * 0.3), Math.round(n * 0.35));
  for (const x of sorties) {
    for (let i = 0; i < montee; i++) x[i]! *= 0.5 - 0.5 * Math.cos((Math.PI * i) / montee);
    for (let i = 0; i < descente; i++) x[n - 1 - i]! *= 0.5 - 0.5 * Math.cos((Math.PI * i) / descente);
  }
  // Arrondir une crête enlève un peu de force : deux passages suffisent.
  let gain = 10 ** ((cible - force(sorties, sr)) / 20);
  for (let tour = 0; tour < 2; tour++) {
    const essai = sorties.map(x => arrondir(x, gain)), ecart = cible - force(essai, sr);
    if (Math.abs(ecart) < 0.3) return essai;
    gain *= 10 ** (Math.min(4, ecart) / 20);
  }
  return sorties.map(x => arrondir(x, gain));
}
/** Volume, puis arrondi au-dessus du coude : jamais plus que CRETE, sans arête. */
function arrondir(x: Float32Array, gain: number): Float32Array<ArrayBuffer> {
  const y = new Float32Array(x.length), h = CRETE - COUDE;
  for (let i = 0; i < x.length; i++) {
    const v = x[i]! * gain, a = Math.abs(v);
    y[i] = a <= COUDE ? v : Math.sign(v) * (COUDE + h * Math.tanh((a - COUDE) / h));
  }
  return y;
}

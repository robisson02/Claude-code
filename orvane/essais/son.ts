// Page d'essai du son (développement seulement) : tous les bruitages en boutons, les musiques, les fonds, et de quoi contrôler
// sans oreille (mesures et spectrogrammes). tests/audio/controle.mjs s'en sert aussi.
import { son } from '../src/audio';
import { Ambiances, TOUCHES, rendreLit, type Moment } from '../src/audio/ambiances';
import { canauxDe, fabriquer, fabriquerEffet, rendre } from '../src/audio/banque';
import { NIVEAUX, crete, force } from '../src/audio/finition';
import { AMBIANCES, EFFETS, MUSIQUES, NOMS_EFFETS, ficheEffet, versionsDe, type NomAmbiance, type NomEffet, type NomMusique } from '../src/audio/manifeste';
import { Musique } from '../src/audio/musique';
import { rendrePiece } from '../src/audio/nappes';
import { Regie, VOIX_MAX, brancherSortie } from '../src/audio/regie';

// --- Mesurer --------------------------------------------------------------------------------------------------------------

/** Transformée de Fourier rapide, sur place (taille : une puissance de deux). */
function fourier(re: Float64Array, im: Float64Array): void {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) { let b = n >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { [re[i], re[j]] = [re[j]!, re[i]!]; [im[i], im[j]] = [im[j]!, im[i]!]; } }
  for (let l = 2; l <= n; l <<= 1) for (let i = 0; i < n; i += l) for (let k = 0; k < l / 2; k++) {
    const w = (-2 * Math.PI * k) / l, a = i + k, b = a + l / 2, x = re[b]! * Math.cos(w) - im[b]! * Math.sin(w), y = re[b]! * Math.sin(w) + im[b]! * Math.cos(w);
    re[b] = re[a]! - x; im[b] = im[a]! - y; re[a]! += x; im[a]! += y;
  }
}
const N = 1024;
/** Puissance par fréquence d'une tranche de son. */
function tranche(x: Float32Array, de: number): Float64Array {
  const re = new Float64Array(N), im = new Float64Array(N);
  for (let i = 0; i < N; i++) re[i] = (x[de + i] ?? 0) * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N));
  fourier(re, im);
  return Float64Array.from({ length: N / 2 }, (_, i) => re[i]! ** 2 + im[i]! ** 2);
}
export interface Mesure { nom: string; duree: number; crete: number; debut: number; fin: number; force: number; centre: number; fautes: string[] }
const mono = (b: AudioBuffer): Float32Array => { const c = canauxDe(b); return c.length < 2 ? c[0]! : c[0]!.map((v, i) => (v + c[1]![i]!) / 2); };
/** Les bornes demandées : durée, crête, bords sans clic, niveau égal. */
function mesurer(nom: string, b: AudioBuffer, cible: number): Mesure {
  const c = canauxDe(b), x = mono(b), sr = b.sampleRate, bord = (i: number): number => Math.max(...c.map(y => Math.abs(y[i]!)));
  let s = 0, t = 0;
  for (let de = 0; de < x.length; de += N / 2) tranche(x, de).forEach((p, i) => { s += p * i; t += p; });
  const m: Mesure = { nom, duree: b.duration, crete: crete(c), debut: bord(0), fin: bord(b.length - 1), force: force(c, sr), centre: ((s / t) * sr) / N, fautes: [] };
  if (m.duree < 0.05 || m.duree > 2.5) m.fautes.push('durée');
  if (m.crete >= 0.9) m.fautes.push('crête');
  if (m.crete < 0.03) m.fautes.push('muet');
  if (m.debut > 0.002 || m.fin > 0.002) m.fautes.push('clic');
  if (Math.abs(m.force - cible) > 1) m.fautes.push('niveau');
  return m;
}

const PALETTE = [[13, 20, 28], [40, 30, 80], [130, 40, 90], [215, 90, 50], [250, 180, 60], [255, 250, 220]] as const;
/** Le spectrogramme (60 Hz à 16 kHz, en octaves) et l'onde dessous. `echelle` : secondes sur toute la largeur. */
function dessiner(g: CanvasRenderingContext2D, b: AudioBuffer, X: number, Y: number, L: number, H: number, echelle: number): void {
  const x = mono(b), sr = b.sampleRate, image = g.createImageData(L, H), haut = Math.min(16000, sr / 2.1), onde = 14;
  for (let u = 0; u < L; u++) {
    const p = tranche(x, Math.floor((u / L) * echelle * sr) - N / 2);
    for (let v = 0; v < H; v++) {
      const f = 60 * (haut / 60) ** (1 - v / H), i = (f * N) / sr, j = Math.floor(i), e = p[j]! + ((p[j + 1] ?? 0) - p[j]!) * (i - j);
      const k = Math.max(0, Math.min(4.999, ((10 * Math.log10(e + 1e-12) + 38) / 72) * 5)), a = Math.floor(k), o = (v * L + u) * 4;
      for (let c = 0; c < 3; c++) image.data[o + c] = PALETTE[a]![c]! + (PALETTE[a + 1]![c]! - PALETTE[a]![c]!) * (k - a);
      image.data[o + 3] = 255;
    }
  }
  g.putImageData(image, X, Y); g.fillStyle = '#E8C878';
  for (let u = 0; u < L; u++) {
    const de = Math.floor((u / L) * echelle * sr), a = Math.max(de + 1, Math.floor(((u + 1) / L) * echelle * sr));
    let min = 0, max = 0; for (let i = de; i < a && i < x.length; i++) { min = Math.min(min, x[i]!); max = Math.max(max, x[i]!); }
    g.fillRect(X + u, Y + H + onde - max * onde, 1, Math.max(1, (max - min) * onde));
  }
}
const cibleDe = (nom: NomEffet): number => NIVEAUX[ficheEffet(nom)?.niveau ?? 'normal'];
const effet = (nom: NomEffet, v = 0, sr = 48000): Promise<AudioBuffer | null> => fabriquerEffet(nom, v, sr, () => true);
/** Rend et mesure tous les bruitages, et les dessine sur une seule planche. */
async function toutMesurer(toile: HTMLCanvasElement): Promise<Mesure[]> {
  const liste = NOMS_EFFETS.flatMap(nom => Array.from({ length: versionsDe(ficheEffet(nom)) }, (_, v) => ({ nom, v }))), colonnes = 8, L = 190, H = 84, mesures: Mesure[] = [];
  toile.width = colonnes * (L + 8) + 8; toile.height = Math.ceil(liste.length / colonnes) * (H + 50) + 8;
  const g = toile.getContext('2d')!;
  g.fillStyle = '#0D2D2A'; g.fillRect(0, 0, toile.width, toile.height); g.font = '12px system-ui, sans-serif';
  for (const [i, { nom, v }] of liste.entries()) {
    const b = await effet(nom, v), X = 8 + (i % colonnes) * (L + 8), Y = 8 + Math.floor(i / colonnes) * (H + 50), titre = v ? `${nom} ${v + 1}` : nom;
    if (!b) { mesures.push({ nom: titre, duree: 0, crete: 0, debut: 0, fin: 0, force: -120, centre: 0, fautes: ['muet'] }); continue; }
    const m = mesurer(titre, b, cibleDe(nom));
    mesures.push(m); g.fillStyle = m.fautes.length ? '#FF9C7A' : '#FFF6DE'; g.fillText(`${titre}  ${b.duration.toFixed(2)} s`, X, Y + 11);
    dessiner(g, b, X, Y + 16, L, H, Math.max(0.3, b.duration));
  }
  return mesures;
}

/** Les petites touches des fonds : mesurées, puis rendues `tours` fois, quatre ensemble : un rendu ne doit rien au hasard. */
async function mesurerTouches(tours: number): Promise<Mesure[]> {
  const liste = Object.entries(TOUCHES).flatMap(([fond, x]) => x.liste.flatMap((t, i) => Array.from({ length: t.variantes ?? 1 }, (_, v) => ({ t, v, graine: `${fond} ${i}#${v}`, m: null as Mesure | null, somme: NaN }))));
  for (const x of liste) {
    const b = await fabriquer(x.graine, x.t, x.v, 48000, x.t.force, () => true);
    if (!b) continue;
    x.m = mesurer(x.graine, b, x.t.force);
    // Lointaines par nature : un peu plus longues et bien plus douces qu'un bruitage.
    x.m.fautes = x.m.fautes.filter(f => !(f === 'muet' && x.m!.crete > 0.02) && !(f === 'durée' && x.m!.duree < 3.5));
  }
  for (let tour = 0; tour < tours; tour++) for (let i = 0; i < liste.length; i += 4) await Promise.all(liste.slice(i, i + 4).map(async x => {
    const b = await rendre(x.graine, x.t, x.v, 48000, () => true), somme = b ? canauxDe(b)[0]!.reduce((s, v) => s + Math.abs(v), 0) : 0;
    if (Number.isNaN(x.somme)) x.somme = somme; else if (Math.abs(somme - x.somme) > 1e-4 * x.somme && !x.m?.fautes.includes('change d’un rendu à l’autre')) x.m?.fautes.push('change d’un rendu à l’autre');
  }));
  return liste.map(x => x.m ?? { nom: x.graine, duree: 0, crete: 0, debut: 0, fin: 0, force: -120, centre: 0, fautes: ['muet'] });
}

// --- La page --------------------------------------------------------------------------------------------------------------

const page = document.getElementById('essai')!;
function el<K extends keyof HTMLElementTagNameMap>(quoi: K, texte = '', dans: Element = page, classe = ''): HTMLElementTagNameMap[K] { const e = document.createElement(quoi); e.textContent = texte; if (classe) e.className = classe; dans.append(e); return e; }
function bouton(dans: Element, titre: string, texte: string, f: () => void): HTMLButtonElement { const b = el('button', '', dans); el('b', titre, b); if (texte) el('small', texte, b); b.addEventListener('click', f); return b; }
/** Une rangée où un seul bouton est enfoncé. */
function choix<T extends string>(liste: readonly (readonly [T | null, string])[], f: (v: T | null) => void, enfonce: T | null): void {
  const r = el('div', '', page, 'rang'), tous = liste.map(([v, texte]) => { const b = bouton(r, v ?? 'Aucun', texte, () => { f(v); tous.forEach(x => { x.ariaPressed = String(x === b); }); }); b.ariaPressed = String(v === enfonce); return b; });
}
const reglages = { musique: 0.6, sons: 0.8, volume: 1, hauteur: 0, pan: 0, delai: 0 };
function curseur(nom: keyof typeof reglages, titre: string, min: number, max: number, pas: number, f?: () => void): void {
  const l = el('label'); el('span', titre, l); const c = el('input', '', l), o = el('output', String(reglages[nom]), l);
  Object.assign(c, { type: 'range', min: String(min), max: String(max), step: String(pas), value: String(reglages[nom]), name: nom });
  c.addEventListener('input', () => { reglages[nom] = Number(c.value); o.textContent = c.value; f?.(); });
}

el('h1', 'Essai du son'); const etat = el('div'); etat.id = 'etat';
setInterval(() => { const e = son.etat(); etat.textContent = `Contexte : ${e.contexte} · voix : ${e.voix.length}/${VOIX_MAX} · musique : ${e.musique} · fond : ${e.ambiance ?? 'aucun'} · bruitages en mémoire : ${(e.memoire / 1e6).toFixed(1)} Mo`; }, 200);
const volumes = (): void => { son.volumes(reglages.musique, reglages.sons); };
curseur('musique', 'Volume musique', 0, 1, 0.05, volumes); curseur('sons', 'Volume sons', 0, 1, 0.05, volumes);
curseur('volume', 'Volume du bruitage', 0, 1.5, 0.05); curseur('hauteur', 'Hauteur (demi-tons)', -12, 12, 1); curseur('pan', 'Gauche, droite', -1, 1, 0.1); curseur('delai', 'Délai (ms)', 0, 1000, 50);
el('h2', 'Dernier bruitage'); const dernier = el('p', 'Touchez un bruitage.'), toile = el('canvas'); toile.width = 640; toile.height = 200;
async function jouer(nom: NomEffet): Promise<void> {
  son.jouer(nom, { volume: reglages.volume, hauteur: reglages.hauteur, pan: reglages.pan, delai: reglages.delai });
  const b = await effet(nom), g = toile.getContext('2d')!; if (!b) return;
  const m = mesurer(nom, b, cibleDe(nom));
  dernier.textContent = `${nom} : ${m.duree.toFixed(2)} s, crête ${m.crete.toFixed(2)}, force ${m.force.toFixed(1)} dB, centre ${Math.round(m.centre)} Hz${m.fautes.length ? `, à revoir : ${m.fautes.join(', ')}` : ''}`;
  g.fillStyle = '#0D141C'; g.fillRect(0, 0, toile.width, toile.height); dessiner(g, b, 0, 0, 640, 168, Math.max(0.3, b.duration));
}
el('h2', 'Musiques'); choix<NomMusique>([[null, 'silence'], ...Object.entries(MUSIQUES).map(([id, f]) => [id as NomMusique, f.texte] as const)], id => { son.musique(id); }, null);
el('h2', 'Fonds naturels'); choix<NomAmbiance>([[null, 'celui de la nappe'], ...Object.entries(AMBIANCES).map(([id, f]) => [id as NomAmbiance, f.texte] as const)], nom => { son.ambiance(nom); }, null);
el('h2', 'Heure'); choix<Moment>([['aube', ''], ['jour', ''], ['soir', ''], ['nuit', '']], m => { if (m) son.moment(m); }, 'jour');
for (const famille of [...new Set(Object.values(EFFETS).map(f => f.famille))]) {
  el('h2', famille[0]!.toUpperCase() + famille.slice(1)); const g = el('div', '', page, 'grille');
  for (const nom of NOMS_EFFETS) if (EFFETS[nom].famille === famille) bouton(g, nom, EFFETS[nom].texte, () => { void jouer(nom); }).dataset.effet = nom;
}
el('h2', 'Contrôle'); const rang = el('div', '', page, 'rang'), planche = el('canvas'), table = el('table');
bouton(rang, 'Rafale', 'Quarante bruitages d’un coup : jamais plus de douze voix.', () => { for (let i = 0; i < 40; i++) son.jouer(NOMS_EFFETS[Math.floor(Math.random() * NOMS_EFFETS.length)]!, { pan: Math.random() * 2 - 1 }); });
bouton(rang, 'Tout mesurer', 'Rend tous les bruitages, les mesure et les dessine.', () => { void toutMesurer(planche).then(montrer); });
function montrer(mesures: readonly Mesure[]): void {
  table.replaceChildren(); const t = el('tr', '', table); for (const c of ['Bruitage', 'Durée', 'Crête', 'Début', 'Fin', 'Force', 'Centre', '']) el('th', c, t);
  for (const m of mesures) { const l = el('tr', '', table, m.fautes.length ? 'faute' : ''); for (const c of [m.nom, m.duree.toFixed(2), m.crete.toFixed(2), m.debut.toFixed(4), m.fin.toFixed(4), m.force.toFixed(1), String(Math.round(m.centre)), m.fautes.join(', ')]) el('td', c, l); }
}
volumes(); son.debloquer();

// --- Pour les contrôles automatiques ----------------------------------------------------------------------------------------

const enBase64 = (x: Float32Array): string => { const o = new Uint8Array(x.buffer, x.byteOffset, x.byteLength); let s = ''; for (let i = 0; i < o.length; i += 0x8000) s += String.fromCharCode(...o.subarray(i, i + 0x8000)); return btoa(s); };
const chronometrer = async (f: () => Promise<AudioBuffer | null>) => { const t = performance.now(), b = await f(); return b && { ms: performance.now() - t, sr: b.sampleRate, canaux: canauxDe(b).map(enBase64) }; };
Object.assign(window, {
  son, Regie, Musique, Ambiances, brancherSortie, planche, VOIX_MAX,
  effets: NOMS_EFFETS.map(nom => ({ nom, variantes: versionsDe(ficheEffet(nom)), niveau: ficheEffet(nom)?.niveau ?? 'normal', famille: ficheEffet(nom)?.famille })),
  musiques: Object.keys(MUSIQUES), fonds: [...Object.keys(AMBIANCES), 'foret#nuit', 'marche#nuit'],
  toutMesurer: async () => { const m = await toutMesurer(planche); montrer(m); return m; }, mesurerTouches,
  rendreEffet: (nom: NomEffet, v = 0, sr = 48000) => chronometrer(() => effet(nom, v, sr)),
  rendreNappe: (nom: NomMusique) => chronometrer(() => rendrePiece(nom)),
  rendreLit: (cle: string) => chronometrer(() => rendreLit(cle.split('#')[0] as NomAmbiance, cle.includes('#'))),
  pret: true
});

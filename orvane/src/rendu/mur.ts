// Les murs de l'Arrière-boutique : un papier peint au motif du pays, un lambris, et les portraits de ceux que l'on a battus. Et son tapis.
import type { BiomeDef } from '../types/contenu';
import { objetPeint, portraitPeint } from './icones';
import { type Couleur, couleur, luminance } from './recolore';

/** Tout se mesure à plat, sur le mur : une case y fait 39,2 unités de long, et n'en couvre que 32 à l'écran, en biais. */
export const MUR = { case: 39.2, haut: 134, lambris: 36, fuite: 32 / 39.2 } as const;
/** Une place au mur : `a` le long du mur depuis le coin, `h` depuis le sol (le milieu du cadre). `boss` : qui l'occupe ; sans lui, il n'y a qu'un clou. */
export interface Cadre { a: number; h: number; boss: string | null }
export const CADRE = { l: 33, h: 39 } as const;
/** Le côté gauche court vers le bas de l'écran à gauche, le droit à droite ; ils partent du même coin. */
export type Cote = 'gauche' | 'droite';
/** Les colonnes de portraits, depuis le coin. Entre elles : la porte à gauche, le four à droite, et la lanterne au bout. */
const COLONNES: Record<Cote, readonly number[]> = { gauche: [402, 250, 212, 174, 136, 98, 60, 22], droite: [22, 212, 250, 288, 326, 364, 402] };
/** Toutes les places, dans l'ordre où elles se remplissent : de la porte au coin, puis le long du mur de droite. */
export const PLACES: readonly (Pick<Cadre, 'a' | 'h'> & { cote: Cote })[] = (['gauche', 'droite'] as const).flatMap(cote => COLONNES[cote].flatMap(a => [106, 62].map(h => ({ cote, a, h }))));
/** Un point du mur, à l'écran, depuis le pied du coin. */
export const surLeMur = (cote: Cote, a: number, h: number): { x: number; y: number } => ({ x: (cote === 'droite' ? 1 : -1) * a * MUR.fuite, y: a * MUR.fuite / 2 - h });

/** Le motif de chaque pays : ce que l'on y mange. */
export const MOTIFS: Readonly<Record<string, string>> = {
  abyscuits: 'coquillage', astrelier: 'croissant', 'bayou-baisse': 'pince', 'causses-croutes': 'pain-rond', 'caves-de-roquefort-knox': 'champignon', 'cote-de-boeuf': 'corne', faubourguignons: 'oignon',
  'foret-noire': 'baies', 'friches-cassees': 'noix', 'gorges-du-lardon': 'saucisson', 'grand-etal': 'epis', 'grand-fournil': 'braise', 'grande-savarine': 'miel-pot', 'hauts-de-cuisse': 'plume',
  'iles-flottantes': 'meringue', 'lac-tose': 'lait-bouteille', 'marais-chou': 'chou', 'massif-centrale': 'fromage-part', 'mont-saint-miche': 'baguette', 'monts-d-or': 'fromage-meule',
  'nationale-sept-epices': 'piment', patacombes: 'pomme-de-terre', 'pointe-de-brie': 'fromage-part', 'pres-sales': 'laine', purenees: 'glace', 'sables-d-olonne': 'biscuit', 'steppe-tartare': 'oeuf'
};
const melange = (a: Couleur, b: Couleur, t: number): Couleur => [0, 1, 2].map(i => Math.round(a[i]! + (b[i]! - a[i]!) * t)) as unknown as Couleur;
const css = (c: Couleur, a = 1): string => `rgb(${c[0]} ${c[1]} ${c[2]} / ${a})`;

const matieres = new Map<string, Promise<HTMLImageElement | null>>();
const matiere = (nom: string): Promise<HTMLImageElement | null> => {
  let p = matieres.get(nom);
  if (!p) matieres.set(nom, (p = new Promise(fini => { const i = new Image(); i.onload = () => fini(i); i.onerror = () => fini(null); i.src = `./ressources/ui/${nom}.webp`; })));
  return p;
};
const toile = (l: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] => { const c = document.createElement('canvas'); c.width = Math.ceil(l); c.height = Math.ceil(h); const g = c.getContext('2d')!; g.imageSmoothingQuality = 'high'; return [c, g]; };

/** Le motif au pochoir : une seule couleur, l'ombre portée du dessin. */
async function pochoir(forme: string, teinte: string): Promise<HTMLCanvasElement | null> {
  const i = await objetPeint(forme, ['#ffffff', '#ffffff']); if (!i) return null;
  const [c, g] = toile(i.width, i.height);
  g.drawImage(i, 0, 0); g.globalCompositeOperation = 'source-in'; g.fillStyle = teinte; g.fillRect(0, 0, c.width, c.height);
  // Les traits du dessin restent, en plus sombre : on reconnaît l'objet
  g.globalCompositeOperation = 'source-atop'; g.globalAlpha = 0.45; g.drawImage(i, 0, 0);
  return c;
}

/** Peint un mur à plat, `x` allant de gauche à droite de l'écran. */
async function aPlat(o: { pays: string; palette: BiomeDef['palette']; cote: Cote; long: number; cadres: readonly Cadre[]; finesse: number }): Promise<HTMLCanvasElement> {
  const { cote, long, finesse: f } = o, { haut, lambris } = MUR, [c, g] = toile(long * f, haut * f), base = couleur(o.palette.dominante), claire = luminance(base) > 0.62;
  // Le ton du mur : la couleur du pays, ni trop vive ni trop pâle, pour que les cadres se détachent
  const fond = claire ? melange(base, couleur(o.palette.ombre), 0.24) : melange(base, [232, 214, 180], 0.14), encre = claire ? melange(couleur(o.palette.appui), couleur(o.palette.ombre), 0.35) : melange(fond, couleur(o.palette.appui), 0.55);
  const [motif, lin, bois, portraits] = await Promise.all([pochoir(MOTIFS[o.pays] ?? 'epis', css(encre)), matiere('lin'), matiere('bois'), Promise.all(o.cadres.map(k => (k.boss ? portraitPeint(k.boss) : null)))]);
  const x = (a: number): number => (cote === 'droite' ? a : long - a);
  g.scale(f, f);
  // --- Le papier
  g.fillStyle = css(fond); g.fillRect(0, 0, long, haut);
  for (let a = 0; a < long; a += 28) { g.fillStyle = css(encre, 0.1); g.fillRect(x(a) - (cote === 'droite' ? 0 : 14), 0, 14, haut); }
  if (motif) for (let r = 0, y = 12; y < haut - lambris + 8; y += 21, r++) for (let a = r % 2 ? 7 : 21; a < long; a += 28) { const k = 14.5 / Math.max(motif.width, motif.height); g.globalAlpha = 0.62; g.drawImage(motif, x(a) - motif.width * k / 2, y - motif.height * k / 2, motif.width * k, motif.height * k); }
  g.globalAlpha = 1;
  if (lin) { g.save(); g.globalCompositeOperation = 'multiply'; g.globalAlpha = 0.4; for (let i = 0; i < long; i += 90) for (let j = 0; j < haut; j += 90) g.drawImage(lin, i, j, 90, 90); g.restore(); }
  // --- Le lambris : des planches debout, une plinthe, une main courante
  const y0 = haut - lambris;
  g.fillStyle = '#6B4423'; g.fillRect(0, y0, long, lambris);
  if (bois) { g.save(); g.beginPath(); g.rect(0, y0, long, lambris); g.clip(); g.translate(0, haut); g.rotate(-Math.PI / 2); for (let i = 0; i < lambris; i += 110) for (let j = 0; j < long; j += 110) g.drawImage(bois, i, j, 110, 110); g.restore(); }
  for (let a = 0; a < long; a += 13) { g.fillStyle = 'rgb(30 16 6 / .5)'; g.fillRect(x(a) - 0.5, y0, 1, lambris); g.fillStyle = 'rgb(255 222 170 / .16)'; g.fillRect(x(a) + 0.6, y0, 0.8, lambris); }
  for (const [y, e] of [[y0 - 2.5, 6], [haut - 6, 6], [0, 5]] as const) {
    const d = g.createLinearGradient(0, y, 0, y + e); d.addColorStop(0, '#B98350'); d.addColorStop(0.25, '#8E5C31'); d.addColorStop(1, '#4C2D14'); g.fillStyle = d; g.fillRect(0, y, long, e);
    g.fillStyle = 'rgb(20 10 4 / .38)'; g.fillRect(0, y + e, long, 1.6);
  }
  // --- Les cadres
  o.cadres.forEach((k, i) => encadrer(g, x(k.a), haut - k.h, portraits[i] ?? null, !k.boss));
  // --- La lumière : sombre dans le coin et sous le plafond ; un des deux murs tourne le dos au jour
  const coin = g.createLinearGradient(x(0), 0, x(70), 0); coin.addColorStop(0, 'rgb(12 8 20 / .5)'); coin.addColorStop(1, 'rgb(12 8 20 / 0)'); g.fillStyle = coin; g.fillRect(0, 0, long, haut);
  const plafond = g.createLinearGradient(0, 0, 0, 46); plafond.addColorStop(0, 'rgb(12 8 20 / .34)'); plafond.addColorStop(1, 'rgb(12 8 20 / 0)'); g.fillStyle = plafond; g.fillRect(0, 0, long, haut);
  if (cote === 'droite') { g.fillStyle = 'rgb(16 10 26 / .17)'; g.fillRect(0, 0, long, haut); }
  // --- Un poteau au bout, là où le mur s'arrête
  const p = g.createLinearGradient(x(long) - (cote === 'droite' ? 6 : 0), 0, x(long) + (cote === 'droite' ? 0 : 6), 0); p.addColorStop(0, '#9A6637'); p.addColorStop(1, '#4C2D14'); g.fillStyle = p; g.fillRect(cote === 'droite' ? long - 6 : 0, 0, 6, haut);
  return c;
}
function encadrer(g: CanvasRenderingContext2D, x: number, y: number, portrait: HTMLCanvasElement | null, vide: boolean): void {
  const { l, h } = CADRE, x0 = x - l / 2, y0 = y - h / 2, clou = (): void => { g.fillStyle = 'rgb(20 10 4 / .45)'; g.beginPath(); g.arc(x + 0.7, y0 - 4.2, 1.5, 0, 7); g.fill(); g.fillStyle = '#E3BE6C'; g.beginPath(); g.arc(x, y0 - 5, 1.3, 0, 7); g.fill(); };
  // Une place qui attend : un clou, et le papier resté plus clair
  if (vide) { g.fillStyle = 'rgb(255 248 226 / .13)'; g.fillRect(x0, y0, l, h); clou(); return; }
  g.save(); g.shadowColor = 'rgb(14 8 4 / .6)'; g.shadowBlur = 5; g.shadowOffsetX = 2; g.shadowOffsetY = 5;
  g.strokeStyle = 'rgb(70 44 18 / .9)'; g.lineWidth = 0.7; g.beginPath(); g.moveTo(x0 + 5, y0 + 1); g.lineTo(x, y0 - 5); g.lineTo(x0 + l - 5, y0 + 1); g.stroke();
  const or = g.createLinearGradient(x0, y0, x0 + l, y0 + h); or.addColorStop(0, '#F7DC93'); or.addColorStop(0.35, '#C48F3C'); or.addColorStop(0.6, '#EBC572'); or.addColorStop(1, '#7E521D'); g.fillStyle = or; g.fillRect(x0, y0, l, h); g.restore();
  clou();
  g.fillStyle = '#4A2C12'; g.fillRect(x0 + 3, y0 + 3, l - 6, h - 6);
  const nuit = g.createRadialGradient(x, y - 4, 2, x, y, h * 0.62); nuit.addColorStop(0, '#8C6E4C'); nuit.addColorStop(1, '#2B1C11'); g.fillStyle = nuit; g.fillRect(x0 + 3.8, y0 + 3.8, l - 7.6, h - 7.6);
  if (portrait) { g.save(); g.beginPath(); g.rect(x0 + 3.8, y0 + 3.8, l - 7.6, h - 7.6); g.clip(); const k = Math.min((l - 8) / portrait.width, (h - 9) / portrait.height); g.drawImage(portrait, x - portrait.width * k / 2, y0 + h - 4.4 - portrait.height * k, portrait.width * k, portrait.height * k); g.restore(); }
  // Un reflet de vitre
  g.fillStyle = 'rgb(255 255 255 / .1)'; g.beginPath(); g.moveTo(x0 + 4, y0 + 4); g.lineTo(x0 + l * 0.62, y0 + 4); g.lineTo(x0 + l * 0.22, y0 + h - 4); g.lineTo(x0 + 4, y0 + h - 4); g.fill();
}

/** Un petit carré de papier peint et de lambris, pour choisir. */
export async function echantillon(pays: string, palette: BiomeDef['palette'], c: HTMLCanvasElement): Promise<void> {
  const plat = await aPlat({ pays, palette, cote: 'droite', long: MUR.haut * c.width / c.height, cadres: [], finesse: c.height / MUR.haut });
  c.getContext('2d')!.drawImage(plat, 0, 0, c.width, c.height);
}

/** Côté d'une case du tapis, à plat. */
const MAILLE = 40;
/** Le tapis, couché sur le plancher : un tissage aux couleurs du pays, une frise, des franges. `long` et `large` en cases ; le haut de sa toile touche le coin haut de sa première case. */
export async function peindreTapis(o: { pays: string; palette: BiomeDef['palette']; long: number; large: number; finesse: number }): Promise<{ toile: HTMLCanvasElement; l: number; h: number }> {
  const { finesse: f } = o, L = o.long * MAILLE, H = o.large * MAILLE, l = (o.long + o.large) * 32, h = l / 2, [c, g] = toile(l * f, h * f), k = 32 / MAILLE * f;
  const ombre = couleur(o.palette.ombre), fond = melange(couleur(o.palette.accent), ombre, 0.22), bord = melange(couleur(o.palette.dominante), ombre, 0.35), clair = melange(couleur(o.palette.appui), [250, 238, 210], 0.55);
  const [motif, lin] = await Promise.all([pochoir(MOTIFS[o.pays] ?? 'epis', css(clair)), matiere('lin')]);
  // u court le long du mur de droite, v le long du mur de gauche
  g.setTransform(k, k / 2, -k, k / 2, o.large * 32 * f, 0);
  const cadre = (m: number, r: number): void => { g.beginPath(); g.roundRect(m + 9, m, L - 2 * m - 18, H - 2 * m, r); };
  // --- Les franges, aux deux petits bouts
  g.lineCap = 'round'; g.lineWidth = 1.5; g.strokeStyle = css(melange(clair, ombre, 0.12));
  for (let v = 12; v < H - 10; v += 4.2) for (const [u, s] of [[15, -1], [L - 15, 1]] as const) { g.beginPath(); g.moveTo(u, v); g.lineTo(u + s * (9 + (v * 7 % 3)), v + (v * 5 % 3) - 1); g.stroke(); }
  // --- Le tissage : une bordure, un galon, le fond, son semis et son médaillon
  g.save(); g.shadowColor = 'rgb(14 8 4 / .55)'; g.shadowBlur = 7 * f; g.shadowOffsetY = 2 * f; cadre(8, 7); g.fillStyle = css(bord); g.fill(); g.restore();
  g.save(); cadre(8, 7); g.clip();
  g.fillStyle = css(clair, 0.85); for (let u = 22; u < L - 16; u += 12) for (const v of [14.5, H - 14.5]) { g.beginPath(); g.moveTo(u, v - 3.4); g.lineTo(u + 3.6, v); g.lineTo(u, v + 3.4); g.lineTo(u - 3.6, v); g.fill(); }
  for (let v = 26; v < H - 20; v += 12) for (const u of [23.5, L - 23.5]) { g.beginPath(); g.moveTo(u, v - 3.6); g.lineTo(u + 3.4, v); g.lineTo(u, v + 3.6); g.lineTo(u - 3.4, v); g.fill(); }
  cadre(21, 4); g.fillStyle = css(clair); g.fill(); cadre(23.4, 3); g.fillStyle = css(fond); g.fill();
  g.save(); cadre(23.4, 3); g.clip();
  const poser = (u: number, v: number, t: number, a: number): void => { if (!motif) return; const q = t / Math.max(motif.width, motif.height); g.save(); g.globalAlpha = a; g.translate(u, v); g.rotate(-Math.PI / 4); g.drawImage(motif, -motif.width * q / 2, -motif.height * q / 2, motif.width * q, motif.height * q); g.restore(); };
  for (let v = 34, r = 0; v < H; v += 16, r++) for (let u = r % 2 ? 44 : 60; u < L - 30; u += 32) if (Math.hypot((u - L / 2) / 1.25, v - H / 2) > 40) poser(u, v, 11, 0.34);
  g.beginPath(); g.ellipse(L / 2, H / 2, 45, 36, 0, 0, 7); g.fillStyle = css(clair); g.fill(); g.beginPath(); g.ellipse(L / 2, H / 2, 42.4, 33.4, 0, 0, 7); g.fillStyle = css(bord); g.fill();
  poser(L / 2, H / 2, 46, 0.95); g.restore();
  // --- La trame, et l'usure du milieu où tout le monde passe
  if (lin) { g.globalCompositeOperation = 'multiply'; g.globalAlpha = 0.62; for (let u = 0; u < L; u += 70) for (let v = 0; v < H; v += 70) g.drawImage(lin, u, v, 70, 70); }
  g.globalCompositeOperation = 'source-over'; g.globalAlpha = 0.09; g.fillStyle = '#1A0F08'; for (let v = 0; v < H; v += 2.6) g.fillRect(0, v, L, 1);
  g.globalAlpha = 1; g.restore();
  return { toile: c, l, h };
}

/** Le mur en biais, prêt à être posé : son coin haut touche le coin de la pièce. `l`, `h` : sa taille en unités du monde. */
export async function peindreMur(o: { pays: string; palette: BiomeDef['palette']; cote: Cote; cases: number; cadres: readonly Cadre[]; finesse: number }): Promise<{ toile: HTMLCanvasElement; l: number; h: number }> {
  const long = o.cases * MUR.case, plat = await aPlat({ ...o, long }), l = long * MUR.fuite, h = MUR.haut + l / 2, [c, g] = toile(l * o.finesse, h * o.finesse), p = MUR.fuite / 2;
  if (o.cote === 'droite') g.setTransform(MUR.fuite, p, 0, 1, 0, 0); else g.setTransform(MUR.fuite, -p, 0, 1, 0, l / 2 * o.finesse);
  g.drawImage(plat, 0, 0);
  return { toile: c, l, h };
}

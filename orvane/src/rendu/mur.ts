// Les murs de l'Arrière-boutique : un papier peint au motif du pays, un lambris, et les portraits de ceux que l'on a battus.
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
/** Un point du mur, à l'écran, depuis le pied du coin. */
export const surLeMur = (cote: Cote, a: number, h: number): { x: number; y: number } => ({ x: (cote === 'droite' ? 1 : -1) * a * MUR.fuite, y: a * MUR.fuite / 2 - h });

/** Le motif de chaque pays : ce que l'on y mange. */
const MOTIFS: Record<string, string> = {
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

/** Le mur en biais, prêt à être posé : son coin haut touche le coin de la pièce. `l`, `h` : sa taille en unités du monde. */
export async function peindreMur(o: { pays: string; palette: BiomeDef['palette']; cote: Cote; cases: number; cadres: readonly Cadre[]; finesse: number }): Promise<{ toile: HTMLCanvasElement; l: number; h: number }> {
  const long = o.cases * MUR.case, plat = await aPlat({ ...o, long }), l = long * MUR.fuite, h = MUR.haut + l / 2, [c, g] = toile(l * o.finesse, h * o.finesse), p = MUR.fuite / 2;
  if (o.cote === 'droite') g.setTransform(MUR.fuite, p, 0, 1, 0, 0); else g.setTransform(MUR.fuite, -p, 0, 1, 0, l / 2 * o.finesse);
  g.drawImage(plat, 0, 0);
  return { toile: c, l, h };
}

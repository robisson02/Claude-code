// Les petits reliefs de la carte du monde, peints à la main : montagnes, bois, phares… `s` est la hauteur en pixels, (x, y) le pied.
import type { Alea } from '../../../types/commun';

export type Toile = CanvasRenderingContext2D;
export type Fond = string | CanvasPattern;
type Points = readonly (readonly [number, number])[];

export function chemin(g: Toile, l: Points, ferme = true): void {
  g.beginPath();
  l.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  if (ferme) g.closePath();
}
const TRAIT = 'rgb(58 30 12 / .82)';
function tracer(g: Toile, s: number): void { g.strokeStyle = TRAIT; g.lineWidth = Math.max(1, s * .034); g.lineJoin = g.lineCap = 'round'; g.stroke(); }
function ombre(g: Toile, x: number, y: number, l: number): void { g.fillStyle = 'rgb(40 20 4 / .3)'; g.beginPath(); g.ellipse(x + l * .1, y, l * .56, l * .15, 0, 0, 7); g.fill(); }
/** Remplit le chemin courant puis l'éclaire de la gauche vers la droite. */
function volume(g: Toile, fond: Fond, x: number, l: number, clair = .42, sombre = .42): void {
  g.fillStyle = fond; g.fill();
  const d = g.createLinearGradient(x - l / 2, 0, x + l / 2, 0);
  d.addColorStop(0, `rgb(255 246 214 / ${clair})`); d.addColorStop(.42, 'rgb(255 246 214 / 0)'); d.addColorStop(.58, 'rgb(48 22 4 / .06)'); d.addColorStop(1, `rgb(48 22 4 / ${sombre})`);
  g.fillStyle = d; g.fill();
}

/** Une montagne : la matière du pays, une arête, et une coiffe (neige, fromage fondu, crème). */
export function sommet(g: Toile, x: number, y: number, s: number, al: Alea, fond: Fond, coiffe?: string): void {
  const l = s * (1.05 + al.suivant() * .25), j = () => (al.suivant() - .5) * s * .07;
  const bord: Points = [[x - l / 2, y], [x - l * .3 + j(), y - s * .4 + j()], [x - l * .13 + j(), y - s * .74 + j()], [x, y - s], [x + l * .12 + j(), y - s * .76 + j()], [x + l * .29 + j(), y - s * .38 + j()], [x + l / 2, y]];
  ombre(g, x, y, l);
  chemin(g, bord); g.fillStyle = fond; g.fill();
  const c = g.createLinearGradient(x - l / 2, 0, x, 0); c.addColorStop(0, 'rgb(255 248 220 / .05)'); c.addColorStop(1, 'rgb(255 248 220 / .5)'); g.fillStyle = c; g.fill();
  const arete: Points = [[x, y - s], [x + l * .05, y - s * .7], [x - l * .03, y - s * .44], [x + l * .06, y - s * .2], [x - l * .02, y]];
  chemin(g, [...arete, ...bord.slice(4).reverse()]); g.fillStyle = 'rgb(52 24 6 / .44)'; g.fill();
  if (coiffe) {
    const bas = y - s * .58, dents: Points = [[x + l * .19, bas + s * .02], [x + l * .11, bas + s * .1], [x + l * .05, bas - s * .02], [x - l * .02, bas + s * .13], [x - l * .08, bas], [x - l * .14, bas + s * .09], [x - l * .2, bas + s * .01]];
    chemin(g, [bord[2]!, bord[3]!, bord[4]!, ...dents]); g.fillStyle = coiffe; g.fill();
    chemin(g, [[x, y - s], [x + l * .05, y - s * .7], [x + l * .02, bas + s * .06], dents[1]!, dents[0]!, bord[4]!]); g.fillStyle = 'rgb(70 50 80 / .24)'; g.fill();
  }
  chemin(g, bord, false); tracer(g, s);
}
export function colline(g: Toile, x: number, y: number, s: number, al: Alea, fond: Fond): void {
  const l = s * (2.1 + al.suivant() * .5), p = (al.suivant() - .5) * l * .2;
  ombre(g, x, y, l);
  g.beginPath(); g.moveTo(x - l / 2, y); g.bezierCurveTo(x - l * .34 + p, y - s * 1.32, x + l * .26 + p, y - s * 1.32, x + l / 2, y); g.quadraticCurveTo(x, y + s * .16, x - l / 2, y);
  volume(g, fond, x, l, .46, .4); tracer(g, s);
}
/** Une butte à flancs raides, faite de tranches : roche, pain rassis ou lard selon les couleurs. */
export function butte(g: Toile, x: number, y: number, s: number, al: Alea, fond: Fond, tranches: readonly string[]): void {
  const l = s * (1.25 + al.suivant() * .5), j = () => (al.suivant() - .5) * l * .05;
  const bord: Points = [[x - l / 2, y], [x - l * .43 + j(), y - s * .5], [x - l * .38, y - s * .88], [x - l * .28, y - s], [x + l * .26, y - s], [x + l * .37, y - s * .86], [x + l * .42 + j(), y - s * .46], [x + l / 2, y]];
  ombre(g, x, y, l);
  g.save(); chemin(g, bord); volume(g, fond, x, l, .3, .5); g.clip();
  tranches.forEach((c, k) => {
    const h = y - s * (.16 + (.66 * (k + .5)) / tranches.length), e = (s * .5) / tranches.length;
    g.beginPath(); g.moveTo(x - l * .6, h);
    for (let i = 1; i <= 6; i++) g.lineTo(x - l * .6 + (l * 1.2 * i) / 6, h + (al.suivant() - .5) * s * .09);
    g.strokeStyle = c; g.lineWidth = e; g.globalAlpha = .72; g.stroke(); g.globalAlpha = 1;
  });
  g.fillStyle = 'rgb(255 242 205 / .4)'; g.beginPath(); g.ellipse(x - l * .01, y - s * .95, l * .34, s * .07, 0, 0, 7); g.fill();
  g.fillStyle = 'rgb(48 20 4 / .28)'; g.fillRect(x + l * .12, y - s, l, s);
  g.restore(); chemin(g, bord); tracer(g, s);
}
export function dune(g: Toile, x: number, y: number, s: number, al: Alea, fond: Fond): void {
  const l = s * (2.6 + al.suivant()), c = x + l * (.02 + al.suivant() * .12);
  const crete = () => { g.beginPath(); g.moveTo(x - l / 2, y); g.bezierCurveTo(x - l * .25, y - s * .3, c - l * .12, y - s, c, y - s); g.bezierCurveTo(c + l * .06, y - s * .55, x + l * .34, y - s * .1, x + l / 2, y); };
  crete(); g.quadraticCurveTo(x, y + s * .12, x - l / 2, y); g.fillStyle = fond; g.fill(); g.fillStyle = 'rgb(255 244 205 / .34)'; g.fill();
  g.beginPath(); g.moveTo(c, y - s); g.bezierCurveTo(c - l * .1, y - s * .55, c + l * .06, y - s * .3, c - l * .06, y + s * .05); g.lineTo(x + l / 2, y); g.bezierCurveTo(x + l * .34, y - s * .1, c + l * .06, y - s * .55, c, y - s); g.fillStyle = 'rgb(110 58 14 / .42)'; g.fill();
  crete(); tracer(g, s * .9);
}
/** Un sapin de chocolat (crème et cerise en option) ou de farine. */
export function sapin(g: Toile, x: number, y: number, s: number, al: Alea, feuille: string, creme?: string, cerise?: string): void {
  const l = s * .62;
  ombre(g, x, y, l);
  g.fillStyle = '#4A2A16'; g.fillRect(x - s * .045, y - s * .16, s * .09, s * .18);
  for (let k = 0; k < 3; k++) {
    const b = y - s * (.1 + k * .25), h = s * .44, w = (l / 2) * (1 - k * .24), d = (al.suivant() - .5) * s * .03;
    g.beginPath(); g.moveTo(x + d, b - h); g.quadraticCurveTo(x - w * .3, b - h * .4, x - w, b); g.quadraticCurveTo(x - w * .5, b + s * .045, x - w * .33, b - s * .015); g.quadraticCurveTo(x, b + s * .07, x + w * .33, b - s * .015); g.quadraticCurveTo(x + w * .5, b + s * .045, x + w, b); g.quadraticCurveTo(x + w * .3, b - h * .4, x + d, b - h); g.closePath();
    volume(g, feuille, x, w * 2, .34, .5); tracer(g, s * .85);
    if (creme) { g.strokeStyle = creme; g.lineWidth = s * .05; g.beginPath(); g.moveTo(x - w * .8, b - s * .035); g.quadraticCurveTo(x - w * .45, b - s * .005, x - w * .2, b - s * .06); g.quadraticCurveTo(x + w * .1, b + s * .01, x + w * .5, b - s * .04); g.stroke(); }
  }
  if (cerise) { g.fillStyle = cerise; g.beginPath(); g.arc(x, y - s * .99, s * .075, 0, 7); g.fill(); tracer(g, s * .7); g.fillStyle = 'rgb(255 255 255 / .8)'; g.beginPath(); g.arc(x - s * .025, y - s * 1.015, s * .02, 0, 7); g.fill(); }
}
export function mouton(g: Toile, x: number, y: number, s: number, al: Alea): void {
  const sens = al.chance(.5) ? 1 : -1;
  ombre(g, x, y, s * 1.2);
  g.fillStyle = '#3A2A20'; for (const d of [-.3, -.12, .16, .32]) g.fillRect(x + d * s - s * .035, y - s * .3, s * .07, s * .3);
  g.beginPath(); for (const [dx, dy, r] of [[-.36, -.46, .24], [-.12, -.6, .27], [.16, -.6, .27], [.38, -.46, .23], [0, -.38, .32]] as const) { g.moveTo(x + dx * s + r * s, y + dy * s); g.arc(x + dx * s, y + dy * s, r * s, 0, 7); }
  g.fillStyle = '#FFFBF0'; g.fill(); g.fillStyle = 'rgb(120 90 60 / .22)'; g.beginPath(); g.ellipse(x + s * .08, y - s * .28, s * .42, s * .13, 0, 0, 7); g.fill();
  g.fillStyle = '#33241B'; g.beginPath(); g.ellipse(x + sens * s * .56, y - s * .58, s * .15, s * .2, sens * .4, 0, 7); g.fill();
}
export function phare(g: Toile, x: number, y: number, s: number): void {
  const b = s * .15, h = s * .1, tour: Points = [[x - b, y], [x - h, y - s * .76], [x + h, y - s * .76], [x + b, y]];
  const lueur = g.createRadialGradient(x, y - s * .88, 0, x, y - s * .88, s * .55); lueur.addColorStop(0, 'rgb(255 232 140 / .95)'); lueur.addColorStop(1, 'rgb(255 232 140 / 0)'); g.fillStyle = lueur; g.beginPath(); g.arc(x, y - s * .88, s * .55, 0, 7); g.fill();
  ombre(g, x, y, s * .5);
  chemin(g, tour); volume(g, '#FFF7E6', x, b * 2, .3, .36);
  for (let k = 0; k < 3; k++) { const t = .1 + k * .24, w = (u: number) => b + (h - b) * (u / .76), u = t + .11; chemin(g, [[x - w(t), y - s * t], [x - w(u), y - s * u], [x + w(u), y - s * u], [x + w(t), y - s * t]]); volume(g, '#C2372B', x, b * 2, .3, .4); }
  chemin(g, tour); tracer(g, s * .8);
  g.beginPath(); g.rect(x - h * 1.35, y - s * .79, h * 2.7, s * .04); g.fillStyle = '#5A3A22'; g.fill();
  g.beginPath(); g.rect(x - h * .75, y - s * .93, h * 1.5, s * .14); g.fillStyle = '#FFE27A'; g.fill(); tracer(g, s * .7);
  chemin(g, [[x - h * 1.1, y - s * .93], [x, y - s * 1.05], [x + h * 1.1, y - s * .93]]); g.fillStyle = '#8E2A2B'; g.fill(); tracer(g, s * .7);
}
/** La pyramide de conserves des Sablés-d'Olonne. */
export function conserves(g: Toile, x: number, y: number, s: number): void {
  const n = 5, h = s / n, l = h * .92;
  ombre(g, x, y, l * n);
  for (let r = 0; r < n; r++) for (let k = 0; k < n - r; k++) {
    const cx = x + (k - (n - r - 1) / 2) * l, b = y - r * h;
    g.beginPath(); g.moveTo(cx - l / 2, b); g.lineTo(cx - l / 2, b - h * .84); g.ellipse(cx, b - h * .84, l / 2, h * .14, 0, Math.PI, 0); g.lineTo(cx + l / 2, b); g.ellipse(cx, b, l / 2, h * .14, 0, 0, Math.PI);
    volume(g, '#D9DADC', cx, l, .6, .5); g.fillStyle = ['#C2372B', '#D79A2B', '#2F7F86'][(r + k) % 3]!; g.fillRect(cx - l / 2, b - h * .66, l, h * .42); tracer(g, s * .5);
  }
}
export function chou(g: Toile, x: number, y: number, s: number, al: Alea, vert = '#6FA554'): void {
  const r = s / 2, c = y - r * .9;
  ombre(g, x, y, s * 1.05);
  for (let k = 0; k < 7; k++) { const a = (k / 7) * 6.28 + al.suivant() * .4; g.beginPath(); g.ellipse(x + Math.cos(a) * r * .5, c + Math.sin(a) * r * .42, r * .58, r * .5, a, 0, 7); g.fillStyle = vert; g.fill(); g.fillStyle = `rgb(20 60 20 / ${.1 + .22 * Math.max(0, Math.sin(a))})`; g.fill(); tracer(g, s * .55); }
  g.beginPath(); g.arc(x, c, r * .58, 0, 7); g.fillStyle = '#B9D98A'; g.fill(); tracer(g, s * .55);
  g.strokeStyle = 'rgb(255 255 235 / .85)'; g.lineWidth = s * .035; g.beginPath(); g.moveTo(x, c + r * .5); g.quadraticCurveTo(x - r * .1, c, x + r * .05, c - r * .5); g.moveTo(x - r * .02, c + r * .1); g.lineTo(x - r * .36, c - r * .22); g.moveTo(x, c); g.lineTo(x + r * .36, c - r * .25); g.stroke();
}
export function roseaux(g: Toile, x: number, y: number, s: number, al: Alea, tige = '#5E7A34'): void {
  for (let k = 0; k < 6; k++) {
    const d = (k - 2.5) * s * .13, h = s * (.62 + al.suivant() * .42), p = d * .7 + (al.suivant() - .5) * s * .15;
    g.beginPath(); g.moveTo(x + d * .5, y); g.quadraticCurveTo(x + d * .6, y - h * .5, x + d * .5 + p, y - h); g.strokeStyle = tige; g.lineWidth = s * .055; g.lineCap = 'round'; g.stroke();
    if (k % 2) { g.beginPath(); g.ellipse(x + d * .5 + p, y - h, s * .05, s * .15, p / s, 0, 7); g.fillStyle = '#6B3E1E'; g.fill(); tracer(g, s * .5); }
  }
}
export function piments(g: Toile, x: number, y: number, s: number, al: Alea): void {
  roseaux(g, x, y, s * .8, al, '#4C7A34');
  for (let k = 0; k < 4; k++) {
    const px = x + (k - 1.5) * s * .22, py = y - s * (.5 + (k % 2) * .24);
    g.beginPath(); g.moveTo(px - s * .06, py); g.quadraticCurveTo(px - s * .1, py + s * .24, px + s * .06, py + s * .36); g.quadraticCurveTo(px + s * .08, py + s * .14, px + s * .06, py); g.closePath(); g.fillStyle = '#D3281B'; g.fill(); tracer(g, s * .6);
  }
}
export function yourte(g: Toile, x: number, y: number, s: number, toit: string): void {
  const l = s * 1.5;
  ombre(g, x, y, l);
  g.beginPath(); g.rect(x - l * .42, y - s * .42, l * .84, s * .42); volume(g, '#F1E2C2', x, l, .3, .4); tracer(g, s);
  g.beginPath(); g.moveTo(x - l * .5, y - s * .4); g.quadraticCurveTo(x - l * .26, y - s, x, y - s); g.quadraticCurveTo(x + l * .26, y - s, x + l * .5, y - s * .4); g.quadraticCurveTo(x, y - s * .28, x - l * .5, y - s * .4); volume(g, toit, x, l, .35, .45); tracer(g, s);
  g.beginPath(); g.rect(x - s * .12, y - s * .3, s * .24, s * .3); g.fillStyle = '#5A2A1A'; g.fill(); tracer(g, s * .7);
}
/** Le Mont-Saint-Miche : une miche, ses maisons en gradins et sa flèche. */
export function abbaye(g: Toile, x: number, y: number, s: number, al: Alea): void {
  const l = s * 1.15;
  ombre(g, x, y, l * 1.1);
  g.beginPath(); g.moveTo(x - l / 2, y); g.bezierCurveTo(x - l * .5, y - s * .42, x - l * .22, y - s * .52, x, y - s * .52); g.bezierCurveTo(x + l * .22, y - s * .52, x + l * .5, y - s * .42, x + l / 2, y); g.quadraticCurveTo(x, y + s * .1, x - l / 2, y); volume(g, '#C98A44', x, l, .4, .5); tracer(g, s * .8);
  g.strokeStyle = '#F6DFAF'; g.lineWidth = s * .03; for (const d of [-.26, 0, .26]) { g.beginPath(); g.moveTo(x + d * l - s * .06, y - s * .08); g.quadraticCurveTo(x + d * l * .9, y - s * .22, x + d * l + s * .07, y - s * .34); g.stroke(); }
  for (const [r, n] of [[.3, 6], [.44, 4], [.56, 3]] as const) for (let k = 0; k < n; k++) {
    const w = s * .11, px = x + (k - (n - 1) / 2) * w * 1.12, b = y - s * r + Math.abs(k - (n - 1) / 2) * s * .03, h = s * (.1 + al.suivant() * .04);
    g.beginPath(); g.rect(px - w / 2, b - h, w, h); g.fillStyle = '#F5E6C8'; g.fill(); tracer(g, s * .45); chemin(g, [[px - w * .62, b - h], [px, b - h - s * .075], [px + w * .62, b - h]]); g.fillStyle = k % 2 ? '#7E4B2C' : '#A65C34'; g.fill(); tracer(g, s * .45);
  }
  g.beginPath(); g.rect(x - s * .07, y - s * .8, s * .14, s * .2); volume(g, '#EBD6AE', x, s * .14, .3, .45); tracer(g, s * .5);
  chemin(g, [[x - s * .09, y - s * .8], [x, y - s * 1.16], [x + s * .09, y - s * .8]]); volume(g, '#5E8C87', x, s * .18, .35, .45); tracer(g, s * .5);
  g.fillStyle = '#F5C453'; g.beginPath(); g.arc(x, y - s * 1.17, s * .028, 0, 7); g.fill();
}
export function champignon(g: Toile, x: number, y: number, s: number, al: Alea, chapeau = '#7FA9A0'): void {
  const l = s * .95, p = (al.suivant() - .5) * s * .12;
  ombre(g, x, y, l * .7);
  g.beginPath(); g.moveTo(x - s * .13, y); g.quadraticCurveTo(x - s * .07 + p, y - s * .3, x - s * .1 + p, y - s * .58); g.lineTo(x + s * .1 + p, y - s * .58); g.quadraticCurveTo(x + s * .07 + p, y - s * .3, x + s * .15, y); g.closePath(); volume(g, '#F1E6CC', x, s * .3, .3, .42); tracer(g, s * .8);
  g.beginPath(); g.moveTo(x - l / 2 + p, y - s * .52); g.bezierCurveTo(x - l * .46 + p, y - s * 1.12, x + l * .46 + p, y - s * 1.12, x + l / 2 + p, y - s * .52); g.quadraticCurveTo(x + p, y - s * .4, x - l / 2 + p, y - s * .52); volume(g, chapeau, x, l, .45, .45); tracer(g, s * .8);
  g.fillStyle = 'rgb(255 252 236 / .82)'; for (const [dx, dy, r] of [[-.22, -.72, .055], [.02, -.86, .065], [.24, -.68, .05]] as const) { g.beginPath(); g.ellipse(x + dx * s + p, y + dy * s, r * s * 1.2, r * s, 0, 0, 7); g.fill(); }
}
/** Une meule de fromage entamée. */
export function meule(g: Toile, x: number, y: number, s: number, croute = '#C98B2B', pate = '#F8D977'): void {
  const l = s * 1.6, e = l * .2, h = s * .62;
  ombre(g, x, y, l);
  g.beginPath(); g.ellipse(x, y - h, l / 2, e, 0, Math.PI, 0); g.lineTo(x + l / 2, y - e * .4); g.ellipse(x, y - e * .4, l / 2, e, 0, 0, Math.PI); g.closePath(); volume(g, croute, x, l, .42, .48); tracer(g, s * .9);
  g.beginPath(); g.ellipse(x, y - h, l / 2, e, 0, 0, 7); g.fillStyle = '#E8B24A'; g.fill(); g.fillStyle = 'rgb(255 246 210 / .3)'; g.fill(); tracer(g, s * .7);
  chemin(g, [[x, y - h], [x - l * .16, y - h + e * .94], [x - l * .16, y - e * .4 + e * .94], [x, y - e * .7]]); g.fillStyle = '#E2B44C'; g.fill(); chemin(g, [[x, y - h], [x + l * .2, y - h + e * .9], [x + l * .2, y - e * .4 + e * .9], [x, y - e * .7]]); g.fillStyle = pate; g.fill(); tracer(g, s * .6);
  g.fillStyle = 'rgb(150 90 20 / .5)'; for (const [dx, dy] of [[.06, .3], [.13, .55], [.1, .12]] as const) { g.beginPath(); g.ellipse(x + dx * l, y - h * (1 - dy) + e * .3, s * .045, s * .06, 0, 0, 7); g.fill(); }
}
export function conteneur(g: Toile, x: number, y: number, s: number, couleur: string): void {
  const l = s * 1.9, p = s * .3;
  ombre(g, x, y, l);
  chemin(g, [[x - l / 2, y - s * .72], [x - l / 2 + p, y - s], [x + l / 2, y - s], [x + l / 2 - p, y - s * .72]]); g.fillStyle = couleur; g.fill(); g.fillStyle = 'rgb(255 250 230 / .34)'; g.fill(); tracer(g, s);
  chemin(g, [[x + l / 2 - p, y - s * .72], [x + l / 2, y - s], [x + l / 2, y - s * .28], [x + l / 2 - p, y]]); g.fillStyle = couleur; g.fill(); g.fillStyle = 'rgb(30 15 5 / .45)'; g.fill(); tracer(g, s);
  g.beginPath(); g.rect(x - l / 2, y - s * .72, l - p, s * .72); g.fillStyle = couleur; g.fill(); tracer(g, s);
  g.strokeStyle = 'rgb(30 15 5 / .34)'; g.lineWidth = s * .05; g.beginPath(); for (let k = 1; k < 7; k++) { const px = x - l / 2 + ((l - p) * k) / 7; g.moveTo(px, y - s * .64); g.lineTo(px, y - s * .08); } g.stroke();
}
export function entrepot(g: Toile, x: number, y: number, s: number, al: Alea, mur: Fond, enseigne: string): void {
  const l = s * (.62 + al.suivant() * .4), p = l * .3;
  ombre(g, x, y, l * 1.2);
  chemin(g, [[x + l / 2 - p, y - s], [x + l / 2, y - s * .88], [x + l / 2, y - s * .08], [x + l / 2 - p, y]]); g.fillStyle = mur; g.fill(); g.fillStyle = 'rgb(24 16 14 / .55)'; g.fill(); tracer(g, s * .7);
  g.beginPath(); g.rect(x - l / 2, y - s, l - p, s); g.fillStyle = mur; g.fill(); g.fillStyle = 'rgb(255 244 220 / .16)'; g.fill(); tracer(g, s * .7);
  g.beginPath(); g.rect(x - l / 2 - s * .03, y - s * .93, l - p + s * .06, s * .17); g.fillStyle = enseigne; g.fill(); tracer(g, s * .6);
  const n = Math.max(2, Math.round((l - p) / (s * .16)));
  for (let r = 0; r < 4; r++) for (let k = 0; k < n; k++) { g.fillStyle = al.chance(.62) ? '#FFD97A' : '#4B545D'; g.fillRect(x - l / 2 + ((l - p) * (k + .5)) / n - s * .035, y - s * (.62 - r * .15), s * .07, s * .085); }
}
/** Un petit-beurre planté dans le sable du fond. */
export function petitBeurre(g: Toile, x: number, y: number, s: number, al: Alea): void {
  const l = s * .8, a = (al.suivant() - .5) * .7;
  ombre(g, x, y, l);
  g.save(); g.translate(x, y - s * .42); g.rotate(a);
  g.beginPath(); for (let k = 0; k < 4; k++) for (let i = 0; i < 5; i++) { const u = -l / 2 + (l * (i + .5)) / 5, [cx, cy] = [[u, -s / 2], [l / 2, (u * s) / l], [-u, s / 2], [-l / 2, (-u * s) / l]][k]!; g.moveTo(cx! + l * .1, cy!); g.arc(cx!, cy!, l * .1, 0, 7); }
  g.rect(-l / 2, -s / 2, l, s); g.fillStyle = '#A8712E'; g.fill();
  g.beginPath(); g.rect(-l * .48, -s * .48, l * .96, s * .96); volume(g, '#E3AE5E', 0, l, .4, .34);
  g.fillStyle = 'rgb(110 62 18 / .7)'; for (let i = -1; i < 2; i++) for (let j = -2; j < 3; j++) { g.beginPath(); g.arc(i * l * .26, j * s * .18, s * .022, 0, 7); g.fill(); }
  g.restore();
}
export function corail(g: Toile, x: number, y: number, s: number, al: Alea, couleur: string): void {
  const l: [number, number, number, number][] = [];
  g.lineCap = 'round';
  for (let k = 0; k < 5; k++) { const d = (k - 2) * s * .17 + (al.suivant() - .5) * s * .08, h = s * (.6 + al.suivant() * .4) * (1 - Math.abs(k - 2) * .13); l.push([x + d * .3, y, x + d * 1.5, y - h]); }
  for (const [t, c] of [[.15, 'rgb(40 16 20 / .7)'], [.1, couleur]] as const) { g.strokeStyle = c; g.lineWidth = s * t; for (const [a, b, u, v] of l) { g.beginPath(); g.moveTo(a, b); g.quadraticCurveTo(a, (b + v) / 2, u, v); g.stroke(); } }
}
/** Un îlot de meringue coiffé de caramel. */
export function meringue(g: Toile, x: number, y: number, s: number): void {
  const l = s * .95;
  ombre(g, x, y, l);
  for (const [k, w] of [[0, 1], [.3, .74], [.56, .46]] as const) { g.beginPath(); g.ellipse(x, y - s * (.16 + k), (l / 2) * w, s * .2, 0, 0, 7); volume(g, '#FFFAEE', x, l * w, .2, .26); tracer(g, s * .6); }
  g.beginPath(); g.moveTo(x - l * .2, y - s * .74); g.quadraticCurveTo(x, y - s * 1.2, x + l * .2, y - s * .74); g.quadraticCurveTo(x + l * .12, y - s * .6, x + l * .05, y - s * .74); g.quadraticCurveTo(x - l * .06, y - s * .54, x - l * .2, y - s * .74); g.fillStyle = '#C46A1B'; g.fill(); tracer(g, s * .6);
}
export function fleur(g: Toile, x: number, y: number, r: number, petale: string): void {
  g.fillStyle = petale; for (let k = 0; k < 5; k++) { const a = k * 1.257; g.beginPath(); g.arc(x + Math.cos(a) * r * .62, y + Math.sin(a) * r * .62, r * .48, 0, 7); g.fill(); }
  g.fillStyle = '#F2B134'; g.beginPath(); g.arc(x, y, r * .36, 0, 7); g.fill();
}
export function vaguelette(g: Toile, x: number, y: number, l: number, couleur: string): void {
  g.strokeStyle = couleur; g.lineWidth = Math.max(1.2, l * .07); g.lineCap = 'round'; g.beginPath(); g.moveTo(x - l / 2, y); g.quadraticCurveTo(x - l / 4, y - l * .22, x, y); g.quadraticCurveTo(x + l / 4, y - l * .22, x + l / 2, y); g.stroke();
}
export function barque(g: Toile, x: number, y: number, s: number): void {
  vaguelette(g, x - s * .2, y + s * .2, s * 1.5, 'rgb(150 92 30 / .5)');
  chemin(g, [[x + s * .02, y - s * .1], [x + s * .02, y - s * 1.1], [x + s * .62, y - s * .25]]); g.fillStyle = '#FFF6DF'; g.fill(); tracer(g, s * .8);
  chemin(g, [[x - s * .04, y - s * .15], [x - s * .04, y - s * .9], [x - s * .42, y - s * .25]]); g.fillStyle = '#D9483B'; g.fill(); tracer(g, s * .8);
  g.beginPath(); g.moveTo(x - s * .7, y - s * .2); g.quadraticCurveTo(x, y + s * .02, x + s * .74, y - s * .22); g.quadraticCurveTo(x + s * .5, y + s * .28, x, y + s * .28); g.quadraticCurveTo(x - s * .5, y + s * .28, x - s * .7, y - s * .2); volume(g, '#A9622C', x, s * 1.4, .4, .4); tracer(g, s * .8);
}
/** Des rides claires au pied d'un écueil. */
function rides(g: Toile, x: number, y: number, l: number): void {
  for (const [k, c] of [[.62, 'rgb(255 250 230 / .85)'], [.8, 'rgb(150 92 30 / .3)']] as const) { g.strokeStyle = c; g.lineWidth = Math.max(1.5, l * .05); g.beginPath(); g.ellipse(x, y - l * .04, l * k, l * k * .4, 0, 0, 7); g.stroke(); }
}
/** Un écueil à dessert : un pudding sous sa crème, une feuille de houx dessus. */
export function pudding(g: Toile, x: number, y: number, s: number, al: Alea): void {
  const l = s * .52, h = y - s * .46;
  rides(g, x, y, s);
  g.beginPath(); g.ellipse(x, h, l, s * .48, 0, 0, 7); volume(g, '#5A3018', x, l * 2, .34, .4); tracer(g, s * .8);
  g.fillStyle = 'rgb(24 10 14 / .8)'; for (let k = 0; k < 9; k++) { const a = al.suivant() * 6.28, d = Math.sqrt(al.suivant()) * .82; g.beginPath(); g.arc(x + Math.cos(a) * l * d, h + Math.abs(Math.sin(a)) * s * .42 * d, s * .035, 0, 7); g.fill(); }
  g.beginPath(); g.moveTo(x - l * .92, h - s * .1); g.quadraticCurveTo(x - l * .8, y - s * .98, x, y - s * .97); g.quadraticCurveTo(x + l * .8, y - s * .98, x + l * .92, h - s * .1);
  for (const [a, b] of [[.62, .1], [.38, -.12], [.08, .14], [-.2, -.1], [-.5, .12], [-.74, -.08]] as const) g.lineTo(x + l * a, h + s * b);
  g.closePath(); volume(g, '#FBE9B4', x, l * 2, .5, .26); tracer(g, s * .7);
  for (const d of [-1, 1]) { g.beginPath(); g.ellipse(x + d * s * .1, y - s * .99, s * .1, s * .05, d * .5, 0, 7); g.fillStyle = '#2F7A45'; g.fill(); tracer(g, s * .5); }
  g.beginPath(); g.arc(x, y - s * .99, s * .05, 0, 7); g.fillStyle = '#D8302C'; g.fill();
}
/** Un récif-club : un sandwich en triangle, planté comme un aileron. */
export function sandwich(g: Toile, x: number, y: number, s: number): void {
  const l = s * .62;
  rides(g, x, y, s * .9);
  const bord: Points = [[x - l, y - s * .06], [x + l * .1, y - s * .86], [x + l * .3, y - s * .92], [x + l, y - s * .16], [x + l * .72, y]], face: Points = [[x - l, y - s * .06], [x + l * .1, y - s * .86], [x + l * .62, y]];
  chemin(g, bord); volume(g, '#F7ECD2', x, l * 2, .4, .34);
  for (const [k, c] of [[.3, '#7FB04A'], [.5, '#E8A39A'], [.68, '#7FB04A']] as const) { g.strokeStyle = c; g.lineWidth = s * .07; g.beginPath(); g.moveTo(x + l * (.1 + .2 * k), y - s * (.86 + .04 * k)); g.lineTo(x + l * (.62 + .28 * k), y - s * .11 * k); g.stroke(); }
  chemin(g, face); volume(g, '#FFF8E6', x, l * 2, .4, .2); tracer(g, s * .7); chemin(g, bord); tracer(g, s * .8);
  g.strokeStyle = '#A9713A'; g.lineWidth = s * .035; g.beginPath(); g.moveTo(x + l * .2, y - s * .86); g.lineTo(x + l * .24, y - s * 1.12); g.stroke(); g.beginPath(); g.ellipse(x + l * .24, y - s * 1.1, s * .06, s * .075, 0, 0, 7); g.fillStyle = '#7E9A34'; g.fill(); tracer(g, s * .5);
}
/** L'Auberge du Thé-Hier, sur son quai de sablé. */
export function theiere(g: Toile, x: number, y: number, s: number): void {
  const h = y - s * .42, l = s * .46, bleu = '#3F67A8';
  chemin(g, [[x - s * .95, y - s * .04], [x, y - s * .4], [x + s * .95, y - s * .04], [x, y + s * .32]]); volume(g, '#E3B566', x, s * 1.8, .3, .3); tracer(g, s * .7);
  g.strokeStyle = '#EDE4CF'; g.lineWidth = s * .13; g.beginPath(); g.moveTo(x - l * .8, h + s * .06); g.quadraticCurveTo(x - s * .8, h, x - s * .84, h - s * .34); g.stroke();
  g.strokeStyle = TRAIT; g.lineWidth = s * .15; g.beginPath(); g.arc(x + l * 1.06, h - s * .04, s * .22, -1.4, 1.6); g.stroke(); g.strokeStyle = '#FFF9EA'; g.lineWidth = s * .09; g.stroke();
  g.beginPath(); g.ellipse(x, h, l, s * .39, 0, 0, 7); volume(g, '#FFF9EA', x, l * 2, .4, .32); tracer(g, s * .8);
  g.strokeStyle = bleu; g.lineWidth = s * .03; for (const k of [-.2, .16]) { g.beginPath(); g.ellipse(x, h + s * k, l * .92, s * .1, 0, .25, 2.9); g.stroke(); }
  g.beginPath(); g.ellipse(x, h - s * .34, l * .52, s * .1, 0, 0, 7); volume(g, '#FFF9EA', x, l, .4, .3); tracer(g, s * .7); g.beginPath(); g.arc(x, h - s * .48, s * .06, 0, 7); g.fillStyle = bleu; g.fill(); tracer(g, s * .6);
  g.beginPath(); g.arc(x, y - s * .06, s * .11, Math.PI, 0); g.closePath(); g.fillStyle = '#4A2C1A'; g.fill(); tracer(g, s * .6); g.fillStyle = '#FFD877'; for (const d of [-1, 1]) { g.beginPath(); g.arc(x + d * s * .24, h + s * .06, s * .05, 0, 7); g.fill(); tracer(g, s * .5); }
}
/** Le cercle de scones, debout sur son îlot. */
export function scones(g: Toile, x: number, y: number, s: number): void {
  const palet = (a: number, b: number, l: number, h: number) => { g.beginPath(); g.ellipse(a, b, l, h, 0, 0, 7); volume(g, '#D9A050', a, l * 2, .42, .36); tracer(g, s * .55); };
  chemin(g, [[x - s * 1.05, y - s * .1], [x, y - s * .5], [x + s * 1.05, y - s * .1], [x, y + s * .3]]); volume(g, '#E3B566', x, s * 2, .3, .3); tracer(g, s * .7);
  for (const [a, b, haut] of [[-.5, -.26, 1], [0, -.36, 1], [.5, -.26, 1], [-.66, .0, 0], [.66, .0, 0], [-.24, .14, 0], [.24, .14, 0]] as const) {
    for (let k = 0; k < 3; k++) { palet(x + a * s, y + b * s - k * s * .15, s * .15, s * .09); if (k < 2) { g.strokeStyle = '#C23B48'; g.lineWidth = s * .035; g.beginPath(); g.ellipse(x + a * s, y + b * s - (k + .5) * s * .15, s * .13, s * .05, 0, .2, 2.9); g.stroke(); } }
    if (haut && a < .4) palet(x + (a + .25) * s, y + (b - .05) * s - s * .42, s * .24, s * .08);
  }
}
export function rose(g: Toile, x: number, y: number, r: number): void {
  g.save(); g.translate(x, y);
  g.strokeStyle = 'rgb(122 74 34 / .7)'; g.lineWidth = r * .03; for (const k of [.98, .72]) { g.beginPath(); g.arc(0, 0, r * k * .78, 0, 7); g.stroke(); }
  for (let k = 0; k < 8; k++) {
    const long = k % 2 ? .62 : 1; g.save(); g.rotate((k * Math.PI) / 4);
    chemin(g, [[0, -r * long], [r * .13, -r * .13], [0, 0]]); g.fillStyle = '#7A3D16'; g.fill(); chemin(g, [[0, -r * long], [-r * .13, -r * .13], [0, 0]]); g.fillStyle = '#F6DFAF'; g.fill();
    chemin(g, [[0, -r * long], [r * .13, -r * .13], [0, 0], [-r * .13, -r * .13]]); tracer(g, r * .55); g.restore();
  }
  g.beginPath(); g.arc(0, 0, r * .13, 0, 7); g.fillStyle = '#C9882F'; g.fill(); tracer(g, r * .6);
  g.restore();
}

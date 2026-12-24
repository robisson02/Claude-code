// La carte peinte : le continent comme une grande tourte posée sur la crème anglaise. Chaque pays a son sol et ses reliefs.
// Tout vient d'une graine : la carte est la même à chaque ouverture. Une seule toile, dessinée une fois.
import { D } from '../../../donnees';
import { creerAlea } from '../../../noyau/alea';
import { feuille } from '../../../rendu/icones';
import { image } from '../../../rendu/images';
import { matiere } from '../../../rendu/sol/matieres';
import type { Alea } from '../../../types/commun';
import { aTerre, bruit, contour, ENGLOUTI, FLOTTANT, LARGE, tache, type Pays, type Point } from './geographie';
import * as relief from './reliefs';

/** Pixels par carte dans la toile, et cartes de mer autour du monde. */
export const U = 108, MER = 1.4, COTE = Math.round((15 + 2 * MER) * U);
export const vers = (v: number): number => (v + 7.5 + MER) * U;

interface Pinceau { g: relief.Toile; motif(id: string): CanvasPattern | string; sprite(nom: string, largeur: number, teinte?: string): HTMLCanvasElement | null }
type Relief = (o: Pinceau, x: number, y: number, al: Alea) => void;
interface Recette { sol: string; n: number; tas: readonly [Relief, number][] }

const s = (nom: string, largeur: number, teinte?: string): Relief => (o, x, y, al) => {
  const i = o.sprite(nom, largeur, teinte), k = .88 + al.suivant() * .24;
  if (i) { if (al.chance(.5)) o.g.drawImage(i, x - (i.width * k) / 2, y - i.height * k * .93, i.width * k, i.height * k); else { o.g.save(); o.g.translate(x, 0); o.g.scale(-1, 1); o.g.drawImage(i, -(i.width * k) / 2, y - i.height * k * .93, i.width * k, i.height * k); o.g.restore(); } }
};
/** Un relief dessiné, avec sa hauteur en cartes. */
const r = (h: number, f: (o: Pinceau, x: number, y: number, s: number, al: Alea) => void): Relief => (o, x, y, al) => f(o, x, y, h * U * (.84 + al.suivant() * .34), al);
const mont = (h: number, m: string, coiffe?: string): Relief => r(h, (o, x, y, t, al) => relief.sommet(o.g, x, y, t, al, o.motif(m), coiffe));
const bute = (h: number, m: string, tranches: string[]): Relief => r(h, (o, x, y, t, al) => relief.butte(o.g, x, y, t, al, o.motif(m), tranches));
const bosse = (h: number, m: string): Relief => r(h, (o, x, y, t, al) => relief.colline(o.g, x, y, t, al, o.motif(m)));

const RECETTES: Record<string, Recette> = {
  'grand-etal': { sol: 'paves', n: 4, tas: [[s('maison-normande', .5), 5], [s('etal', .42), 6], [s('lanterne', .16), 2], [s('tonneau', .15), 1]] },
  'pres-sales': { sol: 'herbe', n: 4, tas: [[s('pommier', .42), 3], [r(.17, (o, x, y, t, al) => relief.mouton(o.g, x, y, t, al)), 5], [s('cloture', .28), 2], [s('fleurs-champs', .2), 2], [bosse(.26, 'herbe'), 2]] },
  faubourguignons: { sol: 'paves', n: 4, tas: [[s('maison-normande', .5, '#A8503A'), 5], [r(.5, (o, x, y, t, al) => relief.entrepot(o.g, x, y, t, al, o.motif('briques'), '#7A2E2E')), 3], [s('tonneau', .17), 3], [s('caisses', .26), 2], [s('lanterne', .16), 2]] },
  'pointe-de-brie': { sol: 'creme', n: 4, tas: [[s('rochers', .36, '#D9C79C'), 4], [r(.24, (o, x, y, t) => relief.meule(o.g, x, y, t, '#EFE3C8', '#F7E9A8')), 3], [s('touffe-herbe', .2), 3], [bosse(.24, 'herbe'), 2], [s('maison-normande', .42, '#6C8FA0'), 1]] },
  'sables-d-olonne': { sol: 'sable', n: 4, tas: [[r(.3, (o, x, y, t, al) => relief.dune(o.g, x, y, t, al, o.motif('sable'))), 6], [s('rochers', .3, '#D79A4B'), 2], [s('caisses', .22), 1]] },
  'causses-croutes': { sol: 'craquele', n: 4, tas: [[bute(.38, 'craquele', ['#A8692C', '#F0DDAF', '#8A5A2B']), 4], [s('pommier', .32, '#8F9C5C'), 3], [s('rochers', .3, '#CDB88A'), 2], [s('mur-pierres', .3), 1]] },
  'hauts-de-cuisse': { sol: 'mousse', n: 5, tas: [[bosse(.34, 'mousse'), 4], [s('touffe-herbe', .24, '#8B5C96'), 5], [s('pommier', .36, '#7D6B3A'), 2], [s('cailloux-fougere', .24), 2]] },
  'foret-noire': { sol: 'feuilles', n: 7, tas: [[r(.56, (o, x, y, t, al) => relief.sapin(o.g, x, y, t, al, '#4A2A1C', '#FFF3E0', '#C4182F')), 5], [r(.46, (o, x, y, t, al) => relief.sapin(o.g, x, y, t, al, '#5E3420', '#FFF3E0')), 4]] },
  'lac-tose': { sol: 'neige', n: 4, tas: [[r(.4, (o, x, y, t, al) => relief.sapin(o.g, x, y, t, al, '#5F8C7A', '#FFFDF4')), 5], [r(.2, (o, x, y, t, al) => relief.roseaux(o.g, x, y, t, al, '#7C9A4E')), 3], [s('cailloux-fougere', .22), 1]] },
  'monts-d-or': { sol: 'foin', n: 3, tas: [[mont(.72, 'foin', '#FFF1B8'), 6], [r(.24, (o, x, y, t) => relief.meule(o.g, x, y, t)), 3], [s('meule-paille', .26), 1]] },
  'gorges-du-lardon': { sol: 'terre', n: 4, tas: [[bute(.5, 'terre', ['#F6DCCB', '#B2483A', '#F6DCCB', '#8E2F28']), 6], [s('rochers', .32, '#B55A48'), 3], [s('touffe-herbe', .18), 1]] },
  'grande-savarine': { sol: 'paille', n: 4, tas: [[s('pommier', .46, '#A8A24A'), 4], [s('touffe-herbe', .22, '#C9A23F'), 5], [r(.26, (o, x, y, t) => relief.meringue(o.g, x, y, t)), 1], [s('rochers', .26, '#B98A54'), 1]] },
  'marais-chou': { sol: 'boue', n: 5, tas: [[r(.32, (o, x, y, t, al) => relief.chou(o.g, x, y, t, al)), 5], [r(.3, (o, x, y, t, al) => relief.roseaux(o.g, x, y, t, al)), 4], [r(.24, (o, x, y, t, al) => relief.chou(o.g, x, y, t, al, '#7A4F8F')), 2]] },
  purenees: { sol: 'neige', n: 4, tas: [[mont(.8, 'neige', '#FFFFFF'), 6], [r(.4, (o, x, y, t, al) => relief.sapin(o.g, x, y, t, al, '#7FA3A8', '#FFFFFF')), 3]] },
  'nationale-sept-epices': { sol: 'terre', n: 4, tas: [[r(.32, (o, x, y, t, al) => relief.piments(o.g, x, y, t, al)), 4], [bosse(.24, 'sable'), 2], [s('caisses', .27), 2], [s('pancarte', .22), 1], [s('tonneau', .16), 1]] },
  'iles-flottantes': { sol: 'neige', n: 1, tas: [[r(.3, (o, x, y, t) => relief.meringue(o.g, x, y, t)), 1]] },
  abyscuits: { sol: 'eau', n: 3, tas: [[r(.34, (o, x, y, t, al) => relief.petitBeurre(o.g, x, y, t, al)), 4], [r(.3, (o, x, y, t, al) => relief.corail(o.g, x, y, t, al, '#F0745A')), 3], [r(.26, (o, x, y, t, al) => relief.corail(o.g, x, y, t, al, '#F5B8C8')), 2]] },
  'bayou-baisse': { sol: 'boue', n: 4, tas: [[s('pommier', .46, '#4F6B34'), 4], [r(.28, (o, x, y, t, al) => relief.roseaux(o.g, x, y, t, al, '#6E7F36')), 4], [r(.18, (o, x, y, t, al) => relief.corail(o.g, x, y, t, al, '#D8541F')), 1]] },
  'steppe-tartare': { sol: 'paille', n: 4, tas: [[r(.32, (o, x, y, t) => relief.yourte(o.g, x, y, t, '#A5342F')), 3], [s('touffe-herbe', .22, '#A89C4A'), 5], [s('rochers', .28, '#8E4A40'), 2], [bosse(.24, 'paille'), 2]] },
  'mont-saint-miche': { sol: 'sable', n: 3, tas: [[r(.2, (o, x, y, t) => relief.vaguelette(o.g, x, y, t * 1.6, 'rgb(94 140 135 / .75)')), 6], [s('rochers', .24, '#B9A67E'), 2], [r(.15, (o, x, y, t, al) => relief.mouton(o.g, x, y, t, al)), 1]] },
  'caves-de-roquefort-knox': { sol: 'ardoise', n: 5, tas: [[r(.36, (o, x, y, t, al) => relief.champignon(o.g, x, y, t, al)), 4], [r(.24, (o, x, y, t) => relief.meule(o.g, x, y, t, '#D8D3BE', '#CFE0DC')), 3], [s('rochers', .3, '#5E7F86'), 2]] },
  'cote-de-boeuf': { sol: 'herbe', n: 4, tas: [[bute(.52, 'terre', ['#C24A3C', '#F7E4D2', '#A23328', '#F7E4D2', '#C24A3C']), 5], [s('touffe-herbe', .2), 3], [s('mur-pierres', .32), 1]] },
  'friches-cassees': { sol: 'beton', n: 4, tas: [[r(.26, (o, x, y, t, al) => relief.conteneur(o.g, x, y, t, al.choix(['#B4483C', '#3F7D99', '#D79A2B', '#5E7F4A'])!)), 6], [s('caisses', .28), 2], [s('touffe-herbe', .2), 2]] },
  'massif-centrale': { sol: 'beton', n: 4, tas: [[r(.66, (o, x, y, t, al) => relief.entrepot(o.g, x, y, t, al, o.motif('beton'), al.choix(['#C2372B', '#F2A61B', '#2F6FA8'])!)), 6], [mont(.6, 'ardoise', '#D9DADC'), 2]] },
  'mer-de-creme': { sol: 'creme', n: 1, tas: [[r(.42, (o, x, y, t, al) => relief.pudding(o.g, x, y, t, al)), 4], [r(.4, (o, x, y, t) => relief.sandwich(o.g, x, y, t)), 3], [r(.34, (o, x, y, t) => relief.barque(o.g, x, y, t)), 2]] },
  astrelier: { sol: 'plancher', n: 0, tas: [] }, patacombes: { sol: 'dalles', n: 0, tas: [] }, 'grand-fournil': { sol: 'tomettes', n: 0, tas: [] }
};
const recette = (id: string): Recette => RECETTES[id] ?? { sol: 'herbe', n: 4, tas: [[s('pommier', .4), 1]] };
/** Le sol d'un pays : celui de sa fiche, sinon celui de la carte. */
export const solDe = (id: string): string => (D.existe('zone', id) ? D.zone(id).biome.sols.base : recette(id).sol);

// --- Les images ---------------------------------------------------------------------------------------------------------------

const images = new Map<string, Promise<HTMLImageElement | null>>();
function charger(url: string): Promise<HTMLImageElement | null> {
  let p = images.get(url);
  if (!p) images.set(url, (p = new Promise(fini => { const i = new Image(); i.decoding = 'async'; i.onload = () => fini(i); i.onerror = () => { images.delete(url); fini(null); }; i.src = url; })));
  return p;
}
const toile = (l: number, h = l): HTMLCanvasElement => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(l)); c.height = Math.max(1, Math.round(h)); return c; };

async function preparer(g: relief.Toile, liste: readonly Pays[]): Promise<Pinceau & { croute: CanvasPattern | string }> {
  const matieres = [...new Set([...liste.map(p => solDe(p.id)), 'herbe', 'sable', 'mousse', 'foin', 'terre', 'craquele', 'neige', 'paille', 'briques', 'beton', 'ardoise', 'creme', 'eau', 'boue'])];
  const [peintes, croute, communs] = await Promise.all([Promise.all(matieres.map(m => charger(`./ressources/sols/${matiere(m).texture}.webp`))), charger('./ressources/ui/croute.webp'), feuille('communs')]);
  const motifs = new Map<string, CanvasPattern | string>(), sprites = new Map<string, HTMLCanvasElement | null>();
  const repeter = (i: HTMLImageElement, cote: number, teinte: string): CanvasPattern | string => {
    const c = toile(cote), k = c.getContext('2d')!;
    k.imageSmoothingQuality = 'high'; k.drawImage(i, 0, 0, c.width, c.height); k.globalCompositeOperation = 'multiply'; k.fillStyle = teinte; k.fillRect(0, 0, c.width, c.height);
    return g.createPattern(c, 'repeat') ?? teinte;
  };
  matieres.forEach((id, k) => { const m = matiere(id), t = `rgb(${m.teinte.map(v => Math.round(v * 255)).join(' ')})`, i = peintes[k]; motifs.set(id, i ? repeter(i, U * (m.droite ? 1.5 : 2.1), t) : t); });
  return {
    g, croute: croute ? repeter(croute, U * 1.6, '#FFF') : '#C98B3F', motif: id => motifs.get(id) ?? motifs.get('terre')!,
    sprite(nom, largeur, teinte) {
      const cle = `${nom}/${largeur}/${teinte ?? ''}`, i = image(nom);
      if (sprites.has(cle)) return sprites.get(cle)!;
      let c: HTMLCanvasElement | null = null;
      if (i && communs) {
        c = toile(largeur * U, (largeur * U * i.h) / i.w);
        const k = c.getContext('2d')!, poser = () => k.drawImage(communs, i.x, i.y, i.w, i.h, 0, 0, c!.width, c!.height);
        k.imageSmoothingQuality = 'high'; poser();
        if (teinte) { k.globalCompositeOperation = 'color'; k.globalAlpha = .86; k.fillStyle = teinte; k.fillRect(0, 0, c.width, c.height); k.globalAlpha = 1; k.globalCompositeOperation = 'destination-in'; poser(); }
      }
      sprites.set(cle, c);
      return c;
    }
  };
}

// --- La toile -----------------------------------------------------------------------------------------------------------------

const tracer = (l: readonly Point[]): Path2D => { const p = new Path2D(); l.forEach(([x, y], i) => (i ? p.lineTo(vers(x), vers(y)) : p.moveTo(vers(x), vers(y)))); p.closePath(); return p; };
const pause = (): Promise<void> => new Promise(f => setTimeout(f));

/** Peint le monde. `liberees` : les pays rendus à eux-mêmes sont fleuris, les autres restent ternes. */
export async function peindreMonde(liste: readonly Pays[], liberees: ReadonlySet<string>): Promise<HTMLCanvasElement> {
  const c = toile(COTE), g = c.getContext('2d')!, o = await preparer(g, liste);
  const terres = liste.filter(p => p.bloc && aTerre(p.id)), formes = new Map(terres.map(p => [p.id, tracer(contour(p.id, p.bloc!))])), tout = new Path2D();
  for (const f of formes.values()) tout.addPath(f);
  g.lineJoin = g.lineCap = 'round';

  // La crème s'éclaircit et fait des rides autour des côtes
  for (const [l, coul] of [[1.7, 'rgb(150 88 24 / .1)'], [1.15, 'rgb(150 88 24 / .12)'], [.72, 'rgb(255 248 220 / .3)'], [.62, 'rgb(150 88 24 / .16)'], [.42, 'rgb(255 252 236 / .75)'], [.33, 'rgb(150 88 24 / .2)'], [.2, 'rgb(255 252 240 / .8)']] as const) { g.strokeStyle = coul; g.lineWidth = l * U; g.stroke(tout); }
  const fond = liste.find(p => p.id === ENGLOUTI), ciel = liste.find(p => p.id === FLOTTANT);
  if (fond?.bloc) abysse(o, 3 * fond.bloc[0], 3 * fond.bloc[1]);
  mer(g);

  // La croûte : une épaisseur dorée sous les terres
  g.save(); g.shadowColor = 'rgb(70 30 0 / .55)'; g.shadowBlur = U * .22; g.shadowOffsetX = U * .05; g.shadowOffsetY = U * .16; g.fillStyle = '#6B3512'; g.translate(0, U * .13); g.fill(tout); g.restore();
  const epais = Math.round(U * .15);
  for (let d = epais; d > 0; d -= 2) { g.save(); g.translate(0, d); g.fillStyle = o.croute; g.fill(tout); g.fillStyle = `rgb(70 28 4 / ${.12 + .42 * (d / epais)})`; g.fill(tout); g.restore(); }
  g.strokeStyle = 'rgb(58 26 6 / .8)'; g.lineWidth = 3; g.save(); g.translate(0, epais); g.stroke(tout); g.restore();

  await pause();
  for (const p of terres) sol(o, p, formes.get(p.id)!, liberees.has(p.id));
  // Entre les pays, un cordon de croûte, comme sur une tarte
  for (const [l, coul] of [[.15, 'rgb(58 26 6 / .72)'], [.105, null], [.105, 'rgb(255 226 160 / .2)']] as const) { g.lineWidth = l * U; g.strokeStyle = coul ?? o.croute; for (const f of formes.values()) g.stroke(f); }
  g.save(); g.translate(-1.5, -2); g.lineWidth = U * .02; g.strokeStyle = 'rgb(255 240 200 / .62)'; for (const f of formes.values()) g.stroke(f); g.restore();
  chemins(g, terres);
  if (ciel?.bloc) iles(o, 3 * ciel.bloc[0], 3 * ciel.bloc[1]);

  await pause();
  const debout: { y: number; dessiner(): void }[] = [];
  const dedans = (p: Pays) => (x: number, y: number): boolean => {
    const f = formes.get(p.id);
    if (p.id === LARGE) return true;
    if (!f) return Math.hypot(x - 3 * p.bloc![0] - .05, (y - 3 * p.bloc![1]) * 1.08) < 1.12;
    return [[-.17, -.06], [.17, -.06], [0, .1]].every(([a, b]) => g.isPointInPath(f, vers(x + a!), vers(y + b!)));
  };
  for (const p of liste) if (p.bloc && p.id !== FLOTTANT) garnir(o, p, debout, dedans(p));
  for (const x of debout.sort((a, b) => a.y - b.y)) x.dessiner();
  // Les pays encore tenus par les Enseignes ont perdu leurs couleurs
  for (const p of terres) if (!liberees.has(p.id)) { const f = formes.get(p.id)!; g.save(); g.globalCompositeOperation = 'saturation'; g.globalAlpha = .42; g.fillStyle = '#808080'; g.fill(f); g.globalCompositeOperation = 'multiply'; g.globalAlpha = .5; g.fillStyle = '#C3B4C4'; g.fill(f); g.restore(); }
  return c;
}

function sol({ g, motif }: Pinceau, p: Pays, f: Path2D, libre: boolean): void {
  const [bx, by] = p.bloc!, x = vers(3 * bx), y = vers(3 * by), al = creerAlea(`sol/${p.id}`), second = D.existe('zone', p.id) ? D.zone(p.id).biome.sols.secondaires[0] : undefined;
  g.save(); g.clip(f);
  g.fillStyle = motif(solDe(p.id)); g.fillRect(x - 2 * U, y - 2 * U, 4 * U, 4 * U);
  if (second && second !== solDe(p.id)) for (let k = 0; k < 4; k++) {
    const cx = 3 * bx + (al.suivant() - .5) * 2.6, cy = 3 * by + (al.suivant() - .5) * 2.6;
    g.fillStyle = motif(second); for (const t of [1, .86, .7]) { g.globalAlpha = .4; g.fill(tracer(tache(cx, cy, .62 * t, k + bx * 7 + by, .7))); }
  }
  g.globalAlpha = 1;
  if (p.id === 'lac-tose') lac(g, 3 * bx + .1, 3 * by + .15);
  if (p.id === 'gorges-du-lardon') ravin(g, 3 * bx, 3 * by);
  if (p.id === 'nationale-sept-epices') nationale(g, 3 * bx, 3 * by);
  if (p.id === 'marais-chou' || p.id === 'bayou-baisse') for (let k = 0; k < 6; k++) {
    const m = tracer(tache(3 * bx + (al.suivant() - .5) * 2.5, 3 * by + (al.suivant() - .5) * 2.5, .24 + al.suivant() * .16, k + 3, .5));
    g.fillStyle = p.id === 'marais-chou' ? '#4F6E4A' : '#D9772A'; g.fill(m); g.strokeStyle = 'rgb(40 24 8 / .55)'; g.lineWidth = 2.5; g.stroke(m); g.save(); g.clip(m); g.translate(3, 5); g.strokeStyle = 'rgb(255 245 210 / .5)'; g.lineWidth = 3; g.stroke(m); g.restore();
  }
  // Lumière du matin, bords dans l'ombre
  const d = g.createLinearGradient(x - 1.7 * U, y - 1.7 * U, x + 1.7 * U, y + 1.7 * U); d.addColorStop(0, 'rgb(255 244 205 / .3)'); d.addColorStop(.5, 'rgb(255 244 205 / 0)'); d.addColorStop(1, 'rgb(50 22 4 / .3)'); g.fillStyle = d; g.fillRect(x - 2 * U, y - 2 * U, 4 * U, 4 * U);
  g.strokeStyle = 'rgb(50 22 4 / .14)'; for (const l of [.62, .42, .24]) { g.lineWidth = l * U; g.stroke(f); }
  if (libre) for (let k = 0; k < 46; k++) relief.fleur(g, vers(3 * bx + (al.suivant() - .5) * 2.7), vers(3 * by + (al.suivant() - .5) * 2.7), U * (.026 + al.suivant() * .02), al.choix(['#FFFFFF', '#F7B2C4', '#E8483A', '#FFE27A', '#C9A3E0'])!);
  g.restore();
}
function lac(g: relief.Toile, x: number, y: number): void {
  const f = tracer(tache(x, y, 1.02, 9, .72, .24));
  g.fillStyle = '#FFFDF6'; g.fill(f); g.save(); g.clip(f);
  const d = g.createRadialGradient(vers(x), vers(y), 0, vers(x), vers(y), U); d.addColorStop(0, 'rgb(190 222 240 / .6)'); d.addColorStop(1, 'rgb(255 255 255 / 0)'); g.fillStyle = d; g.fillRect(vers(x - 2), vers(y - 2), 4 * U, 4 * U);
  g.strokeStyle = 'rgb(120 168 196 / .5)'; g.lineWidth = U * .16; g.stroke(f); for (let k = 0; k < 9; k++) relief.vaguelette(g, vers(x + bruit(k * 3.1, 2.2, 5) * .8), vers(y + bruit(k * 2.3, 7.7, 6) * .5), U * .24, 'rgb(120 168 196 / .7)');
  g.restore(); g.strokeStyle = 'rgb(58 40 30 / .7)'; g.lineWidth = 3; g.stroke(f);
}
function ravin(g: relief.Toile, x: number, y: number): void {
  const bord = (d: number): Point[] => Array.from({ length: 15 }, (_, i) => { const t = -1.8 + (3.6 * i) / 14; return [x + .15 + bruit(t * 1.1, 3.3, 8) * .55 + d * (1 + bruit(t * 2.7, d * 9, 9) * .4), y + t] as const; });
  const f = tracer([...bord(-.2), ...bord(.2).reverse()]);
  g.fillStyle = '#5A1F1A'; g.fill(f); g.strokeStyle = '#2E0F0A'; g.lineWidth = 4; g.stroke(f); g.save(); g.clip(f); g.strokeStyle = '#F0C7B0'; g.lineWidth = U * .07; g.stroke(f); g.restore();
  relief.chemin(g, bord(0).map(([a, b]) => [vers(a), vers(b)] as const), false); g.strokeStyle = '#E8A24A'; g.lineWidth = U * .055; g.stroke();
}
function nationale(g: relief.Toile, x: number, y: number): void {
  const l = Array.from({ length: 13 }, (_, i) => { const t = -1.8 + (3.6 * i) / 12; return [vers(x + bruit(t * .8, 1.7, 12) * .5), vers(y + t)] as const; });
  for (const [e, c, tirets] of [[.3, 'rgb(40 24 14 / .75)', []], [.25, '#5B5560', []], [.025, '#FFE9B0', [U * .13, U * .1]]] as const) { relief.chemin(g, l, false); g.setLineDash([...tirets]); g.strokeStyle = c; g.lineWidth = e * U; g.stroke(); }
  g.setLineDash([]);
}
/** Des chemins de farine d'un village à l'autre, en partant de Grand-Étal. */
function chemins(g: relief.Toile, terres: readonly Pays[]): void {
  const village = (p: Pays): Point => { const v = p.lieux.find(l => l.role === 'village'); return v ? [v.x, v.y] : [3 * p.bloc![0], 3 * p.bloc![1]]; }, relies: Pays[] = [], reste = [...terres], l: (readonly [number, number])[][] = [];
  const depart = reste.findIndex(p => p.id === 'grand-etal');
  if (depart < 0) return;
  relies.push(...reste.splice(depart, 1));
  while (reste.length) {
    const i = reste.findIndex(p => relies.some(q => voisins(p, q)));
    if (i < 0) break;
    const p = reste.splice(i, 1)[0]!, q = relies.filter(k => voisins(p, k)).sort((a, b) => ecart(village(a), village(p)) - ecart(village(b), village(p)))[0]!, a = village(p), b = village(q), n = 16;
    relies.push(p);
    l.push(Array.from({ length: n + 1 }, (_, k) => { const t = k / n, pli = Math.sin(t * Math.PI) * .34; return [vers(a[0] + (b[0] - a[0]) * t + bruit(t * 3 + a[0], a[1] + b[1], 14) * pli), vers(a[1] + (b[1] - a[1]) * t + .12 + bruit(t * 3 + b[0], a[0] + b[1], 15) * pli)] as const; }));
  }
  for (const [e, c] of [[.095, 'rgb(74 38 12 / .5)'], [.06, '#FFF3D6']] as const) for (const k of l) { relief.chemin(g, k, false); g.strokeStyle = c; g.lineWidth = e * U; g.stroke(); }
}
const voisins = (p: Pays, q: Pays): boolean => Math.abs(p.bloc![0] - q.bloc![0]) + Math.abs(p.bloc![1] - q.bloc![1]) === 1;
const ecart = (a: Point, b: Point): number => Math.hypot(a[0] - b[0], a[1] - b[1]);

function abysse({ g, motif }: Pinceau, x: number, y: number): void {
  const f = tracer(tache(x + .05, y, 1.36, 21, .98, .2));
  for (const [l, c] of [[.5, 'rgb(255 250 230 / .45)'], [.34, 'rgb(150 88 24 / .25)'], [.2, 'rgb(255 252 240 / .8)']] as const) { g.strokeStyle = c; g.lineWidth = l * U; g.stroke(f); }
  g.save(); g.clip(f); g.fillStyle = motif('eau'); g.fillRect(vers(x - 2), vers(y - 2), 4 * U, 4 * U);
  const d = g.createRadialGradient(vers(x), vers(y), U * .2, vers(x), vers(y), U * 1.5); d.addColorStop(0, 'rgb(6 40 60 / .5)'); d.addColorStop(.7, 'rgb(20 110 120 / .2)'); d.addColorStop(1, 'rgb(190 240 225 / .5)'); g.fillStyle = d; g.fillRect(vers(x - 2), vers(y - 2), 4 * U, 4 * U);
  g.restore(); g.strokeStyle = 'rgb(20 60 70 / .7)'; g.lineWidth = 2.5; g.stroke(f);
}
function mer(g: relief.Toile): void {
  const al = creerAlea('mer');
  for (let k = 0; k < 46; k++) { const x = -8.6 + al.suivant() * 4.4, y = -8.6 + al.suivant() * 10.4; if (Math.hypot(x + 6, y) > 1.7) relief.vaguelette(g, vers(x), vers(y), U * (.2 + al.suivant() * .14), 'rgb(150 92 30 / .34)'); }
  for (let k = 0; k < 40; k++) { const a = al.suivant() * 6.28, x = Math.cos(a) * 9.4, y = Math.sin(a) * 9.4; if (Math.abs(x) < 8.7 && Math.abs(y) < 8.7) relief.vaguelette(g, vers(x), vers(y), U * .26, 'rgb(150 92 30 / .3)'); }
  relief.rose(g, vers(7.75), vers(-7.75), U * .82);
}
function iles(o: Pinceau, x: number, y: number): void {
  const { g, motif } = o, al = creerAlea('iles'), l = Array.from({ length: 9 }, (_, k) => ({ x: x - 1 + (k % 3) + (al.suivant() - .5) * .34, y: y - 1 + Math.floor(k / 3) + (al.suivant() - .5) * .3, r: .37 + al.suivant() * .1, k }));
  for (const i of l) { g.fillStyle = 'rgb(110 60 14 / .26)'; g.fill(tracer(tache(i.x + .1, i.y + .52, i.r * .92, i.k, .5))); }
  for (const i of l) for (const j of l) if ((j.k === i.k + 1 && i.k % 3 < 2) || j.k === i.k + 3) for (const [e, c] of [[.07, 'rgb(70 30 6 / .8)'], [.04, '#E09A34']] as const) { g.beginPath(); g.moveTo(vers(i.x), vers(i.y)); g.quadraticCurveTo(vers((i.x + j.x) / 2), vers((i.y + j.y) / 2 + .16), vers(j.x), vers(j.y)); g.strokeStyle = c; g.lineWidth = e * U; g.stroke(); }
  for (const i of l) {
    const dessus = tache(i.x, i.y, i.r, i.k, .62), bas: Point[] = [[i.x - i.r * .92, i.y + .04], [i.x - i.r * .5, i.y + i.r * .9], [i.x - i.r * .1, i.y + i.r * 1.35], [i.x + i.r * .16, i.y + i.r * 1.05], [i.x + i.r * .55, i.y + i.r * .8], [i.x + i.r * .94, i.y + .04]], f = tracer(bas), h = tracer(dessus);
    g.fillStyle = motif('craquele'); g.fill(f); const d = g.createLinearGradient(vers(i.x - i.r), 0, vers(i.x + i.r), 0); d.addColorStop(0, 'rgb(255 240 200 / .3)'); d.addColorStop(1, 'rgb(50 20 4 / .55)'); g.fillStyle = d; g.fill(f); g.strokeStyle = 'rgb(58 26 6 / .8)'; g.lineWidth = 3; g.stroke(f);
    g.fillStyle = motif('neige'); g.fill(h); g.strokeStyle = 'rgb(58 26 6 / .8)'; g.lineWidth = 3; g.stroke(h);
    g.save(); g.clip(h); g.translate(0, -3); g.strokeStyle = '#D98A2B'; g.lineWidth = 7; g.stroke(h); g.restore();
    recette(FLOTTANT).tas[0]![0](o, vers(i.x), vers(i.y + .02), al);
  }
}

/** Les reliefs d'un pays : quelques-uns par carte, des maisons au village, et sa curiosité. */
function garnir(o: Pinceau, p: Pays, debout: { y: number; dessiner(): void }[], dedans: (x: number, y: number) => boolean): void {
  const al = creerAlea(`reliefs/${p.id}`), { n, tas } = recette(p.id), [bx, by] = p.bloc!, libre: [number, number, number][] = [];
  const poser = (x: number, y: number, f: Relief) => { const graine = al.entier(1, 1e9); debout.push({ y, dessiner: () => f(o, vers(x), vers(y), creerAlea(graine)) }); };
  const curiosite = (x: number, y: number, rayon: number, h: number, f: (g: relief.Toile, x: number, y: number, s: number, al: Alea) => void) => { libre.push([x, y - h * .3, rayon]); poser(x, y, r(h, (q, a, b, t, k) => f(q.g, a, b, t, k))); };
  if (p.id === 'grand-etal') curiosite(3 * bx, 3 * by + .3, .58, .9, (_, x, y, h, k) => { s('maison-normande', .92)(o, x, y - h * .18, k); for (const d of [-.44, .44]) s('etal', .36)(o, x + d * U, y + (d > 0 ? -.05 : .04) * U, k); });
  if (p.id === 'pointe-de-brie') curiosite(-4.98, -2.95, .4, .86, relief.phare);
  if (p.id === 'sables-d-olonne') curiosite(3 * bx - .1, 3 * by + .3, .66, .86, relief.conserves);
  if (p.id === 'mont-saint-miche') curiosite(3 * bx - .15, 3 * by + .42, .95, 1.42, relief.abbaye);
  if (p.id === LARGE) for (const [role, rayon, h, f] of [['village', .7, .62, relief.theiere], ['remarquable', .7, .5, relief.scones]] as const) { const v = p.lieux.find(q => q.role === role); if (v) curiosite(v.x, v.y + .2, rayon, h, f); }
  if (p.id === 'lac-tose') libre.push([3 * bx + .1, 3 * by + .1, .98]);
  if (p.id === 'gorges-du-lardon') libre.push([3 * bx, 3 * by - 1, .2], [3 * bx, 3 * by, .2], [3 * bx, 3 * by + 1, .2]);
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
    const x = 3 * bx + i, y = 3 * by + j, village = p.lieux.find(l => l.x === x && l.y === y)?.role === 'village';
    if (village && p.id === LARGE) continue;
    if (village) { for (const [dx, dy] of [[-.24, -.02], [.24, .02], [0, .3]] as const) poser(x + dx, y + dy, p.id === ENGLOUTI ? tas[0]![0] : s('maison-normande', .4, p.id === 'faubourguignons' ? '#A8503A' : undefined)); continue; }
    for (let k = 0; k < n; k++) {
      const px = x + (((k % 3) - 1) * .32 + (al.suivant() - .5) * .24), py = y + ((Math.floor(k / 3) + .5) / Math.ceil(n / 3) - .5) * .78 + .12 + (al.suivant() - .5) * .2;
      if (!dedans(px, py) || libre.some(([a, b, d]) => Math.hypot(a - px, (b - py) * 1.25) < d)) continue;
      poser(px, py, al.pondere(tas.map(([valeur, poids]) => ({ valeur, poids })))!);
    }
  }
}

/** La vapeur qui cache les cartes jamais vues : on devine le pays dessous. Toile deux fois plus petite, elle est floue de nature. */
export function embrumer(liste: readonly Pays[], vues: ReadonlySet<string>): HTMLCanvasElement {
  const c = toile(COTE / 2), g = c.getContext('2d')!, al = creerAlea('vapeur'), u = U / 2, cachees: Point[] = [];
  const bouffee = (x: number, y: number, etapes: readonly (readonly [number, string])[]) => { const b = toile(128), k = b.getContext('2d')!, d = k.createRadialGradient(x, y, 2, 64, 64, 64); for (const [t, coul] of etapes) d.addColorStop(t, coul); k.fillStyle = d; k.fillRect(0, 0, 128, 128); return b; };
  const voile = bouffee(64, 64, [[0, 'rgb(252 239 210 / .62)'], [.5, 'rgb(250 236 206 / .5)'], [1, 'rgb(248 232 200 / 0)']]), clair = bouffee(46, 40, [[0, 'rgb(255 254 249 / .72)'], [.5, 'rgb(252 246 232 / .34)'], [1, 'rgb(250 242 224 / 0)']]), sombre = bouffee(64, 72, [[0, 'rgb(206 164 108 / .3)'], [1, 'rgb(206 164 108 / 0)']]);
  for (const p of liste) if (p.bloc) for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
    const x = 3 * p.bloc[0] + i, y = 3 * p.bloc[1] + j, l = p.lieux.find(q => q.x === x && q.y === y);
    if (!l || !vues.has(l.id)) cachees.push([x, y]);
  }
  const poser = (b: HTMLCanvasElement, x: number, y: number, r2: number) => g.drawImage(b, vers(x) / 2 - r2, vers(y) / 2 - r2, r2 * 2, r2 * 2);
  for (const [x, y] of cachees) for (const [a, b] of [[-.25, -.25], [.25, -.25], [-.25, .25], [.25, .25]] as const) poser(voile, x + a, y + b, u * .62);
  for (let n = 0; n < 3; n++) for (const [x, y] of cachees) {
    const a = x + (al.suivant() - .5) * .8, b = y + (al.suivant() - .5) * .8, r2 = u * (.2 + al.suivant() * .36);
    poser(sombre, a + .05, b + .09, r2 * 1.1); poser(clair, a, b, r2);
  }
  return c;
}

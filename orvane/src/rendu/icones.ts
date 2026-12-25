// Les icônes de l'interface HTML : objets (recolorés selon leur fiche), sorts, menus, monstres, artisans.
// Chaque fonction rend tout de suite un <canvas> à insérer ; le dessin y apparaît dès que son atlas est chargé.
import { artisanDePnj, dessinPret, dessinerArtisan, type ArtisanVu, type DessinArtisan } from './artisan';
import plan from './atlas.json';
import { couleur, recolorier, POUR_ICONES, type Couleur } from './recolore';
import type { DessinPnj, ObjetDef, SortDef } from '../types/contenu';

type Place = [number, number, number, number, number, number];
const PLAN = plan as unknown as Record<string, { l: number; h: number; i: Record<string, Place> }>;
const ou = new Map<string, string>();
for (const [atlas, a] of Object.entries(PLAN)) for (const n of Object.keys(a.i)) if (/^[isupho]:/.test(n) || /^(c-|commis)/.test(atlas)) ou.set(n, atlas);

/** Les décors, qui ne servent au HTML que de loin en loin. */
const ouDecors = new Map<string, string>();
for (const [atlas, a] of Object.entries(PLAN)) if (/^(d-|curiosites|communs$|recoltes$)/.test(atlas)) for (const n of Object.keys(a.i)) ouDecors.set(n, atlas);

const RACINE = './ressources/atlas/';
const feuilles = new Map<string, Promise<HTMLImageElement | null>>();
/** L'image d'un atlas, pour le HTML (chargée une fois). */
export function feuille(atlas: string): Promise<HTMLImageElement | null> {
  let p = feuilles.get(atlas);
  if (!p) feuilles.set(atlas, (p = new Promise(fini => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => fini(img);
    img.onerror = () => { console.warn(`Atlas absent : ${atlas}`); feuilles.delete(atlas); fini(null); };
    img.src = `${RACINE}${atlas}.webp`;
  })));
  return p;
}

export interface OptionsIcone { miroir?: boolean; classe?: string }

function toile(taille: number, classe = ''): HTMLCanvasElement {
  const c = document.createElement('canvas'), d = Math.min(3, Math.max(1, window.devicePixelRatio || 1));
  c.width = c.height = Math.round(taille * d);
  c.style.width = c.style.height = `${taille}px`;
  c.className = `icone ${classe}`.trim();
  c.setAttribute('aria-hidden', 'true');
  return c;
}

/** Dessine une source au centre d'une toile carrée, sans la déformer. marge : la part de la toile qu'elle remplit. */
function centrer(c: HTMLCanvasElement, src: CanvasImageSource, x: number, y: number, w: number, h: number, miroir = false, marge = .96): void {
  const g = c.getContext('2d')!, k = Math.min(c.width / w, c.height / h) * marge, l = w * k, t = h * k;
  g.imageSmoothingQuality = 'high';
  if (miroir) { g.translate(c.width, 0); g.scale(-1, 1); }
  g.drawImage(src, x, y, w, h, (c.width - l) / 2, (c.height - t) / 2, l, t);
}

// --- Réserve d'icônes recolorées -------------------------------------------------------------------------------------
const reserve = new Map<string, HTMLCanvasElement>();
const RESERVE_MAX = 260;
async function peinte(nom: string, c1: Couleur | null, c2: Couleur | null): Promise<HTMLCanvasElement | null> {
  const cle = `${nom}|${c1}|${c2}`, deja = reserve.get(cle);
  if (deja) { reserve.delete(cle); reserve.set(cle, deja); return deja; }
  const atlas = ou.get(nom) ?? ouDecors.get(nom), img = atlas ? await feuille(atlas) : null;
  if (!atlas || !img) return null;
  const encore = reserve.get(cle);
  if (encore) return encore;
  const [x, y, w, h] = PLAN[atlas]!.i[nom]!, c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d', { willReadFrequently: true })!;
  g.drawImage(img, x, y, w, h, 0, 0, w, h);
  if (c1 || c2) {
    const d = g.getImageData(0, 0, w, h);
    recolorier(d.data, c1, c2, POUR_ICONES);
    g.putImageData(d, 0, 0);
  }
  reserve.set(cle, c);
  if (reserve.size > RESERVE_MAX) reserve.delete(reserve.keys().next().value!);
  return c;
}

/** Ce décor est-il peint ? */
export const decorPeint = (id: string): boolean => ouDecors.has(id);
/**
 * Un décor du monde : « curio-poireau », « pommier »… `silhouette` : on ne l'a encore jamais vu.
 * Les planches des pays pèsent lourd : on garde la découpe, et on lâche la planche.
 */
export function iconeDecor(id: string, taille = 64, o: OptionsIcone & { silhouette?: boolean } = {}): HTMLCanvasElement {
  const c = toile(taille, o.classe), atlas = ouDecors.get(id);
  void peinte(id, null, null).then(i => {
    if (atlas) setTimeout(() => feuilles.delete(atlas), 3000);
    if (!i) { manquante(c); return; }
    centrer(c, i, 0, 0, i.width, i.height, o.miroir);
    if (o.silhouette) { const g = c.getContext('2d')!; g.globalCompositeOperation = 'source-in'; g.fillStyle = '#5C4A33'; g.fillRect(0, 0, c.width, c.height); }
  });
  return c;
}

/** L'image d'un objet, dans ses couleurs, prête à être posée dans le monde (une par forme et par paire de couleurs). */
export const objetPeint = (forme: string, couleurs: readonly [string, string?]): Promise<HTMLCanvasElement | null> => {
  const c1 = couleur(couleurs[0]);
  return peinte(`i:${forme}`, c1, couleurs[1] ? couleur(couleurs[1]) : seconde(c1));
};

function manquante(c: HTMLCanvasElement): void {
  const g = c.getContext('2d')!;
  g.fillStyle = '#7A6A52'; g.font = `700 ${c.height * .6}px serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText('?', c.width / 2, c.height * .54);
}

/** Couleur 2 de repli : une ombre chaude de la première, pour les objets à une seule couleur. */
const seconde = (c: Couleur): Couleur => [c[0] * .55 + 20, c[1] * .5 + 14, c[2] * .48 + 12];

/** Icône d'un objet du contenu. */
export function iconeObjet(def: Pick<ObjetDef, 'icone' | 'equipement'> | { icone: { forme: string; couleurs: string[] }; equipement?: undefined }, taille = 48, o: OptionsIcone = {}): HTMLCanvasElement {
  // Une mascotte, une monture : son portrait dit tout
  const bete = def.equipement?.mascotte?.dessin ?? def.equipement?.monture?.dessin;
  if (bete && portraitExiste(bete)) return portraitMonstre(bete, taille, o);
  const c = toile(taille, o.classe), { forme, couleurs } = def.icone, c1 = couleur(couleurs[0]), c2 = couleurs[1] ? couleur(couleurs[1]) : seconde(c1);
  // Les toques et les ustensiles sont peints avec les habits.
  const nom = [`i:${forme}`, `o:${forme}`, `h:${forme}-avant`].find(n => ou.has(n)) ?? `i:${forme}`;
  void peinte(nom, c1, c2).then(i => i ? centrer(c, i, 0, 0, i.width, i.height, o.miroir) : manquante(c));
  return c;
}

/** Icône d'interface : 'coeur', 'el-feu', 'ui-ble', 'menu-sac'… */
export function iconeUi(nom: string, taille = 24, o: OptionsIcone = {}): HTMLCanvasElement {
  const c = toile(taille, o.classe);
  void peinte(`u:${nom}`, null, null).then(i => i ? centrer(c, i, 0, 0, i.width, i.height, o.miroir) : manquante(c));
  return c;
}

const ELEMENTS: Record<string, string> = { F: 'el-feu', E: 'el-eau', T: 'el-terre', S: 'el-air', C: 'el-eclair', N: 'el-neutre' };
/** Icône d'un élément (F, E, T, S, C ou N). */
export const iconeElement = (e: string, taille = 20, o: OptionsIcone = {}): HTMLCanvasElement => iconeUi(ELEMENTS[e] ?? 'el-neutre', taille, o);

/** Le dessin d'un sort de monstre, déduit de ses effets et de son nom. */
function dessinDeMonstre(s: SortDef): string {
  const n = (s as { icone?: string }).icone;
  if (n && ou.has(`s:${n}`)) return n;
  const t = `${s.id} ${s.nom}`.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  const mots: [RegExp, string][] = [
    [/griff|taill|coup de lame|lacer/, 'griffes'], [/mors|croc|mord|dent|croq/, 'morsure'], [/charge|corne|ruee|fonce|belier/, 'charge'], [/crach|glu|bave|eclabou/, 'crachat'],
    [/cri|hurl|chant|bele|meugl|cor\b|klaxon|sirene/, 'cri'], [/venin|poison|moisi|rance|toxi/, 'venin'], [/racine|liane|filet|enlac|toile/, 'racines'], [/carapace|coquille|armure|bouclier|croute/, 'carapace'],
    [/soin|panse|reconfort|remont/, 'soin'], [/renfort|appel|ralli/, 'renfort'], [/regard|oeil|hypno|fascin/, 'regard'], [/queue|fouet|balay/, 'queue'], [/bond|saut|plong/, 'bond'], [/gel|glace|givre|neige|froid/, 'gel'],
    [/eclair|etincel|foudre|court-circuit|neon|decharge/, 'etincelle'], [/jet|lance|projet|tir|bombard|caillou/, 'jet']
  ];
  for (const [r, d] of mots) if (r.test(t)) return d;
  const e = new Set(s.effets.map(x => (x as { type: string }).type));
  if (e.has('soin')) return 'soin';
  if (e.has('bouclier')) return 'carapace';
  if (e.has('invocation') || e.has('bonus')) return 'renfort';
  if (e.has('bond') || e.has('teleport')) return 'bond';
  return s.rayon.max > 1 ? ({ F: 'jet', E: 'crachat', T: 'jet', S: 'cri', C: 'etincelle', N: 'jet' } as Record<string, string>)[s.element] ?? 'jet' : 'griffes';
}

/** Icône d'un sort. Une déclinaison reprend le dessin de son sort de base, retourné (l'interface ajoute son repère). */
export function iconeSort(s: SortDef, taille = 48, o: OptionsIcone = {}): HTMLCanvasElement {
  const c = toile(taille, o.classe);
  // Les deux recettes d'une page de famille ont chacune leur dessin
  const famille = !s.classe && (s.emplacement ?? 0) > 16;
  // Coup d'outil et mains nues : pas d'emplacement dans le grimoire
  const nom = famille ? `s:${s.id.replace('.', '-')}` : s.classe && s.emplacement ? `s:${s.classe}-${s.emplacement}` : s.classe || /outil|mains-nues/.test(s.id) ? 'u:ui-epee' : `s:${dessinDeMonstre(s)}`;
  void peinte(ou.has(nom) ? nom : 's:griffes', null, null).then(i => i ? centrer(c, i, 0, 0, i.width, i.height, o.miroir ?? (!famille && !!s.declinaisonDe)) : manquante(c));
  return c;
}

/** Portrait d'un monstre ou d'un boss (petit atlas à part, léger). */
export function portraitMonstre(id: string, taille = 64, o: OptionsIcone & { silhouette?: boolean } = {}): HTMLCanvasElement {
  const c = toile(taille, o.classe), nom = imageDuPortrait(id);
  void (nom ? peinte(nom, null, null) : Promise.resolve(null)).then(i => {
    if (!i) return manquante(c);
    centrer(c, i, 0, 0, i.width, i.height, o.miroir);
    if (o.silhouette) { const g = c.getContext('2d')!; g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-in'; g.fillStyle = '#3B2F22'; g.fillRect(0, 0, c.width, c.height); }
  });
  return c;
}

/** L'image qui sert de portrait à une créature : le sien, sinon la créature entière. */
const imageDuPortrait = (id: string): string | null => (ou.has(`p:${id}`) ? `p:${id}` : ou.has(id) ? id : null);
/** Le portrait seul, tel qu'il est peint : à poser dans un cadre. */
export const portraitPeint = (id: string): Promise<HTMLCanvasElement | null> => { const nom = imageDuPortrait(id); return nom ? peinte(nom, null, null) : Promise.resolve(null); };
/** Cette créature a-t-elle de quoi faire un portrait ? */
export const portraitExiste = (id: string): boolean => imageDuPortrait(id) !== null;

/** 'buste' (par défaut) : tête et épaules ; 'entier' : de la tête aux pieds. */
export interface OptionsPortrait extends OptionsIcone { cadrage?: 'buste' | 'entier'; dos?: boolean }

/** Portrait d'un artisan avec sa tenue, équipement visible compris. */
export function portraitArtisan(a: ArtisanVu, taille = 96, o: OptionsPortrait = {}): HTMLCanvasElement {
  const c = toile(taille, o.classe), entier = o.cadrage === 'entier', f = c.height / (entier ? 310 : 145), vue = { dos: o.dos, echelle: f <= 1 ? .62 : f <= 1.75 ? 1 : 1.5 };
  const poser = (d: DessinArtisan | null) => { if (!d) manquante(c); else if (entier) centrer(c, d.toile, 0, 0, d.toile.width, d.toile.height, o.miroir); else centrer(c, d.toile, d.buste.x, d.buste.y, d.buste.c, d.buste.c, o.miroir, 1); };
  const pret = dessinPret(a, vue);
  if (pret) poser(pret); else void dessinerArtisan(a, vue).then(poser);
  return c;
}

/** Portrait d'un habitant : sa peinture à lui s'il en a une, sinon un artisan dans sa tenue. */
export function portraitPnj(d: DessinPnj, taille = 96, o: OptionsPortrait = {}): HTMLCanvasElement {
  const id = d.id;
  if (!id || !ou.has(id)) return portraitArtisan(artisanDePnj(d), taille, o);
  const c = toile(taille, o.classe);
  void peinte(id, null, null).then(i => {
    if (!i) return manquante(c);
    if (o.cadrage === 'entier' || i.width > i.height * .92) return centrer(c, i, 0, 0, i.width, i.height, o.miroir);
    // quelqu'un debout : un carré autour de la tête
    const cote = i.height * .64, p = i.getContext('2d')!.getImageData(0, 0, i.width, Math.round(i.height * .36)).data;
    let s = 0, n = 1;
    for (let k = 3; k < p.length; k += 4) if (p[k]! > 128) { s += (k >> 2) % i.width; n++; }
    centrer(c, i, s / n - cote / 2, -cote * .05, cote, cote, o.miroir, 1);
  });
  return c;
}

/** Noms des icônes disponibles, pour la page d'essai. */
export const nomsIcones = (prefixe: string): string[] => [...ou.keys()].filter(n => n.startsWith(prefixe)).map(n => n.slice(prefixe.length));

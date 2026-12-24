// La boussole de quête : un médaillon au bord de l'écran, dont la pointe montre où aller. On le touche, et l'artisan y marche.
import '../styles/boussole.css';
import { h, remplacer, type Enfant } from '../dom';
import { fr } from '../composants';
import { type Cadre, type Point, place, placeDuMot, seVoit } from './boussole-place';
import { poserAttribut, poserTexte } from './outils';

export interface Repere {
  /** Change quand la cible change : le médaillon se redessine et redit son mot. */
  cle: string;
  /** Où l'on va, en deux ou trois mots. */
  texte: string;
  /** Ce que fait le toucher, pour qui écoute l'écran ; d'ordinaire « y aller ». */
  geste?: string;
  /** L'objectif de l'étape qu'il sert, quand il en reste plusieurs : la tuile de quête montre le même. */
  objectif?: number;
  image: () => Enfant;
  aller(): void;
}

const SVG = 'http://www.w3.org/2000/svg', NULLE = { x: NaN, y: NaN, angle: NaN, cote: '', glisse: NaN, large: NaN };
/** Combien de temps le mot se lit avant de laisser la place au paysage, en millisecondes. */
const MOT = 6000;
let piece: { racine: HTMLElement; image: HTMLElement; mot: HTMLElement } | null = null, repere: Repere | null = null, dit = 0, vu = NULLE;
let prevenir: () => void = () => {}, lu: { cadre: Cadre; a: number } | null = null, taille: { l: number; h: number } | null = null;

/** Une goutte de laiton : ronde derrière, pointue devant. */
function pointe(): SVGElement {
  const s = document.createElementNS(SVG, 'svg'), p = document.createElementNS(SVG, 'path');
  s.setAttribute('viewBox', '-44 -44 88 88'); s.setAttribute('class', 'boussole__pointe'); s.setAttribute('aria-hidden', 'true');
  p.setAttribute('d', 'M43 0 L23 -16 A 28 28 0 1 0 23 16 Z');
  s.append(p);
  return s;
}
/** Le bouton : le HUD d'exploration le tient, il disparaît avec lui. `change` : la boussole sert un autre objectif. */
export function creerBoussole(change: () => void): HTMLElement {
  const image = h('span.boussole__rond'), mot = h('span.boussole__mot', { 'aria-hidden': 'true' }), tour = h('span.boussole__tour');
  tour.append(pointe());
  const racine = h('button.boussole', { type: 'button', hidden: true, data: { cle: 'boussole' }, onclick: () => repere?.aller() }, tour, image, mot);
  clearTimeout(dit);
  piece = { racine, image, mot }; repere = null; prevenir = change; vu = NULLE; lu = null; taille = null;
  return racine;
}

export const objectifVise = (): number | undefined => repere?.objectif;
/** Montre ce repère, ou l'enlève. */
export function montrerRepere(r: Repere | null): void {
  const neuf = r?.cle !== repere?.cle, autre = r?.objectif !== repere?.objectif;
  repere = r;
  if (autre) prevenir();
  if (!piece) return;
  if (!r) { piece.racine.hidden = true; return; }
  if (!neuf) return;
  const { racine, image, mot } = piece;
  remplacer(image, r.image());
  poserTexte(mot, fr(r.texte)); poserAttribut(racine, 'aria-label', fr(`${r.texte} : ${r.geste ?? 'y aller'}`));
  vu = NULLE; taille = null;
  clearTimeout(dit); racine.dataset.mot = 'oui'; dit = window.setTimeout(() => { delete racine.dataset.mot; }, MOT);
}

/** Ce que les plaques du haut et l'étagère laissent libre, relu deux fois par seconde au plus : mesurer la page coûte cher. */
function cadreLibre(racine: HTMLElement, t: number): Cadre {
  if (lu && t - lu.a < 500) return lu.cadre;
  const cadre: Cadre = { gauche: 0, haut: 0, droite: innerWidth, bas: innerHeight };
  for (const e of racine.parentElement?.querySelectorAll<HTMLElement>('.profil, .lieu, .suivi, .barre') ?? []) {
    const b = e.getBoundingClientRect();
    if (!b.width || !b.height) continue;
    if (!e.classList.contains('barre')) cadre.haut = Math.max(cadre.haut, b.bottom);
    else if (b.width > b.height) cadre.bas = Math.min(cadre.bas, b.top); else cadre.droite = Math.min(cadre.droite, b.left);
  }
  lu = { cadre, a: t };
  return cadre;
}
/** Suit la cible à chaque image, et n'écrit que ce qui a bougé. `seMontre` : la cible porte déjà un signe, le médaillon s'efface quand on la voit. */
export function suivreRepere(cible: Point, t: number, seMontre: boolean): void {
  if (!piece || !repere) return;
  const { racine, mot } = piece, c = cadreLibre(racine, t), p = place(cible, c), cache = seMontre && seVoit(cible, c);
  if (racine.hidden !== cache) racine.hidden = cache;
  if (cache) return;
  // Le mot se mesure une fois, à sa largeur naturelle ; ensuite seule sa place change
  if (!taille?.l) { mot.style.maxWidth = ''; taille = { l: mot.offsetWidth, h: mot.offsetHeight }; }
  const x = Math.round(p.x * 2) / 2, y = Math.round(p.y * 2) / 2, angle = Math.round(p.angle), m = placeDuMot(p, c, taille.l, taille.h), { cote } = m, glisse = Math.round(m.glisse), large = m.place < taille.l ? Math.floor(m.place) : NaN;
  if (x !== vu.x || y !== vu.y) racine.style.transform = `translate(${x}px, ${y}px)`;
  if (angle !== vu.angle) racine.style.setProperty('--angle', `${angle}deg`);
  if (cote !== vu.cote) racine.dataset.cote = cote;
  if (glisse !== vu.glisse) mot.style.transform = glisse ? `translateX(${glisse}px)` : '';
  if (!Object.is(large, vu.large)) mot.style.maxWidth = large ? `${large}px` : '';
  vu = { x, y, angle, cote, glisse, large };
}

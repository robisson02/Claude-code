// Où se cache un secret : le décor de la carte qui porte son nom, sinon une case choisie pour le signe. Toujours la même pour une même carte.
import { D } from '../donnees';
import { creerAlea } from '../noyau/alea';
import { image } from '../rendu/images';
import { partCachee, poserDecors } from '../rendu/pose';
import type { CarteJouable } from '../types/api';
import type { Case } from '../types/commun';
import type { SecretDef } from '../types/contenu';

export interface PoseSecret {
  def: SecretDef;
  /** La case du signe (la plus proche du joueur si c'est un grand décor). */
  case: Case;
  emprise: [number, number];
  /** Rang du décor de la carte qui sert de signe ; -1 si l'image est posée à part. */
  decor: number;
  /** Les cases d'où l'on touche le signe, les mieux placées d'abord. */
  acces: Case[];
}

const VOISINES: readonly Case[] = [[1, 0], [0, 1], [-1, 0], [0, -1]], AUTOUR: readonly Case[] = [...VOISINES, [1, 1], [-1, 1], [1, -1], [-1, -1]];
/** La taille d'un signe posé à part, en unités monde : un objet de sac fait celle d'un panier, une image peinte garde la sienne, sans dépasser un artisan. */
export const HAUT_SIGNE = { objet: 30, peint: 92 };
export function tailleSigne(def: SecretDef): [number, number] {
  const im = def.couleurs ? undefined : image(def.signe);
  if (!im) return [HAUT_SIGNE.objet, HAUT_SIGNE.objet];
  const h = Math.min(im.h / 3.2, HAUT_SIGNE.peint);
  return [im.w / im.h * h, h];
}
const cle = (x: number, y: number): number => y * 64 + x;
export const ecart = (p: Pick<PoseSecret, 'case' | 'emprise'>, [x, y]: Case): number =>
  Math.max(0, x - p.case[0], p.case[0] - p.emprise[0] + 1 - x) + Math.max(0, y - p.case[1], p.case[1] - p.emprise[1] + 1 - y);

/** Les cases tout autour d'un décor, celles de devant d'abord. */
export function autourDe({ case: [x, y], emprise: [l, h] }: Pick<PoseSecret, 'case' | 'emprise'>): Case[] {
  const tour: Case[] = [];
  for (let i = 0; i < l; i++) tour.push([x - i, y + 1], [x - i, y - h]);
  for (let j = 0; j < h; j++) tour.push([x + 1, y - j], [x - l, y - j]);
  return tour;
}
/** Vérifie d'une case qu'on peut y marcher depuis le départ de la carte. */
export function aPied(c: CarteJouable): (q: Case) => boolean { const sol = parcourir(c); return ([x, y]) => sol.has(cle(x, y)); }
/** Les cases où l'on peut marcher depuis le départ de la carte. */
function parcourir(c: CarteJouable, sauf: (x: number, y: number) => boolean = () => false): Set<number> {
  const vues = new Set<number>([cle(...c.depart)]), file: Case[] = [c.depart];
  for (let i = 0; i < file.length; i++) for (const [a, b] of VOISINES) {
    const x = file[i]![0] + a, y = file[i]![1] + b;
    if (c.terrain[y]?.[x] !== 'sol' || vues.has(cle(x, y)) || sauf(x, y)) continue;
    vues.add(cle(x, y)); file.push([x, y]);
  }
  return vues;
}

export function placerSecrets(c: CarteJouable, defs: readonly SecretDef[]): PoseSecret[] {
  const poses: PoseSecret[] = [], vus = poserDecors(c), sol = parcourir(c), libre = (x: number, y: number): boolean => sol.has(cle(x, y));
  const pris: Case[] = [...c.pnj.map(p => p.case), ...c.recoltes.flatMap(r => [r.case, ...(r.eau ? [r.eau] : [])]), ...c.passages.flatMap(p => [p.case, p.acces]), c.depart];
  const bords = c.sorties.flatMap(s => s.cases), loin = (l: readonly Case[], x: number, y: number, d: number): boolean => l.every(([a, b]) => Math.abs(a - x) + Math.abs(b - y) >= d);
  const acces = (p: Pick<PoseSecret, 'case' | 'emprise'>): Case[] => autourDe(p).filter(q => libre(...q));
  /** Le tour complet se fait à pied, collé au signe. */
  const seTourne = ([x, y]: Case, [l, h]: [number, number]): boolean => {
    for (let i = -l; i <= 1; i++) for (let j = -h; j <= 1; j++) if ((i === -l || i === 1 || j === -h || j === 1) && !libre(x + i, y + j)) return false;
    return true;
  };
  for (const def of defs) {
    const [l, h] = tailleSigne(def), cachee = (q: Case): number => partCachee(vus, c, q, l, h);
    // Le décor de ce nom : bien en vue, puis le plus grand, puis le plus central
    const rang = c.decors.map((d, i) => ({ d, i })).filter(({ d }) => !def.visible && d.id === def.signe)
      .map(({ d, i }) => ({ d, i, tour: acces({ case: d.case, emprise: d.emprise ?? [1, 1] }) })).filter(o => o.tour.length && (def.geste.type !== 'tourner' || seTourne(o.d.case, o.d.emprise ?? [1, 1])))
      .sort((a, b) => Math.round(cachee(a.d.case) * 2) - Math.round(cachee(b.d.case) * 2) || aire(b.d.emprise) - aire(a.d.emprise) || centre(c, a.d.case) - centre(c, b.d.case))[0];
    if (rang) { poses.push({ def, case: rang.d.case, emprise: rang.d.emprise ?? [1, 1], decor: rang.i, acces: rang.tour }); continue; }
    const alea = creerAlea(`secret/${def.id}`), pres = def.pres ? c.decors.filter(d => d.id === def.pres).map(d => ({ case: d.case, emprise: d.emprise ?? [1, 1] as [number, number] })) : [];
    let mieux: Case | null = null, note = -Infinity;
    for (let y = 1; y < c.hauteur - 1; y++) for (let x = 1; x < c.largeur - 1; x++) {
      if (!libre(x, y) || AUTOUR.filter(([a, b]) => libre(x + a, y + b)).length < (def.geste.type === 'tourner' ? 8 : 7) || !loin(pris, x, y, 3) || !loin(poses.map(p => p.case), x, y, 5) || !loin(bords, x, y, 4)) continue;
      const n = alea.suivant() * 4 - cachee([x, y]) * 45 - centre(c, [x, y]) * 0.12 + Math.min(12, Math.abs(x - c.depart[0]) + Math.abs(y - c.depart[1])) * 0.25 - (loin(c.groupes.map(g => g.maison), x, y, 4) ? 0 : 3)
        - (pres.length ? Math.min(...pres.map(p => Math.abs(ecart(p, [x, y]) - 2))) * 4 : 0);
      if (n > note) { note = n; mieux = [x, y]; }
    }
    if (mieux) { poses.push({ def, case: mieux, emprise: [1, 1], decor: -1, acces: acces({ case: mieux, emprise: [1, 1] }) }); pris.push(mieux); }
  }
  return poses;
}
const aire = (e: [number, number] | undefined): number => (e ? e[0] * e[1] : 1);
const centre = (c: CarteJouable, [x, y]: Case): number => Math.abs(x - c.largeur / 2) + Math.abs(y - c.hauteur / 2);

/** Les secrets de cette carte, à leur place. */
export const secretsDe = (c: CarteJouable): PoseSecret[] => { const l = D.tout.secrets.filter(s => s.carte === c.id); return l.length ? placerSecrets(c, l) : []; };

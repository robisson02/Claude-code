// Où se pose la boussole de quête : un peu de géométrie, sans rien dessiner.
export interface Point { x: number; y: number }
export interface Cadre { gauche: number; haut: number; droite: number; bas: number }

/** Rayon du médaillon, ce qu'on lui laisse d'air au bord, et ce qui le sépare de la cible quand on la voit. */
export const RAYON = 28;
const AIR = 16, ECART = 20;

/** Ce qui sépare le mot du médaillon, et du bord de l'écran. */
const JOUR = 8, BORD = 6;

/** La cible est à l'écran, même tout au bord. */
export const seVoit = (p: Point, c: Cadre): boolean => p.x > c.gauche + 12 && p.x < c.droite - 12 && p.y > c.haut + 8 && p.y < c.bas - 24;

/** Au-dessus de la cible si on la voit, sinon au bord du cadre, dans sa direction. L'angle est en degrés : 0 vers la droite, 90 vers le bas. */
export function place(cible: Point, c: Cadre): Point & { angle: number; surPlace: boolean } {
  const g = c.gauche + RAYON + AIR, d = Math.max(g, c.droite - RAYON - AIR), h = c.haut + RAYON + AIR, b = Math.max(h, c.bas - RAYON - AIR), dessus = cible.y - RAYON - ECART;
  if (cible.x >= g && cible.x <= d && dessus >= h && dessus <= b) return { x: cible.x, y: dessus, angle: 90, surPlace: true };
  const mx = (g + d) / 2, my = (h + b) / 2, dx = cible.x - mx, dy = cible.y - my;
  const k = Math.min(1, dx ? (d - g) / 2 / Math.abs(dx) : 1, dy ? (b - h) / 2 / Math.abs(dy) : 1), x = mx + dx * k, y = my + dy * k;
  return { x, y, angle: Math.atan2(cible.y - y, cible.x - x) * 180 / Math.PI, surPlace: false };
}

export type Cote = 'dessus' | 'droite' | 'gauche';
/** Où s'écrit le mot, de `l` sur `h` : au-dessus du médaillon posé sur sa cible, glissé pour rester à l'écran ; sinon du côté le plus large, sans dépasser `place`. */
export function placeDuMot(p: Point & { surPlace: boolean }, c: Cadre, l: number, h: number): { cote: Cote; glisse: number; place: number } {
  const largeur = c.droite - c.gauche, aDroite = p.x > (c.gauche + c.droite) / 2;
  if (p.surPlace && l + 2 * BORD <= largeur && p.y - RAYON - JOUR - h >= c.haut) return { cote: 'dessus', glisse: Math.min(Math.max(p.x, c.gauche + BORD + l / 2), c.droite - BORD - l / 2) - p.x, place: largeur - 2 * BORD };
  return { cote: aDroite ? 'droite' : 'gauche', glisse: 0, place: (aDroite ? p.x - c.gauche : c.droite - p.x) - RAYON - JOUR - BORD };
}

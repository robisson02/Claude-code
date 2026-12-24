// Ce qui vit sur les cases habillées : flammèches, bulles, mottes, volutes, et les petits objets posés là (plat sous cloche, miche, pousse…).
// Chaque dessin ne dépend que de l'heure : rien à faire avancer, rien à ranger ; tout part en un seul appel de dessin.
import type * as Phaser from 'phaser';
import { CADRES, cadre } from './formes';
import { ARDENT, type Crayon, Feuille, LUEUR, MATIERE, PEINT } from './lot';

export type Dessin = 'flamme' | 'motte' | 'brin' | 'bulle' | 'ride' | 'etincelle' | 'plume' | 'fumerolle' | 'givre' | 'poussiere' | 'plat' | 'miche' | 'pousse' | 'butte' | 'butte-ouverte' | 'cordon' | 'prix' | 'brique' | 'lettre' | 'lanterne' | 'lanterne-eteinte' | 'colis' | 'coeur' | `courant-${'est' | 'sud' | 'ouest' | 'nord'}`;
export interface Bibelot { dessin: Dessin; x: number; y: number; taille: number; phase: number; teinte: number; /** Distance au milieu, en cases : il arrive avec la matière. */ loin: number }
/** Un lot de bibelots. `presence` : de 0 à 1 ; `front` : jusqu'où la matière s'est étalée, en cases. */
export interface Etalage { readonly bibelots: readonly Bibelot[]; readonly presence: number; readonly front: number }

const N = (n: string): number => cadre(n);
const FORME = { halo: N('halo'), point: N('point'), flamme: N('fx-flamme'), bulle: N('bulle'), anneau: N('anneau'), eclat: N('eclat'), plume: N('plume'), feuille: N('feuille'), a: N('volute-a'), b: N('volute-b'), c: N('volute-c'), m1: N('miette-a'), m2: N('miette-b'), m3: N('miette-c') };
const VOLUTES = [FORME.a, FORME.b, FORME.c], MIETTES = [FORME.m1, FORME.m2, FORME.m3], OBJETS = new Map<Dessin, number>([...(['plat', 'miche', 'pousse', 'butte', 'butte-ouverte', 'cordon', 'prix', 'brique', 'lettre', 'lanterne', 'colis'] as const).map(n => [n, N(n)] as const), ['lanterne-eteinte', N('lanterne')], ['coeur', N('coeur')], ...(['est', 'sud', 'ouest', 'nord'] as const).map(n => [`courant-${n}` as const, N('chevrons')] as const)]);
/** Quels coins de la case (haut, gauche, droite, bas) reçoivent l'image, pour qu'elle pointe vers x+, y+, x− ou y−. */
const SENS_COURANT = { 'courant-est': [0, 1, 2, 3], 'courant-sud': [0, 2, 1, 3], 'courant-ouest': [3, 2, 1, 0], 'courant-nord': [3, 1, 2, 0] } as const;
/** Part d'opacité gardée par une lueur, au format du nuanceur. */
const garde = (k: number): number => Math.round(k * 255) << 16;
const G35 = garde(0.35), G60 = garde(0.6), sin = Math.sin, cos = Math.cos, part = (v: number): number => v - Math.floor(v);

export class Bibelots extends Feuille {
  temps = 0;
  constructor(scene: Phaser.Scene, profondeur: number, private readonly etalages: readonly Etalage[]) { super(scene, profondeur); }
  protected tracer(c: Crayon): void {
    for (let i = 0; i < this.etalages.length; i++) { const e = this.etalages[i]!; if (e.presence > 0.02) for (let k = 0; k < e.bibelots.length; k++) { const b = e.bibelots[k]!, v = Math.min(e.presence, (e.front - b.loin) / 0.9); if (v > 0.02) this.dessin(c, b, v); } }
  }
  private dessin(c: Crayon, b: Bibelot, v: number): void {
    const t = this.temps, { x, y, phase: p, taille: s } = b;
    switch (b.dessin) {
      case 'flamme': {
        const k = 0.5 * (sin(t * 8.3 + p) + sin(t * 5.1 + p * 1.7)), h = s * (1 + 0.15 * k) * v, a = 0.13 * sin(t * 3.7 + p * 2), l = h * 0.62 * (1 - 0.1 * k) * (p > 3.1 ? -1 : 1);
        c.image(FORME.halo, LUEUR, x, y - 1, s * 1.25, s * 0.62, 1, 0, 1, 0xff8a2e, (0.42 + 0.1 * k) * v, 0);
        c.image(FORME.flamme, ARDENT, x, y + 2, l / 2, h / 2, cos(a), sin(a), 1, 0xffffff, 0.96 * v, garde(0.9), 0, -1);
        return;
      }
      case 'motte': c.image(MIETTES[Math.floor(p * 9) % 3]!, MATIERE, x, y, s / 2, s / 2, cos(p), sin(p), 0.8, 0xa8713f, v, 0x1e0f06); return;
      case 'brin': { const a = -1.15 + 0.7 * (p / 6.3) + 0.14 * sin(t * 1.6 + p); c.image(FORME.feuille, MATIERE, x, y, s / 2, s * 0.3, cos(a), sin(a), 1, 0xb9e36a, v, 0x2f6420, 1, 0); return; }
      case 'bulle': {
        // Elle gonfle, brille, éclate
        const k = part(t * 0.42 + p), r = s * (0.35 + 0.65 * Math.min(1, k * 1.5)) * v;
        if (k < 0.86) c.image(FORME.bulle, LUEUR, x, y - r * 0.3, r / 2, r / 2, 1, 0, 1, b.teinte, 0.95 * Math.min(1, k * 6), G35);
        else { const q = (k - 0.86) / 0.14, R = r * (0.6 + 0.8 * q); c.image(FORME.anneau, LUEUR, x, y, R, R, 1, 0, 0.5, 0xffffff, (1 - q) * 0.8 * v, 0); }
        return;
      }
      case 'ride': { const k = part(t * 0.3 + p), r = s * (0.15 + 0.85 * k); c.image(FORME.anneau, LUEUR, x, y, r, r, 1, 0, 0.5, 0xeafcff, 0.5 * sin(k * 3.14) * v, 0); return; }
      case 'etincelle': { const k = sin(t * 5.3 + p * 5) * sin(t * 2.9 + p * 3); if (k < 0.12) return; const r = s * (0.5 + 0.6 * k) * v; c.image(FORME.eclat, LUEUR, x, y - 3, r, r, 1, 0, 1, b.teinte, Math.min(1, k * 1.8), G35); return; }
      case 'givre': { const k = Math.max(0, sin(t * 1.3 + p * 4)) ** 6; if (k < 0.03) return; c.image(FORME.eclat, LUEUR, x, y, s * k, s * k, 1, 0, 1, 0xffffff, k * v, 0); return; }
      case 'poussiere': { const k = part(t * 0.11 + p), X = x + sin(t * 0.6 + p * 5) * 7, a = sin(k * 3.14) * (0.65 + 0.35 * sin(t * 3 + p * 9)); c.image(FORME.point, LUEUR, X, y + 6 - 26 * k, s / 2, s / 2, 1, 0, 1, b.teinte, a * v, 0); return; }
      case 'plume': { const a = t * 0.55 + p, X = x + cos(a) * 15, Y = y + sin(a) * 7, q = a + 1.57 + 0.3 * sin(t * 2 + p); c.image(FORME.plume, MATIERE, X, Y - 4 - 3 * sin(t * 1.7 + p), s / 2, s / 4, cos(q), sin(q), 0.6, 0xffffff, 0.92 * v, 0x7ea594); return; }
      case 'fumerolle': { const k = part(t * 0.17 + p), r = s * (0.45 + 0.85 * k), a = p * 6.28 + t * 0.12; c.image(VOLUTES[Math.floor(p * 9) % 3]!, MATIERE, x + sin(t * 0.7 + p * 6) * 5 * k, y - 34 * k, r / 2, r / 2, cos(a), sin(a), 0.85, 0xfffaf0, 0.46 * sin(k * 3.14) * v, 0xc9bdae); return; }
      default: this.objet(c, b, v, t);
    }
  }
  /** Un objet posé : un petit bond à l'arrivée, une ombre dessous, et la vie qui lui va. */
  private objet(c: Crayon, b: Bibelot, v: number, t: number): void {
    const { x, y, phase: p, taille: s, dessin: d } = b, n = OBJETS.get(d)!, q = CADRES[n]!, saut = v < 1 ? 1 + 0.9 * sin(v * 3.14) * (1 - v) : 1, l = s / 2 * v * saut, h = l * q.h / q.w;
    if (d === 'lettre') { const e = s / 2; c.quad(n, PEINT, x, y - e * 0.5, x - e, y, x + e, y, x, y + e * 0.5, 0, 1, b.teinte, 0.92 * v, b.teinte, 0.92 * v, 0); return; }
    if (d.startsWith('courant-')) {
      // Couché sur la case, il file dans le sens du courant : une clarté le parcourt
      const e = s / 2, X = [x, x - e, x + e, x], Y = [y - e * 0.5, y, y, y + e * 0.5], [i, j, k, m] = SENS_COURANT[d as keyof typeof SENS_COURANT], q = t * 3.4, a = (0.68 + 0.3 * sin(q)) * v, z = (0.68 + 0.3 * sin(q - 1.5)) * v;
      c.quad(n, PEINT, X[i]!, Y[i]!, X[j]!, Y[j]!, X[k]!, Y[k]!, X[m]!, Y[m]!, 0, 1, b.teinte, a, b.teinte, z, 0); return;
    }
    c.image(FORME.point, PEINT, x + 2, y, l * 1.16, l * 0.5, 1, 0, 1, 0x0c0806, 0.42 * v, 0);
    if (d === 'pousse') { const a = 0.07 * sin(t * 1.9 + p); c.image(FORME.halo, LUEUR, x, y - h, s * 0.9, s * 0.7, 1, 0, 1, b.teinte, 0.3 + 0.14 * sin(t * 2.6), 0); c.image(n, PEINT, x, y + 4, l, h * (1 + 0.03 * sin(t * 3.1 + p)), cos(a), sin(a), 1, 0xffffff, 1, 0, 0, -1); return; }
    if (d === 'miche') {
      const k = 0.5 + 0.5 * sin(t * 4.4), f = 1 + 0.025 * sin(t * 6);
      c.image(FORME.halo, LUEUR, x, y, s * 0.95, s * 0.5, 1, 0, 1, b.teinte, 0.5 + 0.25 * k, 0); c.image(n, PEINT, x, y + 9, l, h * f, 1, 0, 1, 0xffffff, 1, 0, 0, -1);
      for (let i = 0; i < 2; i++) { const g = part(t * 0.4 + i * 0.5), r = s * (0.16 + 0.26 * g); c.image(VOLUTES[i]!, MATIERE, x + (i ? 6 : -5) + 3 * sin(t * 1.6 + i * 3), y - h - 20 * g, r, r, cos(g + i), sin(g + i), 1, 0xfff6e6, 0.5 * sin(g * 3.14) * v, 0xb39a86); }
      return;
    }
    if (d === 'plat') { const k = Math.max(0, sin(t * 1.1 + p)) ** 14; c.image(n, PEINT, x, y + 6, l, h, 1, 0, 1, 0xffffff, 0.86, 0, 0, -1); if (k > 0.04) c.image(FORME.eclat, LUEUR, x - l * 0.36, y - h * 1.2, 11 * k, 11 * k, 1, 0, 1, 0xffffff, k, 0); return; }
    if (d === 'coeur') { const k = 1 + 0.1 * Math.max(0, sin(t * 5)) + 0.06 * Math.max(0, sin(t * 5 + 1)), Y = y - 12 - 2.5 * sin(t * 1.9 + p); c.image(FORME.halo, LUEUR, x, Y, s * 1.1, s * 0.95, 1, 0, 1, 0xff5a8a, 0.42, 0); c.image(n, PEINT, x, Y, l * k, h * k, cos(0.08 * sin(t * 1.3)), sin(0.08 * sin(t * 1.3)), 1, 0xffffff, 1, 0); return; }
    if (d === 'lanterne') { const f = 0.8 + 0.12 * sin(t * 7 + p) + 0.08 * sin(t * 11.3); c.image(FORME.halo, LUEUR, x, y - h, s * 2.1, s * 1.7, 1, 0, 1, 0xffb450, 0.5 * f * v, 0); c.image(n, PEINT, x, y + 6, l, h, 1, 0, 1, 0xffffff, 1, 0, 0, -1); c.image(FORME.halo, LUEUR, x, y + 6 - h, l * 1.5, h * 0.9, 1, 0, 1, 0xffd890, 0.62 * f * v, 0); return; }
    if (d === 'lanterne-eteinte') { c.image(n, PEINT, x, y + 6, l, h, 1, 0, 1, 0x7f8ba8, 1, 0, 0, -1); return; }
    const tremble = d === 'brique' ? 0.03 * sin(t * 2.2 + p) : 0;
    c.image(n, PEINT, x, y + 6, l, h, cos(tremble), sin(tremble), 1, 0xffffff, 1, 0, 0, -1);
    if (d === 'butte-ouverte') { const g = part(t * 0.5 + p); c.image(FORME.c, MATIERE, x + 3 * sin(t), y - h * 1.35 - 12 * g, 8 + 8 * g, 8 + 8 * g, 1, 0, 1, 0xd9b98c, 0.4 * sin(g * 3.14) * v, 0x8a6a48); }
    if (d === 'prix' || d === 'colis') { const k = Math.max(0, sin(t * 1.5 + p)) ** 10; if (k > 0.05) c.image(FORME.eclat, LUEUR, x - l * 0.5, y - h * 0.9, 10 * k, 10 * k, 1, 0, 1, 0xffffff, k, G60); }
  }
}

/** Un compte à rebours, posé au coin de sa case. */
export interface Compte { readonly x: number; readonly y: number; readonly chiffre: number; readonly teinte: number; /** Sursaut au changement, de 1 à 0. */ readonly pop: number; readonly presence: number }
const CHIFFRES = Array.from({ length: 10 }, (_, i) => N(`c${i}`)), DISQUE = N('pastille'), CERCLE = N('cercle');
export class Comptes extends Feuille {
  temps = 0; /** Grossit un peu quand la caméra s'éloigne. */ echelle = 1;
  constructor(scene: Phaser.Scene, profondeur: number, private readonly comptes: readonly Compte[]) { super(scene, profondeur); }
  protected tracer(c: Crayon): void {
    for (let i = 0; i < this.comptes.length; i++) {
      const q = this.comptes[i]!;
      if (q.chiffre <= 0 || q.presence < 0.05) continue;
      const presse = q.chiffre === 1, bat = presse ? 1 + 0.07 * sin(this.temps * 6) : 1, r = 11.5 * this.echelle * q.presence * bat * (1 + 0.55 * q.pop * q.pop), n = q.chiffre > 9 ? 2 : 1, h = r * 0.98, l = h * 34 / 46;
      if (presse) c.image(FORME.halo, LUEUR, q.x, q.y, r * 2.2, r * 2.2, 1, 0, 1, 0xff5a2e, 0.5, 0);
      c.image(DISQUE, PEINT, q.x, q.y, r, r, 1, 0, 1, 0xffffff, 0.94, 0); c.image(CERCLE, PEINT, q.x, q.y, r * 1.02, r * 1.02, 1, 0, 1, presse ? 0xff6a3c : q.teinte, 1, 0);
      if (n === 1) c.image(CHIFFRES[q.chiffre]!, PEINT, q.x, q.y - r * 0.03, l, h, 1, 0, 1, 0xffffff, 1, 0);
      else { const k = Math.min(99, q.chiffre); c.image(CHIFFRES[Math.floor(k / 10)]!, PEINT, q.x - l * 0.55, q.y, l * 0.8, h * 0.8, 1, 0, 1, 0xffffff, 1, 0); c.image(CHIFFRES[k % 10]!, PEINT, q.x + l * 0.55, q.y, l * 0.8, h * 0.8, 1, 0, 1, 0xffffff, 1, 0); }
    }
  }
}

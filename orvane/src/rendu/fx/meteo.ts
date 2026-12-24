// Ce qui flotte dans l'air : neige de purée, brume, sable, bouillon qui tombe, lucioles, fumée des cheminées, éclat des lampes.
// Aucune particule n'est rangée nulle part : chacune ne dépend que de l'heure et de son numéro. Rien à faire avancer, rien qui grandisse.
import type { CarteJouable } from '../../types/api';
import type { TypeMeteo } from '../../types/contenu';
import type { VueCarte } from '../carte';
import { PLAN } from '../constantes';
import { type Pinceau, Tapis } from './cases';
import { cadre } from './formes';
import { type Moment, type Rvb, entier } from './heure';
import type { Cheminee, Lampe } from './lampes';
import { type Crayon, Feuille, LUEUR, MATIERE, PEINT } from './lot';
import type { Lueurs } from './lueurs';
import { flamber } from './lumiere';

const F = { halo: cadre('halo'), point: cadre('point'), eclat: cadre('eclat'), trait: cadre('trait'), bande: cadre('bande'), anneau: cadre('anneau'), feuille: cadre('feuille'), petale: cadre('petale'), rond: cadre('flocon-a'), grumeau: cadre('flocon-b'), cristal: cadre('flocon-c'), tractA: cadre('papier-a'), tractB: cadre('papier-b') };
const VOLUTES = [cadre('volute-a'), cadre('volute-b'), cadre('volute-c')] as const;
const { sin, cos, floor, abs, min, max } = Math, TOUR = Math.PI * 2;
const part = (v: number): number => v - floor(v), tour = (v: number, n: number): number => v - floor(v / n) * n, doux = (a: number, b: number, v: number): number => { const k = max(0, min(1, (v - a) / (b - a))); return k * k * (3 - 2 * k); };
const garde = (k: number): number => Math.round(k * 255) << 16;
const G25 = garde(0.25), G50 = garde(0.5);

// --- Le hasard de chaque particule : bien réparti sur l'écran, le même à chaque partie ------------------------------------------
const MAX = 80, TIRAGES = 5, A = new Float32Array(MAX * TIRAGES);
for (let i = 0; i < MAX; i++) { A[i * 5] = part(0.5 + i * 0.7548777); A[i * 5 + 1] = part(0.5 + i * 0.5698403); for (let k = 2; k < 5; k++) A[i * 5 + k] = part(sin(i * 12.9898 + k * 78.233) * 43758.5453); }
const hasard = (n: number, k: number): number => part(sin(n * 91.7 + k * 47.3) * 9631.17);

// --- Ce que chaque pays fait tomber ----------------------------------------------------------------------------------------------
type Chute = 'neige' | 'pluie' | 'feuilles' | 'tracts' | 'sable' | 'embruns' | 'cendres' | 'rien';
interface Voile { vif: number; sombre: number; alpha: number; file: number; rafales: number; vitesse: number }
export interface Recette {
  chute: Chute; /** Combien en haute qualité. */ n: number; formes: readonly number[];
  clair: readonly number[]; sombre: readonly number[]; taille: readonly [number, number]; /** Points d'écran par seconde. */ vite: number;
  /** Ce que cela laisse au sol en tombant. */ sol?: 'flop' | 'rond' | 'poudre';
  /** Une particule sur trois brille de cette couleur. */ eclat?: number; /** Braises qui montent. */ braises?: number;
  /** Au ras du sol, et devant tout. */ bas?: Voile; haut?: Voile;
  /** Ce que devient la lumière : multipliée par cette couleur, et part de nuages en plus. */ lumiere?: Rvb; nuages?: number;
}
const recette = (r: Partial<Recette> & { chute: Chute }): Recette => ({ n: 0, formes: [F.rond], clair: [0xffffff], sombre: [0xb8c4d0], taille: [4, 9], vite: 40, ...r });
const TEMPS: Record<TypeMeteo, Recette> = {
  neige: recette({ chute: 'neige', n: 64, formes: [F.rond, F.cristal], clair: [0xffffff], sombre: [0xbfd2e6], taille: [4, 11], vite: 32, sol: 'poudre', lumiere: [0.96, 0.99, 1.04] }),
  pluie: recette({ chute: 'pluie', n: 54, clair: [0xe2eef6], sombre: [0xb9d0dd], taille: [20, 40], vite: 760, sol: 'rond', lumiere: [0.88, 0.92, 0.97], nuages: 0.18 }),
  brume: recette({ chute: 'rien', bas: { vif: 0xf4f6f2, sombre: 0xc9d4d2, alpha: 0.62, file: 0, rafales: 0.25, vitesse: 0.10 }, haut: { vif: 0xffffff, sombre: 0xd5dedd, alpha: 0.30, file: 0.12, rafales: 0.6, vitesse: 0.16 }, lumiere: [0.98, 0.99, 1], nuages: 0.06 }),
  sable: recette({ chute: 'sable', n: 60, clair: [0xf8e2b0], sombre: [0xd2a864], taille: [14, 52], vite: 420, haut: { vif: 0xf3d596, sombre: 0xd2a45e, alpha: 0.44, file: 1, rafales: 0.85, vitesse: 0.92 }, lumiere: [1.03, 0.98, 0.90] }),
  feuilles: recette({ chute: 'feuilles', n: 26, formes: [F.feuille], clair: [0xe0a93c, 0xc9682e, 0xa9b24a], sombre: [0x7a4a14, 0x5e2410, 0x4b5a1a], taille: [13, 24], vite: 46 }),
  petales: recette({ chute: 'feuilles', n: 34, formes: [F.petale], clair: [0xffe9f0, 0xffc4d6], sombre: [0xe59ab4, 0xd97a9c], taille: [8, 15], vite: 38 }),
  prospectus: recette({ chute: 'tracts', n: 22, formes: [F.tractA, F.tractB], taille: [18, 32], vite: 58 }),
  embruns: recette({ chute: 'embruns', n: 58, clair: [0xffffff, 0xe4f4f6], sombre: [0xb6d6de], taille: [2.4, 6], vite: 190, haut: { vif: 0xffffff, sombre: 0xd6e8ea, alpha: 0.30, file: 0.6, rafales: 0.95, vitesse: 0.62 } }),
  cendres: recette({ chute: 'cendres', n: 46, formes: [F.grumeau], clair: [0xb9afa6, 0x8d827a], sombre: [0x4c433e, 0x352d2a], taille: [4, 9], vite: 26, braises: 16, lumiere: [1, 0.95, 0.91], nuages: 0.06 })
};
/** Chaque pays a la sienne : purée, sucre glace, blancs en neige ; bouillon ou vin ; safran ou lait. */
const PAYS: Record<string, Partial<Recette>> = {
  purenees: { formes: [F.grumeau], clair: [0xfff6d8, 0xfdeec2], sombre: [0xdcb869, 0xcfa757], taille: [7, 17], vite: 54, sol: 'flop', lumiere: [1, 0.99, 0.96] },
  'iles-flottantes': { formes: [F.grumeau], clair: [0xffffff, 0xfff6e8], sombre: [0xe6cfa8, 0xd9d4e6], taille: [7, 18], vite: 26, sol: 'flop' },
  abyscuits: { formes: [F.cristal, F.rond], clair: [0xffffff, 0xe2fbff], sombre: [0x9fd6e4], taille: [5, 13], vite: 30, eclat: 0xd8fbff },
  astrelier: { formes: [F.rond], clair: [0xffffff, 0xf4f0ff], sombre: [0xd8dcf4], taille: [3, 8], vite: 24, eclat: 0xffe39a },
  'hauts-de-cuisse': { clair: [0xffeebb], sombre: [0xe2c98a], lumiere: [0.93, 0.93, 0.93] },
  faubourguignons: { clair: [0xd9738a], sombre: [0xa93a56], lumiere: [0.94, 0.89, 0.93] },
  'steppe-tartare': { clair: [0xf0e2a4], sombre: [0xb8a24e], haut: { vif: 0xe9d994, sombre: 0xb9a452, alpha: 0.40, file: 1, rafales: 0.9, vitesse: 0.95 } },
  'foret-noire': { clair: [0xb07a4e, 0x8a5636, 0xd6a273], sombre: [0x4a2816, 0x351a0e, 0x6e4426], taille: [12, 22] },
  'nationale-sept-epices': { clair: [0xb9c46a, 0xe08a3c, 0xc9502e], sombre: [0x56691f, 0x8a3f12, 0x6a1c10] },
  'friches-cassees': { clair: [0xd9b45e, 0xb99450], sombre: [0x7d5a1e, 0x5e4318] },
  'marais-chou': { bas: { vif: 0xeef7e4, sombre: 0xb9cdb0, alpha: 0.66, file: 0, rafales: 0.2, vitesse: 0.09 }, haut: { vif: 0xf4fbec, sombre: 0xc3d6ba, alpha: 0.32, file: 0.1, rafales: 0.6, vitesse: 0.15 } },
  'lac-tose': { bas: { vif: 0xffffff, sombre: 0xdce4ea, alpha: 0.70, file: 0, rafales: 0.2, vitesse: 0.08 } },
  'mont-saint-miche': { bas: { vif: 0xfff8ea, sombre: 0xd9cdb4, alpha: 0.62, file: 0, rafales: 0.3, vitesse: 0.12 } },
  'bayou-baisse': { bas: { vif: 0xffdc92, sombre: 0xd99a3e, alpha: 0.58, file: 0, rafales: 0.2, vitesse: 0.08 }, haut: { vif: 0xffe6ae, sombre: 0xe0a850, alpha: 0.30, file: 0.1, rafales: 0.6, vitesse: 0.14 }, lumiere: [1.03, 0.98, 0.9] },
  'mer-de-creme': { bas: { vif: 0xfffbf0, sombre: 0xf3e3bd, alpha: 0.38, file: 0, rafales: 0.25, vitesse: 0.10 }, haut: { vif: 0xffffff, sombre: 0xf6ead0, alpha: 0.28, file: 0.12, rafales: 0.6, vitesse: 0.16 }, lumiere: [1.02, 1, 0.96] },
  'grand-fournil': { braises: 26 }
};
export const recetteDe = (type: TypeMeteo, zone: string): Recette => ({ ...TEMPS[type], ...PAYS[zone] });

// --- Des points de la carte, pour ce qui vit au ras du sol -------------------------------------------------------------------------
interface Ancre { x: number; y: number }
/** `n` cases du terrain, bien réparties et toujours les mêmes pour une carte. */
function ancres(vue: VueCarte, n: number, graine: number): Ancre[] {
  const c: CarteJouable = vue.carte, pleins = new Set<number>(), libres: [number, number][] = [];
  for (const d of c.decors) if (d.bloquant) pleins.add(d.case[1] * 4096 + d.case[0]);
  for (let y = 0; y < c.hauteur; y++) for (let x = 0; x < c.largeur; x++) { const t = c.terrain[y]?.[x]; if ((t === 'sol' || t === 'eau') && !pleins.has(y * 4096 + x)) libres.push([x, y]); }
  return libres.length ? Array.from({ length: n }, (_, i) => { const q = vue.point(libres[floor(part(i * 0.618034 + graine) * libres.length)]!); return { x: q.x + (hasard(i, graine) - 0.5) * 34, y: q.y + (hasard(i, graine + 3) - 0.5) * 17 }; }) : [];
}

/** Ce que tous les objets de l'air se partagent. */
export interface Air {
  readonly vue: VueCarte; readonly m: Moment; readonly lampes: readonly Lampe[]; readonly cheminees: readonly Cheminee[]; readonly lueurs: Lueurs;
  readonly recette: Recette | null; /** Part des particules que permet la qualité, de 0 à 1. */ readonly part: number; readonly dedans: boolean;
  /** L'heure, en secondes, et la force du temps qu'il fait, de 0 à 1. */
  temps: number; force: number;
}

/** Tout ce qui flotte devant le plateau : une seule feuille, un seul appel de dessin. */
class Dessus extends Feuille {
  private readonly lucioles: Ancre[]; private readonly poussieres: Ancre[];
  private c!: Crayon; /** Un point de page en unités du monde, et la vue en points de page. */ private u = 1; private W = 1; private H = 1;
  private cx = NaN; private cy = 0; private dx = 0; private dy = 0;
  /** Couleurs de la recette sous la lumière du moment. */
  private readonly clair: number[]; private readonly ombre: number[]; private fumee = 0xffffff; private fumeeOmbre = 0x888888;
  constructor(private readonly a: Air) {
    super(a.vue.scene, PLAN.meteo);
    this.lucioles = a.dedans ? [] : ancres(a.vue, 34, 0.37);
    this.poussieres = a.dedans ? ancres(a.vue, 26, 0.71) : [];
    this.clair = [...(a.recette?.clair ?? [])]; this.ombre = [...(a.recette?.sombre ?? [])]; this.montrer(true); this.teinter();
  }
  /** La neige aussi change de couleur avec le jour. */
  teinter(): void {
    const l = this.a.lueurs.ambiance, r = this.a.recette, k = (h: number, g = 1.06) => entier([(h >> 16 & 255) / 255 * l[0], (h >> 8 & 255) / 255 * l[1], (h & 255) / 255 * l[2]], g);
    if (r) { r.clair.forEach((h, i) => { this.clair[i] = k(h); }); r.sombre.forEach((h, i) => { this.ombre[i] = k(h); }); }
    this.fumee = k(0xf2ece4); this.fumeeOmbre = k(0x9a948e);
  }

  protected tracer(c: Crayon): void {
    const { a } = this, cam = a.vue.scene.cameras.main, X = (c.x0 + c.x1) / 2, Y = (c.y0 + c.y1) / 2, u = a.vue.camera.densite / cam.zoom;
    this.c = c; this.u = u; this.W = (c.x1 - c.x0) / u + 120; this.H = (c.y1 - c.y0) / u + 120;
    // Ce que la caméra a parcouru, en points de page : les grains proches défilent plus vite que les lointains
    if (this.cx === this.cx) { this.dx += (X - this.cx) / u; this.dy += (Y - this.cy) / u; }
    this.cx = X; this.cy = Y;
    // La couleur de l'air : un halo bien plus grand que la vue
    const g = max(a.m.air[0], a.m.air[1], a.m.air[2]); if (g > 0.004 && a.part > 0.35) c.image(F.halo, LUEUR, X, Y - (c.y1 - c.y0) * 0.2, (c.x1 - c.x0) * 2.6, (c.y1 - c.y0) * 2.6, 1, 0, 1, entier(a.m.air, 1 / g), g, 0);
    this.lampes(); if (a.part > 0.5) this.fumees();
    if (!a.dedans) this.vie(1 - 0.8 * a.force); else this.flottants();
    if (!a.recette || a.force < 0.01) return;
    switch (a.recette.chute) {
      case 'neige': this.neige(a.recette); break; case 'pluie': this.pluie(a.recette); break; case 'feuilles': case 'tracts': this.feuilles(a.recette); break;
      case 'sable': this.sable(a.recette); break; case 'embruns': this.embruns(a.recette); break; case 'cendres': this.neige(a.recette); this.braises(a.recette.braises ?? 0); break;
    }
  }
  /** Combien de particules, selon la qualité et la force du temps. */
  private combien(n: number): number { return Math.round(n * this.a.part * min(1, this.a.force * 1.15)); }
  /** Place sur la page (en points) → monde. `z` : la profondeur, 1 au niveau du plateau. */
  private X(px: number, z: number): number { return this.c.x0 + (tour(px - this.dx * z, this.W) - 60) * this.u; }
  private Y(py: number, z: number): number { return this.c.y0 + (tour(py - this.dy * z, this.H) - 60) * this.u; }

  // --- Lampes et cheminées ---------------------------------------------------------------------------------------------------------
  private lampes(): void {
    const { c, a } = this, t = a.temps, n = a.m.nuit;
    for (let i = 0; i < a.lampes.length; i++) {
      const l = a.lampes[i]!, k = (l.jour + (1 - l.jour) * n) * flamber(l, t), r = l.lueur;
      if (k < 0.03 || !r) continue;
      if (l.sorte === 'fenetre') { c.image(F.halo, LUEUR, l.x, l.y, r * 1.25, r * 1.5, 1, 0, 1, 0xffb545, 0.85 * k, garde(0.55)); c.image(F.halo, LUEUR, l.x, l.y, r * 3.4, r * 3, 1, 0, 1, l.teinte, 0.20 * k, 0); continue; }
      if (l.sorte === 'phare') this.faisceau(l, t, n);
      c.image(F.halo, LUEUR, l.x, l.y, r * 3.1, r * 3.1, 1, 0, 1, l.teinte, 0.40 * k, 0);
      c.image(F.halo, LUEUR, l.x, l.y, r * 1.15, r * 1.3, 1, 0, 1, l.teinte, 0.52 * k, 0);
      if (l.sorte === 'flamme') for (let j = 0; j < 3; j++) {
        // Quelques étincelles montent
        const q = part(t * (0.34 + 0.07 * j) + l.phase + j * 0.37), e = 1.7 * (1 - q) * k; if (a.part > 0.5) c.image(F.point, LUEUR, l.x + sin(q * 7 + l.phase + j * 2) * (3 + 7 * q), l.y - 4 - q * 40, e, e, 1, 0, 1, 0xffc061, (1 - q) * k, 0);
      }
    }
  }
  /** Le phare balaie : un long pinceau de lumière couché sur la mer. */
  private faisceau(l: Lampe, t: number, n: number): void {
    if (n < 0.1) return;
    for (let k = 0; k < 2; k++) {
      const a = t * 0.42 + l.phase + k * Math.PI, X = cos(a), Y = sin(a) * 0.5, d = Math.hypot(X, Y), px = -Y / d, py = X / d, L = 430, e = 5, E = 62, f = (0.20 + 0.10 * sin(a)) * n;
      this.c.quad(F.bande, LUEUR, l.x + px * e, l.y + py * e, l.x - px * e, l.y - py * e, l.x + X * L + px * E, l.y + Y * L + py * E, l.x + X * L - px * E, l.y + Y * L - py * E, 0.3, 0.7, 0xffe7b0, f, 0xffe7b0, 0, 0);
    }
  }
  private fumees(): void {
    const { c, a } = this, t = a.temps;
    for (let i = 0; i < a.cheminees.length; i++) {
      const h = a.cheminees[i]!;
      if (h.x < c.x0 - 60 || h.x > c.x1 + 60 || h.y < c.y0 - 20 || h.y > c.y1 + 110) continue;
      for (let j = 0; j < 6; j++) {
        const k = part(t * 0.105 + j / 6 + h.phase), r = h.taille * (0.42 + 1.5 * k), v = h.phase * 9 + j * 2.4 + t * 0.12, al = 0.44 * doux(0, 0.12, k) * (1 - doux(0.3, 1, k));
        c.image(VOLUTES[(j + i) % 3]!, MATIERE, h.x + 34 * k * k + sin(t * 0.7 + h.phase * 6 + k * 5) * 5 * k, h.y - 78 * k + 14 * k * k, r, r, cos(v), sin(v), 0.92, this.fumee, al, this.fumeeOmbre);
      }
    }
  }

  // --- La vie de l'air quand il fait beau ---------------------------------------------------------------------------------------------
  /** Pollen le jour, lucioles la nuit. */
  private vie(presence: number): void {
    const { c, a } = this, t = a.temps, n = doux(0.55, 0.95, a.m.nuit), j = 1 - doux(0.1, 0.6, a.m.nuit);
    if (n > 0.02) {
      const nb = Math.round(this.lucioles.length * a.part);
      for (let i = 0; i < nb; i++) {
        const q = this.lucioles[i]!, p = i * 1.7, b = Math.pow(max(0, sin(t * (0.62 + 0.3 * A[i * 5 + 2]!) + p * 3)), 1.6) * n * presence; if (b < 0.03) continue;
        const x = q.x + sin(t * 0.43 + p) * 22 + sin(t * 1.1 + p * 2) * 6, y = q.y - 20 - 12 * sin(t * 0.61 + p * 1.3) - 5 * sin(t * 1.4 + p), r = 1.5 + 0.7 * A[i * 5 + 3]!, s = A[i * 5 + 4]! > 0.5 ? 0xe6ff8a : 0xffe58a;
        c.image(F.halo, LUEUR, x, y, r * 7.5, r * 7.5, 1, 0, 1, s, 0.42 * b, 0); c.image(F.point, LUEUR, x, y, r * 1.5, r * 1.5, 1, 0, 1, 0xfbffd8, b, 0);
      }
    }
    if (j > 0.02 && a.part > 0.35) {
      const nb = Math.round(22 * a.part), chaud = 0.55 + 0.45 * a.m.rais;
      for (let i = 0; i < nb; i++) {
        const o = i * 5, z = 0.7 + 0.5 * A[o + 2]!, p = A[o + 3]! * TOUR, x = this.X(A[o]! * this.W + t * 9 * z + sin(t * 0.31 + p) * 26, z), y = this.Y(A[o + 1]! * this.H - t * 5 * z + sin(t * 0.47 + p * 2) * 18, z), e = (1.3 + 1.5 * A[o + 4]!) * z * this.u, b = (0.35 + 0.65 * max(0, sin(t * 1.1 + p * 3))) * j * presence * chaud;
        c.image(F.point, LUEUR, x, y, e, e, 1, 0, 1, 0xfff0bf, 0.85 * b, G25);
      }
    }
  }
  /** Dedans : de la poussière d'or dans la lumière des lampes. */
  private flottants(): void {
    const { c, a } = this, t = a.temps, nb = Math.round(this.poussieres.length * a.part);
    for (let i = 0; i < nb; i++) {
      const q = this.poussieres[i]!, p = i * 2.1, k = part(t * 0.045 + p), e = 1 + 1.1 * A[i * 5 + 3]!, b = sin(k * 3.14) * (0.45 + 0.55 * max(0, sin(t * 1.3 + p * 4)));
      c.image(F.point, LUEUR, q.x + sin(t * 0.4 + p) * 20, q.y - 10 - 64 * k, e, e, 1, 0, 1, 0xffdca0, 0.75 * b, G25);
    }
  }

  // --- Ce qui tombe -----------------------------------------------------------------------------------------------------------------------
  /** Purée, sucre, blancs en neige, cendres : des flocons mous, chacun à sa profondeur. */
  private neige(r: Recette): void {
    const { c, a, u } = this, t = a.temps, n = this.combien(r.n), nf = r.formes.length, nc = this.clair.length;
    for (let i = 0; i < n; i++) {
      const o = i * 5, d = i / max(1, n - 1), z = 0.6 + 0.62 * d, h = A[o + 2]!, p = A[o + 3]! * TOUR, s = (r.taille[0] + (r.taille[1] - r.taille[0]) * (0.75 * d + 0.25 * h)) * 0.5 * u;
      const x = this.X(A[o]! * this.W + (13 * t + 34 * sin(t * 0.21)) * z + (9 + 9 * h) * sin(t * (0.7 + 0.5 * h) + p), z), y = this.Y(A[o + 1]! * this.H + r.vite * (0.72 + 0.5 * h) * z * t, z), v = p + t * (h - 0.5) * 1.3, f = r.formes[i % nf]!;
      if (d < 0.38) c.image(F.rond, PEINT, x, y, s * 0.9, s * 0.9, 1, 0, 1, this.clair[i % nc]!, 0.62, 0);
      else c.image(f, f === F.grumeau ? MATIERE : PEINT, x, y, s * (1 + 0.06 * sin(t * 3 + p)), s * (1 - 0.06 * sin(t * 3 + p)), cos(v), sin(v), 1, this.clair[i % nc]!, 0.95, f === F.grumeau ? this.ombre[i % this.ombre.length]! : 0);
      if (r.eclat && i % 3 === 0) { const b = Math.pow(max(0, sin(t * 1.9 + p * 5)), 6); if (b > 0.05) c.image(F.eclat, LUEUR, x, y, s * 3.2 * b, s * 3.2 * b, 1, 0, 1, r.eclat, b, 0); }
    }
  }
  private braises(nb: number): void {
    const { c, a, u } = this, t = a.temps, n = this.combien(nb);
    for (let i = 0; i < n; i++) {
      const o = (MAX - 1 - i) * 5, z = 0.75 + 0.4 * A[o + 2]!, p = A[o + 3]! * TOUR, e = (1.5 + 1.5 * A[o + 4]!) * z * u, x = this.X(A[o]! * this.W + 22 * t * z + 22 * sin(t * 0.9 + p) + 8 * sin(t * 2.3 + p * 2), z), y = this.Y(A[o + 1]! * this.H - 34 * t * z, z), b = 0.55 + 0.45 * sin(t * 6 + p * 5);
      c.image(F.halo, LUEUR, x, y, e * 4.5, e * 4.5, 1, 0, 1, 0xff6a1e, 0.45 * b, 0); c.image(F.point, LUEUR, x, y, e, e, 1, 0, 1, 0xffd08a, b, 0);
    }
  }
  /** Des traits penchés, à trois profondeurs. */
  private pluie(r: Recette): void {
    const { c, a, u } = this, t = a.temps, n = this.combien(r.n), q = 1.76, C = cos(q), S = sin(q);
    for (let i = 0; i < n; i++) {
      const o = i * 5, d = i / max(1, n - 1), z = 0.7 + 0.55 * d, v = r.vite * (0.85 + 0.3 * A[o + 2]!) * z * t, L = (r.taille[0] + (r.taille[1] - r.taille[0]) * d) * 0.5 * u;
      c.image(F.trait, PEINT, this.X(A[o]! * this.W + v * C, z), this.Y(A[o + 1]! * this.H + v * S, z), L, (0.9 + 0.9 * d) * u, C, S, 1, this.clair[i % this.clair.length]!, 0.34 + 0.34 * d, 0);
    }
  }
  /** Feuilles, pétales et réclames : ça plane, ça bascule, ça se retourne. */
  private feuilles(r: Recette): void {
    const { c, a, u } = this, t = a.temps, n = this.combien(r.n), papier = r.chute === 'tracts', nf = r.formes.length, nc = this.clair.length;
    for (let i = 0; i < n; i++) {
      const o = i * 5, d = i / max(1, n - 1), z = 0.66 + 0.54 * d, h = A[o + 2]!, p = A[o + 3]! * TOUR, w = 0.8 + 0.6 * h, b = sin(t * w + p), s = (r.taille[0] + (r.taille[1] - r.taille[0]) * (0.6 * d + 0.4 * h)) * 0.5 * u;
      const x = this.X(A[o]! * this.W + (26 * t + 40 * sin(t * 0.17 + 1)) * z + 30 * b, z), y = this.Y(A[o + 1]! * this.H + r.vite * (0.7 + 0.5 * h) * z * t - 9 * cos(2 * (t * w + p)), z), v = 0.75 * cos(t * w + p) + p, f = r.formes[i % nf]!, plie = cos(t * w * 1.35 + p * 2), e = 0.24 + 0.76 * abs(plie);
      if (papier) { const g = floor(255 * (0.74 + 0.26 * abs(plie))), l = a.lueurs.ambiance; c.image(f, PEINT, x, y, s * e, s * 0.875, cos(v), sin(v), 1, floor(g * l[0]) << 16 | floor(g * l[1]) << 8 | floor(g * l[2]), 0.96, 0); }
      else c.image(f, MATIERE, x, y, s, s * 0.63 * e, cos(v), sin(v), 1, this.clair[i % nc]!, 0.94, this.ombre[i % this.ombre.length]!);
    }
  }
  /** Des grains qui filent au ras de l'écran, par rafales. */
  private sable(r: Recette): void {
    const { c, a, u } = this, t = a.temps, n = this.combien(r.n), q = 0.13, C = cos(q), S = sin(q);
    for (let i = 0; i < n; i++) {
      const o = i * 5, d = i / max(1, n - 1), z = 0.7 + 0.55 * d, h = A[o + 2]!, v = r.vite * (0.7 + 0.6 * h) * z * t, x = this.X(A[o]! * this.W + v * C, z), y = this.Y(A[o + 1]! * this.H + v * S + 7 * sin(t * 1.3 + h * 40), z), g = 0.25 + 0.75 * doux(-0.35, 0.6, sin(t * 0.55 - (x - c.x0) / u * 0.0065 + 1));
      if (i % 5 < 2) { const L = (r.taille[0] + (r.taille[1] - r.taille[0]) * h) * 0.5 * u * z; c.image(F.trait, PEINT, x, y, L, 0.95 * z * u, C, S, 1, this.clair[0]!, 0.62 * g, 0); }
      else { const e = (0.9 + 1.2 * A[o + 4]!) * z * u; c.image(F.point, PEINT, x, y, e, e, 1, 0, 1, i % 5 === 2 ? this.ombre[0]! : this.clair[0]!, 0.9 * g, 0); }
    }
  }
  /** Des gouttes arrachées à la mer : elles montent, retombent, brillent un instant. */
  private embruns(r: Recette): void {
    const { c, a, u } = this, t = a.temps, n = this.combien(r.n);
    for (let i = 0; i < n; i++) {
      const o = i * 5, d = i / max(1, n - 1), z = 0.7 + 0.55 * d, h = A[o + 2]!, p = A[o + 3]!, k = part(t * (0.34 + 0.2 * h) + p), v = r.vite * (0.7 + 0.6 * h) * z, x = this.X(A[o]! * this.W + v * t, z), y = this.Y(A[o + 1]! * this.H + 16 * t * z - 74 * k * (1 - k) * 4 * (0.4 + 0.6 * h), z), g = 0.2 + 0.8 * doux(-0.3, 0.55, sin(t * 0.5 - (x - c.x0) / u * 0.006)), e = (r.taille[0] + (r.taille[1] - r.taille[0]) * d * (0.5 + 0.5 * A[o + 4]!)) * 0.5 * u, al = min(1, k * 5) * min(1, (1 - k) * 5) * g;
      const vy = -74 * 4 * (1 - 2 * k) * (0.4 + 0.6 * h) * 0.45, l = Math.hypot(v, vy);
      c.image(i % 3 ? F.point : F.trait, PEINT, x, y, i % 3 ? e : e * 3.4, i % 3 ? e : e * 0.7, v / l, vy / l, 1, this.clair[i % this.clair.length]!, 0.88 * al, 0);
      if (i % 6 === 0) { const b = Math.pow(max(0, sin(t * 3.1 + p * 40)), 8) * al; if (b > 0.05) c.image(F.eclat, LUEUR, x, y, 9 * b * u, 9 * b * u, 1, 0, 1, 0xffffff, b, G50); }
    }
  }
}

/** Ce que le temps laisse au sol : flocs de purée, ronds dans l'eau, poudre. Sous les personnages et les décors. */
class Traces extends Feuille {
  private readonly points: Ancre[];
  clair = 0xffffff; ombre = 0xb0b0b0;
  constructor(private readonly a: Air) { super(a.vue.scene, PLAN.calques - 1); this.points = ancres(a.vue, 240, 0.13); }
  protected tracer(c: Crayon): void {
    const { a, points: q } = this, t = a.temps, quoi = a.recette?.sol, n = Math.round(56 * a.part * min(1, a.force * 1.15));
    if (!q.length) return;
    for (let i = 0; i < n; i++) {
      // Chacun tombe, s'efface, et recommence ailleurs
      const d = quoi === 'rond' ? 0.9 : quoi === 'flop' ? 2.6 : 3.2, b = t / d + i * 0.6180, cycle = floor(b), k = b - cycle, o = q[floor(hasard(i, cycle % 997) * q.length)]!;
      if (quoi === 'rond') { const r = 2 + 9 * k; c.image(F.anneau, LUEUR, o.x, o.y, r, r, 1, 0, 0.5, this.clair, 0.75 * (1 - k) * min(1, k * 8), G25); if (k < 0.3) c.image(F.point, LUEUR, o.x, o.y - 12 * k * (0.3 - k) * 20, 1.3, 1.3, 1, 0, 1, this.clair, 0.9, 0); }
      else if (quoi === 'flop') { const e = min(1, k * 14), r = (5 + 4 * hasard(i, 3)) * (0.55 + 0.45 * e + 0.16 * sin(min(1, k * 7) * 3.14)); c.image(F.grumeau, MATIERE, o.x, o.y, r, r, 1, 0, 0.5, this.clair, 0.94 * e * (1 - doux(0.62, 1, k)), this.ombre); }
      else { const r = 3 + 3 * hasard(i, 5); c.image(F.point, PEINT, o.x, o.y, r, r, 1, 0, 0.5, this.clair, 0.55 * min(1, k * 9) * (1 - doux(0.4, 1, k)), 0); }
    }
  }
}
/** Un voile qui passe : brume au ras du sol, ou rideau devant tout. */
class Nappe extends Tapis {
  force = 0; vif = 0; sombre = 0;
  constructor(vue: VueCarte, plan: number, readonly v: Voile) { super(vue.scene, plan); }
  protected habiller(p: Pinceau): void { const { v } = this; p.voile(this.vif, this.sombre, v.alpha * this.force, v.file, v.rafales, v.vitesse); }
}

export class Meteo {
  private readonly dessus: Dessus; private readonly traces: Traces | null; private readonly nappes: Nappe[] = [];
  constructor(private readonly a: Air, basse: boolean) {
    const r = a.recette;
    this.dessus = new Dessus(a); this.traces = r?.sol && !basse ? new Traces(a) : null;
    if (r?.bas && !basse) this.nappes.push(new Nappe(a.vue, PLAN.calques - 2, r.bas));
    if (r?.haut) this.nappes.push(new Nappe(a.vue, PLAN.meteo - 1, r.haut));
    this.teinter();
  }
  /** La lumière a changé : les couleurs de l'air aussi. */
  teinter(): void {
    const l = this.a.lueurs.ambiance, k = (h: number, haut: boolean) => (haut ? entier([(h >> 16 & 255) / 255 * l[0], (h >> 8 & 255) / 255 * l[1], (h & 255) / 255 * l[2]], 1.04) : h);
    this.dessus.teinter();
    for (const n of this.nappes) { const haut = n.v === this.a.recette?.haut; n.vif = k(n.v.vif, haut); n.sombre = k(n.v.sombre, haut); }
    if (this.traces) { this.traces.clair = this.a.recette!.clair[0]!; this.traces.ombre = this.a.recette!.sombre[0]!; }
  }
  maj(): void {
    const { force, temps } = this.a;
    for (const n of this.nappes) { n.force = force; n.temps = temps; n.montrer(force > 0.01); }
    this.traces?.montrer(force > 0.01);
  }
  detruire(): void { this.dessus.detruire(); this.traces?.detruire(); for (const n of this.nappes) n.detruire(); this.nappes.length = 0; }
}

// Les gestes propres à chaque boss : un sac de Blé qui change de mains, une boîte qui se plie, des bulles qui éclatent, un « Olé ! » au torchon…
// Un effet dont le nom n'est pas dans GESTES passe par les mots de boss.ts. Chaque scène rend sa durée, en ms.
import type { Case, ElementSort } from '../../types/commun';
import type { Cible, Regie } from './regie';
import { LUEUR, MATIERE, type Mode, PEINT } from './lot';
import { balayer, foudroyer, parCases } from './gestes';
import { coup, soigner } from './coups';
import { ANNEAU, BRILLE, COLONNE, ETOILE, FISSURE, FLASH, FUMEE, HALO_SOL, LANGUE, MATIERES, type Matiere, MONTE, MOTTE, PLUME, POINT, POUDRE, RAYONS, RESSERRE, SOUFFLE, TERRE, VAPEUR } from './matieres';
import { type Grain, type GrainPret, entre, grain } from './nuee';

const PI = Math.PI, TOUR = PI * 2;
export type Scenette = (r: Regie, de: Cible, cases: readonly Case[], but: Cible) => number;

export const PAPIER = grain({ forme: ['papier-a', 'papier-b'], vie: [900, 1400], taille: [18, 28], vitesse: [50, 190], monte: [90, 230], poids: 190, air: 1.7, frisson: 90, tourne: [-5, 5], angle: [-PI, PI], rebond: 0, sort: 0.25 });
export const PIECE = grain({ forme: 'goutte', vie: [640, 980], taille: [9, 13], teinte: [0xffd24a], vitesse: [40, 150], monte: [140, 280], poids: 700, air: 0.3, rebond: 0.4, sort: 0.2, mode: MATIERE, sombre: 0x9a5a10 });
export const ONDE = grain({ forme: 'anneau', mode: LUEUR, sombre: 0.35, vie: [520, 520], taille: [330, 330], pousse: [0.12, 1], sort: 0.8, aplat: 0.5, essentiel: true });

/** Frappe chaque case d'une matière ; sans case, le lanceur lui-même. */
export const frapperTout = (e: ElementSort, force = 0.45): Scenette => (r, de, cases, but) => {
  if (!cases.length) { coup(r, e, de, force + 0.2, false); return 420; }
  parCases(r, cases, but, 9, 40, 220, (x, y, t) => r.puis(t, () => coup(r, e, r.cible({ x, y }), cases.length > 4 ? force * 0.5 : force, false)));
  return 480;
};
/** Une course qui soulève la poussière, de l'un à l'autre. */
export function sillage(r: Regie, de: Cible, but: Cible, terre: boolean, duree: number): void {
  const n = Math.max(3, Math.min(9, Math.round(Math.hypot(but.x - de.x, but.y - de.y) / 26)));
  for (let i = 0; i <= n; i++) { const k = i / n, x = de.x + (but.x - de.x) * k, y = de.y + (but.y - de.y) * k; r.puis(k * duree, () => { r.air.jeter(terre ? TERRE : POUDRE, 2, x, y, 3, 8, 0.7, 0.95); if (terre) r.air.jeter(MOTTE, 2, x, y, 4, 6, 0.6, 0.8); r.sol.poser(terre ? FISSURE : SOUFFLE, x, y, 0, terre ? 0.45 : 0.4); }); }
}
export const papiers: Scenette = (r, de, _c, but) => { const c = but.pion ? but : de; r.air.jeter(PAPIER, 12, c.x, c.y, c.coeur + 10, 14, 1, 1, 0, TOUR, 0, 120); r.air.poser(POINT, c.x, c.y, c.coeur, 1, 0, 0, 0xfff2c8); r.air.jeter(BRILLE, 4, c.x, c.y, c.coeur, 30); return 460; };
export const choc: Scenette = (r, de, _c, but) => { if (Math.hypot(but.x - de.x, but.y - de.y) > 30) sillage(r, de, but, false, 200); r.puis(200, () => { coup(r, 'N', but, 0.75, false); r.sol.poser(FISSURE, but.x, but.y, 0, 1); r.secouer(5); }); return 480; };

// --- Grains à part -------------------------------------------------------------------------------------------------------------------
const lambeau = (teinte: number, sombre: number, plus: Partial<Grain> = {}): GrainPret => grain({ forme: 'lambeau', mode: MATIERE, teinte: [teinte], sombre, vie: [720, 1150], taille: [15, 32], vitesse: [60, 215], monte: [90, 270], poids: 430, air: 1.3, frisson: 55, tourne: [-7, 7], angle: [-PI, PI], rebond: 0.12, sort: 0.25, ...plus });
const MIETTES = ['miette-a', 'miette-b', 'miette-c'];
/** Ce qui vole quand on arrache une couche, selon la matière. */
const LAMBEAUX = {
  carton: lambeau(0xd9a565, 0x6b4320), film: lambeau(0xeefaff, 0x86b4cc, { alpha: 0.72 }), blister: lambeau(0xf4fbff, 0x7d93a8, { taille: [11, 23], poids: 620, rebond: 0.3 }), sachet: lambeau(0xffffff, 0xb9c4cf, { alpha: 0.88, poids: 240, air: 1.9 }),
  polystyrene: grain({ forme: 'flocon-b', mode: MATIERE, teinte: [0xffffff], sombre: 0xb4c0cc, vie: [760, 1300], taille: [8, 17], vitesse: [60, 220], monte: [120, 300], poids: 520, air: 1, rebond: 0.5, frisson: 24, sort: 0.2 }),
  bulle: grain({ forme: 'bulle', mode: LUEUR, sombre: 0.3, teinte: [0xd6f7ff], vie: [420, 820], taille: [12, 26], pousse: [0.7, 1.1], vitesse: [40, 150], monte: [60, 190], air: 1.2, frisson: 40, sort: 0.08 })
};
const MIE = grain({ forme: MIETTES, mode: MATIERE, teinte: [0xf0bd6c], sombre: 0x7a4718, vie: [560, 980], taille: [7, 16], vitesse: [50, 190], monte: [120, 300], poids: 860, air: 0.6, rebond: 0.34, tourne: [-9, 9], angle: [-PI, PI], sort: 0.2 });
const CROUTE = grain({ forme: MIETTES, mode: MATIERE, teinte: [0x9a7a5c], sombre: 0x241710, vie: [640, 1100], taille: [8, 20], vitesse: [40, 170], monte: [90, 280], poids: 820, air: 0.6, rebond: 0.3, tourne: [-9, 9], angle: [-PI, PI], sort: 0.25 });
const FICELLE = grain({ forme: 'trait', teinte: [0xf3d9a2], vie: [420, 660], taille: [46, 74], vitesse: [60, 170], monte: [120, 260], poids: 640, air: 0.8, tourne: [-13, 13], angle: [-PI, PI], sort: 0.3, large: 0.9 });
const BRIN = grain({ forme: 'brindille', vie: [620, 980], taille: [26, 42], vitesse: [30, 120], monte: [60, 190], poids: 560, air: 1, frisson: 30, tourne: [-6, 6], angle: [-PI, PI], rebond: 0.2, sort: 0.25 });
const NOTE = grain({ forme: 'signe-note', vie: [640, 980], taille: [22, 32], pousse: [0.9, 1.05], surgit: 0.25, vitesse: [30, 95], monte: [70, 140], air: 0.9, frisson: 60, angle: [-0.35, 0.35], sort: 0.35, essentiel: true });
const COEUR = grain({ forme: 'coeur', vie: [760, 1100], taille: [15, 26], pousse: [0.8, 1.05], surgit: 0.25, vitesse: [8, 40], monte: [50, 105], air: 0.8, frisson: 44, angle: [-0.3, 0.3], sort: 0.35 });
const GROSSE_BULLE = grain({ forme: 'bulle', mode: LUEUR, sombre: 0.3, teinte: [0xd6f7ff], vie: [170, 170], taille: [46, 46], pousse: [0.55, 1.2], sort: 0.05, essentiel: true });
const BRUME = grain({ forme: ['volute-a', 'volute-b', 'volute-c'], mode: MATIERE, teinte: [0xf3f7f9], sombre: 0x9fb0bd, vie: [720, 1150], taille: [56, 92], pousse: [0.75, 1.5], entre: 0.12, sort: 0.7, vitesse: [60, 170], monte: [24, 100], air: 1.1, alpha: 0.72 });
const BRUME_BAS = grain({ forme: ['volute-a', 'volute-b', 'volute-c'], mode: MATIERE, teinte: [0xe6edf2], sombre: 0x8799a8, vie: [780, 1200], taille: [64, 104], pousse: [0.7, 1.5], entre: 0.18, sort: 0.6, vitesse: [30, 130], monte: [-190, -90], air: 1.3, rebond: 0, alpha: 0.78 });
const VENT = MATIERES.S, SEC: Matiere = { ...MATIERES.N, vif: 0xfff4dc, clair: 0xffffff }, ROUGE: Matiere = { ...MATIERES.N, vif: 0xff5a48, clair: 0xffe0d4 }, LAITON: Matiere = { ...MATIERES.N, vif: 0xf0b544, clair: 0xfff3c2 };
const BLE = 0xffd24a, CIEL = 0xbfeaff;

// --- Outils ---------------------------------------------------------------------------------------------------------------------------
interface Envoi { taille?: number; haut?: number; duree?: number; retard?: number; /** Tours sur lui-même. */ tours?: number; z0?: number; z1?: number; mode?: Mode; teinte?: number; sombre?: number; semis?: GrainPret; fin?: () => void }
/** Un objet que l'on voit passer d'un endroit à l'autre, en cloche, avec son ombre au sol. Rend l'instant de son arrivée. */
function envoyer(r: Regie, forme: string, de: Cible, vers: Cible, o: Envoi = {}): number {
  const l = Math.hypot(vers.x - de.x, vers.y - de.y), duree = o.duree ?? Math.max(240, Math.min(460, 220 + l * 0.6)), retard = o.retard ?? 0, haut = o.haut ?? 40 + l * 0.16, z0 = o.z0 ?? de.coeur, z1 = o.z1 ?? vers.coeur, T = o.taille ?? 44, sens = vers.x >= de.x ? 1 : -1;
  r.puis(retard, () => {
    const a = r.air.acteur(forme, o.mode ?? PEINT, T, o.teinte ?? 0xffffff, o.sombre ?? 0), ombre = r.sol.acteur('halo', LUEUR, T * 1.2, 0, 0.55, 0.5); let reste = 0;
    const placer = (k: number): void => { a.x = ombre.x = de.x + (vers.x - de.x) * k; ombre.y = de.y + (vers.y - de.y) * k; a.y = ombre.y - (z0 + (z1 - z0) * k + 4 * haut * k * (1 - k)); a.angle = sens * (o.tours ?? 1) * TOUR * k; };
    placer(0);
    r.acte(0, duree, (k, dt) => { placer(k); if (o.semis) for (reste += dt / 26; reste >= 1; reste--) r.air.jeter(o.semis, 1, a.x, a.y, 0, 5, 0.6, 0.8); }, () => { r.air.rendre(a); r.sol.rendre(ombre); o.fin?.(); });
  });
  return retard + duree;
}
/** Un objet tombe du ciel, rebondit une fois, et s'efface : ce qu'il annonçait a pris sa place. */
function choir(r: Regie, forme: string, x: number, y: number, taille: number, retard = 0): void {
  r.puis(retard, () => {
    const a = r.air.acteur(forme, PEINT, taille), ombre = r.sol.acteur('halo', LUEUR, taille * 1.4, 0, 0.55, 0.5), penche = entre(-0.5, 0.5); let touche = false; a.x = ombre.x = x; ombre.y = y;
    r.acte(0, 600, k => {
      const t = k * 600, z = t < 220 ? 200 * (1 - (t / 220) ** 2) : t < 390 ? 20 * Math.sin((t - 220) / 170 * PI) : 0;
      a.y = y - taille * 0.3 - z; a.angle = t < 220 ? penche : penche * Math.max(0, 1 - (t - 220) / 120); a.alpha = k < 0.8 ? 1 : (1 - k) / 0.2; ombre.alpha = 0.55 * a.alpha * (1 - z / 260);
      if (t >= 220 && !touche) { touche = true; r.sol.poser(SOUFFLE, x, y, 0, 0.7); r.sol.jeter(POUDRE, 5, x, y, 0, 8, 0.9, 0.8); r.secouer(1.4); }
    }, () => { r.air.rendre(a); r.sol.rendre(ombre); });
  });
}
const livraison = (forme: string, taille: number): Scenette => (r, _de, cases, but) => { let n = 0; parCases(r, cases, but, 14, 0, 130, (x, y, t) => { if (n++ < 6) choir(r, forme, x, y, taille, t); else r.sol.jeter(POUDRE, 3, x, y, 0, 8, 0.8, 0.8, 0, TOUR, t + 200); }); return 430; };
/** On arrache une couche : deux griffures, et ce qui vole. */
const dechirer = (morceaux: GrainPret, n = 16): Scenette => (r, _de, _c, but) => {
  const { x, y, coeur: z } = but, g = Math.max(0.9, Math.min(1.7, but.h / 84));
  balayer(r, SEC, x - 8 * g, y - z, 58 * g, -PI * 0.62, PI * 0.36, 11 * g, 110, 0, 1); balayer(r, SEC, x + 10 * g, y - z + 4, 54 * g, -PI * 0.3, -PI * 1.32, 11 * g, 110, 90, 1);
  r.puis(110, () => { r.air.jeter(morceaux, n, x, y, z + 6, 26 * g, 1, g); r.sol.poser(SOUFFLE, x, y, 0, g); r.secouer(3); });
  return 460;
};
/** Une bouffée de notes, de toutes les couleurs. */
const chanter = (r: Regie, c: Cible, n: number, force = 1, retard = 0): void => { [0xffe07a, 0xff9ab4, 0x9fe6ff, 0xc4f58a].forEach((t, i) => r.air.jeter(NOTE, Math.ceil((n - i) / 4), c.x, c.y, c.h * 0.7, 16, force, 1, 0, TOUR, retard + i * 60, 160, t)); };
/** Une pluie de pièces, un anneau d'or : du Blé retrouvé. */
const dorer = (r: Regie, c: Cible, n: number, z = 0): void => { r.air.jeter(PIECE, n, c.x, c.y, z, 8); r.air.jeter(BRILLE, 5, c.x, c.y, z + 8, 22, 1, 1); r.sol.poser(ANNEAU, c.x, c.y, 0, 0.75, 0, 0, BLE); };
const chacun = (r: Regie, cases: readonly Case[], f: (c: Cible, i: number) => void): void => cases.slice(0, 5).forEach((c, i) => f(r.cible(r.vue.point(c)), i));
const barrer: Scenette = (r, de, c, but) => choc(r, de, c, but);
/** Une clochette : trois anneaux d'or qui montent. */
const sonner = (r: Regie, c: Cible): void => { for (let i = 0; i < 3; i++) r.air.poser(ANNEAU, c.x, c.y, c.h * 0.8, 0.7 + i * 0.3, 0, i * 120, 0xffe08a); r.air.jeter(BRILLE, 9, c.x, c.y, c.h * 0.7, 30, 1, 1.1, 0, TOUR, 0, 200); };
/** Un cri : des anneaux chauds qui s'élargissent. */
const hurler = (r: Regie, c: Cible, n: number): void => { for (let i = 0; i < n; i++) { r.sol.poser(ONDE, c.x, c.y, 0, 0.8 + i * 0.18, 0, i * 110, i & 1 ? 0xffd0a0 : 0xff7a4a); r.air.poser(ANNEAU, c.x, c.y, c.coeur, 0.9 + i * 0.3, 0, i * 110, 0xffd0a0); } };

// --- Les gestes, par nom d'effet ---------------------------------------------------------------------------------------------------------
export const GESTES: Readonly<Record<string, Scenette>> = {
  // Al-Djinn
  lucidite: (r, _de, _c, but) => { r.air.jeter(PAPIER, 6, but.x, but.y, but.coeur + 10, 10); for (let i = 0; i < 2; i++) r.air.poser(MONTE, but.x, but.y, 0, 1, 0, i * 120, i ? 0xffffff : CIEL); r.air.jeter(BRILLE, 8, but.x, but.y, 12, 26, 1, 1, 0, TOUR, 60, 220, CIEL); r.sol.poser(RESSERRE, but.x, but.y, 0, 1, 0, 0, CIEL); return 440; },
  'voeux-offerts': (r, de, cases) => {
    r.air.poser(RAYONS, de.x, de.y, de.coeur, 1, 0, 0, 0xffe39a); r.air.jeter(FUMEE, 4, de.x, de.y, 6, 20, 0.8, 1, 0, TOUR, 0, 80, 0xb8a0ff, 0x3c2a78);
    chacun(r, cases, (q, i) => envoyer(r, 'etoile', de, q, { taille: 36, retard: 100 + i * 80, tours: 1.5, semis: BRILLE, fin: () => { r.sol.poser(ANNEAU, q.x, q.y, 0, 0.7, 0, 0, BLE); r.air.jeter(BRILLE, 6, q.x, q.y, q.coeur, 20); r.air.poser(POINT, q.x, q.y, q.coeur, 1.2, 0, 0, 0xfff0b0); } }));
    return 420 + Math.min(5, cases.length) * 80;
  },
  // Le Brochet-Doré
  courant: (r, de, _c, but) => { r.sol.poser(ANNEAU, de.x, de.y, 0, 0.6, 0, 0, 0x9cecff); return envoyer(r, 'fx-vague', de, but, { taille: 96, haut: 3, tours: 0, z0: 18, z1: 18, duree: 330, semis: MATIERES.E.eclats, fin: () => { r.sol.poser(ANNEAU, but.x, but.y, 0, 0.7, 0, 0, 0x9cecff); r.air.jeter(VAPEUR, 3, but.x, but.y, 8, 14); } }); },
  'terre-barrage': (r, de, cases, but) => { r.air.jeter(MOTTE, 9, but.x, but.y, 40, 20, 0.8, 1.4); return frapperTout('T', 0.6)(r, de, cases, but); }, 'boum-barrage': barrer, 'choc-barrage': barrer,
  // Le Casse-Rhino
  'ole-torchon': (r, de, _c, but) => {
    const a = r.air.acteur('torchon', PEINT, 80), s = but.x >= de.x ? 1 : -1; a.x = de.x; a.y = de.y - de.coeur;
    r.acte(0, 520, k => { const u = k * TOUR; a.x = de.x + s * 40 * Math.cos(u); a.y = de.y - de.coeur - 6 - 12 * Math.sin(u); a.angle = 0.45 * Math.sin(u * 2); a.alpha = k < 0.86 ? 1 : (1 - k) / 0.14; }, () => r.air.rendre(a));
    balayer(r, ROUGE, de.x, de.y - de.coeur, 56, PI * 0.95, PI * 2.05, 14, 170, 60, 0.62); r.sol.jeter(TERRE, 5, but.x, but.y, 0, 14, 1.2, 1, 0, TOUR, 120, 160); r.air.jeter(BRILLE, 6, de.x, de.y, de.h * 0.8, 26, 1, 1, 0, TOUR, 160, 200, 0xffd9a0);
    return 520;
  },
  'ding-tirage': (r, de, c, but) => { sonner(r, but); return papiers(r, de, c, but); },
  // Le Champ-Pignon
  'boutique-ouvre': (r, _de, _c, but) => { sonner(r, but); r.sol.poser(HALO_SOL, but.x, but.y, 0, 1, 0, 0, 0xffdf9a); r.air.poser(COLONNE, but.x, but.y + 12, 0, 0.8, 0, 60, 0xffe7b0); return 420; },
  'champi-gnon': (r, de, cases, but) => {
    const a = Math.atan2(but.y - de.y, but.x - de.x), g = Math.max(0.9, but.h / 84);
    for (let i = 0; i < 3; i++) r.puis(i * 150, () => {
      const s = i & 1 ? -1 : 1, fort = i === 2, x = but.x + (fort ? 0 : s * 16 * g), y = but.y - but.coeur - (fort ? 6 : 0);
      balayer(r, fort ? LAITON : SEC, x - Math.cos(a) * 34, y - Math.sin(a) * 20, (fort ? 64 : 44) * g, a - 1.7 * s, a + 1.2 * s, (fort ? 20 : 11) * g, fort ? 130 : 95, 0, 0.9);
      r.puis(70, () => { coup(r, 'N', { ...but, x: but.x + (fort ? 0 : s * 14) }, fort ? 0.8 : 0.12, false); if (fort) { r.sol.poser(FISSURE, but.x, but.y, 0, 1.2); r.air.jeter(ETOILE, 6, but.x, but.y, but.h * 0.8, 10); r.secouer(6); parCases(r, cases, but, 8, 0, 80, (X, Y, t) => r.sol.jeter(TERRE, 2, X, Y, 0, 10, 0.8, 0.8, 0, TOUR, t)); } });
    });
    return 480;
  },
  garde: (r, _de, _c, but) => { const g = Math.max(0.85, but.h / 84), y = but.y - but.coeur; balayer(r, VENT, but.x, y, 48 * g, PI * 0.72, PI * 1.66, 13 * g, 130, 0, 1); balayer(r, VENT, but.x, y, 48 * g, PI * 0.28, -PI * 0.66, 13 * g, 130, 50, 1); r.sol.poser(RESSERRE, but.x, but.y, 0, 0.9 * g, 0, 0, CIEL); r.sol.jeter(POUDRE, 4, but.x, but.y, 0, 8, 0.9, 0.8); return 330; },
  compte: (r, _de, _c, but) => {
    for (let i = 0; i < 3; i++) { r.sol.poser(ANNEAU, but.x, but.y, 0, 0.5 + i * 0.22, 0, i * 190, i < 2 ? 0xfff0cc : BLE); r.air.jeter(ETOILE, 2, but.x, but.y, but.h * 0.7, 18, 0.5, 0.9, 0, TOUR, i * 190); }
    r.air.poser(COLONNE, but.x, but.y + 14, 0, 1.1, 0, 380, 0xffe7a0); r.air.poser(MONTE, but.x, but.y, 0, 1, 0, 380, BLE); r.air.jeter(BRILLE, 9, but.x, but.y, 6, 26, 1.1, 1, 0, TOUR, 380, 160); return 600;
  },
  'fil-coupe': (r, _de, _c, but) => { r.air.poser(FLASH, but.x, but.y, but.coeur * 0.5, 0.6); r.air.jeter(FICELLE, 4, but.x, but.y, 14, 8, 1, 0.9); r.air.jeter(MATIERES.C.eclats, 6, but.x, but.y, 12, 5, 0.7, 0.8); r.sol.jeter(POUDRE, 4, but.x, but.y, 0, 10, 0.8, 0.8); return 340; },
  'pousse-boutique': (r, de, cases, but) => { if (!cases.length) { papiers(r, de, cases, de); return 400; } parCases(r, cases, but, 6, 0, 200, (x, y, t) => r.puis(t, () => { r.sol.poser(FISSURE, x, y, 0, 0.7); r.sol.jeter(TERRE, 4, x, y, 0, 12, 0.9, 1); r.air.jeter(MOTTE, 5, x, y, 4, 10, 0.7, 0.8); r.air.poser(MONTE, x, y, 0, 0.9, 0, 80, 0xffd8a0); r.air.jeter(BRILLE, 3, x, y, 16, 14, 1, 1, 0, TOUR, 120, 120); })); return 480; },
  // Le Colissos
  'ficelle-casse': (r, _de, _c, but) => { const z = but.coeur; r.air.poser(FLASH, but.x, but.y, z, 0.8); r.air.jeter(FICELLE, 6, but.x, but.y, z, 20, 1.1, but.h / 84); r.air.jeter(LAMBEAUX.carton, 4, but.x, but.y, z, 20, 0.8); r.sol.poser(SOUFFLE, but.x, but.y, 0, 0.9); r.secouer(2.5); return 380; },
  // Le Contenant : une couche, une matière
  'dechire-carton': dechirer(LAMBEAUX.carton), 'dechire-film': dechirer(LAMBEAUX.film), 'dechire-blister': dechirer(LAMBEAUX.blister, 18), 'dechire-polystyrene': dechirer(LAMBEAUX.polystyrene, 24), 'dechire-bulle': dechirer(LAMBEAUX.bulle, 18), 'dechire-sachet': dechirer(LAMBEAUX.sachet, 12),
  'blister-fendu': (r, _de, _c, but) => { r.air.poser(FLASH, but.x, but.y, but.coeur, 1.1); r.air.jeter(LAMBEAUX.blister, 9, but.x, but.y, but.coeur, 16, 0.9, 1); r.sol.poser(ANNEAU, but.x, but.y, 0, 0.8, 0, 0, CIEL); r.secouer(2.5); return 340; },
  'biscuit-sort': (r, _de, _c, but) => { r.sol.poser(SOUFFLE, but.x, but.y, 0, 0.9); r.air.jeter(MIE, 13, but.x, but.y, 10, 12); r.air.jeter(BRILLE, 5, but.x, but.y, but.coeur, 24); r.air.jeter(MATIERES.E.eclats, 3, but.x, but.y, but.h * 0.8, 8, 0.6, 0.8, 0, TOUR, 160, 200); r.sol.poser(ANNEAU, but.x, but.y, 0, 0.8, 0, 0, BLE); return 420; },
  'boite-pliee': (r, _de, _c, but) => {
    const T = Math.max(70, but.h * 1.05), a = r.air.acteur('colis', PEINT, T); a.x = but.x; a.y = but.y - T * 0.32;
    r.acte(0, 560, k => { const p = k < 0.25 ? 0 : k < 0.6 ? ((k - 0.25) / 0.35) ** 2 : 1; a.aplat = 1 - 0.84 * p; a.taille = T * (1 + 0.28 * p); a.y = but.y - T * 0.32 * (1 - 0.9 * p); a.alpha = k < 0.78 ? 1 : (1 - k) / 0.22; }, () => r.air.rendre(a));
    r.puis(330, () => { r.sol.poser(SOUFFLE, but.x, but.y, 0, 1.1); r.sol.jeter(POUDRE, 6, but.x, but.y, 0, 16); r.air.jeter(LAMBEAUX.carton, 5, but.x, but.y, 8, 20, 0.7); r.secouer(2); }); return 560;
  },
  'renvoi-film': (r, de, _c, but) => { r.air.poser(ANNEAU, de.x, de.y, de.coeur, 0.8, 0, 0, CIEL); r.air.poser(FLASH, de.x, de.y, de.coeur, 0.8, 0, 0, CIEL); return envoyer(r, 'eclat', de, but, { taille: 52, mode: LUEUR, teinte: CIEL, sombre: 0.4, haut: 8, duree: 230, retard: 50, tours: 1, semis: BRILLE, fin: () => r.air.poser(POINT, but.x, but.y, but.coeur, 1.2, 0, 0, CIEL) }); },
  'sachet-vole': (r, de) => {
    const T = Math.max(46, de.h * 0.6), a = r.air.acteur('lambeau', MATIERE, T, 0xffffff, 0xaebccb); a.x = de.x; a.y = de.y - de.coeur;
    r.acte(0, 620, k => { a.x = de.x + Math.sin(k * 9) * 36 * k; a.y = de.y - de.coeur - 150 * k * k - 10 * k; a.angle = Math.sin(k * 7) * 0.7; a.alpha = 0.92 * (k < 0.7 ? 1 : (1 - k) / 0.3); }, () => r.air.rendre(a));
    for (let i = 0; i < 2; i++) balayer(r, VENT, de.x, de.y - 16 - i * 34, 44 - i * 6, i * 2.4, i * 2.4 + 5, 8, 240, i * 90, 0.45); r.sol.poser(SOUFFLE, de.x, de.y, 0, 0.9); return 560;
  },
  'bulle-pop': (r, _de, cases, but) => { parCases(r, cases, but, 9, 0, 170, (x, y, t) => { r.air.poser(GROSSE_BULLE, x, y, 24, 1, 0, t); r.air.poser(ANNEAU, x, y, 24, 0.4, 0, t + 150, CIEL); r.air.jeter(MATIERES.E.eclats, 4, x, y, 24, 4, 0.6, 0.6, 0, TOUR, t + 150); r.air.jeter(BRILLE, 1, x, y, 30, 8, 1, 1, 0, TOUR, t + 150); }); return 400; },
  'colis-tombe': livraison('colis', 56), 'carton-livre': livraison('colis', 60), 'chute-arrivage': livraison('colis', 56),
  // L'Élé-Clair, les volets de Nozferatu, le Pic-Arctique
  'volet-ouvert': (r, de, cases, but) => { r.air.poser(FLASH, de.x, de.y, 40, 0.7); r.air.poser(RAYONS, de.x, de.y, 46, 0.9, 0, 0, 0xfff0b8); parCases(r, cases, de, 12, 40, 260, (x, y, t, d) => { r.sol.poser(HALO_SOL, x, y, 0, 0.6, 0, t, 0xffe7a0); if (d > 0.5) r.air.poser(COLONNE, x, y + 10, 0, 0.6, 0, t, 0xfff0b8, -1, 0.8); }); if (!cases.length) r.sol.poser(HALO_SOL, but.x, but.y, 0, 1, 0, 0, 0xffe7a0); return 520; },
  grille: (r, _de, _c, but) => { r.air.poser(COLONNE, but.x, but.y + 12, 0, 1, 0, 0, 0xffe39a); for (let i = 0; i < 3; i++) r.air.poser(LANGUE, but.x + (i - 1) * 16, but.y + 3, 0, 0.9, 0, 60 + i * 50); r.air.jeter(FUMEE, 5, but.x, but.y, 18, 12, 0.9, 0.9, 0, TOUR, 140, 180); r.air.jeter(CROUTE, 6, but.x, but.y, 8, 8, 0.7, 0.8, 0, TOUR, 200); return 480; },
  miettes: (r, _de, _c, but) => { r.air.poser(COLONNE, but.x, but.y + 12, 0, 0.8, 0, 0, 0xffe39a); r.air.jeter(CROUTE, 16, but.x, but.y, 22, 14); r.air.jeter(FUMEE, 4, but.x, but.y, 14, 14, 0.8, 0.9, 0, TOUR, 60, 120); r.sol.poser(SOUFFLE, but.x, but.y, 0, 0.8); return 460; },
  'eau-armure': (r, de, c, but) => { r.air.jeter(MATIERES.E.eclats, 8, but.x, but.y, but.coeur, 18, 0.9); return frapperTout('E')(r, de, c, but); },
  // La Grande Frayeur, le Haut-Chant
  'brume-tombe': (r, de, cases) => { r.air.jeter(BRUME_BAS, 13, de.x, de.y, 150, 90, 1, 1.1, 0, TOUR, 0, 260); parCases(r, cases, de, 6, 120, 200, (x, y, t) => { r.air.poser(BRUME_BAS, x, y, 110, 0.8, 0, t); r.sol.poser(RESSERRE, x, y, 0, 0.7, 0, t, 0xaec2d0); }); return 600; },
  'brume-dissipee': (r, _de, _c, but) => { r.air.jeter(BRUME, 11, but.x, but.y, 20, 24); r.air.poser(RAYONS, but.x, but.y, but.coeur, 1.1, 0, 120, 0xffffff, -1, 0.8); r.sol.poser(ANNEAU, but.x, but.y, 0, 1.3, 0, 40, 0xf2f8ff); return 520; },
  oreilles: (r, _de, _c, but) => { chanter(r, but, 8); r.air.poser(RESSERRE, but.x, but.y, but.h * 0.78, 0.7, 0, 0, 0xffe07a); r.sol.poser(RESSERRE, but.x, but.y, 0, 0.8, 0, 60, 0xffe07a); return 480; },
  'rire-apaise': (r, _de, _c, but) => { soigner(r, but, 0.3); r.air.jeter(COEUR, 6, but.x, but.y, but.coeur, 24, 1, 1, 0, TOUR, 60, 260); return 520; },
  'hurle-le-tube': (r, de, cases) => { hurler(r, de, 3); chanter(r, de, 12, 1.9); chacun(r, cases, q => r.sol.poser(ANNEAU, q.x, q.y, 0, 0.8, 0, 240, 0xff9ab4)); return 520; },
  'hurle-larsen': (r, de, _c, but) => { foudroyer(r, de.x, de.y - de.coeur, but.x, but.y - but.coeur, 9, 260, 0, 16, 0xff9ab4); foudroyer(r, but.x, but.y - but.coeur, de.x, de.y - de.coeur, 6, 240, 60, 22, CIEL); r.puis(120, () => { hurler(r, but, 2); r.secouer(3); }); return 480; },
  'sonne-reprise': (r, _de, _c, but) => { sonner(r, but); chanter(r, but, 5, 0.9, 120); return 460; },
  // La Hyène, la Foire-Grenouille, le Moineau, le Promo-Cachalot
  'rire-etrangle': (r, de) => { for (let i = 0; i < 3; i++) { r.air.jeter(VAPEUR, 2, de.x, de.y, de.h * 0.7, 6, 1.6, 0.9, 0, TOUR, i * 150); r.sol.poser(SOUFFLE, de.x, de.y, 0, 0.45 + i * 0.12, 0, i * 150); r.puis(i * 150, () => r.secouer(1.2)); } r.air.jeter(ETOILE, 4, de.x, de.y, de.h * 0.8, 14, 0.6, 1, 0, TOUR, 380); return 540; },
  'chute-objet': (r, de, cases, but) => { r.air.jeter(MATIERES.E.eclats, 7, de.x, de.y, de.coeur, 8, 0.9); if (!cases.length) { r.air.jeter(PIECE, 5, de.x, de.y, de.coeur, 8); return 400; } return envoyer(r, 'prix', de, but, { taille: 46, tours: 1.5, fin: () => { r.sol.jeter(POUDRE, 4, but.x, but.y, 0, 8); r.air.jeter(BRILLE, 5, but.x, but.y, but.coeur, 18); } }) + 40; },
  'poudre-miettes': (r, _de, _c, but) => { r.air.jeter(MIE, 10, but.x, but.y, 34, 16, 0.6); r.sol.jeter(POUDRE, 3, but.x, but.y, 0, 10, 0.7, 0.8); return 320; },
  'chute-brindille': (r, _de, _c, but) => { r.air.jeter(BRIN, 6, but.x, but.y, 56, 20, 0.8, 1, 0, TOUR, 0, 160); r.sol.jeter(POUDRE, 4, but.x, but.y, 0, 14, 0.8, 0.9, 0, TOUR, 200); r.sol.poser(SOUFFLE, but.x, but.y, 0, 0.7, 0, 200); return 400; },
  'envol-moineau': (r, de) => { r.sol.poser(SOUFFLE, de.x, de.y, 0, 1.1); r.sol.jeter(POUDRE, 6, de.x, de.y, 0, 14); r.air.jeter(PLUME, 11, de.x, de.y, de.coeur, 18, 0.8); r.air.jeter(BRIN, 3, de.x, de.y, 12, 16, 0.8); return 460; },
  'recharge-ventre': (r, _de, _c, but) => { soigner(r, but, 0.7); r.air.jeter(LAMBEAUX.bulle, 9, but.x, but.y, but.coeur, 28, 0.6, 1, 0, TOUR, 60, 260); return 560; },
  // Le Metrognome
  'tic-du-pied': (r, _de, _c, but) => { for (let i = 0; i < 2; i++) { r.sol.poser(ANNEAU, but.x, but.y, 0, 0.42 + i * 0.22, 0, i * 190, i ? BLE : 0xfff0cc); r.sol.jeter(POUDRE, 3, but.x, but.y, 0, 6, 0.8, 0.7, 0, TOUR, i * 190); } r.air.jeter(BRILLE, 6, but.x, but.y, 8, 20, 1, 1, 0, TOUR, 200, 100, BLE); return 360; },
  'garde-balancier': (r, _de, _c, but) => { const g = Math.max(0.9, but.h / 84); balayer(r, LAITON, but.x, but.y - 128 * g, 108 * g, PI * 0.9, PI * 0.1, 19 * g, 230, 0, 0.95); r.puis(125, () => { coup(r, 'N', but, 0.4, false); r.sol.poser(ANNEAU, but.x, but.y, 0, 0.8, 0, 0, BLE); r.secouer(3); }); return 400; },
  // Le Rat-Co et ses sacs de Blé
  'sac-vole': (r, de, _c, but) => envoyer(r, 'sac', de, but, { taille: 48, z0: 4, z1: but.h * 0.9, haut: 44, semis: BRILLE, fin: () => r.air.jeter(PIECE, 4, but.x, but.y, but.h * 0.9, 6) }) + 40,
  'sac-en-joue': (r, de, _c, but) => envoyer(r, 'sac', de, but, { taille: 48, z0: de.h * 0.9, z1: but.coeur + but.h * 0.12, tours: 1.5, fin: () => { const y = but.y - but.coeur - but.h * 0.1; balayer(r, SEC, but.x, y + 24, 44, PI * 1.12, PI * 1.88, 12, 110, 0, 0.95); balayer(r, SEC, but.x, y - 24, 44, PI * 0.88, PI * 0.12, 12, 110, 0, 0.95); r.air.jeter(PIECE, 6, but.x, but.y, but.coeur, 8); r.air.poser(POINT, but.x, but.y, but.coeur, 1.2, 0, 60, BLE); } }) + 130,
  'rat-fle': (r, de, cases) => {
    r.sol.poser(RESSERRE, de.x, de.y, 0, 2.6, 0, 0, BLE); r.sol.poser(RESSERRE, de.x, de.y, 0, 1.8, 0, 160, BLE); r.air.poser(RAYONS, de.x, de.y, de.coeur, 1.1, 0, 0, 0xffe39a); r.secouer(4);
    chacun(r, cases, (q, i) => { for (let j = 0; j < 3; j++) envoyer(r, 'goutte', q, de, { mode: MATIERE, teinte: BLE, sombre: 0x9a5a10, taille: 17, retard: 60 + i * 45 + j * 60, haut: 36 + j * 22, tours: 0 }); r.air.jeter(PIECE, 3, q.x, q.y, q.coeur, 8, 0.7); }); return 640;
  },
  recrache: (r, de, cases) => { r.air.poser(FLASH, de.x, de.y, de.coeur, 1.1, 0, 0, 0xfff0c0); r.sol.poser(SOUFFLE, de.x, de.y, 0, 1.2); r.air.jeter(PIECE, 12, de.x, de.y, de.coeur, 10, 1.3); r.secouer(3); chacun(r, cases, (q, i) => envoyer(r, 'sac', de, q, { taille: 44, retard: 50 + i * 60, tours: 1.5, z1: 10, fin: () => dorer(r, q, 4, 8) })); return 480 + Math.min(5, cases.length) * 50; },
  'rat-fle-ratee': (r, _de, _c, but) => { r.sol.poser(RESSERRE, but.x, but.y, 0, 1.6, 0, 0, 0x9db4c8); r.air.jeter(FUMEE, 6, but.x, but.y, but.coeur, 18, 0.8, 1, 0, TOUR, 0, 160); r.air.jeter(PIECE, 2, but.x, but.y, but.coeur, 8, 0.5); return 440; },
  'trone-casse': (r, _de, _c, but) => {
    coup(r, 'N', but, 0.7, false); r.sol.poser(FISSURE, but.x, but.y, 0, 1.2); r.secouer(5);
    const a = r.air.acteur('roulette', PEINT, 34), ombre = r.sol.acteur('halo', LUEUR, 40, 0, 0.55, 0.5); a.x = ombre.x = but.x; a.y = but.y; ombre.y = but.y + 14;
    r.acte(60, 900, k => { const u = 1 - (1 - k) * (1 - k), z = 26 * Math.abs(Math.sin(k * 7)) * (1 - k); a.x = ombre.x = but.x + 30 + 128 * u; ombre.y = but.y + 14 + 40 * u; a.y = ombre.y - 14 - z; a.angle = 128 * u / 15; a.alpha = k < 0.8 ? 1 : (1 - k) / 0.2; ombre.alpha = 0.5 * a.alpha; }, () => { r.air.rendre(a); r.sol.rendre(ombre); });
    return 540;
  },
  'sac-rendu': (r, _de, _c, but) => { r.air.poser(RAYONS, but.x, but.y, 26, 0.8, 0, 0, 0xffe39a); return envoyer(r, 'sac', but, but, { taille: 48, z0: 30, z1: 14, haut: 44, tours: 0, duree: 380, fin: () => dorer(r, but, 9, 14) }) + 120; }
};

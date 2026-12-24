// Ce qui arrive sur la cible : le coup, le soin, le bouclier, les états, la chute… et ce qui se pose au sol.
import type { Case, ElementSort } from '../../types/commun';
import type { EtatId } from '../../types/contenu';
import type { ObjetAuSol } from '../../combat/types';
import type { Cible, Regie } from './regie';
import { MATIERE } from './lot';
import { balayer, foudroyer, parCases } from './gestes';
import { ANNEAU, BRILLE, COLONNE, ETOILE, FARINE, FISSURE, FLASH, FOUDRE, FUMEE, HALO_SOL, HERBE, LANGUE, MATIERES, MONTE, MOTTE, OR, PLUME, POINT, POUDRE, RAYONS, RESSERRE, SOUFFLE, TERRE, VAPEUR } from './matieres';
import { type GrainPret, alea, entre, grain } from './nuee';

const PI = Math.PI, TOUR = PI * 2, borne = (v: number, a: number, b: number): number => (v < a ? a : v > b ? b : v);

// --- Coup reçu ----------------------------------------------------------------------------------------------------------------
/** `force` de 0 à 1. Le coup part du cœur ; ce qui est lourd retombe aux pieds. */
export function coup(r: Regie, e: ElementSort, c: Cible, force: number, maitre: boolean): void {
  const m = MATIERES[e], f = borne(force, 0, 1), g = (0.72 + 0.62 * Math.sqrt(f) + (maitre ? 0.18 : 0)) * borne(c.h / 84, 0.85, 1.5), { x, y } = c, z = c.coeur, n = Math.round(5 + 13 * f + (maitre ? 5 : 0)), { air, sol } = r;
  r.lueurs.allumer(x, y - z * 0.5, 120 * g, m.vif, 0.9, 360);
  sol.poser(HALO_SOL, x, y, 0, g * 1.05, 0, 0, m.vif);
  if (maitre) eclatDor(r, x, y, z, g);
  if (f > 0.12 || maitre) sol.poser(ANNEAU, x, y, 0, g * 0.92, 0, 20, e === 'N' ? 0xffd98a : m.vif);
  if (f > 0.4 || maitre) r.secouer(maitre ? 4.5 : 1.2 + 2 * f);

  if (e === 'F') {
    air.jeter(FUMEE, 1 + Math.round(3 * f), x, y, z + 4, 14 * g, 1, g, 0, TOUR, 70, 120);
    air.poser(m.corps, x, y, z, g, 0); air.poser(POINT, x, y, z, g * 1.2, 0, 0, 0xfff3c4);
    for (let i = 0; i < 2 + Math.round(2 * f); i++) air.poser(LANGUE, x + entre(-24, 24) * g, y + entre(-3, 7), 0, g * entre(0.65, 1), 0, 60 + i * 35);
    air.jeter(m.eclats, n, x, y, z, 8, 0.85 + 0.5 * f, 0.9 + 0.4 * f); air.jeter(m.trainee, 4 + Math.round(5 * f), x, y, z - 8, 20 * g, 1, 1, 0, TOUR, 60, 160);
  } else if (e === 'E') {
    sol.poser(ANNEAU, x, y, 0, g * 0.6, 0, 110, m.vif, -1, 0.8);
    air.poser(m.corps, x, y + 7, 0, g); air.poser(POINT, x, y, z, g, 0, 0, m.clair);
    air.jeter(m.eclats, n + 3, x, y, z * 0.7, 26 * g, 0.85 + 0.45 * f, 0.85 + 0.45 * f); air.jeter(VAPEUR, 2 + Math.round(3 * f), x, y, z * 0.6, 16 * g, 1, g, 0, TOUR, 90, 160); air.jeter(m.menu, 3 + Math.round(4 * f), x, y, z * 0.5, 18, 1, 1, 0, TOUR, 60, 160);
  } else if (e === 'T') {
    sol.poser(FISSURE, x, y, 0, g); sol.jeter(TERRE, 5 + Math.round(4 * f), x, y, 0, 8, 0.8 + 0.4 * f, g);
    air.poser(m.corps, x, y + 9, 0, g); air.poser(POINT, x, y, z * 0.8, g * 0.9, 0, 0, 0xffe2b0, -1, 0.8);
    air.jeter(m.eclats, n, x, y, 6, 12, 0.85 + 0.4 * f, 0.85 + 0.35 * f); air.jeter(HERBE, 2 + Math.round(3 * f), x, y, 10, 12, 1);
  } else if (e === 'S') {
    const s = alea() * TOUR; air.jeter(FARINE, 7 + Math.round(5 * f), x, y, z * 0.8, 6, 0.8 + 0.4 * f, g);
    air.poser(m.corps, x, y, z, g, s); air.poser(m.corps, x, y, z, g * 0.86, s + PI, 40); air.poser(POINT, x, y, z, g * 0.7, 0, 0, 0xffffff, -1, 0.8);
    air.jeter(m.eclats, 5 + Math.round(6 * f), x, y, z, 6, 0.85 + 0.4 * f, 0.9 + 0.3 * f);
  } else if (e === 'C') {
    air.poser(FOUDRE, x, y + 4, 0, g * 1.25); air.poser(m.corps, x, y, z, g, 0, 30); air.poser(FLASH, x, y, z, g * 0.85, 0, 0, 0xffffff);
    const s = alea() * TOUR; for (let i = 0; i < 2 + Math.round(2 * f); i++) { const a = s + i * 2.1, l = (50 + 26 * f) * g; foudroyer(r, x, y - z, x + Math.cos(a) * l, y - z + Math.sin(a) * l * 0.85, 7 * g, 210, 10 + i * 26, 12, i & 1 ? 0xffa8d4 : 0xffd23a); }
    air.jeter(m.eclats, n + 4, x, y, z, 6, 0.8 + 0.4 * f, 0.9 + 0.3 * f); air.jeter(m.menu, 4 + Math.round(4 * f), x, y, z, 24 * g, 1, 1, 0, TOUR, 60, 170);
  } else {
    sol.poser(SOUFFLE, x, y, 0, g * 0.8); air.jeter(POUDRE, 4 + Math.round(3 * f), x, y, z * 0.7, 6, 0.9, 0.8 * g); air.poser(m.corps, x, y, z, g);
    air.jeter(m.eclats, 3 + Math.round(6 * f), x, y, z, 8, 0.85 + 0.4 * f); air.jeter(ETOILE, 2 + Math.round(4 * f), x, y, z, 8, 0.9 + 0.3 * f);
  }
}
/** Le Coup de maître : rayons, anneau et pluie d'or. */
function eclatDor(r: Regie, x: number, y: number, z: number, g: number): void {
  const { air, sol } = r;
  sol.poser(HALO_SOL, x, y, 0, g * 1.5, 0, 0, 0xffc53a); sol.poser(ANNEAU, x, y, 0, g * 1.5, 0, 60, 0xffd75a);
  air.poser(RAYONS, x, y, z, g * 0.92); air.poser(FLASH, x, y, z, g * 1.7, 0, 0, 0xfff0b0);
  air.jeter(OR, 15, x, y, z, 10, 1, 1.05, 0, TOUR, 40); air.jeter(ETOILE, 5, x, y, z, 10, 1.25, 1.1, 0, TOUR, 40); air.jeter(BRILLE, 6, x, y, z, 44 * g, 1, 1.1, 0, TOUR, 120, 260, 0xffe58a);
}

// --- Soin, bouclier -----------------------------------------------------------------------------------------------------------------
const SPIRALE = grain({ forme: 'fx-coeur', vie: [920, 920], taille: [104, 104], pousse: [0.8, 1.06], entre: 0.18, sort: 0.4, monte: [15, 15], pied: true, alpha: 0.95, essentiel: true });
const TROUSSE = grain({ forme: 'feuille', mode: MATIERE, teinte: [0xc9f27c], sombre: 0x2f7a2c, vie: [760, 1150], taille: [10, 17], pousse: [0.7, 1], entre: 0.15, sort: 0.35, vitesse: [6, 30], monte: [46, 96], air: 0.6, frisson: 46, tourne: [-4, 4], angle: [-PI, PI] });
export function soigner(r: Regie, c: Cible, force: number): void {
  const g = borne(c.h / 84, 0.85, 1.5) * (0.92 + 0.22 * force), n = Math.round(6 + 8 * force);
  r.lueurs.allumer(c.x, c.y - c.coeur * 0.5, 100 * g, 0xbdf08a, 0.7, 760);
  r.sol.poser(HALO_SOL, c.x, c.y, 0, g * 0.95, 0, 0, 0xa6f07a, -1, 1.1); r.sol.poser(RESSERRE, c.x, c.y, 0, g * 0.95, 0, 0, 0xd2ff9c);
  r.air.poser(COLONNE, c.x, c.y + 14, 0, g, 0, 40, 0xa6f07a, -1, 0.75); r.air.poser(COLONNE, c.x, c.y + 14, 0, g * 0.8, 0, 380, 0xffe58a, -1, 0.6);
  for (let i = 0; i < 2; i++) r.air.poser(MONTE, c.x, c.y, 0, g * 0.95, 0, 90 + i * 210, i ? 0xfff0b0 : 0xb8f58a, -1, 0.85);
  r.air.poser(SPIRALE, c.x + 2, c.y + 3, 0, g * c.h / 84);
  r.air.jeter(TROUSSE, 3 + Math.round(3 * force), c.x, c.y, 8, 24 * g, 1, 1, 0, TOUR, 60, 420); r.air.jeter(BRILLE, n, c.x, c.y, 8, 28 * g, 1.2, 0.95, 0, TOUR, 60, 520, 0xfff2a8);
}

const CLOCHE = grain({ forme: 'cloche', vie: [860, 860], taille: [118, 118], entre: 0.05, sort: 0.32, monte: [-120, -120], poids: 1500, rebond: 0.17, pied: true, alpha: 0.96, essentiel: true });
/** La cloche de verre tombe, tinte, puis s'efface. */
export function cloche(r: Regie, c: Cible, teinte = 0xffffff, clair = 0xd6f3ff, retard = 0): void {
  const g = borne(c.h / 84, 0.85, 1.9), h = 118 * g;
  r.air.poser(CLOCHE, c.x, c.y + 13 * g, 62, g, 0, retard, teinte);
  r.puis(retard + 215, () => {
    r.sol.poser(ANNEAU, c.x, c.y, 0, g * 0.95, 0, 0, clair); r.sol.poser(HALO_SOL, c.x, c.y, 0, g * 0.8, 0, 0, clair, -1, 0.8);
    r.air.poser(FLASH, c.x - 20 * g, c.y, h * 0.72, g * 0.42, 0, 40, 0xffffff); r.air.poser(FLASH, c.x, c.y, h * 0.96, g * 0.5, 0.4, 130, 0xfff0b8); r.air.jeter(BRILLE, 6, c.x, c.y, 14, 44 * g, 0.7, 0.8, 0, TOUR, 0, 260, clair);
    r.lueurs.allumer(c.x, c.y - 20, 80 * g, clair, 0.5, 360);
  });
}

// --- États ------------------------------------------------------------------------------------------------------------------------------
const signe = (forme: string): GrainPret => grain({ forme, vie: [980, 980], taille: [32, 32], pousse: [1, 1], surgit: 0.24, sort: 0.28, monte: [34, 34], air: 3.2, essentiel: true });
const SIGNES = { haut: signe('signe-haut'), bas: signe('signe-bas'), spirale: signe('signe-spirale'), cible: signe('signe-cible'), oeil: signe('signe-oeil'), muet: signe('signe-muet'), pas: signe('signe-pas'), cadenas: signe('signe-cadenas'), poids: signe('signe-poids'), couronne: signe('signe-couronne'), ecu: signe('signe-ecu'), sablier: signe('signe-sablier'), coeur: signe('signe-coeur') };
const COULURE = grain({ forme: 'goutte', mode: MATIERE, vie: [520, 820], taille: [10, 19], pousse: [0.7, 1], vitesse: [2, 14], monte: [-34, 6], poids: 210, rebond: 0, file: 0.5, sort: 0.3, entre: 0.12 });
const NAPPAGE = grain({ forme: 'fx-caramel', vie: [620, 620], taille: [74, 74], pousse: [0.5, 1.05], surgit: 0.35, sort: 0.45, aplat: 0.62 });
const CREME = grain({ forme: 'fx-creme', mode: MATIERE, vie: [640, 640], taille: [84, 84], pousse: [0.5, 1.05], surgit: 0.3, sort: 0.45, aplat: 0.52 });
const RACINE = grain({ forme: 'fx-pic', vie: [820, 900], taille: [38, 50], pousse: [0.95, 1], surgit: 0.24, sort: 0.25, pied: true });
const RONDE = grain({ forme: 'fx-etoiles', vie: [1050, 1050], taille: [72, 72], pousse: [0.9, 1], surgit: 0.2, sort: 0.25, essentiel: true });
const VAGUE = grain({ forme: 'fx-vague', vie: [620, 620], taille: [92, 92], pousse: [0.75, 1.1], surgit: 0.3, sort: 0.4, pied: true, essentiel: true });
const BULLES = grain({ forme: 'fx-bulles', vie: [760, 760], taille: [76, 76], pousse: [0.7, 1.15], surgit: 0.3, sort: 0.4, monte: [26, 26], essentiel: true });
const BRASIER = grain({ forme: 'fx-brasier', vie: [620, 620], taille: [96, 96], pousse: [0.8, 1.08], surgit: 0.3, sort: 0.4, pied: true, essentiel: true });
/** Couleur de l'enseigne : rouge ce qui gêne, vert et or ce qui aide. */
const MAL = 0xff8468, BIEN = 0xa8f58a;

export function marquerEtat(r: Regie, c: Cible, etat: EtatId): void {
  const { x, y, h, coeur: z } = c, { air, sol } = r, g = borne(h / 84, 0.85, 1.6), dire = (s: GrainPret, t: number): void => air.poser(s, x, y, h + 16, borne(g, 0.95, 1.3), 0, 60, t);
  switch (etat) {
    case 'brule':
      sol.poser(HALO_SOL, x, y, 0, g * 0.9, 0, 0, 0xff8a2a, -1, 1.2); r.lueurs.allumer(x, y - 20, 100, 0xff8a2a, 0.9, 620); air.jeter(FUMEE, 2, x, y, z, 10, 1, 0.8, 0, TOUR, 200, 200);
      air.poser(BRASIER, x, y + 13, 0, g * 0.92); for (let i = 0; i < 4; i++) air.poser(LANGUE, x + (i - 1.5) * 13 * g, y + (i & 1 ? 7 : 2), 0, g * entre(0.75, 1.1), 0, i * 60); air.jeter(MATIERES.F.trainee, 9, x, y, 10, 24, 1, 1.1, 0, TOUR, 40, 420); break;
    case 'ramolli': sol.poser(CREME, x, y, 0, g * 0.95, 0, 0, 0xd7f0ff, 0x7aa9c4); air.jeter(COULURE, 9, x, y, z * 1.25, 18, 1, 1, 0, TOUR, 0, 260, 0xd2efff, 0x5c93b5); dire(SIGNES.pas, MAL); air.poser(SIGNES.bas, x + 21, y, h + 6, 0.62, 0, 130, MAL); break;
    case 'enracine': case 'plante': {
      const bon = etat === 'plante'; sol.jeter(TERRE, 5, x, y, 0, 8, 0.7, 0.8); for (let i = 0; i < 4; i++) { const a = i * PI / 2 + 0.6; air.poser(RACINE, x + Math.cos(a) * 21 * g, y + 9 + Math.sin(a) * 9 * g, 0, g, Math.cos(a) * -0.5, i * 35); }
      air.jeter(MOTTE, 5, x, y, 4, 14, 0.6, 0.8); air.jeter(HERBE, bon ? 8 : 4, x, y, 8, 16, 0.8); dire(bon ? SIGNES.ecu : SIGNES.cadenas, bon ? BIEN : MAL); break;
    }
    case 'glissant': sol.poser(CREME, x, y, 0, g * 0.95, 0, 0, 0xffef9c, 0xd89a2c); air.jeter(COULURE, 6, x, y, z * 0.7, 20, 1, 0.9, 0, TOUR, 0, 160, 0xfff3b0, 0xd89a2c); balayer(r, MATIERES.N, x, y - 6, 40 * g, 0.2, 5.6, 8, 260, 0, 0.42); air.jeter(BRILLE, 6, x, y, 10, 26, 1, 1, 0, TOUR, 60, 200, 0xfff3b0); dire(SIGNES.pas, BIEN); break;
    case 'derobe': air.jeter(FARINE, 12, x, y, z, 16, 0.85, 1.1, 0, TOUR, 0, 90, 0xdfe6f2, 0x6d7894); air.jeter(BRILLE, 6, x, y, 20, 30, 1, 0.9, 0, TOUR, 120, 260, 0xdfe6ff); dire(SIGNES.oeil, 0xcfe0ff); break;
    case 'nappe': air.poser(NAPPAGE, x, y, h * 0.94, g * 0.9); air.jeter(COULURE, 12, x, y, h * 0.86, 20, 1, 1.15, 0, TOUR, 40, 260, 0xffc26a, 0x9a4a10); sol.poser(CREME, x, y, 0, g * 0.85, 0, 260, 0xffc26a, 0x9a4a10); air.jeter(BRILLE, 4, x, y, z, 24, 1, 1, 0, TOUR, 160, 200, 0xffe2a0); break;
    case 'fume': air.jeter(FUMEE, 9, x, y, z * 0.7, 20, 0.9, 1.15, 0, TOUR, 0, 300); dire(SIGNES.bas, MAL); break;
    case 'attendri': air.poser(MATIERES.N.corps, x, y, z, g * 0.7); air.jeter(ETOILE, 5, x, y, z, 8, 0.8); dire(SIGNES.coeur, 0xff9ab0); break;
    case 'affine': air.poser(BULLES, x, y, z, g, 0, 0, 0xffe7a0); air.jeter(MATIERES.E.menu, 7, x, y, 10, 24, 1, 1.1, 0, TOUR, 0, 300, 0xffe7a0); air.jeter(COULURE, 4, x, y, z, 18, 1, 0.9, 0, TOUR, 0, 200, 0xbfd8ff, 0x3f5f9c); dire(SIGNES.sablier, 0xffd98a); break;
    case 'feve': air.poser(RAYONS, x, y, h + 8, 0.42); sol.poser(ANNEAU, x, y, 0, g * 0.8, 0, 0, 0xffd75a); air.jeter(BRILLE, 9, x, y, h * 0.8, 24, 1, 1, 0, TOUR, 0, 300, 0xffe28a); dire(SIGNES.couronne, 0xffd23f); break;
    case 'maree-haute': case 'maree-basse': {
      const haute = etat === 'maree-haute'; sol.poser(ANNEAU, x, y, 0, g, 0, 0, 0x8fe4ff); sol.poser(ANNEAU, x, y, 0, g * 0.75, 0, 130, 0xd4f8ff); air.poser(VAGUE, x + 4, y + 10, 0, g * (haute ? 1.05 : 0.7)); if (haute) for (let i = 0; i < 2; i++) air.poser(MONTE, x, y, 0, g, 0, i * 150, 0x8fe4ff);
      air.jeter(MATIERES.E.eclats, 7, x, y, 14, 16, haute ? 0.9 : 0.55, 0.9); dire(haute ? SIGNES.haut : SIGNES.bas, 0x9ae6ff); break;
    }
    case 'etourdi': air.poser(RONDE, x, y, h + 2, g * 0.95); air.jeter(ETOILE, 3, x, y, h, 8, 0.55, 0.8); air.poser(SIGNES.spirale, x, y, h + 20, 0.9, 0, 80, 0xffe28a); break;
    case 'invulnerable': cloche(r, c, 0xffe9b0, 0xffe08a); air.jeter(BRILLE, 8, x, y, z, 34, 1, 1.1, 0, TOUR, 200, 260, 0xffe08a); break;
    case 'silence': air.poser(POINT, x, y, h * 0.86, 0.8, 0, 0, 0xc9b6ff); r.air.poser(MONTE, x, y, h * 0.7, 0.7, 0, 0, 0xc9b6ff); dire(SIGNES.muet, 0xd7c4ff); break;
    case 'marque': sol.poser(RESSERRE, x, y, 0, g * 1.25, 0, 0, 0xff5a46); sol.poser(RESSERRE, x, y, 0, g * 0.95, 0, 130, 0xff5a46); dire(SIGNES.cible, 0xff7a5c); break;
    case 'pesant': sol.poser(SOUFFLE, x, y, 0, g * 0.75); sol.poser(FISSURE, x, y, 0, g * 0.7); air.jeter(POUDRE, 5, x, y, 0, 8, 0.8, 0.8); dire(SIGNES.poids, 0xffc48a); break;
    case 'aveugle': air.jeter(FUMEE, 7, x, y, h * 0.86, 12, 0.6, 0.85, 0, TOUR, 0, 160); dire(SIGNES.oeil, MAL); break;
  }
}

// --- Au sol --------------------------------------------------------------------------------------------------------------------------------
const FLAQUE = grain({ forme: 'fx-caramel', mode: MATIERE, vie: [460, 560], taille: [58, 70], pousse: [0.45, 1.08], surgit: 0.4, sort: 0.55, aplat: 0.5, angle: [-PI, PI] });
/** Une matière se pose : chaque case reçoit la sienne, du centre vers les bords. */
export function deposer(r: Regie, cases: readonly Case[], e: ElementSort, quoi: ObjetAuSol['quoi']): void {
  if (!cases.length) return;
  const m = MATIERES[e], { air, sol } = r, pts = cases.map(c => r.vue.point(c)), centre = { x: pts.reduce((s, p) => s + p.x, 0) / pts.length, y: pts.reduce((s, p) => s + p.y, 0) / pts.length };
  parCases(r, cases, centre, r.budget.finesse > 0.9 ? 25 : 13, 0, Math.min(200, cases.length * 14), (x, y, t, d) => {
    const n = (k: number): number => Math.max(k >= 2 ? 1 : 0, Math.round(k * d));
    if (quoi === 'nappe' || quoi === 'case-speciale') {
      sol.poser(FLAQUE, x, y, 0, 1, 0, t, e === 'S' || e === 'N' ? 0xfffaf0 : m.vif, e === 'S' ? 0x9dc4b2 : e === 'N' ? 0xc8a878 : m.sombre); sol.poser(HALO_SOL, x, y, 0, 0.5, 0, t, m.vif, -1, 0.8);
      if (e === 'F') { air.poser(LANGUE, x + entre(-12, 12), y + 4, 0, 0.7, 0, t + 40); air.jeter(m.trainee, n(3), x, y, 4, 14, 0.8, 1, 0, TOUR, t, 200); } else if (e === 'T') sol.jeter(TERRE, n(2), x, y, 0, 8, 0.5, 0.7, 0, TOUR, t); else if (e === 'S') air.jeter(FARINE, n(2), x, y, 2, 10, 0.4, 0.7, 0, TOUR, t); else if (e === 'C') air.jeter(m.menu, n(4), x, y, 4, 18, 0.8, 0.9, 0, TOUR, t, 160); else if (e === 'E') air.jeter(m.eclats, n(3), x, y, 2, 10, 0.55, 0.7, 0, TOUR, t); else air.jeter(POUDRE, n(2), x, y, 2, 12, 0.6, 0.8, 0, TOUR, t, 160);
    } else if (quoi === 'piege') { sol.poser(RESSERRE, x, y, 0, 0.55, 0, t, 0xffe2b0); air.poser(FLASH, x, y, 5, 0.42, 0, t + 220, 0xffffff); sol.jeter(POUDRE, n(3), x, y, 0, 6, 0.4, 0.5, 0, TOUR, t + 200); }
    else if (quoi === 'fournee') { sol.poser(HALO_SOL, x, y, 0, 0.75, 0, t, 0xff9a3c); sol.jeter(POUDRE, n(4), x, y, 0, 8, 0.6, 0.7, 0, TOUR, t); air.poser(LANGUE, x - 9, y + 5, 0, 0.72, 0, t + 60); air.poser(LANGUE, x + 10, y + 3, 0, 0.6, 0, t + 120); air.jeter(FUMEE, n(2), x, y, 34, 6, 0.8, 0.7, 0, TOUR, t + 160, 200); }
    else if (quoi === 'graine') { sol.jeter(TERRE, n(3), x, y, 0, 6, 0.4, 0.6, 0, TOUR, t); air.jeter(MOTTE, n(4), x, y, 3, 6, 0.55, 0.65, 0, TOUR, t); air.jeter(HERBE, n(5), x, y, 6, 6, 0.8, 0.9, 0, TOUR, t + 60); sol.poser(ANNEAU, x, y, 0, 0.45, 0, t + 80, 0xb9f07a); }
    else { sol.poser(SOUFFLE, x, y, 0, 0.6, 0, t); sol.jeter(POUDRE, n(5), x, y, 0, 8, 0.8, 0.8, 0, TOUR, t); sol.poser(ANNEAU, x, y, 0, 0.6, 0, t, m.clair); air.jeter(ETOILE, n(2), x, y, 10, 6, 0.6, 0.7, 0, TOUR, t); }
  });
}

// --- Chocs, chutes, apparitions ----------------------------------------------------------------------------------------------------------------
/** Poussé contre un mur ou un voisin. */
export function ecraser(r: Regie, c: Cible): void {
  const { x, y, coeur: z } = c;
  r.sol.poser(SOUFFLE, x, y, 0, 0.8); r.air.jeter(POUDRE, 6, x, y, z * 0.5, 8, 1.1, 0.9); r.air.poser(MATIERES.N.corps, x, y, z, 0.92, 0.3); r.air.poser(POINT, x, y, z, 1, 0, 0, 0xfff2c8);
  r.air.jeter(ETOILE, 5, x, y, z, 8, 1.1); r.air.jeter(MOTTE, 5, x, y, z * 0.6, 8, 0.8, 0.7); r.secouer(3);
}

const MIETTE = grain({ forme: ['miette-a', 'miette-b', 'miette-c'], mode: MATIERE, teinte: [0xffcf7a], sombre: 0x8a4a14, vie: [700, 1200], taille: [6, 15], vitesse: [40, 170], monte: [120, 300], poids: 800, air: 0.3, rebond: 0.36, tourne: [-10, 10], angle: [-PI, PI], sort: 0.25 });
const GERBE = grain({ forme: 'fx-miettes', vie: [420, 420], taille: [104, 104], pousse: [0.55, 1.35], surgit: 0.4, sort: 0.55, tourne: [0.8, 0.8], angle: [-PI, PI], essentiel: true });
const NUAGE = grain({ forme: 'fx-fumee', vie: [760, 760], taille: [92, 92], pousse: [0.6, 1.3], surgit: 0.25, entre: 0.05, sort: 0.6, monte: [34, 34], tourne: [0.35, 0.35], alpha: 0.85, essentiel: true });
/** Tombé : tout finit en miettes et en fumée. */
export function tomber(r: Regie, c: Cible, grand: boolean): void {
  const g = borne(c.h / 84, 0.85, 1.8) * (grand ? 1.25 : 1), { x, y } = c, z = c.h * 0.42, { air, sol } = r;
  sol.poser(SOUFFLE, x, y, 0, g * 1.05); sol.poser(ANNEAU, x, y, 0, g * 0.95, 0, 30, 0xfff0cc); sol.jeter(POUDRE, 7, x, y, 0, 10, 1.15, g * 1.1);
  air.poser(NUAGE, x, y, z, g, 0, 40); air.jeter(FUMEE, 5, x, y, z * 0.7, 20 * g, 1, g * 1.1, 0, TOUR, 60, 160); air.poser(POINT, x, y, z, g * 1.4, 0, 0, 0xfff2cc); air.poser(GERBE, x, y, z, g);
  air.jeter(MIETTE, 15, x, y, z, 14 * g, 1, g); r.secouer(grand ? 6 : 2);
  if (!grand) return;
  eclatDor(r, x, y, z, g * 1.1); r.lueurs.allumer(x, y - z, 260, 0xffd880, 1, 900);
  for (let i = 1; i < 4; i++) r.puis(i * 190, () => { const X = x + entre(-34, 34) * g, Y = y + entre(-10, 10), Z = z * entre(0.5, 1.7); air.poser(GERBE, X, Y, Z, g * 0.7); air.poser(POINT, X, Y, Z, g, 0, 0, 0xfff2cc); air.jeter(MIETTE, 8, X, Y, Z, 8, 1, g); air.jeter(FUMEE, 2, X, Y, Z, 10, 1, g); sol.poser(ANNEAU, x, y, 0, g * (0.9 + i * 0.35), 0, 0, 0xffd880); r.secouer(4); });
}

export function apparaitre(r: Regie, c: Cible): void {
  const g = borne(c.h / 84, 0.7, 1.7), { x, y } = c;
  r.sol.poser(RESSERRE, x, y, 0, g * 1.05, 0, 0, 0xffe6a8); r.sol.poser(ANNEAU, x, y, 0, g * 0.9, 0, 190, 0xfff2cc); r.sol.poser(HALO_SOL, x, y, 0, g, 0, 120, 0xffe0a0); r.air.poser(COLONNE, x, y + 14, 0, g * 1.05, 0, 90, 0xffe2a4, -1, 0.75);
  r.air.jeter(POUDRE, 9, x, y, 6, 12, 1.1, g, 0, TOUR, 150, 60); r.air.poser(POINT, x, y, c.h * 0.5, g * 1.5, 0, 170, 0xfff6dc); r.air.jeter(BRILLE, 9, x, y, 10, 30 * g, 1.2, 1, 0, TOUR, 150, 240, 0xffe9a8); r.air.jeter(PLUME, 2, x, y, 30, 8, 0.7, 0.8, 0, TOUR, 170);
}

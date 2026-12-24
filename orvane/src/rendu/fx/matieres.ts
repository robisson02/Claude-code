// Les six matières de la cuisine : leurs couleurs, et tout ce qui vole quand elles frappent.
import type { ElementSort } from '../../types/commun';
import { ARDENT, LUEUR, MATIERE } from './lot';
import { type GrainPret, grain } from './nuee';

const PI = Math.PI, VOLUTES = ['volute-a', 'volute-b', 'volute-c'], MIETTES = ['miette-a', 'miette-b', 'miette-c'];

/** Une matière : trois couleurs franches (vif, clair, sombre), et ses grains. */
export interface Matiere {
  vif: number; clair: number; sombre: number;
  /** Le corps du coup : la grande image du premier instant. */
  corps: GrainPret;
  /** Ce qui gicle ; ce qui traîne derrière un projectile. */
  eclats: GrainPret; poussiere: GrainPret; trainee: GrainPret; menu: GrainPret;
  /** La tête du projectile, et la hauteur de sa cloche. */
  tete: GrainPret; cloche: number;
}

// --- Communs ----------------------------------------------------------------------------------------------------------------
export const HALO_SOL = grain({ forme: 'halo', mode: LUEUR, vie: [300, 300], taille: [170, 170], pousse: [0.75, 1.15], sort: 0.85, aplat: 0.5, alpha: 0.6, essentiel: true });
export const HALO = grain({ forme: 'halo', mode: LUEUR, vie: [240, 240], taille: [120, 120], pousse: [0.8, 1.2], sort: 0.8, alpha: 0.8 });
export const FLASH = grain({ forme: 'eclat', mode: LUEUR, sombre: 0.35, vie: [190, 190], taille: [120, 120], pousse: [0.55, 1.25], sort: 0.6, angle: [-0.3, 0.3], essentiel: true });
export const POINT = grain({ forme: 'halo', mode: LUEUR, sombre: 0.5, vie: [120, 120], taille: [70, 70], pousse: [0.7, 1.2], sort: 0.7, essentiel: true });
export const ANNEAU = grain({ forme: 'anneau', mode: LUEUR, sombre: 0.6, vie: [360, 360], taille: [150, 150], pousse: [0.25, 1], sort: 0.75, aplat: 0.5, alpha: 0.95, essentiel: true });
/** Un anneau qui se referme sur sa cible. */
export const RESSERRE = grain({ forme: 'anneau', mode: LUEUR, sombre: 0.25, vie: [300, 300], taille: [120, 120], pousse: [1.15, 0.42], entre: 0.25, sort: 0.25, aplat: 0.5, alpha: 0.95 });
/** Un anneau qui monte le long du corps. */
export const MONTE = grain({ forme: 'anneau', mode: LUEUR, sombre: 0.1, vie: [620, 620], taille: [76, 76], pousse: [1, 0.86], entre: 0.2, sort: 0.45, aplat: 0.42, monte: [105, 105], air: 0.4, alpha: 0.9 });
/** Une colonne de lumière, posée au sol. */
export const COLONNE = grain({ forme: 'colonne', mode: LUEUR, sombre: 0.2, vie: [560, 560], taille: [150, 150], pousse: [0.8, 1.05], entre: 0.22, sort: 0.6, pied: true, alpha: 0.8 });
export const SOUFFLE = grain({ forme: 'souffle', mode: MATIERE, teinte: [0xfff3dc], sombre: 0xb89a74, vie: [420, 420], taille: [160, 160], pousse: [0.3, 1], sort: 0.8, aplat: 0.5, alpha: 0.75, angle: [-PI, PI] });
export const BRILLE = grain({ forme: 'eclat', mode: LUEUR, sombre: 0.25, vie: [320, 620], taille: [16, 30], pousse: [0.5, 0.7], surgit: 0.4, sort: 0.5, monte: [16, 62], vitesse: [0, 30], air: 1.4, frisson: 16, angle: [-0.4, 0.4] });
export const POUDRE = grain({ forme: VOLUTES, mode: MATIERE, teinte: [0xfff6e4], sombre: 0xc9b191, vie: [420, 680], taille: [30, 48], pousse: [0.45, 1.25], sort: 0.75, vitesse: [40, 120], monte: [4, 34], air: 3.4, angle: [-PI, PI], tourne: [-1, 1], alpha: 0.85 });
export const FISSURE = grain({ forme: 'fissure', vie: [900, 900], taille: [112, 112], pousse: [0.85, 1.02], sort: 0.55, aplat: 0.5, alpha: 0.72, angle: [-PI, PI] });
export const ETOILE = grain({ forme: 'etoile', vie: [460, 760], taille: [14, 23], pousse: [1, 0.75], surgit: 0.2, sort: 0.3, vitesse: [90, 220], monte: [150, 330], poids: 720, air: 1.2, rebond: 0.35, tourne: [-7, 7], angle: [-PI, PI] });

// --- Coup de maître -----------------------------------------------------------------------------------------------------------
export const RAYONS = grain({ forme: 'rayons', mode: LUEUR, sombre: 0.6, teinte: [0xfff0a8, 0xffc53a, 0xff8a1e], vie: [560, 560], taille: [270, 270], pousse: [0.45, 1.08], surgit: 0.3, sort: 0.6, tourne: [0.5, 0.5], angle: [-PI, PI], essentiel: true });
export const OR = grain({ forme: 'trait', mode: LUEUR, sombre: 0.65, teinte: [0xfffbe0, 0xffd85a, 0xff9a2a], vie: [360, 680], taille: [20, 38], vitesse: [260, 560], monte: [60, 420], poids: 560, air: 3.4, file: 0.16, sort: 0.5 });

// --- Flambée --------------------------------------------------------------------------------------------------------------------
export const FUMEE = grain({ forme: VOLUTES, mode: MATIERE, teinte: [0x9c7a66, 0x6d5a52, 0x5b4f4b], sombre: 0x231613, vie: [620, 980], taille: [36, 58], pousse: [0.4, 1.35], entre: 0.12, sort: 0.7, vitesse: [6, 34], monte: [46, 96], air: 1.6, angle: [-PI, PI], tourne: [-0.9, 0.9], alpha: 0.72 });
export const LANGUE = grain({ forme: 'fx-flamme', vie: [360, 560], taille: [44, 66], pousse: [1, 0.55], surgit: 0.32, sort: 0.35, pied: true, angle: [-0.16, 0.16], monte: [4, 22], frisson: 14, large: 0.95 });
const BRAISE = grain({ forme: 'trait', mode: LUEUR, sombre: 0.7, teinte: [0xfff2b8, 0xff9a2e, 0xd8330e], vie: [340, 720], taille: [16, 30], vitesse: [190, 460], monte: [90, 420], poids: 560, air: 3.6, file: 0.16, sort: 0.5 });
const FLAMMECHE = grain({ forme: 'point', mode: LUEUR, sombre: 0.35, teinte: [0xffe9a0, 0xff8a2a, 0xc22c0c], vie: [500, 1000], taille: [3.5, 7], pousse: [1, 0.3], vitesse: [6, 40], monte: [40, 110], air: 0.9, frisson: 46, sort: 0.3 });

// --- Eaudace ---------------------------------------------------------------------------------------------------------------------
export const VAPEUR = grain({ forme: VOLUTES, mode: MATIERE, teinte: [0xffffff], sombre: 0xa9cddd, vie: [620, 1000], taille: [34, 56], pousse: [0.45, 1.3], entre: 0.2, sort: 0.75, vitesse: [6, 30], monte: [30, 70], air: 1.4, angle: [-PI, PI], tourne: [-0.7, 0.7], alpha: 0.5 });
const GOUTTE = grain({ forme: 'goutte', mode: MATIERE, teinte: [0xd2f8ff, 0x86dff9, 0x5cc6ef], sombre: 0x1b7aae, vie: [420, 680], taille: [6, 16], pousse: [1, 0.7], vitesse: [80, 270], monte: [170, 390], poids: 960, air: 0.8, rebond: 0.12, file: 0.2, sort: 0.25 });
const PERLE = grain({ forme: 'bulle', mode: LUEUR, sombre: 0.25, teinte: [0xd6f7ff], vie: [380, 720], taille: [6, 13], pousse: [0.7, 1.15], vitesse: [8, 46], monte: [26, 80], air: 1.2, frisson: 34, sort: 0.15 });

// --- Terroir ----------------------------------------------------------------------------------------------------------------------
export const TERRE = grain({ forme: VOLUTES, mode: MATIERE, teinte: [0xe9c593], sombre: 0x8a5f38, vie: [460, 760], taille: [32, 54], pousse: [0.4, 1.25], sort: 0.7, vitesse: [40, 120], monte: [6, 44], air: 3, angle: [-PI, PI], tourne: [-1, 1], alpha: 0.8 });
export const MOTTE = grain({ forme: MIETTES, mode: MATIERE, teinte: [0xb67c44], sombre: 0x2c170a, vie: [560, 900], taille: [8, 21], vitesse: [70, 230], monte: [170, 370], poids: 980, air: 0.5, rebond: 0.32, tourne: [-9, 9], angle: [-PI, PI], sort: 0.25 });
export const HERBE = grain({ forme: 'feuille', mode: MATIERE, teinte: [0xb9e36a], sombre: 0x2f6420, vie: [620, 1050], taille: [9, 16], vitesse: [30, 110], monte: [70, 170], poids: 230, air: 1.9, frisson: 50, tourne: [-7, 7], angle: [-PI, PI], sort: 0.3 });

// --- Soufflé ----------------------------------------------------------------------------------------------------------------------
export const FARINE = grain({ forme: VOLUTES, mode: MATIERE, teinte: [0xffffff], sombre: 0x9fbdb0, vie: [420, 760], taille: [34, 60], pousse: [0.4, 1.35], sort: 0.7, vitesse: [90, 230], monte: [10, 80], air: 4.6, angle: [-PI, PI], tourne: [-1.6, 1.6], alpha: 0.82 });
export const PLUME = grain({ forme: 'plume', mode: MATIERE, teinte: [0xffffff], sombre: 0x6f9484, vie: [700, 1250], taille: [18, 32], vitesse: [130, 340], monte: [110, 330], poids: 190, air: 3.9, frisson: 58, tourne: [-4, 4], angle: [-PI, PI], sort: 0.3 });
/** Petite bouffée de farine, derrière un projectile. */
const BOUFFEE = grain({ forme: VOLUTES, mode: MATIERE, teinte: [0xffffff], sombre: 0xa9c8ba, vie: [240, 440], taille: [14, 28], pousse: [0.6, 1.3], vitesse: [4, 40], monte: [-6, 24], air: 2, sort: 0.7, alpha: 0.8, angle: [-PI, PI] });
const SOUPIR = grain({ forme: 'trait', mode: LUEUR, sombre: 0.5, teinte: [0xffffff, 0xd9fbe6, 0xa9e6c4], vie: [240, 420], taille: [24, 46], vitesse: [150, 310], monte: [0, 60], air: 2.6, file: 0.12, sort: 0.6, alpha: 0.9 });

// --- Éclair ------------------------------------------------------------------------------------------------------------------------
const ETINCELLE = grain({ forme: 'trait', mode: LUEUR, sombre: 0.6, teinte: [0xffffff, 0xffee7a, 0xffa726], vie: [180, 400], taille: [18, 36], vitesse: [230, 560], monte: [-20, 330], air: 4.4, file: 0.14, sort: 0.5 });
const SUCRE = grain({ forme: 'eclat', mode: LUEUR, sombre: 0.3, teinte: [0xffffff, 0xfff0a0, 0xffb93a], vie: [200, 520], taille: [12, 26], pousse: [1, 0.3], vitesse: [10, 90], monte: [10, 120], air: 2, sort: 0.4, angle: [-0.8, 0.8] });
export const FOUDRE = grain({ forme: 'fx-eclair', mode: ARDENT, sombre: 0.85, vie: [170, 230], taille: [104, 124], pousse: [1, 1.04], sort: 0.55, pied: true, angle: [-0.1, 0.1], essentiel: true });

// --- Neutre --------------------------------------------------------------------------------------------------------------------------
const COPEAU = grain({ forme: MIETTES, mode: MATIERE, teinte: [0xf6dcae], sombre: 0x7a4a20, vie: [420, 700], taille: [6, 14], vitesse: [80, 250], monte: [120, 330], poids: 900, air: 0.4, rebond: 0.3, tourne: [-10, 10], angle: [-PI, PI], large: 1.5, sort: 0.25 });

const corps = (forme: string, taille: number, o: Partial<Parameters<typeof grain>[0]> = {}): GrainPret => grain({ forme, vie: [360, 360], taille: [taille, taille], pousse: [0.82, 1.12], surgit: 0.34, sort: 0.42, essentiel: true, ...o });
const tete = (forme: string, taille: number, o: Partial<Parameters<typeof grain>[0]> = {}): GrainPret => grain({ forme, vie: [60, 60], taille: [taille, taille], sort: 0, essentiel: true, ...o });

export const MATIERES: Record<ElementSort, Matiere> = {
  F: { vif: 0xff7a22, clair: 0xffe08a, sombre: 0x5a1508, corps: corps('fx-explosion', 112, { angle: [-0.6, 0.6] }), eclats: BRAISE, poussiere: FUMEE, trainee: FLAMMECHE, menu: FLAMMECHE, tete: tete('fx-flamme', 46), cloche: 14 },
  E: { vif: 0x3fbdf0, clair: 0xd4f8ff, sombre: 0x0c5a86, corps: corps('fx-eclabousse', 108, { pied: true, vie: [400, 400] }), eclats: GOUTTE, poussiere: VAPEUR, trainee: PERLE, menu: PERLE, tete: tete('goutte', 30, { mode: MATIERE, teinte: [0x8fe8ff], sombre: 0x0b4f7c }), cloche: 24 },
  T: { vif: 0xd08a42, clair: 0xf4d09a, sombre: 0x3c2110, corps: corps('fx-pic', 100, { pied: true, pousse: [0.95, 1.02], vie: [460, 460], surgit: 0.26, sort: 0.3 }), eclats: MOTTE, poussiere: TERRE, trainee: grain({ forme: MIETTES, mode: MATIERE, teinte: [0xd6a062], sombre: 0x4a2a14, vie: [260, 480], taille: [4, 9], vitesse: [4, 34], monte: [-10, 30], poids: 420, rebond: 0.2, sort: 0.4 }), menu: HERBE, tete: tete('miette-a', 34, { mode: MATIERE, teinte: [0xd49a60], sombre: 0x3c2110 }), cloche: 40 },
  S: { vif: 0x9df0c4, clair: 0xffffff, sombre: 0x5d8f78, corps: corps('fx-croissant', 104, { pousse: [0.7, 1.18], surgit: 0.4, tourne: [7, 7], angle: [-0.4, 0.4], vie: [380, 380] }), eclats: PLUME, poussiere: FARINE, trainee: BOUFFEE, menu: SOUPIR, tete: tete('fx-croissant', 46), cloche: 8 },
  C: { vif: 0xffd640, clair: 0xffffff, sombre: 0x8a4a06, corps: corps('fx-arc', 112, { vie: [280, 280], pousse: [0.75, 1.2], tourne: [5, 5], angle: [-PI, PI] }), eclats: ETINCELLE, poussiere: SUCRE, trainee: SUCRE, menu: SUCRE, tete: tete('eclat', 60, { mode: LUEUR, sombre: 0.3 }), cloche: 0 },
  N: { vif: 0xffe2a4, clair: 0xffffff, sombre: 0x7a5530, corps: corps('fx-impact', 98, { angle: [-0.5, 0.5], vie: [280, 280] }), eclats: COPEAU, poussiere: POUDRE, trainee: grain({ forme: VOLUTES, mode: MATIERE, teinte: [0xfff3dc], sombre: 0xc2a884, vie: [220, 380], taille: [10, 20], pousse: [0.6, 1.2], vitesse: [2, 20], monte: [-4, 14], sort: 0.7, alpha: 0.7, angle: [-PI, PI] }), menu: ETOILE, tete: tete('etoile', 30), cloche: 28 }
};

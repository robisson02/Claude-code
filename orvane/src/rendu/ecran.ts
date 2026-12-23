// L'écran du jeu : une toile Phaser à la finesse du téléphone, sans jamais dépasser ce qu'il peut remplir.
import * as Phaser from 'phaser';
import type { Qualite } from './carte';

export interface Ecran {
  readonly jeu: Phaser.Game;
  /** Pixels de la toile par pixel de page. */
  readonly densite: number;
  regler(q: Qualite): void;
}
const DENSITES: Record<Qualite, number> = { haute: 2.5, normale: 2, basse: 1.25 };
/** Au-delà, même un bon téléphone chauffe. */
const PIXELS_MAX: Record<Qualite, number> = { haute: 3.4e6, normale: 2.3e6, basse: 1.1e6 };

export function creerEcran(parent: string, scene: Phaser.Types.Scenes.SettingsConfig | Phaser.Types.Scenes.CreateSceneFromObjectConfig | (typeof Phaser.Scene)[], qualite: Qualite = 'haute'): Ecran {
  const boite = document.getElementById(parent)!;
  let q = qualite;
  const taille = () => ({ l: Math.max(1, boite.clientWidth), h: Math.max(1, boite.clientHeight) });
  const calculer = () => { const { l, h } = taille(); return Math.max(0.75, Math.min(devicePixelRatio || 1, DENSITES[q], Math.sqrt(PIXELS_MAX[q] / (l * h)))); };
  let densite = calculer();
  const { l, h } = taille();
  const jeu = new Phaser.Game({
    type: Phaser.WEBGL, parent, backgroundColor: '#16211e', disableContextMenu: true, banner: false,
    scale: { mode: Phaser.Scale.NONE, width: Math.round(l * densite), height: Math.round(h * densite), zoom: 1 / densite },
    render: { antialias: true, roundPixels: false, mipmapFilter: 'LINEAR_MIPMAP_LINEAR', powerPreference: 'high-performance' },
    // Le plateau lit lui-même les doigts (gestes.ts) ; le son est géré par src/audio.
    input: { mouse: false, touch: false, keyboard: false, gamepad: false }, audio: { noAudio: true },
    scene: scene as never
  });
  const ajuster = () => {
    const t = taille(), d = calculer(), w = Math.round(t.l * d), k = Math.round(t.h * d);
    if (d === densite && w === jeu.scale.width && k === jeu.scale.height) return;
    densite = d;
    jeu.scale.setZoom(1 / d); jeu.scale.resize(w, k);
  };
  let attente = 0;
  new ResizeObserver(() => { cancelAnimationFrame(attente); attente = requestAnimationFrame(ajuster); }).observe(boite);
  return { jeu, get densite() { return densite; }, regler(n) { q = n; ajuster(); } };
}

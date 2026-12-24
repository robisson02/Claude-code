// Compte les appels de dessin d'une image, pour les pages d'essai.
import type * as Phaser from 'phaser';

/** Rend une fonction qui donne le nombre d'appels de dessin de la dernière image complète. */
export function compterDessins(jeu: Phaser.Game): () => number {
  const r = jeu.renderer as Phaser.Renderer.WebGL.WebGLRenderer, d = r.drawElements, i = r.drawInstancedArrays;
  let n = 0, dernier = 0;
  r.drawElements = function (this: typeof r, ...a: Parameters<typeof d>) { n++; return d.apply(this, a); } as typeof d;
  r.drawInstancedArrays = function (this: typeof r, ...a: Parameters<typeof i>) { n++; return i.apply(this, a); } as typeof i;
  jeu.events.on('postrender', () => { dernier = n; n = 0; });
  return () => dernier;
}

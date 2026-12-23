// L'apparence des créatures : quelle peinture, quelle taille dans le monde, quel pas.
import type { Scene } from 'phaser';
import { D } from '../donnees';
import type { MonstreDef } from '../types/contenu';
import type { Apparence } from './creature';
import { type Image, atlasDe, chargerAtlas, image } from './images';

/** Hauteur d'une créature de taille 1, en unités monde. */
export const TAILLE_CREATURE = 76;
/** Ce qui vole ou flotte ne touche pas le sol. */
const VOLE = /^(mouette|papillon|chauve-souris|abeille|guepe|moustique|spectre|fantome|esprit|goeland|libellule|insecte-volant)$/;
const FLOTTE = /spectre|fantome|esprit|prospectoplasme|promo-flash|chauve|mouche|moust|guepe|abeill|feu-follet|nuage|ballon/;

export const imageCreature = (dessin: string): Image | undefined => image(dessin) ?? image(dessin.replace(/^p:/, ''));
export const atlasCreature = (dessin: string): string | undefined => { const i = imageCreature(dessin); return i && atlasDe(i.nom); };

const def = (id: string | null | undefined): MonstreDef | null => (!id ? null : D.existe('monstre', id) ? D.monstre(id) : D.existe('boss', id) ? D.boss(id) : null);

/** Apparence d'un monstre d'après sa fiche (ou son dessin seul, pour un Commis). */
export function apparenceCreature(id: string | null, dessin?: string | null, taille?: number): Apparence | null {
  const m = def(id), nom = dessin ?? m?.dessin ?? id, im = nom ? imageCreature(nom) : undefined;
  if (!im || !nom) return null;
  const t = taille ?? m?.taille ?? 1, large = im.w / im.h;
  // Une bête très large paraît énorme à hauteur égale : on la retient un peu
  const hauteur = TAILLE_CREATURE * t * (large > 1.15 ? 1 / Math.sqrt(large / 1.15) : 1);
  return { avant: im, hauteur, vif: Math.min(1.25, Math.max(0.6, 1.12 - 0.22 * (t - 0.6))), flotte: (m && (m.famille === 'fantome' || VOLE.test(m.famille))) || FLOTTE.test(nom) ? 13 : undefined };
}
/** Charge les peintures d'une liste de créatures (par dessin). */
export const chargerCreatures = (scene: Scene, dessins: readonly string[]): Promise<void> => chargerAtlas(scene, [...new Set(dessins.flatMap(d => atlasCreature(d) ?? []))]);

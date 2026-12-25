// L'apparence des créatures : quelle peinture, quelle taille dans le monde, quel pas.
import type { Scene } from 'phaser';
import { D } from '../donnees';
import type { MonstreDef } from '../types/contenu';
import type { Apparence } from './creature';
import { type Image, atlasDe, chargerAtlas, image } from './images';
import { MASCOTTES, MONTURES, MONTURE_ORDINAIRE, NEF, TAILLE_MASCOTTE } from './montures';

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
/** Les renforts des artisans : ceux du carnet de famille ont leur peinture, les autres empruntent celle d'un cousin. [image, taille] */
const RENFORTS: Record<string, [string, number]> = {
  'Radis furieux': ['bete-rave', 0.62], 'Radis survolté': ['navet-tueur', 0.62], 'Citrouille de garde': ['citrouille-garou', 0.8], 'Chou-fleur carnivore': ['chou-fleur', 0.8], 'Chou-marin': ['chou-cas', 0.75],
  'Pissenlit géant': ['fleurs-champs', 0.8], Geindre: ['mie-tron', 0.85], Cave: ['tonneau', 0.72], 'Citrouille-lanterne': ['lanterne', 0.8], Épouvantail: ['poteau', 0.95], Épouvantonnerre: ['torche', 0.95],
  'Pièce montée': ['foret-noire-cerise-sur-le-gateau', 0.9], 'Banc de sardines': ['curio-sardines', 0.7], 'Petit Cousin': ['petit-cousin', 0.8], 'Tonton Barbecue': ['tonton-barbecue', 1.1]
};
/** L'image d'un Commis ou d'un Ustensile, d'après son dessin, sinon d'après son nom. */
export const dessinRenfort = (nom: string, dessin: string | null): string => (dessin && imageCreature(dessin) ? dessin : RENFORTS[nom]?.[0] ?? 'four-pain');
export function apparenceRenfort(nom: string, dessin: string | null, taille = 1): Apparence | null {
  const propre = dessin && imageCreature(dessin), r = RENFORTS[nom];
  return apparenceCreature(null, propre ? dessin : r?.[0] ?? 'four-pain', propre ? taille : r?.[1] ?? 0.62);
}
/** Montures et mascottes ont leurs petits atlas (k:…) : on ne charge pas tout un pays pour un poussin. */
const compagnon = (dessin: string): Image | undefined => image(`k:${dessin}`) ?? imageCreature(dessin);
/** `taille` : une bête bien nourrie grandit (scenes/compagnons.ts). */
export function apparenceMonture(dessin: string, taille = 1): Apparence | null {
  const im = compagnon(dessin), m = MONTURES[dessin] ?? MONTURE_ORDINAIRE;
  return im ? { avant: im, hauteur: m.hauteur * taille, selle: m.selle, vif: m.vif ?? 1, flotte: m.flotte, roule: m.roule } : null;
}
/** La barque que chacun prend là où l'on navigue : la proue vers nous, ou vers le large. */
export function apparenceNef(): Apparence | null {
  const avant = compagnon(NEF.dessin), arriere = compagnon(`${NEF.dessin}-dos`);
  return avant ? { avant, ...(arriere ? { arriere, dosVers: 'NE' as const } : {}), hauteur: NEF.hauteur, selle: NEF.selle, vogue: NEF.vogue } : null;
}
export function apparenceMascotte(dessin: string, taille = 1): Apparence | null {
  const im = compagnon(dessin);
  return im ? { avant: im, hauteur: (MASCOTTES[dessin] ?? TAILLE_MASCOTTE) * taille, vif: 1.25 } : null;
}
export const chargerCompagnons = (scene: Scene, dessins: readonly string[]): Promise<void> => chargerAtlas(scene, [...new Set(dessins.flatMap(d => { const i = compagnon(d); return i ? atlasDe(i.nom) ?? [] : []; }))]);

/** Charge les peintures d'une liste de créatures (par dessin). */
export const chargerCreatures = (scene: Scene, dessins: readonly string[]): Promise<void> => chargerAtlas(scene, [...new Set(dessins.flatMap(d => atlasCreature(d) ?? []))]);

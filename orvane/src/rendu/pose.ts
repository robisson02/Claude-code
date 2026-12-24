// La place des décors d'une carte à l'écran : image, taille, pied, profondeur. Sans Phaser : le monde s'en sert aussi pour savoir ce qui se voit.
import type { CarteJouable } from '../types/api';
import type { Case } from '../types/commun';
import { DEMI_H, hauteurDe, pointX, pointY, profondeur } from './constantes';
import { type Image, image } from './images';

/** Pixels d'atlas par unité monde pour les décors (outils/art/atlas.py). */
export const FINESSE_DECOR = 3.2;

/** Décors communs du générateur → images de l'atlas « communs ». */
const ALIAS: Record<string, string> = {
  caisse: 'caisses', sacs: 'caisses', muret: 'mur-pierres', barriere: 'cloture', maison: 'maison-normande', haie: 'touffe-herbe', coffre: 'caisses', poteau: 'pancarte', torche: 'lanterne',
  etabli: 'etal', banc: 'cloture', tombe: 'rochers', colonne: 'rochers', pilier: 'rochers', 'porte-salle': 'four-pain', culture: 'touffe-herbe', roseaux: 'touffe-herbe', nenuphar: 'fleurs-champs'
};
/** Les dessins d'un même décor : « id », « id~2 », « id~3 »… */
const suites = new Map<string, readonly Image[]>();
function suite(nom: string): readonly Image[] {
  let l = suites.get(nom);
  if (!l) {
    const tous: Image[] = [];
    for (let k = 1, i = image(nom); i; i = image(`${nom}~${++k}`)) tous.push(i);
    suites.set(nom, (l = tous));
  }
  return l;
}
/** Le dessin d'un décor : pour un décor commun, celui du pays s'il en a un (« lac-tose--haie » ; l'étal fermé n'existe que comme cela) ; puis la variante tirée par la carte. */
export function imageDecor(id: string, zone = '', variante = 0): Image | undefined {
  const nom = image(id) ? id : ALIAS[id], ici = zone ? suite(`${zone}--${nom ?? id}`) : [], l = ici.length ? ici : nom ? suite(nom) : [];
  if (l.length) return l[variante % l.length];
  // Un décor de zone pas encore peint : on emprunte un cousin d'après son nom
  const m = /maison|echoppe|cabane|chalet|hutte/.test(id) ? 'maison-normande' : /roch|pierre|bloc|caillou/.test(id) ? 'rochers' : /mur/.test(id) ? 'mur-pierres' : /herbe|touffe|fleur/.test(id) ? 'touffe-herbe'
    : /porte|four/.test(id) ? 'four-pain' : /arbre|pin|chene/.test(id) ? 'pommier' : 'caisses';
  return image(m);
}

export interface DecorPose {
  id: string; image: Image; case: [number, number]; emprise: [number, number]; bloquant: boolean; miroir: boolean;
  /** Pied (unités monde), taille à l'écran, profondeur. */
  x: number; y: number; w: number; h: number; piedX: number; base: number; prof: number;
}

export function poserDecors(carte: CarteJouable): DecorPose[] {
  const o: DecorPose[] = [];
  for (const d of carte.decors) {
    // Un rocher peint les pieds dans l'eau a sa version pour la terre ferme : « id--sec »
    const sec = carte.flot && carte.matieres[d.case[1]]?.[d.case[0]] !== carte.flot ? suite(`${d.id}--sec`) : [], im = sec.length ? sec[d.variante % sec.length] : imageDecor(d.id, carte.zone, d.variante);
    if (!im) continue;
    const [ex, ey] = d.emprise ?? [1, 1], [cx, cy] = d.case, k = d.echelle / FINESSE_DECOR, w = im.w * k, h = im.h * k, base = im.base * k, grand = ex > 1 || ey > 1;
    const piedX = (grand ? (im.piedX + im.w) / 3 + im.w / 6 * 0.5 : im.piedX) * k;
    // Milieu de l'emprise ; le dessin touche le sol un peu devant ce milieu, selon la largeur de son appui.
    const mx = cx - (ex - 1) / 2, my = cy - (ey - 1) / 2, avant = Math.min(DEMI_H * ((ex + ey) / 2) * 0.9, base * 0.22 + 2);
    o.push({
      id: d.id, image: im, case: d.case, emprise: [ex, ey], bloquant: d.bloquant, miroir: d.miroir,
      x: pointX(mx, my) + d.decalage[0], y: pointY(mx, my) + avant + d.decalage[1] * 0.5 - hauteurDe(carte, cx, cy), w, h, piedX: d.miroir ? w - piedX : piedX, base,
      prof: profondeur(cx, cy, d.bloquant ? 0 : -4) + d.decalage[1] * 0.05
    });
  }
  return o.sort((a, b) => a.prof - b.prof);
}

/** La part cachée d'un dessin de `l` x `h` unités debout sur cette case, de 0 (en pleine vue) à 1, derrière les décors plus proches de nous. */
export function partCachee(poses: readonly DecorPose[], carte: CarteJouable, [x, y]: Case, l: number, h: number): number {
  const X = pointX(x, y), Y = pointY(x, y) + 4 - hauteurDe(carte, x, y), prof = profondeur(x, y, 0.5);
  let aire = 0;
  for (const d of poses) {
    if (d.prof <= prof || (d.case[0] === x && d.case[1] === y)) continue;
    // Un arbre ou un toit ne remplit pas les coins de son cadre
    const g = d.x - d.piedX + d.w * 0.09, larg = Math.min(X + l / 2, g + d.w * 0.82) - Math.max(X - l / 2, g), haut = Math.min(Y, d.y) - Math.max(Y - h, d.y - d.h * 0.93);
    if (larg > 0 && haut > 0) aire += larg * haut;
  }
  return Math.min(1, aire / (l * h));
}

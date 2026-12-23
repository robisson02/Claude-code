// Les points de caractéristique : les placer, les reprendre, « Répartir pour moi ».
import { coutAffinite } from '../combat/artisan';
import { CONST } from '../combat/constantes';
import { pluriel } from '../noyau/textes';
import { ELEMENTS, type Element } from '../types/commun';
import type { Resultat } from '../types/api';
import type { Artisan, CapitalArtisan } from '../types/etat';
import { garderVictuailles } from './caracteristiques';
import { reajuster } from './equipement';
import { QUANTITE_INVALIDE, quantite, refus } from './outils';
import { changement, grouper } from './signaux';
import { coupDOutilDe, sortsEquipes } from './sorts';

export const capitalVide = (): CapitalArtisan => ({ affinites: { F: 0, E: 0, T: 0, S: 0, C: 0 }, victuailles: 0 });
export const capitalTotal = (niveau: number): number => CONST.CAPITAL_PAR_NIVEAU * (niveau - 1);
export const capitalUtilise = (c: CapitalArtisan): number => c.victuailles + ELEMENTS.reduce((s, e) => s + coutAffinite(c.affinites[e]), 0);
export const pointsRestants = (artisan: Artisan): number => capitalTotal(artisan.niveau) - capitalUtilise(artisan.capital);

/** Points dépensés pour monter de n : 1 par point d'affinité jusqu'à 80, 2 jusqu'à 160, puis 3 ; toujours 1 en Victuailles. */
export const coutPoints = (artisan: Artisan, ou: Element | 'victuailles', n: number): number =>
  (ou === 'victuailles' ? n : coutAffinite(artisan.capital.affinites[ou] + n) - coutAffinite(artisan.capital.affinites[ou]));
/** Le plus qu'on puisse encore placer ici. */
export function pointsPossibles(artisan: Artisan, ou: Element | 'victuailles'): number {
  const reste = pointsRestants(artisan);
  if (ou === 'victuailles') return Math.max(0, reste);
  let n = 0;
  while (coutPoints(artisan, ou, n + 1) <= reste) n++;
  return n;
}

/** Tout changement de points : l'équipement dont la condition ne tient plus part au sac, les Victuailles pleines le restent. */
function modifier(artisan: Artisan, action: () => void): void {
  grouper('points', () => {
    const victuailles = garderVictuailles(artisan);
    action();
    reajuster(artisan);
    victuailles();
    changement('points', artisan);
  });
}

/** Ajoute n à une affinité (ou n points en Victuailles : + 2 Victuailles chacun). Tout ou rien. */
export function placerPoint(artisan: Artisan, ou: Element | 'victuailles', n: number): Resultat {
  const combien = quantite(n);
  if (!combien) return refus(QUANTITE_INVALIDE);
  if (ou !== 'victuailles' && !ELEMENTS.includes(ou)) return refus('Cette caractéristique ne se monte pas avec des points.');
  const cout = coutPoints(artisan, ou, combien), reste = pointsRestants(artisan);
  if (cout > reste) return refus(reste > 0 ? `Il faut ${pluriel(cout, 'point')}, il t'en reste ${reste}.` : 'Tu n\'as plus de points à placer. Le prochain niveau en donne 5.');
  modifier(artisan, () => { if (ou === 'victuailles') artisan.capital.victuailles += combien; else artisan.capital.affinites[ou] += combien; });
  return { ok: true };
}
export function reprendrePoints(artisan: Artisan): void {
  modifier(artisan, () => { artisan.capital = capitalVide(); });
}

/** Les éléments des sorts de dégâts équipés : le plus fréquent, et le deuxième s'il compte au moins moitié autant. */
export function elementsConseilles(artisan: Artisan): Element[] {
  const vus = new Map<Element, { fois: number; rang: number }>();
  for (const s of [...sortsEquipes(artisan), coupDOutilDe(artisan)]) {
    if (s.element === 'N' || !JSON.stringify(s.effets).includes('"degats"')) continue;
    const v = vus.get(s.element) ?? { fois: 0, rang: 99 };
    vus.set(s.element, { fois: v.fois + 1, rang: Math.min(v.rang, s.emplacement || 99) });
  }
  const [un, deux] = [...vus].sort(([, a], [, b]) => b.fois - a.fois || a.rang - b.rang);
  if (!un) return [];
  return deux && deux[1].fois * 2 >= un[1].fois ? [un[0], deux[0]] : [un[0]];
}
/** « Répartir pour moi » : reprend tout, puis un point à chacun des éléments conseillés, tour à tour, tant qu'il en reste. */
export function repartir(artisan: Artisan): void {
  const els = elementsConseilles(artisan);
  modifier(artisan, () => {
    artisan.capital = capitalVide();
    if (!els.length) { artisan.capital.victuailles = capitalTotal(artisan.niveau); return; }
    for (let place = true; place;) {
      place = false;
      for (const e of els) if (coutPoints(artisan, e, 1) <= pointsRestants(artisan)) { artisan.capital.affinites[e]++; place = true; }
    }
  });
}

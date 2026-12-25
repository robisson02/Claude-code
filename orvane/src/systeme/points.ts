// Les points de caractéristique : les placer, les reprendre, « Répartir pour moi ».
import { coutAffinite } from '../combat/artisan';
import { CONST } from '../combat/constantes';
import { pluriel } from '../noyau/textes';
import { ELEMENTS, type Element } from '../types/commun';
import type { Resultat } from '../types/api';
import type { Artisan, CapitalArtisan } from '../types/etat';
import { caracteristiques, garderVictuailles } from './caracteristiques';
import { cmOrdinaires, forceDuTour } from './conseil';
import { reajuster } from './equipement';
import { deFamille } from './famille';
import { QUANTITE_INVALIDE, quantite, refus } from './outils';
import { changement, grouper } from './signaux';
import { coupDOutilDe, sortsEquipes } from './sorts';

/** Ce que vaut un tour plus fort, face à des Victuailles en plus, quand on répartit les points. */
const ATTAQUE = 1.5;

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

/** Ce que l'équipement porté donne à chaque affinité. */
function affinitesPortees(artisan: Artisan): Record<Element, number> {
  const { detail } = caracteristiques(artisan);
  return Object.fromEntries(ELEMENTS.map(e => [e, (detail[e]?.equipement ?? 0) + (detail[e]?.panoplies ?? 0)])) as Record<Element, number>;
}
/** Un ou deux éléments où placer ses points : ceux qui donnent le tour le plus fort avec les sorts et l'équipement du moment. */
export function elementsConseilles(artisan: Artisan): Element[] {
  const sorts = sortsEquipes(artisan).filter(s => !deFamille(s)), cm = cmOrdinaires(artisan.niveau), porte = affinitesPortees(artisan), points = Math.max(5, capitalTotal(artisan.niveau) * 0.7);
  const montee = (budget: number): number => { let n = 0; while (coutAffinite(n + 1) <= budget) n++; return n; }, seul = montee(points), deux = montee(points / 2);
  const essais: Element[][] = [...ELEMENTS.map(e => [e]), ...ELEMENTS.flatMap((e, i) => ELEMENTS.slice(i + 1).map(f => [e, f]))];
  const force = (els: readonly Element[]): number => {
    const a = Object.fromEntries(ELEMENTS.map(e => [e, porte[e] + (els.includes(e) ? (els.length > 1 ? deux : seul) : 0)])) as Record<Element, number>;
    // Un outil qui suit la main frappera là où ces points rendent le plus fort.
    return forceDuTour([...sorts, coupDOutilDe(artisan, ELEMENTS.reduce((x, y) => (a[y] > a[x] ? y : x)))], cm, a);
  };
  const notes = essais.map(els => ({ els, f: force(els) })), rien = force([]);
  // Deux éléments demandent deux équipements : il faut que le tour y gagne nettement.
  const mieux = notes.reduce((a, b) => (b.f > a.f * (b.els.length > a.els.length ? 1.05 : 1) + 1e-9 ? b : a));
  return mieux.f > rien + 1e-9 ? mieux.els : [];
}
/**
 * Place tous les points entre ces éléments et les Victuailles, chacun là où il rapporte le plus. Un point d'affinité augmente ce qu'on frappe, un point
 * en Victuailles ce qu'on encaisse : comme les deux se multiplient, on finit toujours par nourrir un peu l'artisan. `attaque` dit combien on préfère
 * frapper : à force égale, un combat plus court vaut mieux qu'un combat plus long.
 */
export function repartirEntre(artisan: Artisan, els: readonly Element[], attaque = ATTAQUE): void {
  modifier(artisan, () => {
    const c = artisan.capital = capitalVide(), { affinites, carac, victuaillesMax } = caracteristiques(artisan), { parPoint } = CONST.VICTUAILLES;
    for (let reste = capitalTotal(artisan.niveau); reste > 0;) {
      let ou: Element | undefined, cout = 1, gain = parPoint / (victuaillesMax + parPoint * c.victuailles);
      for (const e of els) {
        const prix = coutAffinite(c.affinites[e] + 1) - coutAffinite(c.affinites[e]), g = attaque / els.length / (100 + affinites[e] + c.affinites[e] + carac.levure) / prix;
        if (prix <= reste && g > gain) { ou = e; cout = prix; gain = g; }
      }
      if (ou) c.affinites[ou]++; else c.victuailles++;
      reste -= cout;
    }
  });
}
/** « Répartir pour moi » : reprend tout, puis place les points selon les sorts choisis et l'équipement porté. */
export function repartir(artisan: Artisan): void { repartirEntre(artisan, elementsConseilles(artisan)); }

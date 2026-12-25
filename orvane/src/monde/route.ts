// La route de carte en carte : par où sortir d'ici pour rejoindre un lieu, à pied, par les passages ouverts, ou par les Fours banals allumés.
import type { EtapeRoute } from '../types/api';
import type { Compte } from '../types/etat';
import { estChezSoi } from '../donnees/chez-soi';
import { systeme } from '../systeme';
import { BORDS, graphe } from './graphe';
import { empechement, prixVoyage } from './passages';

/** Un four coûte du Blé et fait sauter le paysage : il vaut trois cartes de marche, et ne se propose que s'il en épargne davantage. */
const POIDS_FOUR = 3;

type Pas = Pick<EtapeRoute, 'vers' | 'bord' | 'passage' | 'four'>;

function pasDepuis(compte: Compte, id: string, fours: readonly string[]): (Pas & { poids: number })[] {
  const n = graphe().noeuds.get(id), chef = systeme.brigade(compte)[0], ble = chef?.ble ?? 0;
  if (!n) return [];
  const four = n.passages.find(p => p.moyen === 'four-banal');
  // De l'Arrière-boutique, on ressort où l'on était, ou par le four : le prix se compte de là
  if (chef && estChezSoi(id)) {
    const la = systeme.carteDehors(chef);
    return n.passages.flatMap(p => (p === four ? fours.filter(f => f !== la && prixVoyage(la, f) <= ble).map(f => ({ vers: f, passage: p.id, four: f, poids: POIDS_FOUR })) : [{ vers: la, passage: p.id, poids: 1 }]));
  }
  return [
    ...BORDS.flatMap(bord => { const vers = n.voisines[bord]; return vers ? [{ vers, bord, poids: 1 }] : []; }),
    ...n.passages.filter(p => p !== four && p.vers !== id && empechement(p, compte) === null).map(p => ({ vers: p.vers, passage: p.id, poids: 1 })),
    ...(four ? fours.filter(f => f !== id && prixVoyage(id, f) <= ble).map(f => ({ vers: f, passage: four.id, four: f, poids: POIDS_FOUR })) : [])
  ];
}
/** On ne traverse pas un donjon pour aller ailleurs. */
const enDonjon = (id: string): boolean => { const r = graphe().noeuds.get(id)?.def.role; return r === 'salle' || r === 'boss'; };

/** Le premier pas du plus court trajet vers la plus proche des cartes voulues ; null si l'on y est déjà, ou si rien n'y mène. */
export function route(compte: Compte, de: string, voulues: readonly string[]): EtapeRoute | null {
  const buts = new Set(voulues), fours = compte.monde.fours.filter(f => graphe().noeuds.has(f));
  if (buts.has(de) || !buts.size) return null;
  const loin = new Map<string, number>([[de, 0]]), premier = new Map<string, Pas>(), rangs: string[][] = [[de]];
  for (let d = 0; d < rangs.length; d++) for (const id of rangs[d] ?? []) {
    if (loin.get(id) !== d) continue;
    if (buts.has(id)) return { ...premier.get(id)!, but: id, cartes: d };
    for (const { poids, ...pas } of pasDepuis(compte, id, fours)) {
      const total = d + poids;
      if ((loin.get(pas.vers) ?? Infinity) <= total || (enDonjon(pas.vers) && !buts.has(pas.vers))) continue;
      loin.set(pas.vers, total); premier.set(pas.vers, premier.get(id) ?? pas);
      (rangs[total] ??= []).push(pas.vers);
    }
  }
  return null;
}

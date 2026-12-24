// Dégâts et soins : la formule, puis ce qu'ils font à la cible.
import type { ElementSort } from '../types/commun';
import type { Brique } from '../types/contenu';
import { bas, copieCase } from './base';
import { apresDegats, modifierDegats, noterElement } from './boss/crochets';
import { bouclierTotal, caracEff, compterCouches, conservationEff, etatDe, maxVictuailles, partEntame, sommeBonus } from './combattants';
import { violerCommande } from './commandes';
import { CONST } from './constantes';
import { tomber } from './chute';
import type { Acteur, Coup, Etat, Reference } from './interne';
import { correspond } from './sorts';
import type { Evenement } from './types';

/** Produit des « renforce » du lanceur qui visent ce sort. */
export function multRenfort(src: Acteur, sort: Reference | null): number {
  let m = 1;
  for (const r of src.interne.renforts) if (correspond(sort, r.quoi)) m *= (100 + r.valeur) / 100;
  return m;
}
/** Tout ce qui multiplie les dégâts du lanceur. `renfort` : celui gardé par un objet posé. */
export function multDegats(src: Acteur, sort: Reference | null, renfort?: number | null): number {
  let m = src.interne.multDegats;
  if (etatDe(src, 'fume')) m *= (100 + CONST.ETATS.fume.degatsPct!) / 100;
  if (etatDe(src, 'maree-basse')) m *= (100 + CONST.ETATS['maree-basse'].degatsPct!) / 100;
  const pct = sommeBonus(src, 'degatsPct');
  if (pct) m *= (100 + pct) / 100;
  return Math.max(0, m * (renfort ?? multRenfort(src, sort)));
}
export const baisseZone = (dist: number): number => (100 - CONST.ZONE.baissePct * Math.min(CONST.ZONE.baisseMax, dist)) / 100;

export interface Calcul { element: ElementSort; sort: Reference | null; dist: number; baisse: boolean; mult?: number; renfort?: number | null }

/** La formule : jet × (affinité + Levure), arrondi bas ; puis zone, Conservation et multiplicateurs, arrondi bas à la fin. */
export function calculerDegats(src: Acteur, cible: Acteur, jet: number, o: Calcul): number {
  const affinite = o.element === 'N' ? 0 : src.affinites[o.element] || 0;
  const v = bas(jet * (100 + affinite + caracEff(src, 'levure')) / 100);
  let f = 1;
  if (o.baisse && o.dist > 0) f *= baisseZone(o.dist);
  f *= (100 - conservationEff(cible, o.element)) / 100;
  f *= multDegats(src, o.sort, o.renfort);
  if (o.mult) f *= o.mult;
  const marque = etatDe(cible, 'marque');
  if (marque) f *= (100 + (marque.valeur ?? CONST.ETATS.marque.degatsRecusPct!)) / 100;
  return Math.max(0, bas(v * f));
}
/** Un soin avant le plafond de la cible. */
export function calculerSoin(src: Acteur, b: Brique, jet: number, o: Pick<Calcul, 'sort' | 'dist' | 'baisse' | 'renfort'>): number {
  const affinite = b.element ? src.affinites[b.element] || 0 : 0;
  let v = bas(jet * (100 + caracEff(src, 'levure') + affinite) / 100) + caracEff(src, 'remontant');
  if (o.baisse && o.dist > 0) v = bas(v * baisseZone(o.dist));
  return bas(v * (o.renfort ?? multRenfort(src, o.sort)));
}

/** Enlève des Victuailles : boucliers d'abord (le plus ancien), puis l'Entame. Renvoie ce qui a été perdu. */
export function infliger(etat: Etat, cible: Acteur, valeur: number, coup: Coup, ev: Evenement[]): number {
  if (!cible.vivant) return 0;
  const avant = valeur, ou = cible.case && copieCase(cible.case);
  let raison = coup.raison;
  if (valeur > 0 && etatDe(cible, 'invulnerable')) { valeur = 0; raison = 'Invulnérable'; }
  const m = modifierDegats(etat, cible, valeur, coup);
  if (m) { valeur = m.valeur; raison = m.raison ?? raison; }

  let reste = valeur, absorbe = 0;
  for (const b of cible.boucliers) {
    if (reste <= 0) break;
    const a = Math.min(b.restant, reste);
    b.restant -= a; reste -= a; absorbe += a;
  }
  if (absorbe > 0) {
    cible.boucliers = cible.boucliers.filter(b => b.restant > 0);
    compterCouches(cible);
    const nappe = cible.boucliers.length ? null : etatDe(cible, 'nappe');
    if (nappe) {
      cible.etats = cible.etats.filter(e => e !== nappe);
      ev.push({ type: 'etat', action: 'fini', cible: cible.id, etat: 'nappe', tours: 0, couches: nappe.couches, source: nappe.source });
    }
  }
  const pris = Math.min(reste, cible.victuailles);
  let entame = 0;
  cible.victuailles -= pris;
  if (cible.genre !== 'ustensile' && pris > 0) { entame = bas(pris * partEntame(cible) / 100); cible.entame += entame; }
  ev.push({
    type: 'degats', source: coup.source, cible: cible.id, valeur, absorbe, perdu: pris, entame, victuailles: cible.victuailles, max: maxVictuailles(cible),
    element: coup.ecrasement ? 'N' : coup.element, maitre: !!coup.maitre, sortId: coup.sortId,
    ...(coup.ecrasement ? { ecrasement: true } : {}), ...(coup.rebond ? { rebond: true } : {}), ...(coup.etat ? { etat: coup.etat } : {}),
    ...(coup.objet ? { objet: coup.objet } : {}), ...(raison ? { raison } : {})
  });
  if (valeur > 0 && !coup.ecrasement) noterElement(etat, coup.source, coup.element);
  if (cible.victuailles <= 0) tomber(etat, cible, coup, ev);
  apresDegats(etat, cible, valeur, pris, avant, ou, coup, ev);
  return pris;
}

/** Rend des Victuailles, jusqu'au maximum entamé. `fait` : ce que dira la Commande « Sans sel ». */
export function soigner(etat: Etat, src: Acteur | null, cible: Acteur, valeur: number, o: { maitre?: boolean; sortId?: string | null; pain?: boolean; fait?: string }, ev: Evenement[]): number {
  if (!cible.vivant || cible.genre === 'ustensile') return 0;
  const max = maxVictuailles(cible), reel = Math.max(0, Math.min(valeur, max - cible.victuailles));
  cible.victuailles += reel;
  ev.push({
    type: 'soin', source: src ? src.id : null, cible: cible.id, valeur: reel, brut: valeur, maitre: !!o.maitre, victuailles: cible.victuailles, max,
    sortId: o.sortId ?? null, ...(o.pain ? { pain: true } : {})
  });
  if (src && src.camp === 'artisans' && valeur > 0) {
    violerCommande(etat, 'sans-sel', src, ev, o.fait ?? src.nom + (src === cible ? ' s\'est soigné' : ' a soigné ' + cible.nom));
  }
  return reel;
}

export function donnerBouclier(cible: Acteur, valeur: number, tours: number, source: string, sortId: string, couchesMax: number, ev: Evenement[]): void {
  if (!cible.vivant || cible.genre === 'ustensile' || valeur <= 0) return;
  if (couchesMax > 0) {
    const miens = cible.boucliers.filter(x => x.sortId === sortId && x.source === source);
    if (miens.length >= couchesMax) cible.boucliers.splice(cible.boucliers.indexOf(miens[0]!), 1);
  }
  cible.boucliers.push({ valeur, restant: valeur, tours, source, sortId });
  ev.push({ type: 'bouclier', source, cible: cible.id, valeur, total: bouclierTotal(cible), tours });
}

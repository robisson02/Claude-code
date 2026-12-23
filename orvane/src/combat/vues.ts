// Ce que voit un camp : ni les pièges adverses, ni la case d'un Dérobé, ni la graine du hasard, ni le loup sous sa peau de mouton.
import type { Case } from '../types/commun';
import { copie } from './base';
import { etatDe, tourVide, trouver } from './combattants';
import { estCachePour } from './grille';
import { E, type Etat } from './interne';
import type { Camp, EtatCombat, Evenement } from './types';

/** Copie de l'état vue par ce camp, graine gardée (les aperçus y rejouent un sort). */
export function vueInterne(etat: Etat, camp: Camp): Etat {
  const v = copie(etat);
  for (const c of v.combattants) {
    if (c.vivant && estCachePour(c, camp)) {
      // Rien qui permette de retrouver sa case.
      c.case = null;
      c.orientation = [1, 0];
      c.interne.derniereCaseDebut = null;
      c.interne.tour = tourVide();
    }
    if (c.camp === camp || !c.interne.masque) continue;
    Object.assign(c, c.interne.masque);
    c.interne.masque = null;
    c.interne.mecanique = null;
    if (v.boss?.boss === c.id) v.boss.boss = '';
  }
  v.sol = v.sol.filter(o => !(o.quoi === 'piege' && o.camp !== camp));
  return v;
}
export function vuePour(etat: Etat, camp: Camp): EtatCombat {
  const v = vueInterne(etat, camp) as unknown as EtatCombat;
  delete (v as Partial<EtatCombat>).alea;
  delete v.interne.compteur;
  // La mémoire du module peut dire où se cache le boss.
  if (v.boss && v.phase !== 'fin') v.boss.memoire = {};
  return v;
}

/**
 * Les événements qu'un camp peut recevoir : sans le chemin ni la case d'un ennemi Dérobé, sans les pièges de l'autre camp.
 * `etat` : l'état APRÈS l'action. On remonte les événements pour savoir qui était Dérobé à chaque instant (un Dérobé qui lance un
 * sort se montre un instant : « revele » est gardé).
 */
export function evenementsPour(public_: EtatCombat, evenements: Evenement[], camp: Camp): Evenement[] {
  const etat = E(public_), caches = new Set<string>(), avant: Set<string>[] = [], campDe = (id: string | null | undefined) => trouver(etat, id)?.camp;
  for (const c of etat.combattants) if (c.camp !== camp && etatDe(c, 'derobe')) caches.add(c.id);
  const posePiege = (id: string, sortId: string) =>
    trouver(etat, id)?.sorts.some(s => s.id === sortId && s.effets.some(b => b.type === 'pose' && b.quoi === 'piege')) ?? false;
  for (let i = evenements.length - 1; i >= 0; i--) {
    const x = evenements[i]!;
    avant[i] = new Set(caches);
    if (x.type === 'etat' && x.etat === 'derobe' && campDe(x.cible) !== camp) { if (x.action === 'pose') caches.delete(x.cible); else caches.add(x.cible); }
    if (x.type === 'tombe' && campDe(x.id) !== camp && etatDe(trouver(etat, x.id) ?? { etats: [] }, 'derobe')) caches.add(x.id);
  }
  // avant[i] : qui est Dérobé juste après l'événement i.
  const out: Evenement[] = [], sansCase = null as unknown as Case;
  evenements.forEach((x, i) => {
    const H = avant[i]!;
    switch (x.type) {
      case 'deplacement': case 'bond': case 'dans-le-dos': case 'rideau': case 'bute': case 'apparition':
        if (H.has(x.id)) return;
        break;
      case 'echange': if (H.has(x.id) || H.has(x.avec)) return; break;
      case 'pousse': case 'attire': case 'ramene': if (H.has(x.cible)) return; break;
      case 'declenchement': if (x.cible && H.has(x.cible)) { out.push({ ...x, case: sansCase }); return; } break;
      case 'lancer': if (campDe(x.id) !== camp && posePiege(x.id, x.sortId)) { out.push({ ...x, case: null, cache: true }); return; } break;
      case 'pose': if (x.quoi === 'piege' && x.camp !== camp) return; break;
      case 'disparait': if (x.quoi === 'piege' && x.raison !== 'declenche' && x.camp !== camp) return; break;
    }
    out.push(x);
  });
  return out;
}

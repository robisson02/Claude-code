// Tomber au combat, fin du combat, abandon.
import { copie, copieCase, refus, reussite } from './base';
import { apresChute, avantChute } from './boss/crochets';
import { calculerAddition } from './addition';
import { etatDe, trouver } from './combattants';
import { chuteCommande, violerCommande } from './commandes';
import { CONST } from './constantes';
import { filtrerEtats, gainCM } from './etats';
import type { Acteur, Coup, Etat } from './interne';
import { retirerObjet } from './poses';
import { apresAction } from './tour';
import type { Camp, Evenement, ResultatAction } from './types';

export const SANS_COUP: Coup = { source: null, sortId: null, element: 'N' };

/** `depart` : il quitte le service (abandon, absence) ; aucune mécanique de boss ne peut le retenir. */
export function tomber(etat: Etat, c: Acteur, coup: Coup, ev: Evenement[], depart = false): void {
  if (!c.vivant) return;
  if (!depart && avantChute(etat, c, ev)) return;
  const ou = c.case ? copieCase(c.case) : null;
  c.vivant = false;
  c.case = null;
  ev.push({ type: 'tombe', id: c.id, genre: c.genre, case: ou!, par: coup.source });
  etat.chutes.push(c.id);
  if (etatDe(c, 'feve') && coup.source) {
    const k = trouver(etat, coup.source);
    if (k && k.vivant) gainCM(etat, k, 1, ev, 'feve');
  }
  if (c.genre === 'monstre') chuteCommande(etat, c, coup, ev);
  if (c.interne.objet) retirerObjet(etat, c.interne.objet, ev, 'casse');
  if (c.genre === 'ustensile') return;
  effacerTraces(etat, c, ev);
  apresChute(etat, c, coup.source, ou, ev);
}

/** Tout ce qui vient de lui s'arrête : objets posés, Commis, états, bonus et boucliers sur les autres (sauf la Fève). */
export function effacerTraces(etat: Etat, c: Acteur, ev: Evenement[]): void {
  for (const o of etat.sol.filter(o => o.poseur === c.id)) retirerObjet(etat, o.id, ev, 'poseur');
  for (const k of etat.combattants) if (k.vivant && k.maitre === c.id && k.genre !== 'ustensile') tomber(etat, k, SANS_COUP, ev);
  for (const k of etat.combattants) {
    if (k === c) continue;
    filtrerEtats(k, e => e.source !== c.id || e.etat === 'feve', ev);
    k.bonus = k.bonus.filter(b => b.source !== c.id);
    k.boucliers = k.boucliers.filter(b => b.source !== c.id);
  }
}

export function verifierFin(etat: Etat, ev: Evenement[]): void {
  if (etat.phase !== 'combat') return;
  let a = false, m = false;
  for (const c of etat.combattants) if (c.vivant) { if (c.genre === 'artisan') a = true; else if (c.genre === 'monstre' && c.camp === 'monstres') m = true; }
  if (!a || !m) terminerCombat(etat, a ? 'artisans' : 'monstres', ev);
}
function terminerCombat(etat: Etat, vainqueur: Camp, ev: Evenement[], abandon = false): void {
  etat.phase = 'fin';
  if (etat.commande?.choisie === 'fait-minute' && etat.manche > CONST.MANCHES_FAIT_MINUTE) {
    violerCommande(etat, 'fait-minute', null, ev, 'le combat a duré ' + etat.manche + ' manches');
  }
  etat.resultat = { vainqueur, manche: etat.manche, abandon, addition: calculerAddition(etat, vainqueur, abandon) };
  ev.push({ type: 'fin', vainqueur, manche: etat.manche, addition: copie(etat.resultat.addition) });
}

/**
 * Abandonner vaut défaite, sans butin. En groupe, celui qui abandonne compte comme tombé et n'aura rien à l'Addition ; le combat
 * continue pour les autres. Le dernier artisan debout entraîne la défaite de tous.
 */
export function abandonner(etat: Etat, id: string): ResultatAction {
  if (etat.phase !== 'combat') return refus('Le combat n\'est pas en cours');
  const c = trouver(etat, id), ev: Evenement[] = [];
  if (!c || c.genre !== 'artisan') return refus('Seul un artisan peut abandonner');
  if (!c.vivant) return refus(c.nom + ' a rendu son tablier');
  if (!etat.combattants.some(k => k !== c && k.vivant && k.genre === 'artisan')) {
    terminerCombat(etat, 'monstres', ev, true);
    return reussite(ev);
  }
  c.interne.abandon = true;
  ev.push({ type: 'quitte', id: c.id, abandon: true });
  tomber(etat, c, SANS_COUP, ev, true);
  apresAction(etat, ev);
  return reussite(ev);
}

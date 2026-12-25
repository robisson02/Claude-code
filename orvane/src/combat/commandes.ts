// Les Commandes : proposition, choix, bonus, et contrôle en direct pendant le combat.
import { borne, refus, reussite, typo } from './base';
import { nombre, trouver } from './combattants';
import { COMMANDES, CONST } from './constantes';
import type { Acteur, Coup, Etat } from './interne';
import type { Evenement, ResultatAction } from './types';

/** Le Minuteur suit le réglage du joueur (il joue toute sa brigade, personne d'autre n'attend) ; le bonus de chaque Commande dépend du nombre d'artisans. */
export function regler(etat: Etat): void {
  const nbA = nombre(etat, 'artisan'), nbM = nombre(etat, 'monstre'), k = etat.commande;
  etat.minuteur.actif = etat.options.minuteur !== false;
  if (!k) return;
  for (const id of k.proposees) {
    const b = COMMANDES[id]!.difficulte * Math.sqrt(Math.max(1, nbM) / Math.max(1, nbA));
    k.bonus[id] = borne(Math.round(b / 5) * 5, CONST.COMMANDE_BONUS.min, CONST.COMMANDE_BONUS.max);
  }
}

export function choisirCommande(etat: Etat, id: string | null): ResultatAction {
  if (etat.phase !== 'miseEnPlace') return refus('La Commande se choisit pendant la Mise en place');
  if (!etat.commande) return refus('Pas de Commande pour ce combat');
  if (id !== null && !etat.commande.proposees.includes(id)) return refus('Cette Commande n\'est pas proposée');
  etat.commande.choisie = id;
  etat.commande.refusee = id === null;
  return reussite(id === null ? [] : [{ type: 'commande', commande: id, choisie: true }]);
}
export function choisirBonusCommande(etat: Etat, id: string, quoi: 'savoirFaire' | 'ristourne'): ResultatAction {
  if (etat.phase !== 'miseEnPlace') return refus('Le bonus se choisit pendant la Mise en place');
  if (!etat.commande) return refus('Pas de Commande pour ce combat');
  if (quoi !== 'savoirFaire' && quoi !== 'ristourne') return refus('Bonus « savoirFaire » ou « ristourne »');
  if (trouver(etat, id)?.genre !== 'artisan') return refus('Seul un artisan choisit son bonus');
  etat.commande.choix[id] = quoi;
  return reussite([]);
}

/** `fait` : ce qui s'est passé (« Merlanceur a fini son tour au contact d'un ennemi »). */
export function violerCommande(etat: Etat, id: string, c: Acteur | null, ev: Evenement[], fait: string): void {
  const k = etat.commande;
  if (!k || k.choisie !== id || !k.respectee) return;
  const def = COMMANDES[id]!;
  k.respectee = false;
  k.raison = typo(def.nom + ' : ' + fait);
  ev.push({ type: 'commande', commande: id, respectee: false, par: c ? c.id : null, raison: k.raison, regle: def.regle });
}
/** Un monstre est tombé : « À la chaîne » et « Fait main ». Les renforts d'un boss ne comptent pas. */
export function chuteCommande(etat: Etat, m: Acteur, coup: Coup, ev: Evenement[]): void {
  const k = etat.commande;
  if (!k || !k.choisie || !k.respectee || m.interne.renfortBoss) return;
  if (k.choisie === 'a-la-chaine') {
    const attendu = k.ordre?.[k.prochain ?? 0];
    if (attendu === m.id) k.prochain = (k.prochain ?? 0) + 1;
    else { const a = trouver(etat, attendu)?.nom; violerCommande(etat, 'a-la-chaine', null, ev, a === m.nom ? 'il fallait d\'abord l\'autre ' + a : m.nom + ' tombe avant ' + (a ?? 'son tour')); }
  }
  if (k.choisie === 'fait-main' && !coup.outil) violerCommande(etat, 'fait-main', null, ev, m.nom + ' tombe sans Coup d\'outil');
}

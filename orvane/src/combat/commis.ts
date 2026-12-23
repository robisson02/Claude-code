// Les Commis : appelés par un sort ou sortis d'une graine, ils jouent juste après leur maître.
import type { Case } from '../types/commun';
import { arrondi, copieCase, prochainId } from './base';
import { commisDe, caracEff, nouveauCombattant, orienter, trouver } from './combattants';
import { CONST } from './constantes';
import { entreeCase } from './deplacement';
import { occupantReel, plusProche } from './grille';
import type { Acteur, Etat } from './interne';
import type { CommisInterne } from './monstres';
import { normaliserSort } from './sorts';
import type { Evenement } from './types';

/** Place un nouveau venu juste après `apres` (et ceux qu'il a déjà appelés) dans l'ordre de jeu. */
export function entrerDansLaFrise(etat: Etat, k: Acteur, apres: string | null): void {
  const i = apres === null ? -1 : etat.frise.indexOf(apres);
  if (i < 0) { etat.frise.push(k.id); return; }
  let j = i + 1;
  while (j < etat.frise.length && trouver(etat, etat.frise[j])?.maitre === apres) j++;
  etat.frise.splice(j, 0, k.id);
  if (j <= etat.indexActif) etat.indexActif++;
}

export function invoquerCommis(etat: Etat, m: Acteur, fiche: CommisInterne, cs: Case, ev: Evenement[]): Acteur | null {
  const gene = occupantReel(etat, cs);
  if (gene) { ev.push({ type: 'bute', id: m.id, case: copieCase(cs), contre: gene.id }); return null; }
  if (commisDe(etat, m).length >= caracEff(m, 'commis')) return null;
  const mult = fiche.echelle ? 1 : 1 + m.niveau / CONST.COMMIS_DIVISEUR_NIVEAU;
  const k = nouveauCombattant({
    id: m.id + '.commis' + prochainId(etat), nom: fiche.nom || 'Commis', genre: 'commis', camp: m.camp, niveau: m.niveau, maitre: m.id,
    victuaillesMax: arrondi((fiche.victuailles || 20) * mult), cm: fiche.cm || 3, pas: fiche.pas || 3,
    carac: { ouverture: fiche.ouverture || 0, rideau: fiche.rideau || 0, fauxFuyant: fiche.fauxFuyant || 0, commis: 0 },
    conservation: fiche.conservation, sorts: (fiche.sorts ?? []).map(normaliserSort), comportement: fiche.comportement ?? 'colle', dessin: fiche.dessin ?? null,
    interne: { multDegats: m.interne.multDegats * mult, plafondConservation: m.interne.plafondConservation }
  });
  k.case = copieCase(cs);
  const e = plusProche(etat, k.camp, cs, Infinity);
  if (e) orienter(k, e.case!);
  etat.combattants.push(k);
  entrerDansLaFrise(etat, k, m.id);
  ev.push({ type: 'invoque', id: k.id, maitre: m.id, nom: k.nom, case: copieCase(cs), victuailles: k.victuailles, dessin: k.dessin });
  entreeCase(etat, k, ev);
  return k;
}

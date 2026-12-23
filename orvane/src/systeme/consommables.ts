// Manger, boire, rentrer au four : les consommables hors combat.
import { valeurPain } from '../combat/objets';
import type { Resultat } from '../types/api';
import type { EffetConso, MetierId } from '../types/contenu';
import type { Artisan, Compte } from '../types/etat';
import { caracteristiques } from './caracteristiques';
import { METIERS, PAIN_DE_ROUTE } from './constantes';
import { manger } from './etendu';
import { gagnerXpMetier } from './metiers';
import { defObjet, sortir } from './objets';
import { refus } from './outils';
import { changement, grouper } from './signaux';
import { lieuDeRepos, retourAuFour } from './voyage';

const HORS_COMBAT: readonly EffetConso['type'][] = ['soin', 'soinPct', 'rassasie', 'bonus', 'xpMetier', 'teleport'];
const soin = (artisan: Artisan, ref: string, e: EffetConso, max: number): number => {
  if (e.type === 'rassasie') return max;
  if (e.type === 'soinPct') return Math.floor(max * (e.pct ?? e.valeur ?? 0) / 100);
  return Math.round(e.valeur ?? (ref === PAIN_DE_ROUTE ? valeurPain(artisan.niveau) : 0));
};
const nourrit = (e: EffetConso): boolean => e.type === 'soin' || e.type === 'soinPct' || e.type === 'rassasie';

/** Utilise un objet du sac hors combat. Rien n'est mangé pour rien : sans effet possible, l'objet reste dans le sac. */
export function utiliserObjet(compte: Compte, artisan: Artisan, uid: string): Resultat {
  const inst = artisan.sac.find(o => o.uid === uid), def = inst ? defObjet(inst.ref) : null;
  if (!inst) return refus('Cet objet n\'est pas dans ton sac.');
  const pain = inst.ref === PAIN_DE_ROUTE;
  if (!def?.consommable && !pain) return refus('Cet objet ne s\'utilise pas.');
  if (def?.consommable?.usage === 'combat') return refus(`« ${def.nom} » se garde pour le combat.`);
  const effets = (def?.consommable?.effets ?? [{ type: 'soin' }]).filter(e => HORS_COMBAT.includes(e.type) && (e.type !== 'bonus' || (e.carac && (e.minutes ?? 0) > 0)));
  if (!effets.length) return refus('Cet objet ne sert que pendant un combat.');
  const max = caracteristiques(artisan).victuaillesMax;
  if (effets.every(nourrit) && artisan.victuailles >= max) return refus('Tu n\'as plus faim : tes Victuailles sont au plus haut.');
  if (effets.every(e => e.type === 'teleport') && artisan.position.carte === lieuDeRepos(compte, artisan)) return refus('Tu es déjà près du four.');
  return grouper('consommable', () => {
    sortir(artisan.sac, uid, 1);
    // Le plat d'abord : s'il augmente les Victuailles au plus haut, le soin en profite.
    for (const e of effets) if (e.type === 'bonus') manger(artisan, { ref: inst.ref, carac: e.carac!, valeur: e.valeur ?? e.pct ?? 0, fin: compte.monde.temps + Math.round(e.minutes! * 60) });
    for (const e of effets) {
      if (nourrit(e)) { const m = caracteristiques(artisan).victuaillesMax; artisan.victuailles = Math.min(m, artisan.victuailles + soin(artisan, inst.ref, e, m)); }
      if (e.type === 'xpMetier' && e.metier && e.metier in METIERS) gagnerXpMetier(compte, artisan, e.metier as MetierId, e.valeur ?? 0);
      if (e.type === 'teleport') retourAuFour(compte, artisan);
    }
    changement('consommable', artisan);
    return { ok: true };
  });
}

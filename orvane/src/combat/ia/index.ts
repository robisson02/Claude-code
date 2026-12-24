// Le tour de l'ordinateur : monstres, Commis, et artisans qu'on lui confie. Il passe par les mêmes actions que le joueur.
import { meme, refus, reussite } from '../base';
import { actionBoss, actionsDuBoss, bossJoue, conseilDuBoss } from '../boss/crochets';
import { estActif, maxVictuailles, trouver, verifActif } from '../combattants';
import { deplacer } from '../deplacement';
import type { Acteur, Etat } from '../interne';
import { lancer } from '../lancer';
import { apercuObjet, objetDeCombat, utiliserObjet } from '../objets';
import { placer } from '../mise-en-place';
import { apresAction, finDuTour } from '../tour';
import type { Evenement, ResultatAction } from '../types';
import { meilleurCoup } from './choix';
import { finDeTour, meilleurDepart } from './placement';
import { savoirDe } from './savoir';

export { meilleurDepart } from './placement';

const ACTIONS_MAX = 20;

export function iaJoue(etat: Etat, id: string): ResultatAction {
  const r = verifActif(etat, id);
  if (r) return refus(r);
  const c = trouver(etat, id)!, ev: Evenement[] = [], exclus = new Set<string>();
  const suivre = (res: ResultatAction): boolean => { if (res.ok) ev.push(...res.evenements); return res.ok; };
  if (etat.boss?.boss === id) {
    const fini = bossJoue(etat, ev);
    apresAction(etat, ev);
    if (fini) { if (estActif(etat, c)) suivre(finDuTour(etat, id)); return reussite(ev); }
  }
  let lances = 0;
  for (let n = 0; n < ACTIONS_MAX && estActif(etat, c); n++) {
    if (suivreConseil(etat, c, suivre)) continue;
    const v = savoirDe(etat, c);
    if (!v.ennemis.length) break;
    if (v.regle !== 'sans-sel' && seSoigner(etat, c, suivre)) continue;
    const coup = meilleurCoup(v, exclus);
    if (!coup) break;
    if (!meme(coup.depuis, c.case)) {
      if (!suivre(deplacer(etat, id, coup.depuis))) break;
      if (!estActif(etat, c) || !meme(coup.depuis, c.case)) continue;
    }
    if (suivre(lancer(etat, id, coup.sortId, coup.cible))) lances++; else exclus.add(coup.sortId);
  }
  if (estActif(etat, c)) {
    const cs = finDeTour(savoirDe(etat, c), !lances);
    if (cs) suivre(deplacer(etat, id, cs));
  }
  if (estActif(etat, c)) suivreConseil(etat, c, suivre);
  if (estActif(etat, c)) suivre(finDuTour(etat, id));
  return reussite(ev);
}

/** L'action que la mécanique du boss recommande à cet artisan (« Se boucher les oreilles »). */
function suivreConseil(etat: Etat, c: Acteur, suivre: (r: ResultatAction) => boolean): boolean {
  if (c.genre !== 'artisan' || !etat.boss) return false;
  const conseil = conseilDuBoss(etat, c);
  return !!conseil && actionsDuBoss(etat, c.id).some(a => a.id === conseil && a.disponible) && suivre(actionBoss(etat, c.id, conseil));
}
/** À moitié vide, il mange : d'abord ce qui rend le plus. */
function seSoigner(etat: Etat, c: Acteur, suivre: (r: ResultatAction) => boolean): boolean {
  if (c.genre !== 'artisan' || c.interne.tour.objets || c.victuailles >= maxVictuailles(c) * 0.5) return false;
  let best: string | null = null, valeur = 0;
  for (const ref of Object.keys(c.objets)) {
    if (!objetDeCombat(ref)?.effets.some(e => e.type === 'soin' || e.type === 'soinPct')) continue;
    const a = apercuObjet(etat, c.id, ref);
    if (a.ok && a.valeur > valeur) { valeur = a.valeur; best = ref; }
  }
  return best !== null && suivre(utiliserObjet(etat, c.id, best));
}

export function iaPlace(etat: Etat, id: string, opts: { pire?: boolean } = {}): ResultatAction {
  const c = trouver(etat, id);
  if (!c || etat.phase !== 'miseEnPlace') return refus('Pas de Mise en place en cours');
  const cs = meilleurDepart(etat, c, opts.pire);
  return cs ? placer(etat, id, cs) : refus('Aucune case libre');
}

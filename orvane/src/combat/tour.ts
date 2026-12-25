// Le tour : qui joue, ce qui se passe au début et à la fin.
import { copieCase, meme, refus, reussite } from './base';
import { bossDebutManche, bossDebutTour, bossFinTour } from './boss/crochets';
import { acteurActif, etatDe, nombre, sommeBonus, tourVide, trouver, verifActif } from './combattants';
import { violerCommande } from './commandes';
import { CONST, heureDePointe } from './constantes';
import { SANS_COUP, tomber, verifierFin } from './chute';
import { basculerMaree, brulure, decompter } from './etats';
import { auContactEnnemi } from './grille';
import type { Acteur, Etat } from './interne';
import { nappesPour, objetsDebutTour } from './poses';
import type { Evenement, ResultatAction } from './types';

function nouvelleManche(etat: Etat, ev: Evenement[]): void {
  etat.manche++;
  ev.push({ type: 'manche', n: etat.manche });
  if (etat.manche > CONST.MANCHES_FAIT_MINUTE) violerCommande(etat, 'fait-minute', null, ev, 'le combat est entré dans sa ' + etat.manche + 'e manche');
  const pct = heureDePointe(etat.manche);
  if (pct) {
    for (const c of etat.combattants) c.interne.multDegats *= 1 + CONST.HEURE_DE_POINTE.pct / 100;
    ev.push({ type: 'heure-de-pointe', pct, debut: etat.manche === CONST.HEURE_DE_POINTE.manche });
  }
  bossDebutManche(etat, ev);
}
/** Passe au combattant suivant qui peut jouer ; un Étourdi passe son tour. */
export function demarrerTourSuivant(etat: Etat, ev: Evenement[]): void {
  for (let garde = 0; garde < 500 && etat.phase === 'combat'; garde++) {
    if (++etat.indexActif >= etat.frise.length) {
      // Personne ne joue pendant le changement de manche : un retrait attend le prochain tour, un nouveau venu peut passer en tête.
      etat.indexActif = -1;
      nouvelleManche(etat, ev);
      etat.indexActif = 0;
      verifierFin(etat, ev);
      if ((etat.phase as string) !== 'combat') return;
    }
    const c = trouver(etat, etat.frise[etat.indexActif]);
    if (!c || !c.vivant || !c.interne.joue) continue;
    debutTour(etat, c, ev);
    verifierFin(etat, ev);
    if ((etat.phase as string) !== 'combat') return;
    if (c.vivant && !etatDe(c, 'etourdi')) return;
    if (c.vivant) { terminerTour(etat, c, ev); verifierFin(etat, ev); } else ev.push({ type: 'fin-tour', id: c.id });
  }
}
function debutTour(etat: Etat, c: Acteur, ev: Evenement[]): void {
  const i = c.interne;
  etat.tourNumero++;
  i.tour = tourVide();
  i.tour.caseDebut = copieCase(c.case!);
  if (c.genre === 'artisan' && meme(i.derniereCaseDebut, c.case)) {
    violerCommande(etat, 'service-en-salle', c, ev, c.nom + ' a commencé deux tours de suite sur la même case');
  }
  i.derniereCaseDebut = copieCase(c.case!);
  const ramolli = etatDe(c, 'ramolli');
  if (ramolli) {
    const n = Math.min(ramolli.couches, CONST.RETRAIT_MAX.pas - i.retraits.pas);
    if (n > 0) { i.retraits.pas += n; i.attente.pas += n; }
  }
  const retraits = i.attente, sonne = etatDe(c, 'etourdi') !== null;
  c.cm = sonne ? 0 : Math.max(0, c.cmBase + sommeBonus(c, 'cm') - retraits.cm) + i.cmEnPlus;
  c.pas = sonne ? 0 : Math.max(0, c.pasBase + sommeBonus(c, 'pas') - retraits.pas);
  i.attente = { cm: 0, pas: 0 };
  i.cmEnPlus = 0;
  ev.push({ type: 'tour', id: c.id, manche: etat.manche, cm: c.cm, pas: c.pas, retraits, minuteur: etat.minuteur.actif ? etat.minuteur.duree : null });
  if (i.toursJoues > 0) basculerMaree(c, ev);
  i.toursJoues++;
  objetsDebutTour(etat, c, ev);
  if (c.vivant) nappesPour(etat, c, 'debut', ev);
  if (c.vivant) brulure(etat, c, ev);
  if (c.vivant) bossDebutTour(etat, c, ev);
}
function terminerTour(etat: Etat, c: Acteur, ev: Evenement[]): void {
  if (c.vivant) nappesPour(etat, c, 'fin', ev);
  if (c.vivant && c.genre === 'artisan' && auContactEnnemi(etat, c)) {
    violerCommande(etat, 'sans-contact', c, ev, c.nom + ' a fini son tour au contact d\'un ennemi');
  }
  if (c.vivant) bossFinTour(etat, c, ev);
  if (c.vivant) {
    const a = etatDe(c, 'affine');
    if (a) a.couches = Math.min(CONST.ETATS.affine.max, a.couches + 1);
    decompter(c, ev);
  }
  c.interne.retraits = { cm: 0, pas: 0 };
  ev.push({ type: 'fin-tour', id: c.id });
}

/**
 * Fin du tour. `absent` : le Minuteur a fini le tour d'un artisan qui n'a rien fait. En groupe, au 3e d'affilée, il quitte le
 * service (les autres ne doivent pas l'attendre) ; en solo, le tour passe et rien de plus.
 */
export function finDuTour(etat: Etat, id: string, opts?: { absent?: boolean }): ResultatAction {
  const r = verifActif(etat, id);
  if (r) return refus(r);
  const c = trouver(etat, id)!, ev: Evenement[] = [];
  if (opts?.absent && c.genre === 'artisan') {
    const enGroupe = nombre(etat, 'artisan') > 1, n = ++c.interne.absences;
    ev.push({ type: 'absent', id: c.id, n, max: enGroupe ? CONST.ABSENCES_MAX : null });
    if (enGroupe && n >= CONST.ABSENCES_MAX) {
      ev.push({ type: 'quitte', id: c.id });
      tomber(etat, c, SANS_COUP, ev, true);
      apresAction(etat, ev);
      return reussite(ev);
    }
  } else c.interne.absences = 0;
  terminerTour(etat, c, ev);
  verifierFin(etat, ev);
  demarrerTourSuivant(etat, ev);
  return reussite(ev);
}
/** Après une action : fin du combat, ou fin du tour si celui qui joue est tombé. */
export function apresAction(etat: Etat, ev: Evenement[]): void {
  verifierFin(etat, ev);
  const a = acteurActif(etat);
  if (a && !a.vivant) { ev.push({ type: 'fin-tour', id: a.id }); demarrerTourSuivant(etat, ev); }
}

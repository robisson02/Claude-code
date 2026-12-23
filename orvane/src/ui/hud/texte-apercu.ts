// Ce que dit l'ardoise d'aperçu. Le moteur a tout calculé ; ici on l'écrit, court et sans hasard caché.
import type { ApercuDeplacement, ApercuSort, CibleApercu } from '../../types/api';
import type { Evenement } from '../../combat/types';
import { nomEtat } from '../../combat';
import { pluriel } from '../../noyau/textes';
import { texteBonus } from './mots';

export type Ton = 'degats' | 'maitre' | 'soin' | 'bouclier' | 'chute' | 'effet' | 'note';
export interface Mot { ton: Ton; texte: string }
export interface Ligne { id: string | null; nom: string; allie: boolean; mots: Mot[] }
export interface TexteApercu { titre: string; note: string; lignes: Ligne[] }

const entre = (min: number, max: number, signe = ''): string => (min === max ? `${signe}${min}` : `${signe}${min} à ${signe}${max}`);
const cases = (chemin: readonly unknown[]): string => pluriel(chemin.length - 1, 'case');

/** Un effet en deux ou trois mots, ou rien s'il se voit déjà ailleurs (dégâts, soins, bouclier). */
export function motEffet(e: Evenement): string | null {
  switch (e.type) {
    case 'pousse': return `repoussé de ${cases(e.chemin)}`;
    case 'attire': return `attiré de ${cases(e.chemin)}`;
    case 'ramene': return `ramené de ${cases(e.chemin)}`;
    case 'ecrasement': return 'écrasé contre un obstacle';
    case 'dans-le-dos': return 'tu passes dans son dos';
    case 'etat': return e.action === 'pose' ? nomEtat[e.etat] + (e.couches > 1 ? ` × ${e.couches}` : '') : `${nomEtat[e.etat]} : fini`;
    case 'retrait': return e.n > 0 ? `−${e.n} ${e.quoi === 'cm' ? 'CM' : 'Pas'}` : null;
    case 'bonus': return e.action === 'pose' ? texteBonus(e.carac, e.valeur) : null;
    case 'gain-cm': return `+${e.n} CM`;
    case 'entame': return 'entamé';
    case 'resiste': return `résiste (${nomEtat[e.etat]})`;
    default: return null;
  }
}

function motsDe(c: CibleApercu): Mot[] {
  const m: Mot[] = [], d = c.degats, s = c.soin;
  if (d) {
    m.push({ ton: 'degats', texte: entre(d.min, d.max, '−') });
    if (d.maitreMin !== null && d.maitreMax !== null && d.maitreMax > d.max) m.push({ ton: 'maitre', texte: entre(d.maitreMin, d.maitreMax, '−') });
  }
  if (s) {
    m.push({ ton: 'soin', texte: entre(s.min, s.max, '+') });
    if (s.maitreMin !== null && s.maitreMax !== null && s.maitreMax > s.max) m.push({ ton: 'maitre', texte: entre(s.maitreMin, s.maitreMax, '+') });
  }
  if (c.bouclier) m.push({ ton: 'bouclier', texte: `+${c.bouclier} de bouclier` });
  if (c.tombe) m.push({ ton: 'chute', texte: c.tombe === 'sur' ? 'tombe !' : 'peut tomber' });
  for (const t of new Set((c.effets as Evenement[]).map(motEffet))) if (t) m.push({ ton: 'effet', texte: t });
  if (c.raison) m.push({ ton: 'note', texte: c.raison });
  return m;
}
const ligne = (c: CibleApercu): Ligne => ({ id: c.id, nom: c.nom, allie: c.allie, mots: motsDe(c) });

const NOMS_POSES: Record<string, string> = { fournee: 'Fournée', piege: 'Piège', nappe: 'Nappe', graine: 'Graine', ustensile: 'Ustensile', 'case-speciale': 'Case' };
function motPose(e: Evenement): string | null {
  switch (e.type) {
    case 'pose': return e.quoi === 'fournee' && e.tours > 0 ? `Fournée : éclate dans ${pluriel(e.tours, 'tour')}` : `${NOMS_POSES[e.quoi] ?? 'Pose'}${e.tours > 0 ? ` pour ${pluriel(e.tours, 'tour')}` : ''}`;
    case 'invoque': return `Commis : ${e.nom}, ${e.victuailles} Victuailles`;
    case 'bond': return 'Tu bondis ici';
    case 'dans-le-dos': return 'Tu passes dans son dos';
    case 'echange': return 'Vous échangez vos places';
    default: return null;
  }
}

function duSort(a: ApercuSort, nom: string): TexteApercu {
  const lignes = a.cibles.map(ligne).filter(l => l.mots.length), poses = [...new Set((a.poses as Evenement[]).map(motPose))].filter(t => t !== null), e = a.eclatement;
  for (const t of poses) lignes.push({ id: null, nom: t, allie: true, mots: [] });
  if (e) {
    const plusTard = e.cibles.filter(c => c.degats || c.soin).map(ligne);
    if (plusTard.length) lignes.push({ id: null, nom: 'À l’éclatement, si personne ne bouge :', allie: true, mots: [] }, ...plusTard);
  }
  if (!lignes.length) lignes.push({ id: null, nom: 'Personne dans la zone', allie: true, mots: [] });
  return { titre: nom, note: a.chanceMaitre > 0 ? `coup de maître ${a.chanceMaitre} %` : '', lignes };
}

function deLaMarche(a: ApercuDeplacement): TexteApercu {
  const perdu = [...(a.perte.pas ? [`${a.perte.pas} Pas`] : []), ...(a.perte.cm ? [`${a.perte.cm} CM`] : [])];
  return {
    titre: 'Marcher ici', note: `il restera ${a.pasRestants} Pas et ${a.cmRestants} CM`,
    lignes: [
      { id: null, nom: `−${a.cout} Pas`, allie: true, mots: [] },
      ...(perdu.length ? [{ id: null, nom: 'Le Rideau te retient :', allie: false, mots: [{ ton: 'degats' as const, texte: `−${perdu.join(', −')}` }] }] : [])
    ]
  };
}

export const texteApercu = (a: ApercuSort | ApercuDeplacement, nomSort: string): TexteApercu => ('sortId' in a ? duSort(a, nomSort) : deLaMarche(a));

// Les donjons : la clé, les salles, le boss, la visite gardée quand on s'arrête, le Service du soir.
import { groupeBoss, instancierMonstre, serviceDuSoir } from '../combat/monstres';
import type { MonstreCombat, OptionsCombat } from '../combat/types';
import { D } from '../donnees';
import { monde } from '../monde';
import type { ContexteCombat, Resultat } from '../types/api';
import type { Case } from '../types/commun';
import type { DonjonDef } from '../types/contenu';
import type { Compte, EtatDonjonEnCours } from '../types/etat';
import { brigade } from './compte';
import { SERVICE_DU_SOIR } from './constantes';
import { avecCoupDePouce } from './coup-de-pouce';
import { compter, consommer, defObjet } from './objets';
import { borner, entier, refus } from './outils';
import { changement, grouper } from './signaux';
import { carteDeDepart, caseDArrivee, dansUnDonjon, poser } from './voyage';

export const defDonjon = (id: string): DonjonDef | null => (D.existe('donjon', id) ? D.donjon(id) : null);
export const donjon = (id: string): DonjonDef => D.donjon(id);

// ---------------------------------------------------------------------------------------------------------------------
// Les salles, comptées à partir de 0 ; celle du boss vient après la dernière, puis c'est fini.
// ---------------------------------------------------------------------------------------------------------------------

/** Les monstres d'une salle pour cette taille de brigade ; à défaut, ceux de la taille la plus proche. */
function monstresDeSalle(d: DonjonDef, salle: number, taille: number): string[] {
  const listes = (d.salles[salle]?.groupes ?? []).map((l, i) => ({ l: l.filter(m => D.existe('monstre', m)), ecart: Math.abs(i + 1 - taille) }));
  return listes.filter(x => x.l.length).sort((a, b) => a.ecart - b.ecart)[0]?.l ?? [];
}
const enVisite = (compte: Compte): { d: DonjonDef; en: EtatDonjonEnCours } | null => {
  const en = compte.monde.donjonEnCours, d = en ? defDonjon(en.donjon) : null;
  return en && d ? { d, en } : null;
};
function etape(d: DonjonDef, en: EtatDonjonEnCours): { type: 'salle' | 'boss' | 'fini'; salle: number } {
  const boss = d.salles.length;
  let salle = borner(entier(en.salle, 0), 0, boss + 1);
  while (salle < boss && !monstresDeSalle(d, salle, 1).length) salle++;
  return { type: salle < boss ? 'salle' : salle === boss ? 'boss' : 'fini', salle };
}
/** La visite en cours, pour l'écran : « salle 2 sur 4 ». */
export function visite(compte: Compte): { donjon: DonjonDef; type: 'salle' | 'boss' | 'fini'; salle: number; total: number; difficulte: number; dedans: boolean } | null {
  const v = enVisite(compte);
  return v && { donjon: v.d, ...etape(v.d, v.en), total: v.d.salles.length + 1, difficulte: v.en.difficulte, dedans: dansUnDonjon(compte) };
}

/** Devant la porte, là où l'on peut marcher. */
function dehors(compte: Compte, d: DonjonDef): void {
  const carte = D.existe('carte', d.porte.carte) ? d.porte.carte : carteDeDepart(), salles = [...d.salles.map(s => s.carte.id), d.sallesBoss.id];
  let seuil: Case | undefined = carte === d.porte.carte ? d.porte.case : undefined;
  try {
    const passages = monde.carte(carte).passages;
    seuil = (passages.find(p => salles.includes(p.passage.vers)) ?? passages.find(p => p.passage.moyen === 'porte'))?.acces ?? seuil;
  } catch { /* carte pas encore dessinée : la case de la fiche suffit */ }
  poser(compte, brigade(compte), carte, seuil ?? caseDArrivee(carte), 'SO');
}

// ---------------------------------------------------------------------------------------------------------------------
// Entrer, avancer, sortir
// ---------------------------------------------------------------------------------------------------------------------

/** La plus haute difficulté ouverte : 0 au début, puis un niveau du Service du soir de plus à chaque fois qu'on finit le précédent. */
export function difficulteOuverte(compte: Compte, id: string): number {
  const fini = compte.monde.donjonsFinis[id];
  return fini?.fois ? Math.min(SERVICE_DU_SOIR.max, entier(fini.meilleurDifficulte, 0) + 1) : 0;
}
/** Entre dans un donjon contre sa clé, ou reprend la visite en cours là où elle s'est arrêtée, sans clé. */
export function entrerDonjon(compte: Compte, id: string, difficulte: number): Resultat {
  const d = defDonjon(id), tous = brigade(compte), dur = entier(difficulte, -1, -1);
  if (!tous.length) return refus('Il faut d\'abord créer un artisan.');
  if (!d || !D.existe('boss', d.boss)) return refus('Ce donjon est fermé pour le moment.');
  if (dur !== difficulte || dur < 0 || dur > SERVICE_DU_SOIR.max) return refus('Cette difficulté n\'existe pas.');
  const v = enVisite(compte), reprise = v && etape(v.d, v.en).type !== 'fini' ? v : null;
  if (reprise && reprise.d !== d) return refus(`Une visite est déjà en cours : « ${reprise.d.nom} ». Finis-la ou abandonne-la d'abord.`);
  if (reprise && reprise.en.difficulte !== dur) return refus('Ta visite en cours est d\'une autre difficulté. Finis-la ou abandonne-la d\'abord.');
  if (!reprise) {
    if (dur > difficulteOuverte(compte, id)) return refus(dur === 1 ? 'Le Service du soir s\'ouvre quand on a fini le donjon une fois.' : `Il faut d'abord finir le Service du soir au niveau ${dur - 1}.`);
    const cle = defObjet(d.cle), porteur = tous.find(a => compter(a, d.cle) > 0);
    if (cle && !porteur) return refus(`Il te faut la clé de ce donjon : « ${cle.nom} ».`);
    if (porteur) consommer(porteur, d.cle, 1);
  }
  return grouper('donjon', () => {
    const en: EtatDonjonEnCours = { donjon: id, salle: reprise?.en.salle ?? 0, difficulte: dur, artisans: tous.map(a => a.id) };
    compte.monde.donjonEnCours = en;
    for (const a of tous) changement('donjon', a);
    entrerSalle(compte, d, en);
    return { ok: true };
  });
}
function entrerSalle(compte: Compte, d: DonjonDef, en: EtatDonjonEnCours): void {
  const e = etape(d, en);
  en.salle = e.salle;
  poser(compte, brigade(compte), e.type === 'salle' ? d.salles[e.salle]!.carte.id : d.sallesBoss.id);
}
/**
 * Où aller maintenant, brigade comprise : à appeler après chaque combat gagné dans un donjon (la fin du combat a déjà compté la salle).
 * L'appeler deux fois ne saute rien. « fini » : la visite est close et la brigade est devant la porte.
 */
export function salleSuivante(compte: Compte): { type: 'salle' | 'boss' | 'fini'; salle: number } {
  const v = enVisite(compte);
  if (!v) return { type: 'fini', salle: 0 };
  const e = etape(v.d, v.en);
  grouper('donjon', () => {
    changement('donjon');
    if (e.type !== 'fini') return entrerSalle(compte, v.d, v.en);
    delete compte.monde.donjonEnCours;
    dehors(compte, v.d);
  });
  return e;
}
/** S'arrête là : la visite reste ouverte, on la reprendra sans clé. */
export function sortirDonjon(compte: Compte): Resultat {
  const v = enVisite(compte);
  if (!v || !dansUnDonjon(compte)) return refus('La brigade n\'est pas dans un donjon.');
  dehors(compte, v.d);
  return { ok: true };
}
/** Abandonne la visite : la clé est perdue, rien d'autre. */
export function quitterDonjon(compte: Compte): void {
  const v = enVisite(compte);
  if (!compte.monde.donjonEnCours) return;
  grouper('donjon', () => {
    delete compte.monde.donjonEnCours;
    changement('donjon');
    if (v && dansUnDonjon(compte)) dehors(compte, v.d);
  });
}

// ---------------------------------------------------------------------------------------------------------------------
// Le combat d'une salle
// ---------------------------------------------------------------------------------------------------------------------

/** De quoi lancer le combat de la salle en cours ; il ne manque que la carte, les artisans et la graine. */
export function combatDonjon(compte: Compte): { monstres: MonstreCombat[]; options: OptionsCombat['options']; contexte: ContexteCombat } | null {
  const v = enVisite(compte), e = v && etape(v.d, v.en), tous = brigade(compte);
  if (!v || !e || e.type === 'fini' || !tous.length) return null;
  const { d, en } = v, boss = e.type === 'boss';
  const monstres = boss ? groupeBoss(D.boss(d.boss), tous.length, { difficulte: en.difficulte }) : monstresDeSalle(d, e.salle, tous.length).map((id, i) => {
    const def = D.monstre(id);
    return instancierMonstre(def, borner(d.niveau, def.niveaux[0], def.niveaux[1]), `${id}-${i + 1}`);
  });
  const ou = { donjon: { id: d.id, salle: e.salle, difficulte: en.difficulte }, ...(boss ? { boss: d.boss } : {}) };
  return {
    monstres,
    options: { minuteur: compte.options.minuteur, donjon: true, ...avecCoupDePouce(compte, ou, serviceDuSoir(en.difficulte)) },
    contexte: {
      carteId: boss ? d.sallesBoss.id : d.salles[e.salle]!.carte.id, ...ou,
      arrivage: 0, bonusCommande: Object.fromEntries(tous.map(a => [a.id, compte.options.bonusCommande]))
    }
  };
}

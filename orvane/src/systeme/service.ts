// Le Service sans fin : des étages de plus en plus durs. Entre deux étages, une recette qui aide et une contrainte qui gêne, gardées jusqu'au bout.
import { MODIFICATEURS } from '../combat/modificateurs';
import { adaptationBoss, groupeBoss, instancierMonstre } from '../combat/monstres';
import { CONST } from '../combat/constantes';
import type { MonstreCombat, OptionsCombat } from '../combat/types';
import { D } from '../donnees';
import { creerAlea } from '../noyau/alea';
import type { ContexteCombat, EvenementJeu, Resultat } from '../types/api';
import type { Alea } from '../types/commun';
import type { DonjonDef, MonstreDef } from '../types/contenu';
import type { Artisan, Compte } from '../types/etat';
import { caracteristiques } from './caracteristiques';
import { artisanActif, brigade, niveauDEpreuve } from './compte';
import { SERVICE_SANS_FIN } from './constantes';
import type { PassageService, ServiceEtendu } from './etendu';
import { borner, entier, refus } from './outils';
import { changement, grouper } from './signaux';
import { dansUnDonjon } from './voyage';

type Genre = 'recette' | 'contrainte';
/** Une recette ou une contrainte ; `fois` : combien de fois elle est déjà en place. */
export interface Regle { id: string; nom: string; texte: string; fois: number }
export interface VueService {
  meilleurEtage: number;
  /** Étage à jouer ; null : aucun service en cours. */
  etage: number | null;
  recettes: Regle[];
  contraintes: Regle[];
  /** À choisir avant l'étage : une recette et une contrainte. */
  choix: { recettes: Regle[]; contraintes: Regle[] } | null;
  palmares: PassageService[];
}

const service = (compte: Compte): ServiceEtendu => compte.monde.serviceSansFin;
/** Le hasard d'un étage ne change pas si on rouvre le jeu : il dépend du service commencé et de l'étage. */
const aleaDe = (compte: Compte, sujet: string): Alea =>
  creerAlea(`${compte.creeLe}/service/${entier(compte.compteurs['services-commences'], 0)}/${service(compte).enCours?.etage ?? 0}/${sujet}`);

const regle = (id: string, prises: readonly string[]): Regle => ({ id, nom: MODIFICATEURS[id]!.nom, texte: MODIFICATEURS[id]!.texte, fois: prises.filter(x => x === id).length });
const resume = (prises: readonly string[]): Regle[] => [...new Set(prises)].filter(id => MODIFICATEURS[id]).map(id => regle(id, prises));
function proposer(compte: Compte, genre: Genre, prises: readonly string[]): Regle[] {
  const { auPlus, propositions } = SERVICE_SANS_FIN;
  const libres = Object.keys(MODIFICATEURS).map(id => regle(id, prises)).filter(r => MODIFICATEURS[r.id]!.genre === genre && r.fois < (auPlus[r.id] ?? Infinity));
  return aleaDe(compte, genre).melange(libres).slice(0, propositions);
}
function choixDuService(compte: Compte): VueService['choix'] {
  const en = service(compte).enCours;
  if (!en || en.recettes.length >= en.etage - 1) return null;
  return { recettes: proposer(compte, 'recette', en.recettes), contraintes: proposer(compte, 'contrainte', en.contraintes) };
}

/** Tout ce que montre le panneau du Service sans fin. */
export function serviceSansFin(compte: Compte): VueService {
  const s = service(compte), en = s.enCours;
  return {
    meilleurEtage: s.meilleurEtage, etage: en?.etage ?? null, recettes: resume(en?.recettes ?? []), contraintes: resume(en?.contraintes ?? []), choix: choixDuService(compte),
    palmares: [...(s.palmares ?? [])]
  };
}

// ---------------------------------------------------------------------------------------------------------------------
// Commencer, choisir, arrêter
// ---------------------------------------------------------------------------------------------------------------------

export function commencerService(compte: Compte): Resultat {
  const s = service(compte);
  if (!brigade(compte).length) return refus('Il faut d\'abord créer un artisan.');
  if (s.enCours) return refus(`Un service est déjà en cours, à l'étage ${s.enCours.etage}. Reprends-le ou arrête-le d'abord.`);
  if (dansUnDonjon(compte)) return refus('Sors d\'abord du donjon.');
  compte.compteurs['services-commences'] = entier(compte.compteurs['services-commences'], 0) + 1;
  s.enCours = { etage: 1, recettes: [], contraintes: [] };
  changement('service');
  return { ok: true };
}
export function choisirService(compte: Compte, recette: string, contrainte: string): Resultat {
  const choix = choixDuService(compte), en = service(compte).enCours;
  if (!choix || !en) return refus('Il n\'y a rien à choisir pour le moment.');
  if (!choix.recettes.some(r => r.id === recette) || !choix.contraintes.some(r => r.id === contrainte)) return refus('Choisis une recette et une contrainte parmi celles qu\'on te propose.');
  en.recettes.push(recette);
  en.contraintes.push(contrainte);
  changement('service');
  return { ok: true };
}
/** S'arrête là : les étages faits comptent. */
export function arreterService(compte: Compte): Resultat {
  if (!service(compte).enCours) return refus('Aucun service n\'est en cours.');
  cloturer(compte);
  return { ok: true };
}
const equipe = (compte: Compte): PassageService['artisans'] => brigade(compte).map(({ nom, classe, niveau }) => ({ nom, classe, niveau }));
function cloturer(compte: Compte): void {
  const s = service(compte), faits = (s.enCours?.etage ?? 1) - 1, artisans = s.enCours?.equipe ?? equipe(compte);
  delete s.enCours;
  if (faits > 0) {
    const passage = { etage: faits, temps: compte.monde.temps, artisans };
    s.palmares = [...(s.palmares ?? []), passage].sort((a, b) => b.etage - a.etage || a.temps - b.temps).slice(0, SERVICE_SANS_FIN.palmares);
  }
  changement('service');
}

// ---------------------------------------------------------------------------------------------------------------------
// Un étage
// ---------------------------------------------------------------------------------------------------------------------

/** Une salle de donjon de ce pays, sinon d'un autre, sinon la carte où l'on est. */
function salleDe(compte: Compte, zone: string | null, alea: Alea): string {
  const salles = (l: DonjonDef[]) => l.flatMap(d => d.salles.map(s => s.carte.id)), tous = D.tout.donjons;
  return alea.choix(salles(tous.filter(d => d.zone === zone))) ?? alea.choix(salles(tous)) ?? artisanActif(compte).position.carte;
}
/** Des clients d'un seul pays, trois sortes au plus, que la brigade a l'âge de rencontrer. */
function clients(niveau: number, nombre: number, alea: Alea): { zone: string | null; monstres: MonstreCombat[] } {
  const tous = D.tout.monstres.filter(m => !m.rare && m.role !== 'boss'), proches = tous.filter(m => m.niveaux[0] <= niveau), parmi = proches.length ? proches : tous;
  const zone = alea.choix([...new Set(parmi.map(m => m.zone))]) ?? null, sortes = alea.melange<MonstreDef>(parmi.filter(m => m.zone === zone)).slice(0, 3);
  return { zone, monstres: sortes.length ? Array.from({ length: nombre }, (_, i) => { const def = sortes[i % sortes.length]!; return instancierMonstre(def, niveau, `${def.id}-${i + 1}`); }) : [] };
}
function bossEtGardes(d: DonjonDef, niveau: number, taille: number): MonstreCombat[] {
  const adaptation = adaptationBoss(taille);
  return groupeBoss(D.boss(d.boss), taille).map((m, i) => instancierMonstre(m.def, niveau, m.uid, i ? {} : adaptation));
}

/** De quoi lancer le combat de l'étage ; il ne manque que la carte, les artisans et la graine. Null s'il reste un choix à faire. */
export function combatService(compte: Compte): { monstres: MonstreCombat[]; options: OptionsCombat['options']; contexte: ContexteCombat } | null {
  const en = service(compte).enCours, tous = brigade(compte), S = SERVICE_SANS_FIN;
  if (!en || !tous.length || choixDuService(compte)) return null;
  const alea = aleaDe(compte, 'clients'), niveau = niveauDEpreuve(tous), plus = en.etage - 1;
  const connus = D.tout.donjons.filter(d => compte.monde.donjonsFinis[d.id]?.fois && D.existe('boss', d.boss)), d = en.etage % S.boss ? undefined : alea.choix(connus);
  const table = d ? { zone: d.zone, monstres: bossEtGardes(d, niveau, tous.length) } : clients(niveau, borner(Math.round(tous.length * (1 + S.nombre * plus)), 1, CONST.MONSTRES_MAX), alea);
  if (!table.monstres.length) return null;
  // Le classement garde qui a joué, même si la brigade change avant qu'on s'arrête
  en.equipe = equipe(compte);
  return {
    monstres: table.monstres,
    options: {
      minuteur: compte.options.minuteur, donjon: true, modificateurs: [...en.recettes, ...en.contraintes], echelleVictuailles: 1 + S.victuailles * plus, echelleDegats: 1 + S.degats * plus
    },
    contexte: {
      carteId: d ? d.sallesBoss.id : salleDe(compte, table.zone, alea), ...(d ? { boss: d.boss } : {}), special: 'service-sans-fin', arrivage: 0,
      bonusCommande: Object.fromEntries(tous.map(a => [a.id, compte.options.bonusCommande]))
    }
  };
}

/** Ce que rapporte l'étage en cours, par rapport à un combat ordinaire. */
export const gainsDuService = (compte: Compte): number => Math.min(SERVICE_SANS_FIN.gainsMax, 1 + SERVICE_SANS_FIN.gains * ((service(compte).enCours?.etage ?? 1) - 1));

/** Fin d'un étage. Gagné : on souffle un peu et on monte. Perdu : le service s'arrête là. */
export function etageFini(compte: Compte, victoire: boolean, artisans: readonly Artisan[], dire: (e: EvenementJeu) => void): void {
  const s = service(compte), en = s.enCours;
  if (!en) return;
  if (!victoire) { cloturer(compte); return; }
  grouper('service', () => {
    s.meilleurEtage = Math.max(s.meilleurEtage, en.etage);
    en.etage++;
    for (const a of artisans) {
      const max = caracteristiques(a).victuaillesMax;
      a.victuailles = borner(a.victuailles + Math.round(max * SERVICE_SANS_FIN.repos), 1, max);
      changement('service', a);
    }
    dire({ type: 'compteur', compteur: 'service-etages', n: 1 });
    // Ce compteur-là garde le meilleur étage : les succès le lisent.
    dire({ type: 'compteur', compteur: 'service-etage', n: Math.max(0, s.meilleurEtage - entier(compte.compteurs['service-etage'], 0)) });
  });
}

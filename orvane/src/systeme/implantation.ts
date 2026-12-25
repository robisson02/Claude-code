// L'Implantation, l'événement de Grand-Étal : le Moineau-Prix bâtit son nid en haut du beffroi, brindille par brindille.
//
// Tout commence quand il a été battu une fois, à la fin du chapitre : avant, c'est l'histoire qui mène. Son nouveau nid gagne des brindilles à
// chaque jour de jeu, et faire vivre le marché en retire : fabriquer, vendre, acheter, livrer la Commande du jour, chaque geste une fois par
// jour. Le nid fini, un étal de la ville baisse ses volets (un seul, jamais le dernier, et un autre chaque semaine de jeu) et son marchand
// envoie défier le Moineau-Prix, au niveau de l'artisan qui mène. Vaincu, il s'envole : le nid est vide, l'étal rouvre.
// Le temps n'avance que quand on joue : une longue absence ne coûte rien.
import { groupeBoss } from '../combat/monstres';
import type { MonstreCombat, OptionsCombat } from '../combat/types';
import { D, contenuCourant } from '../donnees';
import { horloge } from '../noyau/horloge';
import { pluriel } from '../noyau/textes';
import type { ContexteCombat, EvenementJeu } from '../types/api';
import type { NoeudDialogue } from '../types/contenu';
import type { Artisan, Compte } from '../types/etat';
import { ajouterDuJour, duJour } from './commerce';
import { brigade } from './compte';
import { evaluer, zoneDeCarte } from './conditions';
import { IMPLANTATION } from './constantes';
import { avecCoupDePouce } from './coup-de-pouce';
import type { Nid } from './etendu';
import { entier } from './outils';
import { annoncer, changement } from './signaux';

const MOINEAU = 'moineau-prix', VILLE = 'grand-etal', SEMAINE = 7;

type Geste = keyof typeof IMPLANTATION.gestes;
/** Ce qui fait vivre le marché, et à quoi on le reconnaît. */
const GESTES: Record<Geste, { nom: string; vu: (e: EvenementJeu) => boolean }> = {
  fabriquer: { nom: 'Fabriquer un objet', vu: e => e.type === 'fabrication' },
  vendre: { nom: 'Vendre un objet', vu: e => e.type === 'vente' },
  acheter: { nom: 'Acheter un objet', vu: e => e.type === 'compteur' && e.compteur === 'achats' },
  livrer: { nom: 'Livrer la Commande du jour', vu: e => e.type === 'compteur' && e.compteur === 'commandes-du-jour' }
};
const TOUS = Object.keys(GESTES) as Geste[];
const cle = (g: Geste): string => `marche:${g}`;

/** Un étal de la ville et le marchand qui le tient. */
export interface Etal { pnj: string; boutique: string; nom: string }
export interface VueImplantation {
  /** Brindilles posées, et ce qu'il en faut pour finir le nid. */
  nid: number;
  plein: number;
  /** Le nid est fini : le Moineau-Prix se laisse défier. */
  fini: boolean;
  /** `fait` : ce geste a déjà compté aujourd'hui (jour de jeu). */
  gestes: { id: Geste; nom: string; brindilles: number; fait: boolean }[];
  /** L'étal aux volets baissés. */
  ferme: Etal | null;
  /** Où en est le nid et quoi faire, en deux phrases. */
  texte: string;
}

// ---------------------------------------------------------------------------------------------------------------------
// Le nid
// ---------------------------------------------------------------------------------------------------------------------

const aujourdHui = (compte: Compte): number => horloge.jour(compte.monde.temps);
const semaineDe = (jour: number): number => Math.ceil(jour / SEMAINE);
/** Le nid en cours, ou null si l'événement n'a pas commencé. Ce qui manque ou ne se lit pas repart d'un nid vide. */
function lire(compte: Compte): Nid | null {
  if (!compte.compteurs[`boss:${MOINEAU}`] || !D.existe('boss', MOINEAU)) return null;
  const m: Partial<Nid> = compte.monde.moineau ?? {}, jour = aujourdHui(compte);
  return { progression: entier(m.progression, 0, 0, IMPLANTATION.plein), semaine: entier(m.semaine, semaineDe(jour), 1), jour: entier(m.jour, jour, 1, jour) };
}
function ecrire(compte: Compte, nid: Nid): void {
  compte.monde.moineau = nid;
  changement('implantation');
}
const estFini = (nid: Nid): boolean => nid.progression >= IMPLANTATION.plein;

/** Les étals de la ville, un par boutique, toujours dans le même ordre. */
function etals(compte: Compte): Etal[] {
  const { boutiques, pnj } = contenuCourant(), chef = brigade(compte)[0], vus = new Map<string, Etal>();
  for (const p of [...pnj.values()].sort((a, b) => a.id.localeCompare(b.id))) {
    const la = p.boutique && zoneDeCarte(p.carte) === VILLE && (!p.condition || (chef && evaluer(p.condition, compte, chef))), b = la ? boutiques.get(p.boutique!) : undefined;
    if (b && !vus.has(b.id)) vus.set(b.id, { pnj: p.id, boutique: b.id, nom: b.nom });
  }
  return [...vus.values()];
}
/** Celui que le nid fini gêne cette semaine. */
function etalGene(compte: Compte): Etal | null {
  const nid = lire(compte);
  if (!nid || !estFini(nid)) return null;
  const l = etals(compte);
  return l[nid.semaine % l.length] ?? null;
}
/** Il ne ferme que s'il en reste un autre. */
const etalFerme = (compte: Compte): Etal | null => { const e = etalGene(compte); return e && etals(compte).length > 1 ? e : null; };

/** Le temps passe : des brindilles à chaque jour de jeu, puis, le nid fini, un autre étal chaque semaine. */
export function batirLeNid(compte: Compte): void {
  const nid = lire(compte), jour = aujourdHui(compte), { plein, parJour } = IMPLANTATION;
  if (!nid || (compte.monde.moineau as Partial<Nid> | undefined)?.jour === jour) return;
  const avant = nid.progression, ferme = etalFerme(compte), progression = Math.min(plein, avant + parJour * (jour - nid.jour));
  ecrire(compte, { progression, semaine: semaineDe(jour), jour });
  const apres = etalFerme(compte);
  if (avant < plein && progression >= plein) annoncer(`Le Moineau-Prix a fini son nid, en haut du beffroi de Grand-Étal.${apres ? ` « ${apres.nom} » baisse ses volets : son marchand attend de l'aide.` : ' Les marchands attendent de l\'aide.'}`);
  else if (avant < plein / 2 && progression >= plein / 2) annoncer('Le Moineau-Prix a bâti la moitié de son nid. Fabrique, vends, achète, livre la Commande du jour : chaque geste le retarde.');
  else if (ferme && apres && ferme.boutique !== apres.boutique) annoncer(`Le Moineau-Prix change de serrure : « ${ferme.nom} » rouvre, « ${apres.nom} » baisse ses volets.`);
}
/** Ce qui vient d'arriver : un geste qui fait vivre le marché, ou le Moineau-Prix battu. */
export function suivreLeNid(compte: Compte, e: EvenementJeu): void {
  if (e.type === 'boss-vaincu' && e.boss === MOINEAU) { envoler(compte); return; }
  const geste = TOUS.find(g => GESTES[g].vu(e)), nid = geste ? lire(compte) : null;
  if (!geste || !nid || duJour(compte, cle(geste))) return;
  ajouterDuJour(compte, cle(geste), 1);
  // Un nid fini ne se défait plus de loin : il faut aller parler à l'oiseau.
  if (!estFini(nid)) ecrire(compte, { ...nid, progression: Math.max(0, nid.progression - IMPLANTATION.gestes[geste]) });
}
function envoler(compte: Compte): void {
  const ferme = etalFerme(compte), jour = aujourdHui(compte);
  ecrire(compte, { progression: 0, semaine: semaineDe(jour), jour });
  annoncer(`Le Moineau-Prix s'envole, une brindille au bec.${ferme ? ` « ${ferme.nom} » relève ses volets !` : ' Il rebâtira, petit à petit : plus le marché vit, plus il tarde.'}`, 'succes');
}

// ---------------------------------------------------------------------------------------------------------------------
// Ce qu'on en voit
// ---------------------------------------------------------------------------------------------------------------------

/** Pourquoi cet étal ne vend rien en ce moment, ou null. Une boutique commune reste ouverte dans les autres pays. */
export function voletsBaisses(compte: Compte, artisan: Artisan, boutique: string): string | null {
  return etalFerme(compte)?.boutique === boutique && zoneDeCarte(artisan.position.carte) === VILLE
    ? 'Volets baissés : le Moineau-Prix a bouché la serrure. Le marchand rachète toujours, par la petite porte.' : null;
}

/** Tout ce que l'écran peut montrer de l'événement ; null tant qu'il n'a pas commencé. */
export function implantation(compte: Compte): VueImplantation | null {
  const nid = lire(compte);
  if (!nid) return null;
  const gestes = TOUS.map(id => ({ id, nom: GESTES[id].nom, brindilles: IMPLANTATION.gestes[id], fait: duJour(compte, cle(id)) > 0 })), ferme = etalFerme(compte), fini = estFini(nid);
  const texte = fini ? `Le nid est fini.${ferme ? ` « ${ferme.nom} » a les volets baissés : c'est là-bas qu'on attend de l'aide.` : ' Il est temps d\'aller parler au Moineau-Prix.'}`
    : `${pluriel(nid.progression, 'brindille')} sur ${IMPLANTATION.plein}. ${gestes.every(g => g.fait) ? 'Tu as tout fait aujourd\'hui : le marché respire !' : 'Fabrique, vends, achète, livre la Commande du jour : chaque geste en retire, une fois par jour.'}`;
  return { nid: nid.progression, plein: IMPLANTATION.plein, fini, gestes, ferme, texte };
}

/** Vrai pour le marchand qui attend qu'on aille parler au Moineau-Prix. */
export const attendDeLAide = (compte: Compte, pnj: string): boolean => etalGene(compte)?.pnj === pnj;
/** Ce que les marchands de la ville racontent du nid. Celui qui attend de l'aide propose le combat. `retour` : là où la conversation reprend. */
export function nouvellesDuNid(compte: Compte, pnj: string, retour: string): NoeudDialogue | null {
  const vue = implantation(compte);
  if (!vue || !etals(compte).some(e => e.pnj === pnj)) return null;
  const id = 'implantation', plusTard = { vers: retour };
  if (!attendDeLAide(compte, pnj)) return { id, texte: vue.texte, reponses: [{ texte: 'Je vois.', ...plusTard }] };
  return {
    id, texte: 'Il a fini son nid, en haut du beffroi ! Et j\'ai trouvé une brindille dans ma serrure, avec une étiquette au bout. Tu veux bien aller lui parler ?',
    reponses: [{ texte: 'J\'y monte !', actions: [{ type: 'combat', groupe: [MOINEAU] }, { type: 'fin' }] }, { texte: 'Plus tard.', ...plusTard }]
  };
}

/** Le chapitre de Grand-Étal d'un autre artisan du compte passe aussi par lui : pour cette étape-là, il est toujours là. */
const attenduParLHistoire = (a: Artisan): boolean => Object.entries(a.quetes).some(([id, e]) => e.etat === 'encours' && D.existe('quete', id)
  && !!D.quete(id).etapes.find(x => x.id === e.etape)?.objectifs.some((o, i) => o.type === 'vaincre-boss' && o.boss === MOINEAU && !e.compteurs[i]));
/**
 * De quoi lancer le combat contre le Moineau-Prix, à la taille de la brigade et au niveau de l'artisan qui mène : celui du chapitre, puis un à
 * chaque nid fini (null entre les deux, sauf si un artisan de la brigade en est à cette étape du chapitre). Il ne manque que la carte, les artisans et la graine.
 */
export function combatImplantation(compte: Compte): { monstres: MonstreCombat[]; options: OptionsCombat['options']; contexte: ContexteCombat } | null {
  const tous = brigade(compte), chef = tous[0], nid = lire(compte);
  if (!chef || !D.existe('boss', MOINEAU) || (nid && !estFini(nid) && !tous.some(attenduParLHistoire))) return null;
  return {
    monstres: groupeBoss(D.boss(MOINEAU), tous.length, { niveau: chef.niveau }),
    options: { minuteur: compte.options.minuteur, ...avecCoupDePouce(compte, { boss: MOINEAU }) },
    contexte: { carteId: chef.position.carte, boss: MOINEAU, arrivage: 0, bonusCommande: Object.fromEntries(tous.map(a => [a.id, compte.options.bonusCommande])) }
  };
}

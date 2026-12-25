// Les quêtes : ce qu'on propose, ce qui avance avec les événements, ce qu'on rend.
import { D, contenuCourant } from '../donnees';
import { horloge } from '../noyau/horloge';
import { aQui, dansLaPhrase } from '../noyau/textes';
import type { EvenementJeu, Resultat } from '../types/api';
import type { MoyenVoyage, ObjectifDef, QueteDef, SortDef } from '../types/contenu';
import type { Artisan, Compte, EtatQuete, InstanceObjet } from '../types/etat';
import { panopliesPortees, pieces } from './caracteristiques';
import { COMMANDES } from '../combat/constantes';
import { evaluer, expliquer, nomZone } from './conditions';
import { AVANCE_QUETE } from './constantes';
import { enfilerSiLibre } from './equipement';
import { recevoir, signalerPour } from './evenements';
import { attendDeLAide } from './implantation';
import { nomMetier } from './metiers';
import { bleRecu, gagnerXp, xpRecue } from './niveaux';
import { compter, consommer, creerObjets, objet } from './objets';
import { compteDe, entier, graineNeuve, refus } from './outils';
import { laisserLeRepere, repere } from './repere';
import { annoncer, changement, emettre, grouper, queteChangee } from './signaux';
import { classeDeQuete } from './sorts';

type Etape = QueteDef['etapes'][number];
type Rapporter = Extract<ObjectifDef, { type: 'rapporter' }>;

export const defQuete = (id: string): QueteDef | null => (D.existe('quete', id) ? D.quete(id) : null);
export const nomPnj = (id: string): string => (D.existe('pnj', id) ? D.pnj(id).nom : 'quelqu\'un');
const ORDRE: readonly QueteDef['type'][] = ['didacticiel', 'principale', 'classe', 'metier', 'secondaire', 'jour'];
export const parImportance = (a: QueteDef, b: QueteDef): number => ORDRE.indexOf(a.type) - ORDRE.indexOf(b.type) || a.niveau - b.niveau || a.id.localeCompare(b.id);

/** Une quête en cours dont la fiche et l'étape existent toujours ; sinon null (contenu retiré du jeu). */
export function enCours(artisan: Artisan, id: string): { q: QueteDef; e: EtatQuete; etape: Etape; derniere: boolean } | null {
  const e = artisan.quetes[id], q = e?.etat === 'encours' ? defQuete(id) : null, i = q ? q.etapes.findIndex(x => x.id === e!.etape) : -1;
  return i < 0 ? null : { q: q!, e: e!, etape: q!.etapes[i]!, derniere: i === q!.etapes.length - 1 };
}
/** Quêtes en cours, la quête suivie en premier. */
export const quetesEnCours = (artisan: Artisan): QueteDef[] => Object.keys(artisan.quetes).flatMap(id => enCours(artisan, id)?.q ?? [])
  .sort((a, b) => Number(b.id === artisan.queteSuivie) - Number(a.id === artisan.queteSuivie) || parImportance(a, b));

// ---------------------------------------------------------------------------------------------------------------------
// Proposer, accepter
// ---------------------------------------------------------------------------------------------------------------------

/** Pourquoi l'artisan ne peut pas prendre cette quête maintenant, ou null. */
export function empechementQuete(compte: Compte, artisan: Artisan, q: QueteDef): string | null {
  const e = artisan.quetes[q.id], niveau = q.type === 'classe' ? q.niveau : Math.max(1, q.niveau - AVANCE_QUETE);
  if (e?.etat === 'encours') return 'Tu fais déjà cette quête.';
  if (e && q.type !== 'jour') return 'Tu as déjà fait cette quête.';
  if (e && (e.fin ?? 0) >= horloge.jour(compte.monde.temps)) return 'Cette quête est faite pour aujourd\'hui. Reviens demain.';
  if (!q.etapes.length) return 'Cette quête n\'est pas encore prête.';
  if (artisan.niveau < niveau) return `Cette quête commence au niveau ${niveau}.`;
  const manque = q.prealables.find(c => !evaluer(c, compte, artisan));
  return manque ? expliquer(manque, compte, artisan) : null;
}
/** Toutes les quêtes qui peuvent être les siennes un jour : celles des autres métiers n'en sont pas. */
export const quetesPour = (artisan: Artisan): QueteDef[] => D.tout.quetes.filter(q => (classeDeQuete(q) ?? artisan.classe) === artisan.classe);
export const quetesProposees = (compte: Compte, artisan: Artisan, pnj?: string): QueteDef[] =>
  D.tout.quetes.filter(q => (!pnj || q.donneur === pnj) && !empechementQuete(compte, artisan, q)).sort(parImportance);

export function accepterQuete(compte: Compte, artisan: Artisan, id: string): Resultat {
  const q = defQuete(id);
  if (!q) return refus('Cette quête n\'existe plus.');
  const non = empechementQuete(compte, artisan, q);
  if (non) return refus(non);
  return grouper('quete', () => {
    const e: EtatQuete = (artisan.quetes[id] = { etat: 'encours', etape: '', compteurs: [] });
    artisan.queteSuivie ??= id;
    changement('quete', artisan);
    queteChangee(id);
    emettre('quete:pas', { quete: id, pas: 'prise' });
    commencerEtape(compte, artisan, q, e, q.etapes[0]!);
    return { ok: true };
  });
}
export function abandonnerQuete(artisan: Artisan, id: string): Resultat {
  const type = defQuete(id)?.type;
  if (artisan.quetes[id]?.etat !== 'encours') return refus('Cette quête n\'est pas en cours.');
  if (type === 'principale' || type === 'didacticiel') return refus('L\'histoire principale ne s\'abandonne pas : elle t\'attendra.');
  delete artisan.quetes[id];
  if (artisan.queteSuivie === id) suivreSuivante(artisan);
  queteChangee(id);
  changement('quete', artisan);
  return { ok: true };
}
/** Ce que demande encore l'étape en cours : aller au bout d'une piste, ou ramener un monstre mis à prix. */
const demande = (artisan: Artisan, id: string, quoi: 'chasse' | 'prime'): boolean =>
  !!progression(artisan, id)?.objectifs.some(({ def, fait, total }) => fait < total && (quoi === 'chasse' ? def.type === 'chasse' : def.type === 'ville' && def.geste === 'prime'));
/** La quête que montre la boussole : celle que l'on suit, si rien d'autre ne passe devant (un repère, une piste, une affiche). */
export function queteMontree(compte: Compte, artisan: Artisan): string | null {
  const id = artisan.queteSuivie, { chasse, primes } = compte.monde;
  return id && !repere(compte) && (!chasse?.suivie || demande(artisan, id, 'chasse')) && (!primes?.suivi || demande(artisan, id, 'prime')) ? id : null;
}
/** Choisit la quête affichée sur la carte ; null pour n'en suivre aucune. */
export function suivreQuete(artisan: Artisan, id: string | null): Resultat {
  if (id && !enCours(artisan, id)) return refus('Cette quête n\'est pas en cours.');
  if (id) artisan.queteSuivie = id; else delete artisan.queteSuivie;
  // La boussole revient à la quête, et la piste de la chasse attendra ; sauf si c'est elle que la quête demande
  const compte = id ? compteDe(artisan) : null;
  if (id && compte) {
    const { chasse, primes } = compte.monde;
    if (chasse) chasse.suivie = demande(artisan, id, 'chasse');
    if (primes && !demande(artisan, id, 'prime')) delete primes.suivi;
    laisserLeRepere(compte);
  }
  changement('quete-suivie', artisan);
  return { ok: true };
}
function suivreSuivante(artisan: Artisan): void {
  delete artisan.queteSuivie;
  const suite = quetesEnCours(artisan)[0];
  if (suite) artisan.queteSuivie = suite.id;
}

// ---------------------------------------------------------------------------------------------------------------------
// Objectifs
// ---------------------------------------------------------------------------------------------------------------------

export const totalObjectif = (o: ObjectifDef): number => (o.type === 'niveau' ? o.niveau : 'n' in o ? o.n : 1);
const destinataire = (q: QueteDef, o: Rapporter): string => o.a ?? q.donneur;

function porteCequiFaut(artisan: Artisan, o: Extract<ObjectifDef, { type: 'equiper' }>): boolean {
  if (o.panoplie) return panopliesPortees(artisan.equipement).some(p => p.def.id === o.panoplie && p.portees >= p.def.pieces.length);
  return pieces(artisan.equipement).some(([, x]) => !o.objet || x.ref === o.objet);
}
/** Ce qui se lit sur l'artisan compte même si c'était fait avant l'étape ; le reste part de zéro. */
function dejaFait(artisan: Artisan, o: ObjectifDef): number {
  if (o.type === 'niveau') return Math.min(o.niveau, artisan.niveau);
  if (o.type === 'equiper') return Number(porteCequiFaut(artisan, o));
  return Number(o.type === 'visiter' && artisan.position.carte === o.carte);
}
const familleDe = (monstre: string): string | null => (D.existe('monstre', monstre) ? D.monstre(monstre).famille : null);
/** Repère d'une étape, pour la laisser de côté tant que la conversation qui la raconte n'est pas allée au bout. */
export const repereEtape = (quete: string, etape: string): string => `${quete}/${etape}`;
/** Les gestes de la ville qui se lisent sur un compteur du compte. */
const COMPTEURS_VILLE = { acheter: 'achats', livrer: 'commandes-du-jour', concours: 'concours-matchs', prime: 'primes' } as const;
/** De combien cet événement fait avancer cet objectif. */
function apport(q: QueteDef, artisan: Artisan, o: ObjectifDef, e: EvenementJeu): number {
  switch (o.type) {
    case 'tuer': return e.type === 'monstre-vaincu' && (o.monstre ? e.monstre === o.monstre : !o.famille || familleDe(e.monstre) === o.famille) ? e.n : 0;
    case 'vaincre-groupe': return Number(e.type === 'groupe-vaincu' && (!q.zone || e.zone === q.zone));
    case 'vaincre-boss': return Number(e.type === 'boss-vaincu' && e.boss === o.boss);
    case 'donjon': return Number(e.type === 'donjon-fini' && e.donjon === o.donjon);
    case 'parler': return Number(e.type === 'pnj-parle' && e.pnj === o.pnj && !e.differees?.includes(repereEtape(q.id, artisan.quetes[q.id]?.etape ?? '')));
    case 'visiter': return Number(e.type === 'carte-visitee' && e.carte === o.carte);
    case 'recolter': return e.type === 'recolte' && (!o.ressource || e.ressource === o.ressource) && (!o.metier || e.metier === o.metier) ? e.n : 0;
    case 'fabriquer': return e.type === 'fabrication' && (!o.objet || e.objet === o.objet) && (!o.metier || e.metier === o.metier) ? e.n : 0;
    case 'voyager': return Number(e.type === 'voyage' && e.moyen === o.moyen);
    case 'equiper': return Number(e.type === 'equipement' && porteCequiFaut(artisan, o));
    case 'commande': return Number(e.type === 'commande-reussie' && (!o.commande || e.commande === o.commande));
    case 'ville': return o.geste === 'vendre' ? Number(e.type === 'vente') : e.type === 'compteur' && e.compteur === COMPTEURS_VILLE[o.geste] ? e.n : 0;
    case 'duel': return Number(e.type === 'duel-gagne' && e.pnj === o.pnj);
    case 'geste': return e.type === 'geste' && e.classe === artisan.classe ? e.n : 0;
    case 'chasse': return e.type === 'compteur' && e.compteur === 'chasses' ? e.n : 0;
    // Se remet en main propre (remettre), ou se lit sur l'artisan (dejaFait).
    case 'rapporter': case 'niveau': return 0;
  }
}

function commencerEtape(compte: Compte, artisan: Artisan, q: QueteDef, e: EtatQuete, etape: Etape): void {
  e.etape = etape.id;
  e.compteurs = etape.objectifs.map(o => dejaFait(artisan, o));
  poursuivre(compte, artisan, q, e);
}
/** Étape finie : la suivante commence seule. La dernière se rend à quelqu'un, ou s'achève seule si personne ne l'attend. */
function poursuivre(compte: Compte, artisan: Artisan, q: QueteDef, e: EtatQuete): void {
  const i = q.etapes.findIndex(x => x.id === e.etape);
  if (i < 0 || !q.etapes[i]!.objectifs.every((o, k) => (e.compteurs[k] ?? 0) >= totalObjectif(o))) return;
  const suite = q.etapes[i + 1];
  emettre('quete:pas', { quete: q.id, pas: 'etape' });
  if (suite) commencerEtape(compte, artisan, q, e, suite);
  else if (!pnjDeFin(q).length && (q.recompenses.choix?.length ?? 0) < 2 && terminerQuete(compte, artisan, q.id).ok) annoncer(`Quête terminée : « ${q.nom} »`, 'quete');
}
/** Fait avancer les quêtes d'un artisan ; renvoie celles qui ont bougé. */
export function avancerQuetes(compte: Compte, artisan: Artisan, evenement: EvenementJeu): string[] {
  const changees: string[] = [];
  for (const id of Object.keys(artisan.quetes)) {
    const x = enCours(artisan, id);
    if (!x) continue;
    let bouge = false;
    x.etape.objectifs.forEach((o, i) => {
      const avant = x.e.compteurs[i] ?? 0, total = totalObjectif(o);
      if (avant >= total) return;
      if (o.type === 'rapporter') { bouge ||= evenement.type === 'objet-obtenu' && evenement.objet === o.objet; return; }
      const apres = Math.min(total, o.type === 'niveau' ? Math.max(avant, artisan.niveau) : avant + entier(apport(x.q, artisan, o, evenement), 0));
      if (apres > avant) { x.e.compteurs[i] = apres; bouge = true; }
    });
    if (!bouge) continue;
    changees.push(id);
    poursuivre(compte, artisan, x.q, x.e);
  }
  return changees;
}
/** Après un changement du contenu, une étape peut être déjà remplie sans que rien ne vienne la faire avancer : on la fait avancer. */
export function relancerQuetes(compte: Compte, artisan: Artisan): void {
  for (const id of Object.keys(artisan.quetes)) { const x = enCours(artisan, id); if (x) poursuivre(compte, artisan, x.q, x.e); }
}
/** On parle à ce PNJ : il prend ce qu'on lui rapporte, si tout y est. Renvoie ce qu'il a pris. `differees` : les étapes qui attendent la fin de l'échange. */
export function remettre(compte: Compte, artisan: Artisan, pnj: string, differees: readonly string[] = []): { objet: string; n: number }[] {
  const pris: { objet: string; n: number }[] = [];
  for (const id of Object.keys(artisan.quetes)) {
    const x = enCours(artisan, id);
    if (!x || differees.includes(repereEtape(id, x.etape.id))) continue;
    let bouge = false;
    x.etape.objectifs.forEach((o, i) => {
      if (o.type !== 'rapporter' || destinataire(x.q, o) !== pnj || (x.e.compteurs[i] ?? 0) >= o.n || !consommer(artisan, o.objet, o.n)) return;
      x.e.compteurs[i] = o.n;
      pris.push({ objet: o.objet, n: o.n });
      bouge = true;
    });
    if (!bouge) continue;
    changement('quete', artisan);
    queteChangee(id);
    poursuivre(compte, artisan, x.q, x.e);
  }
  return pris;
}
/**
 * La conversation d'une étape est allée au bout : on a parlé, on donne ce qu'on rapportait. Renvoie ce qui a été donné, ou null si rien n'a bougé.
 * Tout ou rien : ce qui se rapporte à la même personne se donne en une fois, sinon elle aurait la moitié du lot et la conversation ne saurait plus où elle en est.
 */
export function validerEtape(compte: Compte, artisan: Artisan, id: string, etape: string, pnj: string): { objet: string; n: number }[] | null {
  const x = enCours(artisan, id), pris: { objet: string; n: number }[] = [];
  if (!x || x.etape.id !== etape) return null;
  if (!lotComplet(artisan, x, pnj)) return null;
  let bouge = false;
  x.etape.objectifs.forEach((o, i) => {
    const fait = x.e.compteurs[i] ?? 0;
    if (o.type === 'parler' && o.pnj === pnj && fait < 1) { x.e.compteurs[i] = 1; bouge = true; }
    if (o.type === 'rapporter' && destinataire(x.q, o) === pnj && fait < o.n && consommer(artisan, o.objet, o.n)) { x.e.compteurs[i] = o.n; pris.push({ objet: o.objet, n: o.n }); bouge = true; }
  });
  if (!bouge) return null;
  changement('quete', artisan);
  queteChangee(id);
  poursuivre(compte, artisan, x.q, x.e);
  return pris;
}
/** A-t-on tout ce que cette personne attend encore pour l'étape en cours ? */
function lotComplet(artisan: Artisan, x: NonNullable<ReturnType<typeof enCours>>, pnj: string): boolean {
  const besoins = new Map<string, number>();
  x.etape.objectifs.forEach((o, i) => { if (o.type === 'rapporter' && destinataire(x.q, o) === pnj && (x.e.compteurs[i] ?? 0) < o.n) besoins.set(o.objet, (besoins.get(o.objet) ?? 0) + o.n); });
  return [...besoins].every(([ref, n]) => compter(artisan, ref) >= n);
}
/** Au bout de cette conversation, la quête sera-t-elle prête à être rendue ? */
export function bientotFinie(artisan: Artisan, id: string, pnj: string): boolean {
  const p = progression(artisan, id), x = enCours(artisan, id);
  return !!p && !!x && p.derniere && lotComplet(artisan, x, pnj)
    && p.objectifs.every(o => o.fait >= o.total || (o.def.type === 'parler' && o.def.pnj === pnj) || (o.def.type === 'rapporter' && destinataire(x.q, o.def) === pnj));
}
/** Combien il manque encore d'un objet de quête à cet artisan. */
export function manquePourQuete(artisan: Artisan, quete: string, ref: string): number {
  const x = enCours(artisan, quete);
  if (!x) return 0;
  // L'objet peut servir à une étape plus loin : on le laisse tomber dès que la quête est en cours.
  const reste = x.q.etapes.slice(x.q.etapes.indexOf(x.etape));
  const besoin = reste.reduce((s, etape, k) => s + etape.objectifs.reduce((t, o, i) => t + (o.type === 'rapporter' && o.objet === ref && (k || (x.e.compteurs[i] ?? 0) < o.n) ? o.n : 0), 0), 0);
  return Math.max(0, (besoin || 1) - compter(artisan, ref));
}

const MOYENS: Record<MoyenVoyage, string> = {
  marche: 'à pied', pont: 'par un pont', 'passe-plat': 'par un passe-plat', 'monte-plats': 'par un monte-plats', toboggan: 'par un toboggan', 'four-banal': 'par les Fours banals',
  'grande-pelle': 'par la Grande Pelle', sieste: 'en faisant une sieste', barque: 'en barque', cloche: 'par la cloche à plongée', escalier: 'par un escalier',
  'tapis-roulant': 'par un tapis roulant', chariot: 'en chariot', 'retour-au-four': 'avec un Retour au four', porte: 'par une porte'
};
const nomDe = (table: 'monstre' | 'boss' | 'donjon' | 'carte' | 'panoplie', id: string): string => {
  if (!D.existe(table, id)) return '…';
  return table === 'carte' ? D.carte(id).carte.nom : D[table](id).nom;
};
/** L'objectif en quelques mots ; les nombres (fait / total) s'affichent à côté. */
export function texteObjectif(o: ObjectifDef, q: QueteDef): string {
  switch (o.type) {
    case 'tuer': return o.monstre ? `Vaincre : ${nomDe('monstre', o.monstre)}` : o.famille ? `Vaincre des monstres de la famille « ${o.famille.replace(/-/g, ' ')} »` : 'Vaincre des monstres';
    case 'vaincre-groupe': return `Vaincre des groupes de monstres${q.zone ? ` (${nomZone(q.zone)})` : ''}`;
    case 'vaincre-boss': return `Vaincre ${dansLaPhrase(nomDe('boss', o.boss))}`;
    case 'donjon': return `Finir le donjon « ${nomDe('donjon', o.donjon)} »`;
    case 'rapporter': return `Rapporter ${aQui(nomPnj(destinataire(q, o)))} : ${objet(o.objet).nom}`;
    case 'parler': return `Parler ${aQui(nomPnj(o.pnj))}`;
    case 'visiter': return `Se rendre ici : ${nomDe('carte', o.carte)}`;
    case 'recolter': return `Récolter : ${o.ressource ? D.tout.recoltes.find(r => r.id === o.ressource)?.nom ?? '…' : o.metier ? `ressources de ${nomMetier(o.metier)}` : 'des ressources'}`;
    case 'fabriquer': return `Fabriquer : ${o.objet ? objet(o.objet).nom : o.metier ? `objets de ${nomMetier(o.metier)}` : 'des objets'}`;
    case 'voyager': return `Voyager ${MOYENS[o.moyen] ?? 'autrement'}`;
    case 'equiper': return o.panoplie ? `Porter toute la panoplie « ${nomDe('panoplie', o.panoplie)} »` : `Porter : ${o.objet ? objet(o.objet).nom : 'un équipement'}`;
    case 'niveau': return `Atteindre le niveau ${o.niveau}`;
    case 'commande': return o.commande ? `Réussir la Commande « ${COMMANDES[o.commande]?.nom ?? '…'} »` : 'Réussir des Commandes';
    case 'ville': return { vendre: 'Vendre à un marchand', acheter: 'Acheter à un marchand ou au Comptoir', livrer: 'Livrer la Commande du jour', concours: 'Jouer un match du Concours des Halles', prime: 'Régler une Mise à prix' }[o.geste];
    case 'duel': return `Battre ${dansLaPhrase(nomPnj(o.pnj))} en duel`;
    case 'geste': { const classe = classeDeQuete(q); return classe ? D.classe(classe).mecanique.geste : 'Faire le geste du métier en combat'; }
    case 'chasse': return o.n > 1 ? 'Aller au bout de chasses aux Tresses d\'or' : 'Aller au bout d\'une chasse aux Tresses d\'or';
  }
}
/** Où en est une quête en cours. `complete` : tout est fait, il reste à le dire ; `derniere` : c'était la dernière étape. */
export function progression(artisan: Artisan, quete: string): {
  etape: Etape; objectifs: { def: ObjectifDef; fait: number; total: number; texte: string; aDonner?: true }[]; complete: boolean; derniere: boolean;
} | null {
  const x = enCours(artisan, quete);
  if (!x) return null;
  const objectifs = x.etape.objectifs.map((def, i) => {
    const total = totalObjectif(def), compte = x.e.compteurs[i] ?? 0;
    const fait = Math.min(total, def.type === 'rapporter' && compte < total ? compter(artisan, def.objet) : compte);
    // `aDonner` : tout est dans le sac, il ne reste qu'à le remettre
    return { def, fait, total, texte: texteObjectif(def, x.q), ...(def.type === 'rapporter' && compte < total && fait >= total ? { aDonner: true as const } : {}) };
  });
  return { etape: x.etape, objectifs, complete: objectifs.every(o => o.fait >= o.total), derniere: x.derniere };
}

// ---------------------------------------------------------------------------------------------------------------------
// Rendre
// ---------------------------------------------------------------------------------------------------------------------

/** Chez qui rendre la quête : celui qui l'a donnée, ou le dernier que la dernière étape fait rencontrer. */
export function pnjDeFin(q: QueteDef): string[] {
  const cibles = (q.etapes[q.etapes.length - 1]?.objectifs ?? []).flatMap(o => (o.type === 'parler' ? [o.pnj] : o.type === 'rapporter' ? [destinataire(q, o)] : []));
  return [...new Set([q.donneur, ...cibles.slice(-1)])].filter(p => D.existe('pnj', p));
}
/**
 * Tout est fait, il ne reste qu'à le dire. Ce qui attend encore dans le sac doit aller à qui conclut (`pnj`, sinon qui a donné la quête) :
 * conclure ailleurs ferait sauter la dernière rencontre, et ce qu'on y reçoit.
 */
export function aRendre(artisan: Artisan, id: string, pnj?: string): boolean {
  const p = progression(artisan, id), q = defQuete(id);
  return !!p && !!q && p.derniere && p.complete && p.objectifs.every(({ def, aDonner }) => !aDonner || def.type !== 'rapporter' || destinataire(q, def) === (pnj ?? q.donneur));
}
export const quetesARendre = (artisan: Artisan, pnj?: string): QueteDef[] =>
  quetesEnCours(artisan).filter(q => aRendre(artisan, q.id, pnj) && (!pnj || pnjDeFin(q).includes(pnj)));
const guides = new WeakMap<object, Map<string, string[]>>();
/** Un boss sans donjon se défie de vive voix, le Concours s'ouvre chez son organisateur : qui y mène. Les conversations ne changent qu'avec le contenu, on ne les relit donc qu'une fois. */
export function quiMeneA(quoi: `combat:${string}` | `ouvrir:${string}`): string[] {
  const c = contenuCourant();
  let tous = guides.get(c);
  if (!tous) {
    const m = (tous = new Map<string, string[]>()), noter = (cle: string, pnj: string) => { if (!m.get(cle)?.includes(pnj)) m.set(cle, [...(m.get(cle) ?? []), pnj]); };
    for (const p of D.tout.pnj) for (const n of c.dialogues.get(p.dialogue)?.noeuds ?? []) for (const r of n.reponses) for (const x of r.actions ?? []) {
      if (x.type === 'combat') x.groupe.forEach(g => noter(`combat:${g}`, p.id)); else if (x.type === 'ouvrir') noter(`ouvrir:${x.panneau}`, p.id);
    }
    guides.set(c, m);
  }
  return tous.get(quoi) ?? [];
}
/** Un sbire se cache souvent derrière une conversation, au lieu de se promener : qui, là en ce moment, propose de le combattre. */
export const quiDefie = (compte: Compte, artisan: Artisan, monstre: string): string[] =>
  !D.existe('monstre', monstre) || D.existe('boss', monstre) || D.monstre(monstre).zone ? [] : quiMeneA(`combat:${monstre}`).filter(p => D.existe('pnj', p) && evaluer(D.pnj(p).condition, compte, artisan));
/** Ce qui flotte au-dessus d'un PNJ : une quête à rendre, une étape qui passe par lui (ou l'étal que gêne le Moineau-Prix), une quête à prendre. */
export function marqueurPnj(compte: Compte, artisan: Artisan, pnj: string): 'a-rendre' | 'etape' | 'a-prendre' | null {
  if (quetesARendre(artisan, pnj).length) return 'a-rendre';
  const attendu = quetesEnCours(artisan).some(q => progression(artisan, q.id)!.objectifs.some(({ def, fait, total }) => {
    if (def.type === 'rapporter') return destinataire(q, def) === pnj && fait >= total && compter(artisan, def.objet) >= def.n;
    if (fait >= total) return false;
    if (def.type === 'parler' || def.type === 'duel') return def.pnj === pnj;
    if (def.type === 'tuer') return !!def.monstre && quiDefie(compte, artisan, def.monstre).includes(pnj);
    return (def.type === 'vaincre-boss' ? quiMeneA(`combat:${def.boss}`) : def.type === 'ville' && def.geste === 'concours' ? quiMeneA('ouvrir:concours') : def.type === 'ville' && def.geste === 'prime' && !compte.monde.primes?.avis.some(a => !a.fait) ? quiMeneA('ouvrir:primes') : def.type === 'chasse' && !compte.monde.chasse ? quiMeneA('ouvrir:chasse') : []).includes(pnj);
  }));
  return attendu || attendDeLAide(compte, pnj) ? 'etape' : quetesProposees(compte, artisan, pnj).length ? 'a-prendre' : null;
}

/** Ce qu'on nous tend va droit à sa place, si elle est vide. Quand une étape en cours demande justement de le porter, c'est au joueur de le faire. Renvoie ce qui est porté. */
export function enfilerLesCadeaux(artisan: Artisan, recus: readonly InstanceObjet[]): InstanceObjet[] {
  const demande = (o: InstanceObjet) => Object.keys(artisan.quetes).some(id => enCours(artisan, id)?.etape.objectifs.some(x => x.type === 'equiper' && (x.objet ? x.objet === o.ref : !!x.panoplie && x.panoplie === objet(o.ref).equipement?.panoplie)));
  return recus.filter(o => !demande(o) && enfilerSiLibre(artisan, o));
}

export interface Gains { xp: number; ble: number; objets: InstanceObjet[]; niveaux: number; sorts: SortDef[]; titre?: string; feve?: string; /** Parmi les objets, ceux déjà portés. */ portes?: InstanceObjet[] }
/** Donne la récompense, une seule fois. `choix` : l'objet choisi, quand la quête en propose plusieurs. */
export function terminerQuete(compte: Compte, artisan: Artisan, id: string, choix?: string): Resultat & { gains?: Gains } {
  const x = enCours(artisan, id), etat = artisan.quetes[id]?.etat;
  if (!x) return refus(etat === 'faite' ? 'Tu as déjà rendu cette quête.' : etat ? 'Cette quête n\'existe plus.' : 'Tu n\'as pas encore pris cette quête.');
  if (!aRendre(artisan, id)) return refus(`« ${x.q.nom} » n'est pas encore finie.`);
  const r = x.q.recompenses, options = r.choix ?? [], pris = options.length < 2 ? options[0] : options.find(o => o.objet === choix);
  if (options.length > 1 && !pris) return refus('Choisis d\'abord ta récompense.');
  return grouper('quete', () => {
    x.etape.objectifs.forEach((o, i) => { if (o.type === 'rapporter' && (x.e.compteurs[i] ?? 0) < o.n) consommer(artisan, o.objet, o.n); });
    // Close avant de donner quoi que ce soit : une double validation ne peut rien doubler.
    x.e.etat = 'faite';
    x.e.compteurs = x.etape.objectifs.map(totalObjectif);
    x.e.fin = horloge.jour(compte.monde.temps);
    emettre('quete:pas', { quete: id, pas: 'finie' });
    if (artisan.queteSuivie === id) suivreSuivante(artisan);
    changement('quete', artisan);
    queteChangee(id);
    const gains: Gains = { xp: xpRecue(compte, r.xp ?? 0), ble: bleRecu(compte, r.ble ?? 0), objets: [], niveaux: 0, sorts: [] };
    artisan.ble += gains.ble;
    const lots = [...(r.objets ?? []), ...(pris ? [pris] : []), ...(r.feve ? [{ objet: r.feve, n: 1 }] : [])];
    gains.objets = recevoir(compte, artisan, lots.flatMap(l => creerObjets(l.objet, l.n, graineNeuve(compte, `quete/${id}`))));
    if (r.titre) gains.titre = r.titre;
    if (r.feve) gains.feve = r.feve;
    const xp = gagnerXp(compte, artisan, gains.xp);
    gains.niveaux = xp.niveaux;
    gains.sorts = xp.sorts;
    // Après l'expérience : le niveau gagné peut être celui qu'il fallait
    gains.portes = enfilerLesCadeaux(artisan, gains.objets);
    signalerPour(compte, [artisan], { type: 'compteur', compteur: 'quetes-faites', n: 1 });
    signalerPour(compte, [artisan], { type: 'compteur', compteur: `quetes-faites:${x.q.type}`, n: 1 });
    return { ok: true, gains };
  });
}
/** Action de dialogue « etape » : saute à une étape. Aller à l'étape en cours ne remet rien à zéro. */
export function allerAEtape(compte: Compte, artisan: Artisan, id: string, etape: string): boolean {
  const x = enCours(artisan, id), vers = x?.q.etapes.find(s => s.id === etape);
  if (!x || !vers) return false;
  if (vers !== x.etape) grouper('quete', () => { changement('quete', artisan); queteChangee(id); commencerEtape(compte, artisan, x.q, x.e, vers); });
  return true;
}

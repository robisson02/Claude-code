// La fin d'un combat, côté compte : ce qu'il rapporte et ce qu'il coûte. Le moteur a déjà partagé l'Addition (expérience, Blé, butin
// ordinaire) ; ici s'y ajoutent les objets de quête, les pièces uniques, le premier passage d'un donjon, et tout ce que le monde en retient.
import { E, type Acteur, type Etat } from '../combat/interne';
import type { EtatCombat } from '../combat/types';
import { D } from '../donnees';
import { monde } from '../monde';
import type { ContexteCombat, EvenementJeu, ResultatFinDeCombat } from '../types/api';
import type { Alea } from '../types/commun';
import type { ButinDef, DefiDonjon, DonjonDef } from '../types/contenu';
import type { Artisan, Compte, EtatChasse } from '../types/etat';
import { caracteristiques } from './caracteristiques';
import { cestLaMalle, finirChasse } from './chasse';
import { cestUnePrime, montant, reglerPrime, tresseAuBout } from './primes';
import { brigade } from './compte';
import { matchFini } from './concours';
import { possede, zoneDeCarte } from './conditions';
import { CHASSE, NIVEAU_MAX, SERVICE_DU_SOIR } from './constantes';
import { noterEssai } from './coup-de-pouce';
import { defDonjon } from './donjons';
import { recevoir, rencontrer, signalerPour } from './evenements';
import { recetteDuDonjon } from './famille';
import { bleRecu, gagnerXp, xpRecue } from './niveaux';
import { compter, consommer, creerObjets, defObjet } from './objets';
import { aleaNeuf, borner, entier, graineNeuve } from './outils';
import { manquePourQuete } from './quetes';
import { etageFini, gainsDuService } from './service';
import { annoncer, changement, emettre, grouper } from './signaux';
import { garderSesRecettes, sortsSus } from './sorts';
import { verifierSucces } from './succes';
import { lieuDeRepos, poser } from './voyage';

type Ligne = ResultatFinDeCombat['parArtisan'][string];
/** Un artisan du compte et ce qu'il était au combat. */
interface Servi { a: Artisan; c: Acteur }

/** Un combat ne se compte qu'une fois : le redemander redonne le même résultat. */
const comptes = new WeakMap<EtatCombat, ResultatFinDeCombat>();

export function finDeCombat(compte: Compte, etat: EtatCombat, contexte: ContexteCombat): ResultatFinDeCombat {
  const deja = comptes.get(etat);
  if (deja) return deja;
  const r: ResultatFinDeCombat = { victoire: false, parArtisan: {}, commande: null, bestiaire: [], quetes: [], succes: [], zoneLiberee: null, feve: null };
  const { resultat } = etat;
  if (!resultat?.addition) return r;
  comptes.set(etat, r);
  r.victoire = resultat.addition.victoire;
  r.commande = resultat.addition.commande?.appliquee ? resultat.addition.commande.id : null;
  grouper('combat', () => regler(compte, E(etat), contexte, r));
  return r;
}

function regler(compte: Compte, etat: Etat, contexte: ContexteCombat, r: ResultatFinDeCombat): void {
  const servis: Servi[] = etat.combattants.flatMap(c => {
    const a = c.genre === 'artisan' ? compte.artisans.find(x => x.id === c.id) : undefined;
    return a ? [{ a, c }] : [];
  });
  const artisans = servis.map(s => s.a), quetes = new Set<string>(), dejaObtenus = new Set(Object.keys(compte.succes));
  const dire = (e: EvenementJeu) => { for (const q of signalerPour(compte, artisans, e)) quetes.add(q); };
  const compteur = (nom: string) => dire({ type: 'compteur', compteur: nom, n: 1 });
  const monstres = etat.combattants.filter(c => c.genre === 'monstre' && !!c.monstre && D.existe('monstre', c.monstre));

  for (const s of servis) { depenser(s, contexte, r.victoire); changement('combat', s.a); }
  for (const m of new Set(monstres.map(c => c.monstre!))) if (rencontrer(compte, m)) r.bestiaire.push(m);
  compteur('combats');
  compteur(r.victoire ? 'victoires' : 'defaites');
  noterEssai(compte, contexte, r.victoire);
  if (r.victoire) {
    for (const m of new Set(monstres.map(c => c.monstre!))) dire({ type: 'monstre-vaincu', monstre: m, n: monstres.filter(c => c.monstre === m && !c.vivant).length });
    if (!contexte.special || contexte.special === 'didacticiel') dire({ type: 'groupe-vaincu', zone: zoneDeCarte(contexte.carteId) ?? '' });
    if (r.commande) dire({ type: 'commande-reussie', commande: r.commande });
  }
  // Le geste du métier est à chacun : il ne fait avancer que ses propres quêtes de classe, combat gagné ou perdu.
  for (const { a, c } of servis) {
    const n = c.interne.abandon ? 0 : etat.interne.gestes?.[c.id] ?? 0;
    if (n) for (const q of signalerPour(compte, [a], { type: 'geste', classe: a.classe, n })) quetes.add(q);
  }

  // Un donjon : la salle est faite ; avec le boss, c'est tout le donjon.
  const d = contexte.donjon && !contexte.special ? defDonjon(contexte.donjon.id) : null, dur = d ? borner(entier(contexte.donjon!.difficulte, 0), 0, SERVICE_DU_SOIR.max) : 0;
  const boss = contexte.boss ?? etat.combattants.find(c => c.boss)?.monstre ?? null, bossVaincu = r.victoire && !contexte.special && boss && D.existe('boss', boss) ? boss : null;
  const visite = compte.monde.donjonEnCours;
  if (r.victoire && d && visite?.donjon === d.id && visite.salle === contexte.donjon!.salle) visite.salle++;
  if (bossVaincu) {
    dire({ type: 'boss-vaincu', boss: bossVaincu, zone: d?.zone ?? zoneDeCarte(contexte.carteId) ?? '' });
    const tenus = reussis(bossVaincu, etat, servis);
    if (d) finirDonjon(compte, d, dur, tenus, dire); else tenirDefis(compte, bossVaincu, tenus, compteur);
    r.zoneLiberee = liberer(compte, d?.zone ?? zoneDeCarte(contexte.carteId));
  }

  const malle = cestLaMalle(compte, contexte), avis = r.victoire ? cestUnePrime(compte, contexte) : null, prime = avis ? { ble: montant(compte, avis), tresses: tresseAuBout(compte, avis) } : null;
  for (const s of servis) r.parArtisan[s.a.id] = servir(compte, s, etat, contexte, r, { d: bossVaincu ? d : null, boss: bossVaincu, dur, malle, prime, quetes });
  if (malle && r.victoire) finirChasse(compte, malle, dire);
  if (avis) { reglerPrime(compte, avis, dire); r.prime = { monstre: avis.monstre, ble: bleRecu(compte, prime!.ble), tresses: prime!.tresses }; }

  if (contexte.special === 'service-sans-fin') etageFini(compte, r.victoire, artisans, dire);
  if (contexte.special === 'concours') matchFini(compte, contexte.groupe, r.victoire, dire);
  if (contexte.special === 'duel' && r.victoire && contexte.groupe) dire({ type: 'duel-gagne', pnj: contexte.groupe });
  // Perdu : la brigade se réveille au four, sans rien avoir laissé derrière elle.
  if (!r.victoire && servis.length && contexte.special !== 'didacticiel' && !amical(contexte)) {
    const groupe = [...new Set([...brigade(compte), ...artisans])];
    poser(compte, groupe, lieuDeRepos(compte, groupe[0]!));
  }
  verifierSucces(compte);
  r.quetes = [...quetes];
  r.succes = D.tout.succes.filter(s => compte.succes[s.id] && !dejaObtenus.has(s.id));
  emettre('combat:fin', { resultat: r });
  if (r.victoire && contexte.groupe && !amical(contexte)) monde.groupeVaincu(compte, contexte.carteId, contexte.groupe);
}

/** Un combat entre gens du métier (Concours, duel) : on s'y présente le ventre plein, et perdre ne ramène pas au four. */
const amical = (contexte: ContexteCombat): boolean => contexte.special === 'concours' || contexte.special === 'duel';
/** Objets du sac utilisés, Victuailles restantes. Le didacticiel ne coûte rien, un combat amical pas une Victuaille. */
function depenser({ a, c }: Servi, contexte: ContexteCombat, victoire: boolean): void {
  if (contexte.special !== 'didacticiel') for (const [ref, n] of Object.entries(c.interne.objetsUtilises)) consommer(a, ref, Math.min(n, compter(a, ref)));
  if (amical(contexte)) return;
  const max = caracteristiques(a).victuaillesMax;
  a.victuailles = contexte.special === 'didacticiel' ? max : victoire && c.vivant ? borner(Math.round(c.victuailles) || 1, 1, max) : 1;
}

// ---------------------------------------------------------------------------------------------------------------------
// La part de chacun
// ---------------------------------------------------------------------------------------------------------------------

/** `malle` : la chasse dont ce combat est le bout ; `prime` : ce que vaut l'affiche du monstre battu. */
interface Suite { d: DonjonDef | null; boss: string | null; dur: number; malle: EtatChasse | null; prime: { ble: number; tresses: number } | null; quetes: Set<string> }

function servir(compte: Compte, { a, c }: Servi, etat: Etat, contexte: ContexteCombat, r: ResultatFinDeCombat, { d, boss, dur, malle, prime, quetes }: Suite): Ligne {
  const ligne: Ligne = { xp: 0, ble: 0, objets: [], niveaux: 0, sortsGagnes: [], pointsGagnes: 0 }, { addition } = etat.resultat!;
  if (c.interne.abandon) return ligne;
  const k = malle?.longue ? 1 : 0, gains = contexte.special === 'service-sans-fin' ? gainsDuService(compte) : malle ? CHASSE.gains[k] : 1 + SERVICE_DU_SOIR.gains * dur, alea = aleaNeuf(compte, 'butin'), lots = new Map<string, number>(), premier = !!d && premierPassage(compte, d, a);
  const donner = (ref: string, n: number) => { if (n > 0) lots.set(ref, (lots.get(ref) ?? 0) + n); };
  let ble = Math.round(entier(addition.ble[a.id], 0) * gains);
  if (r.victoire) {
    // Le Service du soir sert parfois double.
    for (const o of addition.objets[a.id] ?? []) donner(o.objet, o.n * (dur && alea.chance(SERVICE_DU_SOIR.butin * dur) ? 2 : 1));
    if (!contexte.special || contexte.special === 'didacticiel') tirerLesSiens(compte, a, c, etat, alea, lots, donner);
    if (malle) donner(CHASSE.monnaie, CHASSE.tresses[k]);
    if (prime) { ble += prime.ble; donner(CHASSE.monnaie, prime.tresses); }
    if (boss && premier) {
      const p = d!.premierPassage, garantie = pieceDuBoss(a, boss, lots, alea);
      ble += entier(p.ble, 0);
      for (const o of p.objets ?? []) donner(o.objet, o.n);
      if (garantie) donner(garantie, 1);
      if (p.feve && defObjet(p.feve) && !possede(a, p.feve)) { donner(p.feve, 1); r.feve = p.feve; }
    }
  }
  ligne.ble = bleRecu(compte, ble);
  a.ble += ligne.ble;
  ligne.objets = recevoir(compte, a, [...lots].flatMap(([ref, n]) => creerObjets(ref, n, graineNeuve(compte, `butin/${ref}`))), quetes);
  ligne.xp = a.niveau < NIVEAU_MAX ? xpRecue(compte, Math.round(entier(addition.xp[a.id], 0) * gains)) : 0;
  const monte = gagnerXp(compte, a, ligne.xp);
  // La recette de famille que ce boss vient de livrer passe en tête des sorts appris
  const recette = d && compte.monde.donjonsFinis[d.id]?.fois === 1 ? recetteDuDonjon(d.id)?.id : undefined;
  const sortsGagnes = [...(recette ? sortsSus(a).filter(s => s.id === recette) : []), ...monte.sorts.filter(s => s.id !== recette)];
  return Object.assign(ligne, { niveaux: monte.niveaux, sortsGagnes, pointsGagnes: monte.points });
}

/**
 * Les lignes que le moteur laisse à chaque artisan : objets de ses quêtes, pièces qu'il n'a pas encore.
 * Un objet de quête ne se refuse jamais deux combats de suite : la malchance ne doit pas faire une corvée d'une quête.
 */
function tirerLesSiens(compte: Compte, a: Artisan, c: Acteur, etat: Etat, alea: Alea, lots: ReadonlyMap<string, number>, donner: (ref: string, n: number) => void): void {
  const k = etat.commande, prime = etat.resultat!.addition.commande;
  const ristourne = c.carac.ristourne + (prime?.appliquee && k?.choix[a.id] === 'ristourne' ? prime.bonus : 0);
  const tombe = (b: ButinDef) => alea.chance(b.taux / 100 * (1 + ristourne / 100) * (1 + entier(etat.options.arrivage, 0) / 100));
  const attendus = new Set<string>();
  for (const m of etat.combattants) {
    if (m.genre !== 'monstre' || m.interne.renfortBoss) continue;
    for (const b of m.interne.butin) {
      const eu = lots.get(b.objet) ?? 0;
      if (b.quete) {
        const manque = manquePourQuete(a, b.quete, b.objet) - eu;
        if (manque > 0) attendus.add(b.objet);
        if (manque > 0 && tombe(b)) donner(b.objet, Math.min(manque, b.n ? alea.entier(b.n[0], b.n[1]) : 1));
      } else if (b.unique && !eu && !possede(a, b.objet) && tombe(b)) donner(b.objet, 1);
    }
  }
  for (const objet of attendus) {
    const cle = `bredouille:${a.id}:${objet}`;
    if (!lots.has(objet) && !compte.compteurs[cle]) { compte.compteurs[cle] = 1; continue; }
    if (!lots.has(objet)) donner(objet, 1);
    delete compte.compteurs[cle];
  }
}
/** Première victoire dans ce donjon : une pièce du boss qu'il n'a pas, sauf s'il vient d'en gagner une. */
function pieceDuBoss(a: Artisan, boss: string, lots: ReadonlyMap<string, number>, alea: Alea): string | undefined {
  const pieces = [...new Set(D.boss(boss).butin.map(b => b.objet))].filter(ref => defObjet(ref)?.equipement?.qualite === 'boss');
  return pieces.some(ref => lots.has(ref)) ? undefined : alea.choix(pieces.filter(ref => !possede(a, ref)));
}
function premierPassage(compte: Compte, d: DonjonDef, a: Artisan): boolean {
  const cle = `passage:${d.id}:${a.id}`;
  if (compte.compteurs[cle]) return false;
  compte.compteurs[cle] = 1;
  return true;
}

// ---------------------------------------------------------------------------------------------------------------------
// Donjon fini, zone libérée
// ---------------------------------------------------------------------------------------------------------------------

export const compteurDefi = (boss: string, defi: string): string => `defi:${boss}:${defi}`;
/** Les défis tenus pendant le combat du boss. */
function reussis(boss: string, etat: Etat, servis: readonly Servi[]): DefiDonjon[] {
  const memoire = (etat.boss?.memoire ?? {}) as { defis?: Record<string, boolean>; elements?: Record<string, boolean> }, { addition, manche } = etat.resultat!;
  return (D.boss(boss).defis ?? []).filter(({ condition: k }) => {
    switch (k.type) {
      case 'commande': return !!addition.commande?.appliquee && addition.commande.id === k.commande;
      case 'manches': return manche <= k.max;
      case 'sans-tomber': return !servis.some(s => etat.chutes.includes(s.a.id));
      case 'brigade': return servis.length <= k.max;
      case 'niveau': return servis.every(s => s.c.niveau <= k.max);
      case 'sans-element': return !!etat.boss && !memoire.elements?.[k.element];
      case 'mecanique': return !!memoire.defis?.[k.cle];
    }
  });
}
function finirDonjon(compte: Compte, d: DonjonDef, dur: number, defis: readonly DefiDonjon[], dire: (e: EvenementJeu) => void): void {
  if (!compte.monde.donjonsFinis[d.id]) for (const a of compte.artisans) garderSesRecettes(a);
  const avant = compte.monde.donjonsFinis[d.id], fait = (compte.monde.donjonsFinis[d.id] = avant ?? { fois: 0, meilleurDifficulte: 0, defis: [] });
  fait.fois++;
  fait.meilleurDifficulte = Math.max(fait.meilleurDifficulte, dur);
  dire({ type: 'donjon-fini', donjon: d.id, difficulte: dur });
  if (!avant && d.premierPassage.titre) annoncer(`Nouveau titre : « ${d.premierPassage.titre} »`, 'succes');
  const recette = avant ? null : recetteDuDonjon(d.id);
  if (recette) annoncer(`Recette de famille : « ${recette.sort.nom} »`, 'succes');
  for (const x of defis) {
    if (fait.defis.includes(x.id)) continue;
    fait.defis.push(x.id);
    dire({ type: 'defi', donjon: d.id, defi: x.id });
    annoncer(`Défi réussi : « ${x.nom} »`, 'succes');
  }
}
/** Un boss sans donjon (le Moineau-Prix, un boss secret) : ses défis se comptent, faute de carnet de donjon. */
function tenirDefis(compte: Compte, boss: string, defis: readonly DefiDonjon[], compteur: (nom: string) => void): void {
  for (const x of defis) {
    const cle = compteurDefi(boss, x.id);
    if (!compte.compteurs[cle]) { compteur('defis'); annoncer(`Défi réussi : « ${x.nom} »`, 'succes'); }
    compteur(cle);
  }
}
/** La zone est libre quand tous ses donjons ont été finis une fois ; sans donjon, dès que son boss tombe. */
function liberer(compte: Compte, zone: string | null): string | null {
  if (!zone || !D.existe('zone', zone) || compte.monde.zonesLiberees[zone]) return null;
  if (D.tout.donjons.some(d => d.zone === zone && !compte.monde.donjonsFinis[d.id]?.fois)) return null;
  compte.monde.zonesLiberees[zone] = true;
  emettre('zone:liberee', { zone });
  return zone;
}

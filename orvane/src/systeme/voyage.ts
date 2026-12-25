// Où sont les artisans et comment ils bougent : arrivée sur une carte, Fours banals, retour au four, temps qui passe et repos.
import { D } from '../donnees';
import { estChezSoi, paysDeLaPiece } from '../donnees/chez-soi';
import { monde } from '../monde';
import { nombre } from '../noyau/textes';
import { bus } from '../noyau/bus';
import type { Resultat } from '../types/api';
import type { Case, Direction } from '../types/commun';
import type { CarteDef, MoyenVoyage } from '../types/contenu';
import type { Artisan, Compte } from '../types/etat';
import { caracteristiques } from './caracteristiques';
import { depasser } from './chasse';
import { tournerComptoir } from './comptoir';
import { brigade } from './compte';
import { zoneDeCarte } from './conditions';
import { REPOS } from './constantes';
import { digerer } from './etendu';
import { signalerPour } from './evenements';
import { batirLeNid } from './implantation';
import { borner, refus } from './outils';
import { annoncer, changement, emettre, grouper } from './signaux';

// ---------------------------------------------------------------------------------------------------------------------
// Les lieux
// ---------------------------------------------------------------------------------------------------------------------

const premiere = (cartes: readonly CarteDef[]): string | undefined => (cartes.find(c => c.role === 'village') ?? cartes[0])?.id;
/** Le village d'une zone (celui du Four banal), ou celui de la zone au-dessus. */
export function villageDe(zone: string): string | null {
  if (!D.existe('zone', zone)) return null;
  const z = D.zone(zone), village = z.cartes.find(c => c.role === 'village')?.id;
  return village ?? (z.parent && z.parent !== zone ? villageDe(z.parent) : null);
}
/** Là où commence un artisan : l'Astrelier, sinon la zone au plus bas niveau. */
export function carteDeDepart(): string {
  const zones = D.tout.zones.filter(z => z.cartes.length);
  const z = zones.find(x => x.id === 'astrelier') ?? zones.sort((a, b) => (a.niveaux?.[0] ?? 999) - (b.niveaux?.[0] ?? 999) || a.id.localeCompare(b.id))[0];
  return (z && premiere(z.cartes)) ?? '';
}
/** La case d'arrivée par défaut d'une carte. Le monde peut ne pas savoir la dessiner : on ne bloque pas pour autant. */
export function caseDArrivee(carte: string): Case {
  try { const [x, y] = monde.carte(carte).depart; return [x, y]; } catch { return [8, 8]; }
}
export const dansUnDonjon = (compte: Compte): boolean => {
  const role = compte.artisans.length ? carteDef(brigade(compte)[0]!.position.carte)?.role : undefined;
  return role === 'salle' || role === 'boss';
};
const carteDef = (id: string): CarteDef | null => (D.existe('carte', id) ? D.carte(id).carte : null);

/** La carte du monde où se tient un artisan ; dans l'Arrière-boutique, celle où donne sa porte. */
export function carteDehors(a: Artisan): string {
  const { carte } = a.position;
  if (!estChezSoi(carte)) return carte;
  return a.dehors && D.existe('carte', a.dehors.carte) ? a.dehors.carte : villageDe(paysDeLaPiece(carte)) ?? carteDeDepart();
}

/** Le four où l'artisan se repose : le dernier touché, sinon un four allumé de la zone, son village, ou le tout début. */
export function lieuDeRepos(compte: Compte, artisan: Artisan): string {
  if (artisan.dernierFour && D.existe('carte', artisan.dernierFour)) return artisan.dernierFour;
  const zone = zoneDeCarte(carteDehors(artisan));
  return compte.monde.fours.find(c => zoneDeCarte(c) === zone) ?? (zone ? villageDe(zone) : null) ?? carteDeDepart();
}

// ---------------------------------------------------------------------------------------------------------------------
// Bouger
// ---------------------------------------------------------------------------------------------------------------------

/** Pose des artisans sur une carte, sans rien demander ni payer. */
export function poser(compte: Compte, artisans: readonly Artisan[], carte: string, case_: Case = caseDArrivee(carte), regard: Direction = 'SE'): void {
  grouper('position', () => {
    // Chez soi, on n'est nulle part dans le monde : ce n'est ni une carte visitée, ni un pays découvert
    const chez = estChezSoi(carte), vues = compte.monde.cartesVues, nouvelle = !chez && !vues.includes(carte), zone = zoneDeCarte(carte), pays = nouvelle && !!zone && !vues.some(c => zoneDeCarte(c) === zone);
    for (const a of artisans) {
      if (!chez) delete a.dehors; else if (!estChezSoi(a.position.carte)) a.dehors = a.position;
      a.position = { carte, case: [...case_], regard }; changement('position', a);
    }
    if (!chez) signalerPour(compte, artisans, { type: 'carte-visitee', carte });
    if (!artisans.includes(brigade(compte)[0]!)) return;
    if (compte.monde.repere === carte) { delete compte.monde.repere; changement('repere'); }
    emettre('carte:entree', { carte, premiere: nouvelle, pays });
  });
}
/** La brigade arrive sur une carte (bord, passage, voyage). `prix` est payé par le meneur, `moyen` compte pour les quêtes. */
export function arriver(compte: Compte, o: { carte: string; case?: Case; regard?: Direction; moyen?: MoyenVoyage; prix?: number }): Resultat {
  const tous = brigade(compte), chef = tous[0], prix = Math.max(0, Math.round(o.prix ?? 0) || 0);
  if (!chef) return refus('Il faut d\'abord créer un artisan.');
  if (!carteDef(o.carte)) return refus('Ce chemin ne mène encore nulle part.');
  if (chef.ble < prix) return refus(`Ce voyage coûte ${nombre(prix)} Blé, tu en as ${nombre(chef.ble)}.`);
  return grouper('voyage', () => {
    const de = chef.position.carte;
    chef.ble -= prix;
    poser(compte, tous, o.carte, o.case, o.regard);
    if (o.moyen === 'marche') depasser(compte, de, o.carte);
    if (o.moyen) signalerPour(compte, tous, { type: 'voyage', moyen: o.moyen });
    return { ok: true };
  });
}

/** On touche un Four banal : il s'allume pour tout le compte et devient le point de retour. */
export function allumerFour(compte: Compte, carte: string): Resultat & { nouveau: boolean } {
  if (!carteDef(carte)) return { ...refus('Il n\'y a pas de four ici.'), nouveau: false };
  // Celui de l'Arrière-boutique est toujours chaud, et l'on n'y rentre pas par un autre four
  if (estChezSoi(carte)) return { ok: true, nouveau: false };
  const nouveau = !compte.monde.fours.includes(carte);
  grouper('four', () => {
    if (nouveau) compte.monde.fours.push(carte);
    for (const a of brigade(compte)) { a.dernierFour = carte; changement('four', a); }
    if (nouveau) signalerPour(compte, brigade(compte), { type: 'compteur', compteur: 'fours-allumes', n: 1 });
  });
  return { ok: true, nouveau };
}
/** Voyage entre deux fours allumés. */
export function voyagerParFour(compte: Compte, vers: string): Resultat {
  const chef = brigade(compte)[0], de = chef && carteDehors(chef);
  if (!de || !(estChezSoi(chef.position.carte) || compte.monde.fours.includes(de))) return refus('Il faut être près d\'un Four banal allumé.');
  if (!compte.monde.fours.includes(vers)) return refus('Ce four n\'est pas encore allumé.');
  if (chef.position.carte === vers) return refus('Tu y es déjà.');
  const r = arriver(compte, { carte: vers, moyen: 'four-banal', prix: monde.prixVoyage(de, vers) });
  if (r.ok) allumerFour(compte, vers);
  return r;
}
/** « Retour au four » : la brigade entière, quand c'est le meneur qui rentre. */
export function retourAuFour(compte: Compte, artisan: Artisan): Resultat {
  const carte = lieuDeRepos(compte, artisan), tous = brigade(compte), qui = tous[0] === artisan ? tous : [artisan];
  if (!carteDef(carte)) return refus('Aucun four ne t\'attend encore.');
  if (artisan.position.carte === carte) return refus('Tu es déjà près du four.');
  grouper('voyage', () => {
    poser(compte, qui, carte);
    signalerPour(compte, qui, { type: 'voyage', moyen: 'retour-au-four' });
  });
  return { ok: true };
}

// ---------------------------------------------------------------------------------------------------------------------
// Le temps qui passe
// ---------------------------------------------------------------------------------------------------------------------

/** Fractions de Victuaille en attente : elles n'ont pas à être sauvées. */
const fractions = new WeakMap<Artisan, number>();
const MINUTE = 60;

/**
 * Fait avancer le temps de jeu (hors combat) : repos, plats qui s'achèvent, nid du Moineau-Prix, Comptoir. À appeler avec le temps écoulé à chaque image ou
 * chaque seconde ; la sauvegarde n'est demandée qu'une fois par minute de jeu.
 */
export function avancerTemps(compte: Compte, secondes: number): { ventes: { uid: string; prix: number }[] } {
  if (!(secondes > 0) || !Number.isFinite(secondes)) return { ventes: [] };
  const avant = compte.monde.temps;
  compte.monde.temps += secondes;
  const tous = brigade(compte);
  if (tous[0]) tous[0].tempsDeJeu += secondes;
  for (const a of tous) if (seReposer(compte, a, secondes)) bus.emettre('artisan:change', { id: a.id });
  if (Math.floor(avant / MINUTE) === Math.floor(compte.monde.temps / MINUTE)) return { ventes: [] };
  return grouper('temps', () => {
    for (const a of compte.artisans) {
      if (!digerer(a)) continue;
      a.victuailles = Math.min(a.victuailles, caracteristiques(a).victuaillesMax);
      changement('repas', a);
      if (tous.includes(a)) annoncer(`${a.nom} a fini de digérer : le bonus du plat s'arrête.`);
    }
    changement('temps');
    batirLeNid(compte);
    return { ventes: tournerComptoir(compte) };
  });
}
/** Un peu de repos ; vrai si l'affichage change. Rien ne se rend dans un donjon. */
function seReposer(compte: Compte, artisan: Artisan, secondes: number): boolean {
  const { carte } = artisan.position, role = carteDef(carte)?.role;
  if (role === 'salle' || role === 'boss') return false;
  const max = caracteristiques(artisan).victuaillesMax;
  if (artisan.victuailles >= max) { fractions.delete(artisan); return false; }
  const gain = (fractions.get(artisan) ?? 0) + max * secondes * (estChezSoi(carte) || compte.monde.fours.includes(carte) ? REPOS.four : REPOS.partout), entiere = Math.floor(gain);
  fractions.set(artisan, gain - entiere);
  artisan.victuailles = borner(artisan.victuailles + entiere, 1, max);
  return entiere > 0;
}

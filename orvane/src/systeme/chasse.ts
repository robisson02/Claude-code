// La chasse aux Tresses d'or : une piste de décors à reconnaître, de carte en carte, et au bout une malle qui ne se laisse pas ouvrir.
import { D } from '../donnees';
import { monde } from '../monde';
import { piste, toutDroit } from '../monde/chasse';
import { decorNomme } from '../monde/decors';
import { dansLaPhrase } from '../noyau/textes';
import type { Cap, Cible, ContexteCombat, EvenementJeu, Resultat } from '../types/api';
import type { Alea, Bord, Case } from '../types/commun';
import type { Artisan, Compte, EtatChasse } from '../types/etat';
import { artisanActif, brigade, niveauDEpreuve } from './compte';
import { CHASSE } from './constantes';
import { signalerPour } from './evenements';
import { aleaNeuf, refus } from './outils';
import { laisserLeRepere } from './repere';
import { annoncer, changement, grouper } from './signaux';
import { carteDehors } from './voyage';

export const VERS: Record<Bord, string> = { N: 'le nord', E: 'l\'est', S: 'le sud', O: 'l\'ouest' };

/** La chasse en cours, partagée par tout le compte. */
export const chasse = (compte: Compte): EtatChasse | null => compte.monde.chasse ?? null;
export const indicesEnTout = (c: { longue: boolean }): number => CHASSE.indices[c.longue ? 1 : 0];
/** La piste ne mène que dans les pays paisibles, et dans ceux qui ne sont pas trop rudes pour ce niveau. */
export const permise = (niveau: number) => (zone: string): boolean => { const n = D.zone(zone).niveaux; return !n || n[0] <= niveau + CHASSE.ecart; };

// ---------------------------------------------------------------------------------------------------------------------
// Ouvrir une piste, la laisser
// ---------------------------------------------------------------------------------------------------------------------

/** D'où partir : les villages déjà vus, surtout ceux de son niveau et ceux qui sont près ; à défaut, d'ici même. La toute première piste part d'ici : on apprend sans voyager. */
function departs(compte: Compte, niveau: number, alea: Alea): string[] {
  const ici = carteDehors(artisanActif(compte)), permis = permise(niveau), vues = new Set(compte.monde.cartesVues), premiere = !compte.compteurs.chasses;
  let l = D.tout.zones.flatMap(z => {
    const v = z.cartes.find(c => c.role === 'village')?.id;
    if (!v || !z.niveaux || !vues.has(v) || !permis(z.id)) return [];
    const loin = v === ici ? 0 : monde.route(compte, ici, [v])?.cartes;
    return loin === undefined ? [] : [{ valeur: v, poids: 1 / (1 + Math.abs((z.niveaux[0] + z.niveaux[1]) / 2 - niveau) / CHASSE.prefere.niveaux) / (1 + loin / CHASSE.prefere.cartes) }];
  });
  const ordre: string[] = [];
  while (l.length) { const v = alea.pondere(l)!; ordre.push(v); l = l.filter(x => x.valeur !== v); }
  return premiere ? [ici, ...ordre] : [...ordre, ici];
}

/** Prend une piste : courte ou longue. Une seule à la fois pour tout le compte. */
export function commencerChasse(compte: Compte, longue: boolean): Resultat {
  if (!compte.artisans.length) return refus('Il faut d\'abord créer un artisan.');
  if (chasse(compte)) return refus('Une piste est déjà ouverte : va au bout, ou laisse-la.');
  const niveau = niveauDEpreuve(brigade(compte)), alea = aleaNeuf(compte, 'chasse');
  for (const depuis of departs(compte, niveau, alea)) {
    const p = piste(depuis, alea, { permise: permise(niveau) });
    if (!p) continue;
    compte.monde.chasse = { niveau, longue, trouves: 0, indice: { depuis, ...p }, faits: [], suivie: true };
    delete compte.monde.primes?.suivi;
    laisserLeRepere(compte);
    changement('chasse');
    return { ok: true };
  }
  return refus('Aucune piste ne part d\'ici pour le moment.');
}
export function abandonnerChasse(compte: Compte): Resultat {
  if (!chasse(compte)) return refus('Aucune piste n\'est ouverte.');
  delete compte.monde.chasse;
  changement('chasse');
  return { ok: true };
}
/** La boussole suit la piste, ou revient à la quête. */
export function suivreChasse(compte: Compte, oui: boolean): Resultat {
  const c = chasse(compte);
  if (!c) return refus('Aucune piste n\'est ouverte.');
  if (oui) laisserLeRepere(compte);
  if (c.suivie !== oui) { c.suivie = oui; if (oui) delete compte.monde.primes?.suivi; changement('chasse'); }
  return { ok: true };
}

// ---------------------------------------------------------------------------------------------------------------------
// Suivre la piste
// ---------------------------------------------------------------------------------------------------------------------

/** L'indice en toutes lettres. */
export interface VueIndice {
  decor: string; nom: string; bord: Bord; vers: string; depuis: string; trouves: number; total: number;
  /** On est passé devant : la carte où revenir. */
  manque: string | null;
}
export function indice(compte: Compte): VueIndice | null {
  const c = chasse(compte), i = c?.indice;
  return i ? { decor: i.decor, nom: nomDecor(i.decor), bord: i.bord, vers: VERS[i.bord], depuis: i.depuis, trouves: c.trouves, total: indicesEnTout(c), manque: i.manque ? i.carte : null } : null;
}
const nomDecor = (decor: string): string => decorNomme(decor)?.nom ?? decor;

/** Les cartes de la piste en cours, jusqu'à celle du décor. */
function ligne(c: EtatChasse): string[] {
  const i = c.indice!, l = toutDroit(i.depuis, i.bord, permise(c.niveau)), fin = l.indexOf(i.carte);
  return fin < 0 ? [i.depuis, i.carte] : l.slice(0, fin + 1);
}
/** Le décor à fouiller, si la piste passe par cette carte. */
export function decorCherche(compte: Compte, carte: string): string | null {
  const c = chasse(compte);
  return c?.indice && ligne(c).includes(carte) ? c.indice.decor : null;
}

/** On fouille un décor. Le bon : l'indice suivant, ou la malle. */
export function fouiller(compte: Compte, artisan: Artisan, decor: string): Resultat & { malle?: boolean } {
  const c = chasse(compte), i = c?.indice, { carte } = artisan.position;
  if (!c || !i || i.decor !== decor) return refus('Rien à trouver là-dedans.');
  if (i.carte !== carte) return refus(`Rien ici. La piste part de ${dansLaPhrase(D.carte(i.depuis).carte.nom)}, vers ${VERS[i.bord]}.`);
  return grouper('chasse', () => {
    c.trouves++; c.faits.push(decor);
    delete c.indice;
    const suite = c.trouves < indicesEnTout(c) ? piste(carte, aleaNeuf(compte, 'chasse'), { permise: permise(c.niveau), faits: c.faits, venu: i.bord }) : null;
    if (suite) c.indice = { depuis: carte, ...suite };
    // Au bout, ou dans un cul-de-sac : la malle sort de terre
    else c.malle = { carte, case: placeDeLaMalle(carte, artisan.position.case), depuis: compte.monde.temps };
    changement('chasse');
    signalerPour(compte, brigade(compte), { type: 'compteur', compteur: 'indices', n: 1 });
    return { ok: true, malle: !suite };
  });
}
/** À côté de l'artisan, sans boucher un passage ni pousser un habitant : à sa droite ou à sa gauche plutôt que devant, elle le cacherait. */
function placeDeLaMalle(id: string, [x, y]: Case): Case {
  const k = monde.carte(id), prises = [...k.pnj.map(p => p.case), ...k.recoltes.map(r => r.case), ...k.sorties.flatMap(s => s.cases), ...k.passages.map(p => p.acces)];
  const libre = (pres: Case) => monde.caseLibre(k, pres, ([a, b]) => Math.abs(a - x) + Math.abs(b - y) < 2 || prises.some(([p, q]) => p === a && q === b)), loin = ([a, b]: Case, [p, q]: Case) => Math.abs(a - p) + Math.abs(b - q);
  for (const [i, j] of [[2, -2], [-2, 2], [0, -3], [-3, 0], [3, -1], [-1, 3]] as const) { const vise: Case = [x + i, y + j], c = libre(vise); if (c && loin(c, vise) <= 1) return c; }
  return libre([x, y]) ?? [x, y];
}

/** On quitte à pied la carte de l'indice par où il menait : on est passé devant sans le voir. La boussole y ramène, et le montre. */
export function depasser(compte: Compte, de: string, vers: string): void {
  const i = chasse(compte)?.indice;
  if (!i || i.manque || i.carte !== de || monde.voisine(de, i.bord) !== vers) return;
  i.manque = true;
  changement('chasse');
  annoncer(`Trop loin ! Tu viens de passer devant : ${nomDecor(i.decor)}.`, 'quete');
}

/** Où mène la boussole : au départ de la piste, puis tout droit, sans dire où s'arrêter. Une fois le décor manqué, ou au bout du chemin, elle le montre. */
export function capDeLaChasse(compte: Compte, ici: string): Cap | null {
  const c = chasse(compte), i = c?.indice;
  if (!c?.suivie) return null;
  const mener = (cartes: string[], cible: Cible): Cap | null => {
    const route = cartes.includes(ici) ? null : monde.route(compte, ici, cartes);
    return route || cartes.includes(ici) ? { quete: null, etat: 'chasse', cible, route } : null;
  };
  if (c.malle) return mener([c.malle.carte], { cartes: [c.malle.carte], monstres: [CHASSE.malle] });
  if (!i) return null;
  const l = ligne(c), suite = monde.voisine(ici, i.bord);
  if (!l.includes(ici)) return mener(i.manque ? [i.carte] : l, { cartes: l });
  return { quete: null, etat: 'chasse', cible: { cartes: [ici], decor: i.decor }, route: suite && !(i.manque && ici === i.carte) ? { but: suite, cartes: 1, vers: suite, bord: i.bord } : null };
}

// ---------------------------------------------------------------------------------------------------------------------
// La malle
// ---------------------------------------------------------------------------------------------------------------------

/** Ce combat est celui de la malle. */
export const cestLaMalle = (compte: Compte, c: Pick<ContexteCombat, 'special' | 'groupe' | 'carteId'>): EtatChasse | null => {
  const k = chasse(compte);
  return k?.malle && !c.special && c.carteId === k.malle.carte && c.groupe?.split('.')[0] === CHASSE.place ? k : null;
};
/** La malle est ouverte : la chasse est finie. */
export function finirChasse(compte: Compte, c: EtatChasse, dire: (e: EvenementJeu) => void): void {
  delete compte.monde.chasse;
  changement('chasse');
  dire({ type: 'compteur', compteur: 'chasses', n: 1 });
  if (c.longue) dire({ type: 'compteur', compteur: 'chasses-longues', n: 1 });
}

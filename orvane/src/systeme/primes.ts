// Les Mises à prix : chaque jour, trois monstres rares sur trois affiches, chacun vu sur une carte. Le trouver, le battre, toucher la prime.
import { courbe } from '../combat/monstres';
import { D } from '../donnees';
import { monde } from '../monde';
import { horloge } from '../noyau/horloge';
import type { Cap, ContexteCombat, EvenementJeu, Resultat } from '../types/api';
import type { Alea, Case } from '../types/commun';
import type { ZoneDef } from '../types/contenu';
import type { Avis, Compte, EtatPrimes } from '../types/etat';
import { artisanActif, brigade, niveauDEpreuve } from './compte';
import { NIVEAU_MAX, PRIME } from './constantes';
import { aleaNeuf, borner, refus } from './outils';
import { laisserLeRepere } from './repere';
import { changement } from './signaux';
import { carteDehors } from './voyage';

export const primes = (compte: Compte): EtatPrimes | null => compte.monde.primes ?? null;
/** De nouvelles affiches attendent d'être collées : celles du jour, ou une place vide au mur qu'un pays découvert depuis peut remplir. */
export function affichesNeuves(compte: Compte, d = new Date()): boolean {
  const p = primes(compte);
  return p?.jour !== horloge.jourReel(d) || (p.avis.length < PRIME.affiches && candidats(compte, p.avis).length > 0);
}
/** Celle que montre la boussole. */
export function primeSuivie(compte: Compte): Avis | null {
  const p = primes(compte);
  return p?.avis.find(a => a.monstre === p.suivi && !a.fait) ?? null;
}

/** Le niveau d'un monstre recherché : un cran au-dessus de ceux qui le cherchent, sans descendre sous son pays. */
export const niveauDePrime = (compte: Compte, a: Avis): number => borner(niveauDEpreuve(brigade(compte)) + 1, D.zone(D.carte(a.carte).zone).niveaux?.[0] ?? 1, NIVEAU_MAX);
/** La prime de chacun, en Blé, avant les bonus du compte. */
export const montant = (compte: Compte, a: Avis): number => Math.round(courbe('BLE', niveauDePrime(compte, a)) * PRIME.ble);
/** La dernière des trois affiches du jour rapporte une Tresse d'or. */
export const tresseAuBout = (compte: Compte, a: Avis): number => { const l = primes(compte)?.avis ?? []; return l.length >= PRIME.affiches && l.every(x => x.fait || x === a) ? PRIME.tresses : 0; };

// ---------------------------------------------------------------------------------------------------------------------
// Les affiches du jour
// ---------------------------------------------------------------------------------------------------------------------

/** Les cartes sauvages d'un pays, que les Enseignes ne tiennent pas. */
const sauvages = (z: ZoneDef): string[] => z.cartes.filter(c => (c.role === 'sauvage' || c.role === 'remarquable') && !c.groupes?.envahie).map(c => c.id);
/** Peut-on aller à l'une de ces cartes d'ici ? */
function accessible(compte: Compte, l: string[]): boolean { const ici = carteDehors(artisanActif(compte)); return l.includes(ici) || !!monde.route(compte, ici, l); }
/** Les monstres rares que l'on peut afficher : ceux des pays déjà vus, pas trop rudes, où l'on sait retourner, et pas encore au mur. */
function candidats(compte: Compte, mur: readonly Avis[]): { z: ZoneDef; m: string }[] {
  const niveau = niveauDEpreuve(brigade(compte)), vues = new Set(compte.monde.cartesVues);
  return D.tout.zones.filter(z => z.niveaux && z.niveaux[0] <= niveau + PRIME.ecart && z.cartes.some(c => vues.has(c.id)))
    .flatMap(z => z.rares.filter(m => D.existe('monstre', m) && !mur.some(a => a.monstre === m)).map(m => ({ z, m })))
    .filter(({ z }) => accessible(compte, sauvages(z)));
}
/** Un coin de cette carte où se cacher : loin des groupes ordinaires, des sorties et des habitants, et où l'on peut aller. */
function cachette(id: string, alea: Alea): Case | null {
  const k = monde.carte(id), foyers = k.groupes.map(g => g.maison), prises = [...foyers, ...k.pnj.map(p => p.case), ...k.passages.map(p => p.acces), ...k.sorties.flatMap(s => s.cases), k.depart];
  for (const [x, y] of alea.melange(foyers)) {
    const c = monde.caseLibre(k, [x, y], ([a, b]) => prises.some(([p, q]) => Math.abs(p - a) + Math.abs(q - b) < PRIME.ecartCases));
    if (c && Math.abs(c[0] - x) + Math.abs(c[1] - y) < 12 && monde.chemin(k, k.depart, c)) return c;
  }
  return null;
}
/** Où le chercher : une carte sauvage de son pays, que l'on peut atteindre. */
function repaire(compte: Compte, z: ZoneDef, alea: Alea): { carte: string; case: Case } | null {
  for (const carte of alea.melange(sauvages(z))) {
    const ou = accessible(compte, [carte]) ? cachette(carte, alea) : null;
    if (ou) return { carte, case: ou };
  }
  return null;
}
/** Colle les affiches du jour. L'affiche que suit la boussole reste au mur ; les autres s'en vont, réglées ou non.
 *  Le même jour, une place vide se remplit dès qu'on a vu un pays de plus : personne n'attend demain pour sa première affiche. */
export function collerAffiches(compte: Compte, d = new Date()): EtatPrimes | null {
  const avant = primes(compte), jour = horloge.jourReel(d);
  if (!compte.artisans.length || !affichesNeuves(compte, d)) return avant;
  const alea = aleaNeuf(compte, 'primes'), garde = primeSuivie(compte), avis: Avis[] = avant?.jour === jour ? [...avant.avis] : garde ? [garde] : [], deja = avis.length;
  // Ceux de la veille repassent rarement
  let l = candidats(compte, avis).map(valeur => ({ valeur, poids: avant?.avis.some(a => a.monstre === valeur.m) ? 0.1 : 1 }));
  while (avis.length < PRIME.affiches && l.length) {
    const x = alea.pondere(l)!, ou = repaire(compte, x.z, alea);
    l = l.filter(y => y.valeur !== x);
    if (ou) avis.push({ monstre: x.m, ...ou });
  }
  if (avant?.jour === jour && avis.length === deja) return avant;
  compte.monde.primes = { jour, avis, ...(garde ? { suivi: garde.monstre } : {}) };
  changement('primes');
  return compte.monde.primes;
}
/** La boussole mène à ce monstre, avant la quête ; null : elle revient à la quête. */
export function suivrePrime(compte: Compte, monstre: string | null): Resultat {
  const p = primes(compte), a = p?.avis.find(x => x.monstre === monstre);
  if (!p || (monstre && !a)) return refus('Cette affiche n\'est plus au mur.');
  if (a?.fait) return refus('Affaire réglée : la prime est touchée.');
  if (a) { p.suivi = a.monstre; if (compte.monde.chasse) compte.monde.chasse.suivie = false; laisserLeRepere(compte); } else delete p.suivi;
  changement('primes');
  return { ok: true };
}
/** Où mène la boussole : à sa carte, puis à lui. */
export function capDesPrimes(compte: Compte, ici: string): Cap | null {
  const a = primeSuivie(compte), route = a && a.carte !== ici ? monde.route(compte, ici, [a.carte]) : null;
  return a && (route || a.carte === ici) ? { quete: null, etat: 'prime', cible: { cartes: [a.carte], monstres: [a.monstre] }, route } : null;
}

// ---------------------------------------------------------------------------------------------------------------------
// La prime
// ---------------------------------------------------------------------------------------------------------------------

/** L'affiche de ce groupe, si c'en est une. */
export const avisDuGroupe = (compte: Compte, carte: string, uid: string | undefined): Avis | null => {
  const [place, monstre] = uid?.split('.') ?? [];
  return place === PRIME.place ? primes(compte)?.avis.find(a => a.monstre === monstre && a.carte === carte && !a.fait) ?? null : null;
};
export const cestUnePrime = (compte: Compte, c: Pick<ContexteCombat, 'special' | 'groupe' | 'carteId'>): Avis | null => (c.special ? null : avisDuGroupe(compte, c.carteId, c.groupe));
/** Affaire réglée. */
export function reglerPrime(compte: Compte, a: Avis, dire: (e: EvenementJeu) => void): void {
  const p = primes(compte)!;
  a.fait = true;
  if (p.suivi === a.monstre) delete p.suivi;
  changement('primes');
  dire({ type: 'compteur', compteur: 'primes', n: 1 });
  if (p.avis.length >= PRIME.affiches && p.avis.every(x => x.fait)) dire({ type: 'compteur', compteur: 'primes-du-jour', n: 1 });
}

// Le Comptoir de Grand-Étal, hors ligne : des artisans simulés achètent et vendent. Tout suit le temps de jeu, jamais l'horloge du téléphone.
import { D } from '../donnees';
import { creerAlea } from '../noyau/alea';
import { JOURNEE, horloge } from '../noyau/horloge';
import { nombre, pluriel } from '../noyau/textes';
import type { Resultat } from '../types/api';
import type { ObjetDef } from '../types/contenu';
import type { Annonce, Artisan, Compte, InstanceObjet } from '../types/etat';
import { ajouterDuJour, duJour } from './commerce';
import { COMPTOIR } from './constantes';
import { recevoir, signalerPour } from './evenements';
import { creerObjets, defObjet, mettreAuSac, objet, prixObjet, sortir } from './objets';
import { QUANTITE_INVALIDE, borner, entier, graineNeuve, quantite, refus } from './outils';
import { annoncer, changement, grouper } from './signaux';

/** `interet` : l'attention déjà attirée ; l'annonce part quand elle atteint l'envie (tirée avec son uid) du premier acheteur. */
type AnnonceSuivie = Annonce & { interet?: number };

// ---------------------------------------------------------------------------------------------------------------------
// Les cours
// ---------------------------------------------------------------------------------------------------------------------

const seVend = (def: ObjetDef | null): def is ObjetDef => !!def && def.prix > 0 && def.type !== 'quete';
/** Une vague douce, propre à chaque objet, entre − 1 et 1 : un point par jour de jeu. */
function vague(ref: string, temps: number): number {
  const t = temps / JOURNEE, jour = Math.floor(t), f = t - jour, s = f * f * (3 - 2 * f), v = (j: number) => creerAlea(`cours/${ref}/${j}`).suivant() * 2 - 1;
  return v(jour) * (1 - s) + v(jour + 1) * s;
}
const recul = (compte: Compte, temps: number): number => 0.5 ** ((temps - compte.monde.comptoir.dernierPassage) / JOURNEE);
/** L'offre et la demande : 1 à l'équilibre, où elle revient de moitié par jour de jeu. */
function pression(compte: Compte, ref: string, temps: number): number {
  const p = compte.monde.comptoir.cours[ref];
  return p === undefined ? 1 : borner(1 + (p - 1) * recul(compte, temps), COMPTOIR.pression.min, COMPTOIR.pression.max);
}
/** Ce qui s'échange d'ordinaire en un jour : vendre ou acheter autant fait bouger le cours d'un quart. */
const VOLUME: Record<ObjetDef['type'], number> = { ressource: 100, consommable: 50, epice: 12, cle: 8, equipement: 3, divers: 50, quete: 1 };
function pousser(compte: Compte, def: ObjetDef, n: number, temps: number): void {
  const p = borner(pression(compte, def.id, temps) + COMPTOIR.pression.parOffre * n / VOLUME[def.type], COMPTOIR.pression.min, COMPTOIR.pression.max);
  compte.monde.comptoir.cours[def.id] = 1 + (p - 1) / recul(compte, temps);
}
function coursA(compte: Compte, ref: string, temps: number): number {
  const def = defObjet(ref);
  return seVend(def) ? Math.max(1, Math.round(def.prix * COMPTOIR.niveau * (1 + COMPTOIR.oscillation * vague(ref, temps)) * pression(compte, ref, temps))) : 0;
}
/** Le cours d'un exemplaire précis : un bon jet vaut plus. */
const coursDe = (compte: Compte, inst: InstanceObjet, temps: number): number => coursA(compte, inst.ref, temps) * prixObjet(inst) / Math.max(1, objet(inst.ref).prix);

/** Attente moyenne d'un acheteur, en secondes de jeu : elle monte comme la puissance quatrième du prix. */
function attente(compte: Compte, inst: InstanceObjet, prix: number, temps: number): number {
  const cherete = prix / inst.n / Math.max(0.5, coursDe(compte, inst, temps));
  return COMPTOIR.attente[objet(inst.ref).type] * cherete ** 4 * (1 + Math.log2(inst.n) / 2);
}
const envie = (a: Annonce): number => -Math.log(1 - creerAlea(`acheteur/${a.uid}`).suivant());
const net = (prix: number): number => prix - Math.ceil(prix * COMPTOIR.taxe);

/** `annonces` : les siennes, avec ce qu'elles rapportent (taxe ôtée) et l'attente moyenne au cours du moment. */
export function comptoir(compte: Compte): { cours: (ref: string) => number; annonces: (Annonce & { net: number; attente: number })[] } {
  const temps = compte.monde.temps;
  return {
    cours: ref => coursA(compte, ref, temps),
    annonces: compte.monde.comptoir.annonces.map(a => ({ ...a, net: net(a.prix), attente: a.vendu === undefined ? Math.round(attente(compte, a.objet, a.prix, temps)) : 0 }))
  };
}

// ---------------------------------------------------------------------------------------------------------------------
// Vendre
// ---------------------------------------------------------------------------------------------------------------------

/** Le prix que demanderait un vendeur ordinaire pour n exemplaires. */
export const prixConseille = (compte: Compte, inst: InstanceObjet, n = 1): number => Math.max(1, Math.round(coursDe(compte, inst, compte.monde.temps) * n));
const enVente = (compte: Compte): AnnonceSuivie[] => compte.monde.comptoir.annonces.filter(a => a.vendu === undefined);

/** `prix` : pour le lot entier. La taxe de 2 % n'est prise que si le lot se vend. */
export function mettreEnVente(compte: Compte, artisan: Artisan, uid: string, n: number, prix: number): Resultat {
  const inst = artisan.sac.find(o => o.uid === uid), def = inst ? defObjet(inst.ref) : null, combien = quantite(n);
  if (!inst) return refus('Cet objet n\'est pas dans ton sac.');
  if (!combien) return refus(QUANTITE_INVALIDE);
  if (inst.n < combien) return refus(`Tu n'en as que ${nombre(inst.n)}.`);
  if (def?.type === 'quete') return refus('Un objet de quête ne se vend pas.');
  if (!seVend(def)) return refus('Personne ne veut acheter cet objet.');
  if (!entier(prix, 0) || entier(prix, 0) !== prix) return refus('Le prix doit être un nombre entier de Blé, à partir de 1.');
  if (enVente(compte).length >= COMPTOIR.annoncesMax) return refus(`Ton étal est plein : ${COMPTOIR.annoncesMax} annonces au plus.`);
  const conseille = prixConseille(compte, inst, combien);
  if (prix > Math.max(conseille * COMPTOIR.tropCher, combien)) return refus(`À ce prix, personne n'achètera : le cours est de ${nombre(conseille)} Blé.`);
  tournerComptoir(compte);
  const numero = (compte.compteurs['annonces'] = entier(compte.compteurs['annonces'], 0) + 1);
  compte.monde.comptoir.annonces.push({ uid: `annonce-${numero}`, objet: sortir(artisan.sac, uid, combien)!, prix, misEnVente: compte.monde.temps });
  changement('comptoir', artisan);
  return { ok: true };
}
/** Retire une annonce : l'objet revient au sac ; si elle est déjà vendue, elle quitte juste la liste. */
export function retirerAnnonce(compte: Compte, artisan: Artisan, uid: string): Resultat {
  const c = compte.monde.comptoir, a = c.annonces.find(x => x.uid === uid);
  if (!a) return refus('Cette annonce n\'existe plus.');
  if (a.vendu === undefined && !mettreAuSac(compte, artisan, a.objet, false)) return refus('Cet objet n\'existe plus.');
  c.annonces = c.annonces.filter(x => x !== a);
  changement('comptoir', artisan);
  return { ok: true };
}

/** Le temps passé, par tranches : assez fines pour suivre les cours, jamais plus de 400 même après une longue absence. */
const TRANCHE = { min: 60, max: 400 };
/** Fait vivre le Comptoir depuis le dernier passage. Le Blé des ventes, taxe ôtée, attend au garde-manger. */
export function tournerComptoir(compte: Compte): { uid: string; prix: number }[] {
  const c = compte.monde.comptoir, fin = compte.monde.temps, ventes: { uid: string; prix: number }[] = [];
  if (!(c.dernierPassage < fin)) { c.dernierPassage = fin; return ventes; }
  const pas = Math.max(TRANCHE.min, (fin - c.dernierPassage) / TRANCHE.max);
  let ouvertes = enVente(compte);
  for (let t = c.dernierPassage; t < fin && ouvertes.length; t += pas) {
    const suite = Math.min(fin, t + pas);
    for (const a of ouvertes) {
      const duree = suite - Math.max(t, a.misEnVente);
      if (duree <= 0) continue;
      a.interet = (a.interet ?? 0) + duree / Math.max(1, attente(compte, a.objet, a.prix, (t + suite) / 2));
      if (a.interet < envie(a)) continue;
      a.vendu = suite;
      ventes.push({ uid: a.uid, prix: net(a.prix) });
      const def = defObjet(a.objet.ref);
      if (def) pousser(compte, def, -a.objet.n, suite);
    }
    ouvertes = ouvertes.filter(a => a.vendu === undefined);
  }
  for (const ref of Object.keys(c.cours)) {
    const p = pression(compte, ref, fin);
    if (Math.abs(p - 1) < 0.005) delete c.cours[ref]; else c.cours[ref] = p;
  }
  c.dernierPassage = fin;
  c.annonces = c.annonces.filter(a => a.vendu === undefined || fin - a.vendu < COMPTOIR.historique);
  if (ventes.length) grouper('comptoir', () => {
    const total = ventes.reduce((s, v) => s + v.prix, 0), seule = ventes.length === 1 ? c.annonces.find(a => a.uid === ventes[0]!.uid) : undefined;
    compte.gardeManger.ble += total;
    changement('comptoir');
    // L'étal est celui de tout le compte : la vente compte pour chacun de ses artisans
    for (const v of ventes) signalerPour(compte, compte.artisans, { type: 'vente', ble: v.prix });
    annoncer(`${seule ? `« ${objet(seule.objet.ref).nom} » vendu` : `${pluriel(ventes.length, 'vente')}`} au Comptoir : ${nombre(total)} Blé t'attendent au garde-manger.`, 'butin');
  });
  return ventes;
}

// ---------------------------------------------------------------------------------------------------------------------
// Acheter
// ---------------------------------------------------------------------------------------------------------------------

const cleAchats = (ref: string): string => `achats:${ref}`;
/** Ce que les autres artisans ont mis en vente aujourd'hui, moins ce qu'on a déjà pris. */
function offre(compte: Compte, def: ObjetDef): number {
  if (!seVend(def) || def.equipement?.qualite === 'boss' || def.equipement?.qualite === 'feve') return 0;
  const a = creerAlea(`offre/${def.id}/${horloge.jour(compte.monde.temps)}`), rare = def.sousType === 'boss';
  const n = rare ? (a.chance(0.3) ? a.entier(1, 2) : 0) : def.type === 'equipement' ? (a.chance(0.4) ? a.entier(1, 2) : 0)
    : def.type === 'ressource' ? a.entier(15, 90) : def.type === 'epice' ? a.entier(0, 4) : def.type === 'cle' ? a.entier(0, 2) : a.entier(5, 40);
  return Math.max(0, n - duJour(compte, cleAchats(def.id)));
}
const prixAchat = (compte: Compte, ref: string): number => Math.ceil(coursA(compte, ref, compte.monde.temps) * COMPTOIR.marge);

/** Tout ce qu'on peut acheter aujourd'hui, jusqu'à dix niveaux au-dessus du meilleur artisan du compte. */
export function articlesDuComptoir(compte: Compte): { objet: ObjetDef; prix: number; stock: number }[] {
  const niveau = Math.max(1, ...compte.artisans.map(a => a.niveau)) + 10;
  return D.tout.objets.filter(d => d.niveau <= niveau).map(d => ({ objet: d, prix: 0, stock: offre(compte, d) })).filter(a => a.stock > 0)
    .map(a => ({ ...a, prix: prixAchat(compte, a.objet.id) })).sort((a, b) => a.objet.nom.localeCompare(b.objet.nom, 'fr'));
}
export function acheterAuComptoir(compte: Compte, artisan: Artisan, ref: string, n: number): Resultat {
  const def = defObjet(ref), combien = quantite(n);
  if (!combien) return refus(QUANTITE_INVALIDE);
  tournerComptoir(compte);
  const stock = def ? offre(compte, def) : 0;
  if (!def || !stock) return refus('Personne ne vend cet objet aujourd\'hui.');
  if (stock < combien) return refus(`Il n'y en a que ${nombre(stock)} en vente aujourd'hui.`);
  const cout = prixAchat(compte, ref) * combien;
  if (artisan.ble < cout) return refus(`Il faut ${nombre(cout)} Blé, tu en as ${nombre(artisan.ble)}.`);
  return grouper('comptoir', () => {
    artisan.ble -= cout;
    ajouterDuJour(compte, cleAchats(ref), combien);
    pousser(compte, def, combien, compte.monde.temps);
    recevoir(compte, artisan, creerObjets(ref, combien, graineNeuve(compte, `comptoir/${ref}`)));
    changement('comptoir', artisan);
    signalerPour(compte, [artisan], { type: 'compteur', compteur: 'achats', n: 1 });
    return { ok: true };
  });
}

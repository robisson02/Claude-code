// Les boutiques des marchands et le garde-manger partagé par les artisans du compte.
import { contenuCourant } from '../donnees';
import { horloge } from '../noyau/horloge';
import { nombre, somme } from '../noyau/textes';
import type { Resultat } from '../types/api';
import type { BoutiqueDef, ObjetDef } from '../types/contenu';
import type { Artisan, Compte, InstanceObjet } from '../types/etat';
import { artisanActif } from './compte';
import { expliquer } from './conditions';
import { RACHAT } from './constantes';
import { recevoir, signalerPour } from './evenements';
import { voletsBaisses } from './implantation';
import { compter, consommer, creerObjets, defObjet, mettreAuSac, prixObjet, ranger, sortir } from './objets';
import { QUANTITE_INVALIDE, compteCourant, entier, quantite, refus } from './outils';
import { changement, grouper } from './signaux';

// ---------------------------------------------------------------------------------------------------------------------
// Compter par jour de jeu
// ---------------------------------------------------------------------------------------------------------------------

const PAR_JOUR = 10_000;
/** Un compteur qui repart de zéro chaque jour de jeu : jour × 10 000 + nombre, dans un seul nombre. */
export function duJour(compte: Compte, cle: string): number {
  const v = entier(compte.compteurs[cle], 0);
  return Math.floor(v / PAR_JOUR) === horloge.jour(compte.monde.temps) ? v % PAR_JOUR : 0;
}
export function ajouterDuJour(compte: Compte, cle: string, n: number): void {
  compte.compteurs[cle] = horloge.jour(compte.monde.temps) * PAR_JOUR + Math.min(PAR_JOUR - 1, duJour(compte, cle) + n);
}

// ---------------------------------------------------------------------------------------------------------------------
// Boutiques
// ---------------------------------------------------------------------------------------------------------------------

export interface Article { objet: ObjetDef; prix: number; stock: number | null; possible: boolean; raison?: string }
const cleStock = (boutique: string, ref: string): string => `stock:${boutique}:${ref}`;
/** Ce que l'on a pour payer ici : du Blé, ou l'objet qui sert de monnaie à ce marchand. */
const enPoche = (b: BoutiqueDef, artisan: Artisan): number => (b.monnaie ? compter(artisan, b.monnaie) : artisan.ble);
const PAS_ASSEZ = (b: BoutiqueDef, cout: number, a: number): string => `Il faut ${somme(cout, b.monnaie && defObjet(b.monnaie)?.nom)}, tu en as ${nombre(a)}.`;

function etal(b: BoutiqueDef, compte: Compte | null, artisan: Artisan | null): Article[] {
  const volets = compte && artisan ? voletsBaisses(compte, artisan, b.id) : null;
  return b.articles.flatMap(a => {
    const def = defObjet(a.objet), prix = entier(a.prix ?? def?.prix, 0);
    if (!def || !prix) return [];
    const stock = a.stock ? Math.max(0, a.stock - (compte ? duJour(compte, cleStock(b.id, a.objet)) : 0)) : null;
    const raison = volets ?? (compte && artisan ? expliquer(a.condition, compte, artisan) : null) ?? (stock === 0 ? 'Tout est vendu. Le marchand en aura d\'autres demain.' : null)
      ?? (artisan && enPoche(b, artisan) < prix ? PAS_ASSEZ(b, prix, enPoche(b, artisan)) : null);
    return [{ objet: def, prix, stock, possible: !raison, ...(raison ? { raison: refus(raison).raison } : {}) }];
  });
}
/** L'étal d'un marchand, vu par l'artisan qui mène. Une boutique inconnue est fermée, sans erreur. */
export function boutique(id: string): { nom: string; articles: Article[]; rachete: string[] | 'tout'; /** Ce qui paie ici, à la place du Blé. */ monnaie?: ObjetDef } {
  const b = contenuCourant().boutiques.get(id), compte = compteCourant(), monnaie = b?.monnaie ? defObjet(b.monnaie) : null;
  if (!b) return { nom: 'Boutique fermée', articles: [], rachete: [] };
  return { nom: b.nom, articles: etal(b, compte, compte?.artisans.length ? artisanActif(compte) : null), rachete: b.rachete === 'tout' ? 'tout' : [...b.rachete], ...(monnaie ? { monnaie } : {}) };
}

export function acheter(compte: Compte, artisan: Artisan, id: string, ref: string, n: number): Resultat {
  const b = contenuCourant().boutiques.get(id), combien = quantite(n);
  if (!b) return refus('Cette boutique est fermée.');
  if (!combien) return refus(QUANTITE_INVALIDE);
  const a = etal(b, compte, artisan).find(x => x.objet.id === ref), condition = b.articles.find(x => x.objet === ref)?.condition;
  if (!a) return refus('Ce marchand ne vend pas cet objet.');
  const non = voletsBaisses(compte, artisan, id) ?? expliquer(condition, compte, artisan);
  if (non) return refus(non);
  if (a.stock !== null && a.stock < combien) return refus(a.stock ? `Il n'en reste que ${a.stock} aujourd'hui.` : a.raison!);
  const cout = a.prix * combien;
  if (enPoche(b, artisan) < cout) return refus(PAS_ASSEZ(b, cout, enPoche(b, artisan)));
  return grouper('achat', () => {
    if (b.monnaie) consommer(artisan, b.monnaie, cout); else artisan.ble -= cout;
    if (a.stock !== null) ajouterDuJour(compte, cleStock(id, ref), combien);
    recevoir(compte, artisan, creerObjets(ref, combien));
    changement('achat', artisan);
    signalerPour(compte, [artisan], { type: 'compteur', compteur: 'achats', n: 1 });
    return { ok: true };
  });
}

/** Ce qu'un marchand donne d'un exemplaire : 20 % de sa valeur, 1 Blé au moins ; 0 s'il n'en veut pas. */
export function prixDeRachat(inst: InstanceObjet): number {
  const valeur = defObjet(inst.ref)?.type === 'quete' ? 0 : prixObjet(inst);
  return valeur > 0 ? Math.max(1, Math.floor(valeur * RACHAT)) : 0;
}
export function vendre(compte: Compte, artisan: Artisan, uid: string, n: number): { ok: boolean; raison?: string; ble?: number } {
  const inst = artisan.sac.find(o => o.uid === uid), combien = quantite(n);
  if (!inst) return refus('Cet objet n\'est pas dans ton sac.');
  if (!combien) return refus(QUANTITE_INVALIDE);
  if (inst.n < combien) return refus(`Tu n'en as que ${nombre(inst.n)}.`);
  const unite = prixDeRachat(inst);
  if (!unite) { const def = defObjet(inst.ref); return refus(def?.type === 'quete' ? 'Un objet de quête ne se vend pas.' : def?.equipement?.qualite === 'metier' ? 'Le cadeau d\'un maître ne se vend pas.' : 'Personne ne veut acheter cet objet.'); }
  return grouper('vente', () => {
    const ble = unite * combien;
    sortir(artisan.sac, uid, combien);
    artisan.ble += ble;
    changement('vente', artisan);
    signalerPour(compte, [artisan], { type: 'vente', ble });
    return { ok: true, ble };
  });
}

// ---------------------------------------------------------------------------------------------------------------------
// Garde-manger
// ---------------------------------------------------------------------------------------------------------------------

export function deposer(compte: Compte, artisan: Artisan, uid: string, n: number): Resultat {
  const inst = artisan.sac.find(o => o.uid === uid), combien = quantite(n);
  if (!inst) return refus('Cet objet n\'est pas dans ton sac.');
  if (!combien) return refus(QUANTITE_INVALIDE);
  if (inst.n < combien) return refus(`Tu n'en as que ${nombre(inst.n)}.`);
  if (!defObjet(inst.ref)) return refus('Cet objet n\'existe plus.');
  ranger(compte.gardeManger.objets, sortir(artisan.sac, uid, combien)!);
  changement('garde-manger', artisan);
  return { ok: true };
}
export function reprendre(compte: Compte, artisan: Artisan, uid: string, n: number): Resultat {
  const inst = compte.gardeManger.objets.find(o => o.uid === uid), combien = quantite(n);
  if (!inst) return refus('Cet objet n\'est pas dans le garde-manger.');
  if (!combien) return refus(QUANTITE_INVALIDE);
  if (inst.n < combien) return refus(`Il n'y en a que ${nombre(inst.n)}.`);
  if (!defObjet(inst.ref)) return refus('Cet objet n\'existe plus.');
  return grouper('garde-manger', () => {
    mettreAuSac(compte, artisan, sortir(compte.gardeManger.objets, uid, combien)!, false);
    changement('garde-manger', artisan);
    // Un objet de quête repris compte pour la quête.
    signalerPour(compte, [artisan], { type: 'objet-obtenu', objet: inst.ref, n: combien });
    return { ok: true };
  });
}
export function deposerBle(compte: Compte, artisan: Artisan, n: number): Resultat {
  const ble = entier(n, 0);
  if (!ble || ble !== n) return refus(QUANTITE_INVALIDE);
  if (artisan.ble < ble) return refus(`Tu n'as que ${nombre(artisan.ble)} Blé.`);
  artisan.ble -= ble;
  compte.gardeManger.ble += ble;
  changement('garde-manger', artisan);
  return { ok: true };
}
export function reprendreBle(compte: Compte, artisan: Artisan, n: number): Resultat {
  const ble = entier(n, 0);
  if (!ble || ble !== n) return refus(QUANTITE_INVALIDE);
  if (compte.gardeManger.ble < ble) return refus(`Le garde-manger n'a que ${nombre(compte.gardeManger.ble)} Blé.`);
  compte.gardeManger.ble -= ble;
  artisan.ble += ble;
  changement('garde-manger', artisan);
  return { ok: true };
}

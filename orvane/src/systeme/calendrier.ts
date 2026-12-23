// La Commande du jour : la seule chose, avec les sauvegardes, qui suit la vraie date. Chaque date ne se livre qu'une fois,
// donc avancer ou reculer l'horloge du téléphone ne double rien et ne bloque rien.
import { D } from '../donnees';
import { creerAlea } from '../noyau/alea';
import { horloge } from '../noyau/horloge';
import { nombre } from '../noyau/textes';
import type { Resultat } from '../types/api';
import type { JourCalendrier, ObjetDef } from '../types/contenu';
import type { Artisan, Compte } from '../types/etat';
import { COMMANDE_DU_JOUR, PAIN_DE_ROUTE } from './constantes';
import { xpCombat } from './courbes';
import { signalerPour } from './evenements';
import { gagnerXp, xpRecue } from './niveaux';
import { compter, consommer, defObjet, objet } from './objets';
import { refus } from './outils';
import { annoncer, changement, grouper } from './signaux';

const PREFIXE = 'commande-du-jour:';
const deux = (n: number): string => String(n).padStart(2, '0');
const cle = (d: Date): string => `${PREFIXE}${d.getFullYear()}-${deux(d.getMonth() + 1)}-${deux(d.getDate())}`;

const BONUS: JourCalendrier['bonus'][] = [{ type: 'xp', pct: 20 }, { type: 'ble', pct: 25 }, { type: 'recolte', pct: 50 }, { type: 'butin', pct: 20 }];
/** La fiche du jour, ou une commande ordinaire si le calendrier n'a pas ce jour (ou plus cet objet). */
export function ficheDuJour(d: Date = new Date()): JourCalendrier {
  const jour = horloge.jourReel(d), fiche = D.calendrier.find(j => j.jour === jour);
  if (fiche && defObjet(fiche.objet)) return fiche;
  const alea = creerAlea(`calendrier/${jour}`), simples = D.tout.objets.filter(o => (o.type === 'ressource' && o.sousType !== 'boss') || o.type === 'consommable').sort((a, b) => a.id.localeCompare(b.id));
  const o = alea.choix(simples.filter(x => x.niveau <= 30)) ?? alea.choix(simples);
  return {
    jour, fete: fiche?.fete ?? 'Jour de marché', texte: fiche?.texte ?? 'Pas de fête aujourd\'hui, mais les étals ont toujours besoin de quelque chose.',
    objet: o?.id ?? PAIN_DE_ROUTE, n: alea.entier(2, 5), bonus: fiche?.bonus ?? alea.choix(BONUS)!
  };
}

export function commandeDuJour(compte: Compte, d: Date = new Date()): { jour: number; fete: string; texte: string; objet: ObjetDef; n: number; faite: boolean; bonus: JourCalendrier['bonus']; ble: number } {
  const f = ficheDuJour(d), def = objet(f.objet);
  return { jour: f.jour, fete: f.fete, texte: f.texte, objet: def, n: f.n, faite: !!compte.compteurs[cle(d)], bonus: f.bonus, ble: Math.round(def.prix * f.n * COMMANDE_DU_JOUR.ble) };
}
/** Le bonus gagné en livrant la commande, jusqu'à la fin de cette date. */
export const bonusDuJour = (compte: Compte, d: Date = new Date()): JourCalendrier['bonus'] | null => (compte.compteurs[cle(d)] ? ficheDuJour(d).bonus : null);

const EFFETS: Record<JourCalendrier['bonus']['type'], string> = { xp: 'd\'XP', ble: 'de Blé', recolte: 'de récolte', butin: 'de Ristourne' };
export function livrerCommande(compte: Compte, artisan: Artisan, d: Date = new Date()): Resultat & { ble?: number; xp?: number } {
  const c = commandeDuJour(compte, d);
  if (c.faite) return refus('La Commande du jour est déjà livrée. Une autre arrive demain.');
  const manque = c.n - compter(artisan, c.objet.id);
  if (manque > 0) return refus(`Il manque ${nombre(manque)} × « ${c.objet.nom} » dans ton sac.`);
  return grouper('commande-du-jour', () => {
    consommer(artisan, c.objet.id, c.n);
    // Les gains d'abord : le bonus du jour commence après la livraison.
    const xp = xpRecue(compte, COMMANDE_DU_JOUR.combats * xpCombat(artisan.niveau));
    compte.compteurs[cle(d)] = 1;
    compte.monde.commandeDuJour = { jour: c.jour, faite: true };
    const dates = Object.keys(compte.compteurs).filter(k => k.startsWith(PREFIXE)).sort();
    for (const k of dates.slice(0, Math.max(0, dates.length - COMMANDE_DU_JOUR.joursGardes))) delete compte.compteurs[k];
    artisan.ble += c.ble;
    changement('commande-du-jour', artisan);
    gagnerXp(compte, artisan, xp);
    signalerPour(compte, [artisan], { type: 'compteur', compteur: 'commandes-du-jour', n: 1 });
    annoncer(`Commande du jour livrée : + ${c.bonus.pct} % ${EFFETS[c.bonus.type]} jusqu'à ce soir !`, 'succes');
    return { ok: true, ble: c.ble, xp };
  });
}

// Les mots du combat : ce que veut dire un état, le nom d'une caractéristique, en langage de cuisine.
import type { CaracBonus, EtatId } from '../../types/contenu';

export const SENS_ETATS: Record<EtatId, string> = {
  brule: 'perd des Victuailles au début de son tour', ramolli: 'perd des Pas', enracine: 'ne peut pas marcher', plante: 'ne peut pas être poussé', glissant: 'sort du contact sans rien perdre',
  derobe: 'invisible pour l’autre camp', nappe: 'protégé par un glaçage', fume: 'frappe moins fort', attendri: 'craint davantage les coups', affine: 'les effets du Fromagicien se renforcent',
  feve: 'porte la fève', 'maree-haute': '+ 2 de Rayon', 'maree-basse': '+ 20 % de dégâts', etourdi: 'passe son tour', invulnerable: 'rien ne le blesse', silence: 'ne peut plus lancer de sorts',
  marque: 'visé en premier', pesant: 'ne peut ni bondir ni être déplacé', aveugle: 'voit moins loin'
};
export const ETATS_BONS: readonly EtatId[] = ['plante', 'glissant', 'derobe', 'nappe', 'maree-haute', 'maree-basse', 'invulnerable'];

export const NOMS_CARACS: Record<CaracBonus, string> = {
  levure: 'Levure', rayon: 'Rayon', pas: 'Pas', cm: 'CM', conservation: 'Conservation', coupDeMaitre: 'Coup de maître', rideau: 'Rideau', fauxFuyant: 'Faux-fuyant', ouverture: 'Ouverture',
  degatsPct: 'dégâts', remontant: 'Remontant'
};
const EN_POUR_CENT: readonly CaracBonus[] = ['degatsPct', 'conservation', 'coupDeMaitre'];

export const signe = (n: number): string => (n < 0 ? `−${Math.abs(n)}` : `+${n}`);
/** « +2 Pas », « +20 % dégâts ». */
export const texteBonus = (carac: CaracBonus, valeur: number): string => `${signe(valeur)}${EN_POUR_CENT.includes(carac) ? ' %' : ''} ${NOMS_CARACS[carac]}`;
export const tours = (n: number): string => (n > 0 ? `${n} t.` : '');

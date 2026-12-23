// Le banc d'essai : un vrai petit combat contre un mannequin. On lui demande les chiffres d'un sort, sans rien recalculer ici.
import { systeme } from '../../../systeme';
import { combat, deriverArtisan } from '../../../combat';
import { E, type Acteur, type Etat } from '../../../combat/interne';
import type { ArtisanCombat, CarteCombat } from '../../../combat/types';
import type { Case, ClasseId } from '../../../types/commun';
import type { MonstreDef } from '../../../types/contenu';
import type { Artisan } from '../../../types/etat';

export interface Banc {
  etat: Etat;
  /** Celui qui lance, sans état ni bonus. */
  moi: Acteur;
  /** Un ennemi ordinaire : aucune Conservation. */
  cible: Acteur;
  niveau: number;
}

const COTE = 7, colonne = (x: number): Case[] => Array.from({ length: COTE }, (_, y) => [x, y]);
const CARTE: CarteCombat = { nom: 'Banc d’essai', lignes: Array.from({ length: COTE }, () => '.'.repeat(COTE)), departs: [{ artisans: colonne(0), monstres: colonne(COTE - 1) }] };
const MANNEQUIN: MonstreDef = {
  id: 'mannequin', nom: 'Mannequin', zone: null, niveaux: [1, 200], role: 'sbire', comportement: 'colle', famille: 'mannequin', multiplicateurs: { victuailles: 1, degats: 1 }, cm: 0, pas: 0,
  ouverture: 0, rideau: 0, fauxFuyant: 0, conservation: {}, sorts: [], butin: [], xp: 0, ble: 0, dessin: '', texte: ''
};
/** Un débutant sans équipement ni points placés : pour montrer les sorts d'une classe qu'on ne joue pas. */
function debutant(classe: ClasseId, niveau: number): ArtisanCombat {
  const s = deriverArtisan({ niveau });
  return { id: 'essai', nom: 'Essai', classe, niveau: s.niveau, victuaillesMax: s.victuailles, victuailles: s.victuailles, cm: s.cm, pas: s.pas, affinites: s.affinites, carac: s.carac, conservation: s.conservation, sorts: [], controle: 'joueur', objets: {} };
}

/** `a` : l'artisan dont on veut les chiffres ; à défaut, un débutant de cette classe. */
export function banc(a: Artisan | null, secours: { classe: ClasseId; niveau: number } = { classe: 'levainqueur', niveau: 1 }): Banc {
  const etat = E(combat.creerCombat({
    carte: CARTE, artisans: [a ? systeme.preparerCombat(a, 'joueur') : debutant(secours.classe, secours.niveau)], monstres: [combat.instancierMonstre(MANNEQUIN, a?.niveau ?? secours.niveau, 'mannequin')],
    graine: 1, options: { minuteur: false, commande: 'aucune' }
  }));
  const moi = etat.combattants.find(c => c.genre === 'artisan')!, cible = etat.combattants.find(c => c.genre === 'monstre')!;
  moi.case ??= [0, 3];
  // La Marée va et vient à chaque tour : les chiffres sont donnés sans elle.
  moi.etats = [];
  return { etat, moi, cible, niveau: moi.niveau };
}

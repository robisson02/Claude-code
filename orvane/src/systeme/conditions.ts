// Les conditions du contenu (quêtes, dialogues, passages, boutiques) : vraies ou non, et pourquoi non.
import { D } from '../donnees';
import { horloge } from '../noyau/horloge';
import type { Condition } from '../types/contenu';
import type { Artisan, Compte } from '../types/etat';
import { pieces } from './caracteristiques';
import { nomClasse } from './equipement';
import { niveauMetier, nomMetier } from './metiers';
import { compter, objet } from './objets';
import { enumerer } from './outils';

export const zoneDeCarte = (carte: string): string | null => (D.existe('carte', carte) ? D.carte(carte).zone : null);
export const nomZone = (id: string): string => (D.existe('zone', id) ? D.zone(id).nom : 'une zone inconnue');
/** Exemplaires au sac ou portés. */
export const possede = (artisan: Artisan, ref: string): number => compter(artisan, ref) + pieces(artisan.equipement).filter(([, o]) => o.ref === ref).length;

/** Vrai sans condition. Une condition que le jeu ne connaît pas est fausse. */
export function evaluer(condition: Condition | undefined, compte: Compte, artisan: Artisan): boolean {
  if (!condition) return true;
  const c = condition;
  switch (c.type) {
    case 'niveau': return artisan.niveau >= (c.min ?? 1) && artisan.niveau <= (c.max ?? Infinity);
    case 'quete': {
      const q = artisan.quetes[c.quete];
      if (c.etat === 'jamais') return !q;
      return q?.etat === c.etat && (c.etat !== 'encours' || !c.etape || q.etape === c.etape);
    }
    case 'zone-liberee': return !!compte.monde.zonesLiberees[c.zone];
    case 'donjon': return !!compte.monde.donjonsFinis[c.donjon]?.fois;
    case 'objet': return possede(artisan, c.objet) >= (c.n ?? 1);
    case 'classe': return artisan.classe === c.classe;
    case 'metier': return niveauMetier(artisan, c.metier) >= c.niveau;
    case 'ble': return artisan.ble >= c.min;
    case 'four-allume': return compte.monde.fours.some(carte => zoneDeCarte(carte) === c.zone);
    case 'heure': {
      const h = horloge.heure(compte.monde.temps);
      return c.de <= c.a ? h >= c.de && h < c.a : h >= c.de || h < c.a;
    }
    case 'succes': return !!compte.succes[c.succes];
    case 'et': return c.conditions.every(x => evaluer(x, compte, artisan));
    case 'ou': return c.conditions.some(x => evaluer(x, compte, artisan));
    case 'non': return !evaluer(c.condition, compte, artisan);
    default: return false;
  }
}

/** Ce qui manque, en une phrase, ou null si la condition est remplie. */
export function expliquer(condition: Condition | undefined, compte: Compte, artisan: Artisan): string | null {
  if (evaluer(condition, compte, artisan)) return null;
  const c = condition!, quete = (id: string) => (D.existe('quete', id) ? `« ${D.quete(id).nom} »` : 'une autre quête');
  switch (c.type) {
    case 'niveau': return artisan.niveau < (c.min ?? 1) ? `Il faut être de niveau ${c.min}.` : `C'est réservé aux artisans de niveau ${c.max} ou moins.`;
    case 'quete':
      if (c.etat === 'faite') return `Il faut d'abord avoir fait la quête ${quete(c.quete)}.`;
      return c.etat === 'encours' ? `Il faut être en train de faire la quête ${quete(c.quete)}.` : `La quête ${quete(c.quete)} est déjà commencée.`;
    case 'zone-liberee': return `Il faut d'abord libérer cette zone : ${nomZone(c.zone)}.`;
    case 'donjon': return `Il faut d'abord aller au bout de ce donjon : ${D.existe('donjon', c.donjon) ? D.donjon(c.donjon).nom : 'un autre'}.`;
    case 'objet': return (c.n ?? 1) > 1 ? `Il faut ${c.n} exemplaires de cet objet : « ${objet(c.objet).nom} ».` : `Il faut avoir cet objet : « ${objet(c.objet).nom} ».`;
    case 'classe': return `C'est réservé à une classe : ${nomClasse(c.classe)}.`;
    case 'metier': return `Il faut le métier ${nomMetier(c.metier)} au niveau ${c.niveau}.`;
    case 'ble': return `Il faut avoir ${c.min} Blé.`;
    case 'four-allume': return `Il faut d'abord allumer le Four banal de cette zone : ${nomZone(c.zone)}.`;
    case 'heure': return `Reviens entre ${c.de} h et ${c.a} h.`;
    case 'succes': return `Il faut avoir le succès « ${D.tout.succes.find(s => s.id === c.succes)?.nom ?? 'demandé'} ».`;
    case 'et': return expliquer(c.conditions.find(x => !evaluer(x, compte, artisan)), compte, artisan);
    case 'ou': return enumerer(c.conditions.map(x => (expliquer(x, compte, artisan) ?? '').replace(/\.$/, '')).map((t, i) => (i ? t.charAt(0).toLowerCase() + t.slice(1) : t)), 'ou') + '.';
    case 'non': return 'Ce n\'est plus possible pour cet artisan.';
    default: return 'Ce n\'est pas possible pour le moment.';
  }
}

// Musiques et bruitages. Tout est fabriqué par le code, sauf les morceaux déposés dans public/ressources/musiques. Aucun appel
// n'échoue jamais : sans son, sans geste, sans navigateur, il ne se passe rien.
import { Ambiances, type Moment } from './ambiances';
import { effetPour } from './evenements';
import { MUSIQUES, NOMS_EFFETS, ficheEffet, type Famille, type NomAmbiance, type NomEffet, type NomMusique } from './manifeste';
import { Musique } from './musique';
import { Regie, type OptionsSon } from './regie';

export { effetPour } from './evenements';
export { GESTES, ambiancePour, pasPour } from './manifeste';
export type { Famille, Moment, NomAmbiance, NomEffet, NomMusique, OptionsSon };

const regie = new Regie(), ambiances = new Ambiances(regie), musique = new Musique(regie, ambiances);
regie.suiveurs.push(musique, ambiances);
/** Un nom connu est proposé par l'éditeur ; les autres passent aussi (le contenu est libre) et ne font qu'un avertissement. */
type Libre<T extends string> = T | (string & {});

let demandes = 0;
export const son = {
  /** Change de musique, en fondu ; null : silence. Le morceau de la zone reprend où il en était après un combat. */
  musique(id: Libre<NomMusique> | null): void { musique.changer(id); },
  /** Joue un bruitage (null : rien, pour enchaîner sur effetPour). `delai` en millisecondes, `hauteur` en demi-tons, `pan` de −1
   *  (gauche) à 1 (droite). */
  jouer(effet: Libre<NomEffet> | null, opts?: OptionsSon): void { if (effet !== null) { demandes++; regie.jouer(effet, opts); } },
  /** Combien de bruitages ont été demandés : l'interface sait ainsi qu'un toucher a déjà fait le sien. */
  demandes: (): number => demandes,
  /** Volumes de 0 à 1. */
  volumes(musique: number, sons: number): void { regie.volumes(musique, sons); },
  /** À appeler au tout début du jeu, avant la première image. Les navigateurs se taisent jusqu'au premier geste : le son l'attend, et
   *  fabrique ses bruitages d'avance. */
  debloquer(): void { regie.debloquer(); },
  /** Fond naturel, à bas volume : un nom d'ambiance ou un style de carte ; null : aucun. */
  ambiance(nom: Libre<NomAmbiance> | null): void { ambiances.demander(nom); },
  /** L'heure du monde change ce qu'on entend : oiseaux le jour, grillons et chouette le soir. */
  moment(m: Moment): void { ambiances.regler(m); },
  /** Fabrique d'avance, au calme, une famille de bruitages et la nappe du même nom : preparer('combat') avant un combat. */
  preparer(...quoi: readonly (Famille | NomMusique)[]): void {
    const noms: readonly string[] = quoi;
    regie.banque?.preparer(NOMS_EFFETS.filter(n => noms.includes(ficheEffet(n)!.famille)), true);
    if (regie.debloque) void musique.preparer(noms.filter((q): q is NomMusique => q in MUSIQUES));
  },
  /** Le bruit d'un événement de combat, ou null. */
  effetPour,
  /** Pour la page d'essai et les contrôles. */
  etat: () => ({ contexte: regie.ctx?.state ?? 'aucun', voix: [...regie.voix].map(v => v.nom), musique: musique.etat, ambiance: ambiances.enCours, memoire: regie.banque?.poids ?? 0 })
};
export type ModuleSon = typeof son;

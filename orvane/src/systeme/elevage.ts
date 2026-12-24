// L'élevage : les mascottes et les montures mangent les friandises de l'Éleveur. Elles grandissent cinq fois, et donnent un peu plus chaque fois.
import type { Artisan, Compte, InstanceObjet } from '../types/etat';
import type { ObjetDef } from '../types/contenu';
import { garderVictuailles, pieces } from './caracteristiques';
import { ELEVAGE } from './constantes';
import { signalerPour } from './evenements';
import { croissanceBete, defObjet, estBete, gainDesRepas, sortir, type Stats } from './objets';
import { quantite, refus } from './outils';
import { annoncer, changement, grouper } from './signaux';

/** Le nombre de friandises qui mène une bête à sa taille adulte. */
export const REPAS_MAX = ELEVAGE.repas.at(-1)!;

export interface Croissance {
  /** Friandises mangées, et le total qu'il faut. */
  mange: number; total: number;
  /** Combien de fois elle a grandi, sur combien ; et le nombre de repas où elle grandit. */
  fois: number; etapes: number; paliers: readonly number[];
  /** Friandises qui manquent avant la prochaine fois ; 0 : elle a fini de grandir. */
  reste: number;
  /** La part de l'étape en cours déjà mangée, de 0 à 1. */
  part: number;
  /** Ce que ses repas lui donnent aujourd'hui, et ce qu'ils lui donneront à la prochaine étape. */
  gain: Stats; bientot: Stats;
}
export function croissance(inst: InstanceObjet): Croissance {
  const mange = Math.min(REPAS_MAX, inst.repas ?? 0), fois = croissanceBete(inst), avant = ELEVAGE.repas[fois - 1] ?? 0, apres = ELEVAGE.repas[fois], etapes = ELEVAGE.repas.length;
  return {
    mange, total: REPAS_MAX, fois, etapes, paliers: ELEVAGE.repas, reste: apres === undefined ? 0 : apres - mange, part: apres === undefined ? 1 : (mange - avant) / (apres - avant),
    gain: gainDesRepas(inst), bientot: apres === undefined ? {} : gainDesRepas(inst, fois + 1)
  };
}

const convient = (def: ObjetDef | null, bete: ObjetDef): boolean => !!def?.repas && def.repas.jusqua >= bete.niveau;
/** Les friandises du sac que cette bête veut bien manger ; d'abord les plus simples, pour garder les autres. */
export const friandisesPour = (artisan: Artisan, inst: InstanceObjet): InstanceObjet[] => {
  const bete = defObjet(inst.ref);
  return bete && estBete(bete) ? artisan.sac.filter(o => convient(defObjet(o.ref), bete)).sort((a, b) => defObjet(a.ref)!.repas!.jusqua - defObjet(b.ref)!.repas!.jusqua || defObjet(a.ref)!.prix - defObjet(b.ref)!.prix) : [];
};
/** Les bêtes de l'artisan qui mangeraient cette friandise et peuvent encore grandir : celles qu'il porte d'abord. */
export function betesPour(artisan: Artisan, friandise: string): InstanceObjet[] {
  const def = defObjet(friandise);
  return [...pieces(artisan.equipement).map(([, o]) => o), ...artisan.sac].filter(o => { const b = defObjet(o.ref); return !!b && estBete(b) && convient(def, b) && (o.repas ?? 0) < REPAS_MAX; });
}

/** Donne `n` friandises à une bête, portée ou dans le sac (jamais plus qu'il n'en faut). `grandi` : elle vient de changer de taille. */
export function nourrir(compte: Compte, artisan: Artisan, bete: string, friandise: string, n = 1): { ok: boolean; raison?: string; mange?: number; grandi?: boolean } {
  const inst = artisan.sac.find(o => o.uid === bete) ?? pieces(artisan.equipement).find(([, o]) => o.uid === bete)?.[1], def = inst ? defObjet(inst.ref) : null;
  if (!inst || !def) return refus('Cette bête n\'est pas avec toi.');
  if (!estBete(def)) return refus('Seules les mascottes et les montures mangent des friandises.');
  if ((inst.repas ?? 0) >= REPAS_MAX) return refus(`« ${def.nom} » a fini de grandir. Une caresse suffira.`);
  const pile = artisan.sac.find(o => o.uid === friandise), plat = pile ? defObjet(pile.ref) : null;
  if (!pile || !plat?.repas) return refus('Choisis une friandise de ton sac.');
  if (plat.repas.jusqua < def.niveau) return refus(`« ${plat.nom} » plaît aux bêtes jusqu'au niveau ${plat.repas.jusqua}. Celle-ci est de niveau ${def.niveau}.`);
  const combien = Math.min(quantite(n) ?? 0, pile.n, REPAS_MAX - (inst.repas ?? 0));
  if (!combien) return refus('Il faut au moins une friandise.');
  return grouper('elevage', () => {
    const victuailles = garderVictuailles(artisan), avant = croissanceBete(inst);
    sortir(artisan.sac, friandise, combien);
    inst.repas = (inst.repas ?? 0) + combien;
    victuailles();
    const grandi = croissanceBete(inst) > avant, finie = inst.repas >= REPAS_MAX;
    if (grandi) annoncer(finie ? `« ${def.nom} » a fini de grandir !` : `« ${def.nom} » a grandi !`, 'succes');
    changement('elevage', artisan);
    signalerPour(compte, [artisan], { type: 'compteur', compteur: 'repas-donnes', n: combien });
    if (finie) signalerPour(compte, [artisan], { type: 'compteur', compteur: 'betes-grandies', n: 1 });
    return { ok: true, mange: combien, grandi };
  });
}

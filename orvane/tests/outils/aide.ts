// Ce que partagent les essais du montage et du validateur : les tables communes, et la zone modèle montée en mémoire.
import { join } from 'node:path';
import { dire } from '../../outils/montage/carnet';
import type { Communs } from '../../outils/montage/atelier';
import { monter, type Montage } from '../../outils/montage/monter';
import { lireCommuns } from '../../outils/monter-zones';
import { lireDonnees } from '../../outils/lib/fichiers';
import { DONNEES, lireJson } from '../../outils/lib/json';

export const MODELE = 'sables-d-olonne';
/** Une copie à abîmer sans crainte. Souple exprès : les essais y écrivent des bêtises. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Libre = any;
export const copie = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

const surDisque = lireCommuns(), brute = lireJson(join(DONNEES, 'fiches', `${MODELE}.json`)) as Libre;
/** Un boss écrit ici : les essais ne dépendent pas des équipes qui écrivent docs/boss/. */
export const BOSS: Libre = {
  element: 'T', faible: 'F', famille: 'momie', texte: 'Un rouleau oublié trois mille ans dans une pyramide.', repliques: ['Je ne lâche rien.'],
  sorts: ['Bande à la main | 3 cm, 1-2 : degats | Un coup de bande, collé bien à plat.', 'Tournée générale | 5 cm, soi, rond 2 sans-centre, relance 2 : degats | Il tourne, et ses bandes fouettent tout à deux cases.'],
  phases: [['Bien emballé', 'Il s\'attache à toi !', 'À trois bandes, te voilà collé.'], ['Déballage', 'Il part en lambeaux !', 'Il frappe plus large, mais encaisse plus mal.']],
  conseils: ['Reste à trois cases.'], defis: ['mecanique aucun-adherent', 'sans-element F', 'manches 10']
};
export const communs: Communs = { ...surDisque, fichesBoss: { sparadrap: { boss: BOSS } }, mecaniques: [...surDisque.mecaniques, 'sparadrap'] };
export const casting = (zone = MODELE) => communs.castings.find(k => k.zone === zone)!;
/** La fiche modèle, sans boss : il vient de docs/boss/, ici de BOSS. */
export const fiche = (): Libre => { const f = copie(brute); delete f.boss; return f; };
export const monterModele = (f: Libre = fiche(), c: Communs = communs): Montage => monter(casting(), f, c);

/** « champ : message », sans la correction : ce qu'un auteur lit d'abord. */
export const fautes = (m: Montage): string[] => m.carnet.fautes.map(r => `${r.champ} : ${r.message}`);
export const conseils = (m: Montage): string[] => m.carnet.conseils.map(r => dire(r));

/** Les données communes et la zone modèle montée, comme les lirait « npm run valider ». */
export function contenu(): Record<string, Libre> {
  const f: Record<string, Libre> = Object.fromEntries(Object.entries(lireDonnees()).filter(([n]) => !n.startsWith('zones/')).map(([n, v]) => [n, v instanceof Error ? v : copie(v)]));
  for (const [nom, v] of monterModele().fichiers) f[`zones/${MODELE}/${nom}`] = copie(v);
  return f;
}

// L'élevage : docs/elevage.json (friandises, bêtes à apprivoiser) → donnees/communs/elevage/{objets,recettes}.json, prix et budgets justes.
//   npx tsx outils/monter-elevage.ts [--verifier]
import { join } from 'node:path';
import type { CaracObjet, ObjetDef, RecetteDef } from '../src/types/contenu';
import { deposerCommuns } from './lib/communs';
import { composer, prix, PRIX } from './lib/budget';
import { DONNEES, lanceDirectement, lireJson, RACINE } from './lib/json';
import { insecables as fr } from './lib/textes';
import { bonneMesure } from './monter-tenues';
import { slug } from './validation/forme';

interface Friandise { nom: string; niveau: number; jusqua: number; icone: ObjetDef['icone']; ingredients: string[]; texte: string }
interface Bete { nom: string; genre: 'mascotte' | 'monture'; niveau: number; vitesse?: number; couleurs: [string, string]; profil: Partial<Record<CaracObjet, number>>; ingredients: string[]; texte: string }
export interface FicheElevage { friandises: Friandise[]; betes: Bete[] }

/** Une friandise se vend au prix d'une matière travaillée. */
const FACTEUR_FRIANDISE = 1.5, PAR_FOURNEE = 2, VITESSE = 1.6;

export function monterElevage(f: FicheElevage, prixCommun: (objet: string) => number): { objets: ObjetDef[]; recettes: RecetteDef[] } {
  const objets: ObjetDef[] = [], recettes: RecetteDef[] = [], prixDe = (id: string): number => objets.find(o => o.id === id)?.prix ?? prixCommun(id);
  const recette = (o: ObjetDef, quantite: number, l: Map<string, number>): RecetteDef => ({
    id: `recette.${o.id}`, metier: 'eleveur', niveau: o.niveau, objet: o.id, quantite, ingredients: [...l].map(([objet, n]) => ({ objet, n })), xp: Math.round((10 + o.niveau) * (0.6 + 0.2 * l.size))
  });
  const lire = (l: string[]): Map<string, number> => new Map(l.map(t => { const [quoi, n] = t.split(' '); return [quoi!, Number(n)]; }));
  for (const x of f.friandises) {
    const o: ObjetDef = { id: slug(x.nom), nom: fr(x.nom), type: 'ressource', sousType: 'friandise', niveau: x.niveau, prix: prix(x.niveau, FACTEUR_FRIANDISE), texte: fr(x.texte), icone: x.icone, repas: { jusqua: x.jusqua } };
    objets.push(o); recettes.push(recette(o, PAR_FOURNEE, lire(x.ingredients)));
  }
  for (const x of f.betes) {
    const id = slug(x.nom), o: ObjetDef = {
      id, nom: fr(x.nom), type: 'equipement', niveau: x.niveau, prix: prix(x.niveau, PRIX.equipement.artisan), texte: fr(x.texte), icone: { forme: x.genre, couleurs: x.couleurs },
      equipement: { emplacement: x.genre, stats: composer(x.niveau, 'artisan', x.genre, x.profil), qualite: 'artisan', ...(x.genre === 'mascotte' ? { mascotte: { dessin: id } } : { monture: { dessin: id, vitesse: x.vitesse ?? VITESSE } }) }
    };
    objets.push(o); recettes.push(recette(o, 1, bonneMesure(lire(x.ingredients), o.prix, prixDe)));
  }
  return { objets, recettes };
}

if (lanceDirectement(import.meta)) {
  const communs = new Map((lireJson(join(DONNEES, 'communs', 'objets.json')) as ObjetDef[]).map(o => [o.id, o]));
  const fait = monterElevage(lireJson(join(RACINE, 'docs', 'elevage.json')) as FicheElevage, id => communs.get(id)?.prix ?? 0);
  deposerCommuns('elevage', fait, 'outils/monter-elevage.ts', `${fait.recettes.length} recettes d'Éleveur.`);
}

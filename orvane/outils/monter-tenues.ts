// Les tenues de métier : docs/tenues-de-metier.json (noms, textes, couleurs) → donnees/communs/tenues/ (pièces, panoplies, recettes, prix et budgets justes).
//   npx tsx outils/monter-tenues.ts [--verifier]
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { CaracObjet, EmplacementObjet, MetierId, ObjetDef, PanoplieDef, RecetteDef } from '../src/types/contenu';
import { composer, composerPanoplie, prix, PRIX } from './lib/budget';
import { DONNEES, ecrireJson, joliJson, lanceDirectement, lireJson, RACINE } from './lib/json';
import { insecables as fr } from './lib/textes';
import { BASES, dernier, METIER } from './montage/artisanat';
import { slug } from './validation/forme';

type Place = Extract<EmplacementObjet, 'toque' | 'tablier' | 'ceinture' | 'sabots'>;
interface Piece { nom: string; forme: string; motif?: string; ornement?: string; texte: string }
interface Fiche { metier: MetierId; nom: string; niveau: number; couleurs: [string, string]; profil: Partial<Record<CaracObjet, number>>; ingredients: string[]; pieces: Record<Place, Piece> }
/** Les quatre pièces se suivent d'un niveau ou deux ; le tablier vient en dernier. */
const PLUS_TOT: [Place, number][] = [['toque', 6], ['ceinture', 4], ['sabots', 2], ['tablier', 0]];

/** Ce que valent les ingrédients, en part du prix : au-dessus de ce qu'un marchand rend (un cinquième), sinon on s'enrichirait en cousant. */
const PART_INGREDIENTS = 0.27, PAR_INGREDIENT_MAX = 24;

export function monterTenues(fiches: Fiche[], prixDe: (objet: string) => number): { objets: ObjetDef[]; panoplies: PanoplieDef[]; recettes: RecetteDef[] } {
  const objets: ObjetDef[] = [], panoplies: PanoplieDef[] = [], recettes: RecetteDef[] = [];
  for (const f of fiches) {
    const id = slug(f.nom), lui: ObjetDef[] = PLUS_TOT.map(([place, avance]) => {
      const p = f.pieces[place], niveau = f.niveau - avance, icone = { forme: p.forme, couleurs: f.couleurs, ...(p.motif ? { motif: p.motif } : {}), ...(p.ornement ? { ornement: p.ornement } : {}) };
      return {
        id: slug(p.nom), nom: fr(p.nom), type: 'equipement', niveau, prix: prix(niveau, PRIX.equipement.artisan), texte: fr(p.texte), icone,
        equipement: { emplacement: place, stats: composer(niveau, 'artisan', place, f.profil), qualite: 'artisan', panoplie: id, apparence: { ...icone } }
      } as ObjetDef;
    });
    objets.push(...lui);
    const { victuailles: _, ...sans } = f.profil;
    panoplies.push({ id, nom: fr(f.nom), niveau: f.niveau, pieces: lui.map(o => o.id), bonus: composerPanoplie(lui, sans), metier: f.metier });
    for (const o of lui) {
      const metier = METIER[o.equipement!.emplacement]!, base = dernier(BASES[metier]!, o.niveau)!, l = new Map(f.ingredients.map(t => { const [quoi, n] = t.split(' '); return [quoi!, Number(n)]; }));
      l.set(base, Math.max(2, l.get(base) ?? 0));
      const vaut = [...l].reduce((s, [objet, n]) => s + prixDe(objet) * n, 0), vise = o.prix * PART_INGREDIENTS;
      if (vaut > 0 && vaut < vise) for (const [objet, n] of l) l.set(objet, Math.min(PAR_INGREDIENT_MAX, Math.ceil(n * vise / vaut)));
      recettes.push({ id: `recette.${o.id}`, metier, niveau: o.niveau, objet: o.id, quantite: 1, ingredients: [...l].map(([objet, n]) => ({ objet, n })), xp: Math.round((10 + o.niveau) * (0.6 + 0.2 * l.size)) });
    }
  }
  return { objets, panoplies, recettes };
}

if (lanceDirectement(import.meta)) {
  const communs = new Map((lireJson(join(DONNEES, 'communs', 'objets.json')) as ObjetDef[]).map(o => [o.id, o]));
  const verifier = process.argv.includes('--verifier'), fait = monterTenues(lireJson(join(RACINE, 'docs', 'tenues-de-metier.json')) as Fiche[], id => communs.get(id)?.prix ?? 0);
  let vieux = 0;
  for (const [nom, liste] of Object.entries(fait)) {
    const chemin = join(DONNEES, 'communs', 'tenues', `${nom}.json`), texte = joliJson(liste) + '\n';
    if (existsSync(chemin) && readFileSync(chemin, 'utf8') === texte) continue;
    vieux++;
    if (!verifier) ecrireJson(chemin, liste);
  }
  console.log(verifier ? (vieux ? `${vieux} fichier(s) pas à jour : lance « npx tsx outils/monter-tenues.ts ».` : 'Tenues de métier à jour.') : `${fait.panoplies.length} tenues, ${fait.objets.length} pièces.`);
  process.exit(verifier && vieux ? 1 : 0);
}

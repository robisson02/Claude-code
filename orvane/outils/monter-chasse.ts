// La chasse aux Tresses d'or : docs/chasse.json → donnees/communs/chasse/ : la monnaie, ce qu'elle paie (panoplies, bêtes), la boutique d'Ella et la Malle-Honnête.
//   npx tsx outils/monter-chasse.ts [--verifier]
import { join } from 'node:path';
import type { BoutiqueDef, CaracObjet, EmplacementObjet, MonstreDef, ObjetDef, PanoplieDef } from '../src/types/contenu';
import { CHASSE } from '../src/systeme/constantes';
import { composer, composerPanoplie, prix, PRIX } from './lib/budget';
import { deposerCommuns } from './lib/communs';
import { lanceDirectement, lireJson, RACINE } from './lib/json';
import { insecables as fr } from './lib/textes';
import { Carnet, dire } from './montage/carnet';
import { monterMonstre, type Creature } from './montage/creatures';
import type { FicheMonstre } from './montage/fiche';
import { slug } from './validation/forme';

type Place = Extract<EmplacementObjet, 'toque' | 'tablier' | 'medaille' | 'bague' | 'ceinture' | 'sabots'>;
type Couleurs = [string, string];
type Parts = Partial<Record<CaracObjet, number>>;
/** `tresses` : son prix chez Ella. `fixes` : un CM ou un Pas, payé sur le reste. */
interface Piece { nom: string; forme: string; motif?: string; ornement?: string; couleurs?: Couleurs; fixes?: Parts; tresses: number; texte: string }
interface Tenue { nom: string; niveau: number; couleurs: Couleurs; profil: Parts; pieces: Partial<Record<Place, Piece>> }
interface Bete { nom: string; genre: 'mascotte' | 'monture'; niveau: number; vitesse?: number; couleurs: Couleurs; profil: Parts; tresses: number; texte: string }
export interface FicheChasse {
  monnaie: { nom: string; niveau: number; couleurs: Couleurs; texte: string };
  malle: Creature & Omit<FicheMonstre, 'butin'> & { butin: [string, number, [number, number]?][] };
  boutique: { id: string; nom: string }; panoplies: Tenue[]; betes: Bete[];
}

/** Les pièces d'une panoplie se suivent d'un niveau ou deux ; le tablier vient en dernier. */
const PLUS_TOT: Record<Place, number> = { toque: 6, ceinture: 5, bague: 4, medaille: 3, sabots: 2, tablier: 0 };

export function monterChasse(f: FicheChasse): { tables: { objets: ObjetDef[]; panoplies: PanoplieDef[]; boutiques: BoutiqueDef[]; sbires: MonstreDef[] }; carnet: Carnet } {
  const carnet = new Carnet('docs/chasse.json'), panoplies: PanoplieDef[] = [], articles: BoutiqueDef['articles'] = [];
  const objets: ObjetDef[] = [{ id: slug(f.monnaie.nom), nom: fr(f.monnaie.nom), type: 'divers', niveau: f.monnaie.niveau, prix: 0, texte: fr(f.monnaie.texte), icone: { forme: 'tresse', couleurs: f.monnaie.couleurs } }];
  if (objets[0]!.id !== CHASSE.monnaie) carnet.faute('monnaie.nom', `la monnaie s'appelle « ${CHASSE.monnaie} » dans src/systeme/constantes.ts`);
  if (f.malle.id !== CHASSE.malle) carnet.faute('malle.id', `la malle s'appelle « ${CHASSE.malle} » dans src/systeme/constantes.ts`);
  const vendre = (o: ObjetDef, tresses: number, champ: string): ObjetDef => {
    if (!(Number.isInteger(tresses) && tresses > 0)) carnet.faute(`${champ}.tresses`, 'il manque son prix, en Tresses d\'or');
    objets.push(o); articles.push({ objet: o.id, prix: tresses }); return o;
  };
  for (const [n, t] of f.panoplies.entries()) {
    const id = slug(t.nom), lui = (Object.keys(PLUS_TOT) as Place[]).flatMap(place => {
      const p = t.pieces[place];
      if (!p) return [];
      const niveau = t.niveau - PLUS_TOT[place], icone = { forme: p.forme, couleurs: p.couleurs ?? t.couleurs, ...(p.motif ? { motif: p.motif } : {}), ...(p.ornement ? { ornement: p.ornement } : {}) };
      return [vendre({
        id: slug(p.nom), nom: fr(p.nom), type: 'equipement', niveau, prix: prix(niveau, PRIX.equipement.artisan), texte: fr(p.texte), icone,
        equipement: { emplacement: place, stats: composer(niveau, 'artisan', place, t.profil, p.fixes), qualite: 'artisan', panoplie: id, ...(place === 'bague' || place === 'medaille' ? {} : { apparence: { ...icone } }) }
      } as ObjetDef, p.tresses, `panoplies[${n}].pieces.${place}`)];
    });
    const { victuailles: _, ...sans } = t.profil;
    panoplies.push({ id, nom: fr(t.nom), niveau: Math.max(...lui.map(o => o.niveau)), pieces: lui.map(o => o.id), bonus: composerPanoplie(lui, sans) });
  }
  for (const [n, b] of f.betes.entries()) {
    const id = slug(b.nom);
    vendre({
      id, nom: fr(b.nom), type: 'equipement', niveau: b.niveau, prix: prix(b.niveau, PRIX.equipement.artisan), texte: fr(b.texte), icone: { forme: b.genre, couleurs: b.couleurs },
      equipement: { emplacement: b.genre, stats: composer(b.niveau, 'artisan', b.genre, b.profil), qualite: 'artisan', ...(b.genre === 'mascotte' ? { mascotte: { dessin: id } } : { monture: { dessin: id, vitesse: b.vitesse ?? 1.6 } }) }
    } as ObjetDef, b.tresses, `betes[${n}]`);
  }
  articles.sort((x, y) => objets.find(o => o.id === x.objet)!.niveau - objets.find(o => o.id === y.objet)!.niveau);
  const { butin, ...fiche } = f.malle, malle = monterMonstre({ ...f.malle, rare: true, sorts: [] }, fiche, 'malle', { zone: null as never, niveaux: [1, 200], dessins: [], butin: butin.map(([objet, taux, n]) => ({ objet, taux, ...(n ? { n } : {}) })) }, carnet);
  return { tables: { objets, panoplies, boutiques: [{ id: f.boutique.id, nom: fr(f.boutique.nom), monnaie: CHASSE.monnaie, articles, rachete: [] }], sbires: malle ? [malle] : [] }, carnet };
}

if (lanceDirectement(import.meta)) {
  const { tables, carnet } = monterChasse(lireJson(join(RACINE, 'docs', 'chasse.json')) as FicheChasse);
  for (const r of carnet.remarques) console.error(dire(r));
  if (carnet.fautes.length) process.exit(1);
  deposerCommuns('chasse', tables, 'outils/monter-chasse.ts', `${tables.panoplies.length} panoplies, ${tables.boutiques[0]!.articles.length} articles à échanger, et la Malle-Honnête.`);
}

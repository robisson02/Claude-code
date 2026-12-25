// Accès typé au contenu du jeu : D.monstre('grumeau'), D.tout.objets…
import type { ClasseId } from '../types/commun';
import { construire, type Contenu, type Fichiers } from './charge';

let fichiers: Fichiers = {};
try {
  // Remplacé par Vite à la construction (et par vitest) ; absent dans les outils Node, qui appellent installer().
  fichiers = import.meta.glob(['../../donnees/communs/*.json', '../../donnees/communs/*/*.json', '../../donnees/sorts/*.json', '../../donnees/zones/*/*.json'], { eager: true, import: 'default' });
} catch { /* outils Node : voir outils/charge-disque.ts */ }

let contenu: Contenu = construire(fichiers);

/** Outils Node : installe un contenu lu sur le disque. */
export function installer(c: Contenu): void { contenu = c; }
export const contenuCourant = (): Contenu => contenu;

function chercher<T>(table: Map<string, T>, id: string, quoi: string): T {
  const e = table.get(id);
  if (e === undefined) throw new Error(`Contenu : ${quoi} « ${id} » introuvable`);
  return e;
}

export const D = {
  zone: (id: string) => chercher(contenu.zones, id, 'zone'),
  carte: (id: string) => chercher(contenu.cartes, id, 'carte'),
  monstre: (id: string) => chercher(contenu.monstres, id, 'monstre'),
  boss: (id: string) => chercher(contenu.boss, id, 'boss'),
  objet: (id: string) => chercher(contenu.objets, id, 'objet'),
  panoplie: (id: string) => chercher(contenu.panoplies, id, 'panoplie'),
  recette: (id: string) => chercher(contenu.recettes, id, 'recette'),
  recolte: (id: string) => chercher(contenu.recoltes, id, 'récolte'),
  metier: (id: string) => chercher(contenu.metiers, id, 'métier'),
  pnj: (id: string) => chercher(contenu.pnj, id, 'PNJ'),
  dialogue: (id: string) => chercher(contenu.dialogues, id, 'dialogue'),
  quete: (id: string) => chercher(contenu.quetes, id, 'quête'),
  donjon: (id: string) => chercher(contenu.donjons, id, 'donjon'),
  boutique: (id: string) => chercher(contenu.boutiques, id, 'boutique'),
  succes: (id: string) => chercher(contenu.succes, id, 'succès'),
  secret: (id: string) => chercher(contenu.secrets, id, 'secret'),
  curiosite: (id: string) => chercher(contenu.curiosites, id, 'curiosité'),
  sort: (id: string) => chercher(contenu.sorts, id, 'sort'),
  classe: (id: ClasseId) => { const k = contenu.classes.get(id); if (!k) throw new Error(`Contenu : classe « ${id} » introuvable`); return k; },
  grimoire: (id: ClasseId) => contenu.grimoire[id] ?? [],
  existe: (quoi: 'monstre' | 'objet' | 'zone' | 'carte' | 'pnj' | 'quete' | 'recette' | 'panoplie' | 'boss' | 'donjon' | 'curiosite', id: string) =>
    ({ monstre: contenu.monstres, objet: contenu.objets, zone: contenu.zones, carte: contenu.cartes, pnj: contenu.pnj, quete: contenu.quetes, recette: contenu.recettes, panoplie: contenu.panoplies, curiosite: contenu.curiosites, boss: contenu.boss, donjon: contenu.donjons } as Record<string, Map<string, unknown>>)[quoi]!.has(id),
  get courbes() { return contenu.courbes; },
  get calendrier() { return contenu.calendrier; },
  tout: {
    get zones() { return [...contenu.zones.values()]; },
    get cartes() { return [...contenu.cartes.values()]; },
    get monstres() { return [...contenu.monstres.values()]; },
    get boss() { return [...contenu.boss.values()]; },
    get objets() { return [...contenu.objets.values()]; },
    get panoplies() { return [...contenu.panoplies.values()]; },
    get recettes() { return [...contenu.recettes.values()]; },
    get recoltes() { return [...contenu.recoltes.values()]; },
    get metiers() { return [...contenu.metiers.values()]; },
    get pnj() { return [...contenu.pnj.values()]; },
    get quetes() { return [...contenu.quetes.values()]; },
    get donjons() { return [...contenu.donjons.values()]; },
    get boutiques() { return [...contenu.boutiques.values()]; },
    get succes() { return [...contenu.succes.values()]; },
    get secrets() { return [...contenu.secrets.values()]; },
    get curiosites() { return [...contenu.curiosites.values()]; },
    get famille() { return [...contenu.famille.values()]; },
    get classes() { return [...contenu.classes.values()]; },
    get problemes() { return contenu.problemes; }
  }
};

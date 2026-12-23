// Ce qu'on dit d'un métier avant de l'avoir essayé : sa difficulté, ses éléments du début, trois sorts à voir, sa tenue.
import { D } from '../../../donnees';
import type { ClasseId, Element, Sexe } from '../../../types/commun';
import type { SortDef } from '../../../types/contenu';
import type { ApparenceArtisan } from '../../../types/etat';

export const ORDRE: readonly ClasseId[] = ['levainqueur', 'bouchevalier', 'patissorcier', 'merlanceur', 'pateladin', 'legumancien', 'fromagicien', 'traitreur'];
export const DIFFICULTES = ['', 'Facile', 'Moyenne', 'Exigeante'] as const;

interface Presentation { difficulte: 1 | 2 | 3; phares: readonly string[]; peau: string; cheveux: string }
const METIERS: Record<ClasseId, Presentation> = {
  levainqueur: { difficulte: 1, phares: ['coup-de-petrin', 'fournee', 'croute-que-croute'], peau: '#E3BC94', cheveux: '#6B4A2E' },
  bouchevalier: { difficulte: 1, phares: ['tranche-de-vie', 'croc-de-boucher', 'tomber-sur-un-os'], peau: '#F1C9A5', cheveux: '#B5532F' },
  patissorcier: { difficulte: 2, phares: ['chou-chou', 'glacage', 'douceur'], peau: '#F1C9A5', cheveux: '#E8E1D2' },
  merlanceur: { difficulte: 2, phares: ['harpon', 'saut-de-carpe', 'coup-de-filet'], peau: '#9C6B47', cheveux: '#2B211C' },
  pateladin: { difficulte: 2, phares: ['coup-de-saucisson', 'fumoir', 'rillettes-reconfortantes'], peau: '#C8956B', cheveux: '#2B211C' },
  legumancien: { difficulte: 2, phares: ['semis', 'navet-en-cloche', 'citrouille-de-garde'], peau: '#C8956B', cheveux: '#5B9250' },
  fromagicien: { difficulte: 3, phares: ['bleu-d-orage', 'coup-de-meule', 'affinage'], peau: '#F1C9A5', cheveux: '#C9A26B' },
  traitreur: { difficulte: 3, phares: ['pique-olive', 'amuse-bouche', 'service-discret'], peau: '#6B4A2E', cheveux: '#2B211C' }
};
export const difficulte = (c: ClasseId): 1 | 2 | 3 => METIERS[c].difficulte;

/** Trois sorts qui racontent le métier ; à défaut, les premiers de son grimoire. */
export function sortsPhares(c: ClasseId): SortDef[] {
  const base = D.grimoire(c).map(x => x.base), choisis = METIERS[c].phares.flatMap(n => base.find(s => s.id === `${c}.${n}`) ?? []);
  return choisis.length === 3 ? choisis : base.slice(0, 3);
}

/** Les deux éléments où ses sorts des 30 premiers niveaux frappent le plus. */
export function elementsForts(c: ClasseId): Element[] {
  const somme = new Map<Element, number>();
  for (const { base } of D.grimoire(c)) if (base.niveau <= 30) for (const e of base.effets) if (e.type === 'degats' && e.element) somme.set(e.element, (somme.get(e.element) ?? 0) + (e.min ?? 0) + (e.max ?? 0));
  return [...somme].sort((a, b) => b[1] - a[1]).slice(0, 2).map(([e]) => e);
}

export type Teinte = readonly [couleur: string, nom: string];
export const PEAUX: readonly Teinte[] = [['#F1C9A5', 'Crème'], ['#E3BC94', 'Biscuit'], ['#C8956B', 'Caramel'], ['#9C6B47', 'Praliné'], ['#6B4A2E', 'Cacao'], ['#4A3222', 'Café']];
export const CHEVEUX: readonly Teinte[] = [['#2B211C', 'Réglisse'], ['#6B4A2E', 'Châtaigne'], ['#C9A26B', 'Blé mûr'], ['#B5532F', 'Abricot'], ['#E8E1D2', 'Farine'], ['#9A2F55', 'Framboise'], ['#3F6F9E', 'Myrtille']];
export const YEUX: readonly Teinte[] = [['#4A3222', 'Noisette'], ['#8A5A1E', 'Miel'], ['#3B5E3A', 'Olive'], ['#3F6FA0', 'Bleuet'], ['#7A7F86', 'Ardoise']];
export const TABLIERS: readonly Teinte[] = [['#8E2A2B', 'Lie-de-vin'], ['#2F5D8C', 'Bleu de travail'], ['#3F6B32', 'Feuille de laurier'], ['#D8A02C', 'Moutarde'], ['#D9869A', 'Dragée'], ['#2E2A28', 'Charbon']];
export const CHEMISES: readonly Teinte[] = [['#FFFDF8', 'Farine'], ['#E8D8B8', 'Écrue'], ['#BFD3E3', 'Ciel'], ['#E3BFC4', 'Dragée'], ['#CBD8B2', 'Pistache'], ['#4A4440', 'Charbon']];
/** L'ourlet du tablier (la corde de la ceinture chez le Merlanceur), et la toque portée quand elle n'a pas sa couleur à elle. */
export const GALONS: readonly Teinte[] = [['#FFFFFF', 'Blanc'], ['#D8A02C', 'Moutarde'], ['#8E2A2B', 'Lie-de-vin'], ['#2F5D8C', 'Bleu de travail'], ['#3F6B32', 'Feuille de laurier'], ['#2E2A28', 'Charbon']];

export const allureDuMetier = (c: ClasseId, sexe: Sexe): ApparenceArtisan => ({ sexe, peau: METIERS[c].peau, cheveux: METIERS[c].cheveux, yeux: '#4A3222', tenue: [D.classe(c).couleur, '#FFFDF8', '#FFFFFF'] });

const NOMS: Record<Sexe, readonly string[]> = {
  f: ['Mie-Laine', 'Clara Fouti', 'Marie Nade', 'Sara Zin', 'Anna Nas', 'Mona Barbade', 'Nina Cotta', 'Amandine', 'Marjolaine', 'Garance', 'Prune', 'Mirabelle', 'Églantine', 'Capucine', 'Olive', 'Romarine', 'Perle', 'Angélique', 'Cannelle', 'Noisette'],
  h: ['Gaspard', 'Guy Mauve', 'Marc Assin', 'Karl Amel', 'Sam Oussa', 'Théo Broma', 'Aubin Marie', 'Al Dente', 'Basile', 'Florentin', 'Firmin', 'Barnabé', 'Romarin', 'Safran', 'Moka', 'Anselme', 'Sylvestre', 'Honorin', 'Léon Tille', 'Fenouil']
};
/** Un nom au hasard, différent du précédent ; `tirage` entre 0 et 1. */
export function nomAuHasard(sexe: Sexe, avant: string, tirage: number): string {
  const l = NOMS[sexe].filter(n => n !== avant);
  return l[Math.min(l.length - 1, Math.floor(tirage * l.length))]!;
}

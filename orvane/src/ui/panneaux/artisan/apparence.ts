// Les couleurs d'un artisan : nuanciers nommés d'après la cuisine, et le choix lui-même. Sert à l'Apparence et à la création.
import type { ApparenceArtisan } from '../../../types/etat';
import { h } from '../../dom';

type Nuance = readonly [couleur: string, nom: string];
export const NUANCIERS = {
  peau: [['#F7DEC6', 'Crème fraîche'], ['#F1CDA8', 'Pâte sablée'], ['#E3B083', 'Abricot'], ['#CF9463', 'Miel'], ['#B87A4B', 'Pain doré'], ['#976037', 'Caramel'], ['#754528', 'Noisette grillée'], ['#573120', 'Cacao'], ['#3D2318', 'Café noir']],
  cheveux: [['#211813', 'Réglisse'], ['#4A2E1D', 'Chocolat'], ['#7A4A28', 'Châtaigne'], ['#A8703A', 'Caramel'], ['#D9A650', 'Blé mûr'], ['#EFD79A', 'Vanille'], ['#C4562A', 'Carotte'], ['#8E2A2B', 'Betterave'], ['#A9A39A', 'Poivre et sel'], ['#EFEBE2', 'Farine'], ['#4F7F6A', 'Sauge'], ['#6A4C7F', 'Myrtille']],
  yeux: [['#3A2416', 'Café'], ['#7A4A28', 'Noisette'], ['#4F7F3B', 'Olive'], ['#3F6B8E', 'Marée'], ['#6F7F86', 'Ardoise'], ['#B9832F', 'Ambre']],
  tenue: [['#B4623A', 'Cuivre'], ['#8E2A2B', 'Lie-de-vin'], ['#C73B3B', 'Tomate'], ['#D98E1F', 'Safran'], ['#E9C46A', 'Beurre'], ['#5F8A3E', 'Basilic'], ['#1F5A50', 'Bouteille'], ['#2F6FA8', 'Bleu de travail'], ['#26364F', 'Encre'], ['#7A4E8C', 'Figue'], ['#D98C9C', 'Praline'], ['#FFFDF8', 'Blanc de service'], ['#C9BDA6', 'Lin'], ['#3B3632', 'Charbon']]
} as const satisfies Record<string, readonly Nuance[]>;

export type Reglage = 'peau' | 'cheveux' | 'yeux' | 'tablier' | 'chemise' | 'galon';
export const REGLAGES: readonly { id: Reglage; titre: string; nuancier: keyof typeof NUANCIERS }[] = [
  { id: 'peau', titre: 'Peau', nuancier: 'peau' }, { id: 'cheveux', titre: 'Cheveux', nuancier: 'cheveux' }, { id: 'yeux', titre: 'Yeux', nuancier: 'yeux' },
  { id: 'tablier', titre: 'Tablier', nuancier: 'tenue' }, { id: 'chemise', titre: 'Chemise', nuancier: 'tenue' }, { id: 'galon', titre: 'Galon', nuancier: 'tenue' }
];
/** Le galon : l'ourlet du tablier, et la toque portée si l'objet n'a pas sa propre couleur. */
const RANG = { tablier: 0, chemise: 1, galon: 2 } as const;
export const couleurDe = (a: ApparenceArtisan, r: Reglage): string => (r === 'peau' || r === 'cheveux' || r === 'yeux' ? a[r] : a.tenue[RANG[r]]);
export function avecCouleur(a: ApparenceArtisan, r: Reglage, couleur: string): ApparenceArtisan {
  if (r === 'peau' || r === 'cheveux' || r === 'yeux') return { ...a, [r]: couleur };
  const tenue: ApparenceArtisan['tenue'] = [...a.tenue];
  tenue[RANG[r]] = couleur;
  return { ...a, tenue };
}

/** Une rangée de pastilles de couleur ; la dernière ouvre le choix libre du téléphone. */
export function choixCouleur(titre: string, nuancier: readonly Nuance[], actuelle: string, changer: (c: string) => void, cle: string): HTMLElement {
  const pareille = (c: string) => c.toLowerCase() === actuelle.toLowerCase(), connue = nuancier.find(([c]) => pareille(c));
  return h('section.nuancier', { role: 'group', 'aria-label': titre },
    h('h3.nuancier__titre', null, titre, h('small', null, connue?.[1] ?? 'Ta couleur à toi')),
    h('div.nuancier__rang', null,
      nuancier.map(([c, nom]) => h('button.nuance', { type: 'button', style: { '--c': c }, title: nom, 'aria-label': nom, 'aria-pressed': String(pareille(c)), data: { cle: `${cle}-${c}` }, onclick: () => changer(c) })),
      h(`label.nuance.nuance--libre${connue ? '' : '.nuance--choisie'}`, { title: 'Une autre couleur' }, h('input', { type: 'color', value: actuelle, 'aria-label': `${titre} : une autre couleur`, data: { cle: `${cle}-libre` }, onchange: (e: Event) => changer((e.target as HTMLInputElement).value) }))));
}

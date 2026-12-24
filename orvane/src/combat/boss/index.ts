// Le registre des mécaniques de boss : un module par boss, à ajouter ici. Mode d'emploi : GUIDE.md.
import type { MecaniqueBoss } from '../types';
import { alDjinn } from './al-djinn';
import { idole } from './idole';
import { frankenprix } from './frankenprix';
import { foireGrenouille } from './foire-grenouille';
import { grandeFrayeur } from './grande-frayeur';
import { huitAHuitre } from './huit-a-huitre';
import { hyeneBricABrac } from './hyene-bric-a-brac';
import { lezardPrix } from './lezard-prix';
import { proxiMite } from './proxi-mite';
import { moineauPrix } from './moineau-prix';
import { netTaupe } from './net-taupe';
import { nozferatu } from './nozferatu';
import { picArctique } from './pic-arctique';
import { halleAPattes } from './halle-a-pattes';
import { hyperHulotte } from './hyper-hulotte';
import { promoCachalot } from './promo-cachalot';
import { sparadrap } from './sparadrap';
import { vivaloup } from './vivaloup';

/** Lus au premier appel seulement : les modules et le moteur s'importent les uns les autres. */
const modules = (): MecaniqueBoss[] => [
  vivaloup, lezardPrix, proxiMite, frankenprix, huitAHuitre, sparadrap, foireGrenouille, moineauPrix,
  netTaupe, nozferatu, alDjinn, idole, hyeneBricABrac, grandeFrayeur, picArctique, halleAPattes, hyperHulotte, promoCachalot
];

let registre: Map<string, MecaniqueBoss> | null = null;
const tous = (): Map<string, MecaniqueBoss> => (registre ??= new Map(modules().map(m => [m.id, m])));

/** La mécanique de ce nom, ou null : le boss se bat alors comme un monstre ordinaire. */
export const mecanique = (id: string | null | undefined): MecaniqueBoss | null => (id ? tous().get(id) ?? null : null);
/** Ajoute (ou remplace) une mécanique : essais et outils. */
export const enregistrer = (m: MecaniqueBoss): void => { tous().set(m.id, m); };
export const mecaniquesConnues = (): string[] => [...tous().keys()];

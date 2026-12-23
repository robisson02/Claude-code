// Le registre des mécaniques de boss : un module par boss, à ajouter ici. Mode d'emploi : GUIDE.md.
import type { MecaniqueBoss } from '../types';

const MODULES: readonly MecaniqueBoss[] = [];
const registre = new Map(MODULES.map(m => [m.id, m]));

/** La mécanique de ce nom, ou null : le boss se bat alors comme un monstre ordinaire. */
export const mecanique = (id: string | null | undefined): MecaniqueBoss | null => (id ? registre.get(id) ?? null : null);
/** Ajoute (ou remplace) une mécanique : essais et outils. */
export const enregistrer = (m: MecaniqueBoss): void => { registre.set(m.id, m); };
export const mecaniquesConnues = (): string[] => [...registre.keys()];

// Prévenir le reste du jeu : sauvegarde différée et événements du bus, une seule fois par action même si elle en enchaîne plusieurs.
import { bus } from '../noyau/bus';
import { jeu } from '../noyau/jeu';
import { espaces } from '../noyau/textes';
import type { EvenementsBus } from '../types/api';
import type { Artisan } from '../types/etat';

let profondeur = 0;
let raison: string | null = null;
let attente: (() => void)[] = [];
const artisans = new Set<string>();
const quetes = new Set<string>();

function vider(): void {
  if (profondeur) return;
  // Tout est recopié avant d'émettre : un écouteur peut relancer une action.
  const r = raison, ids = [...artisans], q = [...quetes], evenements = attente;
  raison = null; attente = []; artisans.clear(); quetes.clear();
  if (r !== null) jeu.changement(r);
  for (const id of ids) bus.emettre('artisan:change', { id });
  if (q.length) bus.emettre('quete:change', { quetes: q });
  for (const e of evenements) e();
}

/** Enchaîne plusieurs changements : une seule annonce, à la fin, avec cette raison. */
export function grouper<T>(motif: string, action: () => T): T {
  profondeur++;
  try { return action(); } finally {
    profondeur--;
    if (!profondeur && raison !== null) raison = motif;
    vider();
  }
}
/** Quelque chose du compte a changé (et de cet artisan). */
export function changement(motif: string, artisan?: Artisan): void {
  raison ??= motif;
  if (artisan) artisans.add(artisan.id);
  vider();
}
export function queteChangee(id: string): void { quetes.add(id); vider(); }
export function emettre<K extends keyof EvenementsBus>(nom: K, donnees: EvenementsBus[K]): void {
  attente.push(() => bus.emettre(nom, donnees));
  vider();
}
export const annoncer = (texte: string, genre: EvenementsBus['message']['genre'] = 'info'): void => emettre('message', { texte: espaces(texte), genre });

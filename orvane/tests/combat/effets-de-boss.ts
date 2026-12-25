// Tous les noms d'effets que les modules de boss envoient à l'écran, lus dans leur code.
import { readFileSync, readdirSync } from 'node:fs';

const DOSSIER = new URL('../../src/combat/boss/', import.meta.url), EMBALLAGES = ['carton', 'film', 'blister', 'polystyrene', 'bulle', 'sachet'];
export function effetsDeBoss(): string[] {
  const noms = new Set<string>();
  for (const f of readdirSync(DOSSIER)) if (f.endsWith('.ts')) for (const m of readFileSync(new URL(f, DOSSIER), 'utf8').matchAll(/\beffet\(\s*'([a-z0-9:-]+)'/g)) {
    // « dechire- » se complète du nom de la couche
    if (m[1]!.endsWith('-')) for (const e of EMBALLAGES) noms.add(m[1]! + e); else noms.add(m[1]!);
  }
  return [...noms].sort();
}

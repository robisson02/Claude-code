// Pour les outils Node : lit donnees/ sur le disque et l'installe dans src/donnees. Les fiches d'auteur (donnees/fiches/) n'en font pas partie : le jeu ne lit que les zones montées.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { construire, type Contenu, type Fichiers } from '../src/donnees/charge';
import { installer } from '../src/donnees/index';

export function chargerDisque(dossier = join(import.meta.dirname, '..', 'donnees')): Contenu {
  const fichiers: Fichiers = {};
  const lire = (d: string) => {
    for (const e of readdirSync(d, { withFileTypes: true })) {
      const p = join(d, e.name);
      if (e.isDirectory()) { if (p !== join(dossier, 'fiches')) lire(p); }
      else if (e.name.endsWith('.json')) {
        try { fichiers[p] = JSON.parse(readFileSync(p, 'utf8')); }
        catch (err) { throw new Error(`JSON illisible : ${p} (${(err as Error).message})`); }
      }
    }
  };
  lire(dossier);
  const c = construire(fichiers);
  installer(c);
  return c;
}

// Deux feuilles de style qui définissent le même nom se déforment l'une l'autre, sans la moindre erreur : ce contrôle le voit.
import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const DOSSIER = new URL('../../src/ui/', import.meta.url), feuilles = ['styles.css', ...readdirSync(new URL('styles/', DOSSIER)).filter(f => f.endsWith('.css')).map(f => `styles/${f}`)];

describe('styles', () => {
  it('chaque nom de classe appartient à une seule feuille', () => {
    const ou = new Map<string, Set<string>>();
    for (const f of feuilles) {
      const css = readFileSync(new URL(f, DOSSIER), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
      for (const [, selecteur = ''] of css.matchAll(/([^{}]+)\{/g)) for (const s of selecteur.split(',')) {
        const nom = /^\.([a-z][\w-]*)$/.exec(s.trim())?.[1];
        if (nom) ou.set(nom, (ou.get(nom) ?? new Set()).add(f));
      }
    }
    expect([...ou].filter(([, l]) => l.size > 1).map(([nom, l]) => `${nom} : ${[...l].join(' et ')}`)).toEqual([]);
  });
});

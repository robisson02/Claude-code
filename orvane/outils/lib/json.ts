// Lecture et écriture des JSON du contenu. Mise en page lisible : ce qui tient sur une ligne reste sur une ligne.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

/** Racine du projet, et dossier du contenu. */
export const RACINE = join(import.meta.dirname, '..', '..');
export const DONNEES = join(RACINE, 'donnees');

const LARGEUR = 132;

/** Texte JSON : objets et listes courts sur une ligne, le reste une entrée par ligne. */
export function joliJson(valeur: unknown, largeur = LARGEUR): string {
  const uneLigne = (v: unknown): string => {
    if (Array.isArray(v)) return v.length ? `[${v.map(uneLigne).join(', ')}]` : '[]';
    if (v && typeof v === 'object') {
      const e = Object.entries(v).filter(([, x]) => x !== undefined);
      return e.length ? `{ ${e.map(([k, x]) => `${JSON.stringify(k)}: ${uneLigne(x)}`).join(', ')} }` : '{}';
    }
    return JSON.stringify(v) ?? 'null';
  };
  const ecrire = (v: unknown, retrait: string, place: number): string => {
    const court = uneLigne(v);
    if (retrait.length + place + court.length <= largeur || !v || typeof v !== 'object') return court;
    const dedans = retrait + '  ';
    if (Array.isArray(v)) {
      // Les longues listes de nombres se replient en plusieurs lignes pleines.
      if (v.every(x => typeof x === 'number')) {
        const lignes: string[] = [];
        let l = '';
        for (const [i, x] of v.entries()) {
          const t = String(x) + (i < v.length - 1 ? ',' : '');
          if (l && dedans.length + l.length + 1 + t.length > largeur) { lignes.push(dedans + l); l = t; } else l = l ? `${l} ${t}` : t;
        }
        if (l) lignes.push(dedans + l);
        return `[\n${lignes.join('\n')}\n${retrait}]`;
      }
      return `[\n${v.map(x => dedans + ecrire(x, dedans, 1)).join(',\n')}\n${retrait}]`;
    }
    const e = Object.entries(v).filter(([, x]) => x !== undefined);
    return `{\n${e.map(([k, x]) => `${dedans}${JSON.stringify(k)}: ${ecrire(x, dedans, JSON.stringify(k).length + 3)}`).join(',\n')}\n${retrait}}`;
  };
  return ecrire(valeur, '', 0) + '\n';
}

export function ecrireJson(chemin: string, valeur: unknown): void {
  mkdirSync(dirname(chemin), { recursive: true });
  writeFileSync(chemin, joliJson(valeur));
}

export const lireJson = <T = unknown>(chemin: string): T => JSON.parse(readFileSync(chemin, 'utf8')) as T;

/** Vrai si le fichier est lancé directement (et non importé par un essai). */
export const lanceDirectement = (meta: ImportMeta): boolean => !!process.argv[1] && meta.filename === process.argv[1];

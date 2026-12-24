// Ce que le reste du jeu demande au son : chaque nom écrit en toutes lettres doit exister. Une faute de frappe ne ferait qu'un silence.
import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { AMBIANCES, EFFETS, MUSIQUES, ambiancePour, nomMusique } from '../../src/audio/manifeste';

const RACINE = new URL('../../src/', import.meta.url);
const fichiers = readdirSync(RACINE, { recursive: true, encoding: 'utf8' }).filter(f => f.endsWith('.ts') && !f.startsWith('audio'));
/** Les noms qu'un appel peut donner : les textes de son premier argument, sauf ceux qu'on ne fait que comparer ou passer plus loin. */
function noms(texte: string, methode: string): string[] {
  const l: string[] = [];
  for (const m of texte.matchAll(new RegExp(`\\bson\\.${methode}\\(`, 'g'))) {
    let prof = 0, avant = '(';
    for (let i = m.index + m[0].length; i < texte.length; i++) {
      const c = texte[i]!;
      if (c === "'") { const j = texte.indexOf("'", i + 1), mot = texte.slice(i + 1, j); if (prof === 0 && !/[!=]==$/.test(avant) && !/^\s*[!=]==/.test(texte.slice(j + 1))) l.push(mot); i = j; avant += '§'; continue; }
      if ('([{'.includes(c)) prof++; else if (')]}'.includes(c) && --prof < 0) break;
      if (c === ',' && prof === 0 && methode !== 'preparer') break;
      if (c.trim()) avant += c;
    }
  }
  return l;
}
const demandes = (methode: string): [string, string][] => fichiers.flatMap(f => noms(readFileSync(new URL(f, RACINE), 'utf8'), methode).map((n): [string, string] => [f, n]));

describe('les appels du jeu', () => {
  it('sait lire un appel', () => {
    expect(noms("son.jouer(a === 'x' || 'y' !== b ? 'porte' : f('z') ?? 'voyage', { u: 'non' }); son.jouer('toucher');", 'jouer')).toEqual(['porte', 'voyage', 'toucher']);
    expect(noms("son.preparer('combat', 'boss')", 'preparer')).toEqual(['combat', 'boss']);
    expect(demandes('jouer').length).toBeGreaterThan(10);
  });
  it.each([
    ['jouer', (n: string) => n in EFFETS], ['musique', (n: string) => nomMusique(n) in MUSIQUES], ['ambiance', (n: string) => n in AMBIANCES || ambiancePour(n) !== null],
    ['preparer', (n: string) => n in MUSIQUES || Object.values(EFFETS).some(e => e.famille === n)]
  ] as const)('son.%s ne demande que des noms connus', (methode, connu) => { expect(demandes(methode).filter(([, n]) => !connu(n))).toEqual([]); });
});

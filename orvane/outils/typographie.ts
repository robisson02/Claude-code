// npx tsx outils/typographie.ts [zone…] : met les espaces insécables, les apostrophes droites et les « … » dans les textes de
// donnees/communs et donnees/zones (ou des seules zones citées). La mise en page des fichiers ne bouge pas. Le grimoire
// (donnees/sorts) reste tel quel : l'écran met ses espaces à l'affichage.
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { DONNEES, lanceDirectement, RACINE } from './lib/json';
import { insecables } from './lib/textes';

/** Corrige les textes d'un fichier JSON sans toucher au reste. */
export function corrigerJson(brut: string): string {
  return brut.replace(/"(?:[^"\\]|\\.)*"/g, litteral => {
    const t = JSON.parse(litteral) as string;
    // Les identifiants, couleurs et lignes de plan n'ont ni espace ni ponctuation de phrase.
    if (!/[ \u00A0\u202F!?’]|\p{L}\.\.\./u.test(t) || !/\p{L}{2}/u.test(t)) return litteral;
    const bon = insecables(t);
    return bon === t ? litteral : JSON.stringify(bon);
  });
}

if (lanceDirectement(import.meta)) {
  const zones = process.argv.slice(2);
  const dossiers = zones.length ? zones.map(z => (z === 'communs' ? join(DONNEES, 'communs') : join(DONNEES, 'zones', z))) : [join(DONNEES, 'communs'), join(DONNEES, 'zones')];
  let n = 0;
  const voir = (p: string) => {
    if (statSync(p).isDirectory()) { for (const e of readdirSync(p)) voir(join(p, e)); return; }
    if (!p.endsWith('.json') || p.endsWith('courbes.json')) return;
    const brut = readFileSync(p, 'utf8'), bon = corrigerJson(brut);
    if (bon !== brut) { writeFileSync(p, bon); n++; console.log(`Corrigé : ${relative(RACINE, p)}`); }
  };
  for (const d of dossiers) voir(d);
  console.log(n ? `${n} fichier(s) corrigé(s).` : 'Rien à corriger.');
}

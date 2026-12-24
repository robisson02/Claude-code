// Les données communes écrites par un outil (tenues de métier, élevage) : on les dépose, ou l'on vérifie qu'elles suivent leur fiche.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DONNEES, ecrireJson, joliJson } from './json';

/** Écrit donnees/communs/<dossier>/<table>.json ; avec --verifier, dit seulement ce qui n'est plus à jour. Termine le programme. */
export function deposerCommuns(dossier: string, tables: Record<string, unknown[]>, outil: string, bilan: string): never {
  const verifier = process.argv.includes('--verifier');
  let vieux = 0;
  for (const [nom, liste] of Object.entries(tables)) {
    const chemin = join(DONNEES, 'communs', dossier, `${nom}.json`);
    if (existsSync(chemin) && readFileSync(chemin, 'utf8') === joliJson(liste)) continue;
    vieux++;
    if (!verifier) ecrireJson(chemin, liste);
  }
  console.log(!verifier ? bilan : vieux ? `${dossier} : ${vieux} fichier(s) pas à jour, lance « npx tsx ${outil} ».` : `${dossier} : à jour.`);
  process.exit(verifier && vieux ? 1 : 0);
}

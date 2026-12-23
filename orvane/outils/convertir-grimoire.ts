// npx tsx outils/convertir-grimoire.ts : reprend le grimoire équilibré du prototype (ancien/grimoire.js, 256 sorts) et l'écrit dans
// donnees/sorts/<classe>.json, liste de 16 paires { base, declinaison }. Aucune valeur n'est changée. Le script refuse d'écrire si les
// deux copies du prototype (ancien/grimoire.js et ancien/verif/grimoire/) ne disent pas la même chose, ou s'il manque quelque chose.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { runInNewContext } from 'node:vm';
import { CLASSES, type ClasseId } from '../src/types/commun';
import type { SortDef } from '../src/types/contenu';
import { DONNEES, ecrireJson, lanceDirectement, lireJson, RACINE } from './lib/json';

export interface Paire { base: SortDef; declinaison: SortDef }
export type Grimoire = Record<ClasseId, Paire[]>;

/** Le grimoire du prototype, tel quel (le fichier est un script de navigateur). */
export function lireAncienGrimoire(): Grimoire {
  const bac: { module: { exports: unknown } } = { module: { exports: {} } };
  runInNewContext(readFileSync(join(RACINE, 'ancien', 'grimoire.js'), 'utf8'), bac);
  return JSON.parse(JSON.stringify(bac.module.exports)) as Grimoire;
}

/** Vide si tout est complet : 8 classes, 16 emplacements, deux sorts par emplacement, `change` sur chaque déclinaison. */
export function verifierGrimoire(g: Grimoire): string[] {
  const pb: string[] = [];
  const vus = new Map<string, string>();
  for (const classe of CLASSES) {
    const paires = g[classe] ?? [];
    if (paires.length !== 16) pb.push(`${classe} : ${paires.length} emplacements au lieu de 16`);
    paires.forEach(({ base, declinaison }, i) => {
      const ici = `${classe}, emplacement ${i + 1}`;
      if (!base || !declinaison) { pb.push(`${ici} : il manque le sort ou sa déclinaison`); return; }
      if (base.emplacement !== i + 1 || declinaison.emplacement !== i + 1) pb.push(`${ici} : mauvais numéro d'emplacement`);
      if (base.declinaisonDe) pb.push(`${ici} : « ${base.nom} » ne devrait pas être une déclinaison`);
      if (declinaison.declinaisonDe !== base.id) pb.push(`${ici} : « ${declinaison.nom} » ne renvoie pas à « ${base.id} »`);
      if (!declinaison.change?.trim()) pb.push(`${ici} : « ${declinaison.nom} » ne dit pas ce qui change`);
      for (const s of [base, declinaison]) {
        if (s.classe !== classe) pb.push(`${ici} : « ${s.nom} » n'est pas de la bonne classe`);
        for (const cle of [s.id, `nom ${s.nom.toLowerCase()}`]) {
          if (vus.has(cle)) pb.push(`${ici} : « ${cle} » existe déjà (${vus.get(cle)})`);
          vus.set(cle, ici);
        }
      }
    });
  }
  return pb;
}

if (lanceDirectement(import.meta)) {
  const g = lireAncienGrimoire();
  const pb = verifierGrimoire(g);
  for (const classe of CLASSES) {
    const copie = lireJson(join(RACINE, 'ancien', 'verif', 'grimoire', `${classe}.json`));
    if (JSON.stringify(copie) !== JSON.stringify(g[classe])) pb.push(`${classe} : ancien/grimoire.js et ancien/verif/grimoire/${classe}.json diffèrent`);
  }
  if (pb.length) { console.error(pb.join('\n')); process.exit(1); }
  for (const classe of CLASSES) ecrireJson(join(DONNEES, 'sorts', `${classe}.json`), g[classe]);
  console.log(`${CLASSES.length} grimoires écrits dans donnees/sorts/ : ${CLASSES.reduce((n, k) => n + g[k].length * 2, 0)} sorts, aucune valeur changée.`);
}

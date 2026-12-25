// Les succès communs à tout le jeu : ce qu'ils comptent existe, et « tous » veut bien dire tous.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { chargerDisque } from '../../outils/charge-disque';
import { DONNEES, lireJson, RACINE } from '../../outils/lib/json';
import { estChezSoi } from '../../src/donnees/chez-soi';
import { COMPTEURS } from '../../outils/validation/quetes';
import { D } from '../../src/donnees';
import { graphe } from '../../src/monde/graphe';
import type { ObjetDef } from '../../src/types/contenu';

const condition = (id: string) => D.succes(`communs.${id}`).condition;
const tries = (l: readonly string[]) => [...l].sort();

describe('les succès communs', () => {
  beforeAll(() => chargerDisque());

  it('chaque compteur est tenu quelque part dans src/systeme', () => {
    const dossier = join(RACINE, 'src/systeme'), code = readdirSync(dossier).filter(f => f.endsWith('.ts')).map(f => readFileSync(join(dossier, f), 'utf8')).join('\n');
    expect(COMPTEURS.filter(c => !code.includes(`'${c}'`))).toEqual([]);
  });
  it('tous les secrets, tous les fours', () => {
    expect(condition('secrets-4')).toEqual({ type: 'compteur', compteur: 'secrets', n: D.tout.secrets.length });
    // Celui de l'Arrière-boutique est toujours chaud : il ne s'allume pas
    const fours = [...graphe().noeuds.values()].flatMap(n => n.passages).filter(p => p.moyen === 'four-banal' && !estChezSoi(p.carte));
    expect(new Set(fours.map(p => p.carte)).size).toBe(fours.length);
    expect(condition('fours-3')).toEqual({ type: 'compteur', compteur: 'fours-allumes', n: fours.length });
  });
  it('toutes les mascottes, montures, Fèves de légende et bêtes rares', () => {
    const objets = (id: string) => { const c = condition(id); return c.type === 'collection' ? tries(c.objets) : []; };
    const pieces = (bon: (e: NonNullable<ReturnType<typeof D.objet>['equipement']>) => unknown) => tries(D.tout.objets.filter(o => o.equipement && bon(o.equipement)).map(o => o.id));
    // Celles des pays d'un côté, celles que l'Éleveur apprivoise de l'autre
    const deLEleveur = objets('elevage'), desPays = (l: string[]) => l.filter(x => !deLEleveur.includes(x));
    expect(deLEleveur).toEqual(tries((lireJson(join(DONNEES, 'communs/elevage/objets.json')) as ObjetDef[]).filter(o => o.equipement).map(o => o.id)));
    expect(objets('mascottes')).toEqual(desPays(pieces(e => e.mascotte)));
    expect(objets('montures')).toEqual(desPays(pieces(e => e.monture)));
    for (const [id, l] of [['mascottes', objets('mascottes')], ['montures', objets('montures')], ['elevage', deLEleveur]] as const) expect(D.succes(`communs.${id}`).texte).toContain(` ${l.length} `);
    expect(objets('feves')).toEqual(pieces(e => e.qualite === 'feve'));
    const rares = condition('rares-3');
    expect(rares.type === 'monstres' ? tries(rares.monstres) : []).toEqual(tries(D.tout.monstres.filter(m => m.rare).map(m => m.id)));
  });
  it('deux succès ne portent pas le même nom, ni deux titres le même texte', () => {
    const doubles = (l: string[]) => l.filter((x, i) => l.indexOf(x) !== i);
    expect(doubles(D.tout.succes.filter(s => s.id.startsWith('communs.')).map(s => s.nom))).toEqual([]);
    expect(doubles(D.tout.succes.flatMap(s => (s.titre ? [s.titre] : [])))).toEqual([]);
  });
});

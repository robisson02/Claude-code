// Les succès communs à tout le jeu : ce qu'ils comptent existe, et « tous » veut bien dire tous.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { chargerDisque } from '../../outils/charge-disque';
import { RACINE } from '../../outils/lib/json';
import { COMPTEURS } from '../../outils/validation/quetes';
import { D } from '../../src/donnees';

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
    expect(condition('fours-3')).toEqual({ type: 'compteur', compteur: 'fours-allumes', n: D.tout.zones.flatMap(z => z.cartes).filter(c => c.role === 'village').length });
  });
  it('toutes les mascottes, montures, Fèves de légende et bêtes rares', () => {
    const objets = (id: string) => { const c = condition(id); return c.type === 'collection' ? tries(c.objets) : []; };
    const pieces = (bon: (e: NonNullable<ReturnType<typeof D.objet>['equipement']>) => unknown) => tries(D.tout.objets.filter(o => o.equipement && bon(o.equipement)).map(o => o.id));
    expect(objets('mascottes')).toEqual(pieces(e => e.mascotte));
    expect(objets('montures')).toEqual(pieces(e => e.monture));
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

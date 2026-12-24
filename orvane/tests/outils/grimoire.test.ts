import { describe, expect, it } from 'vitest';
import { join } from 'node:path';
import { lireAncienGrimoire, verifierGrimoire, type Grimoire } from '../../outils/convertir-grimoire';
import { DONNEES, lireJson } from '../../outils/lib/json';
import { couverture, verifierGrimoireDeClasse, verifierSort } from '../../outils/validation/sorts';
import { CLASSES, ELEMENTS } from '../../src/types/commun';
import type { SortDef } from '../../src/types/contenu';

const grimoire = Object.fromEntries(CLASSES.map(c => [c, lireJson(join(DONNEES, 'sorts', `${c}.json`))])) as unknown as Grimoire;
const sortsDe = (c: (typeof CLASSES)[number]): SortDef[] => grimoire[c].flatMap(p => [p.base, p.declinaison]);
const tous = CLASSES.flatMap(sortsDe);

describe('grimoire converti', () => {
  it('compte 8 classes de 16 paires : 256 sorts, tous d\'identifiant différent', () => {
    for (const c of CLASSES) expect(grimoire[c]).toHaveLength(16);
    expect(tous).toHaveLength(256);
    expect(new Set(tous.map(s => s.id)).size).toBe(256);
    expect(verifierGrimoire(grimoire)).toEqual([]);
  });

  it('range chaque paire à son emplacement, la déclinaison après son sort de base', () => {
    for (const c of CLASSES) grimoire[c].forEach(({ base, declinaison }, i) => {
      expect([base.emplacement, declinaison.emplacement]).toEqual([i + 1, i + 1]);
      expect(base.declinaisonDe).toBeNull();
      expect(declinaison.declinaisonDe).toBe(base.id);
      expect(declinaison.niveau).toBeGreaterThanOrEqual(base.niveau);
    });
  });

  it('dit ce qui change pour chaque déclinaison', () => {
    for (const c of CLASSES) for (const { declinaison } of grimoire[c]) expect(declinaison.change?.trim().length, declinaison.id).toBeGreaterThan(5);
  });

  // Ces cinq-là ne faisaient pas ce que leur texte promettait (tests/combat/promesses.test.ts) : seules leurs briques et leur phrase ont changé.
  const TENUS: Partial<Record<(typeof CLASSES)[number], string[]>> = {
    bouchevalier: ['bouchevalier.chef-d-oeuvre-l-etal-royal'], levainqueur: ['levainqueur.chef-d-oeuvre-la-grande-fournee'], patissorcier: ['patissorcier.glacage', 'patissorcier.glacage-a-la-louche'], pateladin: ['pateladin.pate-en-croute']
  };
  // Redits autrement, sans rien changer au sort : « toi seul » ne convient pas à tout le monde.
  const REDITS = ['levainqueur.levee-de-boucliers'];
  it('n\'a changé que les dégâts de l\'ancien prototype, pour mettre les cinq éléments à égalité, et cinq sorts qui ne tenaient pas parole', () => {
    const ancien = lireAncienGrimoire(), coups = (x: unknown): number[] => [...JSON.stringify(x).matchAll(/"type":"degats","element":"\w","min":(\d+),"max":(\d+)/g)].flatMap(m => [Number(m[1]), Number(m[2])]);
    const sansCoups = (x: unknown): unknown => JSON.parse(JSON.stringify(x, (k, v) => (v && v.type === 'degats' ? { ...v, min: 0, max: 0, maitre: 0 } : v)));
    for (const c of CLASSES) {
      const sansTenus = (g: Grimoire): unknown => sansCoups(g[c].map(p => [p.base, p.declinaison].map(s => (TENUS[c]?.includes(s.id) ? { ...s, texte: '', effets: [] } : REDITS.includes(s.id) ? { ...s, change: '' } : s))));
      expect(sansTenus(grimoire)).toEqual(sansTenus(ancien));
      const avant = coups(ancien[c]), apres = coups(grimoire[c]);
      expect(apres).toHaveLength(avant.length);
      for (const [i, v] of apres.entries()) { expect(v).toBeGreaterThanOrEqual(avant[i]!); expect(v).toBeLessThanOrEqual(Math.ceil(avant[i]! * 1.4)); }
    }
  });

  it('respecte le contrat des sorts, un par un', () => {
    const problemes = tous.flatMap(s => verifierSort(s, 'classe').map(p => `${s.id} › ${p.ou} : ${p.message}`));
    expect(problemes).toEqual([]);
  });

  it('répartit les cinq éléments dans chaque classe', () => {
    for (const c of CLASSES) {
      expect(verifierGrimoireDeClasse(c, sortsDe(c))).toEqual([]);
      const total = couverture(sortsDe(c), 200);
      for (const e of ELEMENTS) expect(total[e], `${c} en ${e}`).toBeGreaterThanOrEqual(4);
    }
  });
});

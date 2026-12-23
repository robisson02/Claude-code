// Ce que propose l'écran de création : tout doit exister, tenir et se lire.
import { describe, expect, it } from 'vitest';
import { D } from '../../src/donnees';
import { systeme } from '../../src/systeme';
import { CLASSES } from '../../src/types/commun';
import { allureDuMetier, CHEMISES, CHEVEUX, elementsForts, GALONS, nomAuHasard, ORDRE, PEAUX, sortsPhares, TABLIERS, YEUX } from '../../src/ui/panneaux/creation/metiers';

const NOM_MAX = 20;

describe('la création d\'un artisan', () => {
  it('propose les huit métiers, une fois chacun', () => {
    expect([...ORDRE].sort()).toEqual([...CLASSES].sort());
  });
  it.each(ORDRE)('présente %s : trois sorts à lui, deux éléments forts', c => {
    const phares = sortsPhares(c), du = new Set(D.grimoire(c).map(x => x.base.id));
    expect(new Set(phares.map(s => s.id)).size).toBe(3);
    for (const s of phares) { expect(du.has(s.id)).toBe(true); expect(s.nom).toBeTruthy(); }
    expect(new Set(elementsForts(c)).size).toBe(2);
  });
  it('n\'a que des teintes valides, jamais deux fois la même, toutes nommées', () => {
    for (const l of [PEAUX, CHEVEUX, YEUX, TABLIERS, CHEMISES, GALONS]) {
      expect(l.every(([v, nom]) => /^#[0-9A-F]{6}$/i.test(v) && nom.length > 1)).toBe(true);
      expect(new Set(l.map(([v]) => v)).size).toBe(l.length);
    }
  });
  it('part de teintes qui sont dans les palettes', () => {
    for (const c of ORDRE) {
      const a = allureDuMetier(c, 'f');
      expect(PEAUX.map(([v]) => v)).toContain(a.peau);
      expect([...CHEVEUX.map(([v]) => v), '#5B9250']).toContain(a.cheveux);
      expect(CHEMISES.map(([v]) => v)).toContain(a.tenue[1]);
      expect(GALONS.map(([v]) => v)).toContain(a.tenue[2]);
    }
  });
  it('tire des noms que les systèmes acceptent tels quels, sans redonner le même', () => {
    const vus = new Set<string>();
    for (const sexe of ['f', 'h'] as const) {
      let avant = '';
      for (let i = 0; i <= 200; i++) { const n = nomAuHasard(sexe, avant, i / 200); expect(n).not.toBe(avant); avant = n; vus.add(n); }
    }
    expect(vus.size).toBeGreaterThan(30);
    const compte = systeme.nouveauCompte();
    for (const nom of vus) {
      expect(nom.length).toBeLessThanOrEqual(NOM_MAX);
      expect(systeme.creerArtisan({ ...compte, artisans: [] }, { nom, classe: 'levainqueur', apparence: allureDuMetier('levainqueur', 'f') }).nom).toBe(nom);
    }
  });
});

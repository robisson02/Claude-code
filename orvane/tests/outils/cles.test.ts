// Ce que l'image d'un objet ne doit jamais décider : la recette des clés. Et l'inverse : chaque renfort d'un artisan a la sienne.
import { beforeAll, describe, expect, it } from 'vitest';
import { chargerDisque } from '../../outils/charge-disque';
import { contenuCourant, D } from '../../src/donnees';
import { dessinRenfort } from '../../src/rendu/monstres';

beforeAll(() => { chargerDisque(); });

describe('les clés de donjon', () => {
  const EBAUCHES = ['ficelle-de-cuisine', 'pate-a-cle', 'ebauche-de-cle'];
  it('se fabriquent selon leur niveau : au four les premières, à l\'établi de l\'Outilleur ensuite', () => {
    expect(D.tout.donjons.length).toBe(27);
    for (const d of D.tout.donjons) {
      const r = D.tout.recettes.find(x => x.objet === d.cle)!, L = D.objet(d.cle).niveau, base = r.ingredients.map(g => g.objet).filter(o => EBAUCHES.includes(o));
      expect([d.cle, r.metier, ...base]).toEqual([d.cle, L < 20 ? 'cuisinier' : 'outilleur', L < 10 ? EBAUCHES[0] : L < 20 ? base[0] : EBAUCHES[2]]);
    }
  });
  it('ce que le pays vend pour faire une clé sert bien à la sienne', () => {
    for (const d of D.tout.donjons) {
      const vendues = D.tout.boutiques.filter(b => b.id.startsWith(`${d.zone}.`)).flatMap(b => b.articles.map(x => x.objet)).filter(o => o === EBAUCHES[1] || o === EBAUCHES[2]);
      for (const o of vendues) expect(D.tout.recettes.find(x => x.objet === d.cle)!.ingredients.map(g => g.objet), `${d.zone} vend ${o}`).toContain(o);
    }
  });
});

describe('les renforts des artisans', () => {
  it('Commis et Ustensiles ont chacun leur image, au lieu d\'un four à pain', () => {
    const noms = new Set<string>(), voir = (x: unknown, sort: string): void => {
      if (!x || typeof x !== 'object') return;
      const o = x as Record<string, unknown>;
      if (o.quoi === 'ustensile') noms.add(String(o.nom ?? sort));
      if (o.commis && typeof o.commis === 'object') noms.add(String((o.commis as { nom?: string }).nom ?? sort));
      for (const y of Object.values(o)) voir(y, sort);
    };
    for (const s of contenuCourant().sorts.values()) if (s.classe) voir(s.effets, s.nom);
    expect(noms.size).toBeGreaterThan(8);
    expect([...noms].filter(n => dessinRenfort(n, null) === 'four-pain')).toEqual([]);
  });
});

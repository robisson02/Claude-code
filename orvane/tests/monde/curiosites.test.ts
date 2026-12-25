// Les curiosités : une ou deux par carte, bien en vue, jamais deux fois la même en ligne droite, et rien de bouché.
import { beforeAll, describe, expect, it } from 'vitest';
import { chargerDisque } from '../../outils/charge-disque';
import { D } from '../../src/donnees';
import { monde, verifierCarte } from '../../src/monde';
import { CURIOSITES, curiositesDe } from '../../src/monde/curiosites';
import { BORDS, contexteDe, graphe } from '../../src/monde/graphe';
import { generer } from '../../src/monde/generateur';
import { aPied, autourDe } from '../../src/monde/secrets';
import { creerAlea } from '../../src/noyau/alea';
import { jeu } from '../../src/noyau/jeu';
import { systeme } from '../../src/systeme';
import { toutDroit } from '../../src/monde/chasse';

describe('les curiosités', () => {
  beforeAll(() => { chargerDisque(); jeu.sansSauvegarde(); });

  it('se partagent le monde sans se répéter en ligne droite', () => {
    const fois = new Map<string, number>(), doubles: string[] = [];
    for (const id of graphe().noeuds.keys()) {
      for (const k of curiositesDe(id)) fois.set(k, (fois.get(k) ?? 0) + 1);
      for (const b of BORDS) for (const v of toutDroit(id, b, () => true, CURIOSITES.ligne).slice(1)) for (const k of curiositesDe(v)) if (curiositesDe(id).includes(k)) doubles.push(`${id} ${b} ${v} : ${k}`);
    }
    expect(fois.size).toBe(D.tout.curiosites.length);
    expect(Math.max(...fois.values()) - Math.min(...fois.values())).toBeLessThanOrEqual(4);
    expect(doubles).toEqual([]);
  });

  it('se posent bien en vue sans rien déranger', () => {
    const cartes = creerAlea('essai des curiosités').melange([...graphe().noeuds.keys()].filter(id => curiositesDe(id).length)).slice(0, 45);
    let posees = 0, voulues = 0;
    for (const id of cartes) {
      const c = monde.carte(id), nue = generer(contexteDe(id)), libre = aPied(c), l = c.decors.filter(d => D.existe('curiosite', d.id));
      voulues += curiositesDe(id).length; posees += l.length;
      expect(verifierCarte(c), id).toEqual(verifierCarte(nue));
      for (const d of l) { expect(autourDe({ case: d.case, emprise: [1, 1] }).filter(libre), `${id} ${d.id}`).toHaveLength(4); expect(c.terrain[d.case[1]]![d.case[0]]).toBe('plein'); }
      // Le reste de la carte n'a pas bougé
      expect({ ...c, decors: [], terrain: [] }).toEqual({ ...nue, decors: [], terrain: [] });
    }
    expect(posees / voulues).toBeGreaterThan(0.95);
  });

  it('entrent dans la collection la première fois qu\'on les touche', () => {
    const compte = systeme.nouveauCompte(), a = systeme.creerArtisan(compte, { nom: 'Basile', classe: 'levainqueur', apparence: { sexe: 'h' } } as never), [un, deux] = D.tout.curiosites;
    expect(systeme.voirCuriosite(compte, a, un!.id)).toMatchObject({ nouvelle: true, vues: 1, total: 40 });
    expect(systeme.voirCuriosite(compte, a, un!.id)).toMatchObject({ nouvelle: false, vues: 1 });
    expect(systeme.voirCuriosite(compte, a, deux!.id)).toMatchObject({ nouvelle: true, vues: 2 });
    expect(compte.compteurs.curiosites).toBe(2);
    expect(D.succes('communs.curiosites-4').condition).toEqual({ type: 'compteur', compteur: 'curiosites', n: D.tout.curiosites.length });
  });
});

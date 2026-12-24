// Les noms propres au milieu d'une phrase : « au Compagnon », jamais « à Le Compagnon ».
import { describe, expect, it } from 'vitest';
import { aQui, dansLaPhrase, deQui } from '../../src/noyau/textes';

describe('articles', () => {
  it('« à » devant un nom', () => {
    expect(aQui('Le Compagnon du Tour')).toBe('au Compagnon du Tour');
    expect(aQui('Les Coucous')).toBe('aux Coucous');
    expect(aQui('La Mère Poule')).toBe('à la Mère Poule');
    expect(aQui("L'œuf oublié")).toBe("à l'œuf oublié");
    expect(aQui('Octave Bidon')).toBe('à Octave Bidon');
    expect(aQui('Léa')).toBe('à Léa');
    expect(aQui('Professeur Couenne')).toBe('au Professeur Couenne');
    expect(aQui('Mère Fournil')).toBe('à Mère Fournil');
  });
  it('« de » devant un nom', () => {
    expect(deQui('Le Sphinx')).toBe('du Sphinx');
    expect(deQui('Les Coucous')).toBe('des Coucous');
    expect(deQui('La Favorite')).toBe('de la Favorite');
    expect(deQui("L'épouvantail")).toBe("de l'épouvantail");
    expect(deQui('Alba')).toBe("d'Alba");
    expect(deQui('Capitaine Rhum-Steak')).toBe('du Capitaine Rhum-Steak');
    expect(dansLaPhrase('Professeur Couenne')).toBe('le Professeur Couenne');
    expect(deQui('Émile')).toBe("d'Émile");
    expect(deQui('Mona')).toBe('de Mona');
  });
  it('un nom au milieu de la phrase', () => {
    expect(dansLaPhrase('Le Vivaloup')).toBe('le Vivaloup');
    expect(dansLaPhrase('Lézard-Prix')).toBe('Lézard-Prix');
    expect(dansLaPhrase('Lestrange')).toBe('Lestrange');
  });
});

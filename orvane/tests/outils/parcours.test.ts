// Le jeu entier, du premier niveau à la dernière quête écrite, mené par le joueur virtuel (outils/parcours.ts).
import { beforeAll, describe, expect, it } from 'vitest';
import { chargerDisque } from '../../outils/charge-disque';
import { Joueur, type Bilan } from '../../outils/parcours';
import { D } from '../../src/donnees';

let bilan: Bilan;
beforeAll(() => { chargerDisque(); bilan = new Joueur().jouer(); }, 60000);

describe('toute l\'histoire', () => {
  it('chaque quête se prend, se fait et se rend, avec ce que le jeu donne vraiment', () => {
    expect(bilan.blocages).toEqual([]);
    expect(bilan.jamais).toEqual([]);
    expect(bilan.finies).toHaveLength(D.tout.quetes.filter(q => q.type !== 'jour').length);
  });
  it('aucune quête ne demande une corvée', () => expect(bilan.corvees).toEqual([]));
  it('on peut aller partout et rencontrer tout le monde', () => {
    expect(bilan.cartesPerdues).toEqual([]);
    expect(bilan.habitantsPerdus).toEqual([]);
  });
  it('chaque secret se perce encore, une fois l\'histoire finie', () => expect(bilan.secretsPerdus).toEqual([]));
});

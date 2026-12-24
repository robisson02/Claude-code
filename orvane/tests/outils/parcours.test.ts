// Le jeu entier, du premier niveau à la dernière quête écrite, mené par le joueur virtuel (outils/parcours.ts).
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { chargerDisque } from '../../outils/charge-disque';
import { Joueur, type Bilan } from '../../outils/parcours';
import { RACINE } from '../../outils/lib/json';
import { D } from '../../src/donnees';
import { systeme } from '../../src/systeme';
import { CLASSES } from '../../src/types/commun';

let bilan: Bilan, a_faire: number;
beforeAll(() => { chargerDisque(); const j = new Joueur(); a_faire = systeme.quetesPour(j.a).filter(q => q.type !== 'jour').length; bilan = j.jouer(); }, 60000);

describe('toute l\'histoire', () => {
  it('chaque quête se prend, se fait et se rend, avec ce que le jeu donne vraiment', () => {
    expect(bilan.blocages).toEqual([]);
    expect(bilan.jamais).toEqual([]);
    expect(bilan.finies).toHaveLength(a_faire);
    expect(a_faire).toBeLessThanOrEqual(D.tout.quetes.length);
  });
  it('aucune quête ne demande une corvée', () => expect(bilan.corvees).toEqual([]));
  it('on peut aller partout et rencontrer tout le monde', () => {
    expect(bilan.cartesPerdues).toEqual([]);
    expect(bilan.habitantsPerdus).toEqual([]);
  });
  it('chaque secret se perce encore, une fois l\'histoire finie', () => expect(bilan.secretsPerdus).toEqual([]));
});

describe('les quêtes de classe', () => {
  it.each(CLASSES.filter(c => existsSync(join(RACINE, 'docs/classes', `${c}.json`))))('%s : les cinq quêtes de son métier vont jusqu\'au chef-d\'œuvre', classe => {
    const j = new Joueur(() => undefined, classe, ['classe']), b = j.jouer();
    expect(b.blocages).toEqual([]);
    expect(b.corvees).toEqual([]);
    expect(b.finies).toHaveLength(5);
    expect(systeme.sortsConnus(j.a).find(s => s.emplacement === 16)!.debloque).toBe(true);
  }, 30000);
});

// Les files d'attente de l'interface : les annonces (une à la fois) et les petites bandes de messages (trois au plus).
import { beforeEach, describe, expect, it } from 'vitest';
import { BANDES_MAX, Bandes, FileDAttente, tempsDeLecture } from '../../src/ui/base/files';

describe('les annonces', () => {
  let vues: string[], prevus: (() => void)[], cachees: number, file: FileDAttente<string>;
  /** Laisse passer le temps d'une annonce. */
  const tour = () => prevus.shift()?.();
  beforeEach(() => {
    vues = []; prevus = []; cachees = 0;
    file = new FileDAttente<string>({ montrer: x => { vues.push(x); }, cacher: () => { cachees++; }, duree: () => 100, pareil: (a, b) => a === b, urgente: x => x === 'boss', plusTard: f => { prevus.push(f); } });
  });

  it('passent une par une, dans l\'ordre, puis l\'écran se libère', () => {
    file.ajouter('niveau'); file.ajouter('succès');
    expect(vues).toEqual(['niveau']);
    tour();
    expect(vues).toEqual(['niveau', 'succès']);
    expect(cachees).toBe(0);
    tour();
    expect(cachees).toBe(1);
    expect(file.longueur).toBe(0);
  });
  it('ne se répètent pas, à l\'écran comme en attente', () => {
    expect([file.ajouter('niveau'), file.ajouter('niveau'), file.ajouter('succès'), file.ajouter('succès')]).toEqual([true, false, true, false]);
    expect(file.longueur).toBe(2);
  });
  it('attendent la fin d\'un combat : celle qui est à l\'écran finit, les autres patientent', () => {
    file.ajouter('niveau'); file.retenir(true); file.ajouter('succès');
    tour();
    expect(vues).toEqual(['niveau']);
    file.retenir(false);
    expect(vues).toEqual(['niveau', 'succès']);
  });
  it('laissent entrer un boss en plein combat, sans relâcher les autres', () => {
    file.retenir(true); file.ajouter('niveau'); file.ajouter('boss');
    expect(vues).toEqual(['boss']);
    tour();
    expect(vues).toEqual(['boss']);
    file.retenir(false);
    expect(vues).toEqual(['boss', 'niveau']);
  });
  it('s\'effacent devant une boîte à lire, et repassent en entier quand elle se ferme', () => {
    file.ajouter('succès'); file.ajouter('niveau');
    file.retenir(true, true);
    expect(cachees).toBe(1);
    expect(file.longueur).toBe(2);
    tour(); // le délai de la première, reprise entre-temps
    expect(vues).toEqual(['succès']);
    file.retenir(false);
    expect(vues).toEqual(['succès', 'succès']);
    tour();
    expect(vues).toEqual(['succès', 'succès', 'niveau']);
    tour();
    expect(file.longueur).toBe(0);
  });
  it('oublient ce que l\'addition a déjà dit', () => {
    file.retenir(true); file.ajouter('niveau'); file.ajouter('zone');
    file.oublier(x => x === 'niveau');
    file.retenir(false);
    expect(vues).toEqual(['zone']);
  });
});

describe('les bandes de messages', () => {
  let b: Bandes;
  const textes = () => b.visibles.map(x => x.texte);
  beforeEach(() => { b = new Bandes(); });

  it('sont trois au plus ; la suivante prend la place de la première lue', () => {
    for (const t of ['a', 'b', 'c', 'd']) b.ajouter(t, 'info', 0);
    expect(textes()).toEqual(['a', 'b', 'c']);
    b.passer(b.prochaine(0)!);
    expect(textes()).toEqual(['b', 'c', 'd']);
    expect(b.visibles).toHaveLength(BANDES_MAX);
  });
  it('comptent les messages identiques au lieu de les empiler', () => {
    b.ajouter('Pas assez de CM', 'refus', 0); b.ajouter('Pas assez de CM', 'refus', 500);
    expect(b.visibles).toHaveLength(1);
    expect(b.visibles[0]).toMatchObject({ n: 2, fin: 500 + tempsDeLecture('Pas assez de CM') });
  });
  it('laissent passer un refus devant les autres : il répond à un geste', () => {
    for (const t of ['a', 'b', 'c', 'd']) b.ajouter(t, 'butin', 0);
    b.ajouter('Trop loin', 'refus', 10);
    expect(textes()).toEqual(['b', 'c', 'Trop loin']);
  });
  it('s\'en vont toutes seules, puis plus rien n\'est à prévoir', () => {
    b.ajouter('Partie sauvegardée.', 'info', 0);
    b.passer(b.prochaine(0)!);
    expect(textes()).toEqual([]);
    expect(b.prochaine(9999)).toBeNull();
  });
});

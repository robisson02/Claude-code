// La Commande montrée prise à la mise en place est bien celle que le moteur retient au départ.
import { beforeAll, describe, expect, it } from 'vitest';
import { commandePrise } from '../../src/ui/hud/commande';
import { M, R, contenuEssai } from '../combat/ancien';

beforeAll(() => { contenuEssai(); });

/** Un combat en place ; `choix` est ce que touche le joueur (rien du tout si absent). */
function depart(choix?: (proposees: string[]) => string | null): { montree: string | null; retenue: string | null; proposees: string[] } {
  const e = R.creerCombat({ carte: M.carte(), graine: 3, artisans: [{ id: 'a', classe: 'levainqueur', niveau: 6 }], monstres: M.groupe('fourneau', 'grumeaux'), options: { commande: 'auto' } });
  const { proposees } = e.commande;
  if (choix) R.choisirCommande(e, choix(proposees));
  const montree = commandePrise(e.commande);
  R.commencer(e);
  return { montree, retenue: e.commande.choisie, proposees };
}

describe('la Commande montrée prise', () => {
  it('est la première proposée tant qu\'on n\'a rien touché', () => {
    const d = depart();
    expect(d.montree).toBe(d.proposees[0]);
    expect(d.retenue).toBe(d.montree);
  });
  it('est celle qu\'on a choisie', () => {
    const d = depart(p => p[1]!);
    expect(d.montree).toBe(d.proposees[1]);
    expect(d.retenue).toBe(d.montree);
  });
  it('n\'est aucune après un refus', () => {
    const d = depart(() => null);
    expect(d.montree).toBeNull();
    expect(d.retenue).toBeNull();
  });
  it('n\'existe pas dans un combat sans Commande', () => { expect(commandePrise(null)).toBeNull(); });
});

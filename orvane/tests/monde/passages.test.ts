// Passer d'une carte à l'autre autrement qu'à pied : conditions, prix, et le tarif des Fours banals.
import { beforeEach, describe, expect, it } from 'vitest';
import type { Contenu } from '../../src/donnees/charge';
import { monde } from '../../src/monde';
import type { PassageDef } from '../../src/types/contenu';
import { compteDe, installerEssai, terrain } from './outils';

const BARQUE: PassageDef = { id: 'barque-essai', moyen: 'barque', carte: 'pres.carte-8', vers: 'brie.carte-5', texte: 'Embarquer' };
const avec = (p: Partial<PassageDef>) => (c: Contenu) => { c.zones.get('pres')!.passages.push({ ...BARQUE, ...p }); };
const lire = (compte: ReturnType<typeof compteDe>, id = 'barque-essai', carte = 'pres.carte-8') => monde.passages(compte, carte).find(p => p.passage.id === id)!;

describe('un passage', () => {
  it('est ouvert à tous quand il ne demande rien', () => {
    installerEssai(['pres', 'brie'], avec({}));
    expect(lire(compteDe(16))).toMatchObject({ possible: true });
    expect(lire(compteDe(16)).raison).toBeUndefined();
    expect(lire(compteDe())).toMatchObject({ possible: true });
  });

  it('dit pourquoi il est fermé, et s\'ouvre quand la condition est remplie', () => {
    installerEssai(['pres', 'brie'], avec({ condition: { type: 'zone-liberee', zone: 'pres' } }));
    const c = compteDe(16), ferme = lire(c);
    expect(ferme.possible).toBe(false); expect(ferme.raison).toBeTruthy(); expect(ferme.raison).not.toContain('undefined');
    c.monde.zonesLiberees.pres = true;
    expect(lire(c)).toMatchObject({ possible: true });
    // Le retour, lui, reste toujours ouvert : on ne reste pas coincé de l'autre côté
    expect(lire(compteDe(16), 'barque-essai.retour', 'brie.carte-5')).toMatchObject({ possible: true });
  });

  it('annonce son prix à qui n\'a pas assez de Blé', () => {
    installerEssai(['pres', 'brie'], avec({ prix: 1200 }));
    const c = compteDe(16);
    c.artisans[0]!.ble = 30;
    const { possible, raison } = lire(c);
    expect(possible).toBe(false);
    expect(raison!.replace(/\s/g, ' ')).toBe('Ce voyage coûte 1 200 Blé, tu en as 30.');
    c.artisans[0]!.ble = 1200;
    expect(lire(c)).toMatchObject({ possible: true });
  });

  it('attend qu\'un artisan existe quand il a une condition ou un prix', () => {
    installerEssai(['pres', 'brie'], avec({ prix: 5 }));
    expect(lire(compteDe())).toEqual(expect.objectContaining({ possible: false, raison: "Il faut d'abord créer un artisan." }));
  });

  it('se prend depuis une case où l\'on tient debout, à côté de la chose dessinée', () => {
    installerEssai(['pres', 'brie', 'patacombes', 'etal'], avec({}));
    let vus = 0;
    for (const c of monde.toutesLesCartes()) for (const p of monde.passages(compteDe(16), c.id)) {
      vus++;
      expect(terrain(monde.carte(c.id), p.acces), `${c.id} ${p.passage.id}`).toBe('sol');
      expect(Math.abs(p.acces[0] - p.case[0]) + Math.abs(p.acces[1] - p.case[1])).toBeLessThanOrEqual(1);
    }
    expect(vus).toBeGreaterThan(15);
  });
});

describe('le tarif des Fours banals', () => {
  beforeEach(() => { installerEssai(); });

  it('ne coûte rien sur place, et autant à l\'aller qu\'au retour', () => {
    expect(monde.prixVoyage('pres.carte-5', 'pres.carte-5')).toBe(0);
    for (const [a, b] of [['pres.carte-5', 'etal.carte-5'], ['iles.carte-5', 'friches.carte-5'], ['patacombes.carte-1', 'steppe.carte-5'], ['astrelier.carte-1', 'pres.carte-5']] as const) {
      expect(monde.prixVoyage(a, b)).toBe(monde.prixVoyage(b, a));
      expect(monde.prixVoyage(a, b)).toBeGreaterThan(0);
      expect(Number.isInteger(monde.prixVoyage(a, b))).toBe(true);
    }
  });

  it('monte avec la distance', () => {
    const prix = ['pres.carte-5', 'abyscuits.carte-5'].map(v => monde.prixVoyage('etal.carte-5', v));
    expect(prix[1]!).toBeGreaterThan(prix[0]!);
    expect(monde.prixVoyage('iles.carte-1', 'friches.carte-9')).toBeGreaterThan(monde.prixVoyage('iles.carte-1', 'etal.carte-5'));
  });

  it('compte depuis la zone du dessus quand on est sous terre', () => { expect(monde.prixVoyage('patacombes.carte-1', 'pres.carte-5')).toBe(monde.prixVoyage('etal.carte-5', 'pres.carte-5')); });

  it('garde un prix fixe depuis l\'Astrelier, hors du monde', () => {
    expect(monde.prixVoyage('astrelier.carte-1', 'iles.carte-1')).toBe(monde.prixVoyage('astrelier.carte-1', 'etal.carte-5'));
  });
});

// La route de carte en carte : le plus court, par les bords, les passages ouverts et les Fours banals allumés.
import { describe, expect, it } from 'vitest';
import { monde } from '../../src/monde';
import type { PassageDef } from '../../src/types/contenu';
import { compteDe, installerEssai } from './outils';

const BARQUE: PassageDef = { id: 'barque-essai', moyen: 'barque', carte: 'pres.carte-8', vers: 'brie.carte-5', texte: 'Embarquer' };
/** Marche en suivant la route, un pas après l'autre. */
function suivre(compte: ReturnType<typeof compteDe>, de: string, vers: string, max = 60): string[] {
  const vues = [de];
  for (let ici = de; ici !== vers && vues.length < max;) { const r = monde.route(compte, ici, [vers]); if (!r) return [...vues, 'perdu']; ici = r.vers; vues.push(ici); }
  return vues;
}

describe('la route', () => {
  it('ne dit rien quand on y est déjà, ou quand rien n\'y mène', () => {
    installerEssai(['pres']);
    const c = compteDe(16);
    expect(monde.route(c, 'pres.carte-5', ['pres.carte-5'])).toBeNull();
    expect(monde.route(c, 'pres.carte-5', ['nulle-part'])).toBeNull();
    expect(monde.route(c, 'pres.carte-5', [])).toBeNull();
  });

  it('donne le premier pas, et la distance diminue à chaque carte', () => {
    installerEssai(['pres', 'etal']);
    const c = compteDe(16);
    let ici = 'pres.carte-1', reste = Infinity;
    for (let k = 0; ici !== 'etal.carte-9'; k++) {
      const r = monde.route(c, ici, ['etal.carte-9'])!;
      expect(r.cartes).toBeLessThan(reste); reste = r.cartes;
      if (r.bord) expect(monde.voisine(ici, r.bord)).toBe(r.vers); else expect(monde.passages(c, ici).some(p => p.passage.id === r.passage)).toBe(true);
      ici = r.vers;
      expect(k).toBeLessThan(40);
    }
  });

  it('choisit la plus proche des cartes voulues', () => {
    installerEssai(['pres']);
    expect(monde.route(compteDe(16), 'pres.carte-1', ['pres.carte-9', 'pres.carte-2'])).toMatchObject({ but: 'pres.carte-2', cartes: 1 });
  });

  it('prend un passage ouvert, pas un passage fermé', () => {
    installerEssai(['pres', 'brie'], c => { c.zones.get('pres')!.passages.push({ ...BARQUE, condition: { type: 'niveau', min: 30 } }); });
    expect(monde.route(compteDe(40), 'pres.carte-8', ['brie.carte-5'])).toMatchObject({ passage: 'barque-essai', vers: 'brie.carte-5', cartes: 1 });
    expect(monde.route(compteDe(16), 'pres.carte-8', ['brie.carte-5'])?.passage).not.toBe('barque-essai');
  });

  it('ne traverse pas un donjon', () => {
    installerEssai(['pres']);
    const salles = new Set(monde.toutesLesCartes().filter(c => c.role === 'salle' || c.role === 'boss').map(c => c.id)), c = compteDe(16);
    for (const { id, coord } of monde.toutesLesCartes()) if (coord) expect(suivre(c, 'pres.carte-5', id).slice(1, -1).some(x => salles.has(x)), id).toBe(false);
  });

  it('propose le Four banal quand il épargne un long chemin, pas pour deux cartes', () => {
    installerEssai();
    const c = compteDe(200), village = (zone: string) => monde.toutesLesCartes().find(x => x.zone === zone && x.role === 'village')!.id, ici = village('pres'), loin = village('friches');
    c.artisans[0]!.ble = 1e6;
    const pied = monde.route(c, ici, [loin]);
    c.monde.fours = [ici, loin];
    const four = monde.route(c, ici, [loin])!;
    expect(four.four).toBe(loin); expect(four.cartes).toBe(3); if (pied) expect(pied.cartes).toBeGreaterThan(3);
    // Sans un grain de Blé, le four ne sert à rien : on marche
    c.artisans[0]!.ble = 0;
    expect(monde.route(c, ici, [loin])?.four).toBeUndefined();
    c.artisans[0]!.ble = 1e6;
    const voisine = Object.values({ n: monde.voisine(ici, 'N'), e: monde.voisine(ici, 'E'), s: monde.voisine(ici, 'S') }).find(Boolean)!;
    expect(monde.route(c, ici, [voisine])?.four).toBeUndefined();
  });
});

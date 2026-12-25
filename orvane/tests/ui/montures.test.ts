// Montures et mascottes sur la carte : chacune a sa taille, son image, sa selle ; la mascotte se tient où on la voit.
import { describe, expect, it } from 'vitest';
import type { Direction } from '../../src/types/commun';
import type { ObjetDef } from '../../src/types/contenu';
import atlas from '../../src/rendu/atlas.json';
import { deFace, hauteurLigne, MASCOTTES, MONTURE_ORDINAIRE, MONTURES, placesAuPied } from '../../src/rendu/montures';
import { cortege } from '../../src/scenes/compagnons';
import { construire } from '../../src/donnees/charge';
import { installer } from '../../src/donnees';
import { lireDonnees } from '../../outils/lib/fichiers';

const contenu = construire(lireDonnees()); installer(contenu);
const betes = (place: 'mascotte' | 'monture') => [...contenu.objets.values()].filter((o: ObjetDef) => o.equipement?.emplacement === place);
const images = new Set(JSON.stringify(atlas).match(/"k:[a-z0-9-]+"/g)!.map(x => x.slice(3, -1)));

describe('les compagnons du jeu', () => {
  it('ont tous leur taille et leur image à part', () => {
    const m = betes('mascotte').map(o => o.equipement!.mascotte!.dessin), b = betes('monture').map(o => o.equipement!.monture!.dessin);
    expect(m.length).toBe(29); expect(b.length).toBe(17);
    expect(m.filter(d => !(d in MASCOTTES))).toEqual([]); expect(b.filter(d => !(d in MONTURES))).toEqual([]);
    expect([...m, ...b].filter(d => !images.has(d))).toEqual([]);
    // et rien de trop dans les tables
    expect(Object.keys(MASCOTTES).filter(d => !m.includes(d))).toEqual([]); expect(Object.keys(MONTURES).filter(d => !b.includes(d))).toEqual([]);
  });

  it('une mascotte reste petite, une monture porte son artisan', () => {
    for (const h of Object.values(MASCOTTES)) { expect(h).toBeGreaterThan(25); expect(h).toBeLessThan(50); }
    for (const { hauteur, selle } of Object.values(MONTURES)) { const siege = hauteur * (1 - selle.y); expect(siege).toBeGreaterThan(20); expect(siege).toBeLessThan(90); }
  });

  it('la ligne d\'une selle va d\'un bord à l\'autre, et on s\'assied dessus, pas dessous', () => {
    for (const [nom, { selle: { x, y, ligne } }] of [...Object.entries(MONTURES), ['ordinaire', MONTURE_ORDINAIRE] as const]) {
      expect(ligne[0]![0], nom).toBe(0); expect(ligne[ligne.length - 1]![0], nom).toBe(1);
      ligne.forEach(([a, b], i) => { if (i) expect(a, nom).toBeGreaterThan(ligne[i - 1]![0]); expect(b, nom).toBeGreaterThanOrEqual(0); expect(b, nom).toBeLessThanOrEqual(1); });
      expect(y, nom).toBeLessThanOrEqual(hauteurLigne(ligne, x) + 0.08);
    }
  });

  it('la ligne se lit entre deux points', () => {
    const l = [[0, 0.2], [0.5, 0.6], [1, 1]] as const;
    expect(hauteurLigne(l, 0)).toBeCloseTo(0.2); expect(hauteurLigne(l, 0.25)).toBeCloseTo(0.4); expect(hauteurLigne(l, 0.5)).toBeCloseTo(0.6); expect(hauteurLigne(l, 1)).toBeCloseTo(1);
  });
});

describe('la place d\'une mascotte', () => {
  it.each(['SO', 'SE', 'NE', 'NO'] as Direction[])('se voit à côté de son artisan (%s)', d => {
    const p = placesAuPied(d); expect(p.length).toBe(4);
    // À l'écran, l'abscisse est x - y : la meilleure place s'écarte franchement
    expect(Math.abs(p[0]![0] - p[0]![1])).toBeGreaterThan(0.9);
    for (const [x, y] of p) { expect(Math.hypot(x, y)).toBeGreaterThan(0.3); expect(Math.hypot(x, y)).toBeLessThan(1); }
  });
  it('une bête se regarde de face', () => { expect((['SO', 'SE', 'NE', 'NO'] as Direction[]).map(deFace)).toEqual(['SO', 'SE', 'SE', 'SO']); });
});

describe('une bête qu\'on nourrit', () => {
  it('grandit à l\'écran : la mascotte franchement, la monture un peu', () => {
    const vue = (repas: number) => cortege([{ equipement: { mascotte: { uid: 'm', ref: 'poussin-d-etoile', n: 1, repas }, monture: { uid: 'n', ref: 'cerf-ise', n: 1, repas } } }]).suite[0]!.tailles;
    const [petite, , , , adulte] = [0, 5, 9, 14, 20].map(vue) as [ReturnType<typeof vue>, unknown, unknown, unknown, ReturnType<typeof vue>];
    expect(adulte.mascotte / petite.mascotte).toBeGreaterThan(1.25); expect(adulte.monture / petite.monture).toBeGreaterThan(1.08); expect(adulte.monture).toBeLessThan(1.1);
    expect(vue(1)).toEqual(petite); expect(vue(2).mascotte).toBeGreaterThan(petite.mascotte);
  });
});

describe('la brigade en route', () => {
  const porte = (o: Partial<Record<'mascotte' | 'monture', string>>) => ({ equipement: Object.fromEntries(Object.entries(o).map(([k, ref]) => [k, { uid: ref, ref, n: 1 }])) });
  it('va à l\'allure de qui mène', () => {
    expect(cortege([porte({}), porte({ monture: 'cerf-ise' })]).allure).toBe(1);
    expect(cortege([porte({ monture: 'cerf-ise' }), porte({})]).allure).toBe(1.6);
  });
  it('s\'espace dès qu\'une monture est de la partie', () => {
    expect(cortege([porte({ mascotte: 'poussin-d-etoile' }), porte({})]).ecart).toBe(1);
    expect(cortege([porte({}), porte({ monture: 'yackourt' })]).ecart).toBe(2);
  });
  it('dit quelles peintures charger, et ignore ce qu\'elle ne connaît pas', () => {
    expect(cortege([porte({ mascotte: 'poussin-d-etoile', monture: 'taco-tacot' }), porte({ mascotte: 'bete-inconnue' }), porte({})]).dessins).toEqual(['poussin-d-etoile', 'taco-tacot']);
  });
});

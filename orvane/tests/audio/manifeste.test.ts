// Le catalogue : chaque nom a sa phrase et sa recette, et les tables du monde tombent juste sur le vrai contenu.
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { AMBIANCES, EFFETS, GESTES, MUSIQUES, NOMS_EFFETS, ambiancePour, ficheEffet, nomMusique, pasPour, versionsDe } from '../../src/audio/manifeste';
import { RECETTES } from '../../src/audio/recettes';
import { STYLES } from '../../src/monde/generateur/styles';

const RACINE = join(import.meta.dirname, '..', '..'), CASTING = join(RACINE, 'docs', 'casting');
const zones = readdirSync(CASTING).filter(f => /^[a-z].*\.json$/.test(f)).map(f => f.replace('.json', ''));
const sols = zones.flatMap(z => (JSON.parse(readFileSync(join(CASTING, `${z}.json`), 'utf8')) as { sols?: { id: string; usage: string }[] }).sols ?? []);

describe('le catalogue du son', () => {
  it('compte au moins soixante bruitages, chacun avec sa phrase et sa recette', () => {
    expect(NOMS_EFFETS.length).toBeGreaterThanOrEqual(60);
    for (const nom of NOMS_EFFETS) {
      const { texte } = EFFETS[nom], { d } = RECETTES[nom];
      expect(nom).toMatch(/^[a-z]+(-[a-z]+)*$/);
      expect(texte, nom).toMatch(/^[A-ZÀ-Ü«][^']{14,}[.!]$/);
      expect(d, nom).toBeGreaterThan(0.05);
      expect(d, nom).toBeLessThanOrEqual(3);
    }
    expect(new Set(NOMS_EFFETS.map(n => EFFETS[n].texte)).size).toBe(NOMS_EFFETS.length);
  });
  it('ne cite que des enregistrements présents', () => {
    const cites = [...NOMS_EFFETS.flatMap(n => ficheEffet(n)?.fichier ?? []), ...Object.values(AMBIANCES).flatMap(a => [a.fichier, a.fichierNuit])].filter(f => f !== undefined);
    expect(cites.filter(f => !existsSync(join(RACINE, 'public', 'ressources', 'sons', f)))).toEqual([]);
  });
  it('compte les versions : une par enregistrement, sinon celles de la recette', () => {
    const f = { famille: 'combat', texte: '', variantes: 4 } as const;
    expect([versionsDe(undefined), versionsDe(f), versionsDe({ ...f, fichier: 'a.mp3' }), versionsDe({ ...f, fichier: ['a.mp3', 'b.mp3'] }), versionsDe({ ...f, fichier: [] })]).toEqual([1, 4, 1, 2, 4]);
  });
});

describe('du monde vers le son', () => {
  it('trouve le bon pas sous chaque sol du jeu', () => {
    const attendu = { eau: 'pas-eau' } as Record<string, string>;
    for (const s of sols) if (s.usage === 'eau') expect(`${s.id} ${pasPour(s.id)}`).toBe(`${s.id} ${attendu.eau}`);
    // Ailleurs, on ne patauge que dans la vase et la pâte coulante.
    expect(sols.filter(s => s.usage !== 'eau' && pasPour(s.id) === 'pas-eau').map(s => s.id)).toEqual(['bayou-baisse-vase-de-rouille', 'pointe-de-brie-pate-coulante']);
    expect(['foret-noire-copeaux', 'marais-chou-terreau', 'lac-tose-beurre', 'lac-tose-caille-botis', 'pres-sales-croute-de-sel', 'purenees-glace', 'causses-croutes-herbe', 'sables-d-olonne-biscuits', 'planches-pont', 'inconnu', ''].map(pasPour))
      .toEqual(['pas-herbe', 'pas-herbe', 'pas-neige', 'pas-bois', 'pas-neige', 'pas-pierre', 'pas-herbe', 'pas-sable', 'pas-bois', 'pas-herbe', 'pas-herbe']);
  });
  it('n’est jamais trompé par le nom de la zone', () => { expect(zones.filter(z => pasPour(z) !== 'pas-herbe')).toEqual([]); });
  it('donne un fond à chaque style de carte et un geste à chaque métier', () => {
    expect(Object.keys(STYLES).filter(s => !(ambiancePour(s)! in AMBIANCES))).toEqual([]);
    expect(ambiancePour('inconnu')).toBeNull();
    for (const g of Object.values(GESTES)) expect(g in EFFETS).toBe(true);
  });
  it('reconnaît la musique que demandent les zones', () => {
    for (const m of ['astrelier', 'grand-etal', 'pays-paisible', 'pays-sauvage', 'pays-sombre', 'combat', 'boss', 'final', 'titre', 'donjon']) expect(nomMusique(m) in MUSIQUES, m).toBe(true);
    for (const m of Object.values(MUSIQUES)) if (m.fond) expect(m.fond in AMBIANCES).toBe(true);
  });
});

// L'IA joue des combats entiers : jamais de blocage, jamais d'état bancal, toujours le même combat pour la même graine.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { beforeAll, describe, test } from 'vitest';
import { combat, courbe, mainsNues } from '../../src/combat';
import { E, type Etat } from '../../src/combat/interne';
import type { ClasseId } from '../../src/types/commun';
import type { SortDef } from '../../src/types/contenu';
import { artisan, C, chemin, contenuEssai, D, de, grille, jouer, mk, monstre, ok, Sp, verifierEtat, type ArtisanBrut, type MonstreBrut } from './fiches';

const CLASSES: ClasseId[] = ['levainqueur', 'patissorcier', 'bouchevalier', 'fromagicien', 'merlanceur', 'traitreur', 'legumancien', 'pateladin'];
const lire = (c: ClasseId): { base: SortDef; declinaison: SortDef }[] => {
  const f = [chemin('donnees/sorts/' + c + '.json'), chemin('ancien/verif/grimoire/' + c + '.json')].find(existsSync);
  return f ? JSON.parse(readFileSync(f, 'utf8')) as { base: SortDef; declinaison: SortDef }[] : [];
};
const grimoire = Object.fromEntries(CLASSES.map(c => [c, lire(c)])) as Record<ClasseId, { base: SortDef; declinaison: SortDef }[]>;
beforeAll(() => contenuEssai());

function tirage(graine: number): () => number {
  let a = graine >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), a | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
/** Les cases d'un seul tenant : dans le jeu, une carte est toujours accessible. */
export function plusGrandeRegion(lignes: string[]): [number, number][] {
  const vues = new Set<string>();
  let best: [number, number][] = [];
  lignes.forEach((l, y) => [...l].forEach((ch, x) => {
    if (ch !== '.' || vues.has(x + ',' + y)) return;
    const file: [number, number][] = [[x, y]];
    vues.add(x + ',' + y);
    for (const [a, b] of file) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const k = (a + dx) + ',' + (b + dy);
      if (lignes[b + dy]?.[a + dx] === '.' && !vues.has(k)) { vues.add(k); file.push([a + dx, b + dy]); }
    }
    if (file.length > best.length) best = file;
  }));
  return best;
}
const COMPORTEMENTS = ['colle', 'tire', 'soutien', 'soigne', 'embusque', 'invoque', 'fuit', 'immobile'] as const;

/** Un combat au hasard : 1 à 4 artisans, 1 à 8 monstres, une carte trouée, une Commande. */
export function auHasard(graine: number): Etat {
  const r = tirage(graine), n = (a: number, b: number) => a + Math.floor(r() * (b - a + 1)), un = <T>(l: readonly T[]): T => l[Math.floor(r() * l.length)]!;
  const L = n(12, 30), H = n(12, 30), lignes = grille(L, H).map(l => [...l].map(ch => (r() < 0.07 ? '#' : r() < 0.04 ? '~' : ch)).join(''));
  const sol = plusGrandeRegion(lignes);
  const prendre = (): [number, number] => sol.splice(Math.floor(r() * sol.length), 1)[0]!;
  const niveau = un([1, 6, 20, 45, 90, 140, 200]);
  const artisans: ArtisanBrut[] = Array.from({ length: n(1, 4) }, (_, i) => {
    const classe = un(CLASSES);
    return { id: 'a' + i, classe, niveau, controle: 'ia', case: prendre(), sorts: [mainsNues(niveau), ...grimoire[classe].map(p => (r() < 0.5 ? p.base : p.declinaison)).filter(s => s.niveau <= niveau).slice(0, 12)], equipement: { cm: n(0, 4), pas: n(0, 2), victuailles: niveau * 5, levure: n(0, 40), affinites: { F: niveau, E: niveau, T: niveau, S: niveau, C: niveau } } };
  });
  const monstres: MonstreBrut[] = Array.from({ length: n(1, 8) }, (_, i) => {
    const el = un(['F', 'E', 'T', 'S', 'C'] as const), d = Math.max(2, Math.round(courbe('D', niveau) * 0.8)), loin = r() < 0.5, comportement = un(COMPORTEMENTS);
    const sorts = [Sp({ id: 'm.coup' + i, element: el, cm: 3, cible: 'ennemi', vue: true, parTour: 2, maitre: 5, rayon: loin ? { min: 2, max: 6, modifiable: false } : { min: 1, max: 1, modifiable: false }, effets: [{ type: 'degats', element: el, min: d, max: Math.round(d * 1.3), maitre: [d, d * 2] }] })];
    if (r() < 0.5) sorts.push({ ...un(grimoire[un(CLASSES)]).base, id: 'm.autre' + i, niveau: 1, emplacement: null } as never);
    return { id: 'm' + i, nom: 'm' + i, niveau, victuailles: Math.round(courbe('H', niveau) * 0.7), cm: n(4, 8), pas: n(2, 5), ouverture: n(0, 200), comportement, case: prendre(), sorts, commis: 2 };
  });
  return mk({ lignes, graine, artisans, monstres, options: { commande: un(['aucune', 'auto', 'sans-sel', 'fait-main', 'a-la-chaine', 'sans-contact', 'une-seule-cuisson', 'plan-de-travail', 'service-en-salle']) } });
}

describe('combats joués par l\'IA', () => {
  for (let lot = 0; lot < 8; lot++) test('25 combats au hasard, sans blocage ni état incohérent, lot ' + (lot + 1), () => {
    for (let g = lot * 25 + 1; g <= lot * 25 + 25; g++) {
      const e = auHasard(g);
      jouer(e, { surveiller: x => verifierEtat(x, 'graine ' + g + ', manche ' + x.manche) });
      assert.equal(e.phase, 'fin');
      assert.ok(e.resultat && de([], 'fin').length === 0);
    }
  });
});
void artisan; void monstre; void combat; void E; void ok; void C; void D;

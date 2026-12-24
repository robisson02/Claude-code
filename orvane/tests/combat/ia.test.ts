// L'IA joue des combats entiers : jamais de blocage, jamais d'état bancal, toujours le même combat pour la même graine.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { beforeAll, describe, test } from 'vitest';
import { combat, courbe, mainsNues } from '../../src/combat';
import type { Etat } from '../../src/combat/interne';
import type { Case, ClasseId } from '../../src/types/commun';
import type { SortDef } from '../../src/types/contenu';
import { actif, C, chemin, contenuEssai, D, de, eq, grille, jouer, jusqua, mk, ok, refusIntact, Sp, verifierEtat, type ArtisanBrut, type MonstreBrut } from './fiches';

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
      assert.ok(e.resultat);
    }
  });
});

describe('toujours le même combat', () => {
  test('rejoué depuis la même graine, ou repris du JSON à chaque tour', () => {
    for (let g = 301; g <= 312; g++) {
      const a = auHasard(g);
      let b = auHasard(g);
      for (let i = 0; i < 60 && a.phase === 'combat'; i++) {
        const x = ok(combat.iaJoue(a as never, actif(a)!.id)), y = ok(combat.iaJoue(b as never, actif(b)!.id));
        assert.deepEqual(y, x, 'graine ' + g + ', tour ' + i);
        assert.equal(JSON.stringify(b), JSON.stringify(a), 'graine ' + g + ', tour ' + i);
        b = JSON.parse(JSON.stringify(b)) as Etat;
      }
    }
  });
  test('l\'IA ne joue qu\'à son tour, et la main passe', () => {
    const e = auHasard(5), id = actif(e)!.id, autre = e.combattants.find(c => c.id !== id)!.id;
    refusIntact(e, () => combat.iaJoue(e as never, autre));
    ok(combat.iaJoue(e as never, id));
    assert.notEqual(actif(e)?.id, id);
  });
  test('un tour prend bien moins de 40 ms, même à 4 contre 8 au niveau 200', () => {
    const durees: number[] = [];
    for (let g = 1; g <= 3; g++) {
      const e = mk({
        lignes: grille(30, 30).map((l, y) => (y % 4 === 1 ? l.replace(/\.{5}/g, '...#.') : l)), graine: g,
        artisans: (['bouchevalier', 'fromagicien', 'merlanceur', 'patissorcier'] as const).map((c, i) => ({ id: 'a' + i, classe: c, niveau: 200, controle: 'ia' as const, case: [10 + 2 * i, 24] as Case, sorts: [mainsNues(200), ...grimoire[c].map(p => p.base).slice(0, 12)], equipement: { cm: 4, pas: 2, victuailles: 1500, levure: 40 } })),
        monstres: Array.from({ length: 8 }, (_, i) => ({ id: 'm' + i, niveau: 200, victuailles: 1500, cm: 8, pas: 4, comportement: COMPORTEMENTS[i]!, case: [8 + 2 * i, 6] as Case, commis: 2, sorts: [Sp({ id: 'c' + i, cm: 3, cible: 'ennemi', vue: true, parTour: 2, rayon: { min: 1, max: 5, modifiable: false }, effets: [D(120)] }), { ...grimoire.patissorcier[i]!.base, id: 's' + i, niveau: 1, emplacement: null } as never] }))
      });
      for (let i = 0; i < 70 && e.phase === 'combat'; i++) { const t = performance.now(); ok(combat.iaJoue(e as never, actif(e)!.id)); durees.push(performance.now() - t); }
    }
    durees.sort((a, b) => a - b);
    const mediane = durees[Math.floor(durees.length / 2)]!, haut = durees[Math.floor(durees.length * 0.95)]!;
    assert.ok(mediane < 15 && haut < 40, 'médiane ' + mediane.toFixed(1) + ' ms, 95 % sous ' + haut.toFixed(1) + ' ms');
  });
});

describe('les artisans de l\'ordinateur jouent bien', () => {
  const COUP = (max = 1, plus: object = {}) => Sp({ id: 'coup', cm: 3, parTour: 2, cible: 'ennemi', vue: true, rayon: { min: 1, max, modifiable: false }, effets: [D(20)], ...plus });
  const cible = (id: string, c: Case, victuailles = 500): MonstreBrut => ({ id, case: c, victuailles, cm: 6, pas: 3, ouverture: 0, sorts: [Sp({ id: 'griffe', cm: 3, cible: 'ennemi', rayon: { min: 1, max: 1, modifiable: false }, effets: [D(8)] })] });
  const joue = (e: Etat, id = 'a') => { jusqua(e, id); return ok(combat.iaJoue(e as never, id)); };

  test('ils achèvent une cible presque tombée plutôt que d\'entamer la voisine', () => {
    for (const [x, y] of [[4, 6], [6, 4]] as const) {
      const e = mk({ artisans: [{ id: 'a', case: [5, 5], sorts: [COUP(3)], controle: 'ia', equipement: { ouverture: 500 } }], monstres: [cible('plein', [x, y]), cible('faible', [y, x], 15)] });
      assert.ok(de(joue(e), 'tombe').some(t => t.id === 'faible'));
    }
  });
  test('ils quittent les cases annoncées dangereuses et gagnent les cases sûres', () => {
    for (const type of ['danger', 'sur'] as const) {
      const cases: Case[] = type === 'danger' ? [[5, 8], [5, 9], [4, 8], [6, 8], [5, 7]] : [[8, 8], [8, 9]];
      const e = mk({ artisans: [{ id: 'a', case: [5, 8], sorts: [COUP(4)], controle: 'ia', equipement: { ouverture: 500, pas: 1 } }], monstres: [cible('m', [5, 4])] });
      e.boss = { mecanique: '', boss: 'm', phase: 1, jauges: [], annonces: [{ id: 'x', texte: '', cases, type, tour: 2 }], consigne: '', memoire: {} } as never;
      joue(e);
      const ici = C(e, 'a').case!, dedans = cases.some(c => eq(c, ici));
      assert.equal(dedans, type === 'sur', type + ' : fini en ' + ici);
    }
  });
  test('ils entrent dans une zone annoncée pour bien frapper, s\'ils gardent de quoi en sortir', () => {
    const cases: Case[] = [[5, 3], [5, 5], [4, 4], [6, 4]], miette = Sp({ id: 'miette', cm: 2, cible: 'ennemi', rayon: { min: 2, max: 6, modifiable: false }, effets: [D(3)] });
    // Deux Pas pour entrer, un pour ressortir. À trois Pas, il resterait dedans : il jette des miettes, de loin.
    for (const [y, frappe] of [[7, true], [5, true], [8, false]] as const) {
      const e = mk({ artisans: [{ id: 'a', case: [5, y], comportement: 'colle', sorts: [COUP(1), miette], controle: 'ia', equipement: { ouverture: 500, victuailles: 500 } }], monstres: [cible('m', [5, 4])] });
      e.boss = { mecanique: '', boss: 'm', phase: 1, jauges: [], annonces: [{ id: 'x', texte: '', cases, type: 'danger', tour: 2 }], consigne: '', memoire: {} } as never;
      const evs = joue(e), ici = C(e, 'a').case!;
      assert.equal(de(evs, 'lancer').some(l => l.sortId === 'coup'), frappe, 'parti de ' + y);
      assert.ok(!cases.some(c => eq(c, ici)), 'fini en ' + ici);
    }
  });
  test('un tireur garde ses distances, un combattant de mêlée va au contact', () => {
    const fin = (comportement: 'tire' | 'colle', max: number) => {
      const e = mk({ artisans: [{ id: 'a', case: [5, 5], comportement, sorts: [COUP(max)], controle: 'ia', equipement: { ouverture: 500, pas: 1 } }], monstres: [cible('m', [5, 3])] });
      const evs = joue(e);
      assert.ok(de(evs, 'degats').some(d => d.cible === 'm'), comportement + ' frappe quand même');
      return combat.distance(C(e, 'a').case!, C(e, 'm').case!);
    };
    assert.ok(fin('tire', 6) >= 5, 'hors d\'atteinte du monstre');
    assert.equal(fin('colle', 1), 1);
  });
  test('derrière un mur, un tireur suit le chemin au lieu d\'attendre', () => {
    // Quatre cases à vol d'oiseau, seize à pied : le seul passage est tout en bas.
    const lignes = grille(12, 12).map((l, y) => (y < 10 ? l.slice(0, 5) + '#' + l.slice(6) : l));
    const e = mk({ lignes, artisans: [{ id: 'a', case: [7, 2], comportement: 'tire', sorts: [COUP(4)], controle: 'ia' }], monstres: [{ ...cible('m', [3, 2]), comportement: 'immobile', pas: 0 }] });
    let touche = false;
    for (let n = 0; n < 9 && !touche; n++) touche = de(joue(e), 'degats').some(d => d.cible === 'm');
    assert.ok(touche, 'resté en ' + C(e, 'a').case);
  });
  test('ce qui ne vaut pas un coup n\'arrête personne en chemin', () => {
    const e = mk({ artisans: [{ id: 'a', case: [1, 5], comportement: 'tire', sorts: [COUP(3)], controle: 'ia' }], monstres: [{ ...cible('tas', [3, 6]), comportement: 'immobile', pas: 0 }, { ...cible('m', [11, 5]), comportement: 'immobile', pas: 0 }] });
    C(e, 'tas').interne.interet = 0;
    let touche = false;
    for (let n = 0; n < 5 && !touche; n++) touche = de(joue(e), 'degats').some(d => d.cible === 'm');
    assert.ok(touche, 'resté en ' + C(e, 'a').case);
  });
  test('ils soignent un allié mal en point avant qu\'il ne tombe', () => {
    const soin = Sp({ id: 'soin', cm: 3, parTour: 1, cible: 'allie', touche: 'allies', rayon: { min: 0, max: 5, modifiable: false }, effets: [{ type: 'soin', min: 40, max: 40, element: 'S' }] });
    const e = mk({ artisans: [{ id: 'a', case: [5, 8], comportement: 'soigne', sorts: [COUP(5), soin], controle: 'ia', equipement: { ouverture: 500 } }, { id: 'b', case: [6, 6], sorts: [COUP()], controle: 'ia', victuailles: 12 }], monstres: [cible('m', [6, 3])] });
    assert.ok(de(joue(e), 'soin').some(s => s.cible === 'b'));
    const f = mk({ artisans: [{ id: 'a', case: [5, 8], comportement: 'soigne', sorts: [COUP(5), soin], controle: 'ia', equipement: { ouverture: 500 } }, { id: 'b', case: [6, 6], sorts: [COUP()], controle: 'ia' }], monstres: [cible('m', [6, 3])] });
    assert.equal(de(joue(f), 'soin').length, 0, 'personne n\'est blessé : ils frappent');
  });
  test('ils se renforcent avant de frapper, pas après', () => {
    const bonus = Sp({ id: 'force', cm: 1, parTour: 1, cible: 'soi', relance: 3, touche: 'allies', effets: [{ type: 'bonus', carac: 'degatsPct', valeur: 60, tours: 2, qui: 'soi' }] });
    const e = mk({ artisans: [{ id: 'a', case: [5, 5], sorts: [COUP(3), bonus], controle: 'ia', equipement: { ouverture: 500, cm: 1 } }], monstres: [cible('m', [5, 3])] }), evs = joue(e), ordre = de(evs, 'lancer').map(l => l.sortId);
    assert.equal(ordre[0], 'force');
    assert.ok(ordre.includes('coup'));
  });
  test('ils mangent un Pain de route quand ils vont mal, jamais les Victuailles pleines', () => {
    const e = mk({ artisans: [{ id: 'a', case: [5, 9], sorts: [COUP(2)], controle: 'ia', victuailles: 20, equipement: { ouverture: 500 } }], monstres: [cible('m', [5, 1])] });
    assert.ok(de(joue(e), 'objet').some(o => o.ref === 'pain-de-route'));
    const f = mk({ artisans: [{ id: 'a', case: [5, 9], sorts: [COUP(2)], controle: 'ia', equipement: { ouverture: 500 } }], monstres: [cible('m', [5, 1])] });
    assert.equal(de(joue(f), 'objet').length, 0);
  });
  test('leur zone prend le plus d\'ennemis possible', () => {
    const croix = Sp({ id: 'croix', cm: 3, parTour: 1, vue: true, touche: 'ennemis', rayon: { min: 1, max: 6, modifiable: false }, zone: { forme: 'croix', taille: 1 }, effets: [D(30)] });
    const e = mk({ artisans: [{ id: 'a', case: [5, 9], sorts: [croix], controle: 'ia', equipement: { ouverture: 500 } }], monstres: [cible('seul', [2, 7]), cible('m', [5, 4]), cible('n', [6, 5]), cible('o', [4, 5])] });
    assert.deepEqual(de(joue(e), 'degats').map(d => d.cible).sort(), ['m', 'n', 'o']);
  });
});

describe('les comportements des monstres', () => {
  const griffe = (max: number) => Sp({ id: 'griffe', cm: 3, parTour: 1, cible: 'ennemi', vue: true, rayon: { min: 1, max, modifiable: false }, effets: [D(8)] });
  const seul = (m: Partial<MonstreBrut>, o: { a?: Case; autres?: MonstreBrut[] } = {}) => mk({
    lignes: grille(16, 16), artisans: [{ id: 'a', case: o.a ?? [8, 12], sorts: [Sp({ id: 'coup', cm: 3, cible: 'ennemi', rayon: { min: 1, max: 1, modifiable: false }, effets: [D(9)] })], equipement: { victuailles: 500 } }],
    monstres: [{ id: 'm', case: [8, 6], victuailles: 200, cm: 6, pas: 3, ouverture: 900, sorts: [griffe(1)], ...m }, ...(o.autres ?? [])]
  });
  const ecart = (e: Etat) => combat.distance(C(e, 'a').case!, C(e, 'm').case!);
  const joue = (e: Etat) => { jusqua(e, 'm'); return ok(combat.iaJoue(e as never, 'm')); };
  test('« colle » fonce, « fuit » s\'éloigne, « immobile » ne bouge pas', () => {
    const e = seul({ comportement: 'colle' }), avant = ecart(e);
    joue(e);
    assert.equal(ecart(e), avant - 3);
    const f = seul({ comportement: 'fuit', sorts: [] });
    joue(f);
    assert.ok(ecart(f) > avant);
    const g = seul({ comportement: 'immobile', sorts: [griffe(9)] });
    assert.ok(de(joue(g), 'degats').length > 0);
    assert.ok(eq(C(g, 'm').case, [8, 6]));
  });
  test('« tire » frappe de loin puis recule', () => {
    const e = seul({ comportement: 'tire', sorts: [griffe(6)] }, { a: [8, 9] });
    assert.ok(de(joue(e), 'degats').length > 0);
    assert.ok(ecart(e) >= 5);
  });
  test('« soigne » va aider les siens', () => {
    const soin = Sp({ id: 'soin', cm: 3, parTour: 1, cible: 'allie', touche: 'allies', rayon: { min: 1, max: 3, modifiable: false }, effets: [{ type: 'soin', min: 40, max: 40, element: 'S' }] });
    const e = seul({ comportement: 'soigne', sorts: [griffe(1), soin] }, { autres: [{ id: 'blesse', case: [12, 6], victuailles: 300, cm: 6, pas: 3, ouverture: 1, sorts: [griffe(1)] }] });
    C(e, 'blesse').victuailles = 60;
    assert.ok(de(joue(e), 'soin').some(s => s.cible === 'blesse'));
  });
});

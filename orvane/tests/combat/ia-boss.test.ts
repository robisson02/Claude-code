// L'ordinateur connaît les éléments qui servent contre certains boss (faire fondre une armure, lever la brume, couper un fil…), et il
// contourne ceux qu'on ne blesse pas de face.
import assert from 'node:assert/strict';
import { beforeAll, describe, test } from 'vitest';
import { combat } from '../../src/combat';
import { savoirDe } from '../../src/combat/ia/savoir';
import { bossDemain } from '../../src/combat/boss/crochets';
import { choisirSort, evaluer, preparerValeurs } from '../../src/combat/ia/valeur';
import type { Etat } from '../../src/combat/interne';
import type { Case } from '../../src/types/commun';
import type { BossDef } from '../../src/types/contenu';
import type { Contenu } from '../../src/donnees/charge';
import { toutInstaller } from './brigade';
import { actif, C, D, de, eq, grille, jusqua, L, mk, ok, passer, Sp } from './fiches';

let contenu: Contenu;
beforeAll(() => { contenu = toutInstaller(); });

const tir = (min = 1, max = 6) => ({ min, max, modifiable: false });
/** Un boss paisible et des artisans solides ; tous les tours sont joués par l'ordinateur. */
const face = (id: string, sorts: Parameters<typeof Sp>[0][], cases: Case[] = [[9, 14]], ou: Case = [9, 5]): Etat => {
  const g = combat.groupeBoss({ ...contenu.boss.get(id)!, sorts: [], gardes: [], pas: 0 } as BossDef, 1);
  g[0]!.case = ou;
  return mk({
    lignes: grille(18, 18), departsA: [[9, 14], [4, 14], [14, 14], [9, 16]], graine: 6, boss: id, prets: g,
    artisans: cases.map((c, i) => ({ id: 'abcd'[i]!, niveau: 150, case: c, equipement: { victuailles: 9000, ouverture: 5000 - 100 * i }, sorts: sorts.map(s => Sp(s)) }))
  });
};
const memoire = <T>(e: Etat): T => e.boss!.memoire as unknown as T;
const manche = (e: Etat, n: number): void => { while (e.manche < n && e.phase === 'combat') passer(e); };
/** Son tour, joué par l'ordinateur : les sorts lancés, dans l'ordre, et les effets de la mécanique. */
const tour = (e: Etat, id = 'a') => { jusqua(e, id); return ok(combat.iaJoue(e as never, id)); };
const joue = (e: Etat, id = 'a'): string[] => de(tour(e, id), 'lancer').map(x => x.sortId);
type Libre = Parameters<typeof Sp>[0];
const COUP: Libre = { id: 'coup', cm: 3, element: 'T', cible: 'ennemi', rayon: tir(), effets: [D(200, 'T')] }, FLAMME: Libre = { id: 'flamme', cm: 3, element: 'F', rayon: tir(), effets: [D(60, 'F')] };

describe('les éléments qui servent', () => {
  test('Pic-Arctique : une flambée d\'abord, une par manche, puis les coups qui portent', () => {
    const e = face('pic-arctique', [COUP, FLAMME], [[9, 10]]), avant = memoire<{ armure: number }>(e).armure, sorts = joue(e);
    assert.equal(sorts[0], 'flamme');
    assert.equal(sorts.filter(s => s === 'flamme').length, 1);
    assert.ok(sorts.includes('coup'));
    assert.equal(memoire<{ armure: number }>(e).armure, avant - 1);
  });
  test('Grande Frayeur : dans la brume, un sort Flambée part même sans personne à viser', () => {
    const e = face('grande-frayeur', [COUP, { ...FLAMME, rayon: tir(1, 3) }], [[2, 16]]);
    manche(e, 2);
    assert.equal(memoire<{ brume: boolean }>(e).brume, true);
    assert.ok(joue(e).includes('flamme'));
    assert.equal(memoire<{ brume: boolean }>(e).brume, false);
  });
  test('Champ-Pignon : un sort Terroir coupe le fil d\'une boutique', () => {
    const e = face('champ-pignon', [{ id: 'racine', cm: 3, element: 'T', cible: 'case', rayon: tir(0, 6), effets: [D(20, 'T')] }], [[9, 11]]);
    let coupes = 0;
    for (let i = 0; i < 4 && !coupes; i++) coupes = de(tour(e), 'boss-effet').filter(x => x.effet === 'fil-coupe').length;
    assert.ok(coupes > 0);
  });
  test('Métrognome : un petit sort Flambée sert mieux à rallumer un four qu\'à le chatouiller', () => {
    const e = face('metrognome', [{ id: 'flamme', cm: 3, element: 'F', cible: 'case', rayon: tir(0, 9), effets: [D(5, 'F')] }]), fours = memoire<{ fours: { allume: boolean }[] }>(e).fours;
    for (let i = 0; i < 3 && !fours.some(f => f.allume); i++) joue(e);
    assert.ok(fours.some(f => f.allume));
  });
  test('Haut-Chant : un sort Soufflé retourne un haut-parleur de loin', () => {
    const e = face('haut-chant', [{ id: 'vent', cm: 3, element: 'S', cible: 'ennemi', rayon: tir(1, 8), effets: [D(20, 'S')] }]), k = memoire<{ cornets: { tourne: boolean }[] }>(e).cornets;
    joue(e);
    assert.ok(k.some(x => x.tourne));
  });
  test('Rat-Co : trois sacs dans les joues, on fait le tour pour le gifler de côté', () => {
    const e = face('rat-co', [{ ...COUP, cm: 6, rayon: tir(1, 3) }], [[10, 7]]), m = memoire<{ joues: string[] }>(e);
    C(e, 'rat-co').orientation = [0, 1];
    assert.equal(m.joues.length, 3);
    joue(e);
    assert.equal(m.joues.length, 0);
  });
  test('un sort de Flambée qui soigne ne fait rien fondre : il n\'attire pas l\'ordinateur sur le boss', () => {
    const e = face('pic-arctique', [COUP, { id: 'bouillon', cm: 3, element: 'F', touche: 'allies', cible: 'case', rayon: tir(0, 6), effets: [{ type: 'soin', min: 5, max: 5 }] }], [[9, 10]]);
    assert.ok(joue(e).every(s => s === 'coup'));
  });
});

describe('un boss qui passe', () => {
  test('Brochet-Doré : l\'Ustensile posé sur sa route est écrasé, il ne l\'arrête pas', () => {
    const e = face('brochet-dore', [{ id: 'banc', cm: 1, element: 'E', cible: 'caseLibre', rayon: tir(0, 40), effets: [{ type: 'pose', quoi: 'ustensile', tours: 9, victuailles: 5000 }] }]), B = C(e, 'brochet-dore');
    const { circuit } = memoire<{ circuit: Case[] }>(e);
    jusqua(e, 'a');
    const i = circuit.findIndex(c => eq(c, B.case)), devant = circuit[(i + 2) % circuit.length]!;
    if (eq(C(e, 'a').case, devant)) C(e, 'a').case = [0, 0];
    L(e, 'a', 'banc', devant);
    assert.equal(e.combattants.filter(c => c.vivant && c.genre === 'ustensile').length, 1);
    manche(e, 2);
    assert.equal(e.combattants.filter(c => c.vivant && c.genre === 'ustensile').length, 0);
    assert.ok(eq(B.case, circuit[(i + 4) % circuit.length]!));
  });
});

describe('un boss qui montre où il va', () => {
  const FOURNEE: Libre = { id: 'fournee', cm: 3, element: 'F', cible: 'case', rayon: tir(1, 9), effets: [{ type: 'pose', quoi: 'fournee', tours: 1, zone: { forme: 'croix', taille: 1 }, effets: [D(200, 'F')] }] };
  // Ce que chaque module annonce à l'ordinateur doit être vrai : quand l'artisan rejoue, le boss est bien là.
  test.each(['brochet-dore', 'casse-rhino', 'colissos', 'halle-a-pattes', 'hyper-hulotte', 'mammoutarde', 'net-taupe', 'vivaloup'])('%s : il va où il l\'a dit', id => {
    const e = face(id, [COUP], [[9, 14], [4, 9]]), B = C(e, id);
    let annonces = 0;
    for (let i = 0; i < 16; i++) {
      jusqua(e, 'a');
      if (e.phase !== 'combat' || !B.vivant) break;
      if (id === 'mammoutarde') memoire<{ nez: number }>(e).nez = 99;
      const n = e.manche, dit = bossDemain(e), pris = !!dit && e.combattants.some(c => c.vivant && c !== B && eq(c.case, dit.case));
      passer(e);
      while (e.phase === 'combat' && actif(e)!.id !== 'a') passer(e);
      if (!dit || e.phase !== 'combat') continue;
      annonces++;
      const ecart = Math.abs(B.case![0] - dit.case[0]) + Math.abs(B.case![1] - dit.case[1]);
      // Quelqu'un reste sur la case : il peut se poser juste à côté.
      assert.ok(ecart <= (pris ? 1 : 0), `manche ${n} : annoncé en ${dit.case.join(',')}, trouvé en ${B.case!.join(',')}`);
      if (dit.sens && !ecart) assert.ok(eq(B.orientation, dit.sens), `manche ${n} : annoncé vers ${dit.sens.join(',')}, tourné vers ${B.orientation.join(',')}`);
    }
    assert.ok(annonces >= 2, `${annonces} annonce(s) seulement`);
  });
  test('Halle-à-Pattes : une fournée vaut là où elle s\'arrêtera, pas là où elle est', () => {
    const e = face('halle-a-pattes', [FOURNEE], [[9, 14]]), B = C(e, 'halle-a-pattes');
    jusqua(e, 'a');
    const dit = bossDemain(e)!.case, a = C(e, 'a');
    assert.ok(!eq(dit, B.case));
    a.case = [dit[0] + (dit[0] < 9 ? 3 : -3), dit[1]];
    const v = savoirDe(e, a);
    preparerValeurs(v); choisirSort(a.sorts.find(k => k.id === 'fournee')!);
    const vaut = (c: Case) => evaluer(a.case![0], a.case![1], c[0], c[1]) / v.k;
    assert.ok(vaut(dit) > 10, String(vaut(dit)));
    assert.ok(vaut(B.case!) <= 0.5, String(vaut(B.case!)));
  });
  test('Halle-à-Pattes : la fournée posée par l\'ordinateur l\'attrape à la manche suivante', () => {
    const e = face('halle-a-pattes', [FOURNEE], [[9, 12]]), B = C(e, 'halle-a-pattes');
    let touchee = 0;
    for (let i = 0; i < 5; i++) {
      tour(e);
      const avant = B.victuailles;
      while (e.phase === 'combat' && actif(e)!.id !== 'a') passer(e);
      if (B.victuailles < avant) touchee++;
    }
    assert.ok(touchee >= 3, `${touchee} fournée(s) sur 5`);
  });
});

describe('contourner', () => {
  test('Brochet-Doré tourné vers lui : l\'artisan passe sur le côté au lieu de tirer dans les écailles', () => {
    const e = face('brochet-dore', [COUP], [[9, 14]]), B = C(e, 'brochet-dore'), ou = memoire<{ circuit: Case[] }>(e).circuit.reduce((a, b) => (b[1] > a[1] ? b : a));
    let blesse = 0;
    for (let i = 0; i < 6 && !blesse; i++) {
      jusqua(e, 'a');
      const a = C(e, 'a');
      if (!i) a.case = [ou[0], Math.min(17, ou[1] + 3)];
      B.case = [ou[0], ou[1]]; B.orientation = [0, 1];
      blesse = de(ok(combat.iaJoue(e as never, 'a')), 'degats').filter(d => d.cible === B.id && d.valeur > 0).length;
      while (e.phase === 'combat' && actif(e)!.id !== 'a') passer(e);
    }
    assert.ok(blesse > 0);
    assert.ok(!eq(C(e, 'a').case, [ou[0], ou[1] + 3]));
  });
  test('un Ustensile posé de face ne lui ferait rien non plus : il ne vaut plus que l\'obstacle qu\'il fait', () => {
    const banc = { id: 'banc', cm: 3, element: 'E', cible: 'caseLibre', touche: 'ennemis', rayon: tir(1, 6), effets: [{ type: 'pose', quoi: 'ustensile', tours: 3, victuailles: 50, zone: { forme: 'croix', taille: 2 }, effets: [D(200, 'E')] }] } as unknown as Libre;
    // Il agira au tour suivant : c'est là où le brochet aura nagé qu'il faut le poser, devant lui (1) ou derrière (−1).
    const vaut = (cote: 1 | -1): number => {
      const e = face('brochet-dore', [banc], [[9, 14]]), a = C(e, 'a');
      jusqua(e, 'a');
      const { case: [x, y], sens } = bossDemain(e)!, [dx, dy] = sens!, loin = (n: number): Case => [x + n * cote * dx, y + n * cote * dy];
      a.case = loin(4);
      const v = savoirDe(e, a), but = loin(1);
      preparerValeurs(v); choisirSort(a.sorts.find(k => k.id === 'banc')!);
      return evaluer(a.case[0], a.case[1], but[0], but[1]) / v.k;
    };
    assert.ok(vaut(1) <= 2, String(vaut(1)));
    assert.ok(vaut(-1) > 10, String(vaut(-1)));
  });
  test('de face, le même coup ne lui fait rien', () => {
    const e = face('brochet-dore', [COUP], [[9, 14]]), B = C(e, 'brochet-dore');
    jusqua(e, 'a');
    C(e, 'a').case = [B.case![0], B.case![1] + 3]; B.orientation = [0, 1];
    assert.equal(de(L(e, 'a', 'coup', B.case!), 'degats')[0]!.valeur, 0);
  });
});

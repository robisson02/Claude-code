// Le Vivaloup : la cachette, les moutons, la Ruée, la vue de l'autre camp, et des combats entiers de 1 à 4 artisans.
import assert from 'node:assert/strict';
import { beforeAll, describe, test } from 'vitest';
import { combat, combatPlus } from '../../src/combat';
import { distance } from '../../src/combat/base';
import type { Etat } from '../../src/combat/interne';
import { combatDeBoss } from './brigade';
import { actif, C, clair, contenuEssai, D, de, eq, jouer, jusqua, L, mk, ok, PAIN, passer, raison, Sp, verifierEtat } from './fiches';
import { BOUC, MOUTON, SALI_CORNE, VIVALOUP } from './fiches-boss';

const NOIX = { ...PAIN, id: 'pain-noix', nom: 'Pain aux noix' };
beforeAll(() => contenuEssai({ monstres: [MOUTON, SALI_CORNE, BOUC], boss: [VIVALOUP], objets: [NOIX], courbes: true }));

const moutons = (e: Etat) => e.combattants.filter(c => c.vivant && c.monstre === 'mouton-sale');
const COUP = Sp({ id: 'coup', cm: 1, effets: [D(5)] }), RIEN = Sp({ id: 'rien', cm: 0, effets: [] });
/** Un seul artisan, joué à la main, avec un coup sans portée limitée. */
const seul = (graine = 1): Etat => mk({
  lignes: Array.from({ length: 16 }, () => '.'.repeat(16)), departsA: [[7, 14], [8, 14], [9, 14], [6, 14], [5, 14], [4, 14]], departsM: [[7, 5]], graine, boss: 'vivaloup', prets: combat.groupeBoss(VIVALOUP, 1),
  artisans: [{ id: 'a', niveau: 19, sorts: [COUP, RIEN], equipement: { victuailles: 2000 } }]
});
/** Passe les tours jusqu'au début d'une manche. */
const jusquaManche = (e: Etat, n: number) => { const evs = []; for (let i = 0; i < 200 && e.manche < n && e.phase === 'combat'; i++) evs.push(...passer(e)); return evs; };

describe('sous la laine', () => {
  test('six moutons à la Mise en place, et rien ne dit lequel est le loup sauf son étiquette', () => {
    const e = combatDeBoss(VIVALOUP, 2, { controle: 'joueur', commencer: false }), loup = C(e, 'vivaloup');
    assert.equal(moutons(e).length, 5);
    assert.ok(loup.victuailles < loup.victuaillesMax, 'il est affamé');
    const v = combat.vuePour(e as never, 'artisans'), vu = v.combattants.find(c => c.id === 'vivaloup')!, vrai = v.combattants.find(c => c.id === moutons(e)[0]!.id)!;
    assert.equal(vu.monstre, 'mouton-sale');
    assert.equal(vu.dessin, vrai.dessin);
    assert.equal(vu.boss, false);
    assert.deepEqual([vu.victuailles, vu.victuaillesMax, vu.sorts.length], [vrai.victuailles, vrai.victuaillesMax, 0]);
    assert.equal(v.boss!.boss, '');
    assert.deepEqual(v.boss!.memoire, {});
    assert.match(clair(vu.nom), /étiquette/);
    assert.doesNotMatch(clair(vrai.nom), /étiquette/);
    assert.equal(combat.vuePour(e as never, 'monstres').combattants.find(c => c.id === 'vivaloup')!.monstre, 'vivaloup', 'les siens le reconnaissent');
  });
  test('aucun mouton ne joue de tour, loup compris ; tous sont à 4 cases au moins des départs', () => {
    const e = seul();
    assert.deepEqual(e.frise, ['a']);
    for (const m of [...moutons(e), C(e, 'vivaloup')]) assert.ok(distance(m.case!, [7, 14]) >= 4);
  });
  test('la place du loup dans le troupeau change avec la graine', () => {
    const places = new Set<string>();
    for (let g = 1; g <= 12; g++) places.add(C(seul(g), 'vivaloup').case!.join());
    assert.ok(places.size >= 4, places.size + ' places en 12 combats');
  });
  test('frapper un vrai mouton : il détale sans tomber, et le loup garde un repas', () => {
    const e = seul(), m = moutons(e)[0]!, evs = L(e, 'a', 'coup', m.case!);
    assert.equal(de(evs, 'tombe').length, 0);
    assert.equal(de(evs, 'quitte')[0]!.id, m.id);
    assert.equal(moutons(e).length, 4);
    assert.equal(e.boss!.jauges.find(j => j.id === 'repas')!.valeur, 1);
    assert.ok(C(e, 'vivaloup').interne.masque, 'toujours caché');
    verifierEtat(e);
  });
  test('même un coup énorme ne fait pas tomber un mouton, et le hasard des chutes n\'entre pas dans les Commandes', () => {
    const e = mk({
      lignes: Array.from({ length: 16 }, () => '.'.repeat(16)), departsA: [[7, 14]], departsM: [[7, 5]], boss: 'vivaloup', prets: combat.groupeBoss(VIVALOUP, 1),
      artisans: [{ id: 'a', niveau: 19, sorts: [Sp({ id: 'enorme', cm: 1, effets: [D(99999)] })] }]
    }), m = moutons(e)[0]!;
    L(e, 'a', 'enorme', m.case!);
    assert.deepEqual(e.chutes, []);
    assert.equal(m.vivant, false);
  });
  test('trouvé d\'un coup : démasqué, sonné un tour, il hurle et appelle 2 Sali-cornes', () => {
    const e = seul(), loup = C(e, 'vivaloup'), evs = L(e, 'a', 'coup', loup.case!);
    assert.equal(loup.interne.masque, null);
    assert.equal(e.boss!.phase, 2);
    assert.equal(de(evs, 'boss-phase')[0]!.nom, 'Le loup est là');
    assert.equal(e.combattants.filter(c => c.vivant && c.monstre === 'sali-corne').length, 2);
    assert.equal((e.boss!.memoire.defis as Record<string, boolean>)['nez-creux'], true);
    assert.equal(e.frise[1], 'vivaloup');
    // Son premier tour est sauté : c'est une Sali-corne qui joue ensuite.
    const suite = passer(e);
    assert.ok(de(suite, 'tour').some(t => t.id === 'vivaloup' && t.cm === 0));
    assert.match(actif(e)!.id, /^sali-corne/);
    assert.equal(combat.vuePour(e as never, 'artisans').combattants.find(c => c.id === 'vivaloup')!.monstre, 'vivaloup');
    verifierEtat(e);
  });
  test('les repas pris pendant la cachette sont rendus d\'un coup', () => {
    const e = seul(), loup = C(e, 'vivaloup'), avant = loup.victuailles;
    L(e, 'a', 'coup', moutons(e)[0]!.case!);
    L(e, 'a', 'coup', moutons(e)[0]!.case!);
    assert.equal(loup.victuailles, avant);
    const evs = L(e, 'a', 'coup', loup.case!), soin = de(evs, 'soin').find(s => s.cible === 'vivaloup')!;
    assert.ok(soin.valeur >= loup.victuaillesMax * 0.115, 'deux repas de 6 %');
    assert.equal((e.boss!.memoire.defis as Record<string, boolean>)['nez-creux'], false);
  });
  test('après trois manches, il se montre et joue le premier', () => {
    const e = seul();
    jusquaManche(e, 3);
    assert.equal(e.boss!.annonces.find(a => a.id === 'peau')?.tour, 4);
    jusquaManche(e, 4);
    assert.equal(C(e, 'vivaloup').interne.masque, null);
    assert.equal(actif(e)!.id, 'vivaloup');
    assert.equal(e.boss!.jauges.some(j => j.id === 'gargouillis'), false);
    verifierEtat(e);
  });
  test('le dernier mouton frappé, il n\'a plus où se cacher', () => {
    const e = seul();
    for (let i = 0; i < 5; i++) L(e, 'a', 'coup', moutons(e)[0]!.case!);
    assert.equal(C(e, 'vivaloup').interne.masque, null);
  });
  test('le troupeau bouge au début de chaque manche', () => {
    const e = seul(3), avant = [...moutons(e), C(e, 'vivaloup')].map(m => m.case!.join());
    const evs = passer(e);
    assert.equal(e.manche, 2);
    assert.ok(de(evs, 'deplacement').length >= 3);
    assert.ok([...moutons(e), C(e, 'vivaloup')].some((m, i) => m.case!.join() !== avant[i]));
  });
});

describe('Chercher l\'étiquette', () => {
  /** Met l'artisan à côté de `cible`. */
  const aCote = (e: Etat, cible: { case: readonly [number, number] | null }) => {
    const [x, y] = cible.case!, k = ([[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]] as [number, number][]).find(c => !e.combattants.some(o => o.vivant && eq(o.case, c)))!;
    C(e, 'a').case = k;
  };
  test('loin des moutons, le bouton est gris et dit pourquoi', () => {
    const e = seul(), a = combatPlus.actionsDuBoss(e as never, 'a');
    assert.equal(a.length, 1);
    assert.equal(a[0]!.disponible, false);
    assert.equal(raison(a[0]!), 'Aucun mouton au contact');
    assert.equal(raison(combat.actionBoss(e as never, 'a', 'etiquette')), 'Aucun mouton au contact');
  });
  test('un vrai mouton rentre à la bergerie sans nourrir le loup, pour 2 CM', () => {
    const e = seul(), m = moutons(e)[0]!;
    aCote(e, m);
    const cm = C(e, 'a').cm;
    ok(combat.actionBoss(e as never, 'a', 'etiquette'));
    assert.equal(C(e, 'a').cm, cm - 2);
    assert.equal(m.vivant, false);
    assert.equal((e.boss!.memoire as { repas: number }).repas, 0);
  });
  test('le loup est démasqué et sonné ; le bouton disparaît', () => {
    const e = seul(), loup = C(e, 'vivaloup');
    aCote(e, loup);
    ok(combat.actionBoss(e as never, 'a', 'etiquette'));
    assert.equal(loup.interne.masque, null);
    assert.ok(loup.etats.some(x => x.etat === 'etourdi'));
    assert.deepEqual(combatPlus.actionsDuBoss(e as never, 'a'), []);
    assert.equal((e.boss!.memoire.defis as Record<string, boolean>)['nez-creux'], true);
  });
});

describe('le loup est là', () => {
  const montre = (): Etat => { const e = seul(); L(e, 'a', 'coup', C(e, 'vivaloup').case!); return e; };
  test('la clochette annonce la Ruée une manche avant ; quitter les cases l\'évite', () => {
    const e = montre();
    jusquaManche(e, 4);
    const a = e.boss!.annonces.find(x => x.id === 'ruee')!;
    assert.ok(a && a.type === 'danger' && a.tour === 5);
    assert.ok(a.cases.some(k => eq(k, C(e, 'a').case)), 'elle vise l\'artisan');
    while (actif(e)!.id !== 'a') passer(e);
    const libre = [[1, 14], [14, 14], [1, 1], [14, 1]].find(k => !e.combattants.some(c => c.vivant && eq(c.case, k as [number, number])) && a.cases.every(z => !eq(z, k as [number, number])))!;
    C(e, 'a').case = [libre[0]!, libre[1]!];
    const evs = jusquaManche(e, 5);
    assert.equal(de(evs, 'degats').filter(d => d.raison === 'Ruée').length, 0);
    assert.ok(de(evs, 'boss-effet').some(x => x.effet === 'ruee'));
    assert.ok(distance(C(e, 'vivaloup').case!, a.cases[0]!) <= 1 || de(evs, 'deplacement').length > 0);
  });
  test('rester dans les cases marquées fait mal', () => {
    const e = montre();
    jusquaManche(e, 4);
    while (actif(e)!.id !== 'a') passer(e);
    const evs = jusquaManche(e, 5);
    assert.equal(de(evs, 'degats').filter(d => d.raison === 'Ruée').length, 1);
    assert.equal(e.boss!.annonces.length, 0);
  });
  test('un loup sonné rate sa Ruée', () => {
    const e = montre();
    jusquaManche(e, 4);
    const evs = [];
    while (e.manche < 5) { C(e, 'vivaloup').etats = [{ etat: 'etourdi', tours: 3, couches: 1, source: null }]; evs.push(...passer(e)); }
    assert.ok(de(evs, 'boss-effet').some(x => x.effet === 'rate'));
    assert.equal(de(evs, 'degats').filter(d => d.raison === 'Ruée').length, 0);
  });
  test('un mouton frappé maintenant le nourrit tout de suite', () => {
    const e = montre(), loup = C(e, 'vivaloup');
    if (actif(e)!.id !== 'a') while (actif(e)!.id !== 'a') passer(e);
    const avant = loup.victuailles;
    L(e, 'a', 'coup', moutons(e)[0]!.case!);
    assert.equal(loup.victuailles, avant + Math.round(loup.victuaillesMax * 0.06));
  });
  test('le loup vaincu, moutons et Sali-cornes s\'en vont : le combat est gagné, défi « sans prendre une corne » compris', () => {
    const e = montre();
    C(e, 'vivaloup').victuailles = 1;
    const evs = L(e, 'a', 'coup', C(e, 'vivaloup').case!);
    assert.equal(de(evs, 'fin')[0]!.vainqueur, 'artisans');
    assert.deepEqual(e.boss!.memoire.defis, { 'sans-pain': true, 'nez-creux': true, 'sans-corne': true });
    assert.deepEqual(e.chutes, ['vivaloup'], 'les autres sont partis, pas tombés');
    verifierEtat(e);
  });
  test('le défi « sans pain » : n\'importe quel pain le rate, pas seulement le Pain de route', () => {
    for (const ref of ['pain-de-route', 'pain-noix']) {
      const e = montre(), a = C(e, 'a');
      jusqua(e, 'a');
      a.objets[ref] = 1;
      a.victuailles = 1;
      ok(combat.utiliserObjet(e as never, 'a', ref));
      assert.equal((e.boss!.memoire.defis as Record<string, boolean>)['sans-pain'], false, ref);
    }
  });
  test('une Sali-corne tombée : défi raté', () => {
    const e = montre(), k = e.combattants.find(c => c.monstre === 'sali-corne')!;
    k.victuailles = 1;
    L(e, 'a', 'coup', k.case!);
    C(e, 'vivaloup').victuailles = 1;
    L(e, 'a', 'coup', C(e, 'vivaloup').case!);
    assert.equal((e.boss!.memoire.defis as Record<string, boolean>)['sans-corne'], false);
  });
  test('vaincu sous sa laine d\'un seul coup, le combat est gagné', () => {
    const e = seul();
    C(e, 'vivaloup').victuailles = 1;
    const evs = L(e, 'a', 'coup', C(e, 'vivaloup').case!);
    assert.equal(e.phase, 'fin');
    assert.equal(de(evs, 'fin')[0]!.vainqueur, 'artisans');
  });
});

describe('combats entiers', () => {
  for (const n of [1, 2, 3, 4]) test(n + (n > 1 ? ' artisans' : ' artisan') + ' : l\'IA finit le combat, sans avertissement ni état incohérent', () => {
    for (let g = 1; g <= 6; g++) {
      const e = combatDeBoss(VIVALOUP, n, { graine: g });
      jouer(e, { surveiller: x => verifierEtat(x, n + ' artisans, graine ' + g + ', manche ' + x.manche) });
      assert.deepEqual(e.avertissements, []);
      assert.equal(e.combattants.filter(c => c.vivant && c.monstre === 'mouton-sale').length === 0 || e.resultat!.vainqueur === 'monstres', true);
    }
  });
  test('reprise depuis le JSON à n\'importe quel tour : le même combat', () => {
    const e = combatDeBoss(VIVALOUP, 3, { graine: 5 });
    let copie = JSON.parse(JSON.stringify(e)) as Etat;
    for (let i = 0; i < 60 && e.phase === 'combat'; i++) {
      ok(combat.iaJoue(e as never, actif(e)!.id));
      ok(combat.iaJoue(copie as never, actif(copie)!.id));
      assert.equal(JSON.stringify(copie), JSON.stringify(e));
      copie = JSON.parse(JSON.stringify(copie)) as Etat;
    }
  });
});

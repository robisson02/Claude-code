// Ce que le jeu complet ajoute à l'ancien moteur : brigade de 1 à 4, monstres tirés des fiches, boss adaptés, sac, outils, règles spéciales.
import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'vitest';
import { combat, COMMANDES, CONST, coupDOutil, courbe, MODIFICATEURS, serviceDuSoir } from '../../src/combat';
import type { Acteur, Etat } from '../../src/combat/interne';
import type { MonstreCombat, OptionsCombat } from '../../src/combat/types';
import type { Case } from '../../src/types/commun';
import type { BossDef, EffetConso, MonstreDef, ObjetDef } from '../../src/types/contenu';
import {
  actif, C, clair, contenuEssai, D, de, eq, fiche, grille, jouer, jusqua, L, mk, ok, passer, raison, refusIntact, Sp, V, verifierEtat, type ArtisanBrut
} from './fiches';

const COUP = Sp({ id: 'coup', cm: 1, parTour: 9, effets: [D(10)] });
const GARDE: MonstreDef = { ...fiche({ id: 'essai-garde', niveau: 1 }), niveaux: [1, 60], multiplicateurs: { victuailles: 1, degats: 1 }, sorts: [Sp({ id: 'g.coup', cm: 3, cible: 'ennemi', effets: [{ type: 'degats', puissance: 1 }] })] };
const BOSS = {
  ...GARDE, id: 'essai-chef', nom: 'Chef d\'essai', role: 'boss', niveaux: [40, 40], multiplicateurs: { victuailles: 10, degats: 2 }, xp: 8, ble: 8, mecanique: '', titre: '', affiche: '', phases: [], conseils: [], defis: [],
  gardes: [{ monstre: 'essai-garde', n: [0, 1, 2, 3] }, { monstre: 'absent', n: [5, 5, 5, 5] }],
  sorts: [Sp({ id: 'b.coup', cm: 3, cible: 'ennemi', rayon: { min: 1, max: 40, modifiable: false }, effets: [{ type: 'degats', puissance: 1 }] }), Sp({ id: 'b.soin', cm: 3, cible: 'soi', touche: 'allies', effets: [{ type: 'soin', puissance: 1 }] })]
} as unknown as BossDef;
const conso = (id: string, effets: EffetConso[], o: Partial<NonNullable<ObjetDef['consommable']>> = {}): ObjetDef => ({
  id, nom: id, type: 'consommable', niveau: 1, prix: 5, texte: '', icone: { forme: 'pot', couleurs: ['#888'] }, consommable: { usage: 'combat', effets, parCombat: 2, ...o }
});
const OBJETS = [
  conso('pain-noix', [{ type: 'soin', valeur: 20 }], { usage: 'les-deux', parCombat: 3 }), conso('pain-mie', [{ type: 'soin', valeur: 30 }], { usage: 'les-deux', parCombat: 3 }),
  conso('soupe', [{ type: 'soinPct', pct: 30 }]), conso('cafe', [{ type: 'bonus', carac: 'cm', valeur: 2, tours: 2 }], { parCombat: 1 }), conso('tarte', [{ type: 'degats', valeur: 25 }]),
  conso('poivre', [{ type: 'etat', etat: 'aveugle', tours: 2 }]), conso('sieste', [{ type: 'rassasie' }], { usage: 'hors-combat' })
];
beforeEach(() => contenuEssai({ monstres: [GARDE], boss: [BOSS], objets: OBJETS, courbes: true }));

const DOREES: Case[] = [[2, 10], [4, 10], [6, 10], [8, 10], [3, 11], [5, 11]];
const quatre = (o: Partial<ArtisanBrut> = {}): ArtisanBrut[] => ['a', 'b', 'c', 'd'].map((id, i) => ({ id, niveau: 20, sorts: [COUP], equipement: { ouverture: 500 - i }, ...o }));
const cible = (o: object = {}) => ({ id: 'm', case: [5, 2] as Case, victuailles: 400, ouverture: 0, ...o });

describe('une brigade de quatre', () => {
  test('quatre cases dorées distinctes, chacun son tour, joueurs et ordinateur mêlés', () => {
    const e = mk({ departsA: DOREES, artisans: quatre().map((a, i) => ({ ...a, controle: i % 2 ? 'ia' as const : 'joueur' as const })), monstres: [cible()] });
    const A = e.combattants.filter(c => c.genre === 'artisan');
    assert.equal(new Set(A.map(a => String(a.case))).size, 4);
    for (const a of A) assert.ok(DOREES.some(d => eq(d, a.case)));
    const vus: string[] = [];
    for (let i = 0; i < 5; i++) { const x = actif(e)!; vus.push(x.id); if (x.controle === 'ia') ok(combat.iaJoue(e as never, x.id)); else passer(e); }
    assert.deepEqual([...vus].sort(), ['a', 'b', 'c', 'd', 'm']);
    assert.equal(e.manche, 2);
  });
  test('poser son artisan sur la case d\'un allié les échange', () => {
    const e = mk({ departsA: DOREES, artisans: quatre(), monstres: [cible()], commencer: false });
    ok(combat.placer(e as never, 'a', [2, 10]));
    ok(combat.placer(e as never, 'b', [4, 10]));
    ok(combat.placer(e as never, 'a', [4, 10]));
    assert.ok(eq(C(e, 'a').case, [4, 10]) && eq(C(e, 'b').case, [2, 10]));
    refusIntact(e, () => combat.placer(e as never, 'a', [0, 0]));
  });
  test('le combat continue tant qu\'un artisan tient debout', () => {
    const e = mk({ departsA: DOREES, artisans: quatre(), monstres: [cible({ ouverture: 9000, cm: 12, sorts: [Sp({ id: 'griffe', cm: 1, cible: 'ennemi', effets: [D(9999)] })] })] });
    for (const id of ['a', 'b', 'c']) assert.equal(de(L(e, 'm', 'griffe', C(e, id).case!), 'fin').length, 0);
    assert.equal(e.phase, 'combat');
    assert.equal(de(L(e, 'm', 'griffe', C(e, 'd').case!), 'fin')[0]!.vainqueur, 'monstres');
  });
  test('un seul rend son tablier : les autres finissent, il n\'a ni XP ni Blé', () => {
    const e = mk({ departsA: DOREES, artisans: quatre(), monstres: [cible({ victuailles: 5, xp: 1000, ble: 90 })] });
    jusqua(e, 'b');
    ok(combat.abandonner(e as never, 'b'));
    assert.equal(e.phase, 'combat');
    const add = de(L(e, actif(e)!.id, 'coup', [5, 2]), 'fin')[0]!.addition;
    assert.equal(add.xp.b, 0);
    assert.equal(add.ble.b, 0);
    assert.equal(add.ble.a! + add.ble.c! + add.ble.d!, C(e, 'm').interne.ble);
  });
  test('la Commande : chacun choisit son bonus, sur son XP ou sur sa Ristourne', () => {
    const e = mk({ departsA: DOREES, artisans: quatre(), monstres: [cible({ victuailles: 5, xp: 1000 })], options: { commande: 'fait-minute' }, commencer: false });
    ok(combat.choisirBonusCommande(e as never, 'b', 'ristourne'));
    ok(combat.commencer(e as never));
    jusqua(e, 'a');
    const add = de(L(e, 'a', 'coup', [5, 2]), 'fin')[0]!.addition, bonus = add.commande!.bonus;
    assert.ok(add.commande!.appliquee && bonus >= CONST.COMMANDE_BONUS.min && bonus <= CONST.COMMANDE_BONUS.max);
    assert.ok(Math.abs(add.xp.a! / add.xp.b! - (1 + bonus / 100)) < 0.02);
    assert.equal(Object.keys(COMMANDES).length, 8);
  });
});

describe('les monstres tirés de leur fiche', () => {
  test('Victuailles et coups suivent les courbes, à ± 15 % autour de la puissance', () => {
    for (const n of [1, 12, 60]) {
      const m = combat.instancierMonstre({ ...GARDE, multiplicateurs: { victuailles: 1.4, degats: 0.8 } }, n, 'x'), e = mk({ artisans: [{ id: 'a', case: [5, 5], sorts: [COUP] }], prets: [{ ...m, case: [5, 4] }] }), x = C(e, 'x'), b = x.sorts[0]!.effets[0]!;
      assert.equal(x.victuaillesMax, Math.round(courbe('H', n) * 1.4));
      assert.equal(b.min, Math.max(1, Math.round(courbe('D', n) * 0.8 * 0.85)));
      assert.equal(b.max, Math.round(courbe('D', n) * 0.8 * 1.15));
      assert.equal(b.puissance, undefined);
    }
  });
  test('huit monstres au plus ; deux du même nom gardent des ids distincts', () => {
    const e = mk({ lignes: grille(16, 16), artisans: [{ id: 'a', case: [8, 12], sorts: [COUP] }], prets: Array.from({ length: 10 }, () => combat.instancierMonstre(GARDE, 5, 'jumeau')) });
    assert.equal(e.combattants.filter(c => c.genre === 'monstre').length, 8);
    assert.equal(new Set(e.combattants.map(c => c.id)).size, 9);
    assert.equal(e.avertissements.length, 1);
  });
});

describe('un boss s\'adapte à la brigade', () => {
  const PART = [0.45, 0.7, 0.85, 1], FORCE = [0.45, 0.75, 1, 1.25];
  const face = (groupe: MonstreCombat[], options: OptionsCombat['options'] = {}) => mk({ lignes: grille(18, 18), artisans: [{ id: 'a', niveau: 40, case: [9, 15], sorts: [COUP], equipement: { victuailles: 9999 } }], departsM: [[9, 3], [7, 3], [11, 3], [5, 3], [13, 3]], prets: groupe, options });
  test('Victuailles à 45, 70, 85 et 100 %, dégâts à 45, 75, 100 et 125 % ; 0, 1, 2 et 3 gardes ; garde inconnu ignoré', () => {
    for (let n = 1; n <= 4; n++) {
      const e = face(combat.groupeBoss(BOSS, n)), b = C(e, 'essai-chef'), f = PART[n - 1]!, d = FORCE[n - 1]!;
      assert.equal(b.victuaillesMax, Math.round(courbe('H', 40) * 10 * f));
      assert.ok(Math.abs(b.sorts[0]!.effets[0]!.max! - courbe('D', 40) * 2 * d * 1.15) <= 1);
      assert.ok(Math.abs(b.sorts[1]!.effets[0]!.max! - courbe('D', 40) * f * 1.15) <= 1, 'ses soins gardent la même part de ses Victuailles');
      assert.equal(e.combattants.filter(c => c.monstre === 'essai-garde').length, n - 1);
      assert.equal(C(e, 'essai-chef').boss, true);
    }
  });
  test('Service du soir : ×1,2 à ×1,65 de Victuailles, ×1,12 à ×1,38 de dégâts, un garde de plus à trois ou quatre artisans', () => {
    const simple = face(combat.groupeBoss(BOSS, 2)), frappe = (e: Etat) => { jusqua(e, 'essai-chef'); return de(L(e, 'essai-chef', 'b.coup', [9, 15]), 'degats')[0]!.valeur; };
    const base = C(simple, 'essai-chef').victuaillesMax;
    const gardes = (n: number, d: number) => combat.groupeBoss(BOSS, n, { difficulte: d }).length - 1;
    assert.deepEqual([1, 2, 3, 4].map(n => [0, 1, 2, 3].map(d => gardes(n, d))), [[0, 0, 0, 0], [1, 1, 1, 1], [2, 2, 3, 3], [3, 3, 4, 4]]);
    for (const [d, v] of [[1, 1.2], [2, 1.4], [3, 1.65]] as const) {
      const e = face(combat.groupeBoss(BOSS, 2, { difficulte: d }), serviceDuSoir(d));
      assert.equal(C(e, 'essai-chef').victuaillesMax, Math.round(base * v));
    }
    const doux = frappe(simple), fort = frappe(face(combat.groupeBoss(BOSS, 2, { difficulte: 3 }), serviceDuSoir(3)));
    assert.ok(Math.abs(fort / doux - 1.38) < 0.03, fort + ' contre ' + doux);
  });
});

describe('les objets du sac', () => {
  const deux = (objets: Record<string, number>, o: Partial<ArtisanBrut> = {}) => mk({ artisans: [{ id: 'a', niveau: 20, case: [5, 6], sorts: [COUP], objets, equipement: { ouverture: 500, victuailles: 100 }, ...o }], monstres: [cible({ case: [5, 3] }), cible({ id: 'loin', case: [11, 0] })] });
  test('une soupe rend 30 % des Victuailles ; 2 CM, une fois par tour, deux par combat', () => {
    const e = deux({ soupe: 5 }), a = C(e, 'a');
    a.victuailles = 10;
    const prevu = combat.apercuObjet(e as never, 'a', 'soupe'), cm = a.cm;
    assert.deepEqual([prevu.ok, prevu.valeur, prevu.reste], [true, Math.floor(a.victuaillesMax * 0.3), 2]);
    ok(combat.utiliserObjet(e as never, 'a', 'soupe'));
    assert.equal(a.victuailles, 10 + prevu.valeur);
    assert.equal(a.cm, cm - 2);
    refusIntact(e, () => combat.utiliserObjet(e as never, 'a', 'soupe'), 'Déjà mangé ce tour');
    passer(e); jusqua(e, 'a');
    ok(combat.utiliserObjet(e as never, 'a', 'soupe'));
    passer(e); jusqua(e, 'a');
    refusIntact(e, () => combat.utiliserObjet(e as never, 'a', 'soupe'), 'Pas plus de 2 repas par combat');
    assert.equal(a.objets.soupe, 3, 'le reste du sac est intact');
  });
  test('les repas partagent leur limite : trois pains différents font trois repas', () => {
    const e = deux({ 'pain-de-route': 3, 'pain-noix': 3, 'pain-mie': 3, cafe: 1 }), a = C(e, 'a');
    for (const ref of ['pain-de-route', 'pain-noix', 'pain-mie']) {
      a.victuailles = 20;
      ok(combat.utiliserObjet(e as never, 'a', ref));
      passer(e); jusqua(e, 'a');
    }
    a.victuailles = 20;
    refusIntact(e, () => combat.utiliserObjet(e as never, 'a', 'pain-noix'), 'Pas plus de 3 repas par combat');
    assert.equal(combat.apercuObjet(e as never, 'a', 'pain-de-route').reste, 0);
    ok(combat.utiliserObjet(e as never, 'a', 'cafe'));
  });
  test('un bonus agit tout de suite, un objet lancé demande une cible en vue à 5 cases au plus', () => {
    const e = deux({ cafe: 1, tarte: 1, poivre: 1 }), a = C(e, 'a'), cm = a.cm;
    ok(combat.utiliserObjet(e as never, 'a', 'cafe'));
    assert.equal(a.cm, cm, '2 CM payés, 2 gagnés');
    passer(e); jusqua(e, 'a');
    assert.equal(a.cm, cm + 2);
    refusIntact(e, () => combat.utiliserObjet(e as never, 'a', 'tarte'), 'Il faut viser un ennemi');
    refusIntact(e, () => combat.utiliserObjet(e as never, 'a', 'tarte', [11, 0]), 'Hors du Rayon');
    refusIntact(e, () => combat.utiliserObjet(e as never, 'a', 'tarte', [5, 4]), 'Il faut viser un ennemi');
    const evs = ok(combat.utiliserObjet(e as never, 'a', 'tarte', [5, 3]));
    assert.ok(de(evs, 'degats')[0]!.valeur >= 25);
    passer(e); jusqua(e, 'a');
    ok(combat.utiliserObjet(e as never, 'a', 'poivre', [5, 3]));
    assert.ok(C(e, 'm').etats.some(x => x.etat === 'aveugle'));
  });
  test('un objet hors combat ou inconnu n\'apparaît pas dans la barre', () => {
    const e = deux({ sieste: 3, soupe: 1, 'bout-de-ficelle': 9 }), noms = combat.barre(e as never, 'a').filter(b => b.objet).map(b => b.id);
    assert.deepEqual(noms, ['soupe']);
    refusIntact(e, () => combat.utiliserObjet(e as never, 'a', 'sieste'));
    refusIntact(e, () => combat.utiliserObjet(e as never, 'a', 'bout-de-ficelle'));
    assert.equal(combat.apercuObjet(e as never, 'a', 'soupe').raison, 'Victuailles déjà pleines');
  });
});

describe('le Coup d\'outil de l\'équipement', () => {
  const outil = (niveau: number, puissance: number, cm: number): ObjetDef => ({
    id: 'rouleau', nom: 'Rouleau', type: 'equipement', niveau, prix: 1, texte: '', icone: { forme: 'rouleau', couleurs: [] },
    equipement: { emplacement: 'outil', stats: {}, qualite: 'commun', outil: { type: 'rouleau', attaque: Sp({ id: 'outil.rouleau', nom: 'Coup de rouleau', cm, cible: 'ennemi', rayon: { min: 1, max: 1, modifiable: false }, effets: [{ type: 'degats', puissance, element: 'T' }] }) } }
  }) as unknown as ObjetDef;
  test('emplacement 0, une fois par tour, à l\'échelle de l\'objet ; sans attaque, les mains nues', () => {
    const s = coupDOutil(outil(20, 1.8, 3)), plus = coupDOutil(outil(80, 1.8, 3));
    assert.deepEqual([s.emplacement, s.parTour, s.cm], [0, 1, 3]);
    assert.ok(plus.effets[0]!.max! > s.effets[0]!.max!);
    assert.equal(coupDOutil({ ...outil(20, 1, 3), equipement: undefined } as never).id, 'mains-nues');
    const e = mk({ artisans: [{ id: 'a', niveau: 20, case: [5, 5], sorts: [s] }], monstres: [cible({ case: [5, 4] })] });
    jusqua(e, 'a');
    ok(combat.lancer(e as never, 'a', 'outil.rouleau', [5, 4]));
    refusIntact(e, () => combat.lancer(e as never, 'a', 'outil.rouleau', [5, 4]), 'Plus de service pour ce tour');
  });
});

describe('règles spéciales du Service sans fin', () => {
  const base = (modificateurs: string[]) => mk({ artisans: [{ id: 'a', niveau: 40, case: [5, 8], sorts: [COUP, Sp({ id: 'lent', relance: 3, cm: 1, effets: [D(1)] })], objets: { 'pain-de-route': 3 } }], monstres: [cible({ niveau: 40, sorts: [Sp({ id: 'griffe', cm: 3, cible: 'ennemi', effets: [D(40)] })] })], options: { modificateurs } });
  test('chaque règle change ce qu\'elle annonce, et rien d\'autre ne casse', () => {
    const lire = (e: Etat, id: string) => { const c: Acteur = C(e, id); return JSON.stringify([c.victuaillesMax, c.cmBase, c.pasBase, c.carac, c.conservation, c.objets, c.interne.multDegats, c.sorts.map(s => s.relance)]); };
    const nu = base([]);
    for (const [id, m] of Object.entries(MODIFICATEURS)) {
      const e = base([id]);
      assert.equal(lire(e, 'a') === lire(nu, 'a'), !m.artisan, id);
      assert.equal(lire(e, 'm') === lire(nu, 'm'), !m.monstre, id);
      assert.ok(m.nom && m.texte.endsWith('.'), id);
      verifierEtat(e, id);
    }
    assert.ok(Object.keys(MODIFICATEURS).length >= 10);
  });
  test('elles se cumulent ; une règle inconnue est signalée et ignorée', () => {
    const e = base(['pate-levee', 'vaisselle-fragile', 'inconnue']), nu = C(base([]), 'a').victuaillesMax;
    assert.equal(C(e, 'a').victuaillesMax, Math.round(Math.round(nu * 1.2) * 0.85));
    assert.equal(e.avertissements.length, 1);
  });
  test('un groupe du Service sans fin se joue jusqu\'au bout', () => {
    const e = mk({ departsA: DOREES, artisans: quatre({ controle: 'ia' }), monstres: [cible(), cible({ id: 'n', case: [7, 2] })], options: { modificateurs: ['monstres-copieux', 'monstres-epices', 'cuisine-etroite', 'coup-de-feu'] } });
    jouer(e, { surveiller: x => verifierEtat(x) });
    assert.equal(e.phase, 'fin');
  });
});

describe('Arrivage et Addition', () => {
  const finir = (o: { arrivage?: number; niveaux?: number[]; taux?: number; graine?: number }) => {
    const niveaux = o.niveaux ?? [20], e = mk({ departsA: DOREES, graine: o.graine ?? 1, artisans: niveaux.map((niveau, i) => ({ id: 'abcd'[i]!, niveau, sorts: [COUP], equipement: { ouverture: 500 - i } })), monstres: [cible({ niveau: 20, victuailles: 5, xp: 2000, ble: 101, objets: [{ id: 'laine', taux: o.taux ?? 0 }] })], options: { arrivage: o.arrivage ?? 0 } });
    jusqua(e, 'a');
    return de(L(e, 'a', 'coup', [5, 2]), 'fin')[0]!.addition;
  };
  test('l\'Arrivage grossit XP et butin', () => {
    const nu = finir({}), plein = finir({ arrivage: 100 });
    assert.ok(Math.abs(plein.xp.a! / nu.xp.a! - 2) < 0.01);
    let sans = 0, avec = 0;
    for (let g = 1; g <= 300; g++) { sans += finir({ taux: 20, graine: g }).objets.a!.length; avec += finir({ taux: 20, graine: g, arrivage: 100 }).objets.a!.length; }
    assert.ok(sans > 35 && sans < 90, String(sans));
    assert.ok(avec > 90 && avec < 155, String(avec));
  });
  test('l\'XP se partage selon les niveaux, le Blé en parts égales sans perdre un grain', () => {
    const add = finir({ niveaux: [30, 20, 10] });
    assert.ok(Math.abs(add.xp.a! / add.xp.c! - 3) < 0.05 && Math.abs(add.xp.b! / add.xp.c! - 2) < 0.05);
    const total = finir({}).ble.a!;
    assert.equal(add.ble.a! + add.ble.b! + add.ble.c!, total);
    assert.ok(Math.max(...Object.values(add.ble)) - Math.min(...Object.values(add.ble)) <= 1);
  });
});

describe('à tout moment, l\'état se range et se reprend', () => {
  test('pendant la Mise en place, puis après chaque action d\'un joueur', () => {
    const neuf = () => mk({ departsA: DOREES, artisans: quatre({ objets: { 'pain-de-route': 1 } }), monstres: [cible()], options: { commande: 'auto' }, commencer: false }), range = (e: Etat) => JSON.parse(JSON.stringify(e)) as Etat;
    const a = neuf();
    let b = range(neuf());
    const pas: ((e: Etat) => unknown)[] = [
      e => ok(combat.choisirCommande(e as never, e.commande!.proposees[0]!)), e => ok(combat.placer(e as never, 'b', [8, 10])), e => ok(combat.commencer(e as never)),
      e => V(e, actif(e)!.id, combat.deplacementsPossibles(e as never, actif(e)!.id).slice(-1)[0]!.case), e => L(e, actif(e)!.id, 'coup', [5, 2]), e => passer(e), e => { jusqua(e, 'b'); return L(e, 'b', 'coup', C(e, 'm').case!); }
    ];
    for (const f of pas) { assert.deepEqual(f(b), f(a)); assert.equal(JSON.stringify(b), JSON.stringify(a)); b = range(b); }
  });
  test('des arguments absurdes : jamais d\'exception, et un refus ne touche à rien', () => {
    const ABSURDES: unknown[] = [undefined, null, NaN, -1, '', '__proto__', 'constructor', {}, [], [NaN, 1], [1e9, -1e9], ['1', '2'], [1, 2, 3], true];
    const FONCTIONS = ['placer', 'choisirCommande', 'choisirBonusCommande', 'pret', 'deplacer', 'lancer', 'utiliserObjet', 'actionBoss', 'finDuTour', 'iaJoue', 'iaPlace', 'abandonner',
      'deplacementsPossibles', 'apercuDeplacement', 'apercuRideau', 'barre', 'casesVisables', 'apercuSort', 'apercuObjet', 'trouver'] as const;
    for (const commencer of [false, true]) {
      const e = mk({ departsA: DOREES, artisans: quatre({ objets: { soupe: 1 } }), monstres: [cible()], commencer }), avant = JSON.stringify(e), id = actif(e)?.id ?? 'a';
      let k = 0;
      for (const f of FONCTIONS) for (const a of [...ABSURDES, id]) for (const b of [...ABSURDES, 'coup', 'soupe']) {
        const r = (combat[f] as (...x: unknown[]) => { ok?: boolean } | null)(e, a, b, ABSURDES[k++ % ABSURDES.length]), apres = JSON.stringify(e);
        if (apres === avant) continue;
        assert.ok(r?.ok, f + ' refuse mais change l\'état');
        Object.assign(e, JSON.parse(avant));
      }
    }
  });
  test('un refus explique, en français, et ne touche à rien', () => {
    const e = mk({ departsA: DOREES, artisans: quatre(), monstres: [cible()] }), id = actif(e)!.id;
    for (const f of [() => combat.lancer(e as never, id, 'absent', [0, 0]), () => combat.lancer(e as never, 'm', 'coup', [0, 0]), () => combat.deplacer(e as never, id, [99, 99]), () => combat.placer(e as never, id, [2, 10]), () => combat.commencer(e as never), () => combat.pret(e as never, id), () => combat.choisirCommande(e as never, 'fait-main')]) {
      const r = refusIntact(e, f);
      assert.match(clair(r), /^[A-ZÀÉÊ].{4,}/, r);
    }
    assert.equal(raison(combat.finDuTour(e as never, 'personne')).length > 4, true);
  });
});

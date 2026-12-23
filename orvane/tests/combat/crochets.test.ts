// Les points d'accroche des mécaniques de boss, leurs actions et leurs outils, avec de petits modules écrits pour l'essai.
import assert from 'node:assert/strict';
import { beforeAll, describe, test } from 'vitest';
import { combat, combatPlus } from '../../src/combat';
import { enregistrer } from '../../src/combat/boss';
import * as O from '../../src/combat/boss/outils';
import type { Etat } from '../../src/combat/interne';
import type { ContexteBoss, MecaniqueBoss } from '../../src/combat/types';
import type { Case } from '../../src/types/commun';
import type { BossDef, MonstreDef } from '../../src/types/contenu';
import { actif, C, clair, contenuEssai, D, de, debut, eq, grille, jusqua, L, mk, ok, passer, raison, refusIntact, Sp, V, verifierEtat } from './fiches';

const SBIRE: MonstreDef = {
  id: 'essai-sbire', nom: 'Sbire d\'essai', zone: null, niveaux: [1, 200], role: 'sbire', comportement: 'colle', famille: 'essai', multiplicateurs: { victuailles: 1, degats: 1 }, cm: 6, pas: 3,
  ouverture: 0.1, rideau: 0.5, fauxFuyant: 0.5, conservation: {}, butin: [], xp: 50, ble: 5, dessin: 'essai-sbire', texte: '', sorts: [Sp({ id: 'essai.griffe', cm: 3, cible: 'ennemi', rayon: { min: 1, max: 1, modifiable: false }, effets: [{ type: 'degats', puissance: 1 }] })]
};
const BOSS: BossDef = {
  ...SBIRE, id: 'essai-boss', nom: 'Boss d\'essai', role: 'boss', xp: 100, ble: 10, phases: [{ seuil: 100, nom: 'Une', annonce: 'Un' }, { seuil: 50, nom: 'Deux', annonce: 'Deux' }], mecanique: { id: 'essai-boss', resume: '', regles: [] } as never, gardes: [],
  sorts: [Sp({ id: 'essai.boule', cm: 3, cible: 'ennemi', vue: true, rayon: { min: 1, max: 6, modifiable: false }, effets: [{ type: 'degats', puissance: 1 }] })]
} as never;
beforeAll(() => contenuEssai({ monstres: [SBIRE], boss: [BOSS], courbes: true }));

const COUP = Sp({ id: 'coup', cm: 1, parTour: 9, effets: [D(10)] }), CROIX = Sp({ id: 'croix', cm: 1, parTour: 9, zone: { forme: 'croix', taille: 1 }, effets: [D(10)] });
/** Le boss en [6, 2], l'artisan « a » en [6, 9] ; « b » en [8, 9] s'il y a deux artisans. */
const E1 = (m: Partial<MecaniqueBoss>, o: { artisans?: number; lignes?: string[]; objets?: Record<string, number>; commencer?: boolean; niveau?: number } = {}): Etat => {
  enregistrer({ id: 'essai-boss', ...m });
  const g = combat.groupeBoss(BOSS, o.artisans ?? 1);
  g[0]!.case = [6, 2];
  return mk({
    lignes: o.lignes ?? grille(13, 13), departsA: [[6, 9], [8, 9]], boss: 'essai-boss', prets: g, ...(o.commencer === undefined ? {} : { commencer: o.commencer }),
    artisans: ['a', 'b'].slice(0, o.artisans ?? 1).map((id, i) => ({ id, niveau: o.niveau ?? 20, case: [6 + 2 * i, 9] as Case, sorts: [COUP, CROIX], equipement: { victuailles: 3000, ouverture: 900 - i }, ...(o.objets ? { objets: o.objets } : {}) }))
  });
};
const B = (e: Etat) => C(e, 'essai-boss');
/** Exécute `f` avec un vrai contexte, au début du prochain tour du boss. */
const faire = (f: (ctx: ContexteBoss) => void, o: Parameters<typeof E1>[1] = {}): { e: Etat; evs: ReturnType<typeof passer> } => {
  let fait = false;
  const e = E1({ debutTour: (ctx, c) => { if (!fait && c.id === ctx.boss.id) { fait = true; f(ctx); } }, jouer: () => true }, o), evs: ReturnType<typeof passer> = [];
  for (let i = 0; i < 9 && !fait; i++) evs.push(...passer(e));
  assert.ok(fait);
  assert.deepEqual(e.avertissements, []);
  verifierEtat(e);
  return { e, evs };
};

describe('quand le moteur appelle le module', () => {
  test('préparer, manches, tours : dans l\'ordre, avec le bon combattant', () => {
    const vu: string[] = [];
    const e = E1({
      preparer: ctx => { vu.push('preparer'); assert.equal(ctx.etat.phase, 'miseEnPlace'); assert.ok(ctx.boss.case); },
      debutManche: ctx => { vu.push('manche ' + ctx.etat.manche); assert.equal(ctx.etat.indexActif, -1); },
      debutTour: (_, c) => { vu.push('+' + c.id); }, finTour: (_, c) => { vu.push('-' + c.id); }, jouer: () => { vu.push('joue'); return true; }
    });
    passer(e);
    assert.ok(combat.iaJoue(e as never, 'essai-boss').ok);
    if (actif(e)?.id === 'essai-boss') passer(e);
    assert.deepEqual(vu, ['preparer', 'manche 1', '+a', '-a', '+essai-boss', 'joue', '-essai-boss', 'manche 2', '+a']);
  });
  test('après un déplacement : les cases foulées, marche ou poussée', () => {
    const vu: { id: string; chemin: Case[] }[] = [];
    const e = E1({ apresDeplacement: (_, c, chemin) => { vu.push({ id: c.id, chemin }); } });
    V(e, 'a', [6, 7]);
    assert.deepEqual(vu, [{ id: 'a', chemin: [[6, 9], [6, 8], [6, 7]] }]);
    C(e, 'a').sorts.push(Sp({ id: 'pousse', cm: 1, effets: [{ type: 'pousse', cases: 2 }] }) as never);
    B(e).case = [6, 5];
    L(e, 'a', 'pousse', [6, 5]);
    assert.deepEqual(vu[1], { id: 'essai-boss', chemin: [[6, 5], [6, 4], [6, 3]] });
  });
  test('après un sort : même sur une case vide, avec la zone et l\'origine', () => {
    const vu: { par: string; sort: string; zone: number; case: Case; depuis: Case }[] = [];
    const e = E1({ apresSort: (_, s) => { vu.push({ par: s.lanceur.id, sort: s.sort.id, zone: s.zone.length, case: s.case, depuis: s.depuis }); } });
    L(e, 'a', 'croix', [6, 6]);
    assert.deepEqual(vu, [{ par: 'a', sort: 'croix', zone: 5, case: [6, 6], depuis: [6, 9] }]);
    combat.apercuSort(e as never, 'a', 'croix', [6, 6]);
    assert.equal(vu.length, 1, 'pas pendant un aperçu');
  });
  test('modifier les dégâts : aperçu et coup d\'accord, valeur d\'avant connue ensuite', () => {
    const vu: { avant: number; valeur: number; ou: Case | null }[] = [];
    const e = E1({ modifierDegats: (_, i) => (i.zone ? i.valeur : { valeur: 0, raison: 'Coquille fermée' }), apresDegats: (_, i) => { vu.push({ avant: i.avant, valeur: i.valeur, ou: i.ou }); } });
    const a = combat.apercuSort(e as never, 'a', 'coup', [6, 2]);
    assert.ok(a.ok && a.cibles[0]!.degats === null && clair(a.cibles[0]!.raison!) === 'Coquille fermée');
    assert.equal(vu.length, 0);
    assert.equal(clair(de(L(e, 'a', 'coup', [6, 2]), 'degats')[0]!.raison!), 'Coquille fermée');
    assert.ok(vu[0]!.avant >= 10 && vu[0]!.valeur === 0 && eq(vu[0]!.ou, [6, 2]));
    assert.ok(de(L(e, 'a', 'croix', [6, 2]), 'degats')[0]!.valeur > 0);
  });
  test('la chute : annulée une fois à 1 Victuaille, puis accomplie ; ordre des appels et case de chute', () => {
    const vu: string[] = [];
    let garde = true;
    const e = E1({
      avantChute: (ctx, c) => { if (c.id === ctx.boss.id && garde) { garde = false; return 'annuler'; } return undefined; },
      apresChute: (_, c, par, ou) => { vu.push('chute ' + c.id + ' par ' + par + ' en ' + ou); }, apresDegats: (_, i) => { vu.push('degats ' + i.cible.vivant + ' en ' + i.ou); }
    });
    B(e).victuailles = 3;
    L(e, 'a', 'coup', [6, 2]);
    assert.equal(B(e).victuailles, 1);
    const evs = L(e, 'a', 'coup', [6, 2]);
    assert.deepEqual(vu, ['degats true en 6,2', 'chute essai-boss par a en 6,2', 'degats false en 6,2']);
    assert.equal(de(evs, 'fin')[0]!.vainqueur, 'artisans');
  });
  test('un boss dont la mécanique est inconnue se bat quand même, avec un avertissement', () => {
    const g = combat.groupeBoss({ ...BOSS, id: 'essai-inconnu' } as never, 1);
    g[0]!.case = [6, 2];
    const e = mk({ lignes: grille(13, 13), departsA: [[6, 9]], boss: 'essai-inconnu', prets: g, artisans: [{ id: 'a', case: [6, 9], sorts: [COUP] }] });
    assert.equal(e.avertissements.length, 1);
    passer(e);
    assert.ok(combat.iaJoue(e as never, actif(e)!.id).ok);
  });
  test('une erreur du module devient un avertissement, une seule fois, et le combat continue', () => {
    const e = E1({ debutTour: () => { throw new Error('panne'); } });
    for (let i = 0; i < 4; i++) passer(e);
    assert.equal(e.avertissements.length, 1);
    assert.match(e.avertissements[0]!, /panne/);
    assert.equal(e.phase, 'combat');
  });
  test('une mécanique qui se déclenche elle-même en boucle s\'arrête', () => {
    const e = E1({ apresDegats: (ctx, i) => { ctx.actions.degats(i.cible.id, 1, 'N' as never); } });
    B(e).victuailles = 500;
    L(e, 'a', 'coup', [6, 2]);
    assert.ok(B(e).victuailles > 400);
    verifierEtat(e);
  });
});

describe('les actions offertes aux artisans', () => {
  const m: Partial<MecaniqueBoss> = {
    preparer: ctx => { O.memoireDe(ctx, { n: 0 }); },
    actionsJoueur: (ctx, a) => [{ id: 'cloche', nom: 'Sonner', cm: 2, texte: 'Sonne la cloche.', disponible: O.voisines([6, 8]).some(c => eq(c, a.case)), raison: 'Trop loin de la cloche' }],
    agir: (ctx, a, action) => {
      if (action !== 'cloche') return { ok: false, raison: 'Inconnue' };
      const k = O.memoireDe(ctx, { n: 0 });
      if (k.n >= 1) return { ok: false, raison: 'Déjà sonnée' };
      k.n++;
      O.bonus(ctx, a.id, 'pas', 1, 1);
      return { ok: true, evenements: [] };
    }
  };
  test('listées avec leur raison, payées, refusées sans rien changer', () => {
    const e = E1(m), [b] = combatPlus.actionsDuBoss(e as never, 'a'), cm = C(e, 'a').cm;
    assert.ok(b!.disponible);
    const evs = ok(combat.actionBoss(e as never, 'a', 'cloche'));
    assert.equal(C(e, 'a').cm, cm - 2);
    assert.equal(de(evs, 'bonus').length, 1);
    refusIntact(e, () => combat.actionBoss(e as never, 'a', 'cloche'), 'Déjà sonnée');
    V(e, 'a', [6, 11]);
    assert.equal(clair(combatPlus.actionsDuBoss(e as never, 'a')[0]!.raison!), 'Trop loin de la cloche');
    refusIntact(e, () => combat.actionBoss(e as never, 'a', 'cloche'), 'Trop loin de la cloche');
    refusIntact(e, () => combat.actionBoss(e as never, 'a', 'autre'));
    passer(e);
    refusIntact(e, () => combat.actionBoss(e as never, 'a', 'cloche'));
  });
  test('un artisan de l\'ordinateur suit le conseil du module', () => {
    const e = E1({ ...m, conseilIA: ctx => (O.memoireDe(ctx, { n: 0 }).n ? null : 'cloche') });
    ok(combat.iaJoue(e as never, 'a'));
    assert.equal((e.boss!.memoire as { n: number }).n, 1);
  });
});

describe('les actions du module', () => {
  test('une case spéciale tient plusieurs cases, agit au début du tour, puis s\'use', () => {
    const { e } = faire(ctx => { ctx.actions.poserCase([6, 9], { aspect: 'braise', texte: 'Braises', tours: 1, effets: [{ type: 'degats', puissance: 0.5, element: 'F' }], cases: [[6, 9], [6, 10]] }); });
    assert.equal(e.sol.length, 1);
    const evs = passer(e);
    assert.equal(de(evs, 'degats').filter(d => d.cible === 'a').length, 1);
    passer(e);
    assert.equal(e.sol.length, 0);
  });
  test('un obstacle posé sur plusieurs cases barre la route ; on l\'enlève', () => {
    let id = '';
    const { e } = faire(ctx => { id = ctx.actions.poserCase([5, 8], { aspect: 'caisse', texte: 'Caisses', tours: 0, bloque: true, cases: [[5, 8], [6, 8], [7, 8]] }); });
    passer(e);
    assert.equal(combat.deplacer(e as never, 'a', [6, 8]).ok, false);
    assert.equal(e.sol.some(o => o.id === id), true);
  });
  test('jauges et consigne : mises à jour ensemble, une jauge à zéro disparaît', () => {
    const { e, evs } = faire(ctx => {
      ctx.actions.jauge({ id: 'j', nom: 'Colère', valeur: 1, max: 3, couleur: '#fff', texte: '' });
      ctx.actions.consigne('Taper');
    });
    assert.equal(de(evs, 'boss-jauges').length, 1);
    assert.equal(e.boss!.jauges.length, 1);
    const f = faire(ctx => { ctx.actions.jauge({ id: 'j', nom: '', valeur: 1, max: 3, couleur: '', texte: '' }); ctx.actions.jauge({ id: 'j', nom: '', valeur: 0, max: 0, couleur: '', texte: '' }); });
    assert.equal(f.e.boss!.jauges.length, 0);
  });
  test('une annonce posée au tour du boss arrive au début de la manche suivante, puis s\'efface', () => {
    const vu: string[] = [];
    const e = E1({
      debutTour: (ctx, c) => { if (c.id === ctx.boss.id && ctx.etat.manche === 1) ctx.actions.annoncer({ id: 'x', texte: 'Attention', cases: [[6, 9]], type: 'danger' as never, dansTours: 1 }); },
      debutManche: ctx => { const a = O.annonceDue(ctx, 'x'); vu.push(ctx.etat.manche + ':' + (a ? a.cases.length : 0)); }, jouer: () => true
    });
    while (e.manche < 3) passer(e);
    assert.deepEqual(vu, ['1:0', '2:1', '3:0']);
  });
  test('un renfort inconnu a une fiche de secours ; l\'Addition ne paie aucun renfort', () => {
    const e = E1({ debutTour: (ctx, c) => { if (c.id === ctx.boss.id) { assert.ok(ctx.actions.invoquer('essai-absent', [6, 5])); assert.ok(ctx.actions.invoquer('essai-sbire', [6, 5], { victuailles: 0.5 })); } }, jouer: () => true });
    passer(e);
    assert.equal(e.avertissements.length, 1);
    assert.equal(e.combattants.filter(c => c.genre === 'monstre').length, 3);
    verifierEtat(e);
    for (const c of e.combattants) if (c.genre === 'monstre') c.victuailles = 1;
    jusqua(e, 'a');
    let fin: ReturnType<typeof passer> = [];
    for (let i = 0; i < 20 && e.phase === 'combat'; i++) { for (const c of e.combattants.filter(x => x.vivant && x.genre === 'monstre')) if (e.phase === 'combat' && C(e, 'a').cm > 0) fin = L(e, 'a', 'coup', c.case!); if (e.phase === 'combat') { passer(e); jusqua(e, 'a'); } }
    assert.equal(de(fin, 'fin')[0]!.vainqueur, 'artisans');
  });
});

describe('les outils', () => {
  test('noyer : on regagne le sec, une case de passage reste, assécher rend tout', () => {
    // Deux salles reliées par la case [6, 6] ; « a » est en [6, 9].
    const lignes = grille(13, 13).map((l, y) => (y === 6 ? '######.######' : l));
    let couvertes: Case[] = [];
    const { e, evs } = faire(ctx => { couvertes = O.noyer(ctx, [[6, 6], [5, 9], [6, 9], [7, 9], [6, 10]], { puissance: 0.5, raison: 'Marée' }); }, { lignes });
    assert.deepEqual(couvertes.map(String).sort(), ['5,9', '6,10', '6,9', '7,9']);
    assert.equal(e.carte.lignes[6]![6], '.');
    assert.equal(e.carte.lignes[9]!.slice(5, 8), '~~~');
    assert.ok(de(evs, 'degats').some(d => d.cible === 'a' && clair(d.raison!) === 'Marée'));
    assert.equal(e.carte.lignes[C(e, 'a').case![1]]![C(e, 'a').case![0]], '.');
    const f = faire(ctx => { O.assecher(ctx, O.noyer(ctx, [[5, 9], [6, 9], [7, 9]])); });
    assert.deepEqual(f.e.carte.lignes, grille(13, 13));
  });
  test('noyer une grande salle ne la coupe jamais : tous les vivants restent reliés', () => {
    for (let g = 0; g < 6; g++) {
      const { e } = faire(ctx => {
        const cases = ctx.alea.melange(O.autour(ctx, [6, 6], 12, c => O.terrainEn(ctx, c) === 'sol')).slice(0, 90 + g * 12);
        O.noyer(ctx, cases);
        const d = O.marche(ctx, ctx.boss.case!);
        for (const c of ctx.etat.combattants) assert.ok(d(c.case!) < Infinity);
        for (let y = 0; y < 13; y++) for (let x = 0; x < 13; x++) if (O.terrainEn(ctx, [x, y]) === 'sol') assert.ok(d([x, y]) < Infinity, 'îlot en ' + x + ',' + y);
      });
      assert.equal(e.phase, 'combat');
    }
  });
  test('le sac : voler, rendre', () => {
    let ref: string | null = null;
    const { e } = faire(ctx => { ref = O.volerObjet(ctx, 'a'); }, { objets: { 'pain-de-route': 1 } });
    assert.equal(ref, 'pain-de-route');
    assert.equal(C(e, 'a').objets['pain-de-route'], 0);
    const f = faire(ctx => { assert.equal(O.volerObjet(ctx, 'a'), null); O.donnerObjet(ctx, 'a', 'pain-de-route', 2); }, { objets: {} });
    assert.equal(C(f.e, 'a').objets['pain-de-route'], 2);
  });
  test('apprendre un sort et le lancer aux règles ordinaires', () => {
    const { e, evs } = faire(ctx => {
      O.donnerSort(ctx, ctx.boss.id, { ...SBIRE.sorts[0]!, id: 'essai.greffe', rayon: { min: 1, max: 9, modifiable: false } });
      assert.equal(O.lancerSort(ctx, ctx.boss.id, 'essai.greffe', [6, 1]), false, 'rien à viser');
      assert.equal(O.lancerSort(ctx, ctx.boss.id, 'essai.greffe', [6, 9]), true);
      assert.equal(O.lancerSort(ctx, ctx.boss.id, 'essai.boule', [6, 9]), false, 'trop loin');
    });
    const d = de(evs, 'degats').find(x => x.sortId === 'essai.greffe')!;
    assert.ok(d.valeur > 10, 'la puissance suit la courbe du boss : ' + d.valeur);
    assert.equal(B(e).cm, B(e).cmBase - 3);
  });
  test('nettoyer enlève bonus, boucliers et états, bons et mauvais', () => {
    const { e } = faire(ctx => {
      O.bonus(ctx, 'a', 'levure', 50, 3); O.bouclier(ctx, 'a', 40, 3); ctx.actions.etat('a', 'brule', 3); O.bonus(ctx, 'a', 'pas', -1, 3);
      O.nettoyer(ctx, 'a');
    }), a = C(e, 'a');
    assert.deepEqual([a.bonus.length, a.boucliers.length, a.etats.length], [0, 0, 0]);
  });
  test('changer de camp : il se bat pour nous, et la victoire ne l\'attend pas', () => {
    let id: string | null = null;
    const { e } = faire(ctx => { id = ctx.actions.invoquer('essai-sbire', [6, 4]); O.changerDeCamp(ctx, id!, 'artisans'); });
    const allie = C(e, id!);
    assert.equal(allie.camp, 'artisans');
    jusqua(e, id!);
    const evs = ok(combat.iaJoue(e as never, id!));
    assert.ok(de(evs, 'degats').every(d => d.cible === 'essai-boss'));
    if (actif(e)?.id === id) passer(e);
    jusqua(e, 'a');
    B(e).victuailles = 1;
    assert.equal(de(L(e, 'a', 'coup', B(e).case!), 'fin')[0]!.vainqueur, 'artisans');
  });
  test('ce qu\'un boss a volé et gardé manque au Blé de l\'Addition', () => {
    const payer = (vole: Record<string, number>) => { const e = E1({ preparer: ctx => { ctx.memoire.bleVole = vole; } }); B(e).victuailles = 1; return de(L(e, 'a', 'coup', [6, 2]), 'fin')[0]!.addition.ble.a!; };
    const plein = payer({});
    assert.ok(plein > 0);
    assert.equal(payer({ a: 1 }), plein - 1);
    assert.equal(payer({ a: 9999 }), 0);
  });
  test('formes et chemins : côté, ligne, espacer, approcher, fuir', () => {
    faire(ctx => {
      O.regarder(ctx, ctx.boss.id, [6, 9]);
      assert.deepEqual([O.cote([6, 5], ctx.boss), O.cote([6, 0], ctx.boss), O.cote([9, 2], ctx.boss)], ['face', 'dos', 'flanc']);
      assert.deepEqual(O.ligne(ctx, [6, 2], [0, 1], 3), [[6, 3], [6, 4], [6, 5]]);
      assert.equal(O.ligne(ctx, [6, 2], [0, -1], 9).length, 2, 'jusqu\'au bord');
      const trois = O.espacer(O.autour(ctx, [6, 6], 5), 3, 4);
      for (const a of trois) for (const b of trois) assert.ok(a === b || ctx.distance(a, b) >= 4);
      O.approcher(ctx, ctx.boss.id, [6, 9], 3);
      assert.deepEqual(ctx.boss.case, [6, 5]);
      O.fuir(ctx, ctx.boss.id, [[6, 9]], 2);
      assert.equal(ctx.distance(ctx.boss.case!, [6, 9]), 6);
    });
  });
});

test('les raisons d\'une action de boss sont en français, et le tour d\'un autre la grise', () => {
  const e = E1({ actionsJoueur: () => [{ id: 'x', nom: 'X', cm: 99, disponible: true, texte: '' }] });
  assert.match(raison(combat.actionBoss(e as never, 'a', 'x')), /coups de main/);
  assert.ok(debut.evenements.length);
});

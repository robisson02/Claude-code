// Essais de l'ancien moteur, rejoués sur le nouveau : carte, Mise en place, tour
import assert from 'node:assert/strict';
import { beforeAll, test } from 'vitest';
import { C, D, ESSAI, L, M, O, R, Sp, V, avec, contenuEssai, de, eq, faux, fiche, geler, grille, jusqua, mk, passer, type Libre } from './ancien';

beforeAll(() => contenuEssai());

// =====================================================================
// Carte
// =====================================================================
test('carte : lignes normalisées, décors nommés, cases de départ lues', () => {
  const k = R.interne.preparerCarte({ lignes: ['a.B', '~m.'], legende: { B: 'billot' } });
  assert.deepStrictEqual(k.lignes, ['..#', '~..']);
  assert.strictEqual(k.decors['2,0'], 'billot');
  assert.deepStrictEqual(k.departs[0], { artisans: [[0, 0]], monstres: [[1, 1]] });
});
test('carte : sol, décor plein et vide (hors carte = vide)', () => {
  const e = faux(['.#~']);
  assert.strictEqual(R.terrain(e, [0, 0]), 'sol');
  assert.strictEqual(R.terrain(e, [1, 0]), 'plein');
  assert.strictEqual(R.terrain(e, [2, 0]), 'vide');
  assert.strictEqual(R.terrain(e, [5, 5]), 'vide');
});
// Rapport, partie 2, point 16 : « des cartes de combat pensées pour le portrait : losange étiré en hauteur d'environ 9 × 13 cases
// (110 à 130 cases jouables) ». Ce test vérifiait une grille de 10 × 13 ; or, avec la projection de l'API
// (ecranX = (x − y) × L/2, ecranY = (x + y) × H/2), une grille rectangulaire est un losange deux fois plus LARGE que haut
// (relecture de conformité, écart 5). Il vérifie maintenant ce que demande le rapport : la carte, à l'écran, est plus haute que large
// (cases de 55 × 28 px, partie 3.23), environ 9 demi-colonnes sur 13 rangées, et 110 à 130 cases jouables.
test('Fourneau : en portrait à l\'écran (plus haut que large), 110 à 130 cases jouables, 3 jeux de départ de 6 cases sur le sol', () => {
  const e = faux(M.carte('fourneau').lignes);
  const k = R.interne.preparerCarte(M.carte('fourneau'));
  let n = 0, x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (let y = 0; y < k.hauteur; y++) for (let x = 0; x < k.largeur; x++) {
    const t = R.terrain(e, [x, y]);
    if (t === 'sol') n++;
    if (t === 'vide') continue;
    const ex = (x - y) * 55 / 2, ey = (x + y) * 28 / 2;
    x0 = Math.min(x0, ex - 27.5); x1 = Math.max(x1, ex + 27.5); y0 = Math.min(y0, ey - 14); y1 = Math.max(y1, ey + 14);
  }
  assert.ok(n >= 110 && n <= 130, String(n));
  assert.ok(y1 - y0 > 1.25 * (x1 - x0), 'à l\'écran : ' + (x1 - x0) + ' × ' + (y1 - y0) + ' px');
  assert.ok(Math.round((x1 - x0) / 27.5) - 1 === 9, 'demi-colonnes : ' + ((x1 - x0) / 27.5 - 1));
  assert.strictEqual(k.departs.length, 3);
  k.departs.forEach((j: Libre) => {
    assert.strictEqual(j.artisans.length, 6); assert.strictEqual(j.monstres.length, 6);
    j.artisans.concat(j.monstres).forEach((cs: Libre) => assert.strictEqual(R.terrain(e, cs), 'sol', cs));
  });
  assert.strictEqual(Object.keys(k.decors).length, 5);
});

// =====================================================================
// Mise en place et ordre de jeu
// =====================================================================
test('Mise en place : les monstres sont placés par le jeu, l\'artisan choisit une case dorée et peut en changer', () => {
  const e = R.creerCombat({ carte: M.carte(), graine: 3, artisans: [{ id: 'a', classe: 'levainqueur', niveau: 6 }], monstres: M.groupe('fourneau', 'mie-et-pate'), options: { depart: 0, commande: 'aucune' } });
  assert.strictEqual(e.phase, 'miseEnPlace');
  e.combattants.filter((c: Libre) => c.genre === 'monstre').forEach((m: Libre) => assert.ok(e.carte.departs[0].monstres.some((cs: Libre) => cs[0] === m.case[0] && cs[1] === m.case[1])));
  // (cases dorées du jeu 0 de la carte en portrait : [9, 7], [10, 8]… ; [0, 0] est du vide)
  assert.strictEqual(R.placer(e, 'a', [0, 0]).ok, false);
  assert.ok(R.placer(e, 'a', [9, 7]).ok);
  assert.ok(R.placer(e, 'a', [10, 8]).ok);
  assert.deepStrictEqual(C(e, 'a').case, [10, 8]);
  assert.strictEqual(R.deplacer(e, 'a', [10, 9]).raison, 'Le combat n\'a pas commencé');
  assert.ok(R.commencer(e).ok);
  assert.strictEqual(R.placer(e, 'a', [9, 7]).ok, false);
});
test('Mise en place : un artisan non placé reçoit une case dorée libre au début', () => {
  const e = R.creerCombat({ carte: M.carte(), graine: 3, artisans: [{ id: 'a', classe: 'levainqueur', niveau: 6 }], monstres: M.groupe('fourneau', 'grumeaux'), options: { depart: 1, commande: 'aucune' } });
  R.commencer(e);
  assert.ok(e.carte.departs[1].artisans.some((cs: Libre) => cs[0] === C(e, 'a').case[0] && cs[1] === C(e, 'a').case[1]));
});
test('Mise en place : un allié rejoint (cloche de service), 4 artisans au plus ; « Envoyez ! » lance le combat quand tous sont prêts', () => {
  const e = R.creerCombat({ carte: M.carte(), graine: 3, artisans: [{ id: 'a', classe: 'levainqueur', niveau: 6 }], monstres: M.groupe('fourneau', 'mie-et-pate'), options: { depart: 0, commande: 'aucune' } });
  assert.strictEqual(R.rejoindre(e, { id: 'a', classe: 'merlanceur', niveau: 3 }).evenements[0].id, 'a-2');
  R.rejoindre(e, { id: 'c', classe: 'traitreur' }); R.rejoindre(e, { id: 'd', classe: 'legumancien' });
  assert.strictEqual(R.rejoindre(e, { id: 'e', classe: 'pateladin' }).raison, 'Le service est complet (4 artisans au plus)');
  assert.ok(C(e, 'a-2').etats.some((x: Libre) => x.etat === 'maree-haute'));
  ['a', 'a-2', 'c'].forEach(id => { const r = R.pret(e, id); assert.ok(r.ok); assert.strictEqual(e.phase, 'miseEnPlace'); });
  const r = R.pret(e, 'd');
  assert.strictEqual(e.phase, 'combat');
  assert.ok(de(r.evenements, 'debut').length === 1);
  assert.strictEqual(R.rejoindre(e, { id: 'f', classe: 'pateladin' }).ok, false);
});
test('ordre de jeu : le camp à l\'Ouverture moyenne la plus haute commence, puis alternance', () => {
  const e = mk({
    artisans: [{ id: 'a1', case: [0, 0], equipement: { ouverture: 50 } }, { id: 'a2', case: [1, 0], equipement: { ouverture: 20 } }, { id: 'a3', case: [2, 0] }],
    monstres: [{ id: 'm1', case: [0, 9], ouverture: 140 }, { id: 'm2', case: [1, 9], ouverture: 90 }]
  });
  assert.deepStrictEqual(e.frise, ['a1', 'm1', 'a2', 'm2', 'a3']);
  assert.strictEqual(R.actif(e).id, 'a1');
});
test('ordre de jeu : à égalité, tirage au sort fixé par la graine', () => {
  const f = (g: Libre) => mk({ graine: g, artisans: [{ id: 'a', case: [0, 0] }], monstres: [{ id: 'm', case: [5, 5], ouverture: 100 }] }).frise.join();
  assert.strictEqual(f(11), f(11));
  const vus = new Set(); for (let g = 1; g < 30; g++) vus.add(f(g));
  assert.strictEqual(vus.size, 2);
});
test('ordre de jeu (3.22) : le Mie-tron (130) joue avant un artisan de niveau 6, le Grumeau après', () => {
  const e = R.creerCombat({ carte: M.carte(), graine: 5, artisans: [{ id: 'a', classe: 'levainqueur', niveau: 6 }], monstres: M.groupe('fourneau', 'mie-et-pate'), options: { commande: 'aucune' } });
  R.commencer(e);
  assert.deepStrictEqual(e.frise.map((id: Libre) => C(e, id).monstre || id), ['mie-tron', 'a', 'grumeau']);
});
test('ordre de jeu : un camp vide de suivants laisse l\'autre enchaîner', () => {
  const e = mk({ artisans: [{ id: 'a', case: [0, 0] }], monstres: [{ id: 'm1', case: [5, 5] }, { id: 'm2', case: [6, 5] }, { id: 'm3', case: [7, 5] }] });
  assert.deepStrictEqual(e.frise, ['a', 'm1', 'm2', 'm3']);
});
test('ordre de jeu : un combattant tombé est sauté', () => {
  const e = mk({ artisans: [{ id: 'a', case: [0, 0], sorts: [Sp({ effets: [D(500)] })] }], monstres: [{ id: 'm1', case: [5, 5] }, { id: 'm2', case: [6, 5] }] });
  L(e, 'a', 't', [5, 5]);
  assert.strictEqual(C(e, 'm1').vivant, false);
  const evs = passer(e);
  assert.strictEqual(R.actif(e).id, 'm2');
  assert.ok(!de(evs, 'tour').some(x => x.id === 'm1'));
});
test('ordre de jeu : la manche avance quand la frise est finie', () => {
  const e = mk({ artisans: [{ id: 'a', case: [0, 0] }], monstres: [{ id: 'm', case: [5, 5] }] });
  assert.strictEqual(e.manche, 1); passer(e); passer(e);
  assert.strictEqual(e.manche, 2); assert.strictEqual(R.actif(e).id, 'a');
});

// =====================================================================
// Le tour et le Minuteur
// =====================================================================
test('tour : CM et Pas rendus pleins au début du tour', () => {
  const e = mk({ artisans: [{ id: 'a', case: [0, 0], sorts: [Sp({ cm: 4, effets: [D(1)] })] }], monstres: [{ id: 'm', case: [5, 5] }] });
  L(e, 'a', 't', [5, 5]); assert.ok(R.deplacer(e, 'a', [0, 2]).ok);
  assert.strictEqual(C(e, 'a').cm, 2); assert.strictEqual(C(e, 'a').pas, 1);
  passer(e); passer(e);
  assert.strictEqual(C(e, 'a').cm, 6); assert.strictEqual(C(e, 'a').pas, 3);
});
test('Minuteur : 45 secondes exposées, actif par défaut', () => {
  const e = R.creerCombat({ carte: { lignes: grille(5, 5) }, artisans: [{ id: 'a', classe: 'levainqueur', case: [0, 0] }], monstres: [fiche({ id: 'm', case: [4, 4] })], options: { commande: 'aucune' } });
  const evs = R.commencer(e).evenements;
  assert.strictEqual(R.CONST.MINUTEUR_S, 45);
  assert.strictEqual(R.tempsDuTour(e), 45);
  assert.strictEqual(de(evs, 'tour')[0].minuteur, 45);
});
test('Minuteur : désactivable en solo', () => {
  const e = R.creerCombat({ carte: { lignes: grille(5, 5) }, artisans: [{ id: 'a', classe: 'levainqueur', case: [0, 0] }], monstres: [fiche({ id: 'm', case: [4, 4] })], options: { minuteur: false, commande: 'aucune' } });
  const evs = R.commencer(e).evenements;
  assert.strictEqual(R.tempsDuTour(e), 0); assert.strictEqual(de(evs, 'tour')[0].minuteur, null);
});
test('Minuteur : un artisan absent 3 tours d\'affilée quitte le service (il compte comme tombé)', () => {
  const e = mk({ artisans: [{ id: 'a', case: [0, 0] }, { id: 'b', case: [1, 0] }], monstres: [{ id: 'm', case: [9, 9] }] });
  for (let i = 0; i < 2; i++) { R.finDuTour(e, 'a', { absent: true }); jusqua(e, 'a'); }
  assert.ok(R.deplacer(e, 'a', [0, 1]).ok);
  R.finDuTour(e, 'a', { absent: true }); jusqua(e, 'a');
  assert.strictEqual(C(e, 'a').interne.absences, 1);
  R.finDuTour(e, 'a', { absent: true }); jusqua(e, 'a');
  const evs = R.finDuTour(e, 'a', { absent: true }).evenements;
  assert.deepStrictEqual(de(evs, 'quitte')[0], { type: 'quitte', id: 'a' });
  assert.strictEqual(C(e, 'a').vivant, false);
  assert.strictEqual(e.phase, 'combat');
  assert.strictEqual(R.actif(e).id, 'm');
});
test('tour : seul l\'actif agit, avec une raison claire', () => {
  const e = mk({ artisans: [{ id: 'a', case: [0, 0] }], monstres: [{ id: 'm', case: [5, 5] }] });
  assert.strictEqual(R.finDuTour(e, 'm').raison, 'Ce n\'est pas le tour de Cible');
  assert.strictEqual(R.deplacer(e, 'm', [5, 6]).ok, false);
  assert.strictEqual(R.finDuTour(e, 'zz').raison, 'Combattant inconnu');
});

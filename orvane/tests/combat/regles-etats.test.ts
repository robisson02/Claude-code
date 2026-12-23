// Essais de l'ancien moteur, rejoués sur le nouveau : états, objets au sol, Commis, rebonds
import assert from 'node:assert/strict';
import { beforeAll, test } from 'vitest';
import { C, D, ESSAI, L, M, O, R, Sp, V, avec, contenuEssai, de, eq, faux, fiche, geler, grille, jusqua, mk, passer, type Libre } from './ancien';

beforeAll(() => contenuEssai());

// =====================================================================
// États
// =====================================================================
test('états : reposer remet la durée au maximum sans cumul ; Ramolli monte à 2 couches au plus', () => {
  const s = Sp({ id: 'en', cm: 1, effets: [{ type: 'etat', etat: 'enracine', tours: 1 }, { type: 'etat', etat: 'ramolli', tours: 2, couches: 1 }] });
  const e = mk({ artisans: [{ id: 'a', case: [0, 0], sorts: [s] }], monstres: [{ id: 'm', case: [4, 0] }] });
  L(e, 'a', 'en', [4, 0]); L(e, 'a', 'en', [4, 0]); L(e, 'a', 'en', [4, 0]);
  const m = C(e, 'm');
  assert.strictEqual(m.etats.filter((x: Libre) => x.etat === 'enracine').length, 1);
  assert.strictEqual(m.etats.find((x: Libre) => x.etat === 'ramolli').couches, 2);
});
test('états : ils décomptent à la fin du tour du porteur', () => {
  const e = mk({ artisans: [{ id: 'a', case: [0, 0], sorts: [Sp({ id: 'f', cm: 1, effets: [{ type: 'etat', etat: 'fume', tours: 2 }] })] }], monstres: [{ id: 'm', case: [4, 0] }] });
  L(e, 'a', 'f', [4, 0]);
  passer(e);
  assert.strictEqual(C(e, 'm').etats[0].tours, 2);
  const evs = passer(e);
  assert.strictEqual(C(e, 'm').etats[0].tours, 1);
  assert.strictEqual(de(evs, 'etat').length, 0);
  passer(e);
  const evs2 = passer(e);
  assert.strictEqual(C(e, 'm').etats.length, 0);
  assert.deepStrictEqual(de(evs2, 'etat')[0], { type: 'etat', action: 'fini', cible: 'm', etat: 'fume', tours: 0, couches: 1, source: 'a' });
});
test('Brûlé : perd des Victuailles au début de son tour (Flambée du poseur)', () => {
  const e = mk({ artisans: [{ id: 'a', case: [0, 0], niveau: 3, affinites: { F: 10 }, sorts: [Sp({ id: 'b', cm: 1, effets: [{ type: 'etat', etat: 'brule', tours: 2, couches: 2, valeur: 5 }] })] }], monstres: [{ id: 'm', case: [4, 0] }] });
  L(e, 'a', 'b', [4, 0]);
  const evs = passer(e);
  const d = de(evs, 'degats')[0];
  assert.strictEqual(d.cible, 'm'); assert.strictEqual(d.valeur, 11); assert.strictEqual(d.etat, 'brule');
});
test('Affiné : compteur +1 par tour passé (5 au plus) et « si cibleAffinee »', () => {
  const s = Sp({ id: 'af', cm: 1, effets: [{ type: 'etat', etat: 'affine', tours: 10 }, D(10), { type: 'si', condition: 'cibleAffinee', n: 1, effets: [D(20)] }] });
  const e = mk({ artisans: [{ id: 'a', case: [0, 0], sorts: [s] }], monstres: [{ id: 'm', case: [4, 0] }] });
  assert.deepStrictEqual(de(L(e, 'a', 'af', [4, 0]), 'degats').map(x => x.valeur), [10]);
  passer(e);
  passer(e);
  assert.strictEqual(C(e, 'm').etats[0].couches, 1);
  assert.deepStrictEqual(de(L(e, 'a', 'af', [4, 0]), 'degats').map(x => x.valeur), [10, 20]);
  for (let i = 0; i < 12; i++) passer(e);
  assert.strictEqual(C(e, 'm').etats.find((x: Libre) => x.etat === 'affine').couches, 5);
});
test('Fève : celui qui fait tomber le porteur gagne 1 CM', () => {
  const e = mk({ artisans: [{ id: 'a', case: [0, 0], sorts: [Sp({ id: 'fe', cm: 1, effets: [{ type: 'etat', etat: 'feve', tours: 0 }] }), Sp({ id: 'k', cm: 2, effets: [D(500)] })] }], monstres: [{ id: 'm', case: [4, 0] }, { id: 'm2', case: [8, 8] }] });
  L(e, 'a', 'fe', [4, 0]);
  const evs = L(e, 'a', 'k', [4, 0]);
  assert.strictEqual(de(evs, 'gain-cm')[0].cause, 'feve');
  assert.strictEqual(C(e, 'a').cm, 4);
});
test('Marée : le Merlanceur commence en marée haute (+2 Rayon), puis alterne à chaque tour (+20 %)', () => {
  const e = mk({ artisans: [{ id: 'me', classe: 'merlanceur', case: [0, 0] }], monstres: [{ id: 'm', case: [4, 0] }] });
  const me = C(e, 'me');
  assert.ok(me.etats.some((x: Libre) => x.etat === 'maree-haute'));
  assert.strictEqual(R.interne.caracEff(me, 'rayon'), 2);
  passer(e); const evs = passer(e);
  assert.deepStrictEqual(de(evs, 'maree')[0], { type: 'maree', id: 'me', etat: 'maree-basse' });
  assert.strictEqual(R.interne.caracEff(me, 'rayon'), 0);
  assert.strictEqual(R.interne.calculerDegats(e, me, { element: 'E' }, { element: 'E' }, C(e, 'm'), 0, 10, true, 1), 12);
  passer(e); passer(e);
  assert.ok(me.etats.some((x: Libre) => x.etat === 'maree-haute'));
});
test('« si mareeHaute » et « si mareeBasse »', () => {
  const s = Sp({ id: 'ma', cm: 1, effets: [{ type: 'si', condition: 'mareeHaute', effets: [D(7)] }, { type: 'si', condition: 'mareeBasse', effets: [D(9)] }] });
  const e = mk({ artisans: [{ id: 'me', classe: 'merlanceur', case: [0, 0], sorts: [s] }], monstres: [{ id: 'm', case: [4, 0] }] });
  assert.deepStrictEqual(de(L(e, 'me', 'ma', [4, 0]), 'degats').map(x => x.valeur), [7]);
  passer(e); passer(e);
  assert.deepStrictEqual(de(L(e, 'me', 'ma', [4, 0]), 'degats').map(x => x.valeur), [10]);
});
test('Dérobé : invisible pour l\'ennemi (vue du camp, cible impossible), révélé quand il lance', () => {
  const e = mk({ artisans: [{ id: 'a', case: [0, 0], sorts: [Sp({ id: 'en', cible: 'ennemi', effets: [D(1)] })] }], monstres: [{ id: 'm', case: [4, 0], sorts: [Sp({ id: 'c', cible: 'ennemi', effets: [D(1)] })] }] });
  C(e, 'm').etats.push({ etat: 'derobe', tours: 3, couches: 1, source: 'm' });
  assert.strictEqual(R.lancer(e, 'a', 'en', [4, 0]).raison, 'Il faut viser un ennemi');
  assert.strictEqual(R.vuePour(e, 'artisans').combattants.find((c: Libre) => c.id === 'm').case, null);
  assert.deepStrictEqual(R.vuePour(e, 'monstres').combattants.find((c: Libre) => c.id === 'm').case, [4, 0]);
  passer(e);
  assert.deepStrictEqual(de(L(e, 'm', 'c', [0, 0]), 'revele')[0].case, [4, 0]);
});
test('états d\'un combattant tombé : ils s\'arrêtent (sauf la Fève)', () => {
  const s = Sp({ id: 'e2', cm: 1, effets: [{ type: 'etat', etat: 'ramolli', tours: 3 }, { type: 'etat', etat: 'feve', tours: 0 }] });
  const e = mk({ artisans: [{ id: 'a', case: [0, 0] }, { id: 'b', case: [1, 0], sorts: [s] }], monstres: [{ id: 'm', case: [4, 0], sorts: [Sp({ id: 'k', cible: 'ennemi', effets: [D(999)] })] }] });
  jusqua(e, 'b'); L(e, 'b', 'e2', [4, 0]);
  jusqua(e, 'm');
  const evs = L(e, 'm', 'k', [1, 0]);
  assert.ok(de(evs, 'tombe').some(x => x.id === 'b'));
  assert.deepStrictEqual(C(e, 'm').etats.map((x: Libre) => x.etat), ['feve']);
});

// =====================================================================
// Au sol : nappes, pièges, fournées, graines, Ustensiles
// =====================================================================
const nappe = (decl: Libre, extra = {}) => Sp(Object.assign({ id: 'na', cm: 1, cible: 'case', effets: [{ type: 'pose', quoi: 'nappe', tours: 2, declenche: decl, zone: { forme: 'rond', taille: 1, baisse: false }, touche: 'ennemis', effets: [D(10)] }] }, extra));
test('nappe « debut » : agit sur qui commence son tour dedans', () => {
  const e = mk({ artisans: [{ id: 'a', case: [0, 0], sorts: [nappe('debut')] }], monstres: [{ id: 'm', case: [5, 5] }] });
  const evp = L(e, 'a', 'na', [5, 4]);
  assert.strictEqual(de(evp, 'pose')[0].cases.length, 5);
  const evs = passer(e);
  assert.strictEqual(de(evs, 'declenchement')[0].quoi, 'nappe');
  assert.strictEqual(de(evs, 'degats')[0].valeur, 10);
});
test('nappe « entree » : une fois par tour et par combattant', () => {
  const e = mk({ artisans: [{ id: 'a', case: [0, 0], sorts: [nappe('entree', { effets: [{ type: 'pose', quoi: 'nappe', tours: 3, declenche: 'entree', zone: { forme: 'ligne', taille: 2 }, touche: 'ennemis', effets: [D(10)] }] })] }], monstres: [{ id: 'm', case: [5, 9] }] });
  L(e, 'a', 'na', [5, 6]);
  passer(e);
  const evs = R.deplacer(e, 'm', [5, 6]).evenements;
  assert.strictEqual(de(evs, 'degats').length, 1);
  assert.deepStrictEqual(C(e, 'm').case, [5, 6]);
  passer(e); passer(e);
  const evs2 = R.deplacer(e, 'm', [4, 6]).evenements;
  assert.strictEqual(de(evs2, 'degats').length, 0);
  const evs3 = R.deplacer(e, 'm', [5, 6]).evenements;
  assert.strictEqual(de(evs3, 'degats').length, 1);
});
test('nappe « fin » : agit sur qui finit son tour dedans', () => {
  const e = mk({ artisans: [{ id: 'a', case: [0, 0], sorts: [nappe('fin')] }], monstres: [{ id: 'm', case: [5, 5] }] });
  L(e, 'a', 'na', [5, 5]);
  passer(e);
  const evs = passer(e);
  assert.strictEqual(de(evs, 'degats')[0].cible, 'm');
});
test('nappe : disparaît après N tours de son poseur ; une nappe de soutien touche les alliés', () => {
  const s = Sp({ id: 'fu', element: 'N', cm: 1, effets: [{ type: 'pose', quoi: 'nappe', tours: 1, declenche: 'debut', zone: { forme: 'case' }, touche: 'allies', effets: [{ type: 'etat', etat: 'glissant', tours: 1 }] }] });
  const e = mk({ artisans: [{ id: 'a', case: [0, 0], sorts: [s] }, { id: 'b', case: [1, 0] }], monstres: [{ id: 'm', case: [5, 5] }] });
  L(e, 'a', 'fu', [1, 0]);
  assert.deepStrictEqual(e.frise, ['a', 'm', 'b']);
  passer(e);
  const evs = passer(e);
  assert.ok(de(evs, 'etat').some(x => x.cible === 'b' && x.etat === 'glissant'));
  const evs2 = passer(e);
  assert.strictEqual(de(evs2, 'disparait')[0].raison, 'fini');
  assert.strictEqual(e.sol.length, 0);
});
test('piège : caché à l\'ennemi, il arrête la marche, se déclenche et disparaît', () => {
  const ab = ESSAI.find(s => s.id === 'traitreur.amuse-bouche');
  const e = mk({ artisans: [{ id: 't', classe: 'traitreur', case: [0, 0], sorts: [ab] }], monstres: [{ id: 'm', case: [2, 4] }] });
  L(e, 't', ab.id, [2, 2]);
  assert.strictEqual(R.vuePour(e, 'monstres').sol.length, 0);
  assert.strictEqual(R.vuePour(e, 'artisans').sol.length, 1);
  passer(e);
  assert.ok(R.deplacementsPossibles(e, 'm').some(x => x.case[0] === 2 && x.case[1] === 1));
  const evs = R.deplacer(e, 'm', [2, 1]).evenements;
  assert.deepStrictEqual(C(e, 'm').case, [2, 2]);
  assert.strictEqual(de(evs, 'declenchement')[0].quoi, 'piege');
  const d = de(evs, 'degats')[0].valeur;
  assert.ok(d >= 12 && d <= 19, d);
  assert.strictEqual(e.sol.length, 0);
  assert.strictEqual(C(e, 'm').pas, 1);
});
test('piège : 3 au plus par poseur, jamais deux sur une case', () => {
  const s = Sp({ id: 'pi', cm: 1, cible: 'caseLibre', effets: [{ type: 'pose', quoi: 'piege', effets: [D(1)] }] });
  const e = mk({ artisans: [{ id: 't', case: [0, 0], sorts: [s] }], monstres: [{ id: 'm', case: [9, 9] }] });
  L(e, 't', 'pi', [2, 0]);
  assert.strictEqual(R.lancer(e, 't', 'pi', [2, 0]).raison, 'Il y a déjà un piège ici');
  L(e, 't', 'pi', [3, 0]); L(e, 't', 'pi', [4, 0]);
  assert.strictEqual(R.lancer(e, 't', 'pi', [5, 0]).raison, 'Déjà 3 pièges posés');
});
test('« si buffetComplet » : 3 pièges posés', () => {
  const s = Sp({ id: 'pi', cm: 1, cible: 'caseLibre', effets: [{ type: 'pose', quoi: 'piege', effets: [D(1)] }] });
  const b = Sp({ id: 'bu', cm: 1, cible: 'soi', touche: 'allies', element: 'N', effets: [{ type: 'si', condition: 'buffetComplet', effets: [{ type: 'gainCM', n: 1, qui: 'soi' }] }] });
  const e = mk({ artisans: [{ id: 't', case: [0, 0], sorts: [s, b] }], monstres: [{ id: 'm', case: [9, 9] }] });
  L(e, 't', 'pi', [2, 0]); L(e, 't', 'pi', [3, 0]);
  assert.strictEqual(de(L(e, 't', 'bu'), 'gain-cm').length, 0);
  L(e, 't', 'pi', [4, 0]);
  assert.strictEqual(de(L(e, 't', 'bu'), 'gain-cm').length, 1);
});
test('fournée : éclate au début du tour de son poseur après N tours, dans sa zone', () => {
  const s = Sp({ id: 'fo', cm: 1, cible: 'caseLibre', effets: [{ type: 'pose', quoi: 'fournee', tours: 2, zone: { forme: 'croix', taille: 1, baisse: false }, touche: 'ennemis', effets: [D(15)] }] });
  const e = mk({ artisans: [{ id: 'a', case: [0, 0], sorts: [s] }], monstres: [{ id: 'm', case: [5, 5] }] });
  L(e, 'a', 'fo', [5, 4]);
  passer(e);
  let evs = passer(e);
  assert.deepStrictEqual(de(evs, 'cuisson')[0].reste, 1);
  assert.strictEqual(de(evs, 'degats').length, 0);
  passer(e);
  evs = passer(e);
  assert.strictEqual(de(evs, 'declenchement')[0].quoi, 'fournee');
  assert.strictEqual(de(evs, 'degats')[0].valeur, 15);
  assert.strictEqual(e.sol.length, 0);
});
test('fournée qui occupe sa case (Four à pain) : bloque la marche et la vue ; cassée, elle n\'éclate pas', () => {
  const four = Object.assign({}, ESSAI.find(s => s.id === 'levainqueur.four-a-pain'), { niveau: 1 });
  const e = mk({ artisans: [{ id: 'a', case: [0, 5], sorts: [four] }], monstres: [{ id: 'm', case: [4, 5], sorts: [Sp({ id: 'k', cible: 'combattant', effets: [D(40, 'T')] })] }] });
  L(e, 'a', four.id, [2, 5]);
  const ent = e.combattants.find((c: Libre) => c.genre === 'ustensile');
  assert.ok(ent && ent.victuailles === 30);
  assert.strictEqual(R.ligneDeVue(e, [0, 5], [4, 5]), false);
  assert.ok(!e.frise.includes(ent.id));
  passer(e);
  assert.ok(!R.deplacementsPossibles(e, 'm').some(x => x.case[0] === 2 && x.case[1] === 5));
  const evs = L(e, 'm', 'k', [2, 5]);
  assert.ok(de(evs, 'disparait').some(x => x.raison === 'casse'));
  assert.strictEqual(e.sol.length, 0);
  passer(e); passer(e);
  const evs2 = passer(e);
  assert.strictEqual(de(evs2, 'declenchement').length, 0);
});
test('fournée « cuitTout » (extension) : toutes les fournées du poseur éclatent d\'un coup', () => {
  const f = Sp({ id: 'fo', cm: 1, cible: 'caseLibre', effets: [{ type: 'pose', quoi: 'fournee', tours: 5, zone: { forme: 'case' }, effets: [D(10)] }] });
  const tout = Sp({ id: 'gf', cm: 1, cible: 'soi', touche: 'ennemis', effets: [{ type: 'pose', quoi: 'fournee', cuitTout: true, tours: 0, zone: { forme: 'case' }, effets: [] }] });
  const e = mk({ artisans: [{ id: 'a', case: [0, 0], sorts: [f, tout] }], monstres: [{ id: 'm', case: [5, 5] }, { id: 'n', case: [6, 6] }] });
  L(e, 'a', 'fo', [5, 4]); L(e, 'a', 'fo', [6, 5]);
  C(e, 'm').case = [5, 4]; C(e, 'n').case = [6, 5];
  const evs = L(e, 'a', 'gf');
  assert.strictEqual(de(evs, 'declenchement').filter(x => x.quoi === 'fournee').length, 3);
  assert.strictEqual(de(evs, 'degats').length, 2);
});
test('graine : devient un Commis au début du prochain tour du poseur, si la case est libre ; sinon elle attend', () => {
  const g = Sp({ id: 'gr', element: 'N', cm: 1, cible: 'caseLibre', effets: [{ type: 'pose', quoi: 'graine', commis: { nom: 'Radis', victuailles: 20, cm: 3, pas: 3, sorts: [] } }] });
  const e = mk({ artisans: [{ id: 'a', case: [0, 0], sorts: [g] }], monstres: [{ id: 'm', case: [3, 3] }] });
  L(e, 'a', 'gr', [3, 2]);
  passer(e);
  R.deplacer(e, 'm', [3, 2]);
  let evs = passer(e);
  assert.strictEqual(de(evs, 'invoque').length, 0);
  passer(e);
  R.deplacer(e, 'm', [3, 4]);
  evs = passer(e);
  const inv = de(evs, 'invoque')[0];
  assert.ok(inv); assert.deepStrictEqual(inv.case, [3, 2]);
  assert.strictEqual(e.frise[1], inv.id);
});
test('Ustensile : occupe une case, bloque la marche et la vue, a des Victuailles, hors frise', () => {
  const u = Sp({ id: 'us', element: 'N', cm: 1, cible: 'caseLibre', effets: [{ type: 'pose', quoi: 'ustensile', victuailles: 25, tours: 0, effets: [] }] });
  const e = mk({ lignes: ['.....'], artisans: [{ id: 'a', case: [0, 0], sorts: [u] }], monstres: [{ id: 'm', case: [4, 0], sorts: [Sp({ id: 'k', cible: 'combattant', effets: [D(30, 'T')] })] }] });
  L(e, 'a', 'us', [2, 0]);
  const ent = e.combattants.find((c: Libre) => c.genre === 'ustensile');
  assert.strictEqual(ent.victuailles, 25);
  assert.strictEqual(R.ligneDeVue(e, [0, 0], [4, 0]), false);
  assert.strictEqual(e.frise.includes(ent.id), false);
  passer(e);
  assert.ok(!R.deplacementsPossibles(e, 'm').some(x => x.case[0] < 2));
  L(e, 'm', 'k', [2, 0]);
  assert.strictEqual(ent.vivant, false);
  assert.ok(R.deplacementsPossibles(e, 'm').some(x => x.case[0] === 1));
});
test('tomber : tout ce qu\'il a posé disparaît, ses Commis aussi', () => {
  const s = [nappe('debut'), Sp({ id: 'pi', cm: 1, cible: 'caseLibre', effets: [{ type: 'pose', quoi: 'piege', effets: [D(1)] }] }),
    Sp({ id: 'co', element: 'N', cm: 1, cible: 'caseLibre', effets: [{ type: 'invoque', commis: { nom: 'Mitron', victuailles: 20, cm: 3, pas: 3, sorts: [] } }] })];
  const e = mk({ artisans: [{ id: 'a', case: [0, 0] }, { id: 'b', case: [1, 0], sorts: s }], monstres: [{ id: 'm', case: [6, 5], sorts: [Sp({ id: 'k', cible: 'ennemi', effets: [D(9999)] })] }] });
  jusqua(e, 'b');
  L(e, 'b', 'na', [5, 5]); L(e, 'b', 'pi', [6, 6]); L(e, 'b', 'co', [1, 1]);
  assert.strictEqual(e.sol.length, 2);
  jusqua(e, 'm');
  const evs = L(e, 'm', 'k', [1, 0]);
  assert.strictEqual(e.sol.length, 0);
  assert.strictEqual(de(evs, 'tombe').length, 2);
  assert.ok(e.combattants.filter((c: Libre) => c.genre === 'commis').every((c: Libre) => !c.vivant));
});

// =====================================================================
// Les Commis
// =====================================================================
const commis = Sp({ id: 'co', element: 'N', cm: 2, cible: 'caseLibre', relance: 4, effets: [{ type: 'invoque', commis: { nom: 'Mitron', victuailles: 30, cm: 3, pas: 3, ouverture: 0, rideau: 3, fauxFuyant: 3,
  sorts: [{ id: 'mitron.frappe', nom: 'Frappe', element: 'T', cm: 3, rayon: { min: 1, max: 9 }, vue: false, cible: 'ennemi', parTour: 1, effets: [{ type: 'degats', element: 'T', min: 12, max: 12, maitre: [12, 12] }] }] } }] });
test('Commis : Victuailles × (1 + niveau / 120), joue juste après son artisan, par l\'IA', () => {
  const e = mk({ artisans: [{ id: 'a', niveau: 60, case: [0, 0], sorts: [commis] }], monstres: [{ id: 'm', case: [5, 5] }] });
  const evs = L(e, 'a', 'co', [1, 0]);
  const k = C(e, de(evs, 'invoque')[0].id);
  assert.strictEqual(k.victuailles, 45);
  assert.deepStrictEqual(e.frise, ['a', k.id, 'm']);
  assert.strictEqual(k.controle, 'ia');
  passer(e);
  assert.strictEqual(R.actif(e).id, k.id);
  // Décision 9 (rangs, « règle générique, pas de données par sort ») : le sort d'appel (niveau 1) est au rang 2 au niveau 60,
  // et les dégâts du Commis font partie de ce sort : 12 × 1,15 = 14, puis × (1 + 60 / 120) = 21 (avant la correction : 18, sans rang).
  assert.strictEqual(de(L(e, k.id, 'mitron.frappe', [5, 5]), 'degats')[0].valeur, 21);
});
test('Commis : pas plus que la caractéristique Commis (1 au départ)', () => {
  const s = Object.assign({}, commis, { relance: 0 });
  const e = mk({ artisans: [{ id: 'a', case: [0, 0], sorts: [s] }], monstres: [{ id: 'm', case: [5, 5] }] });
  L(e, 'a', 'co', [1, 0]);
  assert.strictEqual(R.lancer(e, 'a', 'co', [2, 0]).raison, 'Plus de place pour un Commis');
});
test('Commis : il disparaît quand son artisan tombe ; il ne compte pas pour la victoire', () => {
  const e = mk({ artisans: [{ id: 'a', case: [0, 0], sorts: [commis] }], monstres: [{ id: 'm', case: [5, 5], sorts: [Sp({ id: 'k', cible: 'ennemi', effets: [D(9999)] })] }] });
  L(e, 'a', 'co', [1, 0]);
  jusqua(e, 'm');
  const evs = L(e, 'm', 'k', [0, 0]);
  assert.strictEqual(de(evs, 'tombe').length, 2);
  assert.strictEqual(R.resultat(e).vainqueur, 'monstres');
});

// =====================================================================
// Rebond, renforce, si, bonus, gainCM
// =====================================================================
test('rebond : sur l\'ennemi le plus proche à « rayon » cases au plus, à « part » %', () => {
  const s = Sp({ id: 'rb', cible: 'ennemi', effets: [D(40), { type: 'rebond', fois: 2, rayon: 3, part: 50 }] });
  const e = mk({ artisans: [{ id: 'a', case: [0, 5], sorts: [s] }], monstres: [{ id: 'm1', case: [5, 5] }, { id: 'm2', case: [7, 5] }, { id: 'm3', case: [9, 5] }, { id: 'm4', case: [5, 9] }] });
  const evs = L(e, 'a', 'rb', [5, 5]);
  assert.deepStrictEqual(de(evs, 'degats').map(x => [x.cible, x.valeur, !!x.rebond]), [['m1', 40, false], ['m2', 20, true], ['m3', 20, true]]);
  assert.strictEqual(de(evs, 'rebond').length, 2);
});
test('renforce « element:F » +50 % pour 1 lancer ; « famille:fournee » pendant 2 tours', () => {
  const r = Sp({ id: 'rf', element: 'N', cm: 1, cible: 'soi', touche: 'allies', effets: [{ type: 'renforce', quoi: 'element:F', valeur: 50, tours: 3, fois: 1 }] });
  const f = Sp({ id: 'fl', cm: 1, effets: [D(20)] });
  const e = mk({ artisans: [{ id: 'a', case: [0, 0], sorts: [r, f] }], monstres: [{ id: 'm', case: [4, 0] }] });
  L(e, 'a', 'rf');
  assert.strictEqual(de(L(e, 'a', 'fl', [4, 0]), 'degats')[0].valeur, 30);
  assert.strictEqual(de(L(e, 'a', 'fl', [4, 0]), 'degats')[0].valeur, 20);
  const r2 = Sp({ id: 'rf2', element: 'N', cm: 1, cible: 'soi', touche: 'allies', effets: [{ type: 'renforce', quoi: 'famille:fournee', valeur: 100, tours: 2, fois: 0 }] });
  const fo = Sp({ id: 'fo', cm: 1, cible: 'caseLibre', effets: [{ type: 'pose', quoi: 'fournee', tours: 1, zone: { forme: 'case' }, effets: [D(10)] }] });
  const e2 = mk({ artisans: [{ id: 'a', case: [0, 0], sorts: [r2, fo] }], monstres: [{ id: 'm', case: [4, 1] }] });
  L(e2, 'a', 'rf2'); L(e2, 'a', 'fo', [4, 0]);
  C(e2, 'm').case = [4, 0];
  passer(e2);
  assert.strictEqual(de(passer(e2), 'degats')[0].valeur, 20);
});
test('« si cibleBlessee » (moins de 50 % des Victuailles)', () => {
  const s = Sp({ id: 'cb', cm: 1, effets: [D(10), { type: 'si', condition: 'cibleBlessee', effets: [D(30)] }] });
  const e = mk({ artisans: [{ id: 'a', case: [0, 0], sorts: [s] }], monstres: [{ id: 'm', case: [4, 0], victuailles: 100 }] });
  assert.deepStrictEqual(de(L(e, 'a', 'cb', [4, 0]), 'degats').map(x => x.valeur), [10]);
  C(e, 'm').victuailles = 55;
  assert.deepStrictEqual(de(L(e, 'a', 'cb', [4, 0]), 'degats').map(x => x.valeur), [10, 30]);
});
test('« si cibleTombe » : après les dégâts du sort ; gainCM sur soi', () => {
  const s = Sp({ id: 'ct', cm: 2, effets: [D(50), { type: 'si', condition: 'cibleTombe', effets: [{ type: 'gainCM', n: 2, qui: 'soi' }] }] });
  const e = mk({ artisans: [{ id: 'a', case: [0, 0], sorts: [s] }], monstres: [{ id: 'm', case: [4, 0], victuailles: 30 }, { id: 'n', case: [5, 0], victuailles: 300 }] });
  L(e, 'a', 'ct', [5, 0]);
  assert.strictEqual(C(e, 'a').cm, 4);
  L(e, 'a', 'ct', [4, 0]);
  assert.strictEqual(C(e, 'a').cm, 4);
});
test('« si auContact »', () => {
  const s = Sp({ id: 'ac', cm: 1, cible: 'ennemi', effets: [D(10), { type: 'si', condition: 'auContact', effets: [D(10)] }] });
  const e = mk({ artisans: [{ id: 'a', case: [0, 0], sorts: [s] }], monstres: [{ id: 'm', case: [1, 0] }, { id: 'n', case: [3, 0] }] });
  assert.strictEqual(de(L(e, 'a', 'ac', [1, 0]), 'degats').length, 2);
  assert.strictEqual(de(L(e, 'a', 'ac', [3, 0]), 'degats').length, 1);
});
test('bonus sur soi : Pas et CM tout de suite ; fini à la fin du tour pour une durée de 1', () => {
  const s = Sp({ id: 'bo', element: 'N', cm: 1, cible: 'soi', touche: 'allies', effets: [{ type: 'bonus', carac: 'pas', valeur: 2, tours: 1, qui: 'soi' }] });
  const e = mk({ artisans: [{ id: 'a', case: [0, 0], sorts: [s] }], monstres: [{ id: 'm', case: [9, 9] }] });
  L(e, 'a', 'bo');
  assert.strictEqual(C(e, 'a').pas, 5);
  passer(e); passer(e);
  assert.strictEqual(C(e, 'a').pas, 3);
});
test('bonus « allies » et gainCM « allies » : tous les alliés (le gain des autres vient à leur tour)', () => {
  const s = Sp({ id: 'ba', element: 'N', cm: 1, cible: 'soi', touche: 'allies', effets: [{ type: 'bonus', carac: 'levure', valeur: 20, tours: 2, qui: 'allies' }, { type: 'gainCM', n: 1, qui: 'allies' }] });
  const e = mk({ artisans: [{ id: 'a', case: [0, 0], sorts: [s] }, { id: 'b', case: [5, 0] }], monstres: [{ id: 'm', case: [9, 9] }] });
  L(e, 'a', 'ba');
  assert.strictEqual(R.interne.caracEff(C(e, 'b'), 'levure'), 20);
  assert.strictEqual(C(e, 'a').cm, 6);
  jusqua(e, 'b');
  assert.strictEqual(C(e, 'b').cm, 7);
});

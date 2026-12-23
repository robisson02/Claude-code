// Essais de l'ancien moteur, rejoués sur le nouveau : IA, état, aperçus, données, corrections
import assert from 'node:assert/strict';
import { beforeAll, test } from 'vitest';
import { C, D, ESSAI, L, M, O, R, Sp, V, avec, contenuEssai, de, eq, faux, fiche, geler, grille, jusqua, mk, passer, type Libre } from './ancien';

beforeAll(() => contenuEssai());

// =====================================================================
// IA
// =====================================================================
test('IA : fait tomber une cible quand un sort le peut', () => {
  const e = mk({ artisans: [{ id: 'a', case: [5, 5] }, { id: 'b', case: [5, 8] }], monstres: [Object.assign(M.fiche('grumeau'), { id: 'g', case: [7, 5] })] });
  C(e, 'a').victuailles = 5;
  jusqua(e, 'g');
  const r = R.iaJoue(e, 'g');
  assert.ok(r.ok);
  assert.ok(de(r.evenements, 'tombe').some(x => x.id === 'a'));
});
test('IA « colle » : finit son tour au contact de l\'artisan le plus fragile', () => {
  const g = Object.assign(M.fiche('grumeau'), { id: 'g', case: [5, 5], cm: 0 });
  const e = mk({ artisans: [{ id: 'fort', case: [5, 7] }, { id: 'faible', case: [8, 6] }], monstres: [g] });
  C(e, 'faible').victuailles = 30;
  jusqua(e, 'g');
  R.iaJoue(e, 'g');
  assert.strictEqual(R.distance(C(e, 'g').case, C(e, 'faible').case), 1);
});
test('IA « tire » : finit à 3 à 5 cases, hors du contact', () => {
  const e = mk({ artisans: [{ id: 'a', case: [5, 5] }], monstres: [Object.assign(M.fiche('mie-tron'), { id: 't', case: [5, 6], ouverture: 0 })] });
  jusqua(e, 't');
  const r = R.iaJoue(e, 't');
  const d = R.distance(C(e, 't').case, C(e, 'a').case);
  assert.ok(d >= 3 && d <= 5, String(d));
  assert.ok(de(r.evenements, 'lancer').length >= 1);
});
test('IA : joue tout son tour puis passe la main', () => {
  const e = mk({ artisans: [{ id: 'a', case: [5, 5] }], monstres: [Object.assign(M.fiche('grumeau'), { id: 'g', case: [5, 8] })] });
  jusqua(e, 'g');
  const r = R.iaJoue(e, 'g');
  assert.ok(de(r.evenements, 'fin-tour').some(x => x.id === 'g'));
  assert.strictEqual(R.actif(e).id, 'a');
  assert.ok(de(r.evenements, 'degats').length >= 1);
});
test('IA : refusée si ce n\'est pas le tour du combattant', () => {
  const e = mk({ artisans: [{ id: 'a', case: [5, 5] }], monstres: [{ id: 'g', case: [5, 8] }] });
  assert.strictEqual(R.iaJoue(e, 'g').ok, false);
});
test('IA : ne voit pas les pièges ennemis et marche dessus', () => {
  const ab = Object.assign({}, ESSAI.find(s => s.id === 'traitreur.amuse-bouche'));
  const e = mk({ lignes: ['...........'], artisans: [{ id: 't', classe: 'traitreur', case: [0, 0], sorts: [ab] }], monstres: [Object.assign(M.fiche('grumeau'), { id: 'g', case: [5, 0] })] });
  L(e, 't', ab.id, [3, 0]);
  jusqua(e, 'g');
  const r = R.iaJoue(e, 'g');
  assert.ok(de(r.evenements, 'declenchement').some(x => x.quoi === 'piege'));
});
test('IA : mange son Pain de route quand ses Victuailles sont basses et qu\'il n\'a rien à frapper', () => {
  const e = mk({ artisans: [{ id: 'a', case: [0, 0], controle: 'ia', niveau: 6 }], monstres: [{ id: 'g', case: [11, 11] }] });
  C(e, 'a').victuailles = 20;
  const r = R.iaJoue(e, 'a');
  assert.deepStrictEqual(de(r.evenements, 'objet').map(x => x.ref), ['pain-de-route']);
});

// =====================================================================
// Hasard déterministe, état JSON
// =====================================================================
function combatComplet(graine: Libre) {
  const sorts = ESSAI.filter(s => s.classe === 'levainqueur' && !s.declinaisonDe && s.niveau <= 6).concat([O.pour('levainqueur')]);
  const e = R.creerCombat({ carte: M.carte(), graine, artisans: [{ id: 'moi', classe: 'levainqueur', niveau: 6, affinites: { F: 15, T: 10 }, sorts, controle: 'ia' }], monstres: M.groupe('fourneau', 'le-chef') });
  R.iaPlace(e, 'moi');
  const evs = R.commencer(e).evenements;
  for (let i = 0; i < 400 && e.phase === 'combat'; i++) evs.push(...R.iaJoue(e, R.actif(e).id).evenements);
  return { e, evs };
}
test('hasard : même graine, même combat (événements et état identiques)', () => {
  const a = combatComplet(42), b = combatComplet(42);
  assert.strictEqual(JSON.stringify(a.evs), JSON.stringify(b.evs));
  assert.strictEqual(geler(a.e), geler(b.e));
  assert.strictEqual(a.e.phase, 'fin');
  const c = combatComplet(43);
  assert.notStrictEqual(JSON.stringify(c.evs), JSON.stringify(a.evs));
});
test('état JSON : on le sauve en plein combat et on reprend à l\'identique', () => {
  const sorts = ESSAI.filter(s => s.classe === 'levainqueur' && !s.declinaisonDe && s.niveau <= 6).concat([O.pour('levainqueur')]);
  const e = R.creerCombat({ carte: M.carte(), graine: 77, artisans: [{ id: 'moi', classe: 'levainqueur', niveau: 6, sorts }], monstres: M.groupe('fourneau', 'mie-et-pate') });
  R.commencer(e);
  for (let i = 0; i < 5; i++) R.iaJoue(e, R.actif(e).id);
  const copie = JSON.parse(JSON.stringify(e));
  assert.deepStrictEqual(copie, e);
  const suite = (x: Libre) => { const ev = []; for (let i = 0; i < 400 && x.phase === 'combat'; i++) ev.push(...R.iaJoue(x, R.actif(x).id).evenements); return JSON.stringify(ev); };
  assert.strictEqual(suite(copie), suite(e));
});

// =====================================================================
// Aperçus
// =====================================================================
test('apercuSort : « tombe » sûr, possible, ou non', () => {
  const mr = ESSAI.find(s => s.id === 'levainqueur.mie-raille');
  const e = mk({ artisans: [{ id: 'a', case: [0, 0], niveau: 7, affinites: { F: 30 }, sorts: [mr] }], monstres: ['g1', 'g2', 'g3'].map((id, i) => Object.assign(M.fiche('grumeau'), { id, case: [3 + i, 0] })) });
  C(e, 'g1').victuailles = 15; C(e, 'g2').victuailles = 20; C(e, 'g3').victuailles = 30;
  C(e, 'g2').case = [0, 3]; C(e, 'g3').case = [2, 2];
  assert.strictEqual(R.apercuSort(e, 'a', mr.id, [3, 0]).cibles[0].tombe, 'sur');
  assert.strictEqual(R.apercuSort(e, 'a', mr.id, [0, 3]).cibles[0].tombe, 'possible');
  assert.strictEqual(R.apercuSort(e, 'a', mr.id, [2, 2]).cibles[0].tombe, null);
});
test('apercuSort : zone, cibles, rien ne change dans l\'état (ni le hasard)', () => {
  const s = Sp({ zone: { forme: 'croix', taille: 1 }, effets: [{ type: 'degats', element: 'F', min: 10, max: 20, maitre: [25, 30] }, { type: 'pousse', cases: 1 }], maitre: 10 });
  const e = mk({ artisans: [{ id: 'a', case: [0, 5], sorts: [s] }], monstres: [{ id: 'm', case: [5, 5] }, { id: 'n', case: [6, 5] }] });
  const avant = geler(e);
  const ap = R.apercuSort(e, 'a', 't', [5, 5]);
  assert.strictEqual(geler(e), avant);
  assert.strictEqual(ap.zone.length, 5);
  assert.deepStrictEqual(ap.cibles.find((c: Libre) => c.id === 'm').degats, { min: 10, max: 20, maitreMin: 25, maitreMax: 30 });
  assert.deepStrictEqual(ap.cibles.find((c: Libre) => c.id === 'n').degats, { min: 8, max: 17, maitreMin: 21, maitreMax: 25 });
  assert.ok(ap.cibles.find((c: Libre) => c.id === 'n').effets.some((x: Libre) => x.type === 'pousse'));
});
test('apercuSort : la raison du refus (Rayon, vue, service, cible, relance)', () => {
  const s1 = Sp({ id: 's1', cm: 1, parTour: 1, parCible: 0, rayon: { min: 1, max: 4 }, vue: true, effets: [D(1)] });
  const s2 = Sp({ id: 's2', cm: 1, parCible: 1, effets: [D(1)] });
  const s3 = Sp({ id: 's3', cm: 1, relance: 2, effets: [D(1)] });
  const e = mk({ lignes: ['.......', '...#...', '.......'], artisans: [{ id: 'a', case: [1, 1], sorts: [s1, s2, s3] }], monstres: [{ id: 'm', case: [5, 1] }, { id: 'n', case: [1, 2] }] });
  assert.strictEqual(R.apercuSort(e, 'a', 's1', [6, 1]).raison, 'Hors du Rayon');
  assert.strictEqual(R.apercuSort(e, 'a', 's1', [5, 1]).raison, 'Pas de vue');
  L(e, 'a', 's1', [1, 2]);
  assert.strictEqual(R.apercuSort(e, 'a', 's1', [1, 2]).raison, 'Plus de service pour ce tour');
  L(e, 'a', 's2', [1, 2]);
  assert.strictEqual(R.apercuSort(e, 'a', 's2', [1, 2]).raison, 'Déjà servi à cette cible');
  L(e, 'a', 's3', [1, 2]);
  assert.strictEqual(R.apercuSort(e, 'a', 's3', [1, 2]).raison, 'Revient dans 2 tours');
});
test('casesVisables : pour chaque case du Rayon, visable ou cachée, et pourquoi', () => {
  const s = Sp({ id: 'v', cible: 'ennemi', rayon: { min: 1, max: 5 }, vue: true, effets: [D(1)] });
  const e = mk({ lignes: ['.......', '...#...', '.......'], artisans: [{ id: 'a', case: [1, 1], sorts: [s] }], monstres: [{ id: 'm', case: [5, 1] }, { id: 'n', case: [1, 2] }] });
  const v = R.casesVisables(e, 'a', 'v');
  const k = (x: Libre, y: Libre) => v.cases.find((c: Libre) => c.case[0] === x && c.case[1] === y);
  assert.deepStrictEqual(k(5, 1), { case: [5, 1], vue: false, visable: false, raison: 'Pas de vue' });
  assert.deepStrictEqual(k(1, 2), { case: [1, 2], vue: true, visable: true, raison: null });
  assert.deepStrictEqual(k(2, 0), { case: [2, 0], vue: true, visable: false, raison: 'Il faut viser un ennemi' });
  assert.ok(!v.cases.some((c: Libre) => c.case[0] === 3 && c.case[1] === 1));
  assert.strictEqual(v.disponible, true);
});
test('barre : chaque sort avec sa disponibilité, sa raison et son Rayon effectif', () => {
  const e = mk({ artisans: [{ id: 'a', case: [0, 0], equipement: { rayon: 1 }, sorts: [Sp({ id: 'b1', cm: 1, parTour: 1, rayon: { min: 1, max: 3, modifiable: true }, effets: [D(1)] })] }], monstres: [{ id: 'm', case: [2, 0] }] });
  L(e, 'a', 'b1', [2, 0]);
  const b = R.barre(e, 'a')[0];
  assert.deepStrictEqual([b.disponible, b.raison, b.rayon.max, b.lancesCeTour], [false, 'Plus de service pour ce tour', 4, 1]);
});

// =====================================================================
// Données : outils, monstres, sorts d'essai, vérificateur
// =====================================================================
const CLASSES: Libre[] = Object.values(O.OUTILS).map((o: Libre) => ({ id: o.classe, outil: o.outil }));
const ZG = faux(grille(21, 21));
test('outils : un Coup d\'outil par classe (emplacement 0, élément de l\'outil, jamais N), outil de donnees.js', () => {
  assert.strictEqual(CLASSES.length, 8);
  CLASSES.forEach((cl: Libre) => {
    const o = O.pour(cl.id);
    assert.strictEqual(o.emplacement, 0); assert.strictEqual(o.outil, cl.outil); assert.strictEqual(o.classe, cl.id);
    assert.notStrictEqual(o.element, 'N'); assert.ok(['F', 'E', 'T', 'S', 'C'].includes(o.element));
    assert.ok(o.cm >= 3 && o.cm <= 5); assert.ok(o.effets.some((b: Libre) => b.type === 'degats' && b.element === o.element));
    assert.deepStrictEqual(R.verifierSort(o), []);
  });
});
test('outils : les formes du point 15 (Rouleau en travers, Fouet en croix, Couperet gros maître, Couteau 2 par tour…)', () => {
  const n = (id: Libre) => R.casesZone(ZG, O.pour(id).zone, [10, 9], [10, 10]).length;
  assert.strictEqual(n('levainqueur'), 3);
  assert.strictEqual(O.pour('patissorcier').zone.forme, 'croix');
  assert.strictEqual(O.pour('bouchevalier').maitre, 25);
  assert.strictEqual(O.pour('traitreur').parTour, 2);
  assert.deepStrictEqual([O.pour('merlanceur').rayon.min, O.pour('merlanceur').rayon.max], [2, 5]);
  assert.strictEqual(n('legumancien'), 2); assert.strictEqual(n('pateladin'), 2);
  assert.ok(O.pour('fromagicien').effets.some((b: Libre) => b.type === 'pousse'));
  assert.deepStrictEqual([O.pour('fromagicien').rayon.min, O.pour('fromagicien').rayon.max], [1, 2]);
  CLASSES.forEach((cl: Libre) => { if (cl.id !== 'traitreur') assert.strictEqual(O.pour(cl.id).parTour, 1); });
});
test('Pain de route : 2 CM, 1 par tour, 3 par combat, 12 + 2 × niveau / 10', () => {
  const P = R.CONST.PAIN_DE_ROUTE;
  assert.deepStrictEqual([R.CONST.OBJETS.cm, R.CONST.OBJETS.parTour, P.parCombat, P.base, P.facteurNiveau, P.diviseurNiveau], [2, 1, 3, 12, 2, 10]);
});
test('monstres : Grumeau et Mie-tron conformes à la partie 3.22', () => {
  // Victuailles baissées de 35 % le 14 novembre (décision de l'utilisateur : des combats plus courts au début) : 52 → 34, 40 → 26
  const g = M.fiche('grumeau'), t = M.fiche('mie-tron');
  assert.deepStrictEqual([g.niveau, g.victuailles, g.cm, g.pas, g.ouverture, g.rideau, g.fauxFuyant, g.conservation.F, g.conservation.E, g.xp, g.ble, g.comportement], [2, 34, 4, 3, 80, 5, 0, -20, 30, 25, 4, 'colle']);
  assert.deepStrictEqual([t.niveau, t.victuailles, t.cm, t.pas, t.ouverture, t.rideau, t.fauxFuyant, t.conservation.T, t.conservation.S, t.xp, t.ble, t.comportement], [3, 26, 5, 3, 130, 0, 8, -20, 20, 35, 5, 'tire']);
  const cp = g.sorts[0], pc = g.sorts[1], mi = t.sorts[0], pf = t.sorts[1];
  assert.deepStrictEqual([cp.cm, cp.rayon.max, cp.effets[0].min, cp.effets[0].max, cp.effets[0].element, cp.parTour], [3, 1, 8, 11, 'T', 1]);
  assert.deepStrictEqual([pc.cm, pc.rayon.min, pc.rayon.max, pc.effets[0].etat, pc.effets[0].tours, pc.relance], [2, 1, 2, 'ramolli', 1, 2]);
  assert.deepStrictEqual([mi.cm, mi.rayon.min, mi.rayon.max, mi.vue, mi.effets[0].min, mi.effets[0].max, mi.effets[0].element, mi.parTour], [2, 2, 5, true, 6, 9, 'F', 2]);
  assert.deepStrictEqual([pf.cm, pf.rayon.min, pf.rayon.max, pf.effets[0].etat, pf.effets[0].tours, pf.relance], [3, 1, 3, 'fume', 1, 3]);
});
test('monstres : le Grumeau chef, plus gros, mène son groupe ; XP, Blé et objets pour tous', () => {
  const c = M.fiche('grumeau-chef'), g = M.fiche('grumeau');
  assert.ok(c.chef && c.taille > g.taille && c.victuailles > g.victuailles && c.xp > g.xp);
  Object.values(M.FICHES).forEach((f: Libre) => { assert.ok(f.xp > 0 && f.ble > 0 && f.objets.length > 0); f.sorts.forEach((s: Libre) => assert.deepStrictEqual(R.verifierSort(s), [])); });
  M.GROUPES.fourneau.forEach((gr: Libre) => assert.ok(gr.membres.length >= 1 && gr.membres.length <= 2));
  assert.strictEqual(M.groupe('fourneau', 'le-chef').reduce((n, f) => n + f.xp, 0), 95);
});
test('sorts d\'essai : conformes au contrat (vérificateur), dont les 3 exemples du rapport', () => {
  ESSAI.forEach(s => assert.deepStrictEqual(R.verifierSort(s), [], s.id));
  ['levainqueur.mie-raille', 'levainqueur.four-a-pain', 'bouchevalier.coup-de-jarret'].forEach(id => assert.ok(ESSAI.some(s => s.id === id)));
});
test('vérificateur : repère les fautes du contrat', () => {
  const p = R.verifierSort({ id: 'x.y', classe: 'levainqueur', nom: 'Faute', element: 'N', cm: 7, niveau: 10, rayon: { min: 1, max: 2 }, cible: 'ennemi', touche: 'tous', maitre: 30,
    effets: [{ type: 'degats', element: 'F', min: 1, max: 2 }, { type: 'soin', min: 1, max: 1 }, { type: 'etat', etat: 'sommeil' }, { type: 'vol' }] });
  ['7 CM avant le niveau 100', 'touche doit valoir', 'un sort N ne fait pas de dégâts', 'sans aucune limite', 'soin hors Pâtissorcier', 'état inconnu', 'brique inconnue', 'maitre hors de 0 à 25', 'autre élément']
    .forEach(m => assert.ok(p.some(x => x.includes(m)), m));
  assert.ok(R.verifierSort(Sp({ effets: [{ type: 'bond' }], maitre: 5 })).some(x => x.includes('maitre doit valoir 0')));
});
// =====================================================================
// Corrections après les deux relectures (tests adverses et conformité)
// =====================================================================
test('touche (décision 2) : un sort de soutien sans « touche » agit sur l\'allié ; un sort de dégâts touche toujours les ennemis', () => {
  const GL = Sp({ id: 'gl', element: 'N', cm: 1, cible: 'allie', parTour: 1, effets: [{ type: 'bouclier', valeur: 20, tours: 2 }, { type: 'etat', etat: 'nappe', tours: 2 }] });
  delete GL.touche;
  const DER = Sp({ id: 'der', element: 'C', cm: 1, cible: 'soi', effets: [{ type: 'etat', etat: 'derobe', tours: 1 }] });
  delete DER.touche;
  const MAL = Sp({ id: 'mal', touche: 'allies', parTour: 1, zone: { forme: 'rond', taille: 1 }, effets: [D(30)] });
  assert.strictEqual(R.normaliserSort(GL).touche, 'allies');
  assert.strictEqual(R.normaliserSort(MAL).touche, 'ennemis');
  assert.strictEqual(R.normaliserSort(Sp({ id: 'pc', touche: undefined, cible: 'ennemi', effets: [{ type: 'etat', etat: 'ramolli', tours: 1 }] })).touche, 'ennemis');
  const e = mk({ artisans: [{ id: 'a', classe: 'patissorcier', case: [5, 5], sorts: [GL, DER, MAL] }, { id: 'b', case: [5, 6] }], monstres: [{ id: 'm', case: [6, 5] }] });
  L(e, 'a', 'gl', [5, 6]);
  assert.strictEqual(C(e, 'b').boucliers.length, 1);
  L(e, 'a', 'der', [5, 5]);
  assert.ok(C(e, 'a').etats.some((x: Libre) => x.etat === 'derobe'));
  L(e, 'a', 'mal', [5, 5]);
  assert.deepStrictEqual([C(e, 'a').victuailles, C(e, 'b').victuailles, C(e, 'm').victuailles < 200], [95, 95, true]);
  // le vérificateur prévient : un sort de soutien écrit avec « ennemis » ne ferait rien
  assert.ok(R.verifierSort(Object.assign({}, GL, { touche: 'ennemis' })).some(x => /sort de soutien touche les alliés/.test(x)));
});
test('vuePour : rien ne trahit la case d\'un ennemi Dérobé ; la graine du hasard et le compteur ne partent pas au client', () => {
  const e = mk({ artisans: [{ id: 'a', case: [2, 2] }], monstres: [{ id: 'm', case: [6, 7] }] });
  passer(e); R.deplacer(e, 'm', [6, 8]);
  C(e, 'm').etats.push({ etat: 'derobe', tours: 2, couches: 1, source: 'm' });
  const v = R.vuePour(e, 'artisans'), m = v.combattants.find((c: Libre) => c.id === 'm');
  assert.deepStrictEqual([m.case, m.orientation, m.interne.derniereCaseDebut, m.interne.tour.caseDebut, m.interne.tour.pasMarches], [null, [1, 0], null, null, 0]);
  assert.ok(!('alea' in v) && !('compteur' in v));
  assert.deepStrictEqual(R.vuePour(e, 'monstres').combattants.find((c: Libre) => c.id === 'm').case, [6, 8]);
  assert.ok(R.apercuSort(v, 'm', 'x', [0, 0]).ok === false);   // une vue reste lisible par le moteur (refus propre, pas d'exception)
});
test('evenementsPour : sans le chemin d\'un Dérobé, sans les pièges de l\'autre camp ; son propre camp voit tout', () => {
  const DER = Sp({ id: 'der', element: 'C', cm: 1, cible: 'soi', touche: 'allies', effets: [{ type: 'etat', etat: 'derobe', tours: 2 }] });
  const PG = Sp({ id: 'pg', element: 'T', cible: 'caseLibre', parTour: 2, effets: [{ type: 'pose', quoi: 'piege', effets: [D(5, 'T')] }] });
  const e = mk({ artisans: [{ id: 'a', case: [0, 0], sorts: [DER, PG] }], monstres: [{ id: 'm', case: [9, 9] }] });
  const evs = L(e, 'a', 'der', [0, 0]).concat(L(e, 'a', 'pg', [3, 3])).concat(R.deplacer(e, 'a', [0, 2]).evenements);
  const pourM = R.evenementsPour(e, evs, 'monstres'), pourA = R.evenementsPour(e, evs, 'artisans');
  assert.strictEqual(de(pourM, 'deplacement').length, 0, 'chemin du Dérobé');
  assert.strictEqual(de(pourM, 'pose').length, 0, 'pose du piège');
  assert.ok(de(pourM, 'lancer').filter(x => x.sortId === 'pg').every(x => x.case === null && x.cache));
  assert.ok(de(pourM, 'etat').some(x => x.etat === 'derobe'), 'on voit qu\'il se dérobe (sans sa case)');
  assert.deepStrictEqual(pourA, evs);
  assert.ok(!JSON.stringify(pourM).includes('[3,3]') && !JSON.stringify(pourM).includes('[0,2]'));
});
test('renforce « famille:fournee » : un renfort d\'un lancer ou d\'un tour vaut aussi quand la fournée éclate plus tard', () => {
  const PF = ESSAI.find(s => s.id === 'levainqueur.petite-fournee');
  const coup = (rf: Libre) => {
    const sorts = [PF]; if (rf) sorts.push(Sp({ id: 'rf', element: 'N', cm: 1, cible: 'soi', touche: 'allies', parTour: 1, effets: [Object.assign({ type: 'renforce', quoi: 'famille:fournee', valeur: 100 }, rf)] }));
    const e = mk({ graine: 4, artisans: [{ id: 'a', case: [0, 0], sorts }], monstres: [{ id: 'm', case: [4, 0], victuailles: 500, pas: 0 }] });
    if (rf) L(e, 'a', 'rf');
    L(e, 'a', 'levainqueur.petite-fournee', [3, 0]); passer(e); passer(e);
    return 500 - C(e, 'm').victuailles;
  };
  const sans = coup(null);
  assert.ok(sans > 0);
  [{ fois: 1, tours: 3 }, { tours: 1 }, { tours: 2 }].forEach(rf => assert.ok(coup(rf) >= 2 * sans - 1, JSON.stringify(rf) + ' : ' + coup(rf) + ' contre ' + sans));
});
test('aperçu : une fournée qui éclate tout de suite (ou un piège atteint) ne tire jamais au hasard, et montre sa fourchette maître', () => {
  const F0 = Sp({ id: 'f0', cible: 'case', parTour: 2, effets: [{ type: 'pose', quoi: 'fournee', tours: 0, maitre: 15, zone: { forme: 'case' }, effets: [{ type: 'degats', element: 'F', min: 20, max: 30, maitre: [25, 38] }] }] });
  const vus = new Set();
  [3, 4, 5, 6].forEach(g => {
    const e = mk({ graine: g, artisans: [{ id: 'a', case: [0, 0], sorts: [F0] }], monstres: [{ id: 'm', case: [4, 0] }] });
    const avant = geler(e), ap = R.apercuSort(e, 'a', 'f0', [4, 0]);
    assert.strictEqual(geler(e), avant);
    vus.add(JSON.stringify(ap.cibles[0].degats));
    assert.strictEqual(ap.chanceMaitre, 15);
  });
  assert.deepStrictEqual([...vus], [JSON.stringify({ min: 20, max: 30, maitreMin: 25, maitreMax: 38 })]);
});
test('Brûlé (partie 3.16, « sans cumul, sauf mention ») : relancer remet la durée sans ajouter de couche ; la brique dit les couches', () => {
  const B1 = Sp({ id: 'b1', cm: 1, cible: 'ennemi', parTour: 3, effets: [{ type: 'etat', etat: 'brule', tours: 2, couches: 1 }] });
  const B2 = Sp({ id: 'b2', cm: 1, cible: 'ennemi', parTour: 3, effets: [{ type: 'etat', etat: 'brule', tours: 2, couches: 2 }] });
  const e = mk({ artisans: [{ id: 'a', case: [0, 0], sorts: [B1, B2] }], monstres: [{ id: 'm', case: [4, 0] }] });
  L(e, 'a', 'b1', [4, 0]); L(e, 'a', 'b1', [4, 0]);
  assert.strictEqual(C(e, 'm').etats.find((x: Libre) => x.etat === 'brule').couches, 1);
  L(e, 'a', 'b2', [4, 0]); L(e, 'a', 'b1', [4, 0]);
  assert.strictEqual(C(e, 'm').etats.find((x: Libre) => x.etat === 'brule').couches, 2);
});
test('abandon en groupe : celui qui abandonne quitte le service (il compte comme tombé, rien à l\'Addition), les autres continuent', () => {
  const e = mk({ artisans: [{ id: 'a', case: [0, 0] }, { id: 'b', case: [1, 0], sorts: [Sp({ cm: 1, parTour: 9, effets: [D(500)] })] }], monstres: [{ id: 'm', case: [5, 5], xp: 100, ble: 10 }] });
  assert.strictEqual(R.actif(e).id, 'a');
  const evs = R.abandonner(e, 'a').evenements;
  assert.ok(de(evs, 'quitte').length === 1 && de(evs, 'tombe').some(x => x.id === 'a'));
  assert.strictEqual(e.phase, 'combat');
  jusqua(e, 'b'); L(e, 'b', 't', [5, 5]);
  assert.strictEqual(e.resultat.vainqueur, 'artisans');
  assert.deepStrictEqual([e.resultat.addition.xp.a, e.resultat.addition.ble.a, e.resultat.addition.ble.b], [0, 0, 10]);
  assert.ok(e.resultat.addition.xp.b > 0);
  const s = mk({ artisans: [{ id: 'a', case: [0, 0] }, { id: 'b', case: [1, 0] }], monstres: [{ id: 'm', case: [9, 9] }] });
  R.abandonner(s, 'b'); R.abandonner(s, 'a');
  assert.deepStrictEqual([s.phase, s.resultat.vainqueur, s.resultat.abandon], ['fin', 'monstres', true]);
});
test('vérificateur (§3, §4, décision 9) : emplacement, niveau, id, chef-d\'œuvre, réglages des briques, Ouverture', () => {
  const base = ESSAI.find(s => s.id === 'levainqueur.mie-raille');
  const v = (o: Libre) => R.verifierSort(Object.assign(JSON.parse(JSON.stringify(base)), o));
  assert.ok(v({ emplacement: 23 }).some(x => /emplacement/.test(x)));
  assert.ok(v({ niveau: 12 }).some(x => /se débloque au niveau 1/.test(x)));
  assert.ok(v({ id: 'MAUVAIS ID' }).some(x => /id/.test(x)));
  assert.ok(v({ emplacement: 16, niveau: 200 }).some(x => /Chef-d'œuvre/.test(x)));
  assert.deepStrictEqual(v({ emplacement: 16, niveau: 200, nom: 'Chef-d\'œuvre de mie', id: 'levainqueur.chef-d-oeuvre-de-mie' }), []);
  assert.ok(v({ effets: [{ type: 'degats', element: 'F', min: 1, max: 2 }, { type: 'pousse' }, { type: 'retire', quoi: 'pas' }, { type: 'bouclier' }] }).filter(x => /sans « (cases|n|valeur) »/.test(x)).length === 3);
  assert.ok(v({ texte: undefined }).some(x => /champ manquant « texte »/.test(x)));
  assert.ok(R.verifierSort(Sp({ element: 'N', cible: 'soi', touche: 'allies', effets: [{ type: 'bonus', carac: 'ouverture', valeur: 20, tours: 2, qui: 'soi' }] })).some(x => /Ouverture sans effet/.test(x)));
  assert.deepStrictEqual(R.NIVEAUX_EMPLACEMENTS[9], [88, 96]);
});
test('vérificateur de classe (§4) : noms uniques, un sort de base par emplacement, couverture des éléments aux niveaux 34, 81 et 200', () => {
  const N = R.NIVEAUX_EMPLACEMENTS, els = ['F', 'E', 'T', 'S', 'C'];
  const grim = [];
  for (let i = 1; i <= 16; i++) {
    const el = els[(i - 1) % 5], nom = (i === 16 ? 'Chef-d\'œuvre ' : 'Sort ') + 'numero ' + i;
    grim.push({ id: 'levainqueur.' + nom.toLowerCase().replace(/œ/g, 'oe').replace(/[^a-z0-9]+/g, '-'), classe: 'levainqueur', emplacement: i, declinaisonDe: null, niveau: N[i][0], nom, element: el, cm: 3,
      rayon: { min: 1, max: 3, modifiable: false }, lancer: 'libre', vue: true, cible: 'ennemi', parTour: 2, parCible: 1, relance: 0, relanceInitiale: 0, plafondPose: 0, maitre: 5,
      zone: { forme: 'case', taille: 0, tailleMin: 0, baisse: true }, touche: 'ennemis', effets: [{ type: 'degats', element: el, min: 10, max: 12, maitre: [12, 15] }], texte: '', change: '' });
  }
  const r = R.verifierClasse(grim);
  assert.deepStrictEqual(r.couverture.levainqueur[34], { F: 1, E: 1, T: 1, S: 1, C: 1 });
  assert.ok(r.problemes.some((x: Libre) => /au niveau 81, 1 emplacement\(s\) en/.test(x)), 'seuil du niveau 81');
  assert.ok(r.problemes.some((x: Libre) => /au niveau 200/.test(x)), 'seuils du niveau 200');
  const double = grim.concat([Object.assign({}, grim[0], { id: 'traitreur.sort-numero-1', classe: 'traitreur' })]);
  assert.ok(R.verifierClasse(double).problemes.some((x: Libre) => /en double/.test(x)));
  assert.ok(R.verifierClasse(grim.slice(1)).problemes.some((x: Libre) => /emplacement 1 : 0 sort de base/.test(x)));
});
test('Commande (partie 3.21) : le bonus suit le nombre d\'artisans ; sans choix de l\'initiateur, la première proposée est prise', () => {
  const e = R.creerCombat({ carte: { lignes: grille(8, 8), departs: [{ artisans: [[0, 0], [1, 0], [2, 0], [3, 0]], monstres: [[7, 7], [6, 7]] }] }, graine: 3,
    artisans: [{ id: 'a', classe: 'levainqueur' }], monstres: [fiche({ id: 'm1' }), fiche({ id: 'm2' })], options: { commande: 'sans-sel' } });
  const solo = e.commande.bonus['sans-sel'];
  ['b', 'c', 'd'].forEach(id => R.rejoindre(e, { id, classe: 'merlanceur' }));
  assert.ok(e.commande.bonus['sans-sel'] < solo, solo + ' → ' + e.commande.bonus['sans-sel']);
  const f = R.creerCombat({ carte: { lignes: grille(8, 8) }, graine: 3, artisans: [{ id: 'a', classe: 'levainqueur', case: [0, 0] }], monstres: [fiche({ id: 'm', case: [7, 7] })], options: {} });
  R.commencer(f);
  assert.strictEqual(f.commande.choisie, f.commande.proposees[0]);
  const g = R.creerCombat({ carte: { lignes: grille(8, 8) }, graine: 3, artisans: [{ id: 'a', classe: 'levainqueur', case: [0, 0] }], monstres: [fiche({ id: 'm', case: [7, 7] })], options: {} });
  R.choisirCommande(g, null); R.commencer(g);
  assert.strictEqual(g.commande.choisie, null);
});
test('IA (partie 3.22, point 1) : une chute certaine passe avant un coup plus rentable', () => {
  const ZONE = Sp({ id: 'zone', cm: 6, cible: 'case', parTour: 1, rayon: { min: 0, max: 12, modifiable: false }, zone: { forme: 'rond', taille: 2, baisse: false }, effets: [D(30)] });
  const PIQUE = Sp({ id: 'pique', cm: 6, cible: 'ennemi', parTour: 1, effets: [D(6)] });
  const e = mk({ artisans: [{ id: 'a', case: [5, 5] }, { id: 'b', case: [5, 6] }, { id: 'c', case: [6, 5] }, { id: 'd', case: [11, 11] }],
    monstres: [{ id: 'm', case: [11, 0], pas: 0, ouverture: 500, sorts: [ZONE, PIQUE] }] });
  C(e, 'd').victuailles = 5;
  assert.strictEqual(R.actif(e).id, 'm');
  // sans la priorité stricte (bonusChuteSure = 0), l'IA préférait la zone sur les trois artisans groupés (90 dégâts) ;
  // avec elle, le seul lancer du tour fait tomber « d » (par la pique, ou par la zone posée sur lui)
  const evs = R.iaJoue(e, 'm').evenements;
  assert.strictEqual(de(evs, 'lancer').length, 1);
  assert.strictEqual(C(e, 'd').vivant, false);
  const sauve = R.CONST.IA.bonusChuteSure;
  try {
    R.CONST.IA.bonusChuteSure = 0;
    const e2 = mk({ artisans: [{ id: 'a', case: [5, 5] }, { id: 'b', case: [5, 6] }, { id: 'c', case: [6, 5] }, { id: 'd', case: [11, 11] }],
      monstres: [{ id: 'm', case: [11, 0], pas: 0, ouverture: 500, sorts: [ZONE, PIQUE] }] });
    C(e2, 'd').victuailles = 5;
    R.iaJoue(e2, 'm');
    assert.strictEqual(C(e2, 'd').vivant, true, 'le test doit distinguer les deux réglages');
  } finally { R.CONST.IA.bonusChuteSure = sauve; }
});
test('IA : la case de départ évite d\'être vue par les monstres (à l\'abri d\'un décor) ; « pire » prend l\'inverse', () => {
  const lignes = ['..........', '..........', '..........', '....#.....', '..........', '..........'];
  const tireur = Sp({ id: 'tir', cible: 'ennemi', parTour: 2, rayon: { min: 2, max: 5, modifiable: false }, vue: true, effets: [D(8)] });
  const cree = () => R.creerCombat({ carte: { lignes, departs: [{ artisans: [[4, 5], [8, 5]], monstres: [[4, 0]] }] }, graine: 2,
    artisans: [{ id: 'a', classe: 'levainqueur' }], monstres: [fiche({ id: 'm', comportement: 'tire', sorts: [tireur] })], options: { commande: 'aucune' } });
  let e = cree(); R.iaPlace(e, 'a'); assert.deepStrictEqual(C(e, 'a').case, [4, 5]);
  e = cree(); R.iaPlace(e, 'a', { pire: true }); assert.deepStrictEqual(C(e, 'a').case, [8, 5]);
});
test('outils : le Couperet garde un gros taux de coup de maître (25 %) avec la fourchette maître habituelle (environ + 25 %)', () => {
  const b = O.pour('bouchevalier').effets[0];
  assert.ok(b.maitre[0] >= Math.floor(b.min * 1.2) && b.maitre[1] <= Math.ceil(b.max * 1.3), JSON.stringify(b));
});

// ---------- Correctifs après les essais du prototype ----------
test('Minuteur en solo : trois tours passés ne font pas quitter le service (absent avec max: null)', () => {
  const e = mk({ artisans: [{ id: 'a', case: [0, 0] }], monstres: [{ id: 'm', case: [9, 9] }] });
  for (let i = 1; i <= 4; i++) {
    const evs = R.finDuTour(e, 'a', { absent: true }).evenements;
    assert.deepStrictEqual(de(evs, 'absent')[0], { type: 'absent', id: 'a', n: i, max: null });
    assert.strictEqual(de(evs, 'quitte').length, 0);
    jusqua(e, 'a');
  }
  assert.strictEqual(C(e, 'a').vivant, true);
  assert.strictEqual(e.phase, 'combat');
});
test('Minuteur en groupe : l\'événement absent donne le maximum (3)', () => {
  const e = mk({ artisans: [{ id: 'a', case: [0, 0] }, { id: 'b', case: [1, 0] }], monstres: [{ id: 'm', case: [9, 9] }] });
  jusqua(e, 'a');
  assert.strictEqual(de(R.finDuTour(e, 'a', { absent: true }).evenements, 'absent')[0].max, 3);
});
test('Addition d\'une défaite : la Commande tenue est sans objet (respectee null, pas appliquée)', () => {
  const e = mk({ artisans: [{ id: 'a', case: [0, 0] }], monstres: [{ id: 'm', case: [9, 9] }], options: { commande: 'une-seule-cuisson' } });
  assert.ok(R.abandonner(e, 'a').ok);
  const k = R.resultat(e).addition.commande;
  assert.strictEqual(k.respectee, null); assert.strictEqual(k.appliquee, false);
  assert.ok(/sans objet/i.test(k.raison), k.raison);
});
test('Commande ratée : la raison dit ce qui s\'est passé, la règle reste à part', () => {
  const s = Sp({ id: 'deux', cm: 1, effets: [D(1)] });
  const e = mk({ artisans: [{ id: 'a', case: [0, 0], sorts: [s] }], monstres: [{ id: 'm', case: [5, 5] }], options: { commande: 'une-seule-cuisson' } });
  jusqua(e, 'a');
  L(e, 'a', 'deux', [5, 5]);
  const ev = de(L(e, 'a', 'deux', [5, 5]), 'commande')[0];
  assert.ok(ev && ev.raison.indexOf('deux fois dans le même tour') > 0, JSON.stringify(ev));
  assert.strictEqual(ev.regle, R.COMMANDES['une-seule-cuisson'].regle);
});
test('apercuPain : refus et valeur vraiment rendue, sans toucher l\'état', () => {
  const e = mk({ artisans: [{ id: 'a', case: [0, 0] }], monstres: [{ id: 'm', case: [9, 9] }] });
  jusqua(e, 'a');
  const a = C(e, 'a');
  let p = R.apercuPain(e, 'a');
  assert.strictEqual(p.disponible, false); assert.strictEqual(p.raison, 'Victuailles déjà pleines');
  a.victuailles -= 5;
  const avant = geler(e);
  p = R.apercuPain(e, 'a');
  assert.strictEqual(p.disponible, true); assert.strictEqual(p.valeur, 5); assert.strictEqual(p.cm, 2);
  assert.strictEqual(geler(e), avant);
});
test('apercuSort d\'une fournée qui cuit : zone d\'éclatement et dégâts, aux positions actuelles', () => {
  const s = Sp({ id: 'fo', cm: 1, cible: 'caseLibre', effets: [{ type: 'pose', quoi: 'fournee', tours: 2, zone: { forme: 'croix', taille: 1, baisse: false }, touche: 'ennemis', effets: [D(15)] }] });
  const e = mk({ artisans: [{ id: 'a', case: [0, 0], sorts: [s] }], monstres: [{ id: 'm', case: [5, 5] }] });
  jusqua(e, 'a');
  const ap = R.apercuSort(e, 'a', 'fo', [5, 4]);
  assert.ok(ap.ok && ap.eclatement, JSON.stringify(ap));
  assert.strictEqual(ap.eclatement.zone.length, 5); assert.strictEqual(ap.eclatement.tours, 2);
  const m = ap.eclatement.cibles.find((k: Libre) => k.id === 'm');
  assert.ok(m && m.degats.min === 15 && m.degats.max === 15, JSON.stringify(ap.eclatement));
  assert.strictEqual(ap.cibles.filter((k: Libre) => k.degats).length, 0);
  assert.strictEqual(R.apercuSort(e, 'a', 'fo', [2, 3]).eclatement.cibles.length, 0);
});

test('une seule fournée par case : la 2e est refusée (aperçu compris), ailleurs elle passe ; une fournée qui éclate tout de suite n\'est pas gênée', () => {
  const s = Sp({ id: 'fo', cm: 1, cible: 'caseLibre', effets: [{ type: 'pose', quoi: 'fournee', tours: 2, zone: { forme: 'case' }, effets: [D(10)] }] });
  const tout = Sp({ id: 'gf', cm: 1, cible: 'case', rayon: { min: 0, max: 12, modifiable: false }, effets: [{ type: 'pose', quoi: 'fournee', tours: 0, zone: { forme: 'case' }, effets: [D(5)] }] });
  const e = mk({ artisans: [{ id: 'a', case: [0, 0], sorts: [s, tout] }], monstres: [{ id: 'm', case: [9, 9] }] });
  jusqua(e, 'a');
  L(e, 'a', 'fo', [3, 3]);
  const r = R.lancer(e, 'a', 'fo', [3, 3]);
  assert.strictEqual(r.ok, false); assert.strictEqual(r.raison, 'Il y a déjà une fournée ici');
  assert.strictEqual(R.apercuSort(e, 'a', 'fo', [3, 3]).raison, 'Il y a déjà une fournée ici');
  assert.ok(!R.casesVisables(e, 'a', 'fo').cases.some((c: Libre) => c.case[0] === 3 && c.case[1] === 3 && c.visable));
  L(e, 'a', 'fo', [3, 4]);
  assert.ok(R.lancer(e, 'a', 'gf', [3, 3]).ok);
});

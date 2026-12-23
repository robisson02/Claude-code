// Essais de l'ancien moteur, rejoués sur le nouveau : dégâts, zones, poussées, retraits
import assert from 'node:assert/strict';
import { beforeAll, test } from 'vitest';
import { C, D, ESSAI, L, M, O, R, Sp, V, avec, contenuEssai, de, eq, faux, fiche, geler, grille, jusqua, mk, passer, type Libre } from './ancien';

beforeAll(() => contenuEssai());

// =====================================================================
// Dégâts, soins, coup de maître
// =====================================================================
test('dégâts (exemple 3.11) : jet 12, Flambée 30, Grumeau −20 % → 18 ; Entame 2, maximum 52 → 50', () => {
  // l'exemple du rapport prend un Grumeau à 52 Victuailles (avant la baisse de 35 % du 14 novembre) : on le garde tel quel
  const e = mk({ artisans: [{ id: 'a', case: [0, 0], niveau: 7, affinites: { F: 30 }, sorts: [Sp({ effets: [D(12)] })] }], monstres: [Object.assign(M.fiche('grumeau'), { id: 'g', case: [3, 0], victuailles: 52 })] });
  const evs = L(e, 'a', 't', [3, 0]), d = de(evs, 'degats')[0];
  assert.strictEqual(d.valeur, 18); assert.strictEqual(d.entame, 2);
  assert.strictEqual(C(e, 'g').victuailles, 34);
  assert.strictEqual(d.max, 50);
});
test('dégâts : fourchette de Mie-raille sur ce Grumeau : 15 à 21 (maître 19 à 26)', () => {
  const mr = ESSAI.find(s => s.id === 'levainqueur.mie-raille');
  const e = mk({ artisans: [{ id: 'a', case: [0, 0], niveau: 7, affinites: { F: 30 }, sorts: [mr] }], monstres: [Object.assign(M.fiche('grumeau'), { id: 'g', case: [3, 0] })] });
  const ap = R.apercuSort(e, 'a', mr.id, [3, 0]);
  assert.ok(ap.ok, ap.raison);
  assert.deepStrictEqual(ap.cibles[0].degats, { min: 15, max: 21, maitreMin: 19, maitreMax: 26 });
  assert.strictEqual(ap.chanceMaitre, 11);
});
test('dégâts : Levure ajoutée à l\'affinité ; Neutre : la Levure seule', () => {
  const e = mk({ artisans: [{ id: 'a', case: [0, 0], niveau: 7, affinites: { F: 30 }, equipement: { levure: 20 } }], monstres: [{ id: 'm', case: [3, 0] }] });
  const a = C(e, 'a'), m = C(e, 'm');
  assert.strictEqual(R.interne.calculerDegats(e, a, { element: 'F' }, { element: 'F' }, m, 0, 10, true, 1), 15);
  assert.strictEqual(R.interne.calculerDegats(e, a, { element: 'N' }, { element: 'N' }, m, 0, 10, true, 1), 12);
});
test('Conservation : plafonnée à 40 % pour un artisan, libre pour un monstre (−50 à +100)', () => {
  const e = mk({ artisans: [{ id: 'a', case: [0, 0], equipement: { conservation: { F: 60 } } }], monstres: [{ id: 'm', case: [3, 0], conservation: { F: 80, E: -70 } }] });
  const a = C(e, 'a'), m = C(e, 'm');
  assert.strictEqual(R.interne.conservationEff(a, 'F'), 40);
  a.bonus.push({ carac: 'conservation', valeur: 30, tours: 1, source: 'a' });
  assert.strictEqual(R.interne.conservationEff(a, 'F'), 40);
  assert.strictEqual(R.interne.conservationEff(m, 'F'), 80);
  assert.strictEqual(R.interne.conservationEff(m, 'E'), -50);
  assert.strictEqual(R.interne.calculerDegats(e, a, { element: 'F' }, { element: 'F' }, m, 0, 100, true, 1), 20);
});
test('Attendri : −10 % de Conservation (1 couche), −15 % (2 couches)', () => {
  const e = mk({ artisans: [{ id: 'a', case: [0, 0] }], monstres: [{ id: 'm', case: [3, 0], conservation: { F: 20 } }] });
  const m = C(e, 'm');
  m.etats.push({ etat: 'attendri', tours: 2, couches: 1, source: 'a' });
  assert.strictEqual(R.interne.conservationEff(m, 'F'), 10);
  m.etats[0].couches = 2;
  assert.strictEqual(R.interne.conservationEff(m, 'F'), 5);
});
test('coup de maître : un sort à 0 % n\'en fait jamais ; à 100 % on prend la fourchette maître', () => {
  const s0 = Sp({ id: 's0', effets: [{ type: 'degats', element: 'F', min: 10, max: 10, maitre: [30, 30] }] });
  const s5 = Sp({ id: 's5', maitre: 5, effets: [{ type: 'degats', element: 'F', min: 10, max: 10, maitre: [30, 30] }] });
  const e = mk({ artisans: [{ id: 'a', case: [0, 0], equipement: { coupDeMaitre: 100 }, sorts: [s0, s5] }], monstres: [{ id: 'm', case: [3, 0] }] });
  let evs = L(e, 'a', 's0', [3, 0]);
  assert.strictEqual(de(evs, 'lancer')[0].maitre, false); assert.strictEqual(de(evs, 'degats')[0].valeur, 10);
  evs = L(e, 'a', 's5', [3, 0]);
  assert.strictEqual(de(evs, 'lancer')[0].maitre, true); assert.strictEqual(de(evs, 'degats')[0].valeur, 30); assert.strictEqual(de(evs, 'degats')[0].maitre, true);
});
test('coup de maître : fourchette maître par défaut 25 % plus haute', () => {
  const n = R.normaliserSort(Sp({ effets: [{ type: 'degats', element: 'F', min: 10, max: 14 }] }));
  assert.deepStrictEqual(n.effets[0].maitre, [13, 18]);
});
test('états qui changent les dégâts : Fumé −15 %, Marée basse +20 %, multipliés entre eux', () => {
  const e = mk({ artisans: [{ id: 'a', case: [0, 0] }], monstres: [{ id: 'm', case: [3, 0] }] });
  const a = C(e, 'a'), m = C(e, 'm'), f = () => R.interne.calculerDegats(e, a, { element: 'F' }, { element: 'F' }, m, 0, 100, true, 1);
  a.etats.push({ etat: 'fume', tours: 1, couches: 1, source: 'm' });
  assert.strictEqual(f(), 85);
  a.etats.push({ etat: 'maree-basse', tours: 0, couches: 1, source: 'a' });
  assert.strictEqual(f(), 102);
  a.etats.shift();
  assert.strictEqual(f(), 120);
});
test('boucliers : ils absorbent d\'abord, le Nappé tombe avec eux ; 3 couches au plus', () => {
  const gl = ESSAI.find(s => s.id === 'patissorcier.glacage');
  const e = mk({ artisans: [{ id: 'p', classe: 'patissorcier', case: [0, 0], sorts: [gl] }, { id: 'b', case: [1, 0] }],
    monstres: [{ id: 'm', case: [2, 0], sorts: [Sp({ id: 'coup', cible: 'ennemi', effets: [D(30, 'T')] })] }] });
  let evs = L(e, 'p', gl.id, [1, 0]);
  assert.strictEqual(de(evs, 'bouclier')[0].valeur, 20);
  assert.ok(C(e, 'b').etats.some((x: Libre) => x.etat === 'nappe'));
  jusqua(e, 'm');
  evs = L(e, 'm', 'coup', [1, 0]);
  const d = de(evs, 'degats')[0];
  assert.deepStrictEqual([d.valeur, d.absorbe, d.perdu], [30, 20, 10]);
  assert.ok(!C(e, 'b').etats.some((x: Libre) => x.etat === 'nappe'));
  const p = C(e, 'p');
  for (let i = 0; i < 4; i++) { p.relances = {}; p.interne.tour = { lances: {}, cibles: {}, pasMarches: 0, objets: 0, caseDebut: null }; p.cm = 6; }
  jusqua(e, 'p');
  for (let i = 0; i < 4; i++) { p.relances = {}; p.interne.tour.lances = {}; p.interne.tour.cibles = {}; p.cm = 6; L(e, 'p', gl.id, [1, 0]); }
  assert.strictEqual(C(e, 'b').boucliers.length, 3);
});
test('soin : jet × (100 + Levure) / 100 + Remontant, plafonné au maximum diminué de l\'Entame', () => {
  const soin = Sp({ id: 'soin', element: 'N', cible: 'allie', touche: 'allies', effets: [{ type: 'soin', min: 10, max: 10, maitre: [10, 10] }] });
  const e = mk({ artisans: [{ id: 'p', classe: 'patissorcier', case: [0, 0], equipement: { levure: 20, remontant: 3 }, sorts: [soin] }, { id: 'b', case: [1, 0] }], monstres: [{ id: 'm', case: [9, 9] }] });
  const b = C(e, 'b');
  b.victuailles = 50;
  let evs = L(e, 'p', 'soin', [1, 0]);
  assert.strictEqual(de(evs, 'soin')[0].valeur, 15);
  b.victuailles = b.victuaillesMax - 12; b.entame = 10;
  C(e, 'p').cm = 6;
  evs = L(e, 'p', 'soin', [1, 0]);
  assert.deepStrictEqual([de(evs, 'soin')[0].valeur, de(evs, 'soin')[0].brut], [2, 15]);
  assert.strictEqual(b.victuailles, b.victuaillesMax - 10);
});
test('Entame : 12,5 % des dégâts reçus ; brique entame (Tranchant) 25 % pendant 2 tours ; plafond 50 %', () => {
  const tr = Sp({ id: 'tr', cible: 'ennemi', effets: [{ type: 'entame', part: 25, tours: 2 }, D(40)] });
  const e = mk({ artisans: [{ id: 'a', case: [0, 0], sorts: [Sp({ id: 'n', effets: [D(40)] }), tr] }], monstres: [{ id: 'm', case: [3, 0] }] });
  C(e, 'a').cm = 20;
  assert.strictEqual(de(L(e, 'a', 'n', [3, 0]), 'degats')[0].entame, 5);
  assert.strictEqual(de(L(e, 'a', 'tr', [3, 0]), 'degats')[0].entame, 10);
  C(e, 'm').interne.entameSpeciale.part = 80;
  assert.strictEqual(de(L(e, 'a', 'n', [3, 0]), 'degats')[0].entame, 20);
  passer(e); passer(e); passer(e);
  assert.strictEqual(C(e, 'm').interne.entameSpeciale.tours, 1);
  passer(e);
  assert.strictEqual(C(e, 'm').interne.entameSpeciale, null);
});
test('Entame : les soins ne la rendent pas', () => {
  const soin = Sp({ id: 'soin', element: 'N', cible: 'soi', touche: 'allies', effets: [{ type: 'soin', min: 100, max: 100 }] });
  const e = mk({ artisans: [{ id: 'p', classe: 'patissorcier', case: [0, 0], sorts: [soin] }], monstres: [{ id: 'm', case: [9, 9] }] });
  const p = C(e, 'p'); p.victuailles = 15; p.entame = 16;
  L(e, 'p', 'soin');
  assert.strictEqual(p.victuailles, p.victuaillesMax - 16);
});

// =====================================================================
// Zones
// =====================================================================
const ZG = faux(grille(21, 21));
const nz = (forme: Libre, t: Libre, min?: Libre) => R.casesZone(ZG, { forme, taille: t, tailleMin: min || 0 }, [10, 4], [10, 10]).length;
([['croix', [5, 9, 13]], ['rond', [5, 13, 25]], ['anneau', [4, 8, 12]], ['ligne', [2, 3, 4]], ['travers', [3, 5, 7]],
 ['cone', [4, 9, 16]], ['demi-rond', [4, 9, 16]], ['carre', [9, 25, 49]]] as [string, number[]][]).forEach(([forme, n]) => {
  test('zone ' + forme + ' : ' + n.join(' / ') + ' cases (tailles 1 / 2 / 3)', () => {
    assert.deepStrictEqual([nz(forme, 1), nz(forme, 2), nz(forme, 3)], n);
  });
});
test('zone case : 1 case ; terrain : toutes les cases du sol', () => {
  assert.strictEqual(nz('case', 0), 1);
  assert.strictEqual(nz('terrain', 0), 441);
});
test('zones orientées : la ligne, le cône et le demi-rond partent vers l\'arrière (axe lanceur → cible)', () => {
  const l = R.casesZone(ZG, { forme: 'ligne', taille: 2 }, [10, 4], [10, 10]).map(z => z.case);
  assert.deepStrictEqual(l, [[10, 10], [10, 11], [10, 12]]);
  assert.ok(R.casesZone(ZG, { forme: 'demi-rond', taille: 3 }, [10, 4], [10, 10]).every(z => z.case[1] >= 10));
  assert.ok(R.casesZone(ZG, { forme: 'cone', taille: 3 }, [10, 4], [10, 10]).every(z => z.case[1] >= 10));
  assert.ok(R.casesZone(ZG, { forme: 'travers', taille: 2 }, [10, 4], [10, 10]).every(z => z.case[1] === 10));
});
test('zone : taille minimum (un rond de 2 sans son centre)', () => {
  assert.strictEqual(nz('rond', 2, 1), 12);
  assert.strictEqual(nz('croix', 2, 1), 8);
});
test('zone : le décor et le vide ne font pas partie de la zone', () => {
  assert.strictEqual(R.casesZone(faux(['.#.', '~..', '...']), { forme: 'rond', taille: 1 }, [2, 2], [1, 1]).length, 3);
});
test('zone : baisse de 15 % par case d\'éloignement, 3 fois au plus (55 %)', () => {
  const s = Sp({ zone: { forme: 'rond', taille: 4 }, effets: [D(100)] });
  const e = mk({ lignes: grille(14, 8), artisans: [{ id: 'a', case: [5, 0], sorts: [s] }],
    monstres: [0, 1, 2, 3, 4].map(i => ({ id: 'm' + i, case: [5 + i, 5] })) });
  const evs = de(L(e, 'a', 't', [5, 5]), 'degats');
  assert.deepStrictEqual([0, 1, 2, 3, 4].map(i => evs.find(x => x.cible === 'm' + i).valeur), [100, 85, 70, 55, 55]);
});
test('zone : « sans baisse »', () => {
  const s = Sp({ zone: { forme: 'rond', taille: 2, baisse: false }, effets: [D(100)] });
  const e = mk({ artisans: [{ id: 'a', case: [5, 0], sorts: [s] }], monstres: [{ id: 'm0', case: [5, 5] }, { id: 'm2', case: [7, 5] }] });
  assert.deepStrictEqual(de(L(e, 'a', 't', [5, 5]), 'degats').map(x => x.valeur), [100, 100]);
});
test('zone de dégâts : ne touche jamais les alliés ni le lanceur (décision 2)', () => {
  const s = Sp({ cible: 'soi', zone: { forme: 'rond', taille: 2 }, effets: [D(30)] });
  const e = mk({ artisans: [{ id: 'a', case: [5, 5], sorts: [s] }, { id: 'b', case: [6, 5] }], monstres: [{ id: 'm', case: [5, 6] }] });
  const evs = de(L(e, 'a', 't'), 'degats');
  assert.deepStrictEqual(evs.map(x => x.cible), ['m']);
  assert.strictEqual(C(e, 'a').victuailles, C(e, 'a').victuaillesMax);
});
test('zone de soutien : touche les alliés et le lanceur, pas les ennemis', () => {
  const s = Sp({ element: 'N', cible: 'soi', touche: 'allies', zone: { forme: 'rond', taille: 2, baisse: false }, effets: [{ type: 'soin', min: 10, max: 10 }] });
  const e = mk({ artisans: [{ id: 'a', classe: 'patissorcier', case: [5, 5], sorts: [s] }, { id: 'b', case: [6, 5] }], monstres: [{ id: 'm', case: [5, 6] }] });
  ['a', 'b', 'm'].forEach(id => { C(e, id).victuailles -= 20; });
  const evs = de(L(e, 'a', 't'), 'soin');
  assert.deepStrictEqual(evs.map(x => x.cible).sort(), ['a', 'b']);
});

// =====================================================================
// Poussée, attirance, Écrasement, bond, échange, dans-le-dos
// =====================================================================
const pousse = (n: Libre, extra = {}) => Sp(Object.assign({ id: 'p', cm: 1, cible: 'ennemi', rayon: { min: 1, max: 2 }, effets: [{ type: 'pousse', cases: n }] }, extra));
test('poussée : la cible s\'éloigne du lanceur, case par case', () => {
  const e = mk({ artisans: [{ id: 'a', case: [2, 5], sorts: [pousse(2)] }], monstres: [{ id: 'm', case: [3, 5] }] });
  const evs = L(e, 'a', 'p', [3, 5]);
  assert.deepStrictEqual(C(e, 'm').case, [5, 5]);
  assert.deepStrictEqual(de(evs, 'pousse')[0].chemin, [[3, 5], [4, 5], [5, 5]]);
  assert.strictEqual(de(evs, 'ecrasement').length, 0);
});
test('Écrasement (exemple 3.13) : Bouchevalier niveau 40, billot juste derrière, poussée de 2 → 44', () => {
  const e = mk({ lignes: ['..........', '....B.....', '..........'], artisans: [{ id: 'b', classe: 'bouchevalier', niveau: 40, case: [2, 1], sorts: [pousse(2)] }], monstres: [{ id: 'g', case: [3, 1] }] });
  const evs = L(e, 'b', 'p', [3, 1]);
  assert.strictEqual(de(evs, 'ecrasement')[0].valeur, 44);
  assert.strictEqual(de(evs, 'ecrasement')[0].cases, 2);
  const d = de(evs, 'degats')[0];
  assert.strictEqual(d.valeur, 44); assert.strictEqual(d.ecrasement, true); assert.strictEqual(d.element, 'N');
  assert.strictEqual(d.entame, 5);
  assert.deepStrictEqual(C(e, 'g').case, [3, 1]);
});
test('Écrasement : sans Conservation ; le combattant heurté en subit la moitié, rien au-delà', () => {
  const e = mk({ artisans: [{ id: 'b', niveau: 40, case: [2, 1], sorts: [pousse(2)] }], monstres: [{ id: 'g', case: [3, 1], conservation: { F: 50, T: 50 } }, { id: 'h', case: [5, 1] }, { id: 'k', case: [6, 1] }] });
  const evs = L(e, 'b', 'p', [3, 1]);
  assert.deepStrictEqual(C(e, 'g').case, [4, 1]);
  const d = de(evs, 'degats');
  assert.deepStrictEqual(d.map(x => [x.cible, x.valeur]), [['g', 22], ['h', 11]]);
});
test('Écrasement : un allié heurté ne prend rien (les dégâts ne touchent jamais les alliés)', () => {
  const e = mk({ artisans: [{ id: 'b', niveau: 40, case: [2, 1], sorts: [pousse(2)] }, { id: 'c', case: [4, 1] }], monstres: [{ id: 'g', case: [3, 1] }] });
  const evs = L(e, 'b', 'p', [3, 1]);
  assert.deepStrictEqual(de(evs, 'degats').map(x => x.cible), ['g']);
});
test('poussée : en diagonale à égalité parfaite, sinon sur l\'axe le plus long', () => {
  let e = mk({ artisans: [{ id: 'a', case: [2, 2], sorts: [pousse(1)] }], monstres: [{ id: 'm', case: [3, 3] }] });
  L(e, 'a', 'p', [3, 3]); assert.deepStrictEqual(C(e, 'm').case, [4, 4]);
  e = mk({ artisans: [{ id: 'a', case: [2, 2], sorts: [pousse(1, { rayon: { min: 1, max: 3 } })] }], monstres: [{ id: 'm', case: [4, 3] }] });
  L(e, 'a', 'p', [4, 3]); assert.deepStrictEqual(C(e, 'm').case, [5, 3]);
});
test('Planté : ni poussé, ni attiré, ni échangé', () => {
  const e = mk({ artisans: [{ id: 'a', case: [2, 5], sorts: [pousse(2), Sp({ id: 'at', cm: 1, cible: 'ennemi', effets: [{ type: 'attire', cases: 2 }] }), Sp({ id: 'ec', cm: 1, cible: 'ennemi', effets: [{ type: 'echange' }] })] }], monstres: [{ id: 'm', case: [3, 5] }] });
  C(e, 'm').etats.push({ etat: 'plante', tours: 2, couches: 1, source: 'm' });
  ['p', 'at', 'ec'].forEach(s => { const evs = L(e, 'a', s, [3, 5]); assert.strictEqual(de(evs, 'resiste').length, 1); });
  assert.deepStrictEqual(C(e, 'm').case, [3, 5]); assert.deepStrictEqual(C(e, 'a').case, [2, 5]);
});
test('attirance : la cible vient vers le lanceur et s\'arrête au contact', () => {
  const e = mk({ artisans: [{ id: 'a', case: [0, 5], sorts: [Sp({ id: 'at', cible: 'ennemi', effets: [{ type: 'attire', cases: 10 }] })] }], monstres: [{ id: 'm', case: [6, 5] }] });
  const evs = L(e, 'a', 'at', [6, 5]);
  assert.deepStrictEqual(C(e, 'm').case, [1, 5]); assert.strictEqual(de(evs, 'attire').length, 1);
});
test('ramène : attire un allié vers soi', () => {
  const e = mk({ artisans: [{ id: 'a', case: [2, 2], sorts: [Sp({ id: 'ra', element: 'N', cible: 'allie', touche: 'allies', effets: [{ type: 'ramene', cases: 2 }] })] }, { id: 'b', case: [6, 2] }], monstres: [{ id: 'm', case: [9, 9] }] });
  L(e, 'a', 'ra', [6, 2]);
  assert.deepStrictEqual(C(e, 'b').case, [4, 2]);
});
test('zone qui pousse : chaque cible s\'éloigne de la case visée, la plus éloignée d\'abord', () => {
  const s = Sp({ id: 'zp', zone: { forme: 'croix', taille: 1 }, effets: [{ type: 'pousse', cases: 1 }] });
  const e = mk({ artisans: [{ id: 'a', case: [0, 5], sorts: [s] }], monstres: [{ id: 'c', case: [5, 5] }, { id: 'd', case: [6, 5] }, { id: 'h', case: [5, 4] }] });
  L(e, 'a', 'zp', [5, 5]);
  assert.deepStrictEqual([C(e, 'c').case, C(e, 'd').case, C(e, 'h').case], [[6, 5], [7, 5], [5, 3]]);
});
test('un piège sur le chemin d\'une poussée l\'arrête et se déclenche (sans Écrasement)', () => {
  const piege = Sp({ id: 'pi', cm: 1, cible: 'caseLibre', effets: [{ type: 'pose', quoi: 'piege', effets: [D(10)] }] });
  const e = mk({ artisans: [{ id: 'a', case: [2, 5], sorts: [piege, pousse(3)] }], monstres: [{ id: 'm', case: [3, 5] }] });
  L(e, 'a', 'pi', [5, 5]);
  const evs = L(e, 'a', 'p', [3, 5]);
  assert.deepStrictEqual(C(e, 'm').case, [5, 5]);
  assert.strictEqual(de(evs, 'declenchement')[0].quoi, 'piege');
  assert.strictEqual(de(evs, 'degats')[0].valeur, 10);
  assert.strictEqual(de(evs, 'ecrasement').length, 0);
  assert.strictEqual(e.sol.length, 0);
});
test('bond : le lanceur va sur la case libre visée', () => {
  const bond = ESSAI.find(s => s.id === 'levainqueur.croute-que-croute');
  const e = mk({ artisans: [{ id: 'a', niveau: 7, case: [2, 2], sorts: [bond] }], monstres: [{ id: 'm', case: [9, 9] }] });
  const evs = L(e, 'a', bond.id, [4, 3]);
  assert.deepStrictEqual(C(e, 'a').case, [4, 3]);
  assert.deepStrictEqual(de(evs, 'bond')[0], { type: 'bond', id: 'a', de: [2, 2], vers: [4, 3] });
  assert.strictEqual(R.lancer(e, 'a', bond.id, [4, 4]).raison, 'Revient dans 2 tours');
});
test('échange : lanceur et cible échangent leurs cases', () => {
  const e = mk({ artisans: [{ id: 'a', case: [2, 2], sorts: [Sp({ id: 'ec', element: 'N', cible: 'combattant', effets: [{ type: 'echange' }] })] }], monstres: [{ id: 'm', case: [5, 2] }] });
  L(e, 'a', 'ec', [5, 2]);
  assert.deepStrictEqual([C(e, 'a').case, C(e, 'm').case], [[5, 2], [2, 2]]);
});
test('dans-le-dos : le lanceur passe derrière la cible, et « si dansLeDos » joue après', () => {
  const s = Sp({ id: 'dd', cible: 'ennemi', effets: [{ type: 'dans-le-dos' }, { type: 'si', condition: 'dansLeDos', effets: [D(50)] }] });
  const s2 = Sp({ id: 'nd', cible: 'ennemi', effets: [{ type: 'si', condition: 'dansLeDos', effets: [D(50)] }] });
  const e = mk({ artisans: [{ id: 'a', case: [5, 8], sorts: [s, s2] }], monstres: [{ id: 'm', case: [5, 5] }] });
  assert.deepStrictEqual(C(e, 'm').orientation, [0, 1]);
  assert.strictEqual(de(L(e, 'a', 'nd', [5, 5]), 'degats').length, 0);
  const evs = L(e, 'a', 'dd', [5, 5]);
  assert.deepStrictEqual(C(e, 'a').case, [5, 4]);
  assert.strictEqual(de(evs, 'degats')[0].valeur, 50);
  assert.ok(R.interne.dansLeDos([4, 4], C(e, 'm')));
  assert.ok(!R.interne.dansLeDos([4, 5], C(e, 'm')));
});

// =====================================================================
// Retraits de CM et de Pas
// =====================================================================
test('retraits : garantis, appliqués au prochain tour de la cible, plafonnés à 2 CM et 2 Pas', () => {
  const e = mk({ artisans: [{ id: 'a', case: [0, 0], sorts: [Sp({ id: 'rp', cm: 1, effets: [{ type: 'retire', quoi: 'pas', n: 3 }] }), Sp({ id: 'rc', cm: 1, effets: [{ type: 'retire', quoi: 'cm', n: 1 }] })] }], monstres: [{ id: 'm', case: [4, 0] }] });
  let evs = L(e, 'a', 'rp', [4, 0]);
  assert.deepStrictEqual(de(evs, 'retrait')[0], { type: 'retrait', cible: 'm', quoi: 'pas', n: 2, demande: 3, plafond: true });
  L(e, 'a', 'rc', [4, 0]); L(e, 'a', 'rc', [4, 0]); L(e, 'a', 'rc', [4, 0]);
  evs = passer(e);
  assert.deepStrictEqual([C(e, 'm').cm, C(e, 'm').pas], [4, 1]);
  assert.deepStrictEqual(de(evs, 'tour')[0].retraits, { cm: 2, pas: 2 });
  passer(e);
  L(e, 'a', 'rp', [4, 0]);
  passer(e);
  assert.strictEqual(C(e, 'm').pas, 1);
});
test('retraits : pendant son propre tour, ils s\'appliquent tout de suite', () => {
  const e = mk({ artisans: [{ id: 'a', case: [0, 0], sorts: [Sp({ id: 'rs', element: 'N', cm: 1, cible: 'soi', touche: 'allies', effets: [{ type: 'retire', quoi: 'pas', n: 1 }] })] }], monstres: [{ id: 'm', case: [4, 0] }] });
  L(e, 'a', 'rs');
  assert.strictEqual(C(e, 'a').pas, 2);
});
test('retraits : l\'état Ramolli compte dans le plafond', () => {
  const s = Sp({ id: 'ram', cm: 1, effets: [{ type: 'etat', etat: 'ramolli', tours: 1, couches: 2 }] });
  const r = Sp({ id: 'rp', cm: 1, effets: [{ type: 'retire', quoi: 'pas', n: 1 }] });
  const e = mk({ artisans: [{ id: 'a', case: [0, 0], sorts: [s, r] }], monstres: [{ id: 'm', case: [4, 0] }] });
  L(e, 'a', 'rp', [4, 0]); L(e, 'a', 'ram', [4, 0]);
  passer(e);
  assert.strictEqual(C(e, 'm').pas, 1);
});

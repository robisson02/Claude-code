// Essais de l'ancien moteur, rejoués sur le nouveau : déplacement, vue, Rayon, limites
import assert from 'node:assert/strict';
import { beforeAll, test } from 'vitest';
import { C, D, ESSAI, L, M, O, R, Sp, V, avec, contenuEssai, de, eq, faux, fiche, geler, grille, jusqua, mk, passer, type Libre } from './ancien';

beforeAll(() => contenuEssai());

// =====================================================================
// Déplacement
// =====================================================================
test('marche : 4 directions, 1 Pas par case, coût = distance', () => {
  const e = mk({ artisans: [{ id: 'a', case: [0, 0] }], monstres: [{ id: 'm', case: [11, 11] }] });
  const d = R.deplacementsPossibles(e, 'a');
  assert.strictEqual(d.length, 9);
  d.forEach(x => assert.strictEqual(x.cout, x.case[0] + x.case[1]));
  const r = R.deplacer(e, 'a', [1, 2]);
  assert.ok(r.ok); assert.strictEqual(de(r.evenements, 'deplacement')[0].chemin.length, 4);
  assert.strictEqual(C(e, 'a').pas, 0);
  for (let i = 1; i < d[0].chemin.length; i++) assert.strictEqual(R.distance(d[0].chemin[i - 1], d[0].chemin[i]), 1);
});
test('marche : ni décor, ni vide, ni combattant (allié compris) ne se traversent', () => {
  const e = mk({ lignes: ['.#....', '~.....', '......'], artisans: [{ id: 'a', case: [0, 0] }, { id: 'c', case: [0, 2] }, { id: 'b', case: [1, 2] }], monstres: [{ id: 'm', case: [5, 2] }] });
  assert.strictEqual(R.deplacementsPossibles(e, 'a').length, 0);
  assert.strictEqual(R.deplacementsPossibles(e, 'c').length, 0);
  assert.strictEqual(R.deplacer(e, 'a', [2, 0]).raison, 'Case hors d\'atteinte');
  assert.strictEqual(R.deplacer(e, 'a', [1, 0]).raison, 'On ne marche pas là');
  assert.strictEqual(R.deplacer(e, 'a', [0, 1]).raison, 'On ne marche pas là');
});
test('marche : plus de Pas, refus', () => {
  const e = mk({ artisans: [{ id: 'a', case: [0, 0] }], monstres: [{ id: 'm', case: [11, 11] }] });
  assert.ok(R.deplacer(e, 'a', [0, 3]).ok);
  assert.strictEqual(R.deplacer(e, 'a', [0, 4]).raison, 'Plus de Pas');
});
test('Enraciné : ne peut plus marcher, mais peut encore lancer', () => {
  const e = mk({ artisans: [{ id: 'a', case: [0, 0], sorts: [Sp({ id: 'r', cible: 'soi', touche: 'allies', effets: [{ type: 'etat', etat: 'enracine', tours: 1 }] }), Sp({ effets: [D(5)] })] }], monstres: [{ id: 'm', case: [5, 5] }] });
  L(e, 'a', 'r');
  assert.strictEqual(R.deplacer(e, 'a', [0, 1]).raison, 'Enraciné : impossible de marcher ce tour');
  assert.deepStrictEqual(R.deplacementsPossibles(e, 'a'), []);
  L(e, 'a', 't', [5, 5]);
});
// Le tableau du Rideau (partie 3.7)
test('Rideau : Faux-fuyant 5 contre 1 Grumeau (Rideau 5) → 4 CM et 2 Pas, puis 1 Pas après la sortie', () => {
  const e = mk({ artisans: [{ id: 'a', case: [2, 2] }], monstres: [{ id: 'g', case: [3, 2], rideau: 5 }] });
  const ap = R.apercuDeplacement(e, 'a', [1, 2]);
  assert.ok(ap.ok);
  assert.deepStrictEqual([ap.cmRestants, ap.pasRestants], [4, 1]);
  assert.deepStrictEqual(ap.perte, { cm: 2, pas: 1 });
  const r = R.deplacer(e, 'a', [1, 2]);
  assert.deepStrictEqual(de(r.evenements, 'rideau')[0], { type: 'rideau', id: 'a', case: [2, 2], cmPerdus: 2, pasPerdus: 1 });
  assert.deepStrictEqual([C(e, 'a').cm, C(e, 'a').pas], [4, 1]);
});
test('Rideau : 2 Grumeaux → 44 %, 3 CM et 1 Pas, 0 après la sortie', () => {
  const e = mk({ artisans: [{ id: 'a', case: [2, 2] }], monstres: [{ id: 'g1', case: [3, 2] }, { id: 'g2', case: [2, 3] }] });
  const ap = R.apercuDeplacement(e, 'a', [1, 2]);
  assert.deepStrictEqual([ap.cmRestants, ap.pasRestants], [3, 0]);
  assert.ok(Math.abs(ap.rideau[0].part - 100 / 225) < 1e-9);
});
test('Rideau : Faux-fuyant 10 contre Rideau 5 → rien perdu', () => {
  const e = mk({ artisans: [{ id: 'a', case: [2, 2], equipement: { fauxFuyant: 5 } }], monstres: [{ id: 'g', case: [3, 2] }] });
  const ap = R.apercuDeplacement(e, 'a', [1, 2]);
  assert.deepStrictEqual(ap.perte, { cm: 0, pas: 0 }); assert.strictEqual(ap.pasRestants, 2);
});
test('Rideau : Bouchevalier ennemi (Rideau 20) → 22 %, 1 CM et 1 Pas (par arrondi, sans minimum)', () => {
  const e = mk({ artisans: [{ id: 'a', case: [2, 2] }], monstres: [{ id: 'b', case: [3, 2], rideau: 20 }] });
  const ap = R.apercuDeplacement(e, 'a', [1, 2]);
  assert.deepStrictEqual(ap.rideau[0], { case: [2, 2], cm: 5, pas: 2, part: 10 / 45 });
  assert.deepStrictEqual([ap.cmRestants, ap.pasRestants], [1, 0]);
  assert.deepStrictEqual(R.apercuRideau(e, 'a'), { auContact: true, ennemis: ['b'], part: 10 / 45, pasApres: 1, cmApres: 1, perte: { cm: 5, pas: 2 }, pris: false });
});
test('Rideau (décision 1 mise à jour) : pas de minimum ; à 0 Pas on est « Pris dans le Rideau », et l\'aperçu le montre', () => {
  const e = mk({ artisans: [{ id: 'a', case: [2, 2] }], monstres: [{ id: 'b1', case: [3, 2], rideau: 20 }, { id: 'b2', case: [2, 3], rideau: 5 }] });
  const ap = R.apercuRideau(e, 'a');
  assert.strictEqual(ap.auContact, true); assert.deepStrictEqual(ap.ennemis.sort(), ['b1', 'b2']);
  assert.strictEqual(ap.pasApres, 0);
  assert.strictEqual(ap.pris, true);
  assert.deepStrictEqual(R.deplacementsPossibles(e, 'a'), []);
  assert.strictEqual(R.apercuDeplacement(e, 'a', [1, 2]).raison, 'Pris dans le Rideau');
  const avant = geler(e);
  assert.strictEqual(R.deplacer(e, 'a', [1, 2]).raison, 'Pris dans le Rideau');
  assert.strictEqual(geler(e), avant);
  assert.ok(R.lancer(e, 'a', 'x', [3, 2]).ok === false);
});
test('Rideau : avec 2 Pas contre un Rideau de 20, arrondi(2 × 22 %) = 0, on reste pris ; avec 3 Pas, on sort avec 1', () => {
  const e = mk({ artisans: [{ id: 'a', case: [2, 2] }], monstres: [{ id: 'b', case: [3, 2], rideau: 20 }] });
  assert.strictEqual(R.apercuRideau(e, 'a').pasApres, 1);
  C(e, 'a').pas = 2;
  assert.strictEqual(R.apercuRideau(e, 'a').pris, true);
  assert.strictEqual(R.deplacer(e, 'a', [1, 2]).raison, 'Pris dans le Rideau');
});
test('Rideau : une perte en chemin qui rend la case trop lointaine est dite « (Rideau) »', () => {
  const e = mk({ artisans: [{ id: 'a', case: [2, 2] }], monstres: [{ id: 'g', case: [3, 2] }] });
  assert.strictEqual(R.apercuDeplacement(e, 'a', [0, 1]).raison, 'Case hors d\'atteinte (Rideau)');
  assert.strictEqual(R.apercuDeplacement(e, 'a', [9, 9]).raison, 'Case hors d\'atteinte');
});
test('Rideau : Glissant fait partir sans perte', () => {
  const e = mk({ artisans: [{ id: 'a', case: [2, 2], sorts: [Sp({ id: 'gl', cm: 1, cible: 'soi', touche: 'allies', effets: [{ type: 'etat', etat: 'glissant', tours: 1 }] })] }], monstres: [{ id: 'g', case: [3, 2] }] });
  L(e, 'a', 'gl');
  const r = R.deplacer(e, 'a', [0, 2]);
  assert.strictEqual(de(r.evenements, 'rideau').length, 0);
  assert.deepStrictEqual([C(e, 'a').cm, C(e, 'a').pas], [5, 1]);
});
test('Rideau : la portée sans Rideau montre les cases devenues hors d\'atteinte', () => {
  const e = mk({ artisans: [{ id: 'a', case: [2, 2] }], monstres: [{ id: 'g1', case: [3, 2] }, { id: 'g2', case: [2, 3] }] });
  const avec = R.deplacementsPossibles(e, 'a').length, sans = R.deplacementsPossibles(e, 'a', { sansRideau: true }).length;
  assert.ok(sans > avec, sans + ' > ' + avec);
});
test('Rideau : un ennemi Dérobé ne retient pas ; on bute sur lui sans le savoir', () => {
  const e = mk({ artisans: [{ id: 'a', case: [0, 0] }], monstres: [{ id: 'd', case: [2, 0] }, { id: 'm', case: [9, 9] }] });
  C(e, 'd').etats.push({ etat: 'derobe', tours: 2, couches: 1, source: 'd' });
  const r = R.deplacer(e, 'a', [3, 0]);
  assert.ok(r.ok);
  assert.deepStrictEqual(C(e, 'a').case, [1, 0]);
  assert.strictEqual(de(r.evenements, 'bute').length, 1);
  assert.strictEqual(de(r.evenements, 'revele')[0].id, 'd');
  assert.strictEqual(de(r.evenements, 'rideau').length, 0);
  assert.strictEqual(C(e, 'a').pas, 2);
});

// =====================================================================
// Ligne de vue
// =====================================================================
test('vue : le décor plein coupe la vue, le vide non', () => {
  assert.strictEqual(R.ligneDeVue(faux(['.....', '..#..', '.....']), [0, 1], [4, 1]), false);
  assert.strictEqual(R.ligneDeVue(faux(['.....', '..~..', '.....']), [0, 1], [4, 1]), true);
});
test('vue : tout combattant la coupe, allié compris ; un Dérobé non', () => {
  const e = mk({ artisans: [{ id: 'a', case: [0, 1] }, { id: 'b', case: [2, 1] }], monstres: [{ id: 'm', case: [4, 1] }] });
  assert.strictEqual(R.ligneDeVue(e, [0, 1], [4, 1]), false);
  C(e, 'b').etats.push({ etat: 'derobe', tours: 1, couches: 1, source: 'b' });
  assert.strictEqual(R.ligneDeVue(e, [0, 1], [4, 1]), true);
});
test('vue : la case du lanceur et la case visée ne comptent pas', () => {
  const e = mk({ artisans: [{ id: 'a', case: [0, 0] }], monstres: [{ id: 'm', case: [1, 0] }] });
  assert.strictEqual(R.ligneDeVue(e, [0, 0], [1, 0]), true);
});
test('vue : supercover, cases traversées exactes', () => {
  // Une seule case pleine à la fois, puis les deux cases de chaque coin.
  const coupent = (b: [number, number]) => {
    const l: string[] = [];
    for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) if (!(x === 0 && y === 0) && !(x === b[0] && y === b[1]) && !R.ligneDeVue(faux(avec(grille(4, 4), x, y, '#')), [0, 0], b)) l.push(x + ',' + y);
    return l;
  };
  assert.deepStrictEqual(coupent([2, 1]), ['1,0', '1,1']);
  assert.deepStrictEqual(coupent([2, 2]), ['1,1']);
  const coin = (p: [number, number], q: [number, number]) => R.ligneDeVue(faux(avec(avec(grille(4, 4), p[0], p[1], '#'), q[0], q[1], '#')), [0, 0], [2, 2]);
  assert.strictEqual(coin([1, 0], [0, 1]), false); assert.strictEqual(coin([2, 1], [1, 2]), false); assert.strictEqual(coin([1, 0], [1, 2]), true);
});
test('vue : règle du coin (coupée seulement si les deux cases bloquent)', () => {
  assert.strictEqual(R.ligneDeVue(faux(['.#.', '...', '...']), [0, 0], [2, 2]), true);
  assert.strictEqual(R.ligneDeVue(faux(['.#.', '#..', '...']), [0, 0], [2, 2]), false);
  assert.strictEqual(R.ligneDeVue(faux(['...', '...', '.#.']), [0, 0], [2, 2]), true);
});
test('vue : symétrique (si je te vois, tu me vois), sur 2000 paires au hasard', () => {
  let g = 12345; const r = () => (g = (g * 16807) % 2147483647) / 2147483647;
  for (let k = 0; k < 20; k++) {
    const lignes = grille(14, 14).map(l => l.split('').map(() => (r() < 0.22 ? '#' : '.')).join(''));
    const e = faux(lignes);
    for (let i = 0; i < 100; i++) {
      const a = [Math.floor(r() * 14), Math.floor(r() * 14)], b = [Math.floor(r() * 14), Math.floor(r() * 14)];
      assert.strictEqual(R.ligneDeVue(e, a, b), R.ligneDeVue(e, b, a), JSON.stringify([a, b]));
    }
  }
});
test('vue : un sort « vue : non » se lance derrière un obstacle', () => {
  const e = mk({ lignes: ['.....', '..#..', '.....'], artisans: [{ id: 'a', case: [0, 1], sorts: [Sp({ id: 'v', vue: true, effets: [D(1)] }), Sp({ id: 'n', vue: false, effets: [D(1)] })] }], monstres: [{ id: 'm', case: [4, 1] }] });
  assert.strictEqual(R.lancer(e, 'a', 'v', [4, 1]).raison, 'Pas de vue');
  assert.ok(R.lancer(e, 'a', 'n', [4, 1]).ok);
});

// =====================================================================
// Rayon, manières de lancer, cibles
// =====================================================================
function rayonEssai(sort: Libre, eq?: Libre) {
  const e = mk({ lignes: grille(15, 15), artisans: [{ id: 'a', case: [7, 7], equipement: eq || {}, sorts: [sort] }], monstres: [{ id: 'm', case: [0, 0] }] });
  return R.casesVisables(e, 'a', sort.id);
}
test('Rayon : min ≤ distance ≤ max (un losange troué)', () => {
  const v = rayonEssai(Sp({ rayon: { min: 2, max: 4, modifiable: false } }));
  assert.strictEqual(v.cases.length, 36);
  assert.ok(v.cases.every((c: Libre) => { const d = Math.abs(c.case[0] - 7) + Math.abs(c.case[1] - 7); return d >= 2 && d <= 4; }));
});
test('Rayon modifiable : le bonus de Rayon allonge le max', () => {
  assert.strictEqual(rayonEssai(Sp({ rayon: { min: 2, max: 4, modifiable: true } }), { rayon: 2 }).cases.length, 80);
});
test('Rayon non modifiable : le bonus ne compte pas', () => {
  assert.strictEqual(rayonEssai(Sp({ rayon: { min: 2, max: 4, modifiable: false } }), { rayon: 2 }).cases.length, 36);
});
test('Rayon modifiable : jamais sous le min', () => {
  const s = Sp({ rayon: { min: 2, max: 4, modifiable: true } });
  const e = mk({ lignes: grille(15, 15), artisans: [{ id: 'a', case: [7, 7], sorts: [s] }], monstres: [{ id: 'm', case: [0, 0] }] });
  C(e, 'a').carac.rayon = -5;
  assert.strictEqual(R.casesVisables(e, 'a', 't').cases.length, 8);
});
test('lancer en ligne : même X ou même Y', () => {
  const v = rayonEssai(Sp({ rayon: { min: 1, max: 3 }, lancer: 'ligne' }));
  assert.strictEqual(v.cases.filter((c: Libre) => c.visable).length, 12);
  assert.ok(v.cases.filter((c: Libre) => !c.visable).every((c: Libre) => c.raison === 'Il faut lancer en ligne' && c.vue === false));
});
test('lancer en diagonale : |ΔX| = |ΔY|', () => {
  const v = rayonEssai(Sp({ rayon: { min: 1, max: 4 }, lancer: 'diagonale' }));
  assert.strictEqual(v.cases.filter((c: Libre) => c.visable).length, 8);
});
test('lancer en ligne et en diagonale : 8 branches', () => {
  const v = rayonEssai(Sp({ rayon: { min: 1, max: 4 }, lancer: 'ligne+diagonale' }));
  assert.strictEqual(v.cases.filter((c: Libre) => c.visable).length, 24);
});
test('cibles : ennemi, allié, combattant, case libre, case, soi', () => {
  const s = [
    Sp({ id: 'en', cible: 'ennemi', effets: [D(1)] }), Sp({ id: 'al', cible: 'allie', touche: 'allies', effets: [] }),
    Sp({ id: 'co', cible: 'combattant', effets: [D(1)] }), Sp({ id: 'cl', cible: 'caseLibre', effets: [] }),
    Sp({ id: 'ca', cible: 'case', effets: [] }), Sp({ id: 'so', cible: 'soi', touche: 'allies', effets: [] })
  ];
  const e = mk({ artisans: [{ id: 'a', case: [0, 0], sorts: s }, { id: 'b', case: [2, 0] }], monstres: [{ id: 'm', case: [4, 0] }] });
  C(e, 'a').cm = 99;
  assert.strictEqual(R.lancer(e, 'a', 'en', [2, 0]).raison, 'Il faut viser un ennemi');
  assert.strictEqual(R.lancer(e, 'a', 'en', [5, 5]).raison, 'Il faut viser un ennemi');
  assert.ok(R.lancer(e, 'a', 'en', [4, 0]).ok);
  assert.strictEqual(R.lancer(e, 'a', 'al', [4, 0]).raison, 'Il faut viser un allié');
  assert.ok(R.lancer(e, 'a', 'al', [2, 0]).ok);
  assert.ok(R.lancer(e, 'a', 'al', [0, 0]).ok);
  assert.strictEqual(R.lancer(e, 'a', 'co', [5, 5]).raison, 'Il faut viser un combattant');
  assert.strictEqual(R.lancer(e, 'a', 'cl', [4, 0]).raison, 'Il faut viser une case libre');
  assert.ok(R.lancer(e, 'a', 'cl', [5, 5]).ok);
  assert.ok(R.lancer(e, 'a', 'ca', [4, 0]).ok);
  assert.strictEqual(R.lancer(e, 'a', 'so', [1, 0]).raison, 'Ce sort se lance sur soi');
  assert.ok(R.lancer(e, 'a', 'so').ok);
  assert.strictEqual(R.lancer(e, 'a', 'ca', [-1, 0]).raison, 'Case hors du terrain');
  assert.strictEqual(R.lancer(e, 'a', 'xx', [4, 0]).raison, 'Ce sort n\'est pas dans le grimoire de a');
});

// =====================================================================
// Limites de lancer et relances
// =====================================================================
test('parTour : « Plus de service pour ce tour »', () => {
  const e = mk({ artisans: [{ id: 'a', case: [0, 0], sorts: [Sp({ cm: 1, parTour: 2, effets: [D(1)] })] }], monstres: [{ id: 'm', case: [4, 0] }] });
  L(e, 'a', 't', [4, 0]); L(e, 'a', 't', [4, 0]);
  assert.strictEqual(R.lancer(e, 'a', 't', [4, 0]).raison, 'Plus de service pour ce tour');
  passer(e); passer(e);
  L(e, 'a', 't', [4, 0]);
});
test('parCible : « Déjà servi à cette cible » (une autre cible reste possible)', () => {
  const e = mk({ artisans: [{ id: 'a', case: [0, 0], sorts: [Sp({ cm: 1, parCible: 1, cible: 'ennemi', effets: [D(1)] })] }], monstres: [{ id: 'm1', case: [4, 0] }, { id: 'm2', case: [5, 0] }] });
  L(e, 'a', 't', [4, 0]);
  assert.strictEqual(R.lancer(e, 'a', 't', [4, 0]).raison, 'Déjà servi à cette cible');
  L(e, 'a', 't', [5, 0]);
});
test('relance : « Revient dans 2 tours », puis 1, puis libre', () => {
  const e = mk({ artisans: [{ id: 'a', case: [0, 0], sorts: [Sp({ cm: 1, relance: 2, effets: [D(1)] })] }], monstres: [{ id: 'm', case: [4, 0] }] });
  L(e, 'a', 't', [4, 0]);
  assert.strictEqual(R.lancer(e, 'a', 't', [4, 0]).raison, 'Revient dans 2 tours');
  passer(e); passer(e);
  assert.strictEqual(R.lancer(e, 'a', 't', [4, 0]).raison, 'Revient dans 1 tour');
  passer(e); passer(e);
  L(e, 'a', 't', [4, 0]);
});
test('relanceInitiale : pas avant le tour indiqué (chef-d\'œuvre : pas avant le 3e tour)', () => {
  const e = mk({ artisans: [{ id: 'a', case: [0, 0], sorts: [Sp({ cm: 1, relance: 5, relanceInitiale: 2, effets: [D(1)] })] }], monstres: [{ id: 'm', case: [4, 0] }] });
  assert.strictEqual(R.lancer(e, 'a', 't', [4, 0]).raison, 'Revient dans 2 tours');
  passer(e); passer(e);
  assert.strictEqual(R.lancer(e, 'a', 't', [4, 0]).raison, 'Revient dans 1 tour');
  passer(e); passer(e);
  L(e, 'a', 't', [4, 0]);
});
test('plafondPose : nombre d\'objets du sort en même temps', () => {
  const e = mk({ artisans: [{ id: 'a', case: [0, 0], sorts: [Sp({ cm: 1, plafondPose: 2, cible: 'caseLibre', effets: [{ type: 'pose', quoi: 'nappe', tours: 5, effets: [] }] })] }], monstres: [{ id: 'm', case: [9, 9] }] });
  L(e, 'a', 't', [3, 3]); L(e, 'a', 't', [4, 3]);
  assert.strictEqual(R.lancer(e, 'a', 't', [5, 3]).raison, 'Déjà 2 posés : plafond atteint');
});
test('CM : « Pas assez de coups de main »', () => {
  const e = mk({ artisans: [{ id: 'a', case: [0, 0], sorts: [Sp({ cm: 7, effets: [D(1)] })] }], monstres: [{ id: 'm', case: [4, 0] }] });
  assert.strictEqual(R.lancer(e, 'a', 't', [4, 0]).raison, 'Pas assez de coups de main (7 CM)');
});
test('une action refusée ne modifie pas l\'état', () => {
  const e = mk({ artisans: [{ id: 'a', case: [0, 0], sorts: [Sp({ cm: 1, rayon: { min: 1, max: 2 }, effets: [D(1)] })] }], monstres: [{ id: 'm', case: [4, 0] }] });
  const avant = geler(e);
  [R.lancer(e, 'a', 't', [4, 0]), R.deplacer(e, 'a', [9, 9]), R.finDuTour(e, 'm'), R.utiliserPainDeRoute(e, 'a'), R.lancer(e, 'a', 't', [0, 0]), R.deplacer(e, 'a', [0, 0])]
    .forEach(r => { assert.strictEqual(r.ok, false); assert.ok(typeof r.raison === 'string' && r.raison.length > 3); });
  assert.strictEqual(geler(e), avant);
});

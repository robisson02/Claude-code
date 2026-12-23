// Essais de l'ancien moteur, rejoués sur le nouveau : Addition, Commandes, rangs, Pain, caractéristiques
import assert from 'node:assert/strict';
import { beforeAll, test } from 'vitest';
import { C, D, ESSAI, L, M, O, R, Sp, V, avec, contenuEssai, de, eq, faux, fiche, geler, grille, jusqua, mk, passer, type Libre } from './ancien';

beforeAll(() => contenuEssai());

// =====================================================================
// Tomber, fin du combat, Addition
// =====================================================================
test('rend son tablier : il quitte la grille, sa case se libère', () => {
  const e = mk({ artisans: [{ id: 'a', case: [0, 0], sorts: [Sp({ effets: [D(999)] })] }], monstres: [{ id: 'm', case: [1, 0] }, { id: 'n', case: [9, 9] }] });
  const evs = L(e, 'a', 't', [1, 0]);
  assert.deepStrictEqual(de(evs, 'tombe')[0], { type: 'tombe', id: 'm', genre: 'monstre', case: [1, 0], par: 'a' });
  assert.strictEqual(C(e, 'm').case, null);
  assert.ok(R.deplacer(e, 'a', [1, 0]).ok);
});
function finir(o: Libre) {
  const e = mk(Object.assign({ artisans: [{ id: 'a', case: [0, 0], niveau: 10, sorts: [Sp({ cible: 'soi', zone: { forme: 'terrain' }, effets: [D(9999)] })] }] }, o));
  const evs = L(e, e.frise[0], 't');
  return { e, evs, fin: de(evs, 'fin')[0] };
}
test('victoire : l\'Addition donne XP, Blé et objets', () => {
  const { e, fin } = finir({ monstres: [{ id: 'g', case: [5, 5], niveau: 2, xp: 25, ble: 4, objets: [{ id: 'sur', taux: 100 }, { id: 'jamais', taux: 0 }] }, { id: 'h', case: [6, 5], niveau: 3, xp: 35, ble: 5 }] });
  assert.strictEqual(fin.vainqueur, 'artisans');
  assert.strictEqual(fin.addition.xp.a, 60);
  assert.strictEqual(fin.addition.ble.a, 9);
  assert.deepStrictEqual(fin.addition.objets.a, [{ objet: 'sur', n: 1, de: 'g' }]);
  assert.strictEqual(e.phase, 'fin');
  assert.strictEqual(R.resultat(e).vainqueur, 'artisans');
});
test('XP : coefficient de groupe, part du joueur, écart de niveau (−5 % par niveau, 20 % au moins), Savoir-faire', () => {
  const sp = Sp({ cible: 'soi', zone: { forme: 'terrain' }, effets: [D(9999)] });
  const { fin } = finir({ artisans: [{ id: 'a', case: [0, 0], niveau: 10, sorts: [sp] }, { id: 'b', case: [1, 0], niveau: 30 }], monstres: [{ id: 'g', case: [5, 5], niveau: 3, xp: 60 }] });
  assert.strictEqual(fin.addition.xp.a, 17);
  assert.strictEqual(fin.addition.xp.b, 10);
  const { fin: f2 } = finir({ artisans: [{ id: 'a', case: [0, 0], niveau: 15, capital: { savoirFaire: 10 }, sorts: [sp] }], monstres: [{ id: 'g', case: [5, 5], niveau: 3, xp: 100 }] });
  assert.strictEqual(f2.addition.xp.a, 94);
});
test('objets : taux × (100 + Ristourne) / 100, artisans servis par Ristourne décroissante', () => {
  const sp = Sp({ cible: 'soi', zone: { forme: 'terrain' }, effets: [D(9999)] });
  const { fin } = finir({ artisans: [{ id: 'a', case: [0, 0], sorts: [sp] }, { id: 'b', case: [1, 0], equipement: { ristourne: 100 } }], monstres: [{ id: 'g', case: [5, 5], objets: [{ id: 'x', taux: 50 }] }] });
  assert.deepStrictEqual([fin.addition.objets.a.length, fin.addition.objets.b.length], [0, 1]);
});
test('défaite : la moitié de l\'XP des monstres tombés, ni objet ni Blé', () => {
  const e = mk({ artisans: [{ id: 'a', case: [0, 0], sorts: [Sp({ cible: 'ennemi', effets: [D(9999)] })] }],
    monstres: [{ id: 'g', case: [5, 5], xp: 20, objets: [{ id: 'x', taux: 100 }] }, { id: 'h', case: [6, 6], xp: 50, sorts: [Sp({ id: 'k', cible: 'ennemi', effets: [D(9999)] })] }] });
  L(e, 'a', 't', [5, 5]);
  jusqua(e, 'h');
  const fin = de(L(e, 'h', 'k', [0, 0]), 'fin')[0];
  assert.strictEqual(fin.vainqueur, 'monstres');
  assert.strictEqual(fin.addition.xp.a, 10);
  assert.strictEqual(fin.addition.ble.a, 0);
  assert.deepStrictEqual(fin.addition.objets.a, []);
});
test('abandon : défaite sans butin ; ensuite toute action est refusée', () => {
  const e = mk({ artisans: [{ id: 'a', case: [0, 0] }], monstres: [{ id: 'g', case: [5, 5] }] });
  const fin = de(R.abandonner(e, 'a').evenements, 'fin')[0];
  assert.strictEqual(fin.vainqueur, 'monstres'); assert.strictEqual(fin.addition.xp.a, 0);
  assert.strictEqual(R.finDuTour(e, 'a').raison, 'Le combat est terminé');
  assert.strictEqual(R.actif(e), null);
});

// =====================================================================
// La Commande
// =====================================================================
function avecCommande(idc: Libre, o = {}) {
  return mk(Object.assign({ artisans: [{ id: 'a', case: [0, 0], sorts: [Sp({ id: 'k', cm: 1, cible: 'ennemi', effets: [D(9999)] }), Sp({ id: 'p', cm: 1, cible: 'ennemi', effets: [D(1)] })] }],
    monstres: [{ id: 'g', case: [1, 0] }, { id: 'h', case: [5, 5] }], options: { commande: idc } }, o));
}
const respectee = (e: Libre) => e.commande.respectee;
test('Commande : deux proposées au hasard pendant la Mise en place, bonus de 25 à 100 %', () => {
  const e = R.creerCombat({ carte: M.carte(), graine: 9, artisans: [{ id: 'a', classe: 'levainqueur', niveau: 6 }], monstres: M.groupe('fourneau', 'mie-et-pate') });
  assert.strictEqual(e.commande.proposees.length, 2);
  assert.notStrictEqual(e.commande.proposees[0], e.commande.proposees[1]);
  e.commande.proposees.forEach((k: Libre) => { assert.ok(R.COMMANDES[k]); assert.ok(e.commande.bonus[k] >= 25 && e.commande.bonus[k] <= 100); });
  assert.strictEqual(R.choisirCommande(e, 'n-existe-pas').ok, false);
  assert.ok(R.choisirCommande(e, e.commande.proposees[1]).ok);
  assert.ok(R.choisirBonusCommande(e, 'a', 'ristourne').ok);
  assert.strictEqual(R.choisirBonusCommande(e, 'a', 'or').ok, false);
  assert.strictEqual(Object.keys(R.COMMANDES).length, 8);
});
test('Commande « Sans contact » : finir son tour à côté d\'un ennemi l\'annule', () => {
  const e = avecCommande('sans-contact');
  const evs = passer(e);
  assert.strictEqual(respectee(e), false);
  assert.strictEqual(de(evs, 'commande')[0].respectee, false);
});
test('Commande « Fait minute » : gagner avant la fin de la 5e manche', () => {
  const e = avecCommande('fait-minute');
  for (let i = 0; i < 12; i++) passer(e);
  assert.strictEqual(e.manche, 5); assert.strictEqual(respectee(e), true);
  passer(e); passer(e); passer(e);
  assert.strictEqual(e.manche, 6); assert.strictEqual(respectee(e), false);
});
test('Commande « À la chaîne » : faire tomber les ennemis dans l\'ordre indiqué', () => {
  const e = avecCommande('a-la-chaine', { monstres: [{ id: 'g', case: [1, 0] }, { id: 'h', case: [5, 5] }, { id: 'i', case: [4, 5] }] });
  e.commande.ordre = ['g', 'h', 'i']; e.commande.prochain = 0;
  C(e, 'a').cm = 10;
  L(e, 'a', 'k', [1, 0]); assert.strictEqual(respectee(e), true);
  L(e, 'a', 'k', [4, 5]); assert.strictEqual(respectee(e), false);
});
test('Commande « Fait main » : chaque ennemi tombe sous un Coup d\'outil', () => {
  const outil = Object.assign(O.pour('bouchevalier'), { rayon: { min: 1, max: 12 }, effets: [D(9999)] });
  const e = avecCommande('fait-main', { artisans: [{ id: 'a', classe: 'bouchevalier', case: [0, 0], sorts: [outil, Sp({ id: 'k', cm: 1, cible: 'ennemi', effets: [D(9999)] })] }] });
  C(e, 'a').cm = 20;
  L(e, 'a', 'bouchevalier.coup-d-outil', [1, 0]); assert.strictEqual(respectee(e), true);
  L(e, 'a', 'k', [5, 5]); assert.strictEqual(respectee(e), false);
});
test('Commande « Sans sel » : aucun soin (le Pain de route compte)', () => {
  const e = avecCommande('sans-sel');
  C(e, 'a').victuailles = 40;
  assert.ok(R.utiliserPainDeRoute(e, 'a').ok);
  assert.strictEqual(respectee(e), false);
});
test('Commande « Sur le plan de travail » : au plus 1 Pas par tour', () => {
  const e = avecCommande('plan-de-travail', { artisans: [{ id: 'a', case: [5, 5] }] });
  R.deplacer(e, 'a', [5, 6]); assert.strictEqual(respectee(e), true);
  R.deplacer(e, 'a', [5, 7]); assert.strictEqual(respectee(e), false);
});
test('Commande « Une seule cuisson » : jamais deux fois le même sort dans un tour', () => {
  const e = avecCommande('une-seule-cuisson');
  L(e, 'a', 'p', [1, 0]); assert.strictEqual(respectee(e), true);
  L(e, 'a', 'p', [1, 0]); assert.strictEqual(respectee(e), false);
});
test('Commande « Service en salle » : jamais deux débuts de tour sur la même case', () => {
  const e = avecCommande('service-en-salle', { artisans: [{ id: 'a', case: [5, 5] }] });
  R.deplacer(e, 'a', [5, 6]); passer(e); jusqua(e, 'a');
  assert.strictEqual(respectee(e), true);
  passer(e); jusqua(e, 'a');
  assert.strictEqual(respectee(e), false);
});
test('Commande respectée : bonus de Savoir-faire sur l\'XP de l\'Addition', () => {
  const e = avecCommande('une-seule-cuisson', { artisans: [{ id: 'a', case: [0, 0], niveau: 5, sorts: [Sp({ cible: 'soi', zone: { forme: 'terrain' }, effets: [D(9999)] })] }], monstres: [{ id: 'g', case: [5, 5], niveau: 2, xp: 100 }] });
  const b = e.commande.bonus['une-seule-cuisson'];
  const fin = de(L(e, 'a', 't'), 'fin')[0];
  assert.strictEqual(fin.addition.xp.a, Math.floor(100 * (1 + b / 100) + 1e-9));
  assert.strictEqual(fin.addition.commande.respectee, true);
});

// =====================================================================
// Rangs des sorts (décision 9)
// =====================================================================
test('rangs : rang 2 cinquante niveaux après le déblocage, rang 3 cent niveaux après (plafonné à 200)', () => {
  assert.deepStrictEqual([R.rangSort(1, 50), R.rangSort(1, 51), R.rangSort(1, 100), R.rangSort(1, 101)], [1, 2, 2, 3]);
  assert.deepStrictEqual([R.rangSort(120, 169), R.rangSort(120, 170), R.rangSort(120, 199), R.rangSort(120, 200)], [1, 2, 2, 3]);
  assert.deepStrictEqual([R.rangSort(150, 199), R.rangSort(200, 200)], [1, 3]);
});
test('rangs : × 1,15 au rang 2 ; × 1,30 et relance − 1 au rang 3 (dégâts, soins, boucliers)', () => {
  const s = Sp({ relance: 2, effets: [{ type: 'degats', element: 'F', min: 10, max: 14, maitre: [13, 17] }, { type: 'bouclier', valeur: 20, tours: 2 }] });
  const r2 = R.sortAuRang(s, 2), r3 = R.sortAuRang(s, 3);
  assert.deepStrictEqual([r2.effets[0].min, r2.effets[0].max, r2.effets[0].maitre], [12, 16, [15, 20]]);
  assert.strictEqual(r2.effets[1].valeur, 23); assert.strictEqual(r2.relance, 2);
  assert.deepStrictEqual([r3.effets[0].min, r3.effets[0].max, r3.effets[0].maitre], [13, 18, [17, 22]]);
  assert.strictEqual(r3.relance, 1);
  assert.strictEqual(R.sortAuRang(Sp({ relance: 0 }), 3).relance, 0);
});
test('rangs : appliqués à la création du combat ; un sort pas encore débloqué est écarté', () => {
  const e = mk({ artisans: [{ id: 'a', case: [0, 0], niveau: 51, sorts: ESSAI.filter(s => s.classe === 'levainqueur') }], monstres: [{ id: 'm', case: [9, 9] }] });
  const a = C(e, 'a');
  const mr = a.sorts.find((s: Libre) => s.id === 'levainqueur.mie-raille');
  assert.strictEqual(mr.rang, 2); assert.strictEqual(mr.effets[0].min, 12);
  assert.ok(!a.sorts.some((s: Libre) => s.id === 'levainqueur.four-a-pain'));
  assert.ok(e.avertissements.some((m: Libre) => /Four à pain/.test(m)));
});
test('grimoire : un seul sort par emplacement (le sort de base OU sa déclinaison)', () => {
  const e = mk({ artisans: [{ id: 'a', case: [0, 0], niveau: 7, sorts: ESSAI.filter(s => s.classe === 'levainqueur' && s.emplacement <= 3) }], monstres: [{ id: 'm', case: [9, 9] }] });
  assert.strictEqual(C(e, 'a').sorts.length, 3);
  assert.strictEqual(e.avertissements.filter((m: Libre) => /deux sorts pour l'emplacement/.test(m)).length, 3);
});

// =====================================================================
// Pain de route (décision 3)
// =====================================================================
test('Pain de route : 2 CM, soigne 12 + 2 × niveau / 10, une fois par tour, 3 par combat', () => {
  const e = mk({ artisans: [{ id: 'a', case: [0, 0], niveau: 6 }], monstres: [{ id: 'm', case: [9, 9] }] });
  const a = C(e, 'a');
  a.victuailles = 50;
  const evs = R.utiliserPainDeRoute(e, 'a').evenements;
  assert.strictEqual(de(evs, 'soin')[0].valeur, 13);
  assert.deepStrictEqual([a.victuailles, a.cm, a.objets['pain-de-route']], [63, 4, 2]);
  assert.strictEqual(R.utiliserPainDeRoute(e, 'a').raison, 'Déjà mangé ce tour');
  passer(e); passer(e); assert.ok(R.utiliserPainDeRoute(e, 'a').ok);
  passer(e); passer(e); assert.ok(R.utiliserPainDeRoute(e, 'a').ok);
  passer(e); passer(e); assert.strictEqual(R.utiliserPainDeRoute(e, 'a').raison, 'Plus de Pain de route');
  assert.strictEqual(R.valeurPain(100), 32);
  assert.strictEqual(R.valeurPain(1), 12);
});
test('Pain de route : refusé si les Victuailles sont pleines ou s\'il manque des CM ; pas pour un monstre', () => {
  const e = mk({ artisans: [{ id: 'a', case: [0, 0], sorts: [Sp({ cm: 5, effets: [D(1)] })] }], monstres: [{ id: 'm', case: [5, 5] }] });
  assert.strictEqual(R.utiliserPainDeRoute(e, 'a').raison, 'Victuailles déjà pleines');
  L(e, 'a', 't', [5, 5]); C(e, 'a').victuailles = 10;
  assert.strictEqual(R.utiliserPainDeRoute(e, 'a').raison, 'Pas assez de coups de main (2 CM)');
  passer(e);
  assert.strictEqual(R.utiliserPainDeRoute(e, 'm').raison, 'Seuls les artisans ont un Sac');
});

// =====================================================================
// Caractéristiques dérivées d'un artisan
// =====================================================================
test('caractéristiques : 6 CM et 3 Pas, +1 CM au niveau 100 ; Victuailles 90 + 5 × niveau + 2 par point', () => {
  const a1 = R.deriverArtisan({ niveau: 1 }), a100 = R.deriverArtisan({ niveau: 100, capital: { victuailles: 10 } });
  assert.deepStrictEqual([a1.cm, a1.pas, a1.victuailles, a1.rideau, a1.fauxFuyant, a1.ouverture, a1.commis], [6, 3, 95, 5, 5, 100, 1]);
  assert.deepStrictEqual([a100.cm, a100.victuailles], [7, 610]);
  assert.strictEqual(R.deriverArtisan({ niveau: 99 }).cm, 6);
});
test('effets secondaires des affinités (table de constantes, décision 5)', () => {
  const a = R.deriverArtisan({ niveau: 24, affinites: { T: 25, S: 30, C: 10, F: 40, E: 9 } });
  assert.deepStrictEqual([a.rideau, a.fauxFuyant, a.ouverture, a.coupDeMaitre, a.victuailles], [7, 8, 120, 2, 90 + 120 + 4]);
  assert.deepStrictEqual(Object.keys(R.CONST.AFFINITES_SECONDAIRES).sort(), ['C', 'E', 'F', 'S', 'T']);
});
test('capital : 5 points par niveau ; paliers 1, 2, 3 points ; dépassement refusé', () => {
  assert.deepStrictEqual([80, 81, 160, 161, 170].map(R.coutAffinite), [80, 82, 240, 243, 270]);
  assert.strictEqual(R.deriverArtisan({ niveau: 3, affinites: { F: 6 }, capital: { savoirFaire: 4 } }).capital.reste, 0);
  assert.strictEqual(R.deriverArtisan({ niveau: 1, capital: { savoirFaire: 0 } }).savoirFaire, 0);
  assert.throws(() => R.creerCombat({ carte: { lignes: grille(3, 3) }, artisans: [{ id: 'a', classe: 'levainqueur', niveau: 2, affinites: { F: 6 }, case: [0, 0] }] }), /capital dépassé/);
});
test('plafonds d\'équipement : 12 CM, 6 Pas, +6 Rayon, 6 Commis, Conservation 40 %', () => {
  const a = R.deriverArtisan({ niveau: 1, equipement: { cm: 10, pas: 10, rayon: 9, commis: 10, conservation: { T: 90 } } });
  assert.deepStrictEqual([a.cm, a.pas, a.rayon, a.commis, a.conservation.T], [12, 6, 6, 6, 40]);
});

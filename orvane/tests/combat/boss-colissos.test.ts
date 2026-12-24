// Le Colissos : le tapis qui le livre, les cartons à garder, le tampon rouge, le cachet décollé, puis des combats entiers.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { beforeAll, describe, test } from 'vitest';
import { verifierTexte } from '../../outils/lib/textes';
import { monterBossSeul } from '../../outils/montage/boss-seul';
import { combat, combatPlus } from '../../src/combat';
import { mecaniquesConnues } from '../../src/combat/boss';
import type { Acteur, Etat } from '../../src/combat/interne';
import type { Evenement } from '../../src/combat/types';
import { D as Contenu } from '../../src/donnees';
import type { Case } from '../../src/types/commun';
import type { BossDef } from '../../src/types/contenu';
import { combatDeBoss, toutInstaller } from './brigade';
import { actif, C, chemin, clair, D, de, eq, grille, jouer, jusqua, L, mk, ok, passer, raison, refusIntact, Sp, verifierEtat } from './fiches';

const BOSS = 'colissos', loin = { min: 0, max: 40, modifiable: false };
let FICHE: BossDef;
beforeAll(() => {
  const c = toutInstaller(), lu = (f: string) => JSON.parse(readFileSync(chemin(f), 'utf8'));
  // Son casting est hors zone : tant qu'aucun pays ne l'accueille, l'essai monte sa fiche lui-même.
  if (!c.boss.has(BOSS)) {
    const k = lu('docs/casting/_hors-zone.json')[BOSS], donjon = { id: 'essai', nom: 'Essai', defis: k.defis };
    const s = monterBossSeul(BOSS, lu('docs/boss/colissos.json'), [{ zone: 'essai', niveaux: [200, 200], cartes: [], boss: k, invites: k.invites, donjon }] as never, [...c.monstres.values()].filter(m => m.zone === null), mecaniquesConnues());
    assert.deepEqual(s.carnet.fautes, []);
    c.boss.set(BOSS, s.boss!);
    for (const m of s.monstres) c.monstres.set(m.id, m);
  }
  FICHE = c.boss.get(BOSS)!;
});

interface Memoire { cartons: Record<string, string | null>; prochain: number; refuses: number; ouverts: number; ficelles: number; defis: Record<string, boolean> }
const memoire = (e: Etat) => e.boss!.memoire as unknown as Memoire;
/** Le Colissos sans sort en haut de la salle, et des artisans solides qui jouent avant lui. */
function face(...cases: Case[]): Etat {
  const g = combat.groupeBoss({ ...FICHE, sorts: [], gardes: [] } as BossDef, 1);
  g[0]!.case = [8, 4];
  return mk({
    lignes: grille(18, 18), departsA: cases, graine: 4, boss: BOSS, prets: g,
    artisans: cases.map((c, i) => ({
      id: 'abcd'[i]!, niveau: 200, case: c, equipement: { victuailles: 9000, ouverture: 900 - 100 * i, pas: 3, cm: 4 }, sorts: [
        Sp({ id: 'coup', cm: 1, rayon: loin, element: 'E', effets: [D(100, 'E')] }), Sp({ id: 'gros', cm: 1, rayon: loin, element: 'E', effets: [D(1000, 'E')] }),
        Sp({ id: 'piege', cm: 1, rayon: loin, cible: 'caseLibre', effets: [{ type: 'pose', quoi: 'piege', effets: [D(100, 'E')] }] })
      ]
    }))
  });
}
/** Tout le monde passe son tour jusqu'à cette manche. */
const manche = (e: Etat, n: number): Evenement[] => { const evs: Evenement[] = []; while (e.manche < n && e.phase === 'combat') evs.push(...passer(e)); return evs; };
const annonce = (e: Etat, id: string) => e.boss!.annonces.find(a => a.id === id);
const jauge = (e: Etat, id: string) => { const j = e.boss!.jauges.find(x => x.id === id); return j && [clair(j.nom), j.valeur, j.max]; };
const action = (e: Etat, id: string, nom: string) => ok(combat.actionBoss(e as never, id, nom));
const bouton = (e: Etat, id: string, nom: string) => combatPlus.actionsDuBoss(e as never, id).find(a => a.id === nom)!;
const monstres = (e: Etat): Acteur[] => e.combattants.filter(c => c.vivant && c.camp === 'monstres' && c.id !== BOSS) as Acteur[];
const colis = (e: Etat): Acteur[] => monstres(e).filter(c => c.monstre === 'colis-bri');
/** Ce qu'il y a dans les cartons posés. */
const dedans = (e: Etat) => colis(e).map(k => memoire(e).cartons[k.id]);
const tapis = (e: Etat): Case[] => annonce(e, 'tapis')!.cases;
/** La case de cette marque au sol, s'il y en a une seule. */
const marque = (e: Etat, aspect: string): Case | undefined => { const l = e.sol.filter(o => o.aspect === aspect); assert.ok(l.length <= 1); return l[0]?.case; };
const tampon = (e: Etat) => marque(e, 'danger-etiquette-retour');
/** On pose l'artisan à côté du premier carton, hors du tapis. */
function garder(e: Etat, id = 'a'): void {
  const k = colis(e)[0]!.case!;
  C(e, id).case = annonce(e, 'carton')!.cases.find(c => Math.abs(c[0] - k[0]) + Math.abs(c[1] - k[1]) === 1 && !e.combattants.some(x => eq(x.case, c)))!;
}
/** Refuse les cartons de cette manche et des suivantes, jusqu'à la dernière ficelle. */
function decoller(e: Etat): Evenement[] {
  const evs: Evenement[] = [];
  while (e.boss!.phase === 1) {
    if (!colis(e).length) evs.push(...manche(e, memoire(e).prochain));
    garder(e);
    evs.push(...manche(e, e.manche + 1));
  }
  return evs;
}
/** Les dégâts d'un coup au Colissos, après avoir vérifié que l'aperçu disait vrai, et ce que son auteur a perdu. */
function coup(e: Etat, id = 'a', sort = 'coup') {
  C(e, id).cm = 9;
  const cs = C(e, BOSS).case!, a = combat.apercuSort(e as never, id, sort, cs), evs = L(e, id, sort, cs), d = de(evs, 'degats').find(x => x.cible === BOSS)!;
  assert.ok(a.ok);
  assert.equal(d.valeur, a.cibles.find(x => x.id === BOSS)!.degats?.max ?? 0);
  const r = de(evs, 'degats').find(x => x.cible === id);
  return { valeur: d.valeur, raison: clair(d.raison ?? ''), rendu: r?.perdu ?? 0, renvoi: clair(r?.raison ?? '') };
}

describe('1. Le tapis roulant', () => {
  test('annoncé une manche avant, d\'un seul tenant depuis ses pieds ; il arrive au bout, et une nouvelle livraison s\'annonce', () => {
    const e = face([8, 15]), t = structuredClone(tapis(e)), a = annonce(e, 'tapis')!, bout = t.at(-1)!;
    assert.deepEqual([a.type, a.tour, marque(e, 'danger-livraison')], ['danger', 2, bout]);
    assert.ok(t.length >= 3 && t.length <= 5);
    [C(e, BOSS).case!, ...t].reduce((x, y) => { assert.equal(Math.abs(x[0] - y[0]) + Math.abs(x[1] - y[1]), 1); return y; });
    const evs = manche(e, 2);
    assert.deepEqual(C(e, BOSS).case, bout);
    assert.ok(de(evs, 'boss-effet').some(x => x.effet === 'tapis-roulant'));
    assert.deepEqual([annonce(e, 'tapis')!.tour, marque(e, 'danger-livraison')], [3, tapis(e).at(-1)]);
  });
  test('qui reste dessus prend un coup, qui attend à côté n\'a rien ; et il arrive quand même au bout', () => {
    const e = face([8, 15], [8, 16]), t = structuredClone(tapis(e)), sur = t[1]!;
    const pres = ([[1, 0], [-1, 0], [0, 1], [0, -1]] as const).map(d => [sur[0] + d[0], sur[1] + d[1]] as Case).find(c => !t.some(k => eq(k, c)) && !eq(c, C(e, BOSS).case))!;
    C(e, 'a').case = sur;
    C(e, 'b').case = pres;
    assert.deepEqual(de(manche(e, 2), 'degats').map(d => [d.cible, clair(d.raison!), d.perdu > 0]), [['a', 'Sur le tapis', true]]);
    assert.deepEqual(C(e, BOSS).case, t.at(-1));
  });
});

describe('2. Les cartons', () => {
  test('un artisan juste à côté le refuse : il repart, une ficelle casse, et personne n\'en sort', () => {
    const e = face([8, 15]);
    manche(e, 2);
    const a = annonce(e, 'carton')!;
    assert.deepEqual([a.type, a.tour, jauge(e, 'cartons')], ['cible', 3, ['Cartons gardés', 0, 1]]);
    assert.equal(clair(colis(e)[0]!.nom), clair('Colis-bri (' + Contenu.boss(dedans(e)[0]!).nom + ')'));
    garder(e);
    manche(e, 3);
    assert.deepEqual([monstres(e).length, memoire(e).refuses, jauge(e, 'ficelles'), annonce(e, 'carton')], [0, 1, ['Ficelles', 2, 3], undefined]);
  });
  test('personne à côté : un ancien boss reconditionné en sort, un quart de ses Victuailles, un seul coup, une fois par tour ; et le défi est perdu', () => {
    const e = face([8, 15]);
    manche(e, 2);
    const ancien = Contenu.boss(dedans(e)[0]!), entier = combat.groupeBoss({ ...ancien, niveaux: [200, 200], gardes: [] }, 1)[0]!;
    C(e, 'a').case = [17, 17];
    manche(e, 3);
    const [c, ...autres] = monstres(e);
    assert.deepEqual([autres.length, c!.monstre, c!.niveau, c!.boss, c!.sorts.length, c!.sorts[0]!.parTour], [0, ancien.id, 200, false, 1, 1]);
    assert.match(clair(c!.nom), /reconditionnée?$/);
    assert.ok(Math.abs(c!.victuaillesMax - entier.victuaillesMax / 4) <= 1 && c!.taille < ancien.taille!);
    assert.deepEqual([memoire(e).ouverts, memoire(e).ficelles], [1, 3]);
    decoller(e);
    assert.deepEqual([memoire(e).refuses, memoire(e).defis['trois-refus']], [3, false]);
  });
  test('jamais plus de deux dehors : les cartons suivants sont vides, mais les garder casse une ficelle', () => {
    const e = face([8, 15]);
    for (const n of [2, 4]) { manche(e, n); C(e, 'a').case = [17, 17]; manche(e, n + 1); }
    assert.equal(monstres(e).length, 2);
    manche(e, 6);
    assert.deepEqual([dedans(e), clair(colis(e)[0]!.nom)], [[null], 'Colis-bri (vide)']);
    C(e, 'a').case = [17, 17];
    assert.ok(de(manche(e, 7), 'boss-effet').some(x => x.effet === 'carton-vide'));
    assert.equal(monstres(e).length, 2);
    manche(e, 8);
    garder(e);
    manche(e, 9);
    assert.deepEqual([memoire(e).ficelles, monstres(e).length], [2, 2]);
  });
  test('un Colis-bri abattu : rien ne s\'ouvre, rien ne casse', () => {
    const e = face([8, 15]);
    manche(e, 2);
    L(e, 'a', 'gros', colis(e)[0]!.case!);
    assert.deepEqual([annonce(e, 'carton'), colis(e).length, jauge(e, 'cartons')], [undefined, 0, undefined]);
    manche(e, 3);
    assert.deepEqual([monstres(e).length, memoire(e).ficelles, memoire(e).refuses, memoire(e).ouverts], [0, 3, 0, 0]);
  });
  test('le bouton « Refuser le carton » y court, et n\'en bouge plus', () => {
    const e = face([8, 15]);
    assert.deepEqual([bouton(e, 'a', 'refuser').disponible, raison(bouton(e, 'a', 'refuser'))], [false, 'Aucun carton en vue']);
    manche(e, 2);
    jusqua(e, 'a');
    assert.equal(bouton(e, 'a', 'refuser').disponible, true);
    action(e, 'a', 'refuser');
    assert.deepEqual([C(e, 'a').pas, jauge(e, 'cartons')], [0, ['Cartons gardés', 1, 1]]);
    assert.equal(refusIntact(e, () => combat.actionBoss(e as never, 'a', 'refuser')), 'Tu y es, tiens bon !');
    passer(e);
    assert.ok(C(e, 'a').etats.some(x => x.etat === 'plante'));
    manche(e, 3);
    assert.equal(memoire(e).ficelles, 2);
  });
});

describe('3. Retour gratuit', () => {
  test('une attaque sur deux revient à son auteur, à moitié ; le tampon rouge dit laquelle', () => {
    const e = face([8, 15]);
    assert.deepEqual([tampon(e), jauge(e, 'tampon')], [undefined, undefined]);
    const passe = coup(e);
    assert.ok(passe.valeur > 0 && passe.rendu === 0);
    assert.deepEqual([tampon(e), jauge(e, 'tampon'), memoire(e).defis['aucun-retour']], [C(e, BOSS).case, ['Tampon rouge', 1, 1], true]);
    const petit = coup(e);
    assert.deepEqual([petit.valeur, petit.raison, petit.renvoi], [0, 'Retour gratuit', 'Retour gratuit']);
    coup(e);
    const gros = coup(e, 'a', 'gros');
    assert.ok(gros.valeur === 0 && gros.rendu > petit.rendu && petit.rendu > 0 && gros.rendu <= C(e, 'a').victuaillesMax / 4);
    assert.deepEqual([tampon(e), memoire(e).defis['aucun-retour']], [undefined, false]);
  });
  test('« Signer » coûte 1 CM et efface le tampon : l\'attaque passe, et le défi tient', () => {
    const e = face([8, 15]), libre = coup(e).valeur;
    const cm = C(e, 'a').cm;
    assert.equal(bouton(e, 'a', 'signer').disponible, true);
    action(e, 'a', 'signer');
    assert.deepEqual([C(e, 'a').cm, tampon(e), jauge(e, 'tampon')], [cm - 1, undefined, undefined]);
    assert.match(refusIntact(e, () => combat.actionBoss(e as never, 'a', 'signer')), /Pas de tampon rouge/);
    assert.deepEqual([coup(e).valeur, memoire(e).defis['aucun-retour']], [libre, true]);
  });
  test('le tampon le suit sur le tapis ; un piège posé là se déclenche à son passage, passe toujours, et ne compte pas', () => {
    const e = face([8, 15]);
    coup(e);
    L(e, 'a', 'piege', tapis(e)[1]!);
    assert.ok(de(manche(e, 2), 'degats').some(d => d.cible === BOSS && d.perdu > 0));
    assert.deepEqual([tampon(e), jauge(e, 'tampon')], [C(e, BOSS).case, ['Tampon rouge', 1, 1]]);
  });
});

describe('4. Le cachet', () => {
  test('trois ficelles cassées : pendant deux manches, tout compte double, rien ne revient et le tapis cale ; puis il se reficelle', () => {
    const e = face([8, 15]), simple = coup(e).valeur;
    manche(e, 2);
    const evs = decoller(e), n = e.manche;
    assert.deepEqual([de(evs, 'boss-phase').map(p => p.phase), memoire(e).refuses, memoire(e).defis['trois-refus']], [[2], 3, true]);
    for (const reste of [2, 1]) {
      assert.deepEqual([jauge(e, 'cachet'), annonce(e, 'tapis'), annonce(e, 'carton'), tampon(e)], [['Cachet décollé', reste, 2], undefined, undefined, undefined]);
      jusqua(e, 'a');
      for (let i = 0; i < 2; i++) assert.deepEqual(coup(e), { valeur: simple * 2, raison: 'Cachet décollé', rendu: 0, renvoi: '' });
      manche(e, e.manche + 1);
    }
    assert.deepEqual([e.manche, e.boss!.phase, jauge(e, 'ficelles'), jauge(e, 'cachet')], [n + 2, 1, ['Ficelles', 3, 3], undefined]);
    // Tout recommence, avec un carton de plus.
    assert.ok(annonce(e, 'tapis') && colis(e).length === 2);
    assert.equal(coup(e).valeur, simple);
  });
  test('il tombe : tout le monde repart avec lui', () => {
    const e = face([8, 15]);
    manche(e, 2);
    C(e, 'a').case = [17, 17];
    manche(e, 4);
    assert.equal(monstres(e).length, 2);
    jusqua(e, 'a');
    C(e, BOSS).victuailles = 1;
    coup(e);
    assert.deepEqual([e.phase, e.resultat?.vainqueur, monstres(e).length], ['fin', 'artisans', 0]);
  });
});

describe('des combats entiers', () => {
  test('de 1 à 4 artisans : jamais plus de deux reconditionnés, des textes propres, des boutons justes à l\'écran, aucun avertissement', () => {
    const textes = new Set<string>(), lire = (...l: (string | null | undefined)[]) => { for (const t of l) if (t) textes.add(t.replace(/\u202F/g, '\u00A0')); };
    for (const n of [1, 2, 3, 4]) for (const graine of [1, 2]) {
      const e = combatDeBoss(FICHE, n, { graine }), sortis = new Set<string>();
      jouer(e, {
        tours: 2500, surveiller: (x, evs) => {
          verifierEtat(x, n + ' artisans, graine ' + graine);
          const dehors = monstres(x).filter(c => clair(c.nom).includes('reconditionné')), b = x.boss!, a = actif(x);
          for (const c of dehors) sortis.add(c.monstre!);
          assert.ok(dehors.length <= 2 && sortis.size <= 4 && dehors.every(c => c.sorts.length === 1));
          lire(b.consigne, ...b.jauges.flatMap(j => [j.nom, j.texte]), ...b.annonces.map(k => k.texte), ...x.sol.filter(o => o.quoi === 'case-speciale').map(o => o.texte), ...monstres(x).map(c => c.nom));
          for (const v of evs) lire(v.type === 'boss-effet' ? v.texte : v.type === 'degats' ? v.raison : null);
          if (a?.genre !== 'artisan') return;
          const boutons = combatPlus.actionsDuBoss(x as never, a.id);
          // L'écran les demande à la vue des artisans, où la mémoire du module est vide.
          assert.deepEqual(combatPlus.actionsDuBoss(combat.vuePour(x as never, 'artisans'), a.id), boutons);
          for (const q of boutons) lire(q.nom, q.texte, q.raison);
        }
      });
      assert.deepEqual([e.avertissements, !!e.resultat], [[], true]);
    }
    assert.ok(textes.size > 40, textes.size + ' textes lus');
    assert.deepEqual([...textes].flatMap(t => verifierTexte(t).map(d => t + ' : ' + d.message)), []);
  });
  test('reprise depuis le JSON à n\'importe quel tour : le même combat', () => {
    const e = combatDeBoss(FICHE, 3, { graine: 7 });
    let copie = JSON.parse(JSON.stringify(e)) as Etat;
    for (let i = 0; i < 90 && e.phase === 'combat'; i++) {
      ok(combat.iaJoue(e as never, actif(e)!.id));
      ok(combat.iaJoue(copie as never, actif(copie)!.id));
      assert.equal(JSON.stringify(copie), JSON.stringify(e));
      copie = JSON.parse(JSON.stringify(copie)) as Etat;
    }
  });
});

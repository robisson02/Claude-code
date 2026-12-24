// Le contenu de donnees/ passe dans le moteur : chaque monstre écrit joue un combat entier, chaque outil frappe, chaque pain nourrit.
// Les fiches de zone arrivent au fil du temps : ce fichier essaie toutes celles qui existent, sans en exiger aucune.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { beforeAll, describe, test } from 'vitest';
import { combat, coupDOutil, courbe } from '../../src/combat';
import { multiplicateurDeReference } from '../../src/combat/artisan';
import { contenuCourant } from '../../src/donnees';
import type { MonstreCombat } from '../../src/combat/types';
import type { ClasseId } from '../../src/types/commun';
import type { MonstreDef } from '../../src/types/contenu';
import { artisanType, brigade, combatDeBoss, toutInstaller } from './brigade';
import { C, chemin, clair, de, grille, jouer, jusqua, mk, ok, refusIntact, verifierEtat, type ArtisanBrut } from './fiches';

const present = existsSync(chemin('donnees/communs/sbires.json'));
const suite = present ? describe : describe.skip;
beforeAll(() => { if (present) toutInstaller(); });

const LIGNES = grille(16, 16).map((l, y) => [...l].map((ch, x) => ([[4, 7], [11, 7], [7, 5], [8, 10]].some(k => k[0] === x && k[1] === y) ? '#' : ch)).join(''));
const NORD = [[5, 3], [10, 3], [7, 2], [3, 4], [12, 4], [8, 3]] as [number, number][], SUD = [[6, 12], [9, 12], [4, 13], [11, 13]] as [number, number][];
const face = (A: ArtisanBrut[], M: MonstreCombat[], graine: number | string) => mk({
  lignes: LIGNES, graine, artisans: A.map((a, i) => ({ ...a, case: SUD[i]! })), prets: M.map((m, i) => ({ ...m, case: NORD[i]! })), departsA: SUD, departsM: NORD
});

suite('les monstres écrits', () => {
  const niveauDe = (d: MonstreDef, part: number) => Math.round(d.niveaux[0] + (d.niveaux[1] - d.niveaux[0]) * part);
  test('chaque sort de monstre respecte le format', () => {
    const fautes: string[] = [];
    for (const d of [...contenuCourant().monstres.values(), ...contenuCourant().boss.values()]) for (const s of d.sorts) fautes.push(...combat.verifierSort(s, { monstre: true, presence: false }).map(x => d.id + ' : ' + x));
    assert.deepEqual(fautes, []);
  });
  test('chacun joue un combat entier contre deux artisans, au bas, au milieu et au haut de ses niveaux', () => {
    const muets: string[] = [];
    for (const d of contenuCourant().monstres.values()) {
      // Un invité de boss tombe au premier coup : ici, il tient assez pour jouer.
      const lances = new Set<string>(), victuailles = Math.max(1, 1.2 / d.multiplicateurs.victuailles);
      for (const part of [0, 0.4, 1]) {
        const n = Math.max(1, niveauDe(d, part)), e = face(brigade(2, n), [0, 1].map(i => combat.instancierMonstre(d, n, d.id + i, { victuailles })), d.id + n);
        jouer(e, { tours: 3000, surveiller: (x, evs) => { verifierEtat(x, d.id + ' niveau ' + n); for (const l of de(evs, 'lancer')) if (l.id.startsWith(d.id)) lances.add(l.sortId); } });
        assert.equal(e.phase, 'fin', d.id);
        assert.deepEqual(e.avertissements, [], d.id + ' niveau ' + n);
      }
      // Sans aucun CM, c'est un figurant de boss (cocon, tas, tonneau…) : il ne joue jamais. Planté là et sans allonge, il attend qu'on vienne : l'essai de son boss s'en charge.
      if (!lances.size && d.cm && d.sorts.some(x => d.pas > 0 || x.rayon.max > 1)) muets.push(d.id);
    }
    assert.deepEqual(muets, [], 'ces monstres ne lancent jamais rien');
  });
});

suite('les boss écrits', () => {
  test('de 1 à 4 artisans, jusqu\'au bout, sans avertissement ni état incohérent ; repris du JSON, le même combat', () => {
    for (const boss of contenuCourant().boss.values()) for (let n = 1; n <= 4; n++) {
      const neuf = () => combatDeBoss(boss, n, { graine: boss.id + n }), ou = boss.id + ' à ' + n;
      let e = neuf();
      jouer(e, { tours: 4000, surveiller: x => verifierEtat(x, ou) });
      assert.equal(e.phase, 'fin', ou);
      // Une fiche dont le module n'est pas encore écrit donne un boss ordinaire.
      assert.deepEqual(e.avertissements.filter(a => !a.startsWith('Mécanique de boss inconnue')), [], ou);
      if (n % 2) continue;
      const fini = JSON.stringify(e);
      e = neuf();
      while (e.phase === 'combat') { e = JSON.parse(JSON.stringify(e)) as typeof e; ok(combat.iaJoue(e as never, combat.actif(e as never)!)); }
      assert.equal(JSON.stringify(e), fini, ou + ' : la reprise change le combat');
    }
  });
});

suite('les outils et les pains écrits', () => {
  test('chaque outil frappe autant de fois par tour que sa fiche le dit, à la hauteur de son niveau, dans les mains d\'un artisan ordinaire', () => {
    const outils = [...contenuCourant().objets.values()].filter(o => o.equipement?.outil?.attaque);
    assert.ok(outils.length > 0);
    for (const o of outils) {
      const attaque = coupDOutil(o), classe = (o.equipement!.outil as { classes?: ClasseId[] }).classes?.[0] ?? 'levainqueur', n = Math.max(o.niveau, attaque.niveau), r = Math.max(1, attaque.rayon.min);
      const sac = combat.instancierMonstre({ ...contenuCourant().monstres.values().next().value!, multiplicateurs: { victuailles: 50, degats: 1 }, conservation: {}, sorts: [] } as never, n, 'sac');
      const e = mk({ lignes: grille(12, 12), artisans: [{ id: 'a', classe, niveau: n, case: [5, 6], sorts: [attaque], equipement: { ouverture: 900, cm: 6, affinites: { [attaque.element]: Math.round(100 * multiplicateurDeReference(n) - 100) } } }], prets: [{ ...sac, case: [5, 6 - r] }] });
      jusqua(e, 'a');
      const evs = ok(combat.lancer(e as never, 'a', attaque.id, [5, 6 - r])), v = de(evs, 'degats')[0]!.valeur, D = courbe('D', n);
      assert.ok(v > 0.3 * attaque.cm * D / 4 && v < 1.6 * attaque.cm * D, o.id + ' : ' + v + ' pour D = ' + D);
      for (let i = 1; i < attaque.parTour; i++) ok(combat.lancer(e as never, 'a', attaque.id, [5, 6 - r]));
      refusIntact(e, () => combat.lancer(e as never, 'a', attaque.id, [5, 6 - r]), 'Plus de service pour ce tour');
    }
  });
  test('chaque pain rend ce qu\'il promet, trois repas par combat au plus', () => {
    const pains = [...contenuCourant().objets.values()].filter(o => o.consommable && o.consommable.usage !== 'hors-combat');
    assert.ok(pains.length > 0);
    const sac = Object.fromEntries(pains.map(p => [p.id, 3]));
    for (const p of pains) {
      const e = mk({ artisans: [{ ...artisanType('merlanceur', 200), id: 'a', controle: 'joueur', case: [5, 6], objets: sac }], monstres: [{ id: 'm', case: [5, 0], victuailles: 9999 }] }), a = C(e, 'a');
      jusqua(e, 'a');
      a.victuailles = 1;
      const prevu = combat.apercuObjet(e as never, 'a', p.id);
      ok(combat.utiliserObjet(e as never, 'a', p.id));
      assert.equal(a.victuailles, 1 + prevu.valeur, p.id);
      assert.ok(prevu.valeur >= 12, p.id);
    }
    const e = mk({ artisans: [{ ...artisanType('merlanceur', 200), id: 'a', controle: 'joueur', case: [5, 6], objets: sac }], monstres: [{ id: 'm', case: [5, 0], victuailles: 9999 }] });
    let repas = 0;
    for (const p of pains) { jusqua(e, 'a'); C(e, 'a').victuailles = 1; if (combat.utiliserObjet(e as never, 'a', p.id).ok) repas++; ok(combat.finDuTour(e as never, 'a')); }
    assert.equal(repas, Math.min(3, pains.length));
    jusqua(e, 'a');
    for (const b of combat.barre(e as never, 'a').filter(x => x.objet)) assert.equal(clair(b.raison ?? ''), 'Pas plus de 3 repas par combat');
  });
});

// L'ancien moteur (ancien/moteur/regles.js) et le nouveau jouent les mêmes combats : mêmes actions, mêmes tirages, même état.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { describe, test } from 'vitest';
import { CONST } from '../../src/combat';
import { M, R, contenuEssai, geler, grille, type Libre } from './ancien';
import { chemin } from './fiches';

const SOURCE = chemin('ancien/moteur/regles.js'), CLASSES = ['levainqueur', 'patissorcier', 'bouchevalier', 'fromagicien', 'merlanceur', 'traitreur', 'legumancien', 'pateladin'];

/** Générateur à part, pour choisir les actions sans toucher au hasard des combats. */
function tirage(graine: number): () => number {
  let a = graine >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), a | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
function charger(): Libre {
  const m: { exports: Libre } = { exports: {} };
  new Function('module', 'exports', 'require', readFileSync(SOURCE, 'utf8'))(m, m.exports, () => ({}));
  // La bible a relevé les plafonds : l'ancien moteur les reçoit pour comparer à armes égales.
  Object.assign(m.exports.CONST.PLAFONDS, CONST.PLAFONDS);
  return m.exports;
}

const trier = (l: Libre[]): Libre[] => l.map(x => JSON.stringify(x)).sort();
/** Ce que les deux états ont en commun. */
function etatCommun(e: Libre, neuf: boolean): Libre {
  return {
    phase: e.phase, manche: e.manche, alea: e.alea, frise: e.frise, indexActif: e.indexActif, chutes: e.chutes,
    combattants: e.combattants.map((c: Libre) => {
      const i = neuf ? c.interne : c;
      return {
        id: c.id, case: c.vivant ? c.case : null, orientation: c.orientation, vivant: c.vivant, victuailles: c.vivant ? c.victuailles : 0, max: c.victuaillesMax, entame: c.entame, cm: c.cm, pas: c.pas,
        // Le nouveau moteur compte les couches de Glaçage encore entières ; l'ancien ne les recomptait pas.
        etats: trier(c.etats.map((x: Libre) => [x.etat, x.tours, x.etat === 'nappe' ? 0 : x.couches, x.source])), bonus: trier(c.bonus.map((x: Libre) => [x.carac, x.valeur, x.tours])),
        boucliers: c.boucliers.map((x: Libre) => [x.restant, x.tours]), relances: c.relances, retraits: i.retraits, attente: i.attente, cmEnPlus: i.cmEnPlus, lances: i.tour.lances
      };
    }),
    sol: e.sol.map((o: Libre) => [o.quoi, o.case, o.reste, o.poseur, o.renfort]),
    commande: e.commande && [e.commande.choisie, e.commande.respectee, e.commande.prochain]
  };
}
/** Suite des événements, sans les champs propres à l'un ou à l'autre. */
const suite = (evs: Libre[]): string[] => evs.map(v => [v.type === 'pain' ? 'objet' : v.type, v.id ?? '', v.cible ?? '', v.valeur ?? '', v.absorbe ?? '', v.perdu ?? '', v.quoi ?? '', v.etat ?? '', v.n ?? '', v.maitre === true ? 'maitre' : '', v.case ? v.case.join() : ''].join('|'));

describe.skipIf(!existsSync(SOURCE))('ancien et nouveau moteur', () => {
  contenuEssai();
  const vieux = existsSync(SOURCE) ? charger() : null;
  const grimoire = Object.fromEntries(CLASSES.map(c => [c, JSON.parse(readFileSync(chemin('ancien/verif/grimoire/' + c + '.json'), 'utf8')) as Libre[]]));

  /** Un combat au hasard, joué sur les deux moteurs. Renvoie le nombre d'actions comparées. */
  function comparer(graine: number, actions: number): number {
    const r = tirage(graine), n = (a: number, b: number) => a + Math.floor(r() * (b - a + 1)), un = <T>(l: T[]): T => l[Math.floor(r() * l.length)]!;
    const L = n(8, 14), H = n(8, 14), lignes = grille(L, H).map(l => [...l].map(ch => (r() < 0.08 ? '#' : r() < 0.05 ? '~' : ch)).join(''));
    const sol: [number, number][] = [];
    lignes.forEach((l, y) => [...l].forEach((ch, x) => { if (ch === '.') sol.push([x, y]); }));
    const prendre = (): [number, number] => sol.splice(Math.floor(r() * sol.length), 1)[0]!;
    const artisans = Array.from({ length: n(1, 3) }, (_, i) => {
      const classe = un(CLASSES), niveau = un([1, 6, 20, 34, 60, 81, 120, 200]);
      const sorts = grimoire[classe]!.map((p: Libre) => (r() < 0.5 ? p.base : p.declinaison)).filter((s: Libre) => s.niveau <= niveau);
      return { id: 'a' + i, nom: 'a' + i, classe, niveau, case: prendre(), sorts, equipement: { cm: n(0, 6), pas: n(0, 3), rayon: n(0, 3), levure: n(0, 60), coupDeMaitre: n(0, 60), victuailles: un([0, 0, 300]), affinites: { F: n(0, 90), S: n(0, 90) } } };
    });
    const monstres = Array.from({ length: n(2, 4) }, (_, i) => {
      const classe = un(CLASSES), f = M.fiche(un(['grumeau', 'mie-tron', 'grumeau-chef']));
      return { ...f, id: 'm' + i, nom: 'm' + i, niveau: n(1, 200), victuailles: un([12, 40, 120, 400, 900]), cm: n(6, 12), pas: n(2, 6), rayon: n(0, 3), case: prendre(), sorts: [...f.sorts, ...grimoire[classe]!.slice(0, n(1, 12)).map((p: Libre) => ({ ...p.base, niveau: 1 }))] };
    });
    const copie = <T>(o: T): T => JSON.parse(JSON.stringify(o)) as T, def = { carte: { nom: '', lignes, departs: [{ artisans: [], monstres: [] }] }, graine, artisans, monstres, options: { commande: un(['aucune', 'auto', 'sans-sel', 'fait-main', 'a-la-chaine', 'sans-contact', 'une-seule-cuisson', 'plan-de-travail', 'service-en-salle']) } };
    // L'ancien verificateur refuse les mêmes sorts : un monstre peut porter des sorts d'artisan ici.
    const A = vieux.creerCombat(copie(def)), B = R.creerCombat(copie(def));
    const memes = (quoi: string, x: Libre, y: Libre) => {
      assert.equal(y.ok, x.ok, quoi + ' : ' + x.raison + ' / ' + y.raison);
      if (!x.ok) assert.equal(y.raison, x.raison, quoi); else assert.deepEqual(suite(y.evenements), suite(x.evenements), quoi);
      assert.deepEqual(etatCommun(B, true), etatCommun(A, false), quoi);
    };
    memes('commencer', vieux.commencer(A), R.commencer(B));
    let faits = 0;
    for (; faits < actions && A.phase === 'combat'; faits++) {
      const c = vieux.actif(A), ou = 'graine ' + graine + ', action ' + faits + ' (' + c.id + ')', d = r();
      if (d < 0.14) { memes(ou + ' fin du tour', vieux.finDuTour(A, c.id), R.finDuTour(B, c.id)); continue; }
      if (d < 0.4) {
        const p = vieux.deplacementsPossibles(A, c.id), q = R.deplacementsPossibles(B, c.id);
        assert.deepEqual(trier(q.map((x: Libre) => [x.case, x.cout, x.pasRestants, x.cmRestants])), trier(p.map((x: Libre) => [x.case, x.cout, x.pasRestants, x.cmRestants])), ou);
        const cs = p.length && r() < 0.95 ? un<Libre>(p).case : [n(-1, L), n(-1, H)];
        memes(ou + ' vers ' + cs, vieux.deplacer(A, c.id, cs), R.deplacer(B, c.id, cs));
        continue;
      }
      if (d < 0.43 && c.genre === 'artisan') { memes(ou + ' Pain', vieux.utiliserPainDeRoute(A, c.id), R.utiliserPainDeRoute(B, c.id)); continue; }
      const prets = vieux.barre(A, c.id).filter((s: Libre) => s.disponible);
      const s = prets.length && r() < 0.95 ? un<Libre>(prets).id : c.sorts.length ? un<Libre>(c.sorts).id : 'rien';
      const V = vieux.casesVisables(A, c.id, s), W = R.casesVisables(B, c.id, s);
      const lire = (x: Libre) => trier((x.cases ?? []).filter((k: Libre) => k.visable).map((k: Libre) => k.case));
      assert.deepEqual(lire(W), lire(V), ou + ' cases de ' + s);
      const bonnes = (V.cases ?? []).filter((k: Libre) => k.visable), cs = bonnes.length && r() < 0.95 ? un<Libre>(bonnes).case : [n(0, L - 1), n(0, H - 1)];
      if (r() < 0.25) {
        const p = vieux.apercuSort(A, c.id, s, cs), q = R.apercuSort(B, c.id, s, cs), dg = (x: Libre) => trier((x.cibles ?? []).map((k: Libre) => [k.id, k.degats && [k.degats.min, k.degats.max], k.soin && [k.soin.min, k.soin.max], k.tombe ?? null]));
        assert.equal(!!q.ok, !!p.ok, ou + ' aperçu de ' + s);
        if (p.ok) assert.deepEqual(dg(q), dg(p), ou + ' aperçu de ' + s + ' sur ' + cs);
      }
      const avant = geler(B), x = vieux.lancer(A, c.id, s, cs), y = R.lancer(B, c.id, s, cs);
      if (!y.ok) assert.equal(geler(B), avant, ou + ' : un refus a changé l\'état');
      memes(ou + ' ' + s + ' sur ' + cs, x, y);
    }
    return faits;
  }
  for (let lot = 0; lot < 6; lot++) test('60 combats au hasard, lot ' + (lot + 1), () => {
    let total = 0;
    for (let g = 1; g <= 60; g++) total += comparer(lot * 1000 + g, 90);
    assert.ok(total > 600, String(total));
  });
});

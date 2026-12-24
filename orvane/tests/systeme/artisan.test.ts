// L'artisan : création, caractéristiques et leur provenance, points, expérience, sorts, préparation au combat.
import { beforeEach, describe, expect, it } from 'vitest';
import { systeme } from '../../src/systeme';
import { combat } from '../../src/combat';
import { CONST } from '../../src/combat/constantes';
import { D, installer } from '../../src/donnees';
import { construire } from '../../src/donnees/charge';
import { ELEMENTS } from '../../src/types/commun';
import type { Artisan, Compte, InstanceObjet } from '../../src/types/etat';
import { aller, clair, creer, donner, entendu, fichiers, ok, preparer, refus } from './contenu';

let compte: Compte, a: Artisan;
beforeEach(() => { compte = preparer(); a = creer(compte); });
const carac = () => systeme.caracteristiques(a);
/** Victuailles d'un artisan nu, selon les règles du moteur. */
const nues = (niveau: number) => CONST.VICTUAILLES.base + CONST.VICTUAILLES.parNiveau * niveau;
/** Porte un objet dont on choisit le jet. */
const porter = (ref: string, stats?: InstanceObjet['stats'], emplacement?: Parameters<typeof systeme.equiper>[2]) => {
  const o = systeme.tirerObjet(ref, 1);
  if (stats) o.stats = stats;
  systeme.ajouterObjet(a, o);
  return systeme.equiper(a, o.uid, emplacement);
};
/** La somme des provenances d'une valeur. */
const somme = (cle: string) => Object.values(carac().detail[cle]!).reduce((s, v) => s + v, 0);

describe('création', () => {
  it('donne l\'outil et le tablier de sa classe, trois Pains de route, et commence au village de départ', () => {
    expect(a).toMatchObject({ nom: 'Mie', classe: 'levainqueur', niveau: 1, xp: 0, ble: 0 });
    expect(a.equipement.outil?.ref).toBe('pelle');
    expect(a.equipement.tablier?.ref).toBe('tablier-simple');
    expect(systeme.compter(a, 'pain-de-route')).toBe(3);
    expect(a.position.carte).toBe('prairie.village');
    expect(a.victuailles).toBe(carac().victuaillesMax);
    expect(compte.brigade).toEqual([a.id]);
    expect(systeme.artisanActif(compte)).toBe(a);
  });
  it('commence à l\'Astrelier s\'il existe', () => {
    compte = preparer(f => {
      const z = structuredClone(f['zones/caverne/zone.json']) as { id: string; niveaux: unknown; donjons: string[]; cartes: { id: string }[] };
      Object.assign(z, { id: 'astrelier', niveaux: null, donjons: [] });
      for (const c of z.cartes) c.id = c.id.replace('caverne', 'astrelier');
      f['zones/astrelier/zone.json'] = z;
    });
    expect(creer(compte).position.carte).toBe('astrelier.camp');
  });
  it('sans aucun contenu, l\'artisan existe quand même', () => {
    installer(construire({}));
    const b = creer(compte, { nom: 'Seul' });
    expect(systeme.caracteristiques(b).victuaillesMax).toBeGreaterThan(0);
    expect(systeme.preparerCombat(b, 'joueur').sorts).toHaveLength(1);
    expect(systeme.xpNiveau(200)).toBeGreaterThan(systeme.xpNiveau(199));
  });
  it('cinq artisans au plus, avec une raison polie ensuite', () => {
    for (const nom of ['B', 'C', 'D', 'E']) creer(compte, { nom });
    expect(refus(systeme.peutCreerArtisan(compte))).toMatch(/5/);
    expect(new Set(compte.artisans.map(x => x.id)).size).toBe(5);
  });
  it('nettoie les noms : espaces, longueur, vide', () => {
    expect(creer(compte, { nom: '  Jean   Bon  ' }).nom).toBe('Jean Bon');
    expect(creer(compte, { nom: 'x'.repeat(80) }).nom.length).toBeLessThanOrEqual(20);
    expect(creer(compte, { nom: '   ' }).nom.length).toBeGreaterThan(0);
  });
  it('supprimer un artisan garde la brigade et le meneur d\'accord', () => {
    const b = creer(compte, { nom: 'Praline' }), c = creer(compte, { nom: 'Noix' });
    ok(systeme.definirBrigade(compte, [b.id, a.id, c.id]));
    expect(systeme.artisanActif(compte)).toBe(b);
    ok(systeme.supprimerArtisan(compte, b.id));
    expect(compte.artisans).toEqual([a, c]);
    expect(compte.brigade).toEqual([a.id, c.id]);
    expect(systeme.artisanActif(compte)).toBe(a);
  });
});

describe('caractéristiques', () => {
  it('au niveau 1, nu : les valeurs de départ du moteur, 6 CM et 3 Pas', () => {
    for (const p of ['outil', 'tablier'] as const) ok(systeme.desequiper(a, p));
    const c = carac();
    expect(c).toMatchObject({ niveau: 1, victuaillesMax: nues(1), cm: 6, pas: 3, capital: { disponible: 0, utilise: 0, reste: 0 } });
    for (const e of ELEMENTS) expect(c.affinites[e]).toBe(0);
  });
  it('compte le jet réel, les épices, les points et la panoplie, chacun à sa source', () => {
    a.niveau = 21;
    ok(systeme.placerPoint(a, 'T', 40));
    ok(systeme.placerPoint(a, 'victuailles', 10));
    ok(porter('toque-paille', { T: 21, victuailles: 17 }));
    a.equipement.toque!.epices = [{ carac: 'T', valeur: 3 }];
    ok(porter('sabots-paille', { T: 15 }));
    const pelle = systeme.statsObjet(a.equipement.outil!).T!, tablier = systeme.statsObjet(a.equipement.tablier!).victuailles!, c = carac();
    expect(c.detail.T).toEqual({ base: 0, points: 40, equipement: 21 + 3 + 15 + pelle, panoplies: 10 });
    expect(c.affinites.T).toBe(40 + 21 + 3 + 15 + pelle + 10);
    expect(c.detail.victuailles).toMatchObject({ base: nues(21), points: 20, equipement: 17 + tablier });
    expect(c.victuaillesMax).toBe(nues(21) + 20 + 17 + tablier);
  });
  it('chaque total est la somme de ses provenances (hors plafonds)', () => {
    a.niveau = 60;
    ok(systeme.placerPoint(a, 'T', 80));
    ok(systeme.placerPoint(a, 'E', 53));
    for (const ref of ['toque-paille', 'sabots-paille', 'bague-paille', 'medaille-terroir', 'mulotin', 'anneau-sel']) ok(porter(ref));
    const c = carac();
    for (const e of ELEMENTS) expect(somme(e), e).toBe(c.affinites[e]);
    for (const k of ['ouverture', 'rideau', 'fauxFuyant', 'levure', 'rayon', 'coupDeMaitre', 'remontant', 'savoirFaire', 'ristourne'] as const) expect(somme(k), k).toBe(c.carac[k]);
    expect(somme('victuailles')).toBe(c.victuaillesMax);
    expect(somme('cm')).toBe(c.cm);
    expect(somme('pas')).toBe(c.pas);
  });
  it('un plafond s\'applique au total, la provenance reste entière', () => {
    a.niveau = 200;
    a.equipement.toque = { uid: 'x', ref: 'grande-toque', n: 1, stats: { T: 30, levure: 6 }, epices: [{ carac: 'conservationF', valeur: 95 }] };
    const c = carac();
    expect(c.conservation.F).toBeLessThan(95);
    expect(c.detail.conservationF!.equipement).toBe(95);
  });
  it('un plat augmente une caractéristique pendant un temps', () => {
    const avant = carac().carac.levure;
    donner(a, 'soupe');
    ok(systeme.utiliserObjet(compte, a, 'soupe'));
    expect(carac().carac.levure).toBe(avant + 10);
    expect(carac().detail.levure).toMatchObject({ repas: 10 });
    systeme.avancerTemps(compte, 599);
    expect(carac().carac.levure).toBe(avant + 10);
    systeme.avancerTemps(compte, 2);
    expect(carac().carac.levure).toBe(avant);
  });
});

describe('points', () => {
  beforeEach(() => { a.niveau = 41; });
  it('1 point jusqu\'à 80, 2 jusqu\'à 160, 3 ensuite', () => {
    expect(carac().capital).toEqual({ disponible: 200, utilise: 0, reste: 200 });
    ok(systeme.placerPoint(a, 'F', 80));
    expect(carac().capital.reste).toBe(120);
    expect(systeme.coutPoints(a, 'F', 1)).toBe(2);
    ok(systeme.placerPoint(a, 'F', 60));
    expect(carac().capital).toEqual({ disponible: 200, utilise: 200, reste: 0 });
    a.niveau = 200;
    ok(systeme.placerPoint(a, 'F', 20));
    expect(systeme.coutPoints(a, 'F', 1)).toBe(3);
    expect(a.capital.affinites.F).toBe(160);
  });
  it('refuse ce qui dépasse, sans rien changer', () => {
    ok(systeme.placerPoint(a, 'F', 80));
    const avant = JSON.stringify(a.capital);
    expect(refus(systeme.placerPoint(a, 'F', 61))).toMatch(/122 points.*120/);
    for (const n of [0, -5, 1.5, NaN, Infinity]) expect(refus(systeme.placerPoint(a, 'F', n))).toMatch(/quantité/);
    expect(refus(systeme.placerPoint(a, 'X' as 'F', 1))).toMatch(/points/);
    expect(JSON.stringify(a.capital)).toBe(avant);
    expect(systeme.pointsPossibles(a, 'F')).toBe(60);
    expect(systeme.pointsPossibles(a, 'victuailles')).toBe(120);
  });
  it('les reprendre est gratuit et les rend tous', () => {
    ok(systeme.placerPoint(a, 'S', 100));
    systeme.reprendrePoints(a);
    expect(carac().capital.reste).toBe(200);
  });
  it('un point en Victuailles en donne deux ; qui était au plus haut le reste', () => {
    a.victuailles = carac().victuaillesMax;
    const avant = a.victuailles;
    ok(systeme.placerPoint(a, 'victuailles', 10));
    expect(a.victuailles).toBe(avant + 20);
    systeme.reprendrePoints(a);
    expect(a.victuailles).toBe(avant);
    a.victuailles = 30;
    ok(systeme.placerPoint(a, 'victuailles', 10));
    expect(a.victuailles).toBe(30);
  });
  it('« Répartir pour moi » place tout : l\'élément de ses sorts, et de quoi tenir debout', () => {
    systeme.repartir(a);
    const { T, ...autres } = a.capital.affinites;
    expect(T).toBeGreaterThanOrEqual(80);
    expect(Object.values(autres)).toEqual([0, 0, 0, 0]);
    expect(a.capital.victuailles).toBeGreaterThan(20);
    expect(carac().capital.reste).toBe(0);
    const fois = JSON.stringify(a.capital);
    systeme.repartir(a);
    expect(JSON.stringify(a.capital)).toBe(fois);
  });
  it('« Répartir pour moi » garde l\'équilibre à tous les niveaux : jamais tout dans les coups, jamais tout dans les Victuailles', () => {
    const part = (niveau: number): number => { a.niveau = niveau; systeme.repartir(a); return a.capital.victuailles / (5 * (niveau - 1)); };
    for (const n of [10, 40, 80, 120, 160, 200]) { expect(part(n), `niveau ${n}`).toBeGreaterThan(0.15); expect(part(n), `niveau ${n}`).toBeLessThan(0.6); }
  });
  it('« Répartir » suit les déclinaisons choisies', () => {
    a.niveau = 199;
    for (let i = 1; i <= 15; i++) ok(systeme.choisirSort(a, i, 'declinaison'));
    systeme.repartir(a);
    expect(a.capital.affinites.F).toBeGreaterThan(150);
    expect(a.capital.affinites.T).toBe(0);
  });
  it('« Choisir pour moi » prend les versions de l\'élément où sont les points', () => {
    ok(systeme.placerPoint(a, 'F', 50));
    const sorts = () => systeme.sortsEquipes(a).filter(s => s.element === 'F').length, avant = sorts(), dits = entendu['artisan:change']!.length;
    const r = systeme.choisirSorts(a);
    expect(entendu['artisan:change'], 'un seul signal pour tous les sorts').toHaveLength(dits + 1);
    expect(r.element).toBe('F');
    expect(r.changes).toBeGreaterThan(0);
    expect(sorts()).toBe(avant + r.changes);
    expect(systeme.choisirSorts(a)).toEqual({ element: 'F', changes: 0 });
    systeme.reprendrePoints(a);
    ok(systeme.placerPoint(a, 'T', 50));
    systeme.choisirSorts(a);
    expect(sorts()).toBe(avant);
  });
});

describe('expérience', () => {
  it('monte de plusieurs niveaux d\'un coup et annonce une seule fois', () => {
    const r = systeme.gagnerXp(compte, a, systeme.xpNiveau(7) - 1);
    expect(r.niveaux).toBe(5);
    expect(a.niveau).toBe(6);
    expect(r.points).toBe(25);
    expect(r.sorts.map(s => s.id)).toEqual(['levainqueur.sort-2']);
    expect(entendu['niveau:gagne']).toHaveLength(1);
    expect(a.victuailles).toBe(carac().victuaillesMax);
    expect(systeme.gagnerXp(compte, a, 1).niveaux).toBe(1);
  });
  it('s\'arrête net au niveau 200', () => {
    expect(systeme.gagnerXp(compte, a, 1e15).niveaux).toBe(199);
    expect(a.niveau).toBe(200);
    expect(a.xp).toBe(systeme.xpNiveau(200));
    expect(carac().capital.disponible).toBe(995);
    expect(systeme.progresNiveau(a)).toMatchObject({ part: 1 });
    expect(systeme.gagnerXp(compte, a, 500)).toEqual({ niveaux: 0, sorts: [], points: 0 });
  });
  it('ignore les valeurs folles', () => {
    for (const x of [NaN, -100, Infinity, 0]) systeme.gagnerXp(compte, a, x);
    expect(a).toMatchObject({ niveau: 1, xp: 0 });
  });
  it('la courbe du jeu l\'emporte sur la formule de secours', () => {
    const secours = systeme.xpNiveau(3);
    compte = preparer(f => { f['communs/courbes.json'] = { NIVEAU: Array.from({ length: 201 }, () => 100) }; });
    expect(systeme.xpNiveau(3)).toBe(200);
    expect(secours).not.toBe(200);
    expect(systeme.xpNiveau(1)).toBe(0);
    for (let n = 1; n < 200; n++) expect(systeme.xpNiveau(n + 1)).toBeGreaterThan(systeme.xpNiveau(n));
  });
});

describe('sorts', () => {
  it('se débloquent avec le niveau, la déclinaison ensuite', () => {
    a.niveau = 11;
    const l = systeme.sortsConnus(a);
    expect(l).toHaveLength(16);
    expect(l.filter(s => s.debloque).map(s => s.emplacement)).toEqual([1, 2, 3]);
    expect(l.filter(s => s.declinaisonDebloquee).map(s => s.emplacement)).toEqual([1]);
    expect(refus(systeme.choisirSort(a, 2, 'declinaison'))).toMatch(/niveau 16/);
    expect(refus(systeme.choisirSort(a, 9, 'base'))).toMatch(/niveau 41/);
    expect(refus(systeme.choisirSort(a, 99, 'base'))).toMatch(/existe pas/);
    ok(systeme.choisirSort(a, 1, 'declinaison'));
    expect(systeme.sortsEquipes(a).map(s => s.id)).toEqual(['levainqueur.autre-1', 'levainqueur.sort-2', 'levainqueur.sort-3']);
  });
  it('le chef-d\'œuvre demande la dernière quête de classe', () => {
    a.niveau = 200;
    expect(systeme.sortsEquipes(a)).toHaveLength(15);
    expect(refus(systeme.choisirSort(a, 16, 'base'))).toMatch(/quête/);
    a.quetes['q-chef'] = { etat: 'faite', etape: '', compteurs: [] };
    expect(systeme.sortsEquipes(a)).toHaveLength(16);
    const b = creer(compte, { nom: 'Praline', classe: 'patissorcier', niveau: 200 });
    expect(systeme.sortsEquipes(b), 'sans quête prévue pour sa classe').toHaveLength(16);
  });
  it('la barre garde l\'ordre du joueur, même quand un sort change ou qu\'un objet manque', () => {
    a.niveau = 16;
    donner(a, 'sirop');
    ok(systeme.rangerBarre(a, ['levainqueur.sort-3', '', 'sirop', 'levainqueur.sort-1']));
    expect(systeme.barre(a).slice(0, 4)).toEqual(['levainqueur.sort-3', '', 'sirop', 'levainqueur.sort-1']);
    ok(systeme.choisirSort(a, 1, 'declinaison'));
    expect(systeme.barre(a)[3]).toBe('levainqueur.autre-1');
    systeme.retirerObjet(a, 'sirop', 1);
    expect(systeme.barre(a)[2]).toBe('sirop');
    expect(refus(systeme.rangerBarre(a, ['levainqueur.sort-3', 'levainqueur.sort-3']))).toMatch(/deux fois/);
  });
});

describe('préparation au combat', () => {
  it('donne au moteur un artisan complet, et le moteur l\'accepte', () => {
    a.niveau = 12;
    systeme.repartir(a);
    donner(a, 'pain-de-route', 20);
    donner(a, 'sirop', 5);
    donner(a, 'soupe', 2);
    const p = systeme.preparerCombat(a, 'joueur'), c = carac();
    expect(p).toMatchObject({ id: a.id, nom: 'Mie', classe: 'levainqueur', niveau: 12, victuaillesMax: c.victuaillesMax, cm: c.cm, pas: c.pas, affinites: c.affinites, controle: 'joueur' });
    expect(p.objets).toEqual({ 'pain-de-route': 3, sirop: 1 });
    expect(p.sorts[0]!.id).toMatch(/pelle/);
    expect(p.sorts).toHaveLength(4);
    const etat = combat.creerCombat({ carte: { nom: 'Pré', lignes: Array<string>(12).fill('.'.repeat(12)), departs: [{ artisans: [[5, 9]], monstres: [[5, 3]] }] }, artisans: [p], monstres: [combat.instancierMonstre(D.monstre('mulot'), 1, 'm')], graine: 1, options: {} });
    ok(combat.commencer(etat) as { ok: boolean });
    expect(combat.trouver(etat, a.id)).toMatchObject({ victuaillesMax: c.victuaillesMax, cm: c.cm });
  });
  it('sans outil, l\'artisan se bat à mains nues', () => {
    ok(systeme.desequiper(a, 'outil'));
    expect(clair(systeme.preparerCombat(a, 'ia').sorts[0]!.nom)).toMatch(/ains nues/);
  });
  it('ne partage rien avec la sauvegarde', () => {
    const p = systeme.preparerCombat(a, 'joueur'), avant = JSON.stringify(a);
    p.affinites.T = 9999; p.carac.levure = 9999; p.objets['pain-de-route'] = 0;
    expect(JSON.stringify(a)).toBe(avant);
  });
});

describe('brigade', () => {
  it('le premier mène ; quatre au plus ; pas d\'inconnu ni de double', () => {
    const l = [a, ...['B', 'C', 'D', 'E'].map(nom => creer(compte, { nom }))];
    ok(systeme.definirBrigade(compte, l.slice(1, 5).map(x => x.id)));
    expect(systeme.brigade(compte)).toEqual(l.slice(1, 5));
    expect(systeme.artisanActif(compte)).toBe(l[1]);
    refus(systeme.definirBrigade(compte, l.map(x => x.id)));
    refus(systeme.definirBrigade(compte, []));
    refus(systeme.definirBrigade(compte, ['inconnu']));
    expect(systeme.brigade(compte)).toEqual(l.slice(1, 5));
  });
  it('mener change de meneur ; l\'équipier rejoint la brigade là où elle est', () => {
    const b = creer(compte, { nom: 'Praline' });
    aller(a, 'prairie.champ', [4, 4]);
    ok(systeme.definirBrigade(compte, [a.id, b.id]));
    expect(b.position.carte).toBe('prairie.champ');
    ok(systeme.mener(compte, b.id));
    expect(systeme.artisanActif(compte)).toBe(b);
    expect(compte.brigade[0]).toBe(b.id);
  });
});
it('le monde d\'essai a bien ses fichiers', () => { expect(Object.keys(fichiers()).length).toBeGreaterThan(20); });

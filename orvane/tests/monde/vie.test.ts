// La vie des cartes (BIBLE §5) : groupes de monstres, Arrivage, réapparition, cartes envahies, donjons, difficulté, récoltes, heure.
import { beforeEach, describe, expect, it } from 'vitest';
import type { Contenu } from '../../src/donnees/charge';
import { D } from '../../src/donnees';
import { monde } from '../../src/monde';
import { creerAlea } from '../../src/noyau/alea';
import { systeme } from '../../src/systeme';
import type { Case } from '../../src/types/commun';
import type { BossDef, MonstreDef } from '../../src/types/contenu';
import type { Compte, EtatGroupe } from '../../src/types/etat';
import { cle, compteDe, compteHabille, installerEssai } from './outils';

const ZONES = ['pres', 'etal', 'foret'], cartesDe = (zone: string) => monde.toutesLesCartes().filter(c => c.zone === zone);
const especes = (g: EtatGroupe) => g.membres.map(m => m.monstre.split('-').slice(1).join('-'));
/** Le même monde vu à beaucoup d'instants : autant de tirages. */
function tirages(n: number, niveaux: number[], cartes: string[], preparer?: (c: Compte) => void): EtatGroupe[] {
  const out: EtatGroupe[] = [];
  for (let k = 0; k < n; k++) { const c = compteDe(...niveaux); c.monde.temps = 5000 + k * 977; preparer?.(c); for (const id of cartes) out.push(...monde.groupes(c, id)); }
  return out;
}

describe('les groupes d\'une carte', () => {
  beforeEach(() => { installerEssai(ZONES); });

  it('sont 2 à 4 dans la nature, moins devant un donjon, aucun au village', () => {
    const attendus: Record<string, [number, number]> = { sauvage: [2, 4], 'entree-donjon': [1, 2], remarquable: [1, 3], village: [0, 0], interieur: [0, 0] };
    for (const c of [...cartesDe('pres'), ...cartesDe('foret')].filter(k => attendus[k.role])) {
      const l = monde.groupes(compteDe(16), c.id), maisons = monde.carte(c.id).groupes.map(g => cle(g.maison));
      expect(l.length, c.id).toBeGreaterThanOrEqual(attendus[c.role]![0]);
      expect(l.length, c.id).toBeLessThanOrEqual(attendus[c.role]![1]);
      expect(new Set(l.map(g => cle(g.case))).size).toBe(l.length);
      expect(new Set(l.map(g => g.uid)).size).toBe(l.length);
      for (const g of l) { expect(maisons).toContain(cle(g.case)); expect(g.membres.length).toBeGreaterThan(0); expect(g.revient).toBeUndefined(); }
    }
    // Grand-Étal, ville neutre, n'a de monstres nulle part
    for (const c of cartesDe('etal').filter(k => k.role !== 'salle' && k.role !== 'boss')) expect(monde.groupes(compteDe(16), c.id)).toEqual([]);
  });

  it('restent les mêmes tant qu\'on n\'y touche pas, et sont gardés dans le compte', () => {
    const c = compteDe(16), avant = structuredClone(monde.groupes(c, 'pres.carte-1'));
    c.monde.temps += 400;
    expect(monde.groupes(c, 'pres.carte-1')).toEqual(avant);
    expect(c.monde.groupes['pres.carte-1']).toEqual(avant);
    // Une partie enregistrée puis rouverte retrouve les mêmes
    expect(monde.groupes(JSON.parse(JSON.stringify(c)) as Compte, 'pres.carte-1')).toEqual(avant);
  });

  it('sont dans les niveaux de la zone, et de chaque monstre', () => {
    for (const zone of ['pres', 'foret']) {
      const [min, max] = D.zone(zone).niveaux!, l = [1, 4].flatMap(n => tirages(12, new Array<number>(n).fill(20), cartesDe(zone).map(c => c.id).filter(id => !/salle|boss/.test(id))));
      expect(l.length).toBeGreaterThan(200);
      for (const g of l) for (const m of g.membres) {
        const [a, b] = D.monstre(m.monstre).niveaux;
        expect(m.niveau).toBeGreaterThanOrEqual(Math.max(a, min)); expect(m.niveau).toBeLessThanOrEqual(Math.min(b, max));
      }
    }
  });

  const niveau = (id: string) => { const l = tirages(60, [16], [id]).flatMap(g => g.membres.map(m => m.niveau)); return l.reduce((s, x) => s + x, 0) / l.length; };
  it('sont plus forts vers le donjon que près du village', () => {
    // Le village des Prés est au milieu, le donjon au sud-ouest : la carte 7 est plus haute que la carte 3, à l'opposé
    expect(niveau('pres.carte-7')).toBeGreaterThan(niveau('pres.carte-3') + 0.5);
  });

  it('montent avec la marche depuis le village quand la zone n\'a pas de place sur la grande carte', () => {
    installerEssai(['centrale', 'fournil']);
    // Le village est la carte 3 : la 2 est juste après, la 4 à trois cartes, la 7 à quatre ; le donjon est sur la 9
    const [pres, loin, bout, donjon] = [2, 4, 7, 9].map(k => niveau(`fournil.carte-${k}`)) as [number, number, number, number];
    expect(loin).toBeGreaterThan(pres + 0.5); expect(bout).toBeGreaterThan(loin); expect(donjon).toBeGreaterThan(bout);
  });

  it('suivent la plage que la fiche donne à la carte', () => {
    installerEssai(ZONES, c => { const { carte } = c.cartes.get('pres.carte-7')!; carte.groupes = { nombre: [2, 4], niveaux: [14, 15] }; for (const m of c.monstres.values()) if (m.zone === 'pres') m.niveaux = [1, 40]; });
    const vus = new Set([1, 4].flatMap(n => tirages(30, new Array<number>(n).fill(16), ['pres.carte-7'])).flatMap(g => g.membres.map(m => m.niveau)));
    expect([...vus].sort()).toEqual([14, 15]);
  });

  it('grandissent avec la brigade, sans dépasser six monstres', () => {
    const cartes = ['pres.carte-1', 'pres.carte-2', 'foret.carte-1', 'foret.carte-3'], moyennes: number[] = [];
    [[1, 3], [3, 5], [4, 6], [5, 6]].forEach(([min, max], k) => {
      const l = tirages(25, new Array<number>(k + 1).fill(18), cartes).map(g => g.membres.length);
      expect(Math.min(...l)).toBeGreaterThanOrEqual(min!); expect(Math.max(...l)).toBeLessThanOrEqual(max!);
      moyennes.push(l.reduce((s, x) => s + x, 0) / l.length);
    });
    for (let k = 1; k < 4; k++) expect(moyennes[k]!).toBeGreaterThan(moyennes[k - 1]!);
  });

  it('se remettent à jour dans une partie commencée avant un changement du contenu, sans perdre leur Arrivage', () => {
    const c = compteDe(16), avant = structuredClone(monde.groupes(c, 'pres.carte-7')), partie = JSON.parse(JSON.stringify(c)) as Compte;
    // La fiche donne maintenant une plage à la carte : les groupes gardés dans la partie étaient trop forts
    installerEssai(ZONES, k => { k.cartes.get('pres.carte-7')!.carte.groupes = { nombre: [2, 4], niveaux: [13, 13] }; for (const m of k.monstres.values()) if (m.zone === 'pres') m.niveaux = [1, 40]; });
    const apres = structuredClone(monde.groupes(partie, 'pres.carte-7'));
    expect(avant.some(g => g.membres.some(m => m.niveau > 13))).toBe(true);
    expect(apres.map(g => [g.uid, g.depuis])).toEqual(avant.map(g => [g.uid, g.depuis]));
    expect(new Set(apres.flatMap(g => g.membres.map(m => m.niveau)))).toEqual(new Set([13]));
    // Et on n'y touche plus ensuite
    expect(monde.groupes(partie, 'pres.carte-7')).toEqual(apres);
  });

  it('rentrent chez eux quand la carte a été refaite, mais se promènent librement autour', () => {
    const c = compteDe(16), carte = monde.carte('pres.carte-7'), g = monde.groupes(c, carte.id)[0]!, place = carte.groupes.find(p => p.uid === g.uid.split('.')[0])!;
    const loin = (q: Case) => Math.abs(q[0] - place.maison[0]) + Math.abs(q[1] - place.maison[1]), cases = carte.terrain.flatMap((l, y) => l.flatMap((t, x) => (t === 'sol' ? [[x, y] as Case] : [])));
    const aCote = cases.find(q => loin(q) === place.rayon)!, auBout = cases.find(q => loin(q) > 15)!;
    g.case = [...aCote]; expect(monde.groupes(c, carte.id).find(x => x.uid === g.uid)!.case).toEqual(aCote);
    g.case = [...auBout]; expect(monde.groupes(c, carte.id).find(x => x.uid === g.uid)!.case).toEqual(place.maison);
  });

  it('se recomposent quand la brigade change, à la même place et sans perdre leur Arrivage', () => {
    const c = compteDe(16, 16, 16), noms = c.artisans.map(a => a.id);
    systeme.definirBrigade(c, noms.slice(0, 1));
    const seul = structuredClone(monde.groupes(c, 'pres.carte-1'));
    c.monde.temps += 300;
    systeme.definirBrigade(c, noms);
    const trois = monde.groupes(c, 'pres.carte-1');
    expect(trois.map(g => cle(g.case))).toEqual(seul.map(g => cle(g.case)));
    expect(trois.map(g => g.depuis)).toEqual(seul.map(g => g.depuis));
    for (const g of trois) expect(g.membres.length).toBeGreaterThanOrEqual(4);
    systeme.definirBrigade(c, noms.slice(0, 1));
    expect(monde.groupes(c, 'pres.carte-1').map(g => g.membres)).toEqual(seul.map(g => g.membres));
  });

  it('suivent les poids et les brigades demandés par la zone', () => {
    installerEssai(['pres'], c => {
      const z = c.zones.get('pres')!;
      z.rares = [];
      for (const m of c.monstres.values()) if (m.zone === 'pres') m.niveaux = [...z.niveaux!];
      z.groupes = [{ composition: ['pres-brute'], poids: 6 }, { composition: ['pres-piqueur'], poids: 3 }, { composition: ['pres-cracheur'], poids: 1 }, { composition: ['pres-soigneur'], poids: 50, brigadeMin: 2 }];
    });
    const l = tirages(150, [16], ['pres.carte-1', 'pres.carte-2', 'pres.carte-3']), part = (x: string) => l.filter(g => especes(g)[0] === x).length / l.length;
    expect(l.length).toBeGreaterThan(900);
    expect(part('brute')).toBeCloseTo(0.6, 1); expect(part('piqueur')).toBeCloseTo(0.3, 1); expect(part('cracheur')).toBeCloseTo(0.1, 1);
    expect(part('soigneur')).toBe(0);
    expect(tirages(10, [16, 16], ['pres.carte-1']).some(g => especes(g).includes('soigneur'))).toBe(true);
  });
});

describe('le monstre rare', () => {
  it('vient de temps en temps, un seul par zone, seul devant un artisan seul, en tête sinon', () => {
    installerEssai(ZONES);
    for (const niveaux of [[16], [16, 16, 16]]) {
      let rares = 0, total = 0;
      for (let k = 0; k < 60; k++) {
        const c = compteDe(...niveaux); c.monde.temps = 9000 + 1301 * k;
        for (const zone of ['pres', 'foret']) {
          const l = cartesDe(zone).filter(m => m.role !== 'salle' && m.role !== 'boss').flatMap(m => monde.groupes(c, m.id)), r = l.filter(g => g.rare);
          expect(r.length).toBeLessThanOrEqual(1);
          rares += r.length; total += l.length;
          for (const g of l) expect(especes(g).includes('rare')).toBe(g.rare === true);
          for (const g of r) { expect(especes(g)[0]).toBe('rare'); if (niveaux.length === 1) expect(g.membres).toHaveLength(1); else expect(g.membres.length).toBeGreaterThan(1); }
        }
      }
      expect(rares / total).toBeGreaterThan(0.01); expect(rares / total).toBeLessThan(0.1);
    }
  });

  it('laisse sa place à un groupe ordinaire une fois vaincu', () => {
    installerEssai(ZONES);
    for (let k = 0, vus = 0; vus < 5 && k < 400; k++) {
      const c = compteDe(16); c.monde.temps = 300 + 811 * k;
      const g = monde.groupes(c, 'foret.carte-6').find(x => x.rare);
      if (!g) continue;
      vus++;
      monde.groupeVaincu(c, 'foret.carte-6', g.uid);
      c.monde.temps += 301;
      const apres = monde.groupes(c, 'foret.carte-6').filter(x => x.depuis > c.monde.temps - 301);
      expect(apres).toHaveLength(1);
      expect(apres[0]!.rare).toBeUndefined();
    }
  });
});

describe('l\'Arrivage et la réapparition', () => {
  beforeEach(() => { installerEssai(ZONES); });

  it('l\'Arrivage gagne 10 % par minute, jusqu\'à 100 %', () => {
    const g = { uid: 'g1.0.1', membres: [], case: [0, 0], depuis: 1000 } as EtatGroupe;
    expect([900, 1000, 1059, 1060, 1599, 1600, 99999].map(t => monde.arrivage(g, t))).toEqual([0, 0, 0, 10, 90, 100, 100]);
  });

  it('un groupe vaincu disparaît, puis un autre revient au bout de 3 à 5 minutes', () => {
    const delais: number[] = [];
    for (const id of ['pres.carte-1', 'pres.carte-2', 'pres.carte-3', 'foret.carte-1', 'foret.carte-2', 'foret.carte-3']) {
      const c = compteDe(16), avant = structuredClone(monde.groupes(c, id)), vaincu = avant[0]!, t0 = c.monde.temps;
      monde.groupeVaincu(c, id, vaincu.uid);
      expect(monde.groupes(c, id).map(g => g.uid)).toEqual(avant.slice(1).map(g => g.uid));
      const revenu = () => monde.groupes(c, id).length === avant.length;
      while (!revenu() && c.monde.temps < t0 + 1000) c.monde.temps++;
      const delai = c.monde.temps - t0; delais.push(delai);
      expect(delai).toBeGreaterThanOrEqual(180); expect(delai).toBeLessThanOrEqual(300);
      const neuf = monde.groupes(c, id).find(g => !avant.some(a => a.uid === g.uid))!;
      expect(monde.arrivage(neuf, c.monde.temps)).toBe(0);
      expect(monde.carte(id).groupes.map(g => cle(g.maison))).toContain(cle(neuf.case));
      expect(new Set(monde.groupes(c, id).map(g => cle(g.case))).size).toBe(avant.length);
    }
    expect(new Set(delais).size).toBeGreaterThan(2);
  });

  it('après une longue absence, tout le monde est revenu, avec son Arrivage', () => {
    const c = compteDe(16), avant = monde.groupes(c, 'pres.carte-1').map(g => g.uid);
    for (const uid of avant) monde.groupeVaincu(c, 'pres.carte-1', uid);
    expect(monde.groupes(c, 'pres.carte-1')).toEqual([]);
    c.monde.temps += 3 * 1440;
    const l = monde.groupes(c, 'pres.carte-1');
    expect(l).toHaveLength(avant.length);
    for (const g of l) { expect(avant).not.toContain(g.uid); expect(monde.arrivage(g, c.monde.temps)).toBe(100); }
  });

  it('un groupe inconnu ou déjà vaincu ne change rien', () => {
    const c = compteDe(16), [g] = monde.groupes(c, 'pres.carte-1');
    monde.groupeVaincu(c, 'pres.carte-1', g!.uid);
    const etat = structuredClone(c.monde.groupes);
    c.monde.temps += 60;
    for (const uid of [g!.uid, 'g9.0.1', '', 'n\'importe quoi']) monde.groupeVaincu(c, 'pres.carte-1', uid);
    monde.groupeVaincu(c, 'pres.carte-9', g!.uid);
    expect(c.monde.groupes).toEqual(etat);
  });
});

describe('une carte envahie par l\'enseigne', () => {
  it('n\'a que des sbires avant la libération de la zone, encore quelques-uns après', () => {
    installerEssai(['pres'], c => { for (const k of [1, 2, 3]) c.cartes.get(`pres.carte-${k}`)!.carte.groupes = { nombre: [3, 4], envahie: true }; });
    const cartes = ['pres.carte-1', 'pres.carte-2', 'pres.carte-3'], sbire = (g: EtatGroupe) => g.membres.every(m => D.monstre(m.monstre).zone === null);
    for (const niveaux of [[16], [16, 16, 16, 16]]) expect(tirages(20, niveaux, cartes).every(sbire)).toBe(true);
    const apres = tirages(80, [16], cartes, c => { c.monde.zonesLiberees.pres = true; }), part = apres.filter(sbire).length / apres.length;
    expect(part).toBeGreaterThan(0.2); expect(part).toBeLessThan(0.5);
    // Ailleurs dans la zone, aucun
    expect(tirages(20, [16], ['pres.carte-4', 'pres.carte-6']).some(g => g.membres.some(m => D.monstre(m.monstre).zone === null))).toBe(false);
  });
});

describe('les salles d\'un donjon', () => {
  const preparer = (c: Contenu) => {
    const d = c.donjons.get('donjon-pres')!, b = 'pres-brute', p = 'pres-piqueur';
    d.salles[0]!.groupes = [[b], [b, p], [b, b, p], [b, b, p, p]];
    const [modele] = [...c.monstres.values()].filter(m => m.id === b) as [MonstreDef];
    c.boss.set('pres-boss', { ...modele, id: 'pres-boss', niveaux: [19, 19], role: 'boss', mecanique: 'essai', titre: '', affiche: '', gardes: [{ monstre: p, n: [0, 1, 2, 3] }], phases: [], conseils: [], defis: [], multiplicateurs: { victuailles: 8, degats: 2 } } as unknown as BossDef);
  };
  beforeEach(() => { installerEssai(['pres'], preparer); });

  it('ont le groupe prévu pour la taille de la brigade, au niveau du donjon', () => {
    for (let n = 1; n <= 4; n++) {
      const [g, ...autres] = monde.groupes(compteDe(...new Array<number>(n).fill(19)), 'pres.salle-1');
      expect(autres).toEqual([]);
      expect(g!.membres).toHaveLength(n);
      for (const m of g!.membres) { const [a, b] = D.monstre(m.monstre).niveaux; expect(m.niveau).toBe(Math.max(a, Math.min(b, D.donjon('donjon-pres').niveau))); }
    }
  });

  it('attendent leur boss et ses gardes au bout', () => {
    for (let n = 1; n <= 4; n++) expect(especes(monde.groupes(compteDe(...new Array<number>(n).fill(19)), 'pres.boss')[0]!)).toEqual(['boss', ...new Array<string>(n - 1).fill('piqueur')]);
  });

  it('se vident à mesure qu\'on avance, et se remplissent pour une nouvelle visite', () => {
    const c = compteDe(19), salles = ['pres.salle-1', 'pres.salle-2', 'pres.salle-3', 'pres.boss'], pleines = () => salles.map(s => monde.groupes(c, s).length);
    expect(pleines()).toEqual([1, 1, 1, 1]);
    c.monde.donjonEnCours = { donjon: 'donjon-pres', salle: 2, difficulte: 0, artisans: [c.artisans[0]!.id] };
    expect(pleines()).toEqual([0, 0, 1, 1]);
    delete c.monde.donjonEnCours;
    expect(pleines()).toEqual([1, 1, 1, 1]);
    // Rien n'est gardé : un donjon se rejoue
    expect(salles.some(s => c.monde.groupes[s])).toBe(false);
  });
});

describe('la difficulté estimée', () => {
  beforeEach(() => { installerEssai(ZONES); });
  const groupe = (...m: [string, number][]): EtatGroupe => ({ uid: 'g1.0.1', membres: m.map(([monstre, niveau]) => ({ monstre, niveau })), case: [0, 0], depuis: 0 });
  const RANG = { facile: 0, equilibre: 1, rude: 2, mortel: 3 };

  it('monte avec le nombre et le niveau des monstres, baisse avec la brigade et son niveau', () => {
    const score = (niveaux: number[], n: number, niveau: number) => monde.difficulte(compteHabille(...niveaux), groupe(...Array.from({ length: n }, () => ['pres-brute', niveau] as [string, number]))).score;
    for (let n = 1; n < 6; n++) expect(score([16], n + 1, 16)).toBeGreaterThan(score([16], n, 16));
    for (let v = 13; v < 19; v++) expect(score([16], 2, v + 1)).toBeGreaterThan(score([16], 2, v));
    expect(score([16, 16], 3, 16)).toBeLessThan(score([16], 3, 16));
    expect(score([25], 3, 16)).toBeLessThan(score([16], 3, 16));
  });

  it('dit facile devant un petit seul, mortel devant une foule ou bien plus fort que soi', () => {
    const note = (niveau: number, g: EtatGroupe) => monde.difficulte(compteHabille(niveau), g).note;
    expect(note(40, groupe(['pres-brute', 14]))).toBe('facile');
    expect(note(16, groupe(...new Array<[string, number]>(6).fill(['pres-brute', 18])))).toBe('mortel');
    expect(note(5, groupe(['foret-brute', 58], ['foret-brute', 58]))).toBe('mortel');
    let rang = -1;
    for (let n = 1; n <= 6; n++) { const r = RANG[note(16, groupe(...new Array<[string, number]>(n).fill(['pres-brute', 16])))]; expect(r).toBeGreaterThanOrEqual(rang); rang = r; }
  });

  it('laisse à un artisan seul de quoi se battre dans la zone de son niveau', () => {
    // Des compositions comme le contenu les veut pour un artisan seul : un monstre, ou deux
    installerEssai(ZONES, c => { const z = c.zones.get('pres')!; z.groupes = z.groupes.filter(g => g.composition.length <= 2); });
    const cartes = cartesDe('pres').filter(c => c.role === 'sauvage').map(c => c.id), c = compteHabille(17);
    const notes = tirages(30, [17], cartes).map(g => monde.difficulte(c, g).note), part = (x: string) => notes.filter(n => n === x).length / notes.length;
    expect(part('facile') + part('equilibre')).toBeGreaterThan(0.6);
    expect(part('mortel')).toBeLessThan(0.05);
  });

  it('reste mesurée quand il n\'y a personne pour se battre', () => { expect(monde.difficulte(compteDe(), groupe(['pres-brute', 14]))).toEqual({ note: 'mortel', score: 9.99 }); });
});

describe('les points de récolte', () => {
  beforeEach(() => { installerEssai(ZONES); });

  it('sont tous pleins au début, sur des cases atteignables, avec leur ressource', () => {
    const l = monde.pointsDeRecolte(compteDe(16), 'pres.carte-1');
    expect(l.length).toBeGreaterThanOrEqual(5);
    expect(new Set(l.map(r => r.uid)).size).toBe(l.length);
    for (const r of l) { expect(r.pleine).toBe(true); expect(r.ressource).toBe(D.recolte(r.ressource.id)); expect(monde.chemin(monde.carte('pres.carte-1'), monde.carte('pres.carte-1').depart, r.case)).not.toBeNull(); }
  });

  it('se vident quand on récolte et repoussent à l\'heure dite', () => {
    const c = compteDe(16), id = 'pres.carte-1', [r, autre] = monde.pointsDeRecolte(c, id), plein = (uid: string) => monde.pointsDeRecolte(c, id).find(p => p.uid === uid)!.pleine;
    c.monde.recoltes[id] = { [cle(r!.case)]: c.monde.temps + r!.ressource.repousse };
    expect(plein(r!.uid)).toBe(false); expect(plein(autre!.uid)).toBe(true);
    c.monde.temps += r!.ressource.repousse - 1;
    expect(plein(r!.uid)).toBe(false);
    c.monde.temps += 1;
    expect(plein(r!.uid)).toBe(true);
  });

  it('se comprennent avec le système : ce qu\'il vide, on le voit vide', () => {
    const c = compteDe(60), id = 'pres.carte-1', artisan = c.artisans[0]!;
    for (const r of monde.pointsDeRecolte(c, id)) {
      const res = systeme.recolter(c, artisan, id, r.uid);
      if (!res.ok) continue;
      expect(monde.pointsDeRecolte(c, id).find(p => p.uid === r.uid)!.pleine).toBe(false);
      expect(systeme.recolter(c, artisan, id, r.uid).ok).toBe(false);
    }
  });
});

describe('l\'heure du jeu', () => {
  it('fait un tour en 24 minutes, de l\'aube à la nuit', () => {
    expect(monde.heure(720)).toEqual({ heure: 12, moment: 'jour' });
    const suite: string[] = [];
    for (let t = 300; t < 300 + 1440; t += 10) {
      const { heure, moment } = monde.heure(t);
      expect(heure).toBeGreaterThanOrEqual(0); expect(heure).toBeLessThan(24);
      expect(monde.heure(t + 1440)).toEqual({ heure, moment });
      if (suite.at(-1) !== moment) suite.push(moment);
    }
    expect(suite).toEqual(['aube', 'jour', 'soir', 'nuit']);
  });
});

describe('le hasard du monde', () => {
  it('ne dépend que de la partie : deux mêmes parties vivent la même chose', () => {
    installerEssai(ZONES);
    const jouer = () => {
      const c = compteDe(16, 17), alea = creerAlea('essai/partie'), journal: unknown[] = [];
      for (let k = 0; k < 40; k++) {
        c.monde.temps += alea.entier(20, 400);
        const id = alea.choix(['pres.carte-1', 'pres.carte-2', 'foret.carte-1'])!, l = monde.groupes(c, id);
        journal.push([id, l.map(g => [g.uid, g.membres, g.case])]);
        const g = alea.choix(l); if (g && alea.chance(0.6)) monde.groupeVaincu(c, id, g.uid);
      }
      return journal;
    };
    expect(jouer()).toEqual(jouer());
  });
});

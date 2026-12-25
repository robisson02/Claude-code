// Les recettes de famille, avec le vrai contenu : gagnées au bout d'un donjon, sues de tout le compte, jouées comme les autres sorts.
import { beforeAll, describe, expect, it } from 'vitest';
import { chargerDisque } from '../../outils/charge-disque';
import { combat } from '../../src/combat';
import { carteDeCombat } from '../../src/combat/cartes';
import { verifierFin } from '../../src/combat/chute';
import { donnerBonus, poserEtat } from '../../src/combat/etats';
import { E } from '../../src/combat/interne';
import type { EtatCombat, Evenement } from '../../src/combat/types';
import { D } from '../../src/donnees';
import { monde } from '../../src/monde';
import { bus } from '../../src/noyau/bus';
import { jeu } from '../../src/noyau/jeu';
import { systeme } from '../../src/systeme';
import { elementsConseilles } from '../../src/systeme/points';
import type { ResultatFinDeCombat } from '../../src/types/api';
import { CLASSES, ELEMENTS, type ClasseId } from '../../src/types/commun';
import type { SortDef } from '../../src/types/contenu';
import type { Artisan, Compte } from '../../src/types/etat';

beforeAll(() => { chargerDisque(); jeu.sansSauvegarde(); });
const TARTE = 'famille.la-tarte-de-mere-grand', BEIGNE = 'famille.la-beigne-de-pepe', BALAI = 'famille.du-balai', EPONGE = 'famille.passer-l-eponge', POUDRE = 'famille.la-poudre-d-escampette';
const COUSIN = 'famille.le-petit-cousin', TONTON = 'famille.tonton-barbecue';
const creer = (compte: Compte, niveau: number, classe: ClasseId = 'merlanceur', nom = 'Ana'): Artisan => systeme.creerArtisan(compte, { nom, classe, apparence: { sexe: 'f' } as Artisan['apparence'], niveau });
const neuf = (niveau = 200, classe?: ClasseId): { compte: Compte; a: Artisan } => {
  const compte = systeme.nouveauCompte(); jeu.installer(compte);
  const a = creer(compte, niveau, classe); systeme.definirBrigade(compte, [a.id]);
  return { compte, a };
};
const recette = (id: string) => D.tout.famille.find(r => r.id === id)!;
/** Ces donjons ont été finis une fois. */
const finir = (compte: Compte, ...ids: string[]): void => { for (const id of ids) compte.monde.donjonsFinis[recette(id).donjon] = { fois: 1, meilleurDifficulte: 0, defis: [] }; };
const page = (a: Artisan, emplacement: number) => systeme.sortsConnus(a).find(s => s.emplacement === emplacement)!;
const barre = (a: Artisan): string[] => systeme.barre(a).filter(x => x.startsWith('famille.'));
/** Une raison de refus, avec des espaces ordinaires. */
const raison = (r: { raison?: string }): string => (r.raison ?? '').replace(/\s/g, ' ');
const mots: string[] = []; bus.sur('message', m => { mots.push(m.texte.replace(/\s/g, ' ')); });
/** Traverse un donjon sans jouer ses combats ; rend l'addition du boss. */
const traverser = (compte: Compte, id: string): ResultatFinDeCombat => {
  const d = D.donjon(id); let r!: ResultatFinDeCombat;
  for (const o of systeme.creerObjets(d.cle, 1, `essai/${id}/${mots.length}`)) systeme.ajouterObjet(systeme.brigade(compte)[0]!, o);
  systeme.arriver(compte, { carte: d.porte.carte });
  expect(systeme.entrerDonjon(compte, id, 0).ok, id).toBe(true);
  for (let i = 0; i <= d.salles.length; i++) {
    const c = systeme.combatDonjon(compte)!, carte = monde.carte(c.contexte.carteId);
    const etat = combat.creerCombat({ carte: carteDeCombat(carte, carte.depart), graine: carte.id, artisans: systeme.brigade(compte).map(a => systeme.preparerCombat(a, 'ia')), monstres: c.monstres, options: { ...c.options, commande: 'auto' } });
    combat.commencer(etat);
    for (const x of E(etat).combattants) if (x.camp === 'monstres') { x.vivant = false; x.victuailles = 0; }
    verifierFin(E(etat), []);
    r = systeme.finDeCombat(compte, etat, c.contexte);
    if (i < d.salles.length) systeme.salleSuivante(compte); else systeme.quitterDonjon(compte);
  }
  return r;
};
const degats = (s: SortDef): [number, number] => { const b = s.effets.find(x => x.type === 'degats')!; return [b.min!, b.max!]; };

describe('le carnet de famille', () => {
  it('a quatre pages de deux recettes, chacune au bout de son donjon et lisible dès la victoire', () => {
    expect(D.tout.famille).toHaveLength(8);
    expect(new Set(D.tout.famille.map(r => r.donjon)).size).toBe(8);
    for (const r of D.tout.famille) {
      const d = D.donjon(r.donjon);
      expect(r.sort.niveau, r.id).toBe(D.zone(d.zone).niveaux![0]);
      expect(D.sort(r.id), r.id).toBe(r.sort);
    }
    const { a } = neuf(1);
    expect(systeme.sortsConnus(a).slice(16).map(s => [s.emplacement, s.debloque, !!s.declinaison])).toEqual([[17, false, true], [18, false, true], [19, false, true], [20, false, true]]);
  });

  it('s\'ouvre au bout du donjon, pour tout le compte, et l\'addition le dit', () => {
    const { compte, a } = neuf(19), bo = creer(compte, 30, 'fromagicien', 'Bo'), petit = creer(compte, 5, 'pateladin', 'Cid');
    systeme.definirBrigade(compte, [a.id, bo.id]);
    expect(barre(a)).toEqual([]);
    expect(raison(systeme.choisirSort(a, 17, 'base'))).toMatch(/bout du donjon « .+ » \(.+, niveau 19\)/);
    mots.length = 0;
    const r = traverser(compte, recette(TARTE).donjon);
    expect(mots.some(t => /Recette de famille : « .*Tarte de Mère-Grand/.test(t)), mots.join('\n')).toBe(true);
    for (const x of [a, bo]) {
      const sorts = r.parArtisan[x.id]!.sortsGagnes;
      expect(sorts[0]?.id).toBe(TARTE); expect(sorts.filter(s => s.id === TARTE)).toHaveLength(1);
      expect(barre(x)).toEqual([TARTE]);
    }
    // Resté au village, et encore trop jeune : la recette attend son niveau
    expect(barre(petit)).toEqual([]);
    expect(raison(systeme.choisirSort(petit, 17, 'base'))).toBe('« La Tarte de Mère-Grand » s\'apprend au niveau 13.');
    // La deuxième visite n'apprend plus rien
    expect(traverser(compte, recette(TARTE).donjon).parArtisan[a.id]!.sortsGagnes.filter(s => s.id === TARTE)).toEqual([]);
  });

  it('apprend au passage de niveau la recette qui attendait', () => {
    const { compte, a } = neuf(12); finir(compte, TARTE);
    expect(barre(a)).toEqual([]);
    const monte = systeme.gagnerXp(compte, a, 1e4);
    expect(a.niveau).toBeGreaterThan(12); expect(monte.sorts.map(s => s.id)).toContain(TARTE); expect(barre(a)).toEqual([TARTE]);
  });

  it('laisse les deux recettes d\'une page s\'apprendre dans n\'importe quel ordre', () => {
    const { compte, a } = neuf(60); finir(compte, BEIGNE);
    expect([page(a, 17).debloque, page(a, 17).baseDebloquee, page(a, 17).choisi]).toEqual([true, false, 'declinaison']);
    expect(barre(a)).toEqual([BEIGNE]);
    expect(raison(systeme.choisirSort(a, 17, 'base'))).toMatch(/bout du donjon/);
    finir(compte, TARTE);
    // Avec les deux, c'est au joueur de choisir ; la place dans la barre ne bouge pas
    expect(systeme.choisirSort(a, 17, 'declinaison').ok).toBe(true); expect(barre(a)).toEqual([BEIGNE]);
    systeme.rangerBarre(a, ['', '', BEIGNE]);
    expect(systeme.choisirSort(a, 17, 'base').ok).toBe(true); expect(systeme.barre(a)[2]).toBe(TARTE);
  });

  it('ne prend la place de personne quand la recette d\'en face arrive après', () => {
    const { compte, a } = neuf(200), b = creer(compte, 200, 'levainqueur', 'Bo'); systeme.definirBrigade(compte, [a.id]);
    traverser(compte, recette(BEIGNE).donjon); systeme.rangerBarre(a, [BEIGNE]); expect(systeme.accrocher(a, 0).ok).toBe(true);
    const avant = systeme.barre(a); expect(avant[0]).toBe(BEIGNE);
    traverser(compte, recette(TARTE).donjon);
    // Ce que l'on jouait reste en main, au combat aussi, et la tenue du portemanteau est toujours celle que l'on porte ; au repos, pareil
    for (const x of [a, b]) expect([page(x, 17).choisi, page(x, 17).baseDebloquee]).toEqual(['declinaison', true]);
    expect(systeme.barre(a)).toEqual(avant); expect(systeme.portemanteau(a)[0]).toMatchObject({ portee: true });
    expect(systeme.choisirSort(a, 17, 'base').ok).toBe(true); expect(systeme.barre(a)[0]).toBe(TARTE);
    // L'ordre habituel ne change rien : la première apprise reste la première jouée
    const { compte: autre, a: c } = neuf(200); traverser(autre, recette(TARTE).donjon); traverser(autre, recette(BEIGNE).donjon); expect(page(c, 17).choisi).toBe('base');
  });

  it('frappe dans l\'élément le plus fort de l\'artisan, et change avec lui', () => {
    const { compte, a } = neuf(100); finir(compte, TARTE);
    for (const el of ELEMENTS) {
      systeme.reprendrePoints(a); systeme.placerPoint(a, el, 40);
      const s = page(a, 17).base;
      expect([s.element, s.effets[0]!.element], el).toEqual([el, el]);
    }
    expect(recette(TARTE).sort.effets[0]!.element).toBeUndefined();
  });

  it('grandit comme les autres sorts', () => {
    const force = (niveau: number): [number, number] => { const { compte, a } = neuf(niveau); finir(compte, TARTE); return degats(page(a, 17).base); };
    expect(force(13)).toEqual([15, 20]); expect(force(63)[0]).toBeGreaterThan(15); expect(force(113)[1]).toBeGreaterThan(force(63)[1]);
  });

  it('ne change ni les conseils de points, ni les déclinaisons conseillées', () => {
    for (const classe of CLASSES) {
      const { compte, a } = neuf(150, classe), avant = [elementsConseilles(a), systeme.elementJoue(a)];
      finir(compte, ...D.tout.famille.map(r => r.id));
      expect([elementsConseilles(a), systeme.elementJoue(a)], classe).toEqual(avant);
      systeme.choisirSorts(a); expect(barre(a).length, classe).toBe(4);
    }
  });
});

describe('dans une partie d\'avant', () => {
  it('rend les recettes des donjons déjà finis, et le dit une fois', () => {
    const { compte } = neuf(100); finir(compte, TARTE, BEIGNE, BALAI);
    const vieux = { ...JSON.parse(JSON.stringify(compte)), version: 2 }, r = systeme.chargerCompte(JSON.stringify(vieux));
    jeu.installer(r.compte);
    expect(r.reparations.filter(t => /3 recettes de famille/.test(t))).toHaveLength(1);
    expect(barre(r.compte.artisans[0]!)).toEqual([TARTE, BALAI]);
    const encore = systeme.chargerCompte(JSON.stringify(r.compte));
    expect(encore.reparations.filter(t => /famille/.test(t))).toEqual([]);
  });

  it('garde le choix des pages et l\'ordre de la barre en rouvrant', () => {
    const { compte, a } = neuf(200); finir(compte, ...D.tout.famille.map(r => r.id));
    for (const n of [17, 20]) systeme.choisirSort(a, n, 'declinaison');
    const avant = systeme.barre(a), r = systeme.chargerCompte(JSON.stringify(compte)); jeu.installer(r.compte);
    expect(r.reparations.filter(t => !/succès/.test(t))).toEqual([]); expect(systeme.barre(r.compte.artisans[0]!)).toEqual(avant); expect(barre(r.compte.artisans[0]!)).toEqual([BEIGNE, BALAI, EPONGE, TONTON]);
  });
});

describe('en combat', () => {
  /** Un combat ordinaire à deux, avec toutes les recettes, prêt à jouer. */
  const table = (classe: ClasseId, choix: 'base' | 'declinaison', graine: string): { etat: EtatCombat; a: Artisan; bo: Artisan } => {
    const { compte, a } = neuf(180, classe), bo = creer(compte, 180, 'legumancien', 'Bo');
    systeme.definirBrigade(compte, [a.id, bo.id]); finir(compte, ...D.tout.famille.map(r => r.id));
    for (const x of [a, bo]) { systeme.repartir(x); for (const n of [17, 18, 19, 20]) expect(systeme.choisirSort(x, n, choix).ok).toBe(true); }
    const zone = D.zone('friches-cassees'), carte = monde.carte(zone.cartes.find(c => c.role === 'sauvage')!.id), espece = D.monstre(zone.monstres[0]!);
    const etat = combat.creerCombat({
      carte: carteDeCombat(carte, carte.depart), graine, artisans: [a, bo].map(x => systeme.preparerCombat(x, 'ia')),
      monstres: [0, 1, 2].map(i => combat.instancierMonstre(espece, 178, `m${i}`)), options: { commande: 'auto' }
    });
    combat.commencer(etat);
    return { etat, a, bo };
  };
  /** Joué par l'ordinateur jusqu'au bout ; rend les recettes lancées. */
  const partie = (classe: ClasseId, choix: 'base' | 'declinaison', graine: string): { lancees: Set<string>; avertis: string[] } => {
    const { etat } = table(classe, choix, graine), lancees = new Set<string>();
    const noter = (evs: readonly Evenement[]): void => { for (const e of evs) if (e.type === 'lancer') lancees.add(e.sortId); };
    for (let i = 0, id = combat.actif(etat); i < 600 && id !== null; i++, id = combat.actif(etat)) { const r = combat.iaJoue(etat, id); if (r.ok) noter(r.evenements); }
    expect(etat.phase, `${classe} ${graine}`).toBe('fin');
    return { lancees, avertis: [...E(etat).avertissements] };
  };

  it('l\'ordinateur s\'en sert, sans un avertissement du moteur, dans les mains des huit métiers', () => {
    const lancees = new Set<string>(), avertis = new Set<string>();
    for (const classe of CLASSES) for (const choix of ['base', 'declinaison'] as const) {
      const r = partie(classe, choix, `${classe}/${choix}/a`);
      r.lancees.forEach(s => lancees.add(s)); r.avertis.forEach(t => avertis.add(t));
    }
    expect([...avertis]).toEqual([]);
    expect(lancees.size).toBeGreaterThanOrEqual(5);
  });

  it('chaque recette se lance à la main, et fait ce qu\'elle dit', () => {
    const fait: Record<string, string> = {
      'la-tarte-de-mere-grand': 'degats', 'la-beigne-de-pepe': 'pousse', 'du-balai': 'pousse', 'a-table': 'attire', 'passer-l-eponge': 'lancer', 'la-poudre-d-escampette': 'bonus', 'le-petit-cousin': 'invoque', 'tonton-barbecue': 'invoque'
    };
    for (const r of D.tout.famille) {
      const { etat, a } = table('merlanceur', r.sort.declinaisonDe ? 'declinaison' : 'base', r.id);
      // Les recettes qui appellent quelqu'un attendent la deuxième manche
      while (combat.actif(etat) !== a.id || etat.manche < 2) expect(combat.finDuTour(etat, combat.actif(etat)!).ok).toBe(true);
      const vues = () => combat.casesVisables(etat, a.id, r.id).cases;
      // Un ennemi vient se mettre où il faut
      if (r.sort.cible === 'ennemi' && !vues().some(c => c.visable)) E(etat).combattants.find(x => x.camp === 'monstres')!.case = vues().find(c => c.vue)!.case;
      const x = combat.lancer(etat, a.id, r.id, vues().find(c => c.visable)!.case), types = x.ok ? x.evenements.map(e => e.type) : [];
      expect(types, r.id).toContain(fait[r.id.split('.')[1]!]);
    }
  });

  it('l\'éponge efface tout ce qui gêne un allié, garde ce qui l\'aide, et l\'ordinateur sait quand la passer', () => {
    const { etat, a } = table('merlanceur', 'base', 'éponge'), e = E(etat);
    while (combat.actif(etat) !== a.id) combat.finDuTour(etat, combat.actif(etat)!);
    const moi = e.combattants.find(x => x.id === a.id)!, monstre = e.combattants.find(x => x.camp === 'monstres')!;
    poserEtat(e, monstre.id, moi, { etat: 'brule', tours: 2, couches: 3 }, [], null);
    poserEtat(e, monstre.id, moi, { etat: 'attendri', tours: 2, couches: 1 }, [], null);
    poserEtat(e, a.id, moi, { etat: 'glissant', tours: 2, couches: 1 }, [], null);
    donnerBonus(e, monstre.id, moi, 'conservation', -20, 2, []); donnerBonus(e, a.id, moi, 'levure', 10, 2, []);
    const joue = combat.iaJoue(combat.cloner(etat), a.id);
    expect(joue.ok && joue.evenements.some(x => x.type === 'lancer' && x.sortId === EPONGE)).toBe(true);
    expect(combat.lancer(etat, a.id, EPONGE, moi.case!).ok).toBe(true);
    expect(moi.etats.map(x => x.etat)).toContain('glissant');
    expect(moi.etats.map(x => x.etat).filter(x => ['brule', 'attendri'].includes(x))).toEqual([]);
    expect(moi.bonus.map(b => b.valeur)).toEqual([10]);
  });

  it('une page se joue comme un sort de plus : la première case de la barre reste le Coup d\'outil', () => {
    const { etat, a } = table('patissorcier', 'declinaison', 'barre'), l = combat.barre(etat, a.id);
    expect(l.filter(x => x.id.startsWith('famille.')).map(x => x.id).sort()).toEqual([BEIGNE, 'famille.a-table', POUDRE, TONTON].sort());
    expect(l[0]!.id.startsWith('famille.')).toBe(false);
  });
});

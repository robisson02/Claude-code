// L'Arrière-boutique, avec le vrai contenu : on y entre de partout, on en ressort où l'on était, et la pièce se tient dans tous les pays.
import { beforeAll, describe, expect, it } from 'vitest';
import { chargerDisque } from '../../outils/charge-disque';
import { D } from '../../src/donnees';
import { estChezSoi, PIECE, pieceDe } from '../../src/donnees/chez-soi';
import { monde } from '../../src/monde';
import { autourDe, aPied } from '../../src/monde/secrets';
import { verifierCarte } from '../../src/monde';
import { jeu } from '../../src/noyau/jeu';
import { MOTIFS, PLACES } from '../../src/rendu/mur';
import { systeme } from '../../src/systeme';
import { CHEZ_SOI } from '../../src/systeme/constantes';
import type { Case } from '../../src/types/commun';
import type { Artisan, Compte } from '../../src/types/etat';

beforeAll(() => { chargerDisque(); jeu.sansSauvegarde(); });
const PRES = 'pres-sales.bele-ile-en-pres';
/** Trois artisans, dont deux en brigade, avec la clef ou non. */
const neuf = (clef = true): { compte: Compte; ana: Artisan; bo: Artisan; cy: Artisan } => {
  const compte = systeme.nouveauCompte(); jeu.installer(compte);
  const [ana, bo, cy] = ['Ana', 'Bo', 'Cy'].map(nom => systeme.creerArtisan(compte, { nom, classe: 'levainqueur', apparence: { sexe: 'f' } as Artisan['apparence'], niveau: 40 })) as [Artisan, Artisan, Artisan];
  systeme.definirBrigade(compte, [ana.id, bo.id]); systeme.arriver(compte, { carte: PRES });
  if (clef) ana.quetes[CHEZ_SOI.quete] = { etat: 'faite', etape: '', compteurs: [] };
  return { compte, ana, bo, cy };
};
const pays = (): string[] => D.tout.zones.map(z => z.id).filter(z => D.existe('carte', pieceDe(z)));
const memes = (a: Case, b: Case): boolean => a[0] === b[0] && a[1] === b[1];

describe('l\'Arrière-boutique', () => {
  it('attend sa clef, et n\'ouvre pas au fond d\'un donjon', () => {
    const { compte, ana } = neuf(false);
    expect(D.existe('quete', CHEZ_SOI.quete)).toBe(true);
    expect(systeme.chezSoi(compte)).toBeNull(); expect(systeme.entrerChezSoi(compte).ok).toBe(false);
    ana.quetes[CHEZ_SOI.quete] = { etat: 'faite', etape: '', compteurs: [] };
    expect(systeme.chezSoi(compte)).toEqual({ pays: CHEZ_SOI.pays, dedans: false });
    const d = D.donjon('bergerie-superette'); for (const o of systeme.creerObjets(d.cle, 1, 'clef')) systeme.ajouterObjet(ana, o);
    systeme.arriver(compte, { carte: d.porte.carte }); expect(systeme.entrerDonjon(compte, d.id, 0).ok).toBe(true);
    expect(systeme.entrerChezSoi(compte)).toMatchObject({ ok: false }); expect(estChezSoi(ana.position.carte)).toBe(false);
  });

  it('garde sa clef quand celui qui l\'a gagnée rend son tablier', () => {
    const { compte, ana, bo } = neuf(); expect(systeme.supprimerArtisan(compte, ana.id).ok).toBe(true);
    expect(compte.artisans.some(a => a.quetes[CHEZ_SOI.quete])).toBe(false); expect(systeme.chezSoi(compte)).toEqual({ pays: CHEZ_SOI.pays, dedans: false });
    expect(systeme.entrerChezSoi(compte).ok).toBe(true); expect(estChezSoi(bo.position.carte)).toBe(true);
    // La clef se garde en refermant le jeu, et revient à qui y est déjà entré
    const relu = systeme.chargerCompte(JSON.stringify(compte)).compte; systeme.sortirDeChezSoi(relu); expect(systeme.chezSoi(relu)).toBeTruthy();
    delete relu.compteurs[CHEZ_SOI.clef]; expect(systeme.chezSoi(relu)).toBeTruthy(); delete relu.compteurs['chez-soi']; expect(systeme.chezSoi(relu)).toBeNull();
  });

  it('rend la brigade à la case qu\'elle avait quittée, sans rien compter au passage', () => {
    const { compte, ana, bo, cy } = neuf(), avant = JSON.stringify([ana.position, bo.position]), vues = compte.monde.cartesVues.length, cartes = compte.compteurs['cartes-visitees'], loin = JSON.stringify(cy.position);
    expect(systeme.entrerChezSoi(compte).ok).toBe(true);
    expect([ana, bo].map(a => a.position.carte)).toEqual([pieceDe('grand-etal'), pieceDe('grand-etal')]); expect(JSON.stringify(cy.position)).toBe(loin);
    expect(systeme.carteDehors(ana)).toBe(PRES); expect(systeme.chezSoi(compte)?.dedans).toBe(true); expect(systeme.entrerChezSoi(compte).ok).toBe(false);
    expect(systeme.sortirDeChezSoi(compte).ok).toBe(true);
    expect(JSON.stringify([ana.position, bo.position])).toBe(avant); expect(ana.dehors).toBeUndefined(); expect(bo.dehors).toBeUndefined();
    expect([compte.monde.cartesVues.length, compte.compteurs['cartes-visitees'], compte.compteurs['chez-soi']]).toEqual([vues, cartes, 1]);
  });

  it('prend tous les fours allumés depuis le sien, au prix du dehors', () => {
    const { compte, ana, bo } = neuf(); compte.monde.fours = ['grand-etal.place', PRES]; ana.ble = 1000;
    const prix = monde.prixVoyage(PRES, 'grand-etal.place');
    systeme.entrerChezSoi(compte);
    expect(systeme.voyagerParFour(compte, 'grand-etal.place').ok).toBe(true);
    expect([ana.position.carte, bo.position.carte, ana.ble, ana.dehors]).toEqual(['grand-etal.place', 'grand-etal.place', 1000 - prix, undefined]);
  });

  it('se tient debout dans chaque pays : la porte, le four, l\'établi et les meubles à portée de main', () => {
    expect(pays().length).toBe(27);
    for (const z of pays()) {
      const c = monde.carte(pieceDe(z)), porte = c.passages.find(p => p.passage.moyen === 'porte')!, ici = ([x, y]: Case): Case => [x + porte.case[0] - PIECE.porte[0], y + porte.case[1] - PIECE.porte[1]], va = aPied(c);
      expect(verifierCarte(c), z).toEqual([]);
      expect(c.passages.map(p => p.passage.moyen).sort(), z).toEqual(['four-banal', 'porte']);
      expect(monde.etabli(c.id), z).toBeTruthy();
      for (const id of ['coffre', 'pots-de-peinture', 'lit-de-salade']) { const d = c.decors.find(x => x.id === id); expect(d, `${z} ${id}`).toBeTruthy(); expect(autourDe({ case: d!.case, emprise: d!.emprise ?? [1, 1] }).some(va), `${z} ${id}`).toBe(true); }
      // Les amis et la vitrine ont une case à eux, et ne ferment le passage à personne
      const pris = [...PIECE.amis, PIECE.vitrine].map(ici); for (const q of pris) expect(va(q), `${z} ${q}`).toBe(true);
      for (const p of c.passages) expect(monde.chemin(c, porte.acces, p.acces, x => pris.some(q => memes(q, x))), z).toBeTruthy();
      expect(MOTIFS[z], z).toBeTruthy();
    }
  });

  it('se repeint aux couleurs des pays libérés, et d\'eux seulement', () => {
    const { compte, ana, bo } = neuf(); systeme.entrerChezSoi(compte);
    expect(systeme.repeindreChezSoi(compte, 'foret-noire').ok).toBe(false); expect(systeme.repeindreChezSoi(compte, 'grand-etal').ok).toBe(false);
    compte.monde.zonesLiberees['foret-noire'] = true; const { case: c } = ana.position;
    expect(systeme.repeindreChezSoi(compte, 'foret-noire').ok).toBe(true);
    expect([ana, bo].map(a => a.position.carte)).toEqual([pieceDe('foret-noire'), pieceDe('foret-noire')]); expect(ana.position.case).toEqual(c); expect(systeme.carteDehors(ana)).toBe(PRES);
    systeme.repeindreChezSoi(compte, 'grand-etal'); systeme.repeindreChezSoi(compte, 'foret-noire'); expect(compte.compteurs['papiers-peints']).toBe(2);
    systeme.sortirDeChezSoi(compte); systeme.entrerChezSoi(compte); expect(ana.position.carte).toBe(pieceDe('foret-noire'));
    expect(systeme.decorsDeChezSoi(compte).filter(d => d.ouvert).map(d => d.zone).sort()).toEqual(['foret-noire', 'grand-etal']);
  });

  it('repose toute la brigade sur le lit de salade', () => {
    const { compte, ana, bo } = neuf(); ana.victuailles = 3; bo.victuailles = 5;
    expect(systeme.dormirChezSoi(compte).ok).toBe(false); systeme.entrerChezSoi(compte); expect(systeme.dormirChezSoi(compte).ok).toBe(true);
    for (const a of [ana, bo]) expect(a.victuailles).toBe(systeme.caracteristiques(a).victuaillesMax);
    expect(systeme.dormirChezSoi(compte).ok).toBe(false);
  });

  it('a une place au mur pour chaque boss, et garde les bêtes que personne n\'emmène', () => {
    const { compte, ana, cy } = neuf(), l = systeme.portraitsDeChezSoi(compte);
    expect(l.length).toBe(D.tout.boss.length); expect(PLACES.length).toBeGreaterThanOrEqual(l.length); expect(l[l.length - 1]!.boss).toBe('colissos');
    compte.compteurs['boss:vivaloup'] = 3; expect(systeme.portraitsDeChezSoi(compte).find(x => x.boss === 'vivaloup')?.fois).toBe(3);
    const betes = D.tout.objets.filter(o => o.equipement?.mascotte).slice(0, 3).map(o => o.id);
    ana.equipement.mascotte = systeme.tirerObjet(betes[0]!, 1); cy.equipement.mascotte = systeme.tirerObjet(betes[1]!, 2); ana.sac.push(systeme.tirerObjet(betes[2]!, 3), systeme.tirerObjet(betes[0]!, 4));
    expect(systeme.betesDeChezSoi(compte).map(b => b.ref).sort()).toEqual([betes[1], betes[2]].sort());
  });

  it('garde sa porte quand on ferme le jeu dedans, et se répare si le dehors a disparu', () => {
    const { compte } = neuf(); systeme.entrerChezSoi(compte);
    const a = systeme.chargerCompte(JSON.stringify(compte)).compte; expect(systeme.carteDehors(a.artisans[0]!)).toBe(PRES); jeu.installer(a); expect(systeme.sortirDeChezSoi(a).ok).toBe(true); expect(a.artisans[0]!.position.carte).toBe(PRES);
    const casse = JSON.parse(JSON.stringify(compte)); casse.artisans[0].dehors.carte = 'nulle-part'; casse.monde.chezSoi = 'nulle-part';
    const b = systeme.chargerCompte(JSON.stringify(casse)).compte; jeu.installer(b); expect(b.monde.chezSoi).toBeUndefined(); expect(systeme.sortirDeChezSoi(b).ok).toBe(true); expect(estChezSoi(b.artisans[0]!.position.carte)).toBe(false);
  });

  it('fait suivre celui qui rejoint la brigade dedans', () => {
    const { compte, ana, bo, cy } = neuf(); systeme.entrerChezSoi(compte); systeme.definirBrigade(compte, [ana.id, bo.id, cy.id]);
    expect(cy.position.carte).toBe(ana.position.carte); systeme.sortirDeChezSoi(compte); expect(cy.position.carte).toBe(PRES);
  });
});

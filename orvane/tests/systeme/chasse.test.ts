// La chasse aux Tresses d'or, du premier indice à la malle, sur le vrai monde.
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { chargerDisque } from '../../outils/charge-disque';
import { combat } from '../../src/combat';
import { verifierFin } from '../../src/combat/chute';
import { E } from '../../src/combat/interne';
import { D } from '../../src/donnees';
import { monde } from '../../src/monde';
import { bus } from '../../src/noyau/bus';
import { jeu } from '../../src/noyau/jeu';
import { systeme } from '../../src/systeme';
import { CHASSE } from '../../src/systeme/constantes';
import type { Artisan, Compte, EtatChasse } from '../../src/types/etat';

const DEPART = 'grand-etal.descente';
let compte: Compte, a: Artisan, dits: string[] = [];
const creer = (niveau = 13): Artisan => systeme.creerArtisan(compte, { nom: 'Basile', classe: 'levainqueur', apparence: { sexe: 'f' } as Artisan['apparence'], niveau });
const chasse = (): EtatChasse => systeme.chasse(compte)!;
const aller = (carte: string): void => { expect(systeme.arriver(compte, { carte, moyen: 'marche' })).toMatchObject({ ok: true }); };
const cap = () => systeme.cap(compte, a)!;
/** Va au bout de la piste en fouillant chaque bon décor. */
const suivre = (): void => { while (chasse().indice) { const { carte, decor } = chasse().indice!; aller(carte); expect(systeme.fouiller(compte, a, decor)).toMatchObject({ ok: true }); } };
/** Le combat contre la malle, gagné ou perdu sans être joué. */
function malle(victoire: boolean) {
  const { carte } = chasse().malle!, g = monde.groupes(compte, carte).find(x => x.uid.startsWith('malle.'))!;
  const etat = combat.creerCombat({
    carte: { nom: 'Pré', lignes: Array<string>(12).fill('.'.repeat(12)), departs: [{ artisans: [[4, 9], [5, 9], [6, 9], [7, 9]], monstres: [[3, 2], [4, 2], [5, 2], [6, 2], [7, 2], [8, 2]] }] } as never,
    graine: 5, artisans: systeme.brigade(compte).map(x => systeme.preparerCombat(x, 'ia')), monstres: g.membres.map((m, i) => combat.instancierMonstre(D.monstre(m.monstre), m.niveau, `${m.monstre}-${i}`)), options: { commande: 'aucune' }
  } as never);
  combat.commencer(etat);
  for (const c of E(etat).combattants) if ((c.camp === 'monstres') === victoire) { c.vivant = false; c.victuailles = 0; }
  verifierFin(E(etat), []);
  return systeme.finDeCombat(compte, etat, { carteId: carte, groupe: g.uid, arrivage: 0, bonusCommande: {} });
}

beforeAll(() => { chargerDisque(); jeu.sansSauvegarde(); bus.sur('message', m => { dits.push(m.texte); }); });
beforeEach(() => { compte = systeme.nouveauCompte(); a = creer(); jeu.installer(compte); aller(DEPART); dits = []; });

describe('ouvrir une piste', () => {
  it('la première part d\'ici même, reste dans les pays permis, et la boussole la suit', () => {
    expect(systeme.commencerChasse(compte, false)).toEqual({ ok: true });
    const c = chasse(), i = systeme.indice(compte)!;
    expect(c).toMatchObject({ niveau: 13, longue: false, trouves: 0, suivie: true });
    expect(i).toMatchObject({ depuis: DEPART, trouves: 0, total: 3 });
    expect(['le nord', 'l\'est', 'le sud', 'l\'ouest']).toContain(i.vers);
    expect(cap()).toMatchObject({ quete: null, etat: 'chasse', cible: { cartes: [DEPART], decor: i.decor }, route: { bord: i.bord } });
  });
  it('une seule à la fois ; on peut la laisser', () => {
    systeme.commencerChasse(compte, true);
    expect(systeme.indice(compte)!.total).toBe(6);
    expect(systeme.commencerChasse(compte, false)).toMatchObject({ ok: false, raison: expect.stringContaining('déjà ouverte') });
    expect(systeme.abandonnerChasse(compte)).toEqual({ ok: true });
    expect(systeme.chasse(compte)).toBeNull();
    expect(systeme.abandonnerChasse(compte)).toMatchObject({ ok: false });
  });
  it('les suivantes partent d\'un village déjà vu', () => {
    compte.compteurs.chasses = 1;
    for (const v of ['astrelier.halle-des-ebauches', 'pres-sales.bele-ile-en-pres']) aller(v);
    for (let k = 0; k < 8; k++) {
      expect(systeme.commencerChasse(compte, false).ok).toBe(true);
      expect(['astrelier.halle-des-ebauches', 'pres-sales.bele-ile-en-pres']).toContain(chasse().indice!.depuis);
      systeme.abandonnerChasse(compte);
    }
  });
});

describe('suivre la piste', () => {
  it('la boussole mène tout droit sans dire où s\'arrêter, et montre le décor une fois qu\'on l\'a dépassé', () => {
    systeme.commencerChasse(compte, false);
    const { bord, carte, decor } = chasse().indice!;
    let ici: string = DEPART;
    while (ici !== carte) { expect(cap().route).toMatchObject({ bord }); ici = monde.voisine(ici, bord)!; aller(ici); }
    expect(systeme.decorCherche(compte, carte)).toBe(decor);
    const apres = monde.voisine(carte, bord);
    if (apres && D.zone(D.carte(apres).zone).niveaux?.[0] !== undefined) {
      expect(cap().route).toMatchObject({ bord });
      aller(apres);
      expect(dits.join(' | ')).toMatch(/Trop loin\s!/);
      expect(chasse().indice!.manque).toBe(true);
      aller(carte);
    } else if (apres) chasse().indice!.manque = true;
    expect(cap()).toMatchObject({ etat: 'chasse', cible: { cartes: [carte], decor }, route: null });
  });
  it('hors de la piste, elle y ramène ; suivre une quête la fait attendre', () => {
    systeme.commencerChasse(compte, false);
    aller('astrelier.halle-des-ebauches');
    expect(cap().etat).toBe('chasse');
    expect(cap().route).not.toBeNull();
    expect(systeme.decorCherche(compte, 'astrelier.halle-des-ebauches')).toBeNull();
    systeme.accepterQuete(compte, a, 'premier-service');
    expect(systeme.suivreQuete(a, 'premier-service')).toEqual({ ok: true });
    expect(chasse().suivie).toBe(false);
    expect(cap()).toMatchObject({ quete: 'premier-service' });
    systeme.suivreChasse(compte, true);
    expect(cap().etat).toBe('chasse');
  });
  it('ce que l\'on choisit de suivre passe devant le repère de la carte du monde', () => {
    const poser = (): void => { expect(systeme.poserRepere(compte, 'pres-sales.bele-ile-en-pres')).toEqual({ ok: true }); expect(cap().etat).toBe('repere'); dits = []; };
    poser(); systeme.commencerChasse(compte, false);
    expect([systeme.repere(compte), cap().etat]).toEqual([null, 'chasse']);
    expect(dits.join()).toContain('repère');
    // « En route ! », sur une piste que l'on suivait déjà
    poser(); systeme.suivreChasse(compte, true);
    expect([systeme.repere(compte), cap().etat]).toEqual([null, 'chasse']);
    systeme.accepterQuete(compte, a, 'premier-service');
    poser();
    expect(systeme.queteMontree(compte, a)).toBeNull();
    systeme.suivreQuete(a, 'premier-service');
    expect([systeme.repere(compte), systeme.queteMontree(compte, a)]).toEqual([null, 'premier-service']);
    expect(cap()).toMatchObject({ quete: 'premier-service' });
  });
  it('la quête qui demande une piste se suit avec elle', () => {
    systeme.commencerChasse(compte, false);
    const q = D.quete('qui-cherche-truffe'), etape = q.etapes.find(e => e.objectifs.some(o => o.type === 'chasse'))!;
    a.quetes[q.id] = { etat: 'encours', etape: etape.id, compteurs: etape.objectifs.map(() => 0) };
    systeme.suivreQuete(a, q.id);
    expect([chasse().suivie, systeme.queteMontree(compte, a)]).toEqual([true, q.id]);
  });
  it('passé devant : l\'indice dit où revenir', () => {
    systeme.commencerChasse(compte, false);
    const i = chasse().indice!, plusLoin = monde.voisine(i.carte, i.bord);
    expect(systeme.indice(compte)!.manque).toBeNull();
    if (!plusLoin) return;
    // Emmené plus loin par un four ou une défaite, on n'est passé devant rien
    aller(i.carte); systeme.arriver(compte, { carte: plusLoin });
    expect(systeme.indice(compte)!.manque).toBeNull();
    aller(i.carte); aller(plusLoin);
    expect(systeme.indice(compte)!.manque).toBe(i.carte);
  });
  it('fouiller au mauvais endroit ne donne rien ; au bon, l\'indice suivant', () => {
    systeme.commencerChasse(compte, false);
    const { carte, decor } = chasse().indice!;
    expect(systeme.fouiller(compte, a, 'n-importe-quoi')).toMatchObject({ ok: false });
    expect(systeme.fouiller(compte, a, decor)).toMatchObject({ ok: false, raison: expect.stringContaining('Rien ici') });
    aller(carte);
    expect(systeme.fouiller(compte, a, decor)).toEqual({ ok: true, malle: false });
    expect(systeme.indice(compte)).toMatchObject({ depuis: carte, trouves: 1 });
    expect(chasse().faits).toEqual([decor]);
    expect(compte.compteurs.indices).toBe(1);
  });
});

describe('la malle', () => {
  it('sort de terre au dernier indice, un cran au-dessus de la brigade, seule devant un artisan seul', () => {
    systeme.commencerChasse(compte, false);
    suivre();
    const { malle: m } = chasse(), g = monde.groupes(compte, m!.carte).filter(x => x.uid.startsWith('malle.'));
    expect(compte.compteurs.indices).toBe(3);
    expect(m!.carte).toBe(a.position.carte);
    expect(g).toHaveLength(1);
    expect(g[0]).toMatchObject({ membres: [{ monstre: CHASSE.malle, niveau: 14 }], rare: true, case: m!.case });
    const [x, y] = m!.case, [u, v] = a.position.case;
    expect(Math.abs(x - u) + Math.abs(y - v)).toBeGreaterThanOrEqual(2);
    expect(cap()).toMatchObject({ etat: 'chasse', cible: { cartes: [m!.carte], monstres: [CHASSE.malle] }, route: null });
  });
  it('vaincue, elle donne ses Tresses à chacun et finit la chasse', () => {
    systeme.commencerChasse(compte, false);
    suivre();
    const r = malle(true);
    expect(r.victoire).toBe(true);
    expect(systeme.compter(a, CHASSE.monnaie)).toBe(1);
    expect(systeme.chasse(compte)).toBeNull();
    expect(compte.compteurs).toMatchObject({ chasses: 1, 'monstres-rares': 1 });
    expect(compte.compteurs['chasses-longues']).toBeUndefined();
    expect(monde.groupes(compte, a.position.carte).some(x => x.uid.startsWith('malle.'))).toBe(false);
    expect(compte.bestiaire[CHASSE.malle]).toBeTruthy();
  });
  it('à deux, elle ne vient pas seule ; une grande chasse donne trois Tresses et paie mieux', () => {
    const b = creer(13);
    systeme.definirBrigade(compte, [a.id, b.id]);
    aller(DEPART);
    systeme.commencerChasse(compte, true);
    suivre();
    expect(compte.compteurs.indices).toBe(6);
    expect(monde.groupes(compte, a.position.carte).find(x => x.uid.startsWith('malle.'))!.membres.length).toBeGreaterThan(1);
    malle(true);
    for (const x of [a, b]) expect(systeme.compter(x, CHASSE.monnaie)).toBe(3);
    expect(compte.compteurs).toMatchObject({ chasses: 1, 'chasses-longues': 1 });
  });
  it('après une défaite, elle attend toujours au même endroit', () => {
    systeme.commencerChasse(compte, false);
    suivre();
    const ou = structuredClone(chasse().malle);
    expect(malle(false).victoire).toBe(false);
    expect(chasse().malle).toEqual(ou);
    expect(systeme.compter(a, CHASSE.monnaie)).toBe(0);
    aller(ou!.carte);
    expect(monde.groupes(compte, ou!.carte).some(x => x.uid.startsWith('malle.'))).toBe(true);
  });
});

describe('une partie sauvegardée', () => {
  const recharger = () => systeme.chargerCompte(JSON.parse(JSON.stringify(compte)));
  it('garde sa piste, et sa malle', () => {
    systeme.commencerChasse(compte, true);
    expect(recharger().compte.monde.chasse).toEqual(chasse());
    suivre();
    const r = recharger();
    expect(r.compte.monde.chasse!.malle!.carte).toBe(chasse().malle!.carte);
    expect(r.reparations).toEqual([]);
  });
  it('oublie une piste dont le décor n\'est plus là, et le dit', () => {
    systeme.commencerChasse(compte, true);
    chasse().indice!.decor = 'decor-disparu';
    const r = recharger();
    expect(r.compte.monde.chasse).toBeUndefined();
    expect(r.reparations.some(t => t.includes('piste'))).toBe(true);
  });
});

describe('la quête et l\'étal d\'Ella Trouvé', () => {
  it('« Qui cherche truffe » : la boussole mène à Ella, puis à la piste, puis de nouveau à elle', () => {
    expect(systeme.accepterQuete(compte, a, 'qui-cherche-truffe').ok).toBe(true);
    systeme.suivreQuete(a, 'qui-cherche-truffe');
    expect(cap()).toMatchObject({ quete: 'qui-cherche-truffe', cible: { pnj: 'ella-trouve' } });
    expect(systeme.marqueurPnj(compte, a, 'ella-trouve')).toBe('etape');
    systeme.commencerChasse(compte, false);
    expect(cap().etat).toBe('chasse');
    // Suivre la quête, c'est encore suivre la piste
    systeme.suivreQuete(a, 'qui-cherche-truffe');
    expect(cap().etat).toBe('chasse');
    suivre(); malle(true);
    expect(cap()).toMatchObject({ quete: 'qui-cherche-truffe', etat: 'suivre', cible: { pnj: 'ella-trouve' } });
  });
  it('on paie en Tresses, pas en Blé', () => {
    const b = 'trouvailles-d-ella', etal = systeme.boutique(b), moins = etal.articles[0]!;
    expect(etal.monnaie?.id).toBe(CHASSE.monnaie);
    a.ble = 1_000_000;
    expect(systeme.acheter(compte, a, b, moins.objet.id, 1)).toMatchObject({ ok: false, raison: expect.stringMatching(/^Il faut 1\sTresse d.or, tu en as 0\.$/) });
    systeme.ajouterObjet(a, systeme.tirerObjet(CHASSE.monnaie, 'essai'));
    expect(systeme.boutique(b).articles[0]).toMatchObject({ possible: true });
    expect(systeme.acheter(compte, a, b, moins.objet.id, 1)).toEqual({ ok: true });
    expect(systeme.compter(a, CHASSE.monnaie)).toBe(0);
    expect(systeme.compter(a, moins.objet.id)).toBe(1);
    expect(a.ble).toBe(1_000_000);
  });
});

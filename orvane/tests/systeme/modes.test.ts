// Les deux modes de fin de jeu : le Service sans fin et le Concours des Halles.
import { beforeEach, describe, expect, it } from 'vitest';
import { systeme } from '../../src/systeme';
import { combat } from '../../src/combat';
import { MODIFICATEURS } from '../../src/combat/modificateurs';
import type { EtatCombat, MonstreCombat } from '../../src/combat/types';
import type { Artisan, Compte } from '../../src/types/etat';
import { aller, clair, combattre, creer, donner, jouer, messages, ok, preparer, refus } from './contenu';

let compte: Compte, a: Artisan;
beforeEach(() => { compte = preparer(); a = creer(compte, { niveau: 12 }); });

/** Ce que le moteur trouve à redire, hors de ce qui est inventé pour l'essai (sorts, mécanique du boss). */
const reproches = (etat: EtatCombat): string[] => etat.avertissements.filter(t => !/^(levainqueur|patissorcier)\.sort-|« essai-/.test(t.replace(/\u00a0/g, ' ')));
/** Un combat dont on impose l'issue : les perdants tombent avant de jouer. */
function trancher(etat: EtatCombat, victoire: boolean): EtatCombat {
  for (const c of etat.combattants) if ((c.camp === 'monstres') === victoire) c.victuailles = c.victuaillesMax = 1;
  for (const c of etat.combattants) if ((c.camp === 'monstres') !== victoire) { c.victuailles = c.victuaillesMax = 1e6; c.carac.levure = 1e4; for (const s of c.sorts) s.rayon = { ...s.rayon, max: 20 }; }
  jouer(etat);
  expect(etat.resultat!.addition.victoire).toBe(victoire);
  return etat;
}
type Pret = { monstres: MonstreCombat[]; options: object; contexte: object };
function finir(p: Pret | null, victoire: boolean) {
  const { etat, contexte } = combattre(compte, { pret: p!.monstres, options: { ...p!.options, commande: 'aucune' }, contexte: p!.contexte, jouer: false });
  expect(reproches(etat)).toEqual([]);
  trancher(etat, victoire);
  return { etat, r: systeme.finDeCombat(compte, etat, contexte), encore: () => systeme.finDeCombat(compte, etat, contexte) };
}
const choisir = (r = 0, c = 0) => { const x = systeme.serviceSansFin(compte).choix!; ok(systeme.choisirService(compte, x.recettes[r]!.id, x.contraintes[c]!.id)); };
const monter = (n: number) => { while (systeme.serviceSansFin(compte).etage! < n) { finir(systeme.combatService(compte), true); choisir(); } };

describe('Service sans fin', () => {
  it('commence à l\'étage 1, sans rien à choisir, avec des clients à la mesure de la brigade', () => {
    expect(systeme.serviceSansFin(compte)).toMatchObject({ etage: null, meilleurEtage: 0, choix: null, palmares: [] });
    expect(systeme.combatService(compte)).toBeNull();
    expect(refus(systeme.arreterService(compte))).toMatch(/Aucun service/);
    ok(systeme.commencerService(compte));
    expect(refus(systeme.commencerService(compte))).toMatch(/déjà en cours, à l'étage 1/);
    const p = systeme.combatService(compte)!;
    expect(p.monstres).toHaveLength(1);
    expect(p.monstres[0]!.niveau).toBe(12);
    expect(p.options).toMatchObject({ modificateurs: [], echelleVictuailles: 1, echelleDegats: 1 });
    expect(p.contexte).toMatchObject({ special: 'service-sans-fin' });
    expect(systeme.combatService(compte), 'le même en rouvrant le jeu').toEqual(p);
  });
  it('ne s\'ouvre pas depuis un donjon', () => {
    donner(a, 'cle-moulin'); aller(a, 'prairie.porte');
    ok(systeme.entrerDonjon(compte, 'moulin', 0));
    expect(refus(systeme.commencerService(compte))).toMatch(/donjon/);
  });
  it('un étage gagné : on souffle, puis on choisit une recette et une contrainte', () => {
    ok(systeme.commencerService(compte));
    const max = systeme.caracteristiques(a).victuaillesMax;
    const { r, encore } = finir(systeme.combatService(compte), true);
    expect(r.parArtisan[a.id]!.xp).toBeGreaterThan(0);
    expect(a.victuailles).toBe(max);
    encore();
    const v = systeme.serviceSansFin(compte);
    expect(v, 'un seul étage, même demandé deux fois').toMatchObject({ etage: 2, meilleurEtage: 1 });
    expect(systeme.combatService(compte), 'le choix d\'abord').toBeNull();
    for (const [l, genre] of [[v.choix!.recettes, 'recette'], [v.choix!.contraintes, 'contrainte']] as const) {
      expect(new Set(l.map(x => x.id)).size).toBe(3);
      expect(l.every(x => MODIFICATEURS[x.id]!.genre === genre && x.nom && x.texte && x.fois === 0)).toBe(true);
    }
    expect(systeme.serviceSansFin(compte).choix, 'rouvrir ne change pas les propositions').toEqual(v.choix);
    const absente = Object.keys(MODIFICATEURS).find(id => MODIFICATEURS[id]!.genre === 'recette' && !v.choix!.recettes.some(x => x.id === id))!;
    expect(refus(systeme.choisirService(compte, absente, v.choix!.contraintes[0]!.id))).toMatch(/parmi/);
    expect(refus(systeme.choisirService(compte, v.choix!.contraintes[0]!.id, v.choix!.recettes[0]!.id))).toMatch(/parmi/);
    choisir(1, 2);
    expect(refus(systeme.choisirService(compte, v.choix!.recettes[0]!.id, v.choix!.contraintes[0]!.id)), 'double appui').toMatch(/rien à choisir/);
    expect(systeme.combatService(compte)!.options).toMatchObject({ modificateurs: [v.choix!.recettes[1]!.id, v.choix!.contraintes[2]!.id], echelleVictuailles: 1.06, echelleDegats: 1.04 });
  });
  it('blessé, on ne retrouve que trois dixièmes de ses Victuailles', () => {
    ok(systeme.commencerService(compte));
    const { etat, contexte } = combattre(compte, { pret: systeme.combatService(compte)!.monstres, contexte: { special: 'service-sans-fin' }, jouer: false });
    trancher(etat, true);
    etat.combattants.find(c => c.id === a.id)!.victuailles = 10;
    systeme.finDeCombat(compte, etat, contexte);
    expect(a.victuailles).toBe(10 + Math.round(systeme.caracteristiques(a).victuaillesMax * 0.3));
  });
  it('perdu : le service s\'arrête, le palmarès retient les étages faits, la brigade se réveille au four', () => {
    ok(systeme.commencerService(compte));
    monter(4);
    ok(systeme.allumerFour(compte, 'prairie.village'));
    aller(a, 'prairie.champ');
    finir(systeme.combatService(compte), false);
    const v = systeme.serviceSansFin(compte);
    expect(v).toMatchObject({ etage: null, meilleurEtage: 3, choix: null });
    expect(v.palmares).toEqual([{ etage: 3, temps: compte.monde.temps, artisans: [{ nom: 'Mie', classe: 'levainqueur', niveau: a.niveau }] }]);
    expect(a).toMatchObject({ victuailles: 1, position: { carte: 'prairie.village' } });
    expect(compte.compteurs).toMatchObject({ 'service-etage': 3, 'service-etages': 3 });
    ok(systeme.commencerService(compte));
    expect(systeme.serviceSansFin(compte)).toMatchObject({ etage: 1, recettes: [], contraintes: [] });
    finir(systeme.combatService(compte), true);
    ok(systeme.arreterService(compte));
    expect(systeme.serviceSansFin(compte).palmares.map(p => p.etage)).toEqual([3, 1]);
    expect(compte.compteurs['service-etage'], 'le compteur garde le meilleur').toBe(3);
  });
  it('le palmarès garde l\'équipe qui a joué, pas celle du moment où l\'on s\'arrête', () => {
    ok(systeme.commencerService(compte));
    finir(systeme.combatService(compte), true);
    const niveau = compte.monde.serviceSansFin.enCours!.equipe![0]!.niveau, autre = creer(compte, { nom: 'Croûton', classe: 'merlanceur' });
    systeme.definirBrigade(compte, [autre.id]);
    ok(systeme.arreterService(compte));
    expect(systeme.serviceSansFin(compte).palmares.at(-1)).toMatchObject({ etage: 1, artisans: [{ nom: 'Mie', classe: 'levainqueur', niveau }] });
  });
  it('les règles s\'empilent et survivent à la sauvegarde ; abîmées, elles se réparent', () => {
    ok(systeme.commencerService(compte));
    monter(12);
    const avant = JSON.stringify(compte), { recettes, contraintes } = compte.monde.serviceSansFin.enCours!;
    expect(recettes).toHaveLength(11);
    expect(new Set(recettes).size, 'il n\'y en a que sept').toBeLessThan(11);
    expect(contraintes.filter(x => x === 'sans-pain').length).toBeLessThanOrEqual(1);
    expect(contraintes.filter(x => x === 'cuisine-etroite').length).toBeLessThanOrEqual(2);
    expect(systeme.serviceSansFin(compte).recettes.reduce((s, x) => s + x.fois, 0)).toBe(11);
    const { compte: relu, reparations } = systeme.chargerCompte(JSON.parse(avant));
    expect(reparations).toEqual([]);
    expect(JSON.stringify(relu)).toBe(avant);
    const abime = JSON.parse(avant);
    Object.assign(abime.monde.serviceSansFin, { enCours: { etage: 5, recettes: [...recettes, 'inconnue', 'toString'], contraintes: ['sans-pain', 7, recettes[0]] }, palmares: [{ etage: 'x' }, null, { etage: 4, temps: NaN, artisans: [] }] });
    const s = systeme.chargerCompte(abime).compte.monde.serviceSansFin;
    expect(s.enCours).toEqual({ etage: 5, recettes: [recettes[0]], contraintes: ['sans-pain'] });
    expect(systeme.serviceSansFin({ ...compte, monde: { ...compte.monde, serviceSansFin: s } }).palmares).toEqual([{ etage: 4, temps: compte.monde.temps, artisans: [] }]);
  });
  it('tous les cinq étages, un boss déjà vaincu revient, à la mesure de la brigade', () => {
    compte.monde.donjonsFinis.moulin = { fois: 1, meilleurDifficulte: 0, defis: [] };
    ok(systeme.commencerService(compte));
    monter(5);
    const p = systeme.combatService(compte)!;
    expect(p.contexte).toMatchObject({ boss: 'meunier', carteId: 'prairie.moulin-boss' });
    expect(p.monstres[0]).toMatchObject({ uid: 'meunier', niveau: a.niveau });
    const { r } = finir(p, true);
    expect(compte.compteurs['boss:meunier'] ?? 0, 'ce n\'est pas une vraie victoire de donjon').toBe(0);
    expect(compte.monde.donjonsFinis.moulin.fois).toBe(1);
    expect(r.zoneLiberee).toBeNull();
  });
  it('rapporte de plus en plus, et reste jouable très loin', () => {
    creer(compte, { nom: 'Noix', niveau: 200 });
    ok(systeme.definirBrigade(compte, compte.artisans.map(x => x.id)));
    ok(systeme.commencerService(compte));
    const taille = systeme.combatService(compte)!.monstres.length;
    const en = compte.monde.serviceSansFin.enCours!;
    en.etage = 101; en.recettes = Array<string>(100).fill('pate-levee'); en.contraintes = Array<string>(100).fill('monstres-epices');
    const p = systeme.combatService(compte)!;
    expect(p.monstres.length).toBeGreaterThan(taille);
    expect(p.monstres.length).toBeLessThanOrEqual(8);
    const { etat } = combattre(compte, { pret: p.monstres, options: { ...p.options, commande: 'aucune' }, contexte: p.contexte, jouer: false });
    expect(etat.combattants.every(c => Number.isFinite(c.victuaillesMax) && Number.isFinite((c.interne as { multDegats: number }).multDegats))).toBe(true);
    trancher(etat, true);
    const base = etat.resultat!.addition.xp[a.id]!, r = systeme.finDeCombat(compte, etat, { ...p.contexte, special: 'service-sans-fin' });
    expect(r.parArtisan[a.id]!.xp).toBe(base * 3);
  });
});

describe('Concours des Halles', () => {
  const brigadeDe = (...noms: string[]) => { for (const nom of noms) creer(compte, { nom, classe: 'patissorcier', niveau: 12 }); ok(systeme.definirBrigade(compte, compte.artisans.map(x => x.id))); };

  it('affiche trois brigades à portée, de la même taille et du même niveau, toujours les mêmes gens', () => {
    brigadeDe('Praline', 'Noix');
    const v = systeme.concours(compte);
    expect(v).toMatchObject({ cote: 1000, victoires: 0, defaites: 0, serie: 0, total: 33 });
    expect(v.adversaires).toHaveLength(3);
    expect(new Set(v.adversaires.map(x => x.id)).size).toBe(3);
    for (const b of v.adversaires) {
      expect(Math.abs(b.cote - 1000)).toBeLessThan(300);
      expect(b.artisans).toHaveLength(3);
      expect(b.artisans.every(x => Math.abs(x.niveau - 12) <= 1 && x.nom)).toBe(true);
      expect(b.gain - b.perte).toBeGreaterThanOrEqual(31);
      expect(b.gain).toBeGreaterThan(0);
      expect(b.perte).toBeLessThan(0);
    }
    expect(v.adversaires.map(x => x.cote)).toEqual(v.adversaires.map(x => x.cote).sort((x, y) => x - y));
    expect(systeme.concours(compte)).toEqual(v);
    expect(v.classement[v.rang - 1]).toMatchObject({ nom: 'Ta brigade', toi: true, rang: v.rang });
    expect(new Set(v.classement.map(l => l.nom)).size).toBe(33);
  });
  it('trois débutants derrière un maître n\'adoucissent pas l\'épreuve, ni ici ni au Service sans fin', () => {
    a.niveau = 200; brigadeDe('Praline', 'Noix', 'Anis');
    for (const x of compte.artisans.slice(1)) x.niveau = 1;
    for (const b of systeme.concours(compte).adversaires) for (const x of b.artisans) expect(Math.abs(x.niveau - 126)).toBeLessThanOrEqual(1);
    ok(systeme.commencerService(compte));
    expect(systeme.combatService(compte)!.monstres.every(m => m.niveau === 126)).toBe(true);
  });
  it('un vrai match se joue jusqu\'au bout, sans toucher aux Victuailles', () => {
    brigadeDe('Praline');
    a.victuailles = 5;
    const { id } = systeme.concours(compte).adversaires[1]!, m = systeme.combatConcours(compte, id)!;
    expect(m.artisans.every(x => x.victuailles === x.victuaillesMax)).toBe(true);
    expect(Object.keys(m.dessins)).toEqual(m.monstres.map(x => x.uid));
    expect(m.monstres.every(x => x.def.sorts.length >= 2 && x.victuaillesMax > 50)).toBe(true);
    const rang = (y: number) => [2, 3, 4, 5, 6, 7, 8, 9].map(x => [x, y] as [number, number]);
    const etat = combat.creerCombat({ carte: { nom: 'Halles', lignes: Array<string>(12).fill('.'.repeat(12)), departs: [{ artisans: rang(9), monstres: rang(3) }] }, artisans: m.artisans.map(x => ({ ...x, controle: 'ia' as const })), monstres: m.monstres, graine: 3, options: { ...m.options, commande: 'aucune' } });
    expect(reproches(etat)).toEqual([]);
    jouer(etat);
    const r = systeme.finDeCombat(compte, etat, m.contexte), { concours } = compte.monde;
    expect(concours.victoires + concours.defaites).toBe(1);
    expect(a.victuailles).toBe(5);
    expect(r.bestiaire, 'pas des monstres').toEqual([]);
    expect(messages().filter(t => /ta cote passe à/.test(t))).toHaveLength(1);
  });
  it('la cote monte, descend, et la série suit', () => {
    const match = (victoire: boolean) => { const { id, gain, perte } = systeme.concours(compte).adversaires[0]!, avant = compte.monde.concours.cote; finir(systeme.combatConcours(compte, id), victoire); expect(compte.monde.concours.cote - avant).toBe(victoire ? gain : perte); };
    aller(a, 'prairie.champ');
    match(true); match(true);
    expect(compte.monde.concours).toMatchObject({ victoires: 2, defaites: 0, serie: 2 });
    const haut = compte.monde.concours.cote;
    match(false); match(false);
    expect(compte.monde.concours).toMatchObject({ victoires: 2, defaites: 2, serie: -2 });
    expect(a.position.carte, 'perdre ne renvoie pas au four').toBe('prairie.champ');
    expect(compte.compteurs).toMatchObject({ 'concours-matchs': 4, 'concours-victoires': 2, 'concours-cote': haut });
  });
  it('l\'affiche change après chaque match, et suit la cote jusqu\'aux bords', () => {
    const vues = new Set<string>();
    for (let i = 0; i < 12; i++) { compte.monde.concours.defaites = i; for (const b of systeme.concours(compte).adversaires) vues.add(b.id); }
    expect(vues.size).toBe(7);
    for (const cote of [0, 1500, 5000]) {
      compte.monde.concours.cote = cote;
      const v = systeme.concours(compte);
      expect(v.adversaires).toHaveLength(3);
      for (const b of v.adversaires) { expect(b.gain).toBeGreaterThanOrEqual(0); expect(b.perte).toBeLessThanOrEqual(0); }
      expect(v.rang).toBe(cote === 5000 ? 1 : cote === 0 ? 33 : v.rang);
    }
  });
  it('refuse une brigade qui n\'est pas à l\'affiche ; tient aux niveaux 1 et 200', () => {
    expect(systeme.combatConcours(compte, 'concours.les-licornes')).toBeNull();
    for (const niveau of [1, 200]) {
      a.niveau = niveau;
      const m = systeme.combatConcours(compte, systeme.concours(compte).adversaires[2]!.id)!, [x] = m.monstres;
      expect(x!.niveau).toBeGreaterThanOrEqual(1);
      expect(x!.niveau).toBeLessThanOrEqual(200);
      expect(x!.def.cm).toBeGreaterThanOrEqual(6);
      expect(clair(JSON.stringify(m))).not.toMatch(/null,null|NaN/);
    }
  });
});

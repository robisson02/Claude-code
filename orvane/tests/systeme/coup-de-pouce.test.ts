// Le coup de pouce : après une défaite, un donjon, un boss ou un maître revient un peu moins fort.
import { beforeEach, describe, expect, it } from 'vitest';
import { systeme } from '../../src/systeme';
import { combat } from '../../src/combat';
import { verifierFin } from '../../src/combat/chute';
import { E } from '../../src/combat/interne';
import { COUP_DE_POUCE } from '../../src/systeme/constantes';
import type { ContexteCombat } from '../../src/types/api';
import type { Artisan, Compte } from '../../src/types/etat';
import { aller, combattre, creer, donner, ok, preparer } from './contenu';

let compte: Compte, a: Artisan;
beforeEach(() => { compte = preparer(); a = creer(compte, { niveau: 5 }); donner(a, 'cle-moulin', 3); aller(a, 'prairie.porte'); ok(systeme.entrerDonjon(compte, 'moulin', 0)); });

/** Un combat fini d'office, gagné ou perdu. */
function finir(contexte: Partial<ContexteCombat>, victoire: boolean): void {
  const c = combattre(compte, { jouer: false, contexte });
  combat.commencer(c.etat);
  for (const x of E(c.etat).combattants) if ((x.camp === 'monstres') === victoire) { x.vivant = false; x.victuailles = 0; }
  verifierFin(E(c.etat), []);
  expect(systeme.finDeCombat(compte, c.etat, c.contexte).victoire).toBe(victoire);
}
const salle = (n: number, difficulte = 0) => ({ donjon: { id: 'moulin', salle: n, difficulte } });
const perdre = (contexte: Partial<ContexteCombat>, fois = 1): void => { for (let i = 0; i < fois; i++) finir(contexte, false); };

describe('le coup de pouce', () => {
  it('une salle qui nous a battus revient moins forte, un peu plus à chaque fois, jusqu\'à un plancher', () => {
    expect(systeme.coupDePouce(compte, salle(0))).toBe(0);
    expect(systeme.combatDonjon(compte)!.options).toMatchObject({ echelleVictuailles: 1, echelleDegats: 1 });
    perdre(salle(0));
    expect(systeme.coupDePouce(compte, salle(0))).toBe(COUP_DE_POUCE.pct);
    ok(systeme.entrerDonjon(compte, 'moulin', 0));
    const { options } = systeme.combatDonjon(compte)!;
    expect(options!.echelleVictuailles).toBeCloseTo(0.9);
    expect(options!.echelleDegats).toBeCloseTo(0.9);
    perdre(salle(0), 9);
    expect(systeme.coupDePouce(compte, salle(0))).toBe(COUP_DE_POUCE.pct * COUP_DE_POUCE.max);
    expect(systeme.coupDePouce(compte, salle(1)), 'chaque salle a le sien').toBe(0);
  });
  it('s\'arrête à la première victoire', () => {
    perdre(salle(0), 3);
    finir(salle(0), true);
    expect(systeme.coupDePouce(compte, salle(0))).toBe(0);
    expect(Object.keys(compte.compteurs).filter(k => k.startsWith('echecs:'))).toEqual([]);
  });
  it('ne joue ni au Service du soir, ni contre un groupe ordinaire', () => {
    perdre(salle(0, 1), 2);
    perdre({ groupe: 'g1' }, 2);
    expect(systeme.coupDePouce(compte, salle(0, 1))).toBe(0);
    expect(systeme.coupDePouce(compte, salle(0))).toBe(0);
    expect(systeme.coupDePouce(compte, { groupe: 'g1' })).toBe(0);
    // Même après des défaites au service de midi, le soir garde toute sa force.
    perdre(salle(0), 2);
    expect(systeme.avecCoupDePouce(compte, salle(0, 2), { echelleVictuailles: 1.4, echelleDegats: 1.24 })).toEqual({ echelleVictuailles: 1.4, echelleDegats: 1.24 });
  });
  it('vaut aussi pour un boss défié de vive voix et pour un maître, chacun le sien', () => {
    perdre({ boss: 'meunier' });
    perdre({ special: 'duel', groupe: 'maitre' }, 2);
    expect(systeme.coupDePouce(compte, { boss: 'meunier' })).toBe(10);
    expect(systeme.coupDePouce(compte, { special: 'duel', groupe: 'maitre' })).toBe(20);
    expect(systeme.coupDePouce(compte, { special: 'duel', groupe: 'autre' })).toBe(0);
    for (const special of ['concours', 'service-sans-fin', 'didacticiel'] as const) expect(systeme.coupDePouce(compte, { special, boss: 'meunier', groupe: 'maitre' })).toBe(0);
  });
  it('se coupe dans les Réglages, et se retrouve quand on le remet', () => {
    perdre(salle(0), 2);
    systeme.changerOptions(compte, { coupDePouce: false });
    expect(systeme.coupDePouce(compte, salle(0))).toBe(0);
    systeme.changerOptions(compte, { coupDePouce: true });
    expect(systeme.coupDePouce(compte, salle(0))).toBe(20);
  });
  it('survit à la sauvegarde, et un compteur abîmé ne casse rien', () => {
    perdre(salle(0), 2);
    const relu = systeme.chargerCompte(JSON.stringify(compte)).compte;
    expect(relu.options.coupDePouce).toBe(true);
    expect(systeme.coupDePouce(relu, salle(0))).toBe(20);
    for (const v of [-4, NaN, Infinity, 1e9]) { compte.compteurs['echecs:moulin/0'] = v; expect([0, 50]).toContain(systeme.coupDePouce(compte, salle(0))); }
    const ancien = JSON.parse(JSON.stringify(compte)) as { options: Record<string, unknown> };
    delete ancien.options.coupDePouce;
    expect(systeme.chargerCompte(JSON.stringify(ancien)).compte.options.coupDePouce, 'une vieille partie l\'a d\'office').toBe(true);
  });
});

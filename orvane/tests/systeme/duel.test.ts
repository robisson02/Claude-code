// Le duel contre un maître du métier, et les gestes du métier que comptent les quêtes de classe.
import { beforeEach, describe, expect, it } from 'vitest';
import { systeme } from '../../src/systeme';
import { combat } from '../../src/combat';
import { verifierFin } from '../../src/combat/chute';
import { E } from '../../src/combat/interne';
import type { EtatCombat } from '../../src/combat/types';
import type { Case } from '../../src/types/commun';
import type { ActionDialogue, DialogueDef, ObjectifDef, PnjDef, QueteDef } from '../../src/types/contenu';
import type { Artisan, Compte } from '../../src/types/etat';
import { aller, combattre, creer, jouer, messages, ok, preparer } from './contenu';

const LEVAIN = { type: 'classe', classe: 'levainqueur' } as const;
const quete = (id: string, donneur: string, etapes: QueteDef['etapes']): QueteDef => ({ id, nom: `Quête ${id}`, type: 'classe', zone: 'prairie', niveau: 1, donneur, prealables: [LEVAIN], resume: '', etapes, recompenses: { titre: 'Main de maître' } });
const etape = (id: string, objectif: ObjectifDef, dialogue?: string): QueteDef['etapes'][number] => ({ id, texte: '', objectifs: [objectif], ...(dialogue ? { dialogue } : {}) });
const dialogue = (id: string, texte: string, ...actions: ActionDialogue[]): DialogueDef => ({ id, entrees: [{ noeud: 'dit' }], noeuds: [{ id: 'dit', texte, reponses: [{ texte: 'En garde !', actions }, { texte: 'Plus tard.' }] }] });
const MAITRE: PnjDef = { id: 'maitre', nom: 'Le maître', carte: 'prairie.village', dessin: { classe: 'levainqueur', sexe: 'f' }, role: 'quete', dialogue: 'dlg-maitre' };

let compte: Compte, a: Artisan;
beforeEach(() => {
  compte = preparer(f => {
    (f['zones/prairie/pnj.json'] as PnjDef[]).push(MAITRE);
    (f['zones/prairie/dialogues.json'] as DialogueDef[]).push(dialogue('dlg-maitre', 'Oui ?'), dialogue('q-duel.defi', 'Montre-moi.', { type: 'duel', pnj: 'maitre' }), dialogue('q-duel.fin', 'Bravo.', { type: 'terminer-quete', quete: 'q-duel' }));
    (f['zones/prairie/quetes.json'] as QueteDef[]).push(
      quete('q-duel', 'maitre', [etape('defi', { type: 'duel', pnj: 'maitre' }, 'q-duel.defi'), etape('fin', { type: 'parler', pnj: 'maitre' }, 'q-duel.fin')]), quete('q-geste', 'boulanger', [etape('seule', { type: 'geste', n: 3 })])
    );
  });
  a = creer(compte, { nom: 'Mie', niveau: 30 });
  aller(a, 'prairie.village');
});
const rang = (y: number): Case[] => [2, 3, 4, 5, 6, 7, 8, 9].map(x => [x, y]);
/** Le duel, mené jusqu'au bout d'office : gagné ou perdu. */
function croiser(victoire: boolean): EtatCombat {
  const d = systeme.combatDuel(compte, 'maitre')!, etat = combat.creerCombat({ carte: { nom: 'Pré', lignes: Array<string>(12).fill('.'.repeat(12)), departs: [{ artisans: rang(9), monstres: rang(3) }] }, artisans: d.artisans, monstres: d.monstres, graine: 3, options: { ...d.options, commande: 'aucune' } });
  combat.commencer(etat);
  for (const c of E(etat).combattants) if ((c.camp === 'monstres') === victoire) { c.vivant = false; c.victuailles = 0; }
  verifierFin(E(etat), []);
  systeme.finDeCombat(compte, etat, d.contexte);
  return etat;
}
/** Fin d'un combat ordinaire où chacun a fait tant de gestes. */
function apresCombat(gestes: Record<string, number>, abandon?: string): void {
  const { etat, contexte } = combattre(compte);
  E(etat).interne.gestes = gestes;
  for (const c of E(etat).combattants) if (c.id === abandon) c.interne.abandon = true;
  systeme.finDeCombat(compte, etat, contexte);
}
const compteurs = (x: Artisan, q: string): number[] => x.quetes[q]!.compteurs;

describe('le duel', () => {
  it('oppose le meneur, ventre plein, à un maître de son niveau et de sa classe à lui', () => {
    const b = creer(compte, { nom: 'Croûton', classe: 'patissorcier', niveau: 30 });
    ok(systeme.definirBrigade(compte, [a.id, b.id]));
    a.victuailles = 4;
    const d = systeme.combatDuel(compte, 'maitre')!, [m] = d.monstres;
    expect(d.artisans.map(x => x.id)).toEqual([a.id]);
    expect(d.artisans[0]!.victuailles).toBe(d.artisans[0]!.victuaillesMax);
    expect(d.monstres).toHaveLength(1);
    expect(m).toMatchObject({ nom: 'Le maître', niveau: 30, def: { famille: 'artisan', dessin: 'artisan.levainqueur' } });
    expect(m!.def.sorts.length).toBeGreaterThanOrEqual(3);
    expect(d.contexte).toMatchObject({ groupe: 'maitre', special: 'duel', carteId: 'prairie.village' });
  });
  it('ne se propose ni à quelqu\'un sans métier, ni à un absent', () => {
    expect(systeme.combatDuel(compte, 'boulanger')).toBeNull();
    expect(systeme.combatDuel(compte, 'personne')).toBeNull();
  });
  it('se lance depuis la conversation de l\'étape, et le maître porte la marque de la quête', () => {
    ok(systeme.accepterQuete(compte, a, 'q-duel'));
    const n = systeme.noeudDialogue(compte, a, systeme.dialogue(compte, a, MAITRE))!;
    expect(n.texte).toBe('Montre-moi.');
    const r = systeme.executer(compte, a, n.reponses[0]!.actions!);
    expect(r).toMatchObject({ refuse: false, effets: [{ type: 'duel', pnj: 'maitre' }] });
    expect(systeme.marqueurPnj(compte, a, 'maitre')).toBe('etape');
  });
  it('gagné : l\'étape avance, pour le meneur seulement', () => {
    const b = creer(compte, { nom: 'Croûton', niveau: 30 });
    ok(systeme.definirBrigade(compte, [a.id, b.id]));
    ok(systeme.accepterQuete(compte, a, 'q-duel'));
    if (!b.quetes['q-duel']) ok(systeme.accepterQuete(compte, b, 'q-duel'));
    croiser(true);
    expect(a.quetes['q-duel']!.etape).toBe('fin');
    expect(b.quetes['q-duel']!.etape, 'son duel reste à faire').toBe('defi');
    expect(compte.compteurs).toMatchObject({ 'duels-gagnes': 1, 'duel:maitre': 1 });
  });
  it('perdu : rien n\'avance, et rien ne se perd', () => {
    ok(systeme.accepterQuete(compte, a, 'q-duel'));
    a.victuailles = 40;
    const ble = a.ble;
    croiser(false);
    expect(a.quetes['q-duel']!.etape).toBe('defi');
    expect(a.victuailles).toBe(40);
    expect(a.ble).toBe(ble);
    expect(a.position.carte, 'on ne se réveille pas au four').toBe('prairie.village');
    expect(compte.compteurs['duels-gagnes'] ?? 0).toBe(0);
  });
  it('se joue pour de vrai jusqu\'au bout, aux niveaux 1, 100 et 200', () => {
    for (const niveau of [1, 100, 200]) {
      a.niveau = niveau;
      const d = systeme.combatDuel(compte, 'maitre')!, etat = combat.creerCombat({ carte: { nom: 'Pré', lignes: Array<string>(12).fill('.'.repeat(12)), departs: [{ artisans: rang(9), monstres: rang(3) }] }, artisans: d.artisans.map(x => ({ ...x, controle: 'ia' as const })), monstres: d.monstres, graine: niveau, options: { commande: 'aucune' } });
      // Les sorts d'essai n'ont ni vrai nom ni limite : on ne lit que le reste.
      expect(etat.avertissements.filter(t => !/^levainqueur\.sort-/.test(t))).toEqual([]);
      jouer(etat);
      expect(JSON.stringify(d.monstres).replace('"zone":null', '')).not.toMatch(/null|NaN/);
    }
  });
});

describe('le geste du métier', () => {
  it('avance d\'un combat à l\'autre, gagné ou perdu', () => {
    ok(systeme.accepterQuete(compte, a, 'q-geste'));
    apresCombat({ [a.id]: 2 });
    expect(compteurs(a, 'q-geste')).toEqual([2]);
    expect(compte.compteurs['gestes:levainqueur']).toBe(2);
    apresCombat({ [a.id]: 4 });
    expect(systeme.quetesARendre(a, 'boulanger').map(q => q.id)).toEqual(['q-geste']);
  });
  it('est à chacun : celui des autres ne compte pas, celui d\'un combat abandonné non plus', () => {
    const b = creer(compte, { nom: 'Croûton', classe: 'patissorcier', niveau: 30 });
    ok(systeme.definirBrigade(compte, [a.id, b.id]));
    ok(systeme.accepterQuete(compte, a, 'q-geste'));
    apresCombat({ [b.id]: 5 });
    expect(compteurs(a, 'q-geste')).toEqual([0]);
    expect(compte.compteurs).toMatchObject({ 'gestes:patissorcier': 5 });
    apresCombat({ [a.id]: 3 }, a.id);
    expect(compteurs(a, 'q-geste')).toEqual([0]);
  });
});

describe('une quête de classe', () => {
  it('ne se propose qu\'aux gens du métier', () => {
    const b = creer(compte, { nom: 'Croûton', classe: 'patissorcier', niveau: 30 }), siennes = (x: Artisan) => systeme.quetesProposees(compte, x).filter(q => q.type === 'classe').map(q => q.id);
    expect(siennes(a)).toEqual(expect.arrayContaining(['q-duel', 'q-geste']));
    expect(siennes(b)).toEqual([]);
    expect(messages()).toEqual([]);
  });
});

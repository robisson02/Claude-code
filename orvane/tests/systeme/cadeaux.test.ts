// Ce qu'on nous tend s'enfile aussitôt quand la place est vide ; et après une défaite, on dit ce qui manque à la tenue.
import { beforeEach, describe, expect, it } from 'vitest';
import { systeme } from '../../src/systeme';
import { D } from '../../src/donnees';
import type { Fichiers } from '../../src/donnees/charge';
import type { QueteDef } from '../../src/types/contenu';
import type { Artisan, Compte } from '../../src/types/etat';
import { clair, creer, donner, ok, preparer } from './contenu';

let compte: Compte, a: Artisan;
const tendre = (objet: string, n = 1): string => systeme.executer(compte, a, [{ type: 'donner', objet, n }]).textes.map(clair).join(' ');
const ajouter = (f: Fichiers): void => { (f['zones/prairie/quetes.json'] as QueteDef[]).push({ id: 'q-coiffe', nom: 'La coiffe', type: 'didacticiel', zone: 'prairie', niveau: 1, donneur: 'boulanger', prealables: [], resume: 'Se couvrir.', etapes: [{ id: 'seule', texte: '', objectifs: [{ type: 'equiper', objet: 'toque-paille' }] }], recompenses: {} }); };
beforeEach(() => { compte = preparer(ajouter); a = creer(compte, { niveau: 30 }); a.equipement = {}; a.sac = []; });

describe('un cadeau à porter', () => {
  it('va droit à sa place si elle est vide, sinon dans le sac', () => {
    expect(tendre('toque-paille')).toMatch(/^Tu reçois .*\. Aussitôt dit, aussitôt porté !$/);
    expect([a.equipement.toque?.ref, systeme.compter(a, 'toque-paille')]).toEqual(['toque-paille', 0]);
    const portee = a.equipement.toque!.uid;
    expect(tendre('toque-paille')).not.toContain('Aussitôt');
    expect([a.equipement.toque!.uid, systeme.compter(a, 'toque-paille')]).toEqual([portee, 1]);
  });
  it('attend dans le sac quand une quête apprend justement à le porter', () => {
    ok(systeme.accepterQuete(compte, a, 'q-coiffe'));
    expect(tendre('toque-paille')).not.toContain('Aussitôt');
    expect([a.equipement.toque, systeme.compter(a, 'toque-paille')]).toEqual([undefined, 1]);
    // Une autre pièce, elle, s'enfile
    expect(tendre('sabots-paille')).toContain('Aussitôt');
  });
  it('attend aussi quand le niveau manque', () => {
    a.niveau = 1;
    expect(tendre('grande-toque')).not.toContain('Aussitôt');
    expect([a.equipement.toque, systeme.compter(a, 'grande-toque')]).toEqual([undefined, 1]);
  });
});

describe('le conseil après une défaite', () => {
  it('parle des points, puis du sac, puis des places vides, et se tait quand tout va bien', () => {
    systeme.reprendrePoints(a);
    expect(clair(systeme.conseilDeTenue(a)!)).toBe('145 points attendent d\'être placés.');
    systeme.repartir(a);
    expect(clair(systeme.conseilDeTenue(a)!)).toBe('rien sur la tête, rien sur le ventre, rien autour du cou ? L\'Établi et les marchands ont ce qu\'il faut.');
    donner(a, 'sabots-paille');
    expect(clair(systeme.conseilDeTenue(a)!)).toContain('le sac a de quoi la remplir');
    systeme.equiperMeilleur(a);
    expect(clair(systeme.conseilDeTenue(a)!)).not.toContain('aux pieds');
    // Une seule place vide : pas de quoi en parler. Mais au niveau 30, des pièces de débutant ont pris de l'âge.
    for (const p of ['toque', 'tablier', 'medaille', 'ceinture'] as const) a.equipement[p] = { ...a.equipement.sabots! };
    expect(clair(systeme.conseilDeTenue(a)!)).toBe('la tenue en est restée au niveau 1. L\'Établi et les marchands ont mieux.');
    compte.monde.cartesVues.push('grand-etal.place');
    expect(clair(systeme.conseilDeTenue(a)!)).toBe('la tenue en est restée au niveau 1. L\'Établi, les marchands et le Comptoir ont mieux.');
    a.niveau = 14;
    expect(systeme.conseilDeTenue(a)).toBeNull();
  });
});

describe('ce qui irait mieux, sur un étal', () => {
  const etal = (prix: number, ...ids: string[]) => ids.map(id => ({ def: D.objet(id), prix }));
  it('ne montre que ce qu\'on peut payer, porter tout de suite, et qui améliore la tenue', () => {
    const l = etal(40, 'toque-paille', 'sabots-paille', 'grande-toque', 'pain-de-route');
    expect([...systeme.bonsAchats(a, l, 100)].sort()).toEqual(['grande-toque', 'sabots-paille']);
    expect([...systeme.bonsAchats(a, l, 39)]).toEqual([]);
    a.niveau = 10;
    expect([...systeme.bonsAchats(a, l, 100)].sort()).toEqual(['sabots-paille', 'toque-paille']);
    // Rien n'a bougé : ni la tenue, ni le sac
    expect([Object.keys(a.equipement), a.sac.filter(o => o.uid.startsWith('etal/'))]).toEqual([[], []]);
  });
  it('se tait sur ce qu\'on a déjà, ou en mieux', () => {
    donner(a, 'sabots-paille');
    expect([...systeme.bonsAchats(a, etal(40, 'sabots-paille'), 100)]).toEqual([]);
    donner(a, 'grande-toque');
    systeme.equiperMeilleur(a);
    expect([...systeme.bonsAchats(a, etal(40, 'toque-paille'), 100)]).toEqual([]);
  });
});

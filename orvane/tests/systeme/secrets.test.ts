// Les secrets : chaque geste perce le sien, au bon moment, une seule fois ; le trésor est donné, compté, et le titre reste.
import { beforeEach, describe, expect, it } from 'vitest';
import { systeme } from '../../src/systeme';
import type { Fichiers } from '../../src/donnees/charge';
import { D } from '../../src/donnees';
import type { SuiteSecret } from '../../src/systeme/secrets';
import type { SecretDef } from '../../src/types/contenu';
import type { Artisan, Compte } from '../../src/types/etat';
import { creer, donner, entendu, preparer } from './contenu';

const secret = (id: string, geste: SecretDef['geste'], o: Partial<SecretDef> = {}): SecretDef => ({
  id: `prairie.${id}`, nom: `Secret ${id}`, zone: 'prairie', carte: 'prairie.champ', signe: 'puits', indice: `Indice ${id}.`, encore: 'Encore…', trouve: 'Bravo.', geste,
  recompenses: { xp: 40, ble: 25, objets: [{ objet: 'farine', n: 3 }] }, ...o
});
const SECRETS: SecretDef[] = [
  secret('trois-coups', { type: 'toucher', n: 3 }, { recompenses: { ble: 25, titre: 'Bras de fer' } }), secret('nuit', { type: 'toucher', n: 1 }, { visible: { type: 'heure', de: 22, a: 4 } }),
  secret('midi', { type: 'toucher', n: 1 }, { quand: { type: 'heure', de: 12, a: 13 } }), secret('sablier', { type: 'attendre', secondes: 30 }), secret('manege', { type: 'tourner', n: 2 }),
  secret('offrande', { type: 'apporter', n: 1 }), secret('sel', { type: 'apporter', n: 2, objet: 'sel' }), secret('retours', { type: 'revenir', n: 3 }, { carte: 'prairie.porte' }),
  secret('enigme', { type: 'repondre', questions: [{ texte: 'Un ?', bonne: 'Oui', autres: ['Non', 'Si'] }, { texte: 'Deux ?', bonne: 'Trois', autres: ['Quatre'] }] })
];
let compte: Compte, a: Artisan;
const heure = (h: number): void => { compte.monde.temps = 1440 * 2 + h * 60; };
beforeEach(() => {
  compte = preparer((f: Fichiers) => { f['zones/prairie/secrets.json'] = SECRETS; });
  a = creer(compte, { niveau: 5 });
  heure(10);
});
const S = (id: string): SecretDef => D.secret(`prairie.${id}`);
const quoi = (s: SuiteSecret | null): string => s?.quoi ?? 'rien';
const farine = (): number => systeme.compter(a, 'farine');

describe('les gestes', () => {
  it('toucher : l\'indice d\'abord, puis un encouragement, puis le trésor', () => {
    const e = systeme.essaiSecret(), s = S('trois-coups');
    expect(systeme.toucherSecret(compte, a, s, e)).toEqual({ quoi: 'avance', texte: s.indice, reste: 2 });
    expect(systeme.toucherSecret(compte, a, s, e)).toEqual({ quoi: 'avance', texte: s.encore, reste: 1 });
    const fin = systeme.toucherSecret(compte, a, s, e);
    expect(fin).toMatchObject({ quoi: 'trouve', gains: { ble: 25, titre: 'Bras de fer' } });
    expect(a.ble).toBe(25);
    expect(systeme.titres(compte, a)).toContain('Bras de fer');
    // Une seule fois, même en insistant
    expect(quoi(systeme.toucherSecret(compte, a, s, e))).toBe('indice');
    expect(a.ble).toBe(25);
    expect(compte.compteurs.secrets).toBe(1);
  });

  it('un signe à éclipses ne se montre qu\'à son heure, et reste une fois trouvé', () => {
    const s = S('nuit');
    expect(systeme.secretVisible(compte, a, s)).toBe(false);
    expect(quoi(systeme.toucherSecret(compte, a, s, systeme.essaiSecret()))).toBe('indice');
    heure(23);
    expect(systeme.secretVisible(compte, a, s)).toBe(true);
    expect(quoi(systeme.toucherSecret(compte, a, s, systeme.essaiSecret()))).toBe('trouve');
    heure(10);
    expect(systeme.secretVisible(compte, a, s)).toBe(true);
  });

  it('à la mauvaise heure, on ne lit que l\'indice', () => {
    const s = S('midi'), e = systeme.essaiSecret();
    expect(systeme.toucherSecret(compte, a, s, e)).toEqual({ quoi: 'indice', texte: s.indice });
    heure(12.5);
    expect(quoi(systeme.toucherSecret(compte, a, s, e))).toBe('trouve');
  });

  it('attendre : bouger remet le sablier à zéro, et l\'on est encouragé en chemin', () => {
    const s = S('sablier'), e = systeme.essaiSecret(), passe = (n: number, bouge = false): string[] => Array.from({ length: n }, () => quoi(systeme.attendreSecret(compte, a, s, e, 1, bouge)));
    expect(passe(20).filter(x => x === 'avance')).toHaveLength(1);
    passe(1, true);
    expect(passe(29)).not.toContain('trouve');
    expect(passe(1)).toEqual(['trouve']);
    expect(passe(40)).not.toContain('trouve');
  });

  it('tourner : deux tours dans le même sens ; revenir sur ses pas les défait', () => {
    const s = S('manege'), e = systeme.essaiSecret(), pas = (n: number, sens = 1): string[] => Array.from({ length: n }, () => quoi(systeme.tournerSecret(compte, a, s, e, sens * Math.PI / 4)));
    expect(pas(8)).toContain('avance');
    pas(8, -1);
    expect(pas(15)).not.toContain('trouve');
    expect(pas(2)).toContain('trouve');
  });

  it('apporter : on choisit dans le sac ; rien n\'est pris sans que le trésor s\'ouvre', () => {
    const libre = S('offrande'), sel = S('sel');
    expect(quoi(systeme.toucherSecret(compte, a, libre, systeme.essaiSecret()))).toBe('indice');
    donner(a, 'farine', 2); donner(a, 'sel', 1); donner(a, 'soupe', 4);
    const d = systeme.toucherSecret(compte, a, libre, systeme.essaiSecret());
    expect(d.quoi === 'donner' && d.objets.map(o => [o.ref, o.n])).toEqual([['farine', 2], ['sel', 1]]);
    expect(quoi(systeme.donnerAuSecret(compte, a, libre, 'soupe'))).toBe('indice');
    expect(systeme.compter(a, 'soupe')).toBe(4);
    expect(quoi(systeme.donnerAuSecret(compte, a, libre, 'farine'))).toBe('trouve');
    expect(farine()).toBe(2 - 1 + 3);
    // Un secret qui demande deux sels n'en prend pas un seul
    expect(quoi(systeme.toucherSecret(compte, a, sel, systeme.essaiSecret()))).toBe('indice');
    expect(quoi(systeme.donnerAuSecret(compte, a, sel, 'sel'))).toBe('indice');
    expect(systeme.compter(a, 'sel')).toBe(1);
    donner(a, 'sel', 1, 'encore');
    expect(quoi(systeme.toucherSecret(compte, a, sel, systeme.essaiSecret()))).toBe('donner');
    expect(quoi(systeme.donnerAuSecret(compte, a, sel, 'sel'))).toBe('trouve');
    expect(systeme.compter(a, 'sel')).toBe(0);
  });

  it('répondre : une erreur ramène à la première question', () => {
    const s = S('enigme'), e = systeme.essaiSecret(), dire = (r: string) => systeme.repondreAuSecret(compte, a, s, e, r);
    const q = systeme.toucherSecret(compte, a, s, e);
    expect(q.quoi === 'question' && [q.texte, [...q.reponses].sort()]).toEqual(['Un ?', ['Non', 'Oui', 'Si']]);
    expect(dire('Oui')).toMatchObject({ quoi: 'question', texte: 'Deux ?' });
    expect(quoi(dire('Quatre'))).toBe('indice');
    expect(systeme.toucherSecret(compte, a, s, e)).toMatchObject({ quoi: 'question', texte: 'Un ?' });
    dire('Oui');
    expect(quoi(dire('Trois'))).toBe('trouve');
  });

  describe('revenir : trois entrées de suite par le même côté, et non trois entrées en tout', () => {
    const entrer = (de: string, vers = 'prairie.porte') => systeme.revenirSecret(compte, a, vers, de), geste = (de: string) => { const r = entrer(de); return r && quoi(r.suite); };

    it('un autre côté fait tout reprendre ; un détour, non', () => {
      expect(geste('prairie.champ')).toBeNull();
      entrer('prairie.porte', 'prairie.champ');
      expect(geste('prairie.champ')).toBe('avance');
      expect(geste('prairie.village')).toBeNull();
      expect(geste('prairie.champ')).toBeNull();
      expect(geste('prairie.champ')).toBe('avance');
      // Aller plus loin, puis revenir par le même côté : c'est toujours le même côté
      entrer('prairie.porte', 'prairie.champ'); entrer('prairie.champ', 'prairie.village'); entrer('prairie.village', 'prairie.champ');
      expect(geste('prairie.champ')).toBe('trouve');
      expect(geste('prairie.champ')).toBeNull();
    });
    it('sortir d\'abord par l\'autre bord n\'empêche rien', () => {
      expect(geste('prairie.village')).toBeNull();
      for (const suite of [null, 'avance', 'trouve']) { entrer('prairie.porte', 'prairie.champ'); expect(geste('prairie.champ')).toBe(suite); }
    });
  });
});

describe('le carnet', () => {
  it('garde le nom des secrets trouvés, et l\'indice des cartes visitées', () => {
    const vu = () => Object.fromEntries(systeme.secrets(compte).flatMap(z => z.liste).map(x => [x.def.id.split('.')[1], [x.trouve, x.indice]]));
    expect(vu()['trois-coups']).toEqual([false, false]);
    compte.monde.cartesVues.push('prairie.champ');
    expect(vu()['trois-coups']).toEqual([false, true]);
    expect(vu().retours).toEqual([false, false]);
    heure(12);
    systeme.toucherSecret(compte, a, S('midi'), systeme.essaiSecret());
    expect(vu().midi).toEqual([true, true]);
  });

  it('un secret trouvé le reste après une sauvegarde, et son gain se voit', () => {
    heure(12);
    const xp = a.xp + a.niveau * 1e6;
    systeme.toucherSecret(compte, a, S('midi'), systeme.essaiSecret());
    expect(a.xp + a.niveau * 1e6).toBeGreaterThan(xp);
    expect(farine()).toBe(3);
    expect(entendu['compte:change']?.some(c => c.raison === 'secret')).toBe(true);
    const relu = systeme.chargerCompte(JSON.stringify(compte)).compte!;
    expect(systeme.secretTrouve(relu, 'prairie.midi')).toBe(true);
    expect(systeme.secretTrouve(relu, 'prairie.nuit')).toBe(false);
  });
});

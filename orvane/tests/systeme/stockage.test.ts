// La sauvegarde sur l'appareil : la copie de secours, l'appareil plein ou qui refuse, et la vraie date du calendrier.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { bus } from '../../src/noyau/bus';
import { horloge } from '../../src/noyau/horloge';
import { jeu } from '../../src/noyau/jeu';
import { stockage } from '../../src/noyau/stockage';
import { nouveauCompte } from '../../src/systeme/compte';

/** Un appareil d'essai : `place` caractères en tout ; 0, il refuse tout. */
class Appareil {
  readonly textes = new Map<string, string>(); ecritures = 0;
  constructor(public place = Infinity) {}
  getItem(k: string): string | null { return this.textes.get(k) ?? null; }
  removeItem(k: string): void { this.textes.delete(k); }
  setItem(k: string, v: string): void {
    const reste = [...this.textes].reduce((n, [cle, t]) => (cle === k ? n : n + t.length), 0);
    if (reste + v.length > this.place) throw new Error('plein');
    this.textes.set(k, v); this.ecritures++;
  }
}
let appareil: Appareil, essai = 0, nom = '';
const brancher = (a: Appareil) => { appareil = a; vi.stubGlobal('localStorage', a); };
beforeEach(() => { brancher(new Appareil()); nom = `essai-${++essai}`; });
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });
const lu = (suffixe = '') => { const t = appareil.getItem(`orvane.${nom}${suffixe}`); return t === null ? null : JSON.parse(t); };
const MIN = 60_000;

describe('sauvegarde', () => {
  it('ne réécrit pas un texte inchangé, et laisse vieillir la copie de secours', () => {
    expect(stockage.ecrire(nom, { n: 1 }, 0)).toBe(true);
    expect(stockage.ecrire(nom, { n: 1 }, 1)).toBe(true);
    expect(appareil.ecritures).toBe(1);
    stockage.ecrire(nom, { n: 2 }, 1 * MIN);
    expect([lu(), lu('.secours')]).toEqual([{ n: 2 }, { n: 1 }]);
    stockage.ecrire(nom, { n: 3 }, 2 * MIN); stockage.ecrire(nom, { n: 4 }, 5 * MIN);
    expect([lu(), lu('.secours')]).toEqual([{ n: 4 }, { n: 1 }]);
    stockage.ecrire(nom, { n: 5 }, 6 * MIN);
    expect([lu(), lu('.secours')]).toEqual([{ n: 5 }, { n: 4 }]);
  });
  it('une sauvegarde abîmée ne remplace jamais la bonne copie', () => {
    appareil.textes.set(`orvane.${nom}`, '{"n":7,"art'); appareil.textes.set(`orvane.${nom}.secours`, '{"n":6}');
    expect(stockage.lire(nom)).toEqual({ n: 6 });
    stockage.ecrire(nom, { n: 8 }, 0);
    expect([lu(), lu('.secours')]).toEqual([{ n: 8 }, { n: 6 }]);
  });
  it('appareil plein : la copie laisse sa place à la vraie sauvegarde', () => {
    const long = (n: number, c: string) => ({ t: c.repeat(n) });
    stockage.ecrire(nom, long(40, 'a'), 0); stockage.ecrire(nom, long(40, 'b'), 1 * MIN);
    appareil.place = 110;
    expect(stockage.ecrire(nom, long(80, 'c'), 2 * MIN)).toBe(true);
    expect([lu(), lu('.secours')]).toEqual([long(80, 'c'), null]);
  });
  it('appareil qui refuse : on le sait, et l’ancienne sauvegarde reste', () => {
    stockage.ecrire(nom, { n: 1 }, 0); stockage.ecrire(nom, { n: 2 }, 1);
    appareil.place = 0;
    expect(stockage.ecrire(nom, { n: 3 }, 9 * MIN)).toBe(false);
    expect(lu()).toEqual({ n: 2 });
    // Tant que le jeu reste ouvert, c'est la partie d'aujourd'hui que l'on relit, pas la vieille copie
    expect(stockage.lire(nom)).toEqual({ n: 3 });
    expect(stockage.mettreDeCote(nom)).toBe(false);
    expect(JSON.parse(stockage.deCote(nom)!)).toEqual({ n: 3 });
    appareil.place = Infinity;
    expect(stockage.ecrire(nom, { n: 4 }, 10 * MIN)).toBe(true);
    expect([lu(), stockage.lire(nom)]).toEqual([{ n: 4 }, { n: 4 }]);
    expect(stockage.mettreDeCote(nom)).toBe(true);
  });
  it('une partie mise de côté se retrouve, et s’efface avec le reste', () => {
    stockage.ecrire(nom, { n: 1 }, 0); stockage.mettreDeCote(nom); stockage.ecrire(nom, { n: 2 }, 1);
    expect(JSON.parse(stockage.deCote(nom)!)).toEqual({ n: 1 });
    stockage.effacer(nom);
    expect([stockage.lire(nom), stockage.deCote(nom), appareil.textes.size]).toEqual([null, null, 0]);
  });
  it('le jeu prévient au premier refus, le rappelle de loin en loin, et se tait quand ça remarche', () => {
    vi.useFakeTimers({ now: 1_000_000 });
    const dits: boolean[] = [], lacher = bus.sur('sauvegarde:refusee', s => dits.push(s.premiere)), c = nouveauCompte();
    jeu.installer(c);
    const sauver = (minutes: number) => { vi.advanceTimersByTime(minutes * MIN); c.monde.temps++; return jeu.sauver(); };
    expect([sauver(0), jeu.enregistre]).toEqual([true, true]);
    appareil.textes.clear(); appareil.place = 0;
    expect([sauver(1), jeu.enregistre, sauver(1), sauver(2)]).toEqual([false, false, false, false]);
    expect(dits).toEqual([true]);
    sauver(9);
    expect(dits).toEqual([true, false]);
    appareil.place = Infinity;
    expect([sauver(1), jeu.enregistre]).toEqual([true, true]);
    appareil.textes.clear(); appareil.place = 0; sauver(1);
    expect(dits).toEqual([true, false, true]);
    lacher();
  });
  it('la même partie dans deux fenêtres : celle qui est dépassée n’écrit plus et le dit une fois', () => {
    let dit = 0; const lacher = bus.sur('sauvegarde:ailleurs', () => { dit++; }), lire = () => JSON.parse(appareil.getItem('orvane.compte')!).monde.temps;
    const autre = (temps: number) => { const c = nouveauCompte(); c.monde.temps = temps; appareil.textes.set('orvane.compte', JSON.stringify(c)); };
    jeu.charger(); jeu.compte.monde.temps = 5;
    expect([jeu.sauver(), lire(), jeu.sauver(), dit]).toEqual([true, 5, true, 0]);
    autre(900); jeu.compte.monde.temps = 6;
    expect([jeu.sauver(), jeu.sauver(), jeu.depassee(), lire(), dit]).toEqual([false, false, true, 900, 1]);
    // Reprendre ici : la partie la plus récente, et l'on peut de nouveau enregistrer
    jeu.charger(); expect(jeu.compte.monde.temps).toBe(900); jeu.compte.monde.temps = 901;
    expect([jeu.sauver(), lire(), jeu.depassee()]).toEqual([true, 901, false]);
    // Tout effacer ici ne passe pas pour l'œuvre d'une autre fenêtre ; une partie commencée ailleurs pendant ce temps, si
    stockage.effacer('compte'); jeu.installer(nouveauCompte()); expect([jeu.sauver(), dit]).toEqual([true, 1]);
    appareil.textes.clear(); jeu.charger(); autre(30); expect([jeu.sauver(), lire(), dit]).toEqual([false, 30, 2]);
    lacher(); jeu.charger();
  });
  it('un appareil qui range le texte à sa façon ne fait pas croire à une autre fenêtre', () => {
    class Rangeur extends Appareil { override getItem(k: string): string | null { const t = super.getItem(k); return t === null ? null : `${t} `; } }
    brancher(new Rangeur()); jeu.charger();
    for (let i = 1; i < 4; i++) { jeu.compte.monde.temps = i; expect([jeu.sauver(), jeu.depassee()]).toEqual([true, false]); }
  });
});

describe('calendrier', () => {
  const rang = (a: number, m: number, j: number) => horloge.jourReel(new Date(a, m - 1, j, 23, 30));
  it('une date garde sa page, année bissextile ou non', () => {
    for (const an of [2026, 2027, 2028]) expect([rang(an, 1, 1), rang(an, 2, 28), rang(an, 3, 1), rang(an, 12, 25), rang(an, 12, 31)], String(an)).toEqual([1, 59, 61, 360, 366]);
    expect(rang(2028, 2, 29)).toBe(60);
  });
});

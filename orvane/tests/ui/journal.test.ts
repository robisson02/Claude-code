// Le journal du combat : ce qu'il raconte, et ce qu'il tait.
import { beforeAll, describe, expect, it } from 'vitest';
import { combat } from '../../src/combat';
import type { Etat } from '../../src/combat/interne';
import type { ResultatAction } from '../../src/combat/types';
import type { Case } from '../../src/types/commun';
import { D } from '../../src/donnees';
import { Journal, parCible, type ActionNotee } from '../../src/ui/hud/journal';
import { combatDeBoss, toutInstaller } from '../combat/brigade';
import { actif, D as degats, debut, mk, Sp, type Mise } from '../combat/fiches';

/** Joue une action et la raconte comme la scène : ce qu'on voyait avant, ce qu'on a le droit de voir passer, ce qu'on voit après. */
function raconter(j: Journal, e: Etat, f: () => ResultatAction): void {
  const avant = combat.vuePour(e as never, 'artisans'), r = f(), apres = combat.vuePour(e as never, 'artisans');
  if (!r.ok) throw new Error(r.raison);
  for (const x of combat.evenementsPour(e as never, r.evenements, 'artisans')) j.noter(x, avant, apres);
}
/** Un combat déjà commencé, et son journal ouvert dès le premier tour. */
function service(o: Mise): [Journal, Etat] {
  const e = mk(o), j = new Journal(), vu = combat.vuePour(e as never, 'artisans');
  for (const x of combat.evenementsPour(e as never, debut.evenements, 'artisans')) j.noter(x, vu, vu);
  return [j, e];
}
const lance = (j: Journal, e: Etat, id: string, sort: string, c: Case): void => raconter(j, e, () => combat.lancer(e as never, id, sort, c));
const marche = (j: Journal, e: Etat, id: string, c: Case): void => raconter(j, e, () => combat.deplacer(e as never, id, c));
const passe = (j: Journal, e: Etat): void => raconter(j, e, () => combat.finDuTour(e as never, actif(e)!.id));
const toutes = (j: Journal): ActionNotee[] => j.manches.flatMap(m => m.tours.flatMap(t => t.actions));
const dit = (j: Journal, a: ActionNotee): string => [a.acteur ? `${j.nom(a.acteur)} :` : '', a.texte, a.detail ?? '', ...parCible(a.effets).map(x => `[${j.nom(x.cible)} ${x.l.map(y => y.texte).join(', ')}]`)].filter(Boolean).join(' ');
const texte = (j: Journal): string[] => j.manches.flatMap(m => m.tours.flatMap(t => t.actions.map(a => `${m.n} ${t.qui ? j.nom(t.qui) : '-'} | ${dit(j, a)}`)));

beforeAll(() => { toutInstaller(); });

describe('le journal du combat', () => {
  const coup = Sp({ id: 'coup', nom: 'Coup de pelle', cm: 1, effets: [degats(12)] }), flamme = Sp({ id: 'flamme', nom: 'Flamme', cm: 1, effets: [degats(5), { type: 'etat', etat: 'brule', tours: 2 } as never] });
  const duel = (): [Journal, Etat] => service({ artisans: [{ id: 'a', nom: 'Praline', cm: 10, pas: 6, ouverture: 999, sorts: [coup, flamme], case: [2, 2] } as never], monstres: [{ id: 'm', nom: 'Grumeau', victuailles: 900, case: [6, 2], sorts: [Sp({ id: 'mord', nom: 'Morsure', cm: 1, effets: [degats(7)] })] }] });
  it('dit ce qu\'un sort efface, et se tait sur ce qui finit tout seul', () => {
    const eponge = Sp({ id: 'eponge', nom: 'Éponge', cm: 1, cible: 'soi', touche: 'lanceur', rayon: { min: 0, max: 0 }, effets: [{ type: 'dissipe', quoi: 'tout' }] } as never), elan = Sp({ id: 'elan', nom: 'Élan', cm: 1, cible: 'soi', touche: 'lanceur', rayon: { min: 0, max: 0 }, effets: [{ type: 'bonus', carac: 'pas', valeur: 1, tours: 3 }, { type: 'bouclier', valeur: 9, tours: 3 }] } as never);
    const chauffe = Sp({ id: 'chauffe', nom: 'Chauffe', cm: 1, effets: [{ type: 'etat', etat: 'brule', tours: 2 } as never] }), gomme = Sp({ id: 'gomme', nom: 'Gomme', cm: 1, effets: [{ type: 'dissipe', quoi: 'tout' } as never] });
    const [j, e] = service({ artisans: [{ id: 'a', nom: 'Praline', cm: 10, pas: 6, ouverture: 999, sorts: [eponge, elan], case: [2, 2] } as never], monstres: [{ id: 'm', nom: 'Grumeau', cm: 10, sorts: [chauffe, gomme], case: [6, 2] } as never] });
    passe(j, e); lance(j, e, 'm', 'chauffe', [2, 2]); passe(j, e);
    lance(j, e, 'a', 'eponge', [2, 2]); lance(j, e, 'a', 'elan', [2, 2]); passe(j, e);
    lance(j, e, 'm', 'gomme', [2, 2]);
    const l = texte(j).join('\n');
    expect(l).toContain('Éponge [Praline effacé : Brûlé]');
    expect(l).toMatch(/Gomme \[Praline (?=.*effacé : bouclier)(?=.*effacé : \+1 Pas)/);
    expect(l).not.toContain('fin de «');
  });
  it('dit qui fait quoi à qui, au bon tour et à la bonne manche', () => {
    const [j, e] = duel();
    expect(actif(e)!.id).toBe('a');
    lance(j, e, 'a', 'coup', [6, 2]); passe(j, e);
    lance(j, e, 'm', 'mord', [2, 2]); passe(j, e);
    const l = texte(j);
    expect(l[0]).toMatch(/^1 Praline \| Coup de pelle \[Grumeau −\d+\]$/);
    expect(l.find(x => x.includes('Morsure'))).toMatch(/^1 Grumeau \| Morsure \[Praline −\d+\]$/);
    expect(j.manches.at(-1)!.n).toBe(2);
    expect(j.nom(j.manches.at(-1)!.tours.at(-1)!.qui!)).toBe('Praline');
  });
  it('additionne les Pas faits d\'affilée, et ne répète pas deux couches du même état', () => {
    const [j, e] = duel();
    marche(j, e, 'a', [3, 2]); marche(j, e, 'a', [4, 2]); lance(j, e, 'a', 'flamme', [6, 2]); marche(j, e, 'a', [4, 3]);
    expect(toutes(j).map(a => a.texte)).toEqual(['2 Pas', 'Flamme', '1 Pas']);
    const etats = toutes(j)[1]!.effets.filter(x => x.texte.startsWith('Brûlé'));
    expect(etats).toHaveLength(1);
  });
  it('sait qui a rendu la main sans rien faire', () => {
    const [j, e] = duel();
    passe(j, e);
    const m = j.manches[0]!.tours.find(t => t.qui && j.nom(t.qui) === 'Grumeau')!;
    expect(m.fini).toBeUndefined();
    passe(j, e);
    expect(m.fini).toBe(true); expect(m.actions).toHaveLength(0);
  });
  it('ne dit rien d\'un piège que l\'autre camp vient de poser', () => {
    const piege = Sp({ id: 'piege', nom: 'Attrape-mouche', cm: 1, cible: 'vide' as never, effets: [{ type: 'pose', quoi: 'piege', tours: 3, effets: [degats(9)] } as never] });
    const [j, e] = service({ artisans: [{ id: 'a', nom: 'Praline', cm: 6, pas: 6, ouverture: 0, sorts: [coup], case: [2, 2] } as never], monstres: [{ id: 'm', nom: 'Grumeau', ouverture: 999, case: [6, 2], sorts: [piege] }] });
    expect(actif(e)!.id).toBe('m');
    lance(j, e, 'm', 'piege', [4, 2]);
    expect(texte(j).join()).not.toContain('Attrape-mouche');
    expect(texte(j).join()).toContain('Un geste discret');
  });
  it('garde à chacun le nom qu\'il montrait alors : le Vivaloup sous la laine reste un mouton', () => {
    const e = combatDeBoss(D.boss('vivaloup'), 1, { graine: 7, options: { minuteur: false } }), j = new Journal();
    for (let n = 0; combat.actif(e as never) && n < 60; n++) raconter(j, e, () => ({ ok: true, evenements: combat.iaJoue(e as never, combat.actif(e as never)!).evenements ?? [] }) as ResultatAction);
    const boss = [...j.gens].filter(([, c]) => c.id === e.boss!.boss).map(([, c]) => c.nom);
    expect(boss).toHaveLength(2);
    expect(boss[0]).toMatch(/^Mouton/); expect(boss[1]).toBe('Le Vivaloup');
  });
});

describe('le journal des vrais boss', () => {
  it('n\'écrit jamais de ligne vide, sans nom ou sans chiffre', () => {
    const tort: string[] = [];
    for (const boss of D.tout.boss) {
      const e = combatDeBoss(boss, 2, { graine: 3, options: { minuteur: false } }), j = new Journal();
      for (let n = 0; combat.actif(e as never) && n < 40; n++) raconter(j, e, () => ({ ok: true, evenements: combat.iaJoue(e as never, combat.actif(e as never)!).evenements ?? [] }) as ResultatAction);
      expect(toutes(j).length, boss.id).toBeGreaterThan(10);
      for (const a of toutes(j)) { const t = dit(j, a); if ((!a.texte && !a.effets.length) || /undefined|NaN|…\]|\[… |null/.test(t) || a.effets.some(x => !x.texte.trim())) tort.push(`${boss.id} : ${t}`); }
    }
    expect(tort).toEqual([]);
  }, 60000);
});

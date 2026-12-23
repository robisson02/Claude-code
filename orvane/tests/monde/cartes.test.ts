// Les garanties du générateur, sur toutes les cartes d'essai : tous les styles, tous les rôles, tous les traits.
import { beforeAll, describe, expect, it } from 'vitest';
import { monde, verifierCarte } from '../../src/monde';
import { type Detail, compterAbris, generer, genererEnDetail } from '../../src/monde/generateur';
import { decorsMalPlaces } from '../../src/monde/generateur/finitions';
import { STYLES } from '../../src/monde/generateur/styles';
import { contexteDe, noeud } from '../../src/monde/graphe';
import type { Case } from '../../src/types/commun';
import { atteintes, cle, couvre, installerEssai, terrain, toutesLesCases } from './outils';
import { ZONES_ESSAI } from './zones';

const TRAITS = ['riviere-NS', 'riviere-EO', 'chemin-NS', 'chemin-EO', 'croisement', 'place', 'clairiere', 'bosquet', 'champs', 'ruines', 'rochers', 'falaise-N', 'falaise-S', 'lac', 'pont',
  'colline', 'gouffre', 'mur', 'etals', 'cour', 'grotte', 'sommet', 'plage', 'quai', 'jardin', 'cimetiere'];

let ids: string[] = [], temps = 0;
const cartes = new Map<string, Detail>();
/** Applique une vérification à toutes les cartes et montre d'un coup celles qui échouent. */
const partout = (f: (d: Detail, id: string) => string | false | undefined): string[] => ids.flatMap(id => { const r = f(cartes.get(id)!, id); return r ? [`${id} : ${r}`] : []; });

beforeAll(() => {
  installerEssai();
  ids = monde.toutesLesCartes().map(c => c.id);
  generer(contexteDe(ids[0]!));
  const debut = performance.now();
  for (const id of ids) cartes.set(id, genererEnDetail(contexteDe(id)));
  temps = performance.now() - debut;
}, 120_000);

describe('ce que couvrent les essais', () => {
  it('au moins 300 cartes, tous les styles, tous les rôles, tous les traits', () => {
    expect(ids.length).toBeGreaterThanOrEqual(300);
    expect([...new Set(ZONES_ESSAI.map(z => monde.zoneDe(`${z}.carte-1`).biome.style))].sort()).toEqual(Object.keys(STYLES).sort());
    expect([...new Set(ids.map(id => noeud(id).def.role))].sort()).toEqual(['boss', 'entree-donjon', 'ile', 'interieur', 'remarquable', 'salle', 'sauvage', 'village']);
    const vus = new Set(ids.flatMap(id => noeud(id).def.traits));
    expect(TRAITS.filter(t => !vus.has(t))).toEqual([]);
  });
});

describe('toutes les cartes', () => {
  it('tiennent toutes les promesses de verifierCarte, sans carte de secours', () => {
    expect(partout(d => d.defauts.join(' ; ') || (d.essai < 0 && `carte de secours (${d.rejets.join(' / ')})`))).toEqual([]);
    expect(partout(d => verifierCarte(d.carte).join(' ; '))).toEqual([]);
  });

  it('restent dans le rectangle de l\'écran, le reste est vide', () => {
    expect(partout(({ carte: c }) => {
      if (c.terrain.length !== c.hauteur || c.matieres.length !== c.hauteur || c.relief.length !== c.hauteur || c.terrain.some(l => l.length !== c.largeur)) return 'tableaux de tailles différentes';
      for (const quoi of ['sol', 'plein', 'eau']) for (const [x, y] of toutesLesCases(c, quoi)) if (Math.abs(x - y) > 14 || x + y < 14 || x + y > 68) return `case (${x}, ${y}) hors de l'écran`;
      const { x, y, w, h } = c.boite;
      for (const [a, b] of toutesLesCases(c, 'sol')) if ((a - b) * 32 < x || (a - b) * 32 > x + w || (a + b) * 16 < y || (a + b) * 16 > y + h) return `la boîte ne contient pas (${a}, ${b})`;
      return w <= 960 && h <= 960 ? undefined : `boîte de ${w} × ${h}`;
    })).toEqual([]);
  });

  it('ont tout leur sol d\'un seul tenant, et chaque sortie mène à chaque autre', () => {
    expect(partout(({ carte: c }) => {
      const sol = toutesLesCases(c, 'sol'), vues = atteintes(c, sol[0]!);
      if (vues.size !== sol.length) return `${sol.length - vues.size} cases inaccessibles`;
      for (const s of c.sorties) for (const q of s.cases) if (!vues.has(cle(q))) return `sortie ${s.bord} hors du sol`;
      return undefined;
    })).toEqual([]);
  });

  it('ont une sortie de 2 à 6 cases sur chaque bord ouvert, au bon bord, et aucune ailleurs', () => {
    expect(partout(({ carte: c }, id) => {
      const voulus = Object.keys(noeud(id).voisines).sort().join('');
      if (c.sorties.map(s => s.bord).sort().join('') !== voulus) return `sorties ${c.sorties.map(s => s.bord).join('')} au lieu de ${voulus}`;
      for (const s of c.sorties) {
        if (s.cases.length < 2 || s.cases.length > 6) return `sortie ${s.bord} de ${s.cases.length} cases`;
        for (const [x, y] of s.cases) if (!{ N: x + y <= 16, S: x + y >= 66, E: x - y >= 13, O: x - y <= -13 }[s.bord]) return `sortie ${s.bord} loin de son bord (${x}, ${y})`;
      }
      return undefined;
    })).toEqual([]);
  });

  it('n\'ont jamais plus d\'un palier de marche entre deux cases voisines', () => {
    expect(partout(({ carte: c }) => {
      for (const [x, y] of toutesLesCases(c, 'sol')) for (const [a, b] of [[x + 1, y], [x, y + 1]] as Case[]) if (terrain(c, [a, b]) === 'sol' && Math.abs(c.relief[y]![x]! - c.relief[b]![a]!) > 1) return `marche trop haute en (${x}, ${y})`;
      return undefined;
    })).toEqual([]);
  });

  it('ont des PNJ, des récoltes et des passages qu\'on atteint et qui ne bouchent rien', () => {
    expect(partout(({ carte: c }) => {
      const pris = new Set([...c.pnj.map(p => cle(p.case)), ...c.recoltes.map(r => cle(r.case))]);
      if (pris.size !== c.pnj.length + c.recoltes.length) return 'deux choses sur la même case';
      const libres = toutesLesCases(c, 'sol').filter(q => !pris.has(cle(q))), vues = atteintes(c, c.sorties[0]?.cases[0] ?? c.depart, pris);
      if (vues.size !== libres.length) return 'un PNJ ou une récolte bouche un chemin';
      for (const { case: [x, y] } of [...c.pnj, ...c.recoltes]) if (![[1, 0], [0, 1], [-1, 0], [0, -1]].some(([a, b]) => vues.has(`${x + a!},${y + b!}`))) return `(${x}, ${y}) hors d'atteinte`;
      for (const p of c.passages) if (!vues.has(cle(p.acces))) return `passage ${p.passage.id} hors d'atteinte`;
      if (!vues.has(cle(c.depart))) return 'on apparaît hors du sol';
      for (const r of c.recoltes) if (r.eau && terrain(c, r.eau) !== 'eau') return 'pêche sans eau';
      return undefined;
    })).toEqual([]);
  });

  it('ont tous les PNJ, passages et récoltes demandés par le contenu', () => {
    expect(partout(({ carte: c }, id) => {
      const ctx = contexteDe(id);
      if (c.pnj.map(p => p.id).sort().join() !== ctx.pnj.map(p => p.id).sort().join()) return 'PNJ manquants';
      if (c.passages.length !== ctx.passages.length) return 'passages manquants';
      const voulu = ctx.recoltes.reduce((s, r) => s + r.n, 0);
      return c.recoltes.length < voulu * 0.6 ? `${c.recoltes.length} récoltes sur ${voulu}` : undefined;
    })).toEqual([]);
  });

  it('ont 2 à 4 jeux de départs, les camps à 5 à 9 cases l\'un de l\'autre', () => {
    expect(partout(({ carte: c }) => {
      if (c.role === 'interieur') return undefined;
      if (c.departs.length < 2 || c.departs.length > 4) return `${c.departs.length} jeux de départs`;
      for (const d of c.departs) {
        const tous = [...d.artisans, ...d.monstres];
        if (d.artisans.length < 6 || d.monstres.length < 6 || Math.abs(d.artisans.length - d.monstres.length) > 1) return 'camps déséquilibrés';
        if (tous.some(q => terrain(c, q) !== 'sol') || new Set(tous.map(cle)).size !== tous.length) return 'case de départ impossible';
        const ecart = Math.min(...d.artisans.flatMap(a => d.monstres.map(m => Math.abs(a[0] - m[0]) + Math.abs(a[1] - m[1]))));
        if (ecart < 5 || ecart > 9) return `camps à ${ecart} cases`;
      }
      return undefined;
    })).toEqual([]);
  });

  it('ont au moins 3 abris qui coupent la vue près de l\'endroit où l\'on se bat', () => {
    expect(partout(({ carte: c }) => {
      if (c.role === 'interieur') return undefined;
      const n = Math.max(...c.departs.map(d => { const t = [...d.artisans, ...d.monstres], x = t.reduce((s, q) => s + q[0], 0) / t.length, y = t.reduce((s, q) => s + q[1], 0) / t.length; return compterAbris(c, x - y, x + y - 14); }));
      return n < 3 ? `${n} abris` : undefined;
    })).toEqual([]);
  });

  it('gardent de la place autour des maisons des groupes, et assez de maisons', () => {
    expect(partout(({ carte: c }, id) => {
      const voulu = contexteDe(id).groupes;
      if (c.groupes.length < Math.min(2, voulu)) return `${c.groupes.length} maisons sur ${voulu}`;
      if ((c.role === 'village' || c.role === 'interieur') && c.groupes.length) return 'des monstres dans un lieu sûr';
      for (const g of c.groupes) { let n = 0; for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) if (terrain(c, [g.maison[0] + x, g.maison[1] + y]) === 'sol') n++; if (n < 12) return `le groupe ${g.uid} est à l'étroit (${n} cases)`; }
      return undefined;
    })).toEqual([]);
  });

  it('se font en moins de 60 ms en moyenne', () => { expect(temps / ids.length).toBeLessThan(60); });
});

describe('les deux règles du rendu', () => {
  it('aucun décor bloquant collé à une sortie', () => {
    expect(partout(({ carte: c }) => {
      const pris = new Map(c.decors.filter(d => d.bloquant).flatMap(d => couvre(d).map(q => [cle(q), d.id] as const)));
      for (const s of c.sorties) for (const [x, y] of s.cases) for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) if (pris.has(`${x + a},${y + b}`)) return `${pris.get(`${x + a},${y + b}`)} contre la sortie ${s.bord}`;
      return undefined;
    })).toEqual([]);
  });
  it('aucun décor bloquant collé au chemin principal, jamais plus de 2 rangs hauts serrés devant une zone où l\'on marche', () => {
    expect(partout(({ ebauche }) => { const n = decorsMalPlaces(ebauche).length; return n > 0 && `${n} décors mal placés`; })).toEqual([]);
  });
});

describe('déterminisme', () => {
  it('même id, même carte ; et la carte reste en cache', () => {
    for (const id of ids.filter((_, k) => k % 9 === 0)) expect(JSON.stringify(generer(contexteDe(id)))).toBe(JSON.stringify(cartes.get(id)!.carte));
    expect(monde.carte('pres.carte-2')).toBe(monde.carte('pres.carte-2'));
    expect(JSON.stringify(monde.carte('pres.carte-2'))).toBe(JSON.stringify(cartes.get('pres.carte-2')!.carte));
  });
  it('une autre graine donne une autre carte ; deux cartes ne se ressemblent jamais', () => {
    const base = contexteDe('foret.carte-1');
    expect(JSON.stringify(generer({ ...base, graine: 7 }).terrain)).not.toBe(JSON.stringify(generer({ ...base, graine: 8 }).terrain));
    expect(new Set(ids.map(id => JSON.stringify(cartes.get(id)!.carte.terrain))).size).toBe(ids.length);
  });
});

describe('la carte de secours', () => {
  it('tient aussi toutes les promesses, pour tous les rôles', () => {
    for (const id of ids.filter((_, k) => k % 6 === 0)) {
      const d = genererEnDetail(contexteDe(id), 99);
      expect([id, d.essai, d.defauts]).toEqual([id, -1, []]);
    }
  });
});

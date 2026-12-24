// Les garanties du générateur, sur toutes les cartes d'essai : tous les styles, tous les rôles, tous les traits.
import { beforeAll, describe, expect, it } from 'vitest';
import { monde, verifierCarte } from '../../src/monde';
import { type Detail, compterAbris, generer, genererEnDetail } from '../../src/monde/generateur';
import { decorsMalPlaces } from '../../src/monde/generateur/finitions';
import { indice } from '../../src/monde/generateur/geometrie';
import { STYLES } from '../../src/monde/generateur/styles';
import { GUE, PONT } from '../../src/monde/generateur/toile';
import { Vue } from '../../src/monde/generateur/vue';
import { contexteDe, noeud } from '../../src/monde/graphe';
import type { Case } from '../../src/types/commun';
import { atteintes, cle, couvre, installerEssai, partCachee, terrain, toutesLesCases } from './outils';
import { ZONES_ESSAI } from './zones';
import { type DonneesSol, preparerSol } from '../../src/rendu/sol/donnees-sol';
import { COTE_DONNEES, DECALAGE_DONNEES } from '../../src/rendu/sol/nuanceur';

const TRAITS = ['riviere-NS', 'riviere-EO', 'chemin-NS', 'chemin-EO', 'croisement', 'place', 'clairiere', 'bosquet', 'champs', 'ruines', 'rochers', 'falaise-N', 'falaise-S', 'lac', 'pont',
  'colline', 'gouffre', 'mur', 'etals', 'cour', 'grotte', 'sommet', 'plage', 'quai', 'jardin', 'cimetiere', 'large', 'recifs', 'detroit', 'tourbillon', 'calme'];

let ids: string[] = [], temps = 0;
const cartes = new Map<string, Detail>();
/** Un pays où l'on navigue et où personne ne se bat. */
const enMer = (id: string): boolean => !!STYLES[noeud(id).zone.biome.style]?.navigable && !contexteDe(id).groupes;
/** Applique une vérification à toutes les cartes et montre d'un coup celles qui échouent. */
const partout = (f: (d: Detail, id: string) => string | false | undefined): string[] => ids.flatMap(id => { const r = f(cartes.get(id)!, id); return r ? [`${id} : ${r}`] : []; });

beforeAll(() => {
  installerEssai();
  ids = monde.toutesLesCartes().map(c => c.id);
  generer(contexteDe(ids[0]!));
  // Le temps de calcul, et non celui de l'horloge : il ne dépend pas de ce que la machine fait d'autre
  const debut = process.cpuUsage();
  for (const id of ids) cartes.set(id, genererEnDetail(contexteDe(id)));
  const { user, system } = process.cpuUsage(debut); temps = (user + system) / 1000;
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
      const max = c.role === 'salle' || c.role === 'boss' || c.role === 'interieur' ? 1088 : 960;
      return w <= max && h <= max ? undefined : `boîte de ${w} × ${h}`;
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
      return c.recoltes.length < voulu ? `${c.recoltes.length} récoltes sur ${voulu}` : undefined;
    })).toEqual([]);
  });

  it('ont 2 à 4 jeux de départs, les camps à 5 à 9 cases l\'un de l\'autre', () => {
    expect(partout(({ carte: c }, id) => {
      if (c.role === 'interieur') return undefined;
      if (enMer(id)) return c.departs.length ? 'des camps en pleine mer' : undefined;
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
    expect(partout(({ carte: c }, id) => {
      if (c.role === 'interieur' || enMer(id)) return undefined;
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

  it('ne laissent, dans une salle, aucun recoin tenir à une seule case', () => {
    expect(partout(({ carte: c }) => {
      if (c.role !== 'salle' && c.role !== 'boss') return undefined;
      const sol: Case[] = [];
      for (let y = 0; y < 42; y++) for (let x = 0; x < 42; x++) if (terrain(c, [x, y]) === 'sol') sol.push([x, y]);
      const cle = (x: number, y: number) => y * 42 + x, la = new Set(sol.map(([x, y]) => cle(x, y)));
      for (const [bx, by] of sol) {
        const vu = new Set([cle(bx, by)]), tailles: number[] = [];
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
          if (!la.has(cle(bx + dx, by + dy)) || vu.has(cle(bx + dx, by + dy))) continue;
          const file: Case[] = [[bx + dx, by + dy]]; vu.add(cle(bx + dx, by + dy));
          for (const [x, y] of file) for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) { const k = cle(x + a, y + b); if (la.has(k) && !vu.has(k)) { vu.add(k); file.push([x + a, y + b]); } }
          tailles.push(file.length);
        }
        const petit = tailles.sort((a, b) => b - a)[1] ?? 0;
        if (petit >= 3) return `${petit} cases derrière la seule case (${bx}, ${by})`;
      }
      return undefined;
    })).toEqual([]);
  });

  it('logent les groupes à l\'écart des habitants, des portes et de l\'arrivée', () => {
    expect(partout(({ carte: c }) => {
      if (c.role === 'salle' || c.role === 'boss') return undefined;
      const calmes = [...c.pnj.map(p => p.case), ...c.passages.map(p => p.acces), c.depart];
      const g = c.groupes.find(x => calmes.some(q => Math.abs(q[0] - x.maison[0]) + Math.abs(q[1] - x.maison[1]) < 4));
      return g ? `le groupe ${g.uid} vit collé à un lieu calme` : undefined;
    })).toEqual([]);
  });

  it('se font en moins de 60 ms en moyenne', () => { expect(temps / ids.length).toBeLessThan(60); });
});

describe('ce que le joueur voit', () => {
  it('habitants, groupes, passages et récoltes ne sont pas cachés derrière un arbre ou une maison', () => {
    let genees = 0, toutes = 0;
    expect(partout((d) => {
      const c = d.carte, trop = (quoi: string, q: Case, l: number, h: number, max: number): string | undefined => { const p = partCachee(d, q, l, h); return p > max ? `${quoi} en (${q}) caché à ${Math.round(p * 100)} %` : undefined; };
      // Une porte dans la façade d'une maison se voit si l'on voit la case où l'on se tient devant elle
      const enFacade = (q: Case): boolean => c.decors.some(m => { const [l, h] = m.emprise ?? [1, 1]; return l > 1 && (m.case[0] !== q[0] || m.case[1] !== q[1]) && q[0] <= m.case[0] && q[0] > m.case[0] - l && q[1] <= m.case[1] && q[1] > m.case[1] - h; });
      for (const r of c.recoltes) { toutes++; if (partCachee(d, r.eau ?? r.case, 40, 40) > 0.55) genees++; }
      return c.pnj.map(p => trop(p.id, p.case, 40, 84, 0.5)).concat(c.groupes.map(g => trop(g.uid, g.maison, 60, 70, 0.5)), c.passages.map(p => enFacade(p.case) ? trop(p.passage.id, p.acces, 40, 84, 0.5) : trop(p.passage.id, p.case, 50, 70, 0.55)), c.recoltes.map(r => trop(r.uid, r.eau ?? r.case, 40, 40, 0.8))).find(Boolean);
    })).toEqual([]);
    expect(genees / toutes).toBeLessThan(0.01);
  });

  it('un arbre cache ce qui est derrière son feuillage, pas ce qui est à côté ni devant ; l\'enlever dégage la vue', () => {
    const { ebauche: e } = genererEnDetail(contexteDe('pres.carte-1')), { t } = e, i = indice(20, 20);
    t.poses.length = 0; t.dessus.fill(0); t.relief.fill(0);
    t.poses.push({ id: 'arbre', genre: 'arbre', garde: false, i, bloquant: true, hauteur: 2.2, echelle: 1, miroir: false, dx: 0, dy: 0, variante: 0, ex: 1, ey: 1 });
    const vue = new Vue(e), part = (x: number, y: number) => vue.cache[indice(x, y)]!;
    expect(part(18, 18)).toBeGreaterThan(0.9);
    expect(part(17, 17)).toBeGreaterThan(0.9);
    for (const [x, y] of [[21, 21], [20, 21], [23, 17], [17, 23], [12, 12]] as const) expect(part(x, y), `(${x}, ${y})`).toBe(0);
    expect(vue.gene(indice(18, 18), () => true)).toBe(i);
    expect(vue.gene(indice(18, 18), () => false)).toBe(-1);
    t.poses[0] = null; vue.relire();
    expect(vue.cache.every(v => v === 0)).toBe(true);
  });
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

describe('les sols que le rendu sait peindre', () => {
  const eauDe = (id: string) => noeud(id).zone.biome.sols.eau ?? 'eau', coins = (g: number[][], x: number, y: number) => [g[y]![x]!, g[y]![x + 1]!, g[y + 1]![x]!, g[y + 1]![x + 1]!];

  it('au plus trois matières fondues en plus de l\'eau, et une seule à bord net', () => {
    expect(partout(({ carte: c }, id) => {
      const fondues = (c.melange ?? []).map(m => m.matiere), nettes = new Set(c.matieres.flat().filter(m => m && m !== noeud(id).zone.biome.sols.base && m !== eauDe(id) && !fondues.includes(m)));
      if (new Set(fondues).size !== fondues.length) return 'une matière en double';
      if (fondues.filter(m => m !== eauDe(id)).length > 3) return `trop de couches : ${fondues.join(', ')}`;
      return nettes.size > 1 && `trop de matières nettes : ${[...nettes].join(', ')}`;
    })).toEqual([]);
  });

  /** Part d'une case que le rendu montre en eau : au pied d'une falaise il suit le bord des cases ; ailleurs il mélange les poids des quatre coins et passe à l'eau au-dessus de la moitié. */
  const mouillee = (d: DonneesSol, eau: boolean, x: number, y: number): number => {
    const lire = (canal: number) => [[0, 0], [1, 0], [0, 1], [1, 1]].map(([i, j]) => d.poidsB[((y + j! + DECALAGE_DONNEES) * COTE_DONNEES + x + i! + DECALAGE_DONNEES) * 4 + canal]! / 255), poids = lire(1), falaise = lire(2);
    const en = (p: number[], i: number, j: number) => p[0]! * (1 - i) * (1 - j) + p[1]! * i * (1 - j) + p[2]! * (1 - i) * j + p[3]! * i * j;
    let n = 0;
    for (let j = 0.05; j < 1; j += 0.1) for (let i = 0.05; i < 1; i += 0.1) if (en(falaise, i, j) >= 0.5 ? eau : en(poids, i, j) > 0.5) n++;
    return n / 100;
  };

  it('l\'eau a l\'air d\'eau, et le sol où l\'on marche a l\'air sec', () => {
    let avec = 0, seches = 0, trempees = 0;
    expect(partout(({ carte: c, ebauche: { t } }, id) => {
      const m = c.melange?.find(x => x.matiere === eauDe(id));
      if (!m) return undefined;
      avec++;
      const d = preparerSol(c);
      // Tout ou rien : quand la couche existe, elle couvre toute l'eau de la carte
      for (const [x, y] of toutesLesCases(c, 'eau')) if (mouillee(d, true, x, y) < 0.5) return `l'eau manque en (${x}, ${y})`;
      // Au sec, sauf aux gués et sous les planches d'un pont
      // Où l'on navigue, on marche sur l'eau : elle doit se voir
      const flot = (x: number, y: number): boolean => !!c.flot && c.matieres[y]![x] === c.flot;
      for (const [x, y] of toutesLesCases(c, 'sol')) if (flot(x, y) && mouillee(d, true, x, y) < 0.5) return `l'eau où l'on navigue manque en (${x}, ${y})`;
      for (const [x, y] of toutesLesCases(c, 'sol')) if (!flot(x, y) && !t.a(indice(x, y), GUE | PONT)) { seches++; const p = mouillee(d, false, x, y); if (p > 0.5) trempees++; if (p > 0.8) return `l'eau noie (${x}, ${y})`; }
      return undefined;
    })).toEqual([]);
    expect(avec).toBeGreaterThan(50);
    expect(trempees / seches).toBeLessThan(0.015);
  });

  it('chaque case montre une matière, le vide n\'en montre pas, et les poids vont de 0 à 1', () => {
    expect(partout(({ carte: c }) => {
      for (let y = 0; y < c.hauteur; y++) for (let x = 0; x < c.largeur; x++) if ((c.terrain[y]![x] === 'vide') !== (c.matieres[y]![x] === '')) return `(${x}, ${y}) : terrain ${c.terrain[y]![x]}, matière « ${c.matieres[y]![x]} »`;
      for (const m of c.melange ?? []) {
        if (m.poids.length !== c.hauteur + 1 || m.poids.some(l => l.length !== c.largeur + 1)) return `${m.matiere} : il faut un poids par coin de case`;
        if (m.poids.flat().some(p => !(p >= 0 && p <= 1))) return `${m.matiere} : poids hors de 0 à 1`;
      }
      return undefined;
    })).toEqual([]);
  });

  it('un pont reste en planches bien nettes, même là où le chemin est déjà en planches', () => {
    const base = contexteDe('pres.carte-2'), poser = (chemin: string) => {
      const d = genererEnDetail({ ...base, biome: { ...base.biome, sols: { ...base.biome.sols, chemin } } }), ponts = d.carte.matieres.flat().filter(m => /^planches/.test(m) && m !== chemin);
      return { ponts, fondues: (d.carte.melange ?? []).map(m => m.matiere) };
    };
    for (const chemin of ['terre', 'planches']) { const { ponts, fondues } = poser(chemin); expect(ponts.length, chemin).toBeGreaterThan(3); for (const p of ponts) expect(fondues).not.toContain(p); }
  });

  it('un pays qui a ses propres ponts n\'en montre pas d\'autres, et ils restent nets, sur pilotis', () => {
    const base = contexteDe('pres.carte-2'), avec = (pont?: string) => genererEnDetail({ ...base, biome: { ...base.biome, sols: { ...base.biome.sols, ...(pont ? { pont } : {}) } } }).carte;
    const nu = avec(), beau = avec('iles-flottantes-plaques'), ou = (c: typeof nu, m: RegExp) => c.matieres.flatMap((l, y) => l.flatMap((n, x) => (m.test(n) ? [`${x},${y}`] : [])));
    expect(ou(beau, /^planches/)).toEqual([]);
    expect(ou(beau, /^iles-flottantes-plaques$/)).toEqual(ou(nu, /^planches$/));
    expect((beau.melange ?? []).map(m => m.matiere)).not.toContain('iles-flottantes-plaques');
    expect([preparerSol(beau), preparerSol(nu)].map(d => [d.franc, d.pilotis])).toEqual([[true, true], [true, true]]);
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

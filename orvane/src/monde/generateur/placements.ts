// La vie posée sur la carte : passages, habitants, récoltes, maisons des groupes, départs de combat, case d'apparition.
// Une règle commune : ce qu'on pose ne coupe jamais un passage (caseSimple), et on peut toujours l'atteindre.
import type { CarteJouable } from '../../types/api';
import type { Case, Direction } from '../../types/commun';
import type { MoyenVoyage } from '../../types/contenu';
import type { PnjPlan } from './contexte';
import { type Arene, type Ebauche, type GenrePlace } from './ebauche';
import { CASES, CU, CV, N, TOUR, VOISINES, caseDe, distance, indice, xDe, yDe } from './geometrie';
import { ACCES, ARENE, BORDURE, CHEMIN, EAU, GUE, MER, PLEIN, PONT, type Pose, SOL, SORTIE, STRUCTURE } from './toile';
import { mouiller } from './mer';
import { tete, Vue } from './vue';

export type Vie = Pick<CarteJouable, 'departs' | 'recoltes' | 'pnj' | 'passages' | 'groupes' | 'depart'>;
export interface VieEtPlaces extends Vie { /** Cases prises par un habitant, une récolte ou un passage. */ pris: Uint8Array }

const PAS = new Int16Array(N), LOIN = new Int16Array(N);
/** Cases par camp : au plus, au moins. */
const CAMP = 8;
export const CAMP_MIN = 6;
export const ECART_MIN = 5, ECART_MAX = 9;

/** Boucher cette case laisse ses voisines reliées entre elles (parcours du tour des huit cases). `libre` dit où l'on marche. */
export function caseSimple(i: number, libre: (q: number) => boolean): boolean {
  let groupes = 0, voisins = 0;
  for (let k = 0; k < 8; k++) {
    const q = TOUR[i * 8 + k]!, avant = TOUR[i * 8 + ((k + 7) & 7)]!;
    if (!(q >= 0 && libre(q))) continue;
    if (ORTHO[k]) voisins++;
    if (!(avant >= 0 && libre(avant))) {
      // Début d'une suite : ne compte que si elle touche la case par un côté
      for (let j = 0; j < 8; j++) { const r = (k + j) & 7, s = TOUR[i * 8 + r]!; if (!(s >= 0 && libre(s))) break; if (ORTHO[r]) { groupes++; break; } }
    }
  }
  return groupes <= 1 && voisins >= 1;
}
/** Dans TOUR, une case sur deux partage un côté avec le centre. */
const ORTHO = ((): boolean[] => {
  const i = indice(21, 20);
  return Array.from({ length: 8 }, (_, k) => distance(TOUR[i * 8 + k]!, i) === 1);
})();

const vers = (de: number, a: number): Direction => {
  const dx = xDe(a) - xDe(de), dy = yDe(a) - yDe(de);
  return Math.abs(dx) >= Math.abs(dy) ? (dx >= 0 ? 'SE' : 'NO') : dy >= 0 ? 'SO' : 'NE';
};

/** `voulus` : le jeu de départs dessiné dans un plan fait main. */
export function placer(e: Ebauche, voulus?: { a: number[]; m: number[] }): VieEtPlaces {
  const { t, ctx, alea } = e, pris = new Uint8Array(N), clos = ctx.role === 'salle' || ctx.role === 'boss' || ctx.role === 'interieur';
  let origine = -1;
  const mesurer = (): void => {
    if (!t.estSol(origine)) origine = CASES.find(i => t.estSol(i) && t.a(i, SORTIE)) ?? CASES.find(i => t.estSol(i) && t.a(i, ARENE)) ?? CASES.find(i => t.estSol(i)) ?? -1;
    if (origine < 0) throw new Error('aucun sol');
    t.inonder(origine, PAS);
  };
  mesurer();
  const accessible = (q: number): boolean => t.estSol(q) && PAS[q]! >= 0;
  /** Ici, on peut poser quelqu'un ou quelque chose sans gêner, ni effacer ce qu'un plan a dessiné. */
  const passe = (q: number): boolean => accessible(q) && !pris[q];
  /** Au large, on vit sur l'eau ; ailleurs, rien ne se pose là où l'on ne va qu'en barque. */
  const aSec = e.traits.has('large') ? () => true : (q: number): boolean => !t.a(q, MER);
  const posable = (i: number, interdit = CHEMIN | SORTIE | ACCES | PONT | GUE): boolean => passe(i) && aSec(i) && !(ctx.plan && t.dessus[i]) && !t.a(i, interdit | SORTIE | ACCES) && t.issues(i) >= 2 && caseSimple(i, passe);
  const seuils = CASES.filter(q => t.a(q, SORTIE)), loinDesSorties = (i: number, d: number): boolean => seuils.every(q => distance(q, i) >= d);
  const meilleure = (note: (i: number) => number | null): number => {
    let m = -1, max = -Infinity;
    for (const i of CASES) { if (!accessible(i)) continue; const n = note(i); if (n !== null && n + alea.suivant() * 0.6 > max) { max = n; m = i; } }
    return m;
  };
  const vue = new Vue(e), { cache } = vue;
  /** La case d'eau libre la mieux en vue à côté d'une case. */
  const eauPres = (i: number): number => { let m = -1; for (let k = i * 4; k < i * 4 + 4; k++) { const q = VOISINES[k]!; if (q >= 0 && (t.t[q] === EAU || (t.a(q, MER) && passe(q) && !t.a(q, SORTIE | ACCES) && caseSimple(q, passe))) && !t.dessus[q] && (m < 0 || cache[q]! < cache[m]!)) m = q; } return m; };
  /** Là où l'on naviguerait, une barque ou un banc de poissons gardent leur case pour eux. */
  const amarrer = (q: number): number => { if (q >= 0 && t.a(q, MER)) { mouiller(e, q); mesurer(); } return q; };
  const voisin = (i: number, f: (q: number) => boolean): number => { for (let k = i * 4; k < i * 4 + 4; k++) { const q = VOISINES[k]!; if (q >= 0 && f(q)) return q; } return -1; };

  // ---------- Passages ----------
  const passages: Vie['passages'] = [], poses: number[] = [], devants = [e.scenes.four?.acces, e.scenes.porte?.acces];
  const inscrire = (k: number, i: number, acces: number): void => { passages.push({ passage: ctx.passages[k]!.passage, case: caseDe(i), acces: caseDe(acces) }); t.marquer(acces, ACCES); poses.push(i); devants.push(acces); if (!t.dessus[i]) vue.dresser(i, 60, 80); };
  const SEUILS: readonly MoyenVoyage[] = ['porte', 'escalier', 'monte-plats', 'cloche', 'passe-plat'];
  ctx.passages.forEach((p, k) => {
    const scene = p.moyen === 'four-banal' ? e.scenes.four : p.moyen === 'porte' || (SEUILS.includes(p.moyen) && ctx.role === 'entree-donjon') ? e.scenes.porte : e.scenes.radeau;
    if (scene && !poses.includes(scene.i) && accessible(scene.acces)) {
      if (scene === e.scenes.radeau && t.t[scene.i] === SOL) { t.t[scene.i] = PLEIN; pris[scene.i] = 1; mesurer(); }
      return inscrire(k, scene.i, scene.acces);
    }
    if (p.moyen === 'porte' && !p.case && !clos) {
      // La porte d'une maison : on se tient devant
      const mur = (q: number): number => voisin(q, w => { const m = t.pose(w); return !!m && m.ex > 1 && (m.genre === 'maison' || m.id === e.cat.maison.id); }), loin = (q: number): number => Math.hypot(CU[q]! - e.centre.u, CV[q]! - e.centre.v), devant = e.places.filter(x => x.genre === 'maison' && passe(x.i) && !devants.includes(x.i) && mur(x.i) >= 0).sort((a, b) => loin(a.i) + 12 * cache[a.i]! - loin(b.i) - 12 * cache[b.i]!)[alea.entier(0, 1)];
      if (devant) return inscrire(k, mur(devant.i), devant.i);
    }
    let i = p.case ? indice(p.case[0] + ctx.decalage[0], p.case[1] + ctx.decalage[1]) : -1;
    if (i >= 0 && t.t[i] !== SOL) { const a = voisin(i, accessible); if (a >= 0) return inscrire(k, i, a); }
    if (i >= 0 && !posable(i, SORTIE)) i = -1;
    if (i < 0 && p.moyen === 'barque') {
      const a = meilleure(q => (pris[q] || eauPres(q) < 0 || t.a(q, SORTIE | GUE) || !loinDesSorties(q, 4) ? null : (t.a(q, PONT) && !t.a(q, CHEMIN) ? 4 : 0) - Math.hypot(CU[q]! - e.centre.u, CV[q]! - e.centre.v) * 0.12 - 4 * cache[eauPres(q)]!));
      if (a >= 0) return inscrire(k, amarrer(eauPres(a)), a);
    }
    if (i < 0) {
      // Adossé à quelque chose, à l'écart des chemins, tourné vers le joueur
      const chercher = (large: boolean): number => meilleure(q => {
        if (!posable(q) || t.a(q, BORDURE) || (!large && (t.a(q, STRUCTURE) || cache[q]! > 0.5)) || poses.some(o => distance(o, q) < 5) || !loinDesSorties(q, clos ? 2 : 6)) return null;
        const so = VOISINES[q * 4 + 1]!, se = VOISINES[q * 4]!;
        if (!(passe(so) || passe(se))) return null;
        const dos = [2, 3].filter(d => { const w = VOISINES[q * 4 + d]!; return w < 0 || t.t[w] !== SOL; }).length, d = Math.hypot(CU[q]! - e.centre.u, CV[q]! - e.centre.v);
        return dos * 2.2 - Math.abs(d - e.centre.r) * 0.3 - (CV[q]! > e.centre.v ? 1.2 : 0) - 5 * cache[q]!;
      });
      i = chercher(false); if (i < 0) i = chercher(true);
    }
    if (i < 0) i = meilleure(q => (posable(q, SORTIE | PONT) && voisin(q, passe) >= 0 && !poses.some(o => distance(o, q) < 3) ? -Math.hypot(CU[q]! - e.centre.u, CV[q]! - e.centre.v) * 0.1 - 4 * cache[q]! : null));
    if (i < 0) return;
    const so = VOISINES[i * 4 + 1]!, se = VOISINES[i * 4]!, acces = passe(so) ? so : passe(se) ? se : voisin(i, passe);
    if (t.dessus[i]) t.retirer(i);
    t.t[i] = PLEIN; t.marquer(i, STRUCTURE); pris[i] = 1; mesurer();
    inscrire(k, i, acces);
  });

  // ---------- Départs de combat : on les choisit avant d'installer le reste ----------
  const departs = choisirDeparts(e, q => passe(q) && aSec(q), cache);
  if (voulus?.a.length && voulus.m.length) {
    const a = completerCamp(voulus.a, voulus.m, passe), m = completerCamp(voulus.m, a, passe);
    if (a.length >= CAMP_MIN && m.length >= CAMP_MIN) departs.unshift({ artisans: a.map(caseDe), monstres: m.map(caseDe) });
  }
  if (departs.length > 4) departs.length = 4;
  const milieux = departs.slice(0, 2).flatMap(d => [d.artisans[0]!, d.monstres[0]!]);

  // ---------- Habitants ----------
  const pnj: Vie['pnj'] = [], cachees = new Set<number>();
  for (const p of ctx.pnj) {
    const i = placePnj(p);
    if (i < 0) continue;
    pris[i] = 1; cachees.add(i);
    for (let k = i * 4; k < i * 4 + 4; k++) { const q = VOISINES[k]!; if (q >= 0 && accessible(q)) { t.marquer(q, ACCES); break; } }
    pnj.push({ id: p.id, case: caseDe(i), regard: p.regard ?? regardDe(i) });
  }
  function regardDe(i: number): Direction {
    // Dos au mur, face au passage : le premier côté dégagé vers le joueur, sinon le centre de la place
    const so = VOISINES[i * 4 + 1]!, se = VOISINES[i * 4]!, versSE = CU[i]! < e.centre.u;
    if (versSE ? passe(se) : passe(so)) return versSE ? 'SE' : 'SO';
    if (passe(so)) return 'SO';
    if (passe(se)) return 'SE';
    return vers(i, indice(Math.round((e.centre.v + 14 + e.centre.u) / 2), Math.round((e.centre.v + 14 - e.centre.u) / 2)));
  }
  function placePnj(p: PnjPlan): number {
    if (p.case) {
      const v = indice(p.case[0] + ctx.decalage[0], p.case[1] + ctx.decalage[1]);
      if (v >= 0) { const i = meilleure(q => (posable(q, SORTIE) ? -distance(q, v) : null)); if (i >= 0) return i; }
    }
    const GENRES: Record<PnjPlan['role'], readonly GenrePlace[]> = {
      marchand: ['etal', 'maison', 'place'], etabli: ['etabli', 'etal', 'maison'], atelier: ['etabli', 'maison', 'etal'], banque: ['maison', 'etal', 'place'], comptoir: ['etal', 'maison', 'place'],
      quete: ['place', 'maison', 'quai'], donjon: ['porte', 'place'], voyage: ['quai', 'place', 'maison'], ambiance: ['maison', 'place', 'quai', 'etal']
    };
    const assez = (i: number, d: number): boolean => [...cachees].every(q => distance(q, i) >= d) && poses.every(q => distance(q, i) >= 2);
    // D'abord là où on le voit bien, quitte à l'éloigner un peu de son étal ou de sa porte
    for (const vu of [0.4, 1]) {
      for (const g of GENRES[p.role]) {
        const libres = alea.melange(e.places.filter(x => x.genre === g)).map(x => x.i);
        // La place elle-même, ou juste à côté si on y bloquerait le passage
        for (const v of libres) for (const i of [v, ...VOISINES.subarray(v * 4, v * 4 + 4)]) if (i >= 0 && vue.debout(i) <= vu && posable(i, CHEMIN | SORTIE | PONT | GUE) && assez(i, 3)) return i;
      }
      for (const [d, sans] of [[4, CHEMIN | BORDURE], [3, CHEMIN], [2, SORTIE]] as const) {
        const i = meilleure(q => {
          if (vue.debout(q) > vu || !posable(q, sans | SORTIE | PONT | GUE) || !assez(q, d) || !loinDesSorties(q, clos ? 1 : 4)) return null;
          const ecart = Math.abs(Math.hypot(CU[q]! - e.centre.u, CV[q]! - e.centre.v) - e.centre.r * 0.75);
          return -ecart * 0.5 + (voisin(q, w => t.t[w] === PLEIN) >= 0 ? 1.2 : 0) - (CV[q]! < e.centre.v ? 0 : 0.6) - 4 * vue.debout(q);
        });
        if (i >= 0) return i;
      }
    }
    return -1;
  }

  // ---------- Maisons des groupes ----------
  const groupes: Vie['groupes'] = [], maisons: number[] = [];
  /** Cases où l'on marche dans le carré de cinq sur cinq autour d'une case. */
  const autour = (q: number): number => { const x = xDe(q), y = yDe(q); let n = 0; for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) { const i = indice(x + a, y + b); if (i >= 0 && accessible(i)) n++; } return n; };
  if (clos && ctx.groupes > 0 && departs[0]) maisons.push(milieu(departs[0].monstres, cache));
  const habites = [...cachees, ...devants];
  for (let k = maisons.length; k < ctx.groupes && !clos; k++) {
    /** `ecart` : à combien de cases des habitants et des portes, pour qu'on les distingue et qu'on y passe sans se battre. `large` : cases libres autour. */
    const maison = (vu: number, ecart: number, large: number): number => meilleure(q => {
      if (!passe(q) || !aSec(q) || cache[q]! > vu || t.a(q, SORTIE | PONT | GUE | STRUCTURE) || !loinDesSorties(q, 7) || maisons.some(m => distance(m, q) < 9) || habites.some(h => h !== undefined && distance(h, q) < ecart)) return null;
      let air = 0;
      for (let j = q * 8; j < q * 8 + 8; j++) if (accessible(TOUR[j]!)) air++;
      if (air < 6 || autour(q) < large) return null;
      const a = e.arenes.reduce((m, z) => Math.min(m, Math.hypot(CU[q]! - z.u, CV[q]! - z.v) - z.r * 0.4), 99);
      return air * 0.5 - Math.max(0, a) * 0.35 - 5 * cache[q]! + alea.suivant() * 3;
    });
    let i = -1;
    for (const [vu, ecart, large] of [[0.5, 6, 16], [0.5, 4, 15], [1, 4, 13], [0.5, 0, 13], [1, 0, 13]] as const) if (i < 0) i = maison(vu, ecart, large);
    if (i < 0) break;
    maisons.push(i);
  }
  maisons.forEach((i, k) => groupes.push({ uid: `g${k + 1}`, maison: caseDe(i), rayon: clos ? 0 : alea.entier(2, 3) }));

  // ---------- Récoltes ----------
  const recoltes: Vie['recoltes'] = [], points: number[] = [];
  const ajouter = (ressource: string, i: number, eau = -1): void => {
    if (t.dessus[i]) t.retirer(i);
    pris[i] = 1; points.push(i);
    recoltes.push({ uid: `r${recoltes.length + 1}`, ressource, case: caseDe(i), ...(eau >= 0 ? { eau: caseDe(eau) } : {}) });
  };
  /** Une rive toute couverte de buissons : on y ouvre une place pour pêcher. */
  const ouvrirRive = (): number => {
    const libre = (i: number): boolean => {
      const p = t.pose(i);
      return !!p && !p.garde && p.bloquant && p.ex === 1 && p.ey === 1 && t.t[i] === PLEIN && !t.a(i, STRUCTURE) && eauPres(i) >= 0 && loinDesSorties(i, 4) && points.every(o => distance(o, i) >= 4)
        && maisons.every(o => distance(o, i) >= 2) && voisin(i, q => passe(q) && Math.abs(t.relief[q]! - t.relief[i]!) <= 1) >= 0;
    };
    const i = alea.melange(Array.from(CASES.filter(libre))).reduce((m, q) => (m < 0 || cache[eauPres(q)]! < cache[eauPres(m)]! ? q : m), -1);
    if (i >= 0) { t.retirer(i); mesurer(); }
    return i;
  };
  // La rive se partage : un banc de chaque sorte d'abord, puis les autres
  const bancs = ctx.recoltes.filter(r => r.metier === 'pecheur'), aPecher = Array.from({ length: Math.max(0, ...bancs.map(r => r.n)) }, (_, k) => bancs.filter(r => k < r.n).map(r => r.ressource)).flat();
  for (const r of ctx.recoltes) {
    if (r.metier === 'pecheur') {
      const rive = (ecart: number, seuil: number): number => meilleure(q => (posable(q, SORTIE | PONT | GUE) && points.every(o => distance(o, q) >= ecart) && maisons.every(o => distance(o, q) >= 2) && loinDesSorties(q, seuil) && eauPres(q) >= 0 ? alea.suivant() * 6 - 8 * cache[eauPres(q)]! : null));
      // Au large, les bancs se répartissent : parmi quelques places tirées au hasard, celle qui est la plus loin de tout
      const banc = (): number => {
        const pris = [...points, ...cachees, ...poses], ecart = (q: number): number => pris.reduce((m, o) => Math.min(m, distance(o, q)), 99);
        return alea.melange([...CASES].filter(q => posable(q, STRUCTURE) && loinDesSorties(q, 6) && CV[q]! > 4 && CV[q]! < 50 && cache[q]! < 0.3 && eauPres(q) >= 0)).slice(0, 14).reduce((m, q) => (m < 0 || ecart(q) > ecart(m) ? q : m), -1);
      };
      for (const ressource of aPecher.splice(0)) {
        let i = e.traits.has('large') ? banc() : rive(4, 4);
        if (i < 0) i = ouvrirRive();
        if (i < 0) i = rive(2, 3);
        if (i < 0) break;
        ajouter(ressource, i, amarrer(eauPres(i)));
      }
      continue;
    }
    // Par petites familles : une première, puis ses sœurs à deux ou trois cases
    let reste = r.n;
    while (reste > 0) {
      // D'abord au large ; dans les lieux exigus, on se serre un peu et l'on borde le chemin
      let i = meilleure(q => note(q, 5));
      if (i < 0) i = meilleure(q => note(q, 3, -1, true));
      if (i < 0) i = meilleure(q => note(q, 2, -1, true, 1));
      if (i < 0) break;
      ajouter(r.ressource, i); reste--;
      for (let s = alea.entier(1, 2); s > 0 && reste > 0; s--) {
        const j = meilleure(q => { const d = distance(q, i); return d < 2 || d > 4 || note(q, 2, i) === null ? null : -d + alea.suivant() * 2; });
        if (j < 0) break;
        ajouter(r.ressource, j); reste--;
      }
    }
    function note(q: number, ecart: number, famille = -1, souple = false, vu = 0.45): number | null {
      if (cache[q]! > vu || !posable(q) || (!souple && t.a(q, BORDURE)) || !loinDesSorties(q, 4) || t.issues(q) < (famille >= 0 || souple ? 2 : 3)) return null;
      if (points.some(o => distance(o, q) < (famille >= 0 && distance(o, famille) <= 4 ? 2 : ecart)) || poses.some(o => distance(o, q) < 3) || [...cachees].some(o => distance(o, q) < 2)) return null;
      if (milieux.some(m => distance(indice(m[0], m[1]), q) < 3) || maisons.some(m => distance(m, q) < 2)) return null;
      const champ = t.a(q, STRUCTURE) && t.dessus[q] !== 0, arene = t.a(q, ARENE), pied = voisin(q, w => t.t[w] === PLEIN) >= 0;
      const mur = voisin(q, w => t.t[w] === PLEIN && t.dessus[w] === 0) >= 0;
      if (t.a(q, STRUCTURE) && !champ) return null;
      return alea.suivant() * 4 - 7 * cache[q]! - (arene ? 2.5 : 0) + (pied ? 1 : 0) + (r.metier === 'moissonneur' && champ ? 3 : 0) + (r.metier === 'saunier' && (mur || voisin(q, w => t.t[w] === EAU) >= 0) ? 2.5 : 0) + ((r.metier === 'cueilleur' || r.metier === 'bucheron') && pied ? 1.5 : 0);
    }
  }

  // ---------- Ce qui reste caché malgré tout : on enlève le buisson ou l'arbre de trop devant ----------
  const enlevable = (p: Pose): boolean => !p.garde && p.ex === 1 && p.ey === 1 && !t.a(p.i, STRUCTURE) && (!p.bloquant || voisin(p.i, q => accessible(q) && Math.abs(t.relief[q]! - t.relief[p.i]!) <= 1) >= 0);
  const oeil = (c: Case): number => indice(c[0], c[1]);
  if (!ctx.plan) for (const q of [...pnj.flatMap(p => [oeil(p.case), tete(oeil(p.case))]), ...passages.map(p => oeil(p.case)), ...recoltes.map(r => oeil(r.eau ?? r.case)), ...groupes.map(g => oeil(g.maison))]) {
    for (let k = 0; k < 4 && q >= 0 && cache[q]! > 0.5; k++) {
      const i = vue.gene(q, enlevable);
      if (i < 0) break;
      t.retirer(i); mesurer(); vue.relire();
    }
  }

  // ---------- Case d'apparition ----------
  const four = passages.find(p => p.passage.moyen === 'four-banal');
  let depart = four?.acces ?? null;
  if (!depart && clos && departs[0]) depart = caseDe(milieu(departs[0].artisans, cache));
  if (!depart) {
    const i = meilleure(q => (pris[q] || !aSec(q) || t.a(q, SORTIE) ? null : (t.a(q, CHEMIN) ? 1.5 : 0) - Math.hypot(CU[q]! - e.centre.u, CV[q]! - e.centre.v) * 0.3 - (maisons.some(m => distance(m, q) < 5) ? 6 : 0)));
    depart = caseDe(i >= 0 ? i : origine);
  }
  // En pleine mer, personne ne se bat : pas de camps à promettre
  return { departs: e.style.navigable && !ctx.groupes ? [] : departs, recoltes, pnj, passages, groupes, depart, pris };
}

/** La case du camp la plus proche de son milieu, bien en vue si possible. */
const milieu = (cases: readonly Case[], cache: Float32Array): number => {
  const x = cases.reduce((s, c) => s + c[0], 0) / cases.length, y = cases.reduce((s, c) => s + c[1], 0) / cases.length;
  const loin = (q: Case): number => Math.hypot(q[0] - x, q[1] - y) + 4 * cache[indice(q[0], q[1])]!;
  const c = cases.reduce((m, q) => (loin(q) < loin(m) ? q : m));
  return indice(c[0], c[1]);
};

/** Le camp de huit cases autour d'un point : en quinconce d'abord, pour que chacun puisse sortir, et de préférence bien en vue. */
function camp(e: Ebauche, i: number, passe: (q: number) => boolean, cache: Float32Array): number[] {
  const { t } = e, vus = new Set([i]), file = [i], pair = (xDe(i) + yDe(i)) & 1;
  for (let k = 0; k < file.length && file.length < 26; k++) for (let j = file[k]! * 4; j < file[k]! * 4 + 4; j++) {
    const q = VOISINES[j]!;
    if (q < 0 || vus.has(q) || !passe(q) || t.a(q, SORTIE) || distance(q, i) > 3) continue;
    vus.add(q); file.push(q);
  }
  const rang = (q: number): number => distance(q, i) + (((xDe(q) + yDe(q)) & 1) === pair ? 0 : 1.6) + 2.5 * cache[q]!;
  return file.slice().sort((a, b) => rang(a) - rang(b)).slice(0, CAMP);
}
const ecartCamps = (a: readonly number[], b: readonly number[]): number => { let m = 99; for (const p of a) for (const q of b) m = Math.min(m, distance(p, q)); return m; };

/** Un camp dessiné dans un plan, complété de proche en proche quand il compte trop peu de cases. */
function completerCamp(dessine: readonly number[], enFace: readonly number[], passe: (q: number) => boolean): number[] {
  const camp = dessine.slice();
  for (let k = 0; k < camp.length && camp.length < CAMP_MIN; k++) for (let j = camp[k]! * 8; j < camp[k]! * 8 + 8 && camp.length < CAMP_MIN; j++) {
    const q = TOUR[j]!;
    if (q >= 0 && passe(q) && !camp.includes(q) && enFace.every(o => distance(o, q) >= ECART_MIN)) camp.push(q);
  }
  return camp;
}

/** Deux à quatre façons de commencer un combat : deux camps face à face, à portée de marche, avec des abris entre eux. */
export function choisirDeparts(e: Ebauche, passe: (q: number) => boolean, cache: Float32Array): Vie['departs'] {
  const { t, alea, ctx } = e, clos = ctx.role === 'salle' || ctx.role === 'boss' || ctx.role === 'interieur', out: { a: number[]; b: number[]; ca: number; cb: number }[] = [];
  // Des centres possibles : de l'air autour, dans une clairière si possible
  const centres: { i: number; air: number; camp: number[]; ombre: number }[] = [];
  for (const i of CASES) {
    if (!passe(i) || t.a(i, SORTIE | PONT)) continue;
    if ((CU[i]! + CV[i]! * 2) % 3 !== 0) continue;                 // un point sur trois suffit
    let air = 0;
    for (let k = i * 8; k < i * 8 + 8; k++) if (passe(TOUR[k]!)) air++;
    if (air < 5) continue;
    const c = camp(e, i, passe, cache);
    if (c.length >= CAMP_MIN) centres.push({ i, air, camp: c, ombre: c.reduce((s, q) => s + cache[q]!, 0) / c.length });
  }
  const arene = (i: number): Arene => e.arenes.reduce((m, z) => (Math.hypot(CU[i]! - z.u, CV[i]! - z.v) - z.r < Math.hypot(CU[i]! - m.u, CV[i]! - m.v) - m.r ? z : m), e.centre);
  const tester = (large: boolean): void => {
    const paires: { a: (typeof centres)[number]; b: (typeof centres)[number]; note: number }[] = [];
    for (const a of centres) {
      const za = arene(a.i), da = Math.hypot(CU[a.i]! - za.u, CV[a.i]! - za.v) - za.r;
      if (!large && da > 1.5) continue;
      for (const b of centres) {
        const d = distance(a.i, b.i);
        if (d < ECART_MIN + 2 || d > ECART_MAX + 5) continue;
        // La brigade plutôt en bas de l'écran, les monstres au fond ; dans une salle, toujours.
        const pente = CV[a.i]! - CV[b.i]!;
        if (clos && pente < 2) continue;
        const db = Math.hypot(CU[b.i]! - za.u, CV[b.i]! - za.v) - za.r;
        if (!large && db > 2) continue;
        paires.push({ a, b, note: (a.air + b.air) * 0.35 - (a.ombre + b.ombre) * 4 - Math.abs(d - 10) * 0.5 - Math.abs(da - db) * 0.35 + Math.min(1.5, pente * 0.08) - Math.max(0, da) * 0.3 - Math.max(0, db) * 0.3 + (za === e.centre ? 1.2 : 0) + alea.suivant() * 1.6 });
      }
    }
    paires.sort((p, q) => q.note - p.note);
    let essais = 0;
    for (const p of paires) {
      if (out.length >= 4 || essais > 260) break;
      if (out.some(o => distance(o.ca, p.a.i) < 4 && distance(o.cb, p.b.i) < 4)) continue;
      essais++;
      const ecart = ecartCamps(p.a.camp, p.b.camp);
      if (ecart < ECART_MIN || ecart > ECART_MAX) continue;
      // À pied, le détour reste raisonnable : pas de rivière ni de mur entre les deux camps.
      t.inonder(p.a.i, LOIN);
      const marche = Math.min(...p.b.camp.map(q => (LOIN[q]! < 0 ? 999 : LOIN[q]!)));
      if (marche > distance(p.a.i, p.b.i) + 7) continue;
      out.push({ a: p.a.camp, b: p.b.camp, ca: p.a.i, cb: p.b.i });
    }
  };
  tester(false);
  if (out.length < 2) tester(true);
  return out.map(o => ({ artisans: o.a.map(caseDe), monstres: o.b.map(caseDe) }));
}

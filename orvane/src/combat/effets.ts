// Les briques d'effet : ce que fait un sort (ou un objet posé) à chacune de ses cibles.
import type { Case, ElementSort } from '../types/commun';
import type { Brique } from '../types/contenu';
import { bas, copieCase, distance, entier, hasard, meme } from './base';
import { apresDeplacement } from './boss/crochets';
import { etatDe, maxVictuailles, orienter, partEntame, piegesDe, sortDe } from './combattants';
import { invoquerCommis } from './commis';
import { CONDITIONS_LANCEUR, CONST } from './constantes';
import { calculerDegats, calculerSoin, donnerBouclier, infliger, soigner } from './degats';
import { entreeCase } from './deplacement';
import { appliquerRetrait, dissiper, donnerBonus, gainCM, poserEtat } from './etats';
import { axe, axe4, dansLeDos, occupantReel, plusProche, praticable } from './grille';
import type { Acteur, Coup, Etat, Force, Reference, Sort, Touche } from './interne';
import { poser } from './poses';
import { correspond } from './sorts';
import type { Evenement } from './types';

/** Ce qui frappe : un sort lancé, ou un objet posé qui se déclenche. */
export type SortEffectif = Pick<Sort, 'id' | 'nom' | 'element' | 'zone' | 'touche' | 'effets' | 'emplacement'>;

export interface Contexte {
  etat: Etat;
  lanceur: Acteur;
  sort: SortEffectif;
  /** Le sort du grimoire (pour les renforts et les mécaniques de boss) ; null si le lanceur ne l'a plus. */
  complet: Sort | null;
  sortRef: Reference;
  centre: Case;
  origine: Case;
  maitre: boolean;
  ev: Evenement[];
  /** Aperçu : jets et coup de maître imposés. */
  force: Force | null;
  /** Un seul jet par brique et par lancer, partagé par toutes les cibles et les rebonds. */
  jets: Map<Brique, number>;
  /** Briques qui n'agissent qu'une fois par lancer. */
  faits: Set<Brique>;
  tombes: Set<string>;
  /** Victuailles prises à chaque cible par les briques de dégâts. */
  pris: Map<string, number>;
  objet: string | null;
  renfort: number | null;
}

export function contexte(etat: Etat, lanceur: Acteur, sort: SortEffectif, centre: Case, origine: Case, maitre: boolean, ev: Evenement[], force: Force | null, complet: Sort | null): Contexte {
  return {
    etat, lanceur, sort, complet, sortRef: complet ?? sort, centre, origine, maitre, ev, force, jets: new Map(), faits: new Set(), tombes: new Set(),
    pris: new Map(), objet: null, renfort: null
  };
}
export function tirerMaitre(etat: Etat, taux: number, force: Force | null): boolean {
  if (force) return force.maitre && taux > 0;
  return taux > 0 && hasard(etat) * 100 < taux;
}

export function appliquerEffets(ctx: Contexte, effets: Brique[] | undefined, cibles: Touche[]): void {
  for (const b of effets ?? []) BRIQUES[b.type]?.(ctx, b, cibles, effets!);
}
function premiereFois(ctx: Contexte, b: Brique): boolean {
  if (ctx.faits.has(b)) return false;
  ctx.faits.add(b);
  return true;
}
function jetDe(ctx: Contexte, b: Brique): number {
  let j = ctx.jets.get(b);
  if (j !== undefined) return j;
  const [min, max] = ctx.maitre && b.maitre ? b.maitre : [b.min ?? 0, b.max ?? 0];
  j = ctx.force ? (ctx.force.jet === 'min' ? min : max) : entier(ctx.etat, min, max);
  ctx.jets.set(b, j);
  return j;
}
function coupDe(ctx: Contexte, element: ElementSort, extra?: Partial<Coup>): Coup {
  return {
    source: ctx.lanceur.id, sortId: ctx.sort.id, element, maitre: ctx.maitre, outil: ctx.sort.emplacement === 0 && ctx.lanceur.genre === 'artisan',
    objet: ctx.objet, sort: ctx.complet, zone: ctx.sort.zone.forme !== 'case', ...extra
  };
}
const elementDe = (ctx: Contexte, b: Brique): ElementSort => b.element ?? ctx.sort.element ?? 'N';
const aBaisse = (ctx: Contexte): boolean => ctx.sort.zone.baisse !== false;

function frapper(ctx: Contexte, b: Brique, cible: Acteur, dist: number, mult: number, extra?: Partial<Coup>): void {
  const element = elementDe(ctx, b);
  const v = calculerDegats(ctx.lanceur, cible, jetDe(ctx, b), { element, sort: ctx.sortRef, dist, baisse: aBaisse(ctx), mult, renfort: ctx.renfort });
  const pris = infliger(ctx.etat, cible, v, coupDe(ctx, element, extra), ctx.ev);
  ctx.pris.set(cible.id, (ctx.pris.get(cible.id) ?? 0) + pris);
  if (!cible.vivant) ctx.tombes.add(cible.id);
}
/** Un objet encore debout, qui n'est pas un Ustensile. */
const sensible = (c: Acteur): boolean => c.vivant && c.genre !== 'ustensile';
const allies = (ctx: Contexte): Acteur[] => ctx.etat.combattants.filter(k => k.camp === ctx.lanceur.camp && sensible(k));

/** Le combattant visé par un échange ou un tour dans le dos, si le lanceur peut encore bouger. */
function autreQueMoi(ctx: Contexte): Acteur | null {
  const o = occupantReel(ctx.etat, ctx.centre);
  return ctx.lanceur.vivant && o && o !== ctx.lanceur ? o : null;
}
function arriver(ctx: Contexte, c: Acteur): void {
  entreeCase(ctx.etat, c, ctx.ev);
  apresDeplacement(ctx.etat, c, ctx.ev);
}
/** Le lanceur trop lourd ne bondit pas : dit pourquoi. */
function tropLourd(ctx: Contexte, c: Acteur): boolean {
  if (!etatDe(c, 'pesant')) return false;
  ctx.ev.push({ type: 'resiste', cible: c.id, etat: 'pesant' });
  return true;
}

type Effet = (ctx: Contexte, b: Brique, cibles: Touche[], freres: Brique[]) => void;

const BRIQUES: Record<Brique['type'], Effet> = {
  degats(ctx, b, cibles) {
    // Décision 2 : jamais les alliés ni le lanceur.
    for (const t of cibles) if (t.c.vivant && t.c.camp !== ctx.lanceur.camp) frapper(ctx, b, t.c, t.d, 1);
  },
  soin(ctx, b, cibles) {
    for (const t of cibles) {
      if (!sensible(t.c)) continue;
      const v = calculerSoin(ctx.lanceur, b, jetDe(ctx, b), { sort: ctx.sortRef, dist: t.d, baisse: aBaisse(ctx), renfort: ctx.renfort });
      soigner(ctx.etat, ctx.lanceur, t.c, v, { maitre: ctx.maitre, sortId: ctx.sort.id }, ctx.ev);
    }
  },
  bouclier(ctx, b, cibles) {
    for (const c of b.qui !== 'soi' ? cibles.map(t => t.c) : premiereFois(ctx, b) ? [ctx.lanceur] : []) donnerBouclier(c, b.valeur ?? 0, b.tours || 0, ctx.lanceur.id, ctx.sort.id, b.couchesMax || 0, ctx.ev);
  },
  pousse(ctx, b, cibles) {
    const origine = ctx.sort.zone.forme === 'case' ? ctx.origine : ctx.centre;
    // La plus éloignée d'abord : elle laisse la place aux suivantes.
    const ordre = cibles.filter(t => sensible(t.c)).sort((x, y) => distance(y.c.case!, origine) - distance(x.c.case!, origine));
    for (const t of ordre) {
      if (!t.c.vivant) continue;
      const dir = axe(meme(t.c.case, origine) ? ctx.origine : origine, t.c.case!);
      if (dir || etatDe(t.c, 'plante')) pousser(ctx, t.c, b.cases || 1, dir ?? [0, 0]);
    }
  },
  attire(ctx, b, cibles) {
    for (const t of cibles) if (sensible(t.c) && ctx.lanceur.case) attirer(ctx, t.c, b.cases || 1, ctx.lanceur.case, 'attire');
  },
  ramene(ctx, b, cibles) {
    for (const t of cibles) {
      if (sensible(t.c) && t.c.camp === ctx.lanceur.camp && t.c !== ctx.lanceur && ctx.lanceur.case) attirer(ctx, t.c, b.cases || 1, ctx.lanceur.case, 'ramene');
    }
  },
  bond(ctx, b) {
    if (!premiereFois(ctx, b)) return;
    const c = ctx.lanceur, cs = ctx.centre;
    if (!c.vivant || !praticable(ctx.etat, cs[0], cs[1]) || meme(cs, c.case) || tropLourd(ctx, c)) return;
    const o = occupantReel(ctx.etat, cs);
    if (o) { ctx.ev.push({ type: 'bute', id: c.id, case: copieCase(cs), contre: o.id }); return; }
    const de = copieCase(c.case!);
    orienter(c, cs);
    c.case = copieCase(cs);
    ctx.ev.push({ type: 'bond', id: c.id, de, vers: copieCase(cs) });
    arriver(ctx, c);
  },
  echange(ctx, b) {
    if (!premiereFois(ctx, b)) return;
    const c = ctx.lanceur, o = autreQueMoi(ctx);
    if (!o || tropLourd(ctx, c)) return;
    if (etatDe(o, 'plante') || o.genre === 'ustensile') { ctx.ev.push({ type: 'resiste', cible: o.id, etat: 'plante' }); return; }
    if (tropLourd(ctx, o)) return;
    const de = c.case!, vers = o.case!;
    c.case = copieCase(vers); o.case = copieCase(de);
    ctx.ev.push({ type: 'echange', id: c.id, avec: o.id, de: copieCase(de), vers: copieCase(vers) });
    arriver(ctx, c);
    arriver(ctx, o);
  },
  'dans-le-dos'(ctx, b) {
    if (!premiereFois(ctx, b)) return;
    const c = ctx.lanceur, o = autreQueMoi(ctx);
    if (!o) return;
    const dest: Case = [o.case![0] - o.orientation[0], o.case![1] - o.orientation[1]];
    if (meme(dest, c.case) || tropLourd(ctx, c)) return;
    const gene = occupantReel(ctx.etat, dest);
    if (gene || !praticable(ctx.etat, dest[0], dest[1])) { ctx.ev.push({ type: 'bute', id: c.id, case: dest, ...(gene ? { contre: gene.id } : {}) }); return; }
    const de = copieCase(c.case!);
    c.case = copieCase(dest);
    orienter(c, o.case!);
    ctx.ev.push({ type: 'dans-le-dos', id: c.id, cible: o.id, de, vers: dest });
    arriver(ctx, c);
  },
  etat(ctx, b, cibles) {
    for (const t of cibles) poserEtat(ctx.etat, ctx.lanceur.id, t.c, { etat: b.etat!, tours: b.tours, couches: b.couches, valeur: b.valeur }, ctx.ev, ctx.sort.id);
  },
  retire(ctx, b, cibles) {
    for (const t of cibles) appliquerRetrait(ctx.etat, t.c, b.quoi === 'cm' ? 'cm' : 'pas', b.n || 1, ctx.ev);
  },
  bonus(ctx, b, cibles) {
    const qui = b.qui ?? 'cible';
    if (qui !== 'cible' && !premiereFois(ctx, b)) return;
    const liste = qui === 'soi' ? [ctx.lanceur] : qui === 'allies' ? allies(ctx)
      : qui === 'ennemis' ? ctx.etat.combattants.filter(k => k.camp !== ctx.lanceur.camp && sensible(k)) : cibles.map(t => t.c);
    for (const k of liste) donnerBonus(ctx.etat, ctx.lanceur.id, k, b.carac!, b.valeur || 0, b.tours || 0, ctx.ev);
  },
  gainCM(ctx, b) {
    if (!premiereFois(ctx, b)) return;
    for (const k of b.qui === 'allies' ? allies(ctx) : [ctx.lanceur]) gainCM(ctx.etat, k, b.n || 1, ctx.ev);
  },
  entame(ctx, b, cibles) {
    for (const t of cibles) {
      if (!sensible(t.c)) continue;
      t.c.interne.entameSpeciale = { part: Math.min(CONST.ENTAME.maxPct, b.part || 25), tours: b.tours || 1, source: ctx.lanceur.id };
      ctx.ev.push({ type: 'entame', cible: t.c.id, part: partEntame(t.c), tours: b.tours || 1 });
    }
  },
  rebond(ctx, b, cibles, freres) {
    const degats = freres.filter(x => x.type === 'degats');
    if (!degats.length) return;
    const exclus = new Set(ctx.pris.keys());
    for (const t of cibles.filter(t => ctx.pris.has(t.c.id))) {
      let precedent = t.c, pos = t.case;
      for (let n = 1; n <= (b.fois || 1); n++) {
        const vise = plusProche(ctx.etat, ctx.lanceur.camp, pos, b.rayon || 2, exclus);
        if (!vise) break;
        exclus.add(vise.id);
        const ou = copieCase(vise.case!);
        ctx.ev.push({ type: 'rebond', de: precedent.id, vers: vise.id, case: ou, n });
        for (const d of degats) if (vise.vivant) frapperRebond(ctx, d, vise, (b.part || 50) / 100);
        pos = vise.case ?? pos;
        precedent = vise;
      }
    }
  },
  renforce(ctx, b) {
    if (!premiereFois(ctx, b)) return;
    const r = { quoi: b.quoi!, valeur: b.valeur || 0, tours: b.tours || 0, fois: b.fois || 0 };
    ctx.lanceur.interne.renforts.push({ ...r, restant: r.fois, source: ctx.lanceur.id });
    // Ce qui est déjà posé garde ses renforts d'alors : celui-ci s'y ajoute, si le sort le promet.
    if (b.poses) for (const o of ctx.etat.sol) if (o.poseur === ctx.lanceur.id && correspond(sortDe(ctx.lanceur, o.sortId), r.quoi)) o.renfort = (o.renfort ?? 1) * (100 + r.valeur) / 100;
    ctx.ev.push({ type: 'renforce', id: ctx.lanceur.id, ...r });
  },
  si(ctx, b, cibles) {
    if (CONDITIONS_LANCEUR.includes(b.condition!)) { if (conditionVraie(ctx, b, null)) appliquerEffets(ctx, b.effets, cibles); return; }
    const sous = cibles.filter(t => conditionVraie(ctx, b, t.c));
    if (sous.length) appliquerEffets(ctx, b.effets, sous);
  },
  pose(ctx, b) { if (premiereFois(ctx, b)) poser(ctx, b); },
  invoque(ctx, b) { if (premiereFois(ctx, b) && b.commis) invoquerCommis(ctx.etat, ctx.lanceur, b.commis, ctx.centre, ctx.ev); },
  vole(ctx, b, cibles) {
    const c = ctx.lanceur;
    let total = 0;
    for (const t of cibles) {
      if (b.quoi === 'victuailles') total += ctx.pris.get(t.c.id) ?? 0;
      else if (sensible(t.c) && t.c.camp !== c.camp) total += appliquerRetrait(ctx.etat, t.c, b.quoi === 'cm' ? 'cm' : 'pas', b.n || 1, ctx.ev);
    }
    if (total <= 0 || !c.vivant) return;
    if (b.quoi === 'victuailles') soigner(ctx.etat, c, c, bas(total * (b.part ?? CONST.VOL_PART) / 100), { sortId: ctx.sort.id }, ctx.ev);
    else if (b.quoi === 'cm') gainCM(ctx.etat, c, total, ctx.ev, 'vole');
    else donnerBonus(ctx.etat, c.id, c, 'pas', total, 1, ctx.ev);
  },
  dissipe(ctx, b, cibles) {
    for (const t of cibles) dissiper(ctx.lanceur, t.c, b.quoi, ctx.ev);
  }
};

/** Un rebond ne compte pas dans les Victuailles volées, mais une cible qui tombe compte pour « cibleTombe ». */
function frapperRebond(ctx: Contexte, b: Brique, cible: Acteur, part: number): void {
  const element = elementDe(ctx, b);
  const v = calculerDegats(ctx.lanceur, cible, jetDe(ctx, b), { element, sort: ctx.sortRef, dist: 0, baisse: aBaisse(ctx), mult: part, renfort: ctx.renfort });
  infliger(ctx.etat, cible, v, coupDe(ctx, element, { rebond: true }), ctx.ev);
  if (!cible.vivant) ctx.tombes.add(cible.id);
}

/** Condition d'une brique « si ». `depuis` : case du lanceur imaginée par l'IA. */
export function conditionVraie(ctx: Pick<Contexte, 'etat' | 'lanceur'> & { tombes?: ReadonlySet<string> }, b: Brique, t: Acteur | null, depuis: Case | null = ctx.lanceur.case): boolean {
  const c = ctx.lanceur;
  switch (b.condition) {
    case 'cibleBlessee': return !!t && t.vivant && t.victuailles * 100 < CONST.BLESSEE_PCT * maxVictuailles(t);
    case 'dansLeDos': return !!t && t.vivant && !!depuis && dansLeDos(depuis, t);
    case 'auContact': return !!t && t.vivant && !!depuis && distance(depuis, t.case!) === 1;
    case 'cibleAffinee': return !!t && t.vivant && (etatDe(t, 'affine')?.couches ?? -1) >= (b.n || 1);
    case 'mareeHaute': return etatDe(c, 'maree-haute') !== null;
    case 'mareeBasse': return etatDe(c, 'maree-basse') !== null;
    case 'buffetComplet': return piegesDe(ctx.etat, c) >= CONST.PIEGES_PAR_POSEUR;
    case 'cibleTombe': return !!t && !t.vivant && !!ctx.tombes?.has(t.id);
    default: return false;
  }
}

// ---------------------------------------------------------------------------------------------------------------------
// Déplacements forcés
// ---------------------------------------------------------------------------------------------------------------------

/** Pousse de `n` cases dans la direction `dir`. Contre un obstacle : Écrasement par case manquée, moitié pour l'ennemi heurté. */
export function pousser(ctx: Contexte, t: Acteur, n: number, dir: Case): void {
  const { etat, ev } = ctx;
  if (etatDe(t, 'plante')) { ev.push({ type: 'resiste', cible: t.id, etat: 'plante' }); return; }
  let chemin = [copieCase(t.case!)], bloque = 0, heurte: Acteur | null = null, bouge = false;
  const trajet = [copieCase(t.case!)];
  const vider = () => {
    if (chemin.length > 1) { ev.push({ type: 'pousse', source: ctx.lanceur.id, cible: t.id, chemin }); bouge = true; }
    chemin = t.case ? [copieCase(t.case)] : [];
  };
  for (let i = 0; i < n; i++) {
    const v: Case = [t.case![0] + dir[0], t.case![1] + dir[1]];
    if (!praticable(etat, v[0], v[1])) { bloque = n - i; break; }
    heurte = occupantReel(etat, v);
    if (heurte) { bloque = n - i; break; }
    t.case = v;
    chemin.push(copieCase(v));
    trajet.push(copieCase(v));
    if (entreeCase(etat, t, ev, vider) || !t.vivant) break;
  }
  vider();
  if (bouge) apresDeplacement(etat, t, ev, trajet);
  if (!bloque || !t.vivant) return;
  // Décision 2 : un allié poussé ne prend jamais d'Écrasement, et rien ne passe au heurté.
  if (t.camp === ctx.lanceur.camp) { ev.push({ type: 'bute', id: t.id, case: copieCase(t.case!), ...(heurte ? { contre: heurte.id } : {}), poussee: true }); return; }
  const total = bloque * (CONST.ECRASEMENT.base + bas(ctx.lanceur.niveau / CONST.ECRASEMENT.diviseurNiveau));
  ev.push({ type: 'ecrasement', source: ctx.lanceur.id, cible: t.id, cases: bloque, valeur: total, heurte: heurte ? heurte.id : null });
  const coup = coupDe(ctx, ctx.sort.element, { ecrasement: true, maitre: false });
  infliger(etat, t, total, coup, ev);
  if (!t.vivant) ctx.tombes.add(t.id);
  if (heurte && heurte.vivant && heurte.camp !== ctx.lanceur.camp) {
    infliger(etat, heurte, bas(total * CONST.ECRASEMENT.partHeurte), coup, ev);
    if (!heurte.vivant) ctx.tombes.add(heurte.id);
  }
}
/** Tire vers une case, jusqu'au contact, sans Écrasement. */
function attirer(ctx: Contexte, t: Acteur, n: number, vers: Case, type: 'attire' | 'ramene'): void {
  const { etat, ev } = ctx;
  if (etatDe(t, 'plante')) { ev.push({ type: 'resiste', cible: t.id, etat: 'plante' }); return; }
  let chemin = [copieCase(t.case!)], bouge = false;
  const trajet = [copieCase(t.case!)];
  const vider = () => {
    if (chemin.length > 1) { ev.push({ type, source: ctx.lanceur.id, cible: t.id, chemin }); bouge = true; }
    chemin = t.case ? [copieCase(t.case)] : [];
  };
  for (let i = 0; i < n && distance(t.case!, vers) > 1; i++) {
    const dir = axe4(t.case!, vers)!, v: Case = [t.case![0] + dir[0], t.case![1] + dir[1]];
    if (!praticable(etat, v[0], v[1]) || occupantReel(etat, v)) break;
    t.case = v;
    chemin.push(copieCase(v));
    trajet.push(copieCase(v));
    if (entreeCase(etat, t, ev, vider) || !t.vivant) break;
  }
  vider();
  if (bouge) apresDeplacement(etat, t, ev, trajet);
}

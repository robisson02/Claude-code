// Les monstres : fiche + niveau + courbes de référence → combattant. Adaptation des boss à la brigade.
import { D } from '../donnees';
import type { BossDef, Brique, CommisDef, Courbes, MonstreDef, SortDef } from '../types/contenu';
import { arrondi, borne } from './base';
import { nouveauCombattant } from './combattants';
import { CONST } from './constantes';
import type { Acteur, References, Sort } from './interne';
import { normaliserBriques, normaliserSort } from './sorts';
import type { MonstreCombat, OptionsCombat } from './types';

type NomCourbe = Exclude<keyof Courbes, 'EQUIPEMENT'>;

/** Courbes de secours, sans donnees/communs/courbes.json : les formules de outils/courbes.ts. */
const SECOURS: Partial<Record<NomCourbe, (n: number) => number>> = {
  H: n => 14 + 5.5 * n + 0.022 * n * n,
  D: n => 6 + 0.55 * n + 0.0008 * n * n,
  R: n => 5 + 0.1 * n,
  O: n => 100 + 0.6 * n,
  XP: n => Math.round(10 + 7 * n + 0.3 * n * n),
  BLE: n => Math.round(2 + 1.1 * n + 0.01 * n * n)
};
/** Valeur d'une courbe de référence au niveau donné. */
export function courbe(nom: NomCourbe, niveau: number): number {
  const n = borne(Math.round(niveau) || 1, 1, 200), v = D.courbes[nom]?.[n];
  return typeof v === 'number' && Number.isFinite(v) ? v : SECOURS[nom]?.(n) ?? 0;
}

export function instancierMonstre(def: MonstreDef | BossDef, niveau: number, uid: string, opts: { victuailles?: number; degats?: number } = {}): MonstreCombat {
  const n = borne(Math.round(niveau) || 1, 1, 200);
  return {
    uid, def, niveau: n,
    victuaillesMax: Math.max(1, arrondi(courbe('H', n) * def.multiplicateurs.victuailles * (opts.victuailles ?? 1))),
    multDegats: def.multiplicateurs.degats * (opts.degats ?? 1)
  };
}

/** Facteurs de Victuailles et de dégâts d'un boss pour 1 à 4 artisans. */
export const adaptationBoss = (brigade: number): { victuailles: number; degats: number } => {
  const n = borne(Math.round(brigade) || 1, 1, 4);
  return { victuailles: CONST.ADAPTATION_BOSS[n]!, degats: CONST.ADAPTATION_DEGATS_BOSS[n]! };
};

/**
 * Le boss (en premier, au plus haut niveau de sa fiche) et ses gardes pour cette brigade. Service du soir, à 3 ou 4 artisans : un
 * garde de plus de la première sorte dès la difficulté 2, un de chaque à la difficulté 3 (à 1 ou 2, un garde de plus pèserait
 * bien plus lourd que tout le reste). Les échelles de Victuailles et de dégâts de la difficulté passent par les options du
 * combat (voir serviceDuSoir), jamais ici : elles ne peuvent pas compter deux fois.
 */
export function groupeBoss(boss: BossDef, brigade: number, opts: { difficulte?: number; niveau?: number } = {}): MonstreCombat[] {
  const nb = borne(Math.round(brigade) || 1, 1, 4), adaptation = adaptationBoss(nb), difficulte = opts.difficulte ?? 0, niveau = borne(opts.niveau ?? boss.niveaux[1], boss.niveaux[0], boss.niveaux[1]);
  const groupe = [instancierMonstre(boss, niveau, boss.id, adaptation)];
  boss.gardes.forEach((g, rang) => {
    if (!D.existe('monstre', g.monstre)) return;
    const def = D.monstre(g.monstre), enPlus = nb >= 3 && (difficulte >= 3 || (difficulte >= 2 && rang === 0)) ? 1 : 0;
    for (let i = 0; i < (g.n[nb - 1] ?? 0) + enPlus && groupe.length < CONST.MONSTRES_MAX; i++) {
      groupe.push(instancierMonstre(def, borne(niveau, def.niveaux[0], def.niveaux[1]), def.id + '-' + (groupe.length)));
    }
  });
  return groupe;
}

/** Options de combat du Service du soir (0 : service normal). À étaler dans OptionsCombat.options. */
export function serviceDuSoir(difficulte: number): { echelleVictuailles: number; echelleDegats: number } {
  const d = borne(Math.round(difficulte) || 0, 0, 3);
  return { echelleVictuailles: CONST.SERVICE_DU_SOIR.victuailles[d]!, echelleDegats: CONST.SERVICE_DU_SOIR.degats[d]! };
}

// ---------------------------------------------------------------------------------------------------------------------
// Briques en « puissance » → valeurs
// ---------------------------------------------------------------------------------------------------------------------

export function convertirPuissance(effets: Brique[] | undefined, r: References): void {
  for (const b of effets ?? []) {
    if (b.puissance !== undefined) {
      const moyenne = b.puissance * (b.type === 'soin' || b.type === 'bouclier' ? r.soin : r.degats), F = CONST.FOURCHETTE_PUISSANCE;
      if (b.type === 'degats' || b.type === 'soin') {
        b.min = Math.max(1, arrondi(moyenne * (1 - F))); b.max = Math.max(b.min, arrondi(moyenne * (1 + F)));
        delete b.maitre;
      } else b.valeur = Math.max(1, arrondi(moyenne));   // bouclier, ou Brûlé par couche
      delete b.puissance;
    }
    if (b.type === 'si' || b.type === 'pose') convertirPuissance(b.effets, r);
    if ((b.type === 'invoque' || b.type === 'pose') && b.commis) convertirCommis(b.commis, r);
  }
}
/** Un Commis déjà à l'échelle du niveau ne grandit pas une seconde fois avec son maître (`echelle`). */
export type CommisInterne = CommisDef & { echelle?: boolean };
function convertirCommis(c: CommisInterne, r: References): void {
  let echelle = false;
  if (c.victuaillesPuissance !== undefined) { c.victuailles = Math.max(1, arrondi(r.victuailles * c.victuaillesPuissance)); echelle = true; delete c.victuaillesPuissance; }
  for (const s of c.sorts ?? []) {
    if (JSON.stringify(s.effets ?? []).includes('"puissance"')) echelle = true;
    convertirPuissance(s.effets, r);
  }
  if (echelle) c.echelle = true;
}
/** Sort prêt à servir : normalisé, puissances changées en valeurs. */
export function preparerSort(s: SortDef, r: References): Sort {
  const n = normaliserSort(s);
  convertirPuissance(n.effets, r);
  normaliserBriques(n.effets, n.element);
  return n;
}

export function acteurDeMonstre(m: MonstreCombat, id: string, options: OptionsCombat['options']): Acteur {
  const def = m.def, n = m.niveau, H = courbe('H', n), DG = courbe('D', n), R = courbe('R', n);
  const echelleV = options.echelleVictuailles ?? 1, victuaillesMax = Math.max(1, arrondi(m.victuaillesMax * echelleV));
  // Les soins et boucliers d'un boss suivent ses Victuailles, pour garder la même part quelle que soit la brigade.
  const partV = H * def.multiplicateurs.victuailles > 0 ? victuaillesMax / (H * def.multiplicateurs.victuailles) : 1;
  const ref: References = { degats: DG * m.multDegats, soin: DG * partV, victuailles: H };
  return nouveauCombattant({
    id, nom: m.nom ?? def.nom, genre: 'monstre', camp: 'monstres', niveau: n, monstre: def.id, victuaillesMax, cm: def.cm, pas: def.pas,
    carac: {
      rayon: def.rayon ?? 0, ouverture: arrondi(courbe('O', n) * (def.ouverture ?? 0)), rideau: arrondi(R * (def.rideau ?? 0)),
      fauxFuyant: arrondi(R * (def.fauxFuyant ?? 0)), commis: def.commis ?? CONST.DEPART.commis
    },
    conservation: def.conservation, sorts: (def.sorts ?? []).map(s => preparerSort(s, ref)), controle: 'ia', comportement: def.comportement ?? 'colle',
    boss: def.role === 'boss', dessin: def.dessin ?? def.id, taille: def.taille ?? 1,
    interne: {
      multDegats: options.echelleDegats ?? 1, plafondConservation: CONST.CONSERVATION.monstre,
      xp: arrondi(courbe('XP', n) * (def.xp ?? 0)), ble: arrondi(courbe('BLE', n) * (def.ble ?? 0)), butin: def.butin ?? [], reference: ref,
      mecanique: 'mecanique' in def ? def.mecanique : null
    }
  });
}

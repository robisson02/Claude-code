// Partir et arriver : chaque moyen de voyage a son petit geste. On saute dedans, il nous emporte ; de l'autre côté, on en ressort.
// Court (une seconde), et rien ne change dans la partie : la case des pions reste la même pendant tout le geste.
import type { NomEffet } from '../audio/manifeste';
import { son } from '../audio';
import type { Case } from '../types/commun';
import type { MoyenVoyage } from '../types/contenu';
import type { VueCarte } from '../rendu/carte';
import { profondeur } from '../rendu/constantes';
import type { Envol, Pion } from '../rendu/pion';

export interface Geste {
  /** Ce qu'on entend, et quand (millisecondes après être monté dedans). */
  sons: readonly [NomEffet, number][];
  /** Hauteur du bond pour y monter ; 0 : on y entre à pied. */
  bond: number;
  /** Une fois dedans, où l'on part (0 à 1), compté depuis la case du passage. */
  va: (p: number) => Envol;
  duree: number;
  /** L'engin part avec nous. */
  engin?: (p: number) => { x: number; y: number };
  /** L'engin se dessine devant nous : on est dedans. */
  dedans?: true;
}
/** Avancement d'une partie du geste. */
const part = (p: number, a: number, b: number): number => Math.max(0, Math.min(1, (p - a) / (b - a)));
const doux = (p: number): number => p * p * (3 - 2 * p);

/** Une courbe qui passe par des points (Catmull-Rom). */
export function courbe(pts: readonly (readonly [number, number])[], p: number): [number, number] {
  const n = pts.length - 1, s = Math.max(0, Math.min(1, p)) * n, i = Math.min(n - 1, Math.floor(s)), t = s - i, a = pts[Math.max(0, i - 1)]!, b = pts[i]!, c = pts[i + 1]!, d = pts[Math.min(n, i + 2)]!;
  const f = (k: 0 | 1): number => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t * t * t);
  return [f(0), f(1)];
}
/** La glissière : du haut de la tour, un tour à gauche, et l'on sort à droite. */
const GLISSIERE = [[14, 96], [-24, 74], [-26, 44], [10, 18], [52, 4]] as const;
/** S'engouffrer : on rapetisse, et l'on disparaît. */
const engouffrer = (z: number) => (p: number): Envol => ({ z, taille: 1 - 0.72 * doux(p), alpha: 1 - part(p, 0.55, 1) });
/** Entrer à pied, et s'enfoncer un peu. */
const entrer = (y: number) => (p: number): Envol => ({ y: y * p, taille: 1 - 0.16 * p, alpha: 1 - part(p, 0.2, 1) });
/** Un caddie part vers la gauche : c'est plus fort que lui. */
const roule = (p: number): { x: number; y: number } => ({ x: -62 * p * p, y: 31 * p * p });
const rame = (p: number): { x: number; y: number } => ({ x: -58 * doux(p) + 3 * Math.sin(p * 18), y: 29 * doux(p) + 1.5 * Math.sin(p * 11) });

/** Le geste de chaque moyen ; ceux qui se font à pied n'en ont pas. */
export const GESTES: Partial<Record<MoyenVoyage, Geste>> = {
  'passe-plat': { sons: [['tour', 0]], bond: 46, va: engouffrer(32), duree: 340 },
  'four-banal': { sons: [['four', 0]], bond: 40, va: engouffrer(16), duree: 340 },
  'monte-plats': { sons: [['roues', 0], ['roues', 240], ['roues', 480]], bond: 40, va: p => ({ z: 24 + 130 * p * p, alpha: 1 - part(p, 0.55, 1) }), duree: 720, dedans: true },
  toboggan: { sons: [['poussee', 0]], bond: 118, va: p => { const [x, z] = courbe(GLISSIERE, p * (0.55 + 0.45 * p)); return { x, z, alpha: 1 - part(p, 0.82, 1) }; }, duree: 760 },
  'tapis-roulant': { sons: [['roues', 0], ['roues', 260], ['roues', 520]], bond: 42, va: p => ({ x: -22 + 58 * p, z: 30 + 27 * p, alpha: 1 - part(p, 0.66, 1) }), duree: 820 },
  chariot: { sons: [['roues', 0], ['roues', 200], ['roues', 380]], bond: 52, va: p => ({ ...roule(p), z: 30, alpha: 1 - part(p, 0.6, 1) }), engin: roule, duree: 720, dedans: true },
  barque: { sons: [['pas-eau', 0], ['pas-eau', 300], ['pas-eau', 600]], bond: 34, va: p => ({ ...rame(p), z: 14, alpha: 1 - part(p, 0.72, 1) }), engin: rame, duree: 900, dedans: true },
  cloche: { sons: [['bouclier', 0]], bond: 52, va: p => ({ z: 24 - 26 * p, taille: 1 - 0.3 * p, alpha: 1 - part(p, 0.35, 0.95) }), duree: 560 },
  escalier: { sons: [['pas-pierre', 0], ['pas-pierre', 130], ['pas-pierre', 260]], bond: 0, va: entrer(12), duree: 320 },
  porte: { sons: [['porte', 0]], bond: 0, va: entrer(0), duree: 220 },
  'grande-pelle': { sons: [['bond', 0]], bond: 60, va: p => ({ z: 20 + 520 * p * p, alpha: 1 - part(p, 0.75, 1) }), duree: 640 },
  // On s'assoit, on pique du nez, et l'on part en rêve, comme une bulle.
  sieste: { sons: [['calin', 0]], bond: 24, va: p => ({ x: 9 * Math.sin(p * 9) * p, z: 12 + 64 * p * p, alpha: 1 - part(p, 0.45, 1) }), duree: 960 },
  // Sans rien à emprunter : la mouette vous soulève par les bretelles
  'retour-au-four': { sons: [['bond', 0]], bond: 0, va: p => ({ x: 34 * p * p, z: 420 * p * p, alpha: 1 - part(p, 0.75, 1) }), duree: 700 }
};
/** Ces voyages-là finissent par une chute : il n'y a rien pour en ressortir. */
const TOMBE = new Set<MoyenVoyage>(['toboggan', 'grande-pelle', 'retour-au-four']);

export interface Trajet { vue: VueCarte; /** Le meneur, puis ceux qui le suivent. */ pions: readonly Pion[]; /** La case du passage ; null : il n'y en a pas. */ passage: Case | null; engin: Phaser.GameObjects.Image | null }

const ecart = (vue: VueCarte, p: Pion, c: Case | null): { x: number; y: number } => { if (!c) return { x: 0, y: 0 }; const a = vue.point(p.case), b = vue.point(c); return { x: b.x - a.x, y: b.y - a.y }; };
const attendre = (ms: number): Promise<void> => new Promise(f => setTimeout(f, ms));

/** On embarque. La promesse est tenue quand le meneur est parti ; sans geste connu, tout de suite. */
export async function partir(moyen: MoyenVoyage, { vue, pions, passage, engin }: Trajet): Promise<void> {
  const g = GESTES[moyen]; if (!g || !pions.length) return;
  const x0 = engin?.x ?? 0, y0 = engin?.y ?? 0, monter = passage ? (g.bond ? 260 : 170) : 0, total = monter + g.duree, k = monter / total, plan = g.dedans && passage ? profondeur(passage[0], passage[1], 0) - 0.6 : undefined;
  for (const [nom, quand] of g.sons) son.jouer(nom, { delai: monter * 0.8 + quand });
  const geste = (pion: Pion, tete: boolean): ((p: number) => Envol) => {
    const d = ecart(vue, pion, passage), depart = g.va(0);
    return p => {
      if (p < k) { const q = p / k; return { x: d.x * q + (depart.x ?? 0) * q, y: d.y * q + (depart.y ?? 0) * q, z: (depart.z ?? 0) * q + g.bond * Math.sin(Math.PI * q) * 0.6, ...(plan !== undefined && q > 0.6 ? { prof: plan } : {}) }; }
      const q = k < 1 ? (p - k) / (1 - k) : 1, e = g.va(q);
      if (tete && engin && g.engin) { const m = g.engin(q); engin.setPosition(x0 + m.x, y0 + m.y); }
      return { ...e, x: d.x + (e.x ?? 0), y: d.y + (e.y ?? 0), ...(plan !== undefined ? { prof: plan } : {}) };
    };
  };
  if (passage) for (const p of pions) p.regarderVers(passage);
  pions.slice(1).forEach((p, i) => void attendre(90 * (i + 1)).then(() => { if (!p.detruit) void p.emporter(geste(p, false), total); }));
  await pions[0]!.emporter(geste(pions[0]!, true), total);
}

/** On débarque : la brigade est déjà à sa place, elle y arrive depuis le passage (ou du ciel). */
export function arriver(moyen: MoyenVoyage, { vue, pions, passage, engin }: Trajet): Promise<void> {
  const g = GESTES[moyen]; if (!g || !pions.length) return Promise.resolve();
  // On se réveille en douceur : du ciel, mais de pas bien haut, et sans bruit.
  const reveil = moyen === 'sieste', chute = !passage || TOMBE.has(moyen), x0 = engin?.x ?? 0, y0 = engin?.y ?? 0, venir = chute ? 420 : g.duree * 0.6, sauter = chute ? 160 : g.bond ? 260 : 170, total = venir + sauter, k = venir / total;
  const plan = g.dedans && passage ? profondeur(passage[0], passage[1], 0) - 0.6 : undefined, haut = reveil ? 44 : moyen === 'retour-au-four' ? 200 : 260;
  if (chute) son.jouer(reveil ? 'calin' : 'choc', { delai: venir }); else if (moyen !== 'four-banal') son.jouer(g.sons[0]![0]);
  const geste = (pion: Pion, tete: boolean): ((p: number) => Envol) => {
    const d = ecart(vue, pion, passage), pose = g.va(0);
    return p => {
      // Du ciel : on tombe, on rebondit un peu
      if (chute) return p < k ? { z: haut * (1 - (p / k) ** 2), alpha: part(p, 0, 0.25) } : { z: 14 * Math.sin((Math.PI * (p - k)) / (1 - k)) };
      if (p < k) {
        const e = g.va(1 - doux(p / k));
        if (tete && engin && g.engin) { const m = g.engin(1 - doux(p / k)); engin.setPosition(x0 + m.x, y0 + m.y); }
        return { ...e, x: d.x + (e.x ?? 0), y: d.y + (e.y ?? 0), ...(plan !== undefined ? { prof: plan } : {}) };
      }
      const q = (p - k) / (1 - k);
      return { x: (d.x + (pose.x ?? 0)) * (1 - q), y: (d.y + (pose.y ?? 0)) * (1 - q), z: (pose.z ?? 0) * (1 - q) + g.bond * Math.sin(Math.PI * q) * 0.6, ...(plan !== undefined && q < 0.4 ? { prof: plan } : {}) };
    };
  };
  return Promise.all(pions.map(async (p, i) => {
    if (i) { p.transparence(0); await attendre(110 * i); if (p.detruit) return; }
    await p.emporter(geste(p, !i), total);
    if (!p.detruit) p.atterrir();
    // Même si l'on est reparti sans attendre la fin
    if (!i && engin?.active) engin.setPosition(x0, y0);
  })).then(() => undefined);
}

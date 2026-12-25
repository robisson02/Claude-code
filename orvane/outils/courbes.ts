// npm run courbes : calcule donnees/communs/courbes.json, la seule table de chiffres du jeu qui dépend du niveau.
// Tout le reste du contenu s'écrit en multiple de ces courbes. Pour changer l'équilibre du jeu entier, on change ici.
//
// L = niveau, de 0 à 200 (l'indice 0 ne sert pas).
//
//   H(L) = 14 + 5,5 L + 0,022 L²      Victuailles d'un monstre normal.
//   D(L) = 6 + 0,55 L + 0,0008 L²     dégâts moyens d'un coup normal à 3 CM.
//       Les deux premiers termes viennent du prototype : Grumeau (niv. 2) 34 Victuailles et 9,5 par coup = ×1,34 et ×1,33 ;
//       Mie-tron (niv. 3) 26 = ×0,83 ; Grumeau chef (niv. 4) 43 = ×1,15. Les combats du début restent donc courts.
//       Les termes en L² ont été réglés par des combats simulés (8 classes, 1 à 3 monstres, équipement de référence) : avec les
//       0,085 et 0,004 de départ, un artisan seul perdait un combat sur deux dès le niveau 70. Avec ceux-ci il gagne en 4 à 7
//       manches et y laisse 20 à 40 % de ses Victuailles à tous les niveaux (BIBLE §5). La force de chaque rôle se règle dans
//       outils/montage/creatures.ts, avec `npm run simuler`.
//   R(L) = 5 + 0,1 L                  Rideau et Faux-fuyant normaux : ce qu'a un artisan ordinaire du même niveau. Entre égaux,
//                                     on garde la moitié de ses Pas en quittant le contact.
//   O(L) = 100 + 0,6 L                Ouverture normale (100 = celle d'un artisan sans équipement).
//   XP(L) = 10 + 7 L + 0,3 L²         XP d'un monstre normal. Grumeau 25, Mie-tron 34 : comme dans le prototype.
//   BLE(L) = 2 + 1,1 L + 0,01 L²      Blé d'un monstre normal ; c'est aussi l'unité des prix (docs/CONTENU.md).
//   NIVEAU(n) = 2 × T(n) × XP(n)      XP pour passer du niveau n au suivant, avec T(n) = 1 + 0,006 n^1,6 combats de référence (BIBLE §2 :
//                                     ~2 400 en tout, dont les deux tiers donnés par les quêtes). Un combat ordinaire d'un artisan seul rapporte
//                                     l'XP de deux monstres normaux (2,06 en moyenne dans les zones écrites) : d'où le 2.
//   BUDGET(L) = 6 + 0,9 L             poids total d'un objet « soigné » (BIBLE §3.2).
//   EQUIPEMENT(L)                     ce que porte un artisan ordinaire, déduit du budget (voir equipementDeReference).
import { join } from 'node:path';
import type { Courbes } from '../src/types/contenu';
import { DONNEES, ecrireJson, lanceDirectement } from './lib/json';

export const NIVEAU_MAX = 200;

export const H = (L: number) => 14 + 5.5 * L + 0.022 * L * L;
export const D = (L: number) => 6 + 0.55 * L + 0.0008 * L * L;
export const R = (L: number) => 5 + 0.1 * L;
export const O = (L: number) => 100 + 0.6 * L;
export const XP = (L: number) => 10 + 7 * L + 0.3 * L * L;
export const BLE = (L: number) => 2 + 1.1 * L + 0.01 * L * L;
export const T = (n: number) => 1 + 0.006 * n ** 1.6;
/** L'XP d'un combat ordinaire, en monstres normaux. */
export const COMBAT = 2;
export const NIVEAU = (n: number) => COMBAT * T(n) * XP(n);
export const BUDGET = (L: number) => 6 + 0.9 * L;

// L'artisan de référence : des pièces soignées, trois niveaux de retard, des jets moyens.
const EQUIPE = {
  /** Emplacements hors mascotte et monture : toque, tablier, médaille, 2 bagues, ceinture, sabots, outil. */
  emplacements: 8,
  /** 2 pièces au départ, puis une de plus tous les 1,7 niveau : tout est rempli au niveau 11. */
  auDepart: 2, parNiveau: 0.6,
  mascotte: { niveau: 20, part: 0.7 },
  monture: { niveau: 60, part: 0.5 },
  retard: 3,
  /** Milieu des jets : (75 % + 115 %) / 2. */
  jet: 0.95,
  /** Les bonus de panoplie valent 25 % des pièces ; on porte à peu près les deux tiers d'une panoplie, dès le niveau 15. */
  panoplie: { part: 0.15, de: 5, a: 15 },
  /** Niveaux où l'artisan ordinaire gagne +1 CM ou +1 Pas grâce à un objet (jamais avant 40). */
  cm: [40, 90, 150], pas: [65, 125],
  /** Le reste du budget : 12 % vont ailleurs (coup de maître, Ouverture, Conservation, Remontant…) et ne sont pas comptés. */
  parts: { affinite: 0.5, victuailles: 0.25, levure: 0.08, rideau: 0.05 }
} as const;

/** Budget total porté au niveau L (somme des poids, BIBLE §3.2). */
export function budgetPorte(L: number): number {
  const e = EQUIPE;
  const pieces = Math.min(e.emplacements, e.auDepart + (L - 1) * e.parNiveau)
    + (L >= e.mascotte.niveau ? e.mascotte.part : 0) + (L >= e.monture.niveau ? e.monture.part : 0);
  const panoplie = 1 + e.panoplie.part * Math.min(1, Math.max(0, (L - e.panoplie.de) / (e.panoplie.a - e.panoplie.de)));
  return pieces * BUDGET(Math.max(1, L - e.retard)) * e.jet * panoplie;
}

/**
 * Équipement de référence de chaque niveau. `affinite` : total à placer dans l'élément joué (ou à partager entre deux) ;
 * `rideau` : autant de Rideau que de Faux-fuyant. Le poids des CM et des Pas (90 et 80) est retiré du budget ; quand
 * l'artisan en gagne un, ses autres valeurs marquent un palier au lieu de baisser.
 */
export function equipementDeReference(): Courbes['EQUIPEMENT'] {
  const table: Courbes['EQUIPEMENT'] = [];
  let reste = 0;
  for (let L = 0; L <= NIVEAU_MAX; L++) {
    const cm = EQUIPE.cm.filter(n => L >= n).length;
    const pas = EQUIPE.pas.filter(n => L >= n).length;
    reste = Math.max(reste, budgetPorte(L) - 90 * cm - 80 * pas);
    const p = EQUIPE.parts;
    table.push({
      affinite: Math.round(reste * p.affinite),
      victuailles: Math.round(reste * p.victuailles / 0.2),
      levure: Math.round(reste * p.levure / 2),
      cm, pas,
      rideau: Math.round(reste * p.rideau / 6)
    });
  }
  return table;
}

/** Calculé une fois : sert aussi au budget des outils et au simulateur. */
export const EQUIPEMENT_REFERENCE = equipementDeReference();

const centieme = (x: number) => Math.round(x * 100) / 100;

export function calculerCourbes(): Courbes {
  const table = (f: (L: number) => number, arrondi: (x: number) => number = centieme) =>
    Array.from({ length: NIVEAU_MAX + 1 }, (_, L) => arrondi(f(L)));
  return {
    H: table(H), D: table(D), R: table(R), O: table(O),
    XP: table(XP, Math.round), BLE: table(BLE, Math.round),
    NIVEAU: table(NIVEAU, Math.round),
    BUDGET: table(BUDGET), EQUIPEMENT: EQUIPEMENT_REFERENCE
  };
}

/** Une table par clé, 201 valeurs, toujours croissante (l'équipement peut marquer des paliers). */
export function verifierCourbes(c: Courbes): string[] {
  const pb: string[] = [];
  const suivre = (nom: string, l: number[], strict: boolean) => {
    if (l.length !== NIVEAU_MAX + 1) pb.push(`${nom} : ${l.length} valeurs au lieu de ${NIVEAU_MAX + 1}`);
    for (let i = 1; i < l.length; i++) {
      if (!Number.isFinite(l[i])) pb.push(`${nom} : valeur illisible au niveau ${i}`);
      else if (strict ? l[i]! <= l[i - 1]! : l[i]! < l[i - 1]!) pb.push(`${nom} : ne monte pas entre les niveaux ${i - 1} et ${i}`);
    }
  };
  for (const k of ['H', 'D', 'R', 'O', 'XP', 'BLE', 'NIVEAU', 'BUDGET'] as const) suivre(k, c[k], true);
  for (const k of ['affinite', 'victuailles', 'levure', 'cm', 'pas', 'rideau'] as const) suivre(`EQUIPEMENT.${k}`, c.EQUIPEMENT.map(e => e[k]), false);
  return pb;
}

if (lanceDirectement(import.meta)) {
  const c = calculerCourbes();
  const pb = verifierCourbes(c);
  if (pb.length) { console.error(pb.join('\n')); process.exit(1); }
  const chemin = join(DONNEES, 'communs', 'courbes.json');
  ecrireJson(chemin, c);
  console.log(`Écrit : ${chemin}\n`);
  const col = (x: unknown, n = 8) => String(x).padStart(n);
  console.log(['Niveau', 'H', 'D', 'R', 'O', 'XP', 'Blé', 'XP niveau', 'Budget', '| Affinité', 'Victu.', 'Levure', 'CM', 'Pas', 'Rideau'].map(t => col(t, 9)).join(''));
  for (const L of [1, 2, 5, 10, 13, 20, 30, 40, 60, 80, 100, 120, 140, 160, 180, 200]) {
    const e = c.EQUIPEMENT[L]!;
    console.log([L, c.H[L], c.D[L], c.R[L], c.O[L], c.XP[L], c.BLE[L], c.NIVEAU[L], c.BUDGET[L], `| ${e.affinite}`, e.victuailles, e.levure, e.cm, e.pas, e.rideau].map(t => col(t, 9)).join(''));
  }
  const total = c.NIVEAU.slice(1, NIVEAU_MAX).reduce((s, x) => s + x, 0);
  const combats = Array.from({ length: NIVEAU_MAX - 1 }, (_, i) => T(i + 1)).reduce((s, x) => s + x, 0);
  console.log(`\nDu niveau 1 au niveau 200 : ${total.toLocaleString('fr-FR')} XP, soit ${Math.round(combats)} combats ordinaires de son niveau (deux monstres normaux chacun), quêtes comprises.`);
}

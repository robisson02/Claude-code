// Les effets nommés par les modules de boss : on reconnaît les mots, comme le fait le son (src/audio/evenements.ts), avec un repli qui convient à tout.
import type { Case, ElementSort } from '../../types/commun';
import type { Cible, Regie } from './regie';
import { LUEUR, MATIERE } from './lot';
import { balayer, parCases } from './gestes';
import { apparaitre, cloche, coup, soigner } from './coups';
import { ANNEAU, BRILLE, ETOILE, FISSURE, FLASH, FUMEE, HALO, HALO_SOL, MATIERES, MOTTE, POINT, POUDRE, RAYONS, RESSERRE, SOUFFLE, TERRE } from './matieres';
import { grain } from './nuee';

const PI = Math.PI, TOUR = PI * 2;
type Scenette = (r: Regie, de: Cible, cases: readonly Case[], but: Cible) => number;

const PAPIER = grain({ forme: ['papier-a', 'papier-b'], vie: [900, 1400], taille: [18, 28], vitesse: [50, 190], monte: [90, 230], poids: 190, air: 1.7, frisson: 90, tourne: [-5, 5], angle: [-PI, PI], rebond: 0, sort: 0.25 });
const PIECE = grain({ forme: 'goutte', vie: [640, 980], taille: [9, 13], teinte: [0xffd24a], vitesse: [40, 150], monte: [140, 280], poids: 700, air: 0.3, rebond: 0.4, sort: 0.2, mode: MATIERE, sombre: 0x9a5a10 });
const FILET = grain({ forme: 'filet', vie: [760, 760], taille: [112, 112], pousse: [0.8, 1], surgit: 0.15, entre: 0.06, sort: 0.35, monte: [-160, -160], poids: 1700, rebond: 0.1, pied: true, essentiel: true });
const ONDE = grain({ forme: 'anneau', mode: LUEUR, sombre: 0.35, vie: [520, 520], taille: [330, 330], pousse: [0.12, 1], sort: 0.8, aplat: 0.5, essentiel: true });

/** Frappe chaque case d'une matière ; sans case, le lanceur lui-même. */
const frapperTout = (e: ElementSort, force = 0.45): Scenette => (r, de, cases, but) => {
  if (!cases.length) { coup(r, e, de, force + 0.2, false); return 420; }
  parCases(r, cases, but, 9, 40, 220, (x, y, t) => r.puis(t, () => coup(r, e, r.cible({ x, y }), cases.length > 4 ? force * 0.5 : force, false)));
  return 480;
};
/** Une course qui soulève la poussière, de l'un à l'autre. */
function sillage(r: Regie, de: Cible, but: Cible, terre: boolean, duree: number): void {
  const n = Math.max(3, Math.min(9, Math.round(Math.hypot(but.x - de.x, but.y - de.y) / 26)));
  for (let i = 0; i <= n; i++) { const k = i / n, x = de.x + (but.x - de.x) * k, y = de.y + (but.y - de.y) * k; r.puis(k * duree, () => { r.air.jeter(terre ? TERRE : POUDRE, 2, x, y, 3, 8, 0.7, 0.95); if (terre) r.air.jeter(MOTTE, 2, x, y, 4, 6, 0.6, 0.8); r.sol.poser(terre ? FISSURE : SOUFFLE, x, y, 0, terre ? 0.45 : 0.4); }); }
}
const papiers: Scenette = (r, de, _c, but) => { const c = but.pion ? but : de; r.air.jeter(PAPIER, 12, c.x, c.y, c.coeur + 10, 14, 1, 1, 0, TOUR, 0, 120); r.air.poser(POINT, c.x, c.y, c.coeur, 1, 0, 0, 0xfff2c8); r.air.jeter(BRILLE, 4, c.x, c.y, c.coeur, 30); return 460; };
const choc: Scenette = (r, de, _c, but) => { if (Math.hypot(but.x - de.x, but.y - de.y) > 30) sillage(r, de, but, false, 200); r.puis(200, () => { coup(r, 'N', but, 0.75, false); r.sol.poser(FISSURE, but.x, but.y, 0, 1); r.secouer(5); }); return 480; };

const SCENES: readonly [RegExp, Scenette | null][] = [
  [/^(soin|depart)$/, null], // le combat les double d'un événement ordinaire
  [/^terrain:plein/, (r, de, cases, but) => { parCases(r, cases.length ? cases : [], but, 12, 0, 160, (x, y, t) => { r.sol.jeter(TERRE, 5, x, y, 0, 10, 0.9, 1, 0, TOUR, t); r.air.poser(MATIERES.T.corps, x, y + 8, 0, 0.7, 0, t); r.air.jeter(MOTTE, 4, x, y, 6, 10, 0.8, 0.9, 0, TOUR, t); }); if (!cases.length) coup(r, 'T', de, 0.5, false); r.secouer(3); return 420; }],
  [/^terrain:vide/, (r, de, cases, but) => { parCases(r, cases.length ? cases : [], but, 12, 0, 160, (x, y, t) => { r.sol.poser(FISSURE, x, y, 0, 0.85, 0, t); r.sol.jeter(TERRE, 4, x, y, 0, 14, 0.5, 0.9, 0, TOUR, t); r.air.jeter(FUMEE, 1, x, y, 4, 8, 0.6, 0.9, 0, TOUR, t + 60); }); if (!cases.length) coup(r, 'T', de, 0.4, false); r.secouer(2.5); return 420; }],
  [/^terrain:/, (r, de, cases, but) => { parCases(r, cases.length ? cases : [], but, 14, 0, 160, (x, y, t) => { r.sol.jeter(POUDRE, 3, x, y, 0, 10, 0.7, 0.8, 0, TOUR, t); r.sol.poser(ANNEAU, x, y, 0, 0.45, 0, t, 0xfff0cc); }); if (!cases.length) r.sol.poser(SOUFFLE, de.x, de.y); return 360; }],
  [/solde|prix|caisse|promo|rire|rica|ticket|monnaie|remise|facture/, (r, de, cases, but) => { papiers(r, de, cases, de); r.air.jeter(PIECE, 14, de.x, de.y, de.coeur + 8, 10, 1, 1, 0, TOUR, 0, 160); r.sol.poser(ONDE, de.x, de.y, 0, 0.6, 0, 0, 0xffd24a); if (but.pion && but.pion !== de.pion) coup(r, 'N', but, 0.4, false); return 520; }],
  [/^rate|gache|engourdi|epuis|panne|vide|fond$/, (r, de, _c, but) => { const c = but.pion ? but : de; r.air.jeter(FUMEE, 7, c.x, c.y, c.coeur, 16, 0.8, 1, 0, TOUR, 0, 160); r.sol.poser(RESSERRE, c.x, c.y, 0, 1.1, 0, 0, 0x9db4c8); r.air.jeter(MOTTE, 4, c.x, c.y, c.h * 0.8, 10, 0.5, 0.7); return 420; }],
  [/hurl|rugi|cri\b|grogn|gronde|colere|rage|reveil|demasque|mue|enrage/, (r, de) => { for (let i = 0; i < 3; i++) { r.sol.poser(ONDE, de.x, de.y, 0, 0.8 + i * 0.18, 0, i * 110, i & 1 ? 0xffd0a0 : 0xff7a4a); r.air.poser(ANNEAU, de.x, de.y, de.h * 0.72, 0.9 + i * 0.35, 0, i * 110, 0xffc090, -1, 0.7); } r.sol.poser(SOUFFLE, de.x, de.y, 0, 1.6, 0, 60); r.sol.jeter(POUDRE, 10, de.x, de.y, 0, 20, 1.8, 1.1); r.secouer(5); r.lueurs.allumer(de.x, de.y - de.coeur, 200, 0xff8a4a, 0.7, 520); return 560; }],
  [/mange|avale|croque|devore|morsure|mord|gobe|grignot|rong/, (r, de, _c, but) => { const c = but.pion ? but : de, y = c.y - c.coeur, m = MATIERES.N; balayer(r, m, c.x, y + 26, 46, PI * 1.12, PI * 1.88, 13, 110, 0, 0.95); balayer(r, m, c.x, y - 26, 46, PI * 0.88, PI * 0.12, 13, 110, 0, 0.95); r.puis(120, () => { coup(r, 'N', c, 0.45, false); r.air.jeter(m.eclats, 8, c.x, c.y, c.coeur, 10, 0.9, 1.1, 0, TOUR, 0, 0, 0xffcf7a, 0x8a4a14); }); return 460; }],
  [/etiquette|carte|affiche|contrat|liste|page|papier/, papiers],
  [/cloche|sonn|ding|alarme|horloge/, (r, de) => { for (let i = 0; i < 3; i++) r.air.poser(ANNEAU, de.x, de.y, de.h * 0.8, 0.8 + i * 0.3, 0, i * 120, 0xffe08a); r.sol.poser(ONDE, de.x, de.y, 0, 0.7, 0, 60, 0xffd86b); r.air.jeter(BRILLE, 9, de.x, de.y, de.h * 0.7, 30, 1, 1, 0, TOUR, 0, 300, 0xffe9a8); return 480; }],
  [/porte|volet|rideau|grille|trappe/, (r, de, cases, but) => { const c = cases.length ? but : de; r.sol.poser(SOUFFLE, c.x, c.y, 0, 1.2); r.sol.poser(ANNEAU, c.x, c.y, 0, 1, 0, 0, 0xffe2b0); r.sol.jeter(POUDRE, 10, c.x, c.y, 0, 18, 1.2, 1.1); r.air.jeter(MATIERES.N.eclats, 12, c.x, c.y, 28, 14, 1, 1.2, 0, TOUR, 0, 0, 0xb67c44, 0x2c170a); r.air.poser(FLASH, c.x, c.y, 30, 0.9, 0, 0, 0xffe2b0); r.secouer(3); return 420; }],
  [/eblou|lumi|neon|flash|phare|projecteur/, (r, de, cases, but) => { const c = cases.length && !but.pion ? de : but.pion ? but : de; r.air.poser(RAYONS, c.x, c.y, c.coeur, 1.25, 0, 0, 0xfffbe0); r.air.poser(FLASH, c.x, c.y, c.coeur, 2, 0, 0, 0xffffff); r.air.poser(HALO, c.x, c.y, c.coeur, 2.6, 0, 40, 0xfff6d0, -1, 0.8); r.sol.poser(HALO_SOL, c.x, c.y, 0, 2, 0, 0, 0xfff2c0); r.air.jeter(BRILLE, 8, c.x, c.y, c.coeur, 50, 1, 1.2, 0, TOUR, 60, 240); r.lueurs.allumer(c.x, c.y, 320, 0xfff6d8, 1, 620); return 460; }],
  [/carapace|bouclier|armure|coque|blind/, (r, de, _c, but) => { cloche(r, but.pion ? but : de); return 480; }],
  [/piege|filet|toile|colle|hamecon/, (r, de, cases, but) => { const c = but.pion || cases.length ? but : de, g = Math.max(0.9, c.h / 84); r.sol.poser(RESSERRE, c.x, c.y, 0, 1.3 * g, 0, 0, 0xfff0cc); r.air.poser(FILET, c.x, c.y + 14 * g, 78, g); r.puis(190, () => { r.sol.poser(SOUFFLE, c.x, c.y, 0, 0.85 * g); r.sol.jeter(POUDRE, 6, c.x, c.y, 0, 12, 0.9, 0.8); r.air.poser(FLASH, c.x, c.y, 8, 0.6, 0, 40, 0xffffff); }); return 460; }],
  [/feu|flam|brais|brul|four|lave|vapeur/, frapperTout('F')], [/eau|vague|maree|pluie|lait|creme|sauce|beurre|jus|encre/, frapperTout('E')],
  [/eclair|foudre|orage|sucre|glace|cristal|verre/, frapperTout('C')], [/vent|souffl|farine|fumee|nuage|neige|poudre/, frapperTout('S')],
  // Sous terre : on plonge, on creuse, on ressort
  [/terre.*(plonge|creuse)|creuse|enfoui/, (r, de, cases, but) => { r.sol.poser(FISSURE, de.x, de.y, 0, 1.15); r.sol.jeter(TERRE, 7, de.x, de.y, 0, 14, 1, 1.1); r.air.jeter(MOTTE, 9, de.x, de.y, 5, 14, 0.9, 1); if (cases.length) sillage(r, de, but, true, 320); r.secouer(2.5); return 460; }],
  [/terre|sable|roche|eboul|racine|boue|motte/, frapperTout('T', 0.6)],
  [/ruee|charge|coup|ecras|choc|boum|chute|effondr|tombe/, choc],
  [/pouss|recul|roul|chariot|caddie|gliss/, (r, de, _c, but) => { sillage(r, de, but, false, 260); return 420; }],
  [/saut|bond|envol|plonge/, (r, de, _c, but) => { r.sol.poser(SOUFFLE, de.x, de.y, 0, 0.9); r.sol.jeter(POUDRE, 6, de.x, de.y, 0, 10); if (but.x !== de.x || but.y !== de.y) r.puis(260, () => { r.sol.poser(SOUFFLE, but.x, but.y, 0, 1.2); r.sol.jeter(POUDRE, 9, but.x, but.y, 0, 12, 1.3, 1.1); r.sol.poser(ANNEAU, but.x, but.y, 0, 1.1, 0, 0, 0xfff0cc); r.secouer(3); }); return 460; }],
  [/appel|renfort|invoqu|ponte|eclos|naiss/, (r, de, cases) => { r.sol.poser(ONDE, de.x, de.y, 0, 0.6, 0, 0, 0xffe6a8); for (const c of cases.slice(0, 6)) apparaitre(r, r.cible(r.vue.point(c))); if (!cases.length) apparaitre(r, de); return 480; }],
  [/recharge|regener|repas|festin|soin/, (r, de, _c, but) => { soigner(r, but.pion ? but : de, 0.7); return 560; }]
];
/** Repli : l'air vibre autour du boss, et ce qu'il vise prend un coup de lumière. */
const REPLI: Scenette = (r, de, cases, but) => {
  r.sol.poser(ONDE, de.x, de.y, 0, 0.55, 0, 0, 0xffe2a4); r.air.poser(HALO, de.x, de.y, de.coeur, 1.3, 0, 0, 0xffe2a4, -1, 0.8); r.air.jeter(BRILLE, 7, de.x, de.y, de.coeur, 34, 1, 1.1, 0, TOUR, 0, 160, 0xfff0c0);
  parCases(r, cases, but, 9, 160, 140, (x, y, t) => { r.sol.poser(ANNEAU, x, y, 0, 0.5, 0, t, 0xffe2a4); r.sol.jeter(POUDRE, 3, x, y, 0, 8, 0.8, 0.8, 0, TOUR, t); r.air.jeter(ETOILE, 1, x, y, 8, 6, 0.8, 0.9, 0, TOUR, t); });
  return 440;
};

/** Joue l'effet et rend sa durée, en ms. */
export function jouerBoss(r: Regie, effet: string, de: Cible | null, cases: readonly Case[]): number {
  const nom = effet.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, ''), pts = cases.map(c => r.vue.point(c)), n = pts.length || 1;
  const but = pts.length ? r.cible({ x: pts.reduce((s, p) => s + p.x, 0) / n, y: pts.reduce((s, p) => s + p.y, 0) / n }) : de, centre = r.vue.camera.centre, d = de ?? but ?? r.cible({ x: centre.x, y: centre.y + 40 });
  const s = SCENES.find(([m]) => m.test(nom));
  if (s && !s[1]) return 0;
  return (s?.[1] ?? REPLI)(r, d, cases, but ?? d);
}

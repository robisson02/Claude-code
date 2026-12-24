// Les cinq gestes d'un sort, avant l'impact : le revers au contact, le projectile, la zone, le soutien, la pose.
import type { Case, ElementSort } from '../../types/commun';
import type { Cible, Regie } from './regie';
import { LUEUR, MATIERE, PEINT } from './lot';
import { ANNEAU, BRILLE, FARINE, FLASH, FOUDRE, FUMEE, HALO, HALO_SOL, LANGUE, MATIERES, type Matiere, MONTE, POINT, POUDRE, RESSERRE, SOUFFLE, TERRE, VAPEUR } from './matieres';
import { type Grain, type GrainPret, alea, entre, grain } from './nuee';

const PI = Math.PI, borne = (v: number, a: number, b: number): number => (v < a ? a : v > b ? b : v);
const sortie = (k: number): number => 1 - (1 - k) * (1 - k), lisse = (k: number): number => k * k * (3 - 2 * k);

// --- Rubans ------------------------------------------------------------------------------------------------------------------
/** Un revers : un croissant de matière qui se découvre d'un trait, puis s'effiloche. `plein` : part d'opacité (le reste s'ajoute en lumière). */
export function balayer(r: Regie, m: Matiere, cx: number, cy: number, rayon: number, a0: number, a1: number, large: number, duree: number, retard = 0, aplat = 0.86, semis: GrainPret | null = null, plein = 0.8): void {
  const ru = r.air.ruban();
  ru.regler('coup', LUEUR, m.vif, m.vif, 1, 0.8, plein, 0.46, m.clair);
  const total = duree + 170, N = 24;
  let reste = 0;
  r.acte(retard, total, (k, dt) => {
    const t = k * total, tete = sortie(Math.min(1, t / duree)), queue = Math.pow(borne((t - duree * 0.55) / (total - duree * 0.55), 0, 1), 1.5) * 0.92;
    ru.vider();
    for (let i = 0; i < N; i++) {
      const u = tete + (queue - tete) * i / (N - 1), a = a0 + (a1 - a0) * u, l = large * Math.pow(Math.sin(PI * (0.03 + 0.94 * u)), 0.75) * Math.min(1, 0.12 + i / 3) * Math.min(1, 0.05 + (N - 1 - i) / 6), R = rayon - l * 0.55;
      ru.point(cx + Math.cos(a) * R, cy + Math.sin(a) * R * aplat, l);
    }
    ru.alphaA = t < duree ? 1 : Math.pow(1 - (t - duree) / (total - duree), 0.8); ru.alphaB = ru.alphaA * 0.8;
    if (semis && t < duree) for (reste += dt / 13; reste >= 1; reste--) { const a = a0 + (a1 - a0) * tete, s = a1 > a0 ? 1 : -1; r.air.jeter(semis, 1, cx + Math.cos(a) * rayon, cy + Math.sin(a) * rayon * aplat, 0, 5, 0.75, 0.9, a + s * PI / 2, 1.2); }
  }, () => r.air.rendre(ru));
}
/** Un arc de sucre : ligne brisée, pointue aux deux bouts, qui se retord sans cesse. */
export function foudroyer(r: Regie, x0: number, y0: number, x1: number, y1: number, large: number, duree: number, retard = 0, ecart = 15, vif = 0xffd23a): void {
  const ru = r.air.ruban();
  ru.regler('bande', LUEUR, vif, vif, 1, 1, 0.35, 0.34, 0xffffff);
  const l = Math.hypot(x1 - x0, y1 - y0) || 1, n = borne(Math.round(l / 9), 6, 24), nx = -(y1 - y0) / l, ny = (x1 - x0) / l;
  let age = 99;
  r.acte(retard, duree, (k, dt) => {
    if ((age += dt) >= 42) {
      age = 0; ru.vider();
      // De grands zigzags, et un tremblement dessus
      let e = 0, vers = (alea() - 0.5) * 2 * ecart, pas = 2 + Math.floor(alea() * 2);
      for (let i = 0; i <= n; i++) {
        const u = 1 - i / n, bout = Math.min(1, i / 2, (n - i) / 2); e += (vers - e) / Math.max(1, pas);
        if (--pas <= 0) { vers = -Math.sign(vers) * ecart * entre(0.35, 1); pas = 1 + Math.floor(alea() * 3); }
        const f = (e + (alea() - 0.5) * ecart * 0.35) * bout; ru.point(x0 + (x1 - x0) * u + nx * f, y0 + (y1 - y0) * u + ny * f, large * (0.18 + 0.62 * Math.min(1, i / 3, (n - i) / 3)) * entre(0.8, 1.15));
      }
    }
    ru.alphaA = ru.alphaB = k < 0.55 ? 1 : (1 - k) / 0.45;
  }, () => r.air.rendre(ru));
}
/** Une spirale qui grimpe autour d'un corps : large quand elle passe devant, fine quand elle passe derrière. */
function vrille(r: Regie, c: Cible, teinte: number, clair: number, phase: number, duree: number, retard = 0): void {
  const ru = r.air.ruban(), n = 26, H = c.h * 1.1, large = 9 * borne(c.h / 84, 0.8, 1.4);
  ru.regler('bande', LUEUR, teinte, teinte, 1, 0, 0.7, 0.4, clair);
  r.acte(retard, duree, k => {
    ru.vider();
    const t = sortie(k) * 1.7;
    for (let i = 0; i < n; i++) { const u = t - i * 0.032; if (u < 0) break; const q = Math.min(1, u), a = phase + q * 10.5, R = (36 - 14 * q) * c.h / 84; ru.point(c.x + Math.cos(a) * R, c.y - 2 - q * H + Math.sin(a) * R * 0.44, large * Math.min(1, 0.1 + i / 4) * Math.pow(1 - i / n, 0.7) * (0.62 + 0.38 * Math.sin(a)) * (u > 1 ? 0 : 1)); }
    ru.alphaA = k < 0.75 ? 1 : (1 - k) / 0.25;
  }, () => r.air.rendre(ru));
}

// --- Projectile ------------------------------------------------------------------------------------------------------------------
interface Vol { x0: number; y0: number; z0: number; x1: number; y1: number; z1: number; haut: number; duree: number }
/** Fait voler la tête d'une matière avec sa traîne ; `arrive` est appelée au bout. */
function voler(r: Regie, e: ElementSort, v: Vol, echelle: number, retard: number, arrive: () => void): void {
  r.puis(retard, () => {
    const m = MATIERES[e], lourd = e === 'T' || e === 'N', T = { F: 58, E: 38, T: 42, S: 58, C: 60, N: 38 }[e] * echelle, { air, sol } = r;
    const traine = air.ruban().regler(e === 'S' || e === 'F' ? 'coup' : 'trait', LUEUR, e === 'T' ? 0xe0a868 : e === 'S' ? 0xd9fbe8 : m.vif, m.vif, lourd ? 0.6 : 1, 0, 0.75, lourd ? 0 : 0.4, m.clair);
    const halo = air.acteur('halo', LUEUR, T * 2, m.vif), tete = e === 'E' ? air.acteur('goutte', MATIERE, T, 0x9cecff, 0x0f6496) : e === 'C' ? air.acteur('goutte', MATIERE, T * 0.55, 0xffdf6a, 0xc2660e) : e === 'T' ? air.acteur('miette-a', MATIERE, T, 0xd49a60, 0x3c2110) : air.acteur(e === 'F' ? 'fx-flamme' : e === 'S' ? 'fx-croissant' : 'etoile', PEINT, T);
    const coeur = e === 'F' ? air.acteur('halo', LUEUR, T * 0.75, 0xffeaa0, 0.6) : null, ombre = lourd ? sol.acteur('halo', LUEUR, 46 * echelle, 0, 0.55, 0.5) : sol.acteur('halo', LUEUR, 96 * echelle, m.vif, 0, 0.5);
    const semis = (lourd ? 24 : e === 'S' ? 20 : 15) / (r.budget.finesse > 0.9 ? 1 : 1.5), P = { x: 0, y: 0, z: 0 };
    let reste = 0, tour = alea() * 6, X1 = v.x0, Y1 = v.y0 - v.z0, avance = e === 'S' || e === 'E' ? 0 : -PI / 2;
    const place = (u: number): void => { P.x = v.x0 + (v.x1 - v.x0) * u; P.y = v.y0 + (v.y1 - v.y0) * u + (e === 'S' ? Math.sin(u * PI * 2) * 9 : 0); P.z = v.z0 + (v.z1 - v.z0) * u + 4 * v.haut * u * (1 - u); };
    r.acte(0, v.duree, (k, dt) => {
      place(e === 'S' ? k : k * k * 0.35 + k * 0.65);
      const X = P.x, Y = P.y - P.z, a = Math.atan2(Y - Y1, X - X1); X1 = X; Y1 = Y;
      tour += dt * (e === 'S' ? 0.03 : e === 'T' ? 0.012 : 0.017);
      halo.x = tete.x = X; halo.y = tete.y = Y; halo.alpha = lourd ? 0.25 : 0.7; tete.angle = e === 'F' ? a + avance : e === 'E' ? 0 : tour;
      if (coeur) { coeur.x = X + Math.cos(a) * 6; coeur.y = Y + Math.sin(a) * 6; }
      ombre.x = P.x; ombre.y = P.y; ombre.alpha = 0.55;
      traine.pousser(X, Y, 14); traine.tailler((e === 'F' ? 19 : e === 'S' ? 15 : e === 'E' ? 15 : 10) * echelle, 0.06);
      for (reste += dt / semis; reste >= 1; reste--) air.jeter(m.trainee, 1, X, Y, 0, 5, 0.8, echelle, a + PI, 1.4);
    }, () => {
      air.rendre(halo, tete); if (coeur) air.rendre(coeur); sol.rendre(ombre);
      arrive();
      const a0 = traine.alphaA; r.acte(0, 110, k => { traine.alphaA = a0 * (1 - k); if (traine.n > 2) traine.n--; }, () => air.rendre(traine));
    });
  });
}
/** Petit départ : souffle et lueur au bout des mains. */
function depart(r: Regie, m: Matiere, x: number, y: number, a: number): void {
  r.air.poser(HALO, x, y, 0, 0.75, 0, 0, m.vif, -1, 0.9); r.air.poser(FLASH, x, y, 0, 0.42, 0, 0, m.clair, 0x590000);
  r.air.jeter(m.trainee, 5, x, y, 0, 4, 2.2, 1, a, 1.5);
}

// --- Zone ---------------------------------------------------------------------------------------------------------------------------
const COMETE = grain({ forme: 'trait', mode: LUEUR, sombre: 0.45, vie: [130, 130], taille: [62, 62], monte: [-1250, -1250], file: 0.02, sort: 0.05, essentiel: true });
const LAME = grain({ forme: 'fx-pic', vie: [430, 520], taille: [46, 62], pousse: [0.95, 1], surgit: 0.3, sort: 0.3, pied: true, angle: [-0.12, 0.12] });
const COURONNE = grain({ forme: 'fx-eclabousse', vie: [340, 420], taille: [50, 64], pousse: [0.75, 1.12], surgit: 0.4, sort: 0.45, pied: true });
const TOURBILLON = grain({ forme: 'fx-tourbillon', vie: [620, 620], taille: [138, 138], pousse: [0.7, 1.12], surgit: 0.25, entre: 0.1, sort: 0.4, pied: true, frisson: 60, alpha: 0.95, essentiel: true });
const ECLAT_BOIS = grain({ forme: 'fx-impact', vie: [230, 280], taille: [52, 66], pousse: [0.7, 1.1], surgit: 0.4, sort: 0.45, angle: [-0.7, 0.7] });

/** Une matière tombe (ou jaillit) sur une case, dans `t` ms. `d` : densité des petits grains, selon le nombre de cases. */
function frapper(r: Regie, e: ElementSort, x0: number, y0: number, t: number, d: number): void {
  const { air, sol } = r, m = MATIERES[e], n = (k: number): number => (alea() < k * d - Math.floor(k * d) ? 1 : 0) + Math.floor(k * d), x = x0 + entre(-6, 6), y = y0 + entre(-3, 3), g = entre(0.78, 1.16), P = Math.PI * 2;
  sol.poser(HALO_SOL, x0, y0, 0, 0.62, 0, t, m.vif, -1, 0.85);
  if (e === 'F') { air.poser(LANGUE, x, y + 5, 0, 1.1 * g, 0, t); if (d > 0.45) air.poser(LANGUE, x + entre(-17, 17), y - 1, 0, 0.72, 0, t + 60); air.jeter(m.trainee, n(3), x, y, 6, 14, 1, 1, 0, P, t); air.jeter(FUMEE, n(0.8), x, y, 26, 8, 0.8, 0.8, 0, P, t + 120); }
  else if (e === 'E') { air.poser(COURONNE, x, y + 6, 0, g * 1.05, 0, t); sol.poser(ANNEAU, x, y, 0, 0.42, 0, t + 60, m.clair, -1, 0.8); air.jeter(m.eclats, n(4), x, y, 4, 12, 0.75, 0.8, 0, P, t); air.jeter(VAPEUR, n(0.7), x, y, 10, 10, 0.8, 0.75, 0, P, t + 100); }
  else if (e === 'T') { air.poser(LAME, x, y + 6, 0, g * 1.05, 0, t); air.jeter(m.eclats, n(3), x, y, 4, 8, 0.8, 0.75, 0, P, t); sol.jeter(TERRE, n(1.6), x, y, 2, 8, 0.6, 0.8, 0, P, t); }
  else if (e === 'S') { air.jeter(FARINE, n(2.2), x, y, 5, 10, 0.7, 0.9, 0, P, t); air.jeter(m.eclats, n(1.7), x, y, 14, 10, 0.75, 0.9, 0, P, t); }
  else if (e === 'C') { if (d > 0.8 || alea() < d) air.poser(FOUDRE, x, y + 3, 0, 1.1 * g, 0, t); air.poser(FLASH, x, y - 2, 0, 0.5 * g, 0, t + 30, m.vif); air.jeter(m.eclats, n(3.4), x, y, 5, 5, 0.7, 0.85, 0, P, t); }
  else { air.poser(ECLAT_BOIS, x, y - 8, 0, g, 0, t); air.jeter(POUDRE, n(2), x, y, 2, 8, 0.8, 0.8, 0, P, t); air.jeter(m.menu, n(1.4), x, y, 8, 6, 0.8, 1, 0, P, t); }
}
/** Ce qui tombe du ciel juste avant de frapper. */
function pleuvoir(r: Regie, e: ElementSort, x: number, y: number, retard: number): void {
  const m = MATIERES[e];
  if (e === 'F' || e === 'E' || e === 'N') r.air.poser(COMETE, x, y - 4, 166, e === 'N' ? 0.8 : 1, 0, Math.max(0, retard - 130), e === 'F' ? 0xffb04a : m.clair);
}

/** Répartit les coups d'une zone, du centre vers les bords ; au plus `max` cases dessinées, les plus en vue. */
export function parCases(r: Regie, cases: readonly Case[], centre: { x: number; y: number }, max: number, debut: number, etale: number, f: (x: number, y: number, retard: number, d: number) => void): void {
  const pts = cases.map(c => { const p = r.vue.point(c); return { x: p.x, y: p.y, d: Math.hypot(p.x - centre.x, (p.y - centre.y) * 2) }; });
  if (pts.length > max) { const cam = r.vue.camera.centre; for (const p of pts) p.d = p.d * 0.3 + Math.hypot(p.x - cam.x, p.y - cam.y) * (0.5 + alea()); }
  pts.sort((a, b) => a.d - b.d); pts.length = Math.min(max, pts.length);
  const loin = Math.max(1, pts[pts.length - 1]?.d ?? 1), d = borne(9 / pts.length, 0.25, 1.15) * (r.budget.finesse > 0.9 ? 1 : 0.7);
  pts.sort((a, b) => a.y - b.y); // du fond vers l'avant : ce qui est devant recouvre
  for (const p of pts) f(p.x, p.y, debut + etale * p.d / loin, d);
}

// --- Les cinq gestes ------------------------------------------------------------------------------------------------------------------
export function auContact(r: Regie, e: ElementSort, de: Cible, vers: Cible, maitre: boolean): Promise<void> {
  const m = MATIERES[e], x = vers.x, y = vers.y - vers.coeur, a = Math.atan2(y - (de.y - de.coeur), x - de.x), s = Math.cos(a) >= -0.001 ? 1 : -1, g = borne(vers.h / 84, 0.85, 1.7) * (maitre ? 1.2 : 1), R = 66 * g, cx = x - Math.cos(a) * 50 * g, cy = y - Math.sin(a) * 40 * g;
  if (e === 'C') { balayer(r, m, cx, cy, R * 0.94, a - 1.75 * s, a + 1.45 * s, 13 * g, 110, 25, 0.9, m.eclats, 0.6); foudroyer(r, cx - Math.cos(a) * 14, cy - 52 * g, x + Math.cos(a) * 10, y + 26 * g, 10, 190, 60, 13); }
  else if (e === 'S') { balayer(r, m, cx, cy, R, a - 1.9 * s, a + 1.35 * s, 14 * g, 120, 10, 0.86, m.eclats, 0.7); balayer(r, m, cx, cy + 4, R * 0.74, a + 1.7 * s, a - 1.3 * s, 11 * g, 110, 65, 0.8, null, 0.7); }
  else if (e === 'T') { balayer(r, m, cx - 6 * s, cy + 8, R * 1.08, a - 1.95 * s, a + 0.95 * s, 21 * g, 125, 30, 1, m.trainee, 0.92); }
  else balayer(r, m, cx, cy, R, a - 1.85 * s, a + 1.45 * s, (e === 'N' ? 15 : 18) * g, 125, 25, 0.88, m.trainee, e === 'F' ? 0.7 : 0.85);
  return r.attendre(e === 'T' ? 165 : 150);
}

export function auLoin(r: Regie, e: ElementSort, de: Cible, vers: Cible, maitre: boolean): Promise<void> {
  const m = MATIERES[e], zx = vers.pion ? vers.coeur : 6, a = Math.atan2(vers.y - zx - de.y + de.coeur, vers.x - de.x), x0 = de.x + Math.cos(a) * 20, y0 = de.y + Math.sin(a) * 10, l = Math.hypot(vers.x - x0, vers.y - y0), g = maitre ? 1.35 : 1;
  depart(r, m, x0, y0 - de.coeur - 4, a);
  if (e === 'C') {
    // Le sucre se tend, puis part d'un coup
    r.air.jeter(m.menu, 5, x0, y0, de.coeur + 4, 12, 0.6, 1);
    r.air.poser(m.tete, x0, y0, de.coeur + 4, 0.8 * g, 0, 30); r.air.poser(m.tete, x0, y0, de.coeur + 4, 1.1 * g, 0.6, 80);
    const X = vers.x, Y = vers.y - zx, X0 = x0, Y0 = y0 - de.coeur - 4, h = borne(l * 0.07, 9, 22);
    foudroyer(r, X0, Y0, X, Y, 11 * g, 230, 130, h); foudroyer(r, X0, Y0, X, Y, 6 * g, 200, 145, h * 1.5, 0xff9ad0); if (maitre) foudroyer(r, X0, Y0, X, Y, 8, 220, 160, h * 1.8, 0xffa62a);
    for (let i = 1; i < 5; i++) r.air.jeter(m.eclats, 2, X0 + (X - X0) * i / 5, Y0 + (Y - Y0) * i / 5, 0, 8, 0.5, 0.8, 0, PI * 2, 140);
    return r.attendre(165);
  }
  const duree = borne(150 + l * 0.52, 190, 390);
  voler(r, e, { x0, y0, z0: de.coeur + 4, x1: vers.x, y1: vers.y, z1: zx, haut: m.cloche * borne(l / 200, 0.35, 1.5), duree }, g, 50, () => { r.air.jeter(m.trainee, 4, vers.x, vers.y, zx, 6, 2); });
  return r.attendre(duree + 50);
}

export function enZone(r: Regie, e: ElementSort, de: Cible, vers: Cible, cases: readonly Case[], maitre: boolean): Promise<void> {
  const m = MATIERES[e], centre = { x: vers.x, y: vers.y }, impact = 340, etale = borne(cases.length * 14, 0, 150), max = r.budget.finesse > 0.9 ? 21 : r.budget.finesse > 0.5 ? 14 : 9;
  // On voit d'abord où cela tombe : un anneau se referme, le lanceur lève les bras
  const loin = borne(Math.max(...cases.map(c => { const p = r.vue.point(c); return Math.hypot(p.x - centre.x, (p.y - centre.y) * 2); }), 24) + 26, 40, 250), k = loin / 60;
  r.sol.poser(RESSERRE, centre.x, centre.y, 0, k * 1.05, 0, 0, m.vif); r.air.poser(HALO, de.x, de.y, de.coeur + 26, 0.8, 0, 0, m.vif, -1, 0.9); r.air.jeter(m.trainee, 6, de.x, de.y, de.coeur + 20, 8, 1.6, 1, -PI / 2, 2.4);
  parCases(r, cases, centre, max, impact - 60, etale, (x, y, t, d) => { pleuvoir(r, e, x, y, t); frapper(r, e, x, y, t, d); });
  r.puis(impact - 60, () => {
    r.sol.poser(ANNEAU, centre.x, centre.y, 0, k * 0.95, 0, 0, m.clair, -1, 0.9); r.sol.poser(HALO_SOL, centre.x, centre.y, 0, k * 0.85, 0, 0, m.vif, -1, 0.8);
    r.lueurs.allumer(centre.x, centre.y, loin * 1.7, m.vif, 0.9, 520);
    if (e === 'S') { r.air.poser(TOURBILLON, centre.x, centre.y + 8, 0, borne(k * 0.8, 0.8, 1.5)); for (let i = 0; i < 3; i++) balayer(r, m, centre.x, centre.y - 14 - i * 22, 26 * k * (0.7 + i * 0.18), i * 2, i * 2 + 5.4, 9, 260, i * 40, 0.45); }
    if (e === 'N' || e === 'T') r.sol.poser(SOUFFLE, centre.x, centre.y, 0, k * 0.95, 0, 0, e === 'T' ? 0xe9c593 : -1, e === 'T' ? 0x7a5230 : -1);
    if (maitre) r.secouer(3);
  });
  return r.attendre(impact);
}

/** Ce qui s'élève autour d'un allié, selon la matière. */
const essor = (g: Omit<Grain, 'vie'>): GrainPret => grain({ vie: [460, 800], vitesse: [0, 18], monte: [120, 250], air: 1.3, frisson: 40, sort: 0.4, entre: 0.1, ...g });
const COLONNE = grain({ forme: 'bande', mode: LUEUR, sombre: 0.15, vie: [560, 560], taille: [170, 170], pousse: [0.9, 1.05], entre: 0.25, sort: 0.55, angle: [PI / 2, PI / 2], alpha: 0.42 });
const ESSORS: Record<ElementSort, GrainPret> = {
  F: essor({ forme: 'fx-flamme', taille: [15, 26], pousse: [1, 0.4], pied: true, angle: [-0.2, 0.2] }), E: essor({ forme: 'bulle', mode: LUEUR, sombre: 0.35, teinte: [0xb8f0ff], taille: [9, 18], pousse: [0.7, 1.15] }), T: essor({ forme: 'feuille', mode: MATIERE, teinte: [0xbde66e], sombre: 0x2f6420, taille: [11, 18], tourne: [-5, 5], angle: [-PI, PI] }),
  S: essor({ forme: 'plume', mode: MATIERE, teinte: [0xffffff], sombre: 0x7fa593, taille: [16, 27], tourne: [-3, 3], angle: [-PI, PI] }), C: essor({ forme: 'eclat', mode: LUEUR, sombre: 0.4, teinte: [0xffffff, 0xffe060, 0xffa52a], taille: [18, 32], pousse: [0.6, 0.8], surgit: 0.4 }), N: essor({ forme: 'etoile', taille: [11, 17], pousse: [0.8, 0.9], surgit: 0.3, angle: [-0.5, 0.5], tourne: [-2, 2] })
};

export function enSoutien(r: Regie, e: ElementSort, de: Cible, vers: Cible, maitre: boolean): Promise<void> {
  const m = MATIERES[e], teinte = e === 'N' ? 0xffd86b : m.vif, clair = e === 'N' ? 0xfff6d0 : m.clair, g = maitre ? 1.3 : 1, loin = Math.hypot(de.x - vers.x, de.y - vers.y) > 20;
  const retard = loin ? 130 : 0;
  if (loin) {
    // Une pincée lancée à l'allié
    const ru = r.air.ruban().regler('trait', LUEUR, teinte, teinte, 1, 0, 0.7, 0.42, clair), t = r.air.acteur('halo', LUEUR, 30, clair, 0.5);
    r.acte(0, 190, k => { const u = lisse(k), x = de.x + (vers.x - de.x) * u, y = de.y - de.coeur + (vers.y - vers.coeur - de.y + de.coeur) * u - 150 * u * (1 - u); ru.pousser(x, y, 13); ru.tailler(10); t.x = x; t.y = y; if (alea() < 0.6) r.air.jeter(BRILLE, 1, x, y, 0, 6, 0.4, 0.7, 0, PI * 2, 0, 0, clair); }, () => r.air.rendre(ru, t));
  }
  r.sol.poser(RESSERRE, vers.x, vers.y, 0, 0.95 * g, 0, retard, teinte); r.sol.poser(HALO_SOL, vers.x, vers.y, 0, 0.75 * g, 0, retard + 120, teinte);
  for (let i = 0; i < 2; i++) { r.air.poser(MONTE, vers.x, vers.y, 0, g, 0, retard + 90 + i * 130, i ? clair : teinte); vrille(r, vers, teinte, clair, i * PI, 520, retard + 60); }
  r.air.jeter(BRILLE, 8, vers.x, vers.y, 8, 26, 1.1, 1, 0, PI * 2, retard + 60, 260, clair); r.air.jeter(ESSORS[e], 10, vers.x, vers.y, 4, 30, 1, 1, 0, PI * 2, retard + 20, 230); r.air.poser(COLONNE, vers.x, vers.y, 62, borne(vers.h / 84, 0.85, 1.5), 0, retard + 40, teinte);
  return r.attendre(retard + 210);
}

export function enPose(r: Regie, e: ElementSort, de: Cible, vers: Cible): Promise<void> {
  const m = MATIERES[e], l = Math.hypot(vers.x - de.x, vers.y - de.y), duree = borne(210 + l * 0.35, 220, 330);
  depart(r, m, de.x + (vers.x > de.x ? 12 : -12), de.y - de.coeur - 6, Math.atan2(vers.y - de.y, vers.x - de.x));
  r.sol.poser(RESSERRE, vers.x, vers.y, 0, 0.55, 0, 40, m.vif);
  voler(r, e, { x0: de.x, y0: de.y, z0: de.coeur + 8, x1: vers.x, y1: vers.y, z1: 4, haut: 44 + l * 0.12, duree }, 0.62, 30, () => { r.sol.poser(ANNEAU, vers.x, vers.y, 0, 0.5, 0, 0, m.vif); r.sol.poser(HALO_SOL, vers.x, vers.y, 0, 0.5, 0, 0, m.vif); r.sol.jeter(m.poussiere, 4, vers.x, vers.y, 0, 8, 0.7, 0.65); r.air.jeter(m.eclats, 5, vers.x, vers.y, 3, 5, 0.5, 0.7); });
  return r.attendre(duree + 30);
}

/** Un rebond : la matière saute d'une cible à l'autre. */
export function sauter(r: Regie, e: ElementSort, de: Cible, vers: Cible): Promise<void> {
  if (e === 'C') { const y0 = de.y - de.coeur, y1 = vers.y - vers.coeur; foudroyer(r, de.x, y0, vers.x, y1, 9, 220, 0, 14); foudroyer(r, de.x, y0, vers.x, y1, 5, 190, 20, 20, 0xffa8d4); r.air.jeter(MATIERES.C.eclats, 5, de.x, de.y, de.coeur, 6, 0.6, 0.8); return r.attendre(110); }
  const l = Math.hypot(vers.x - de.x, vers.y - de.y), duree = borne(110 + l * 0.35, 130, 220);
  voler(r, e, { x0: de.x, y0: de.y, z0: de.coeur, x1: vers.x, y1: vers.y, z1: vers.coeur, haut: 16 + l * 0.06, duree }, 0.8, 0, () => { r.air.jeter(MATIERES[e].trainee, 3, vers.x, vers.y, vers.coeur, 5, 1.6); });
  return r.attendre(duree);
}

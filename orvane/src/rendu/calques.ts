// Les cases colorées posées sur le sol : déplacement, portée, zone d'effet, dangers, chemin, grille.
import * as Phaser from 'phaser';
import type { Case } from '../types/commun';
import { DEMI_H, DEMI_L, PLAN } from './constantes';

export interface StyleCalque {
  teinte: number;
  /** Opacité du fond et du contour (0 : absent). */
  fond: number; bord: number;
  motif?: 'plein' | 'hachures' | 'points' | 'marque' | 'viseur' | 'ligne';
  /** Bat doucement (dangers annoncés). */
  pulse?: number;
  /** Rang d'affichage : le plus grand passe dessus. */
  rang?: number;
  /** Part de la case couverte par le motif (1 : jusqu'au bord). */
  taille?: number;
}

export const STYLES = {
  pas: { teinte: 0x4ff08c, fond: 0.4, bord: 0.9, rang: 1 },
  pasRisque: { teinte: 0xffa02e, fond: 0.72, bord: 1, motif: 'hachures', rang: 1.2 },
  portee: { teinte: 0x58b4ff, fond: 0.46, bord: 0.95, rang: 1 },
  porteeCachee: { teinte: 0x9db4c8, fond: 0.16, bord: 0, rang: 0.9 },
  zone: { teinte: 0xff7b45, fond: 0.5, bord: 1, rang: 2 },
  zoneAmie: { teinte: 0x7ff0c0, fond: 0.46, bord: 1, rang: 2 },
  departAmi: { teinte: 0x63b3ff, fond: 0.4, bord: 0.95, rang: 1 },
  departEnnemi: { teinte: 0xff6d5c, fond: 0.38, bord: 0.9, rang: 1 },
  danger: { teinte: 0xff4b36, fond: 0.62, bord: 1, motif: 'hachures', pulse: 1, rang: 1.6 },
  sur: { teinte: 0x7ff0a6, fond: 0.5, bord: 1, pulse: 0.8, rang: 1.6 },
  cible: { teinte: 0xffd35c, fond: 0.6, bord: 1, motif: 'hachures', pulse: 1, rang: 1.6 },
  info: { teinte: 0xbfe0ff, fond: 0.42, bord: 0.9, motif: 'points', pulse: 0.6, rang: 1.5 },
  viseur: { teinte: 0xffffff, fond: 0.95, bord: 0, motif: 'viseur', rang: 4 },
  destination: { teinte: 0xffe9b8, fond: 0.95, bord: 0, motif: 'viseur', rang: 3.5 },
  sortie: { teinte: 0xffe2a0, fond: 0.5, bord: 0, motif: 'marque', pulse: 0.8, rang: 0.5 }
} as const satisfies Record<string, StyleCalque>;
export type NomStyle = keyof typeof STYLES;

// --- La texture : des motifs carrés, couchés sur les cases par le maillage ----------------------------------------------
const CLE = 'calques', T = 128, MARGE = 4, L = 1024, H = 256;
const PLACE = { plein: 0, hachures: 1, points: 2, marque: 3, viseur: 4, ligne: 5 } as const;
const uvTuile = (n: number): [number, number, number, number] => { const x = MARGE + n * (T + MARGE * 2); return [x / L, 1 - MARGE / H, (x + T) / L, 1 - (MARGE + T) / H]; };
/** Bande de contour : v = 0 au bord de la région, 1 vers l'intérieur. */
const BANDE = { x: 8, y: 160, w: 64, h: 64 }, uBande = (BANDE.x + BANDE.w / 2) / L, vBande = (f: number): number => 1 - (BANDE.y + f * BANDE.h) / H;
const RUBAN = { x: 96, y: 160, w: 64, h: 32 }, ROND = { x: 192, y: 156, d: 64 };

function creerTexture(scene: Phaser.Scene): void {
  if (scene.textures.exists(CLE)) return;
  const t = scene.textures.createCanvas(CLE, L, H)!, g = t.context;
  const tuile = (n: number, f: () => void) => { g.save(); g.translate(MARGE + n * (T + MARGE * 2), MARGE); g.beginPath(); g.rect(-MARGE + 1, -MARGE + 1, T + MARGE * 2 - 2, T + MARGE * 2 - 2); g.clip(); f(); g.restore(); };
  // Fond doux : un peu plus dense vers les bords, avec un fin liseré pour pouvoir compter les cases
  tuile(PLACE.plein, () => {
    g.fillStyle = 'rgba(255,255,255,.8)'; g.fillRect(-MARGE, -MARGE, T + 2 * MARGE, T + 2 * MARGE);
    const d = g.createRadialGradient(T / 2, T / 2, 8, T / 2, T / 2, T * 0.72); d.addColorStop(0, 'rgba(0,0,0,.3)'); d.addColorStop(1, 'rgba(0,0,0,0)');
    g.globalCompositeOperation = 'destination-out'; g.fillStyle = d; g.fillRect(-MARGE, -MARGE, T + 2 * MARGE, T + 2 * MARGE);
    g.globalCompositeOperation = 'source-over'; g.strokeStyle = 'rgba(255,255,255,.95)'; g.lineWidth = 3; g.strokeRect(1, 1, T - 2, T - 2);
  });
  tuile(PLACE.hachures, () => {
    g.fillStyle = 'rgba(255,255,255,.36)'; g.fillRect(-MARGE, -MARGE, T + 2 * MARGE, T + 2 * MARGE);
    // Raies le long d'un côté de la case : couchées au sol, elles filent en diagonale
    g.fillStyle = 'rgba(255,255,255,.95)';
    for (let i = 0; i < 4; i++) g.fillRect(-MARGE, (i + 0.28) * T / 4, T + 2 * MARGE, T / 9);
    g.strokeStyle = 'rgba(255,255,255,.95)'; g.lineWidth = 3; g.strokeRect(1, 1, T - 2, T - 2);
  });
  tuile(PLACE.points, () => {
    g.fillStyle = 'rgba(255,255,255,.32)'; g.fillRect(-MARGE, -MARGE, T + 2 * MARGE, T + 2 * MARGE);
    g.fillStyle = 'rgba(255,255,255,.95)';
    for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) { g.beginPath(); g.arc((i + 0.5) * T / 4, (j + 0.5) * T / 4, 6.5, 0, 7); g.fill(); }
  });
  // Marque de sortie ou de départ : anneau et cœur
  tuile(PLACE.marque, () => {
    const c = T / 2, d = g.createRadialGradient(c, c, 4, c, c, c);
    d.addColorStop(0, 'rgba(255,255,255,.75)'); d.addColorStop(0.45, 'rgba(255,255,255,.28)'); d.addColorStop(0.62, 'rgba(255,255,255,.85)'); d.addColorStop(0.72, 'rgba(255,255,255,.25)'); d.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = d; g.fillRect(0, 0, T, T);
  });
  // Viseur : quatre équerres
  tuile(PLACE.viseur, () => {
    const e = 6, b = 36, trace = (c: string, l: number) => {
      g.strokeStyle = c; g.lineWidth = l; g.lineCap = 'round'; g.lineJoin = 'round';
      for (const [sx, sy] of [[0, 0], [1, 0], [0, 1], [1, 1]] as const) {
        const x = sx ? T - e : e, y = sy ? T - e : e, dx = sx ? -b : b, dy = sy ? -b : b;
        g.beginPath(); g.moveTo(x + dx, y); g.lineTo(x, y); g.lineTo(x, y + dy); g.stroke();
      }
    };
    trace('rgba(10,20,18,.75)', 13); trace('rgba(255,255,255,1)', 7);
  });
  tuile(PLACE.ligne, () => { g.strokeStyle = 'rgba(20,14,8,.9)'; g.lineWidth = 5; g.strokeRect(0, 0, T, T); g.strokeStyle = 'rgba(255,250,235,.8)'; g.lineWidth = 2.2; g.strokeRect(3.2, 3.2, T - 6.4, T - 6.4); });
  // Contour : fine ligne sombre dehors, ligne vive, halo vers l'intérieur
  const b = g.createLinearGradient(0, BANDE.y, 0, BANDE.y + BANDE.h);
  b.addColorStop(0, 'rgba(8,16,14,.8)'); b.addColorStop(0.1, 'rgba(8,16,14,.7)'); b.addColorStop(0.16, 'rgba(255,255,255,1)'); b.addColorStop(0.34, 'rgba(255,255,255,1)'); b.addColorStop(0.44, 'rgba(255,255,255,.5)'); b.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = b; g.fillRect(BANDE.x - 6, BANDE.y, BANDE.w + 12, BANDE.h);
  // Ruban du chemin, et ses points
  const r = g.createLinearGradient(0, RUBAN.y, 0, RUBAN.y + RUBAN.h);
  r.addColorStop(0, 'rgba(10,18,14,0)'); r.addColorStop(0.14, 'rgba(10,18,14,.7)'); r.addColorStop(0.27, 'rgba(255,255,255,1)'); r.addColorStop(0.73, 'rgba(255,255,255,1)'); r.addColorStop(0.86, 'rgba(10,18,14,.7)'); r.addColorStop(1, 'rgba(10,18,14,0)');
  g.fillStyle = r; g.fillRect(RUBAN.x - 6, RUBAN.y, RUBAN.w + 12, RUBAN.h);
  const cx = ROND.x + ROND.d / 2, cy = ROND.y + ROND.d / 2;
  g.fillStyle = 'rgba(10,18,14,.7)'; g.beginPath(); g.arc(cx, cy, 30, 0, 7); g.fill();
  g.fillStyle = '#fff'; g.beginPath(); g.arc(cx, cy, 24, 0, 7); g.fill();
  t.refresh();
}

// --- Construction ------------------------------------------------------------------------------------------------------
export type PointDeCase = (c: Case) => { x: number; y: number };
interface Calque { fond: Phaser.GameObjects.Mesh2D | null; bord: Phaser.GameObjects.Mesh2D | null; style: StyleCalque; signature: string }

class Tas {
  readonly v: number[] = []; readonly i: number[] = [];
  /** Quadrilatère : haut gauche, haut droite, bas gauche, bas droite (x, y, u, v). */
  quad(a: number[], b: number[], c: number[], d: number[]): void {
    const n = this.v.length / 4;
    this.v.push(...a, ...b, ...c, ...d); this.i.push(n, n + 1, n + 2, 0, n + 1, n + 3, n + 2, 0);
  }
  tri(a: number[], b: number[], c: number[]): void { const n = this.v.length / 4; this.v.push(...a, ...b, ...c); this.i.push(n, n + 1, n + 2, 0); }
}

const cle = (x: number, y: number): number => (y + 64) * 256 + x + 64;
/** Côtés d'une case : voisin, et les deux coins du côté (en coordonnées de case, 0 à 1). */
const COTES: { d: Case; a: Case; b: Case }[] = [
  { d: [0, -1], a: [0, 0], b: [1, 0] }, { d: [1, 0], a: [1, 0], b: [1, 1] }, { d: [0, 1], a: [1, 1], b: [0, 1] }, { d: [-1, 0], a: [0, 1], b: [0, 0] }
];

export class Calques {
  private readonly poses = new Map<string, Calque>();
  private readonly ruban: { o: Phaser.GameObjects.Mesh2D | null; signature: string } = { o: null, signature: '' };
  private visibles = true;

  constructor(private readonly scene: Phaser.Scene, private readonly point: PointDeCase) { creerTexture(scene); }

  /** Pose (ou remplace) un calque ; une liste vide l'enlève. */
  poser(nom: string, cases: readonly Case[], style: NomStyle | StyleCalque): void {
    const s: StyleCalque = typeof style === 'string' ? STYLES[style] : style, signature = cases.length ? `${JSON.stringify(s)}|${cases.join(';')}` : '', deja = this.poses.get(nom);
    if ((deja?.signature ?? '') === signature) return;
    this.effacer(nom);
    if (!cases.length) return;
    const rang = PLAN.calques + (s.rang ?? 1), motif = s.motif ?? 'plein';
    const fond = s.fond > 0 ? this.maille(this.tasFond(cases, motif, s.taille ?? 1), s.teinte, s.fond, rang) : null;
    const bord = s.bord > 0 ? this.maille(this.tasBord(cases), s.teinte, s.bord, rang + 0.05) : null;
    this.poses.set(nom, { fond, bord, style: s, signature });
  }

  private maille(t: Tas, teinte: number, alpha: number, prof: number): Phaser.GameObjects.Mesh2D | null {
    if (!t.i.length) return null;
    const m = new Phaser.GameObjects.Mesh2D(this.scene, 0, 0, CLE, t.v, t.i);
    m.setTint(teinte).setAlpha(alpha).setDepth(prof).setVisible(this.visibles);
    this.scene.add.existing(m);
    return m;
  }

  private coin(p: { x: number; y: number }, a: number, b: number): [number, number] { return [p.x + (a - b) * DEMI_L, p.y + (a + b - 1) * DEMI_H]; }

  private tasFond(cases: readonly Case[], motif: NonNullable<StyleCalque['motif']>, taille: number): Tas {
    const t = new Tas(), [u0, v0, u1, v1] = uvTuile(PLACE[motif]), m = (1 - taille) / 2;
    for (const c of cases) {
      const p = this.point(c);
      t.quad([...this.coin(p, m, m), u0, v0], [...this.coin(p, 1 - m, m), u1, v0], [...this.coin(p, m, 1 - m), u0, v1], [...this.coin(p, 1 - m, 1 - m), u1, v1]);
    }
    return t;
  }

  /** Contour intérieur de la région : bandes biseautées, et petits éventails aux coins rentrants. */
  private tasBord(cases: readonly Case[]): Tas {
    const t = new Tas(), dedans = new Set(cases.map(c => cle(c[0], c[1]))), E = 0.2, dans = (x: number, y: number) => dedans.has(cle(x, y));
    for (const c of cases) {
      const p = this.point(c), ouvert = COTES.map(k => !dans(c[0] + k.d[0], c[1] + k.d[1]));
      COTES.forEach((k, i) => {
        const avant = ouvert[(i + 3) % 4]!, apres = ouvert[(i + 1) % 4]!, rx = -k.d[0] * E, ry = -k.d[1] * E, sx = (k.b[0] - k.a[0]) * E, sy = (k.b[1] - k.a[1]) * E;
        if (ouvert[i]) {
          const a2: Case = [k.a[0] + rx + (avant ? sx : 0), k.a[1] + ry + (avant ? sy : 0)], b2: Case = [k.b[0] + rx - (apres ? sx : 0), k.b[1] + ry - (apres ? sy : 0)];
          t.quad([...this.coin(p, k.a[0], k.a[1]), uBande, vBande(0)], [...this.coin(p, k.b[0], k.b[1]), uBande, vBande(0)], [...this.coin(p, ...a2), uBande, vBande(0.98)], [...this.coin(p, ...b2), uBande, vBande(0.98)]);
        } else if (!apres && !dans(c[0] + k.d[0] + COTES[(i + 1) % 4]!.d[0], c[1] + k.d[1] + COTES[(i + 1) % 4]!.d[1])) {
          // Coin rentrant, au bout b de ce côté
          const o = k.b, e1: Case = [-(k.b[0] - k.a[0]) * E, -(k.b[1] - k.a[1]) * E], e2: Case = [rx, ry], centre = [...this.coin(p, o[0], o[1]), uBande, vBande(0)];
          let av: number[] | null = null;
          for (let q = 0; q <= 3; q++) {
            const w = q / 3 * Math.PI / 2, x = o[0] + e1[0] * Math.cos(w) + e2[0] * Math.sin(w), y = o[1] + e1[1] * Math.cos(w) + e2[1] * Math.sin(w), pt = [...this.coin(p, x, y), uBande, vBande(0.98)];
            if (av) t.tri(centre, av, pt);
            av = pt;
          }
        }
      });
    }
    return t;
  }

  /** Ruban du chemin prévu, de case en case ; null l'efface. */
  chemin(cases: readonly Case[] | null, teinte = 0xffefc8): void {
    const signature = cases && cases.length > 1 ? `${teinte}|${cases.join(';')}` : '';
    if (signature === this.ruban.signature) return;
    this.ruban.o?.destroy(); this.ruban.o = null; this.ruban.signature = signature;
    if (!signature) return;
    const t = new Tas(), pts = cases!.map(c => this.point(c)), l = 4.6, u0 = RUBAN.x / L, u1 = (RUBAN.x + RUBAN.w) / L, v0 = 1 - RUBAN.y / H, v1 = 1 - (RUBAN.y + RUBAN.h) / H;
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1]!, b = pts[i]!, dx = b.x - a.x, dy = b.y - a.y, n = Math.hypot(dx, dy) || 1, nx = -dy / n * l * 0.8, ny = dx / n * l * 0.8, k = i === 1 ? 0.34 : 0, ax = a.x + dx * k, ay = a.y + dy * k;
      t.quad([ax + nx, ay + ny, u0, v0], [b.x + nx, b.y + ny, u1, v0], [ax - nx, ay - ny, u0, v1], [b.x - nx, b.y - ny, u1, v1]);
    }
    const ru0 = ROND.x / L, ru1 = (ROND.x + ROND.d) / L, rv0 = 1 - ROND.y / H, rv1 = 1 - (ROND.y + ROND.d) / H;
    pts.forEach((p, i) => { if (!i) return; const r = i === pts.length - 1 ? 10 : 6.4, q = r * 0.56; t.quad([p.x - r, p.y - q, ru0, rv0], [p.x + r, p.y - q, ru1, rv0], [p.x - r, p.y + q, ru0, rv1], [p.x + r, p.y + q, ru1, rv1]); });
    this.ruban.o = this.maille(t, teinte, 0.95, PLAN.calques + 3);
  }

  /** Quadrillage léger de toutes les cases données (combat). */
  grille(cases: readonly Case[], alpha = 0.34): void { this.poser('grille', cases, { teinte: 0xffffff, fond: alpha, bord: 0, motif: 'ligne', rang: 0.1 }); }

  a(nom: string): boolean { return this.poses.has(nom); }
  effacer(...noms: string[]): void { for (const n of noms) { const c = this.poses.get(n); if (c) { c.fond?.destroy(); c.bord?.destroy(); this.poses.delete(n); } } }
  toutEffacer(garder: readonly string[] = []): void { for (const n of [...this.poses.keys()]) if (!garder.includes(n)) this.effacer(n); this.chemin(null); }
  montrer(oui: boolean): void { this.visibles = oui; for (const c of this.poses.values()) { c.fond?.setVisible(oui); c.bord?.setVisible(oui); } this.ruban.o?.setVisible(oui); }

  maj(t: number): void {
    for (const c of this.poses.values()) {
      if (!c.style.pulse) continue;
      const k = 1 - 0.42 * c.style.pulse * (0.5 + 0.5 * Math.sin(t / 260));
      c.fond?.setAlpha(c.style.fond * k); c.bord?.setAlpha(c.style.bord * (0.4 + 0.6 * k));
    }
  }
  detruire(): void { this.effacer(...this.poses.keys()); this.chemin(null); }
}

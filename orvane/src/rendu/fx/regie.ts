// La régie des effets : l'horloge, les gestes en cours, les deux nuées (au sol et en l'air), et de quoi retrouver qui l'on vise.
import type { VueCarte } from '../carte';
import type { Pion } from '../pion';
import { PLAN } from '../constantes';
import { type Lueurs, lueursDe } from './lueurs';
import { type Budget, Nuee } from './nuee';

/** Un geste qui dure : `image` reçoit son avancée de 0 à 1 à chaque image, `fin` est appelée une fois. */
interface Acte { debut: number; duree: number; image: ((k: number, dt: number) => void) | null; fin: (() => void) | null }
/** Ce que l'on vise : pied au sol, taille, hauteur du cœur. */
export interface Cible { x: number; y: number; h: number; coeur: number; pion: Pion | null }

/** Particules vivantes, au plus : 220 en haute, 120 en normale, 50 en basse ou en animations réduites. */
const PLACES = { haute: 220, normale: 120, basse: 50 } as const, FINESSE = { haute: 1, normale: 0.62, basse: 0.34 } as const;
/** Au-dessus de la lumière du ciel : une flamme reste vive la nuit. Ce qui n'éclaire pas reçoit la teinte du moment. */
const RANG_AIR = PLAN.lumiere + 20, RANG_SOL = PLAN.calques + 13;

/** Animations réduites : le réglage de l'interface, ou celui de l'appareil. */
export const mouvementReduit = (): boolean => document.documentElement.classList.contains('calme') || matchMedia('(prefers-reduced-motion: reduce)').matches;

export class Regie {
  readonly sol: Nuee; readonly air: Nuee; readonly lueurs: Lueurs;
  readonly budget: Budget;
  /** Arrêtée, elle n'avance plus que par `avancer` (pages d'essai). */
  figee = false;
  private t = 0; private finie = false;
  private actes: Acte[] = [];
  private readonly tic = (_t: number, dt: number): void => { if (!this.figee) this.avancer(Math.min(dt, 60) * this.vue.vitesse); };

  constructor(readonly vue: VueCarte, readonly reduit: boolean) {
    const q = reduit ? 'basse' : vue.options.qualite;
    this.budget = { max: PLACES[q], n: 0, finesse: FINESSE[q] };
    this.sol = new Nuee(vue.scene, RANG_SOL, this.budget, 0, 6); this.air = new Nuee(vue.scene, RANG_AIR, this.budget, q === 'basse' ? 6 : 12, 12);
    this.lueurs = lueursDe(vue);
    vue.suite.add(this.tic);
  }

  /** Avance tout d'un pas, en millisecondes d'effet. */
  avancer(dt: number): void {
    this.t += dt;
    for (let i = 0; i < this.actes.length; i++) {
      const a = this.actes[i]!, q = this.t - a.debut;
      if (q < 0) continue;
      const k = a.duree > 0 ? Math.min(1, q / a.duree) : 1;
      a.image?.(k, dt);
      if (k >= 1) { this.actes.splice(i--, 1); a.fin?.(); }
    }
    const [r, v, b] = this.lueurs.ambiance;
    for (const n of [this.sol, this.air]) { n.ambiance[0] = r; n.ambiance[1] = v; n.ambiance[2] = b; n.avancer(dt); }
  }
  acte(retard: number, duree: number, image: Acte['image'], fin: Acte['fin'] = null): void { if (!this.finie) this.actes.push({ debut: this.t + retard, duree, image, fin }); }
  puis(retard: number, f: () => void): void { this.acte(retard, 0, null, f); }
  /** Se tient au bout de `ms` d'effet ; et quoi qu'il arrive (jeu en pause, vue fermée), un combat ne reste jamais suspendu. */
  attendre(ms: number): Promise<void> {
    if (this.finie) return Promise.resolve();
    return new Promise(tenu => { const secours = this.figee ? 0 : setTimeout(tenu, ms * 3 + 1500); this.acte(0, ms, null, () => { clearTimeout(secours); tenu(); }); });
  }

  /** Le personnage qui se tient là, que l'on donne ses pieds, son cœur ou le centre de sa case ; sinon, l'endroit lui-même. */
  cible(p: { x: number; y: number }): Cible {
    let m: Pion | null = null, d = 1e9;
    for (const q of this.vue.pions.values()) {
      const b = q.corps.boite, f = q.pieds, dx = Math.abs(p.x - f.x), l = Math.max(18, b.w * 0.3);
      if (dx > l || p.y < b.y - 12 || p.y > f.y + 14) continue;
      const e = dx + Math.min(Math.abs(p.y - f.y), Math.abs(p.y - (b.y + b.h * 0.55)));
      if (e < d) { d = e; m = q; }
    }
    if (!m) return { x: p.x, y: p.y, h: 84, coeur: 38, pion: null };
    const b = m.corps.boite, f = m.pieds;
    return { x: f.x, y: f.y, h: Math.max(40, b.h), coeur: Math.max(18, f.y - b.y - b.h * 0.52), pion: m };
  }
  secouer(force: number): void { if (!this.reduit) this.vue.camera.secouer(force); }

  /** Oublie ce qui est en cours ; ce que l'on attendait est tenu pour fait. */
  vider(): void { const a = this.actes; this.actes = []; for (const q of a) q.fin?.(); this.actes = []; this.sol.vider(); this.air.vider(); }
  detruire(): void { if (this.finie) return; this.vue.suite.delete(this.tic); this.vider(); this.finie = true; this.sol.detruire(); this.air.detruire(); }
}

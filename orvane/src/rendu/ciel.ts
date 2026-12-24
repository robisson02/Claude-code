// Le ciel : lumière selon l'heure, lampes, ombres de nuages, météo du pays, eau qui bouge.
// Quatre à sept objets dans la liste d'affichage, un appel de dessin chacun ; rien n'est créé pendant le jeu.
import type { TypeMeteo } from '../types/contenu';
import type { Qualite, VueCarte } from './carte';
import { Eau } from './fx/eau';
import { type Moment, ciel, entier, journee, meler, momentVide, rvb } from './fx/heure';
import { chemineesDe, lampesDe } from './fx/lampes';
import { lueursDe } from './fx/lueurs';
import { Lumiere } from './fx/lumiere';
import { type Air, Meteo, type Recette, recetteDe } from './fx/meteo';
import { Remous } from './fx/remous';

export interface OptionsCiel { qualite: Qualite; /** Animations réduites. */ reduit: boolean; /** Un village qu'une Enseigne tient encore : le soleil n'y donne pas tout. */ terne?: boolean }
/** Ce que devient la lumière d'un village tenu : un peu moins vive, un peu plus froide. */
const TERNE = [0.89, 0.92, 0.98] as const;

/** L'heure du monde et le numéro du jour : un combat s'ouvre à l'heure où l'on se promenait. */
let heureMonde = 12, jours = 0;
/** Quand on est entré dans chaque pays : la météo nous y accueille, puis elle va et vient. */
const arrivees = new Map<string, number>();
/** Un tour de météo, son fondu, en heures de jeu (une heure de jeu dure une minute). */
const TOUR = 8, FONDU = 0.35;
/** Secondes entre deux peintures de la lumière : quand les nuages glissent, quand seules les lampes vacillent. */
const CADENCE: Record<Qualite, number> = { haute: 0.05, normale: 0.1, basse: 0.25 };
const doux = (v: number): number => { const k = v < 0 ? 0 : v > 1 ? 1 : v; return k * k * (3 - 2 * k); };

export class Ciel {
  /** Secondes écoulées dans ce ciel. */
  temps = 0;
  private readonly m: Moment = momentVide(); private readonly jour; private readonly sombre: boolean;
  private readonly lueurs; private readonly lumiere: Lumiere; private readonly eau: Eau | null; private readonly remous: Remous | null; private readonly meteo: Meteo;
  private readonly air: Air & { recette: Recette | null }; private readonly frequence: number;
  private attente = 0; private change = true; private fige = false; private detruit = false; private forcee: number | null = null; private readonly vacille: boolean;

  constructor(readonly vue: VueCarte, readonly options: OptionsCiel) {
    const { carte, biome } = vue, { qualite, reduit } = options, type = carte.ambiance.meteo as TypeMeteo | null, lampes = lampesDe(vue);
    this.sombre = carte.sombre; this.jour = journee(carte.ambiance.lumiere ?? biome.lumiere); this.lueurs = lueursDe(vue);
    this.frequence = type ? biome.meteo?.frequence ?? 0.25 : 0; this.vacille = lampes.length > 0 && !reduit;
    this.air = {
      vue, m: this.m, lampes, cheminees: this.sombre ? [] : chemineesDe(vue), lueurs: this.lueurs, recette: type && !this.sombre ? recetteDe(type, carte.zone) : null,
      part: (qualite === 'haute' ? 1 : qualite === 'normale' ? 0.7 : 0.35) * (reduit ? 0.4 : 1), dedans: this.sombre, temps: 0, force: 0
    };
    if (!arrivees.has(carte.zone)) arrivees.set(carte.zone, jours * 24 + heureMonde);
    this.peser(); this.regler();
    this.lumiere = new Lumiere(vue, qualite, this.m, lampes, this.lueurs);
    this.eau = Eau.de(vue); this.remous = Remous.de(vue); this.meteo = new Meteo(this.air, qualite === 'basse');
    this.teindre();
    vue.suite.add(this.maj);
  }

  /** Heure du monde, de 0 à 24 : à appeler une fois par seconde environ. */
  heure(h: number): void {
    if (h < heureMonde - 12) jours++; // minuit est passé
    heureMonde = h; this.peser(); this.regler(); this.meteo.teinter(); this.teindre(); this.change = true;
  }
  /** Force le temps qu'il fait, de 0 à 1 ; null : il redevient libre. */
  temperer(force: number | null): void { this.forcee = force; this.heure(heureMonde); }

  /** Où en est la météo : là quand on arrive dans le pays, puis une part du temps seulement. */
  private peser(): void {
    if (this.forcee !== null) { this.air.force = this.forcee; return; }
    const x = jours * 24 + heureMonde - (arrivees.get(this.vue.carte.zone) ?? 0), k = x - Math.floor(x / TOUR) * TOUR, d = this.frequence * TOUR;
    this.air.force = this.frequence <= 0 ? 0 : this.frequence >= 1 ? 1 : k < d ? (x < TOUR ? 1 : doux(k / FONDU)) * doux((d - k) / FONDU) : 0;
  }
  /** La lumière de l'heure, puis ce qu'en fait le temps. */
  private regler(): void {
    const { m, lueurs: { ambiance }, air } = this, r = air.recette, f = air.force;
    ciel(this.jour, heureMonde, this.sombre, m);
    if (r && f > 0) { if (r.lumiere) for (let i = 0; i < 3; i++) { const k = 1 + (r.lumiere[i]! - 1) * f; m.vif[i]! *= k; m.sombre[i]! *= k; } m.nuages = Math.min(1, m.nuages + (r.nuages ?? 0) * f); m.rais *= 1 - 0.6 * f; }
    if (this.options.terne) { for (let i = 0; i < 3; i++) { m.vif[i]! *= TERNE[i]!; m.sombre[i]! *= TERNE[i]!; } m.nuages = Math.min(1, m.nuages + 0.25); m.rais *= 0.4; }
    for (let i = 0; i < 3; i++) ambiance[i] = Math.min(1, m.vif[i]! * 0.7 + m.sombre[i]! * 0.3);
  }
  /** L'eau renvoie la couleur du ciel. */
  private teindre(): void {
    if (!this.eau) return;
    const p = this.vue.biome.palette, haut = rvb(p.ciel[1] ?? '#ffffff'), l = this.vue.sol.donnees.matieres[4]?.liquide;
    if (l) { this.eau.vif = entier(rvb(l.reflet)); this.eau.sombre = entier(rvb(l.creux)); this.eau.alpha = l.force; return; }
    this.eau.vif = entier(meler(haut, [1, 1, 1], 0.55)); this.eau.sombre = entier(meler(rvb(p.ombre), [0.05, 0.12, 0.18], 0.6));
  }

  private readonly maj = (_t: number, dt: number): void => { if (!this.fige) this.avancer(dt); };
  /** Fait passer `ms` millisecondes. */
  avancer(ms: number): void {
    if (this.detruit) return;
    const s = Math.min(ms, 250) / 1000, { qualite, reduit } = this.options, v = this.lueurs.vives;
    this.temps += s; this.air.temps += reduit ? s * 0.4 : s;
    let eclair = false;
    for (let i = 0; i < v.length; i++) if (v[i]!.age < v[i]!.duree) { v[i]!.age += ms; eclair = true; this.change ||= v[i]!.age >= v[i]!.duree; }
    if (this.eau) this.eau.temps = this.air.temps;
    this.remous?.tourner(this.air.temps);
    this.meteo.maj();
    // La lumière se repeint à son rythme : souvent si quelque chose y bouge, sinon quand l'heure change
    this.attente += s;
    const bouge = eclair || (!reduit && qualite === 'haute') || (this.vacille && this.m.nuit > 0.05) || this.m.nuit > 0.3 || this.lueurs.foyers.size > 0;
    if ((bouge && this.attente >= CADENCE[qualite]) || this.change) { this.attente = 0; this.change = false; this.lumiere.repeindre(this.air.temps); }
  }
  /** Arrête le temps du ciel : seul `avancer` le fait encore passer (pages d'essai). */
  figer(oui: boolean): void { this.fige = oui; }

  detruire(): void {
    if (this.detruit) return;
    this.detruit = true; this.vue.suite.delete(this.maj);
    this.lumiere.detruire(); this.eau?.detruire(); this.remous?.detruire(); this.meteo.detruire();
    this.lueurs.ambiance[0] = this.lueurs.ambiance[1] = this.lueurs.ambiance[2] = 1;
  }
}

// La chasse aux Tresses d'or à l'écran : le décor cherché luit quand on en approche, et au bout de la piste la malle sort de terre. Les règles sont dans src/systeme/chasse.ts.
import type { CarteJouable } from '../types/api';
import type { Case } from '../types/commun';
import { traces } from '../monde/chasse';
import { jeu } from '../noyau/jeu';
import type { DecorVu, VueCarte } from '../rendu/carte';
import { Effets } from '../rendu/effets';
import type { Pion } from '../rendu/pion';
import { systeme } from '../systeme';
import { eclats } from './eclats';

/** À combien de cases le décor cherché se met à luire, et tous les combien de secondes. */
const PRES = 7, RYTHME = 5, SURGIR = 560;
const loin = ([a, b]: Case, [x, y]: Case): number => Math.abs(a - x) + Math.abs(b - y);

export class Piste {
  private attente = 0;
  private effets: Effets | null = null;
  private abordables: { decor: string; cases: Set<string> } | null = null;
  constructor(private readonly vue: VueCarte, private readonly carte: CarteJouable) {}
  detruire(): void { this.effets?.detruire(); this.effets = null; }

  /** Le décor de la piste sous le doigt, s'il se dresse sur cette carte. */
  sous(x: number, y: number): DecorVu | null {
    const id = systeme.decorCherche(jeu.compte, this.carte.id);
    return id ? this.vue.decorSous(x, y, d => d === id) : null;
  }
  /** Le plus proche des décors de ce nom, parmi ceux que l'on peut aller toucher : un exemplaire coincé derrière un mur n'aide personne. */
  proche(decor: string, de: Case): DecorVu | null {
    if (this.abordables?.decor !== decor) this.abordables = { decor, cases: new Set((traces(this.carte, Infinity).get(decor) ?? []).map(t => String(t.case))) };
    const { cases } = this.abordables;
    return this.vue.decors.filter(d => d.pose.id === decor && !d.casse && cases.has(String(d.pose.case))).sort((a, b) => loin(a.pose.case, de) - loin(b.pose.case, de))[0] ?? null;
  }
  /** Chaque seconde : ce que l'on cherche luit quand on est tout près, ou une fois qu'on l'a manqué. */
  seconde(s: number, ici: Case): void {
    if ((this.attente -= s) > 0) return;
    const id = systeme.decorCherche(jeu.compte, this.carte.id), d = id ? this.proche(id, ici) : null;
    if (!d || (loin(d.pose.case, ici) > PRES && !systeme.chasse(jeu.compte)?.indice?.manque)) return;
    this.attente = RYTHME;
    const q = d.pose;
    eclats(this.vue, { x: q.x - q.piedX, y: q.y - q.h, w: q.w, h: q.h });
  }
  /** La malle jaillit du sol, et ses gardes avec elle. */
  async surgir(pions: readonly Pion[]): Promise<void> {
    this.effets ??= new Effets(this.vue);
    this.vue.camera.secouer(5);
    await Promise.all(pions.map(async q => {
      this.effets!.apparition(this.vue.point(q.case));
      await q.emporter(p => ({ z: 54 * Math.sin(Math.PI * Math.min(1, p * 1.15)) * (1 - p * 0.4), taille: Math.min(1, 0.15 + 1.6 * p), alpha: Math.min(1, 4 * p) }), SURGIR);
      q.atterrir();
    }));
  }
}

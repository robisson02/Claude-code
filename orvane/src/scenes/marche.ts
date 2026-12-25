// La marche de carte en carte : un toucher sur la boussole, et la brigade va jusqu'au bout de la route.
import type { Cap } from '../types/api';
import type { Artisan } from '../types/etat';

/** Ce que sert la boussole, sans dire par où : tant que ça ne change pas, et que rien n'est accompli, on marche vers la même chose. */
const but = ({ quete, etat, cible }: Cap, a: Artisan): string => { const q = quete ? a.quetes[quete] : null; return JSON.stringify([etat, quete, quete ? [q?.etape, q?.compteurs] : cible.cartes]); };

export class Marche {
  private vers: string | null = null;
  private readonly vues = new Set<string>();
  /** On part : vrai s'il reste des cartes à traverser après la prochaine. Un décor à reconnaître se cherche à l'œil : là, on s'arrête à chaque carte. */
  partir(cap: Cap, a: Artisan): boolean {
    this.arreter();
    if (!cap.route || cap.cible.decor) return false;
    this.vers = but(cap, a); this.vues.add(a.position.carte);
    return cap.route.cartes > 1;
  }
  /** Sur la carte d'après : vrai si l'on continue. Arrivé, appelé ailleurs ou revenu sur ses pas, on en reste là. */
  continuer(cap: Cap | null, a: Artisan): boolean {
    const ici = a.position.carte;
    if (!this.vers || !cap?.route || but(cap, a) !== this.vers || this.vues.has(ici)) { this.arreter(); return false; }
    this.vues.add(ici);
    return true;
  }
  arreter(): void { this.vers = null; this.vues.clear(); }
}

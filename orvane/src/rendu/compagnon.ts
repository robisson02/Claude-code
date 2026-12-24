// La mascotte : une petite bête qui trotte au pied de son artisan. Elle n'occupe pas de case et ne gêne personne.
import type { Case } from '../types/commun';
import { pointX, pointY, profondeur } from './constantes';
import { type Apparence, Corps } from './creature';
import { placesAuPied } from './montures';
import type { Pion, Terrain } from './pion';

/** Temps qu'elle met à combler l'essentiel de son retard, en ms. */
const RETARD = 130;

export class Compagnon {
  readonly corps: Corps;
  /** Position continue, en cases. */
  cx: number; cy: number;
  private haut: number;
  private file = 0;
  private prochain = 0;
  /** Où elle se tient, par rapport à son artisan ; choisi à chaque case, et quand il se tourne. */
  private ecart: [number, number] = [0, 0];
  private choix = '';

  constructor(private readonly terrain: Terrain, private readonly maitre: Pion, apparence: Apparence, /** Une case où elle peut se tenir. */ private readonly libre: (c: Case) => boolean,
    /** Est-elle cachée par un petit décor, à cet endroit (en cases) ? */ private readonly cachee: (x: number, y: number) => boolean = () => false) {
    this.corps = new Corps(terrain.scene, apparence);
    [this.cx, this.cy] = this.but();
    this.haut = terrain.hauteurCase([Math.round(this.cx), Math.round(this.cy)]);
    this.corps.regarder(maitre.corps.direction === 'SE' || maitre.corps.direction === 'NE' ? 'SE' : 'SO');
    this.prochain = terrain.scene.time.now + 2500 + Math.random() * 6000;
    this.caler();
  }

  /** La place qu'elle vise : au pied de l'artisan, là où l'on peut se tenir, et de préférence là où on la voit. */
  private but(): [number, number] {
    const { cx, cy, regard, monture } = this.maitre, ici: Case = [Math.round(cx), Math.round(cy)], cle = `${ici.join()}${regard}`;
    if (cle !== this.choix) {
      this.choix = cle;
      const h = this.terrain.hauteurCase(ici), bonnes = placesAuPied(regard, monture ? 1.25 : 1).filter(([x, y]) => {   // une monture prend de la place : elle s'écarte un peu
        const c: Case = [Math.round(ici[0] + x), Math.round(ici[1] + y)];
        return (c[0] === ici[0] && c[1] === ici[1]) || (this.libre(c) && Math.abs(this.terrain.hauteurCase(c) - h) < 20);
      });
      this.ecart = bonnes.find(([x, y]) => !this.cachee(ici[0] + x, ici[1] + y)) ?? bonnes[0] ?? [0, 0];
    }
    return [cx + this.ecart[0], cy + this.ecart[1]];
  }
  private caler(): void {
    this.corps.x = pointX(this.cx, this.cy); this.corps.y = pointY(this.cx, this.cy) + 5 - this.haut;
    this.corps.profondeur(profondeur(this.cx, this.cy, 4.4));
  }

  /** On l'appelle, on la caresse : elle saute de joie. */
  sauter(): void { void this.corps.jouer('victoire', { duree: 620 }); this.prochain = this.terrain.scene.time.now + 5000; }
  get boite(): { x: number; y: number; w: number; h: number } { return this.corps.boite; }
  contient(X: number, Y: number, marge = 0): boolean { const b = this.boite; return X > b.x - marge && X < b.x + b.w + marge && Y > b.y - marge && Y < b.y + b.h + marge; }
  transparence(a: number): void { this.corps.transparence(a); }

  maj(t: number, dt: number): void {
    const { corps, maitre } = this, k = 1 - Math.exp(-dt / (RETARD / Math.sqrt(maitre.allure)));
    const la = this.but(), dx = la[0] - this.cx, dy = la[1] - this.cy, n = Math.hypot(dx, dy);
    if (n > 5) [this.cx, this.cy] = la;                                        // l'artisan a changé de place d'un coup
    else if (n > 0.02) { this.cx += dx * k; this.cy += dy * k; }
    const h = this.terrain.hauteurCase([Math.round(this.cx), Math.round(this.cy)]);
    this.haut += (h - this.haut) * (1 - Math.exp(-dt / 70));
    this.file += ((n * k * 1000) / Math.max(1, dt) - this.file) * 0.3;               // sa vitesse, en cases par seconde, lissée
    if (this.file > 0.45) {
      if (corps.enCours !== 'marche') void corps.jouer('marche');
      corps.cadence = Math.min(1.9, 0.9 + this.file * 0.11);
      const e = dx - dy; if (Math.abs(e) > 0.12) corps.regarder(e > 0 ? 'SE' : 'SO');
      this.prochain = t + 3000 + Math.random() * 5000;
    } else {
      if (corps.enCours === 'marche') void corps.jouer('repos');
      if (t > this.prochain) { this.prochain = t + 4500 + Math.random() * 8000; const d = Math.random(); if (d < 0.4) corps.regarder(corps.direction === 'SO' ? 'SE' : 'SO'); else void corps.jouer(d < 0.75 ? 'parade' : 'victoire', { duree: d < 0.75 ? 520 : 480 }); }
    }
    this.caler();
    corps.maj(t);
  }
  detruire(): void { this.corps.detruire(); }
}

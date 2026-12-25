// Le plateau : une seule scène Phaser, une carte à la fois, et celui qui la tient (exploration ou combat).
import * as Phaser from 'phaser';
import type { CarteJouable } from '../types/api';
import { D } from '../donnees';
import { bus } from '../noyau/bus';
import { jeu } from '../noyau/jeu';
import { stockage } from '../noyau/stockage';
import { type Qualite, VueCarte } from '../rendu/carte';
import { Ciel } from '../rendu/ciel';
import { type Ecran, creerEcran } from '../rendu/ecran';
import { Gestes, type SuiteGestes } from '../rendu/gestes';
import { Guirlandes } from '../rendu/guirlandes';
import { changerDePays, oublierImages } from '../rendu/images';
import { entete, zoneLibre } from '../ui';
import { couleursDeFete, type Village, villageDe } from './village';

/** Celui qui tient le plateau : il reçoit les gestes et le temps. */
export interface Tenant {
  readonly gestes: SuiteGestes;
  maj(t: number, dt: number): void;
  /** L'écran a changé de taille, ou l'interface a bougé. */
  recadrer?(): void;
}

const RANGS: readonly Qualite[] = ['basse', 'normale', 'haute'];
const sansGestes: SuiteGestes = {};
const reduites = (): boolean => { const o = jeu.charge ? jeu.compte.options.animationsReduites : 'systeme'; return o === 'systeme' ? matchMedia('(prefers-reduced-motion: reduce)').matches : o; };

class Scene extends Phaser.Scene {
  constructor(private readonly pret: (s: Phaser.Scene) => void, private readonly image: (t: number, dt: number) => void) { super('plateau'); }
  create(): void { this.pret(this); }
  override update(t: number, dt: number): void { this.image(t, dt); }
}

export class Plateau {
  scene!: Phaser.Scene;
  ecran!: Ecran;
  vue: VueCarte | null = null;
  /** La carte demandée, et ce que la partie en a fait : un village tenu par son boss, ou en fête. */
  private source: CarteJouable | null = null;
  village: Village | null = null;
  private guirlandes: Guirlandes | null = null;
  private pays = '';
  ciel: Ciel | null = null;
  gestes!: Gestes;
  private tenant: Tenant | null = null;
  private ouverture = 0;
  private mesure = { somme: 0, n: 0, repos: 0 };

  /** Monte la toile et attend que Phaser soit prêt. */
  async monter(parent: string): Promise<void> {
    await new Promise<void>(fini => {
      const scene = new Scene(s => { this.scene = s; fini(); }, (t, dt) => this.maj(t, dt));
      this.ecran = creerEcran(parent, scene as never, this.qualite);
    });
    this.gestes = new Gestes(this.scene.game.canvas, sansGestes);
    this.cadencer(); bus.sur('compte:change', () => this.cadencer());
    this.scene.scale.on('resize', () => { this.vue?.camera.redimensionner(this.ecran.densite); this.marges(); this.tenant?.recadrer?.(); });
  }

  /** « Économiser la batterie » : une image sur deux. 31 et non 30 : à 30 tout rond, un écran de 60 images par seconde en laisserait parfois passer une de plus. */
  private cadencer(): void {
    const { loop } = this.scene.game, limite = jeu.charge && jeu.compte.options.economie ? 31 : 0;
    if (loop.fpsLimit !== limite) loop.setFPSLimit(limite);
  }

  /** La finesse voulue : celle des réglages, ou celle que ce téléphone tient bien. */
  get qualite(): Qualite {
    const q = jeu.charge ? jeu.compte.options.qualite : 'auto';
    return q !== 'auto' ? q : (stockage.lire('qualite') as Qualite | null) ?? 'haute';
  }
  get reduit(): boolean { return reduites(); }
  /** Ce que le joueur a choisi pour l'image. En « Auto », baisser d'un cran ne compte pas : la carte ne se repeint pas sous ses pas. */
  private get reglages(): string { return `${jeu.charge ? jeu.compte.options.qualite : 'auto'}/${this.reduit}`; }
  private peinte = '';
  /** Les réglages de l'image ont changé depuis que la carte est peinte. */
  get aRepeindre(): boolean { return !!this.vue && this.peinte !== this.reglages; }

  tenir(t: Tenant | null): void { this.tenant = t; this.gestes.oublier(); this.gestes.suite = t?.gestes ?? sansGestes; this.marges(); }
  estTenuPar(t: Tenant): boolean { return this.tenant === t; }
  /** Relit la place que prend l'interface. `boite` : un cadre ouvert par-dessus (une conversation), que la vue doit éviter aussi. */
  marges(boite?: Element | null): void {
    const c = this.vue?.camera; if (!c) return;
    const z = zoneLibre(), b = boite?.getBoundingClientRect();
    if (b && b.width && b.height) { if (b.top > innerHeight * 0.25) z.bas = Math.max(z.bas, innerHeight - b.top); else if (b.left > innerWidth * 0.25) z.droite = Math.max(z.droite, innerWidth - b.left); }
    c.survol = z.haut ? 0 : Math.min(120, innerHeight * 0.16);
    c.reglerMarges(z);
  }

  /** Ouvre une carte à la place de la précédente. Null si une autre ouverture est passée devant. */
  async ouvrir(carte: CarteJouable): Promise<VueCarte | null> {
    const n = ++this.ouverture, village = villageDe(carte);
    // La même carte, déjà peinte : on la vide et on la garde (d'un combat à l'exploration, et retour)
    if (this.vue && !this.vue.detruite && this.source === carte && this.village?.cle === village.cle && this.vue.options.qualite === this.qualite && !this.aRepeindre) { this.vue.vider(); this.marges(); return this.vue; }
    this.fermer();
    if (carte.zone !== this.pays) { this.pays = carte.zone; changerDePays(); }
    this.ecran.regler(this.qualite);
    const v = await VueCarte.ouvrir(this.scene, village.carte, D.zone(carte.zone).biome, { qualite: this.qualite, densite: this.ecran.densite });
    if (n !== this.ouverture) { v.detruire(); return null; }
    oublierImages(this.scene);
    this.vue = v; this.source = carte; this.village = village; this.peinte = this.reglages; v.entete = entete;
    this.ciel = new Ciel(v, { qualite: this.qualite, reduit: this.reduit, terne: village.tenu });
    if (village.fete) this.guirlandes = new Guirlandes(v, village.maisons, couleursDeFete(carte.zone), carte.depart, this.reduit);
    this.marges();
    this.mesure = { somme: 0, n: 0, repos: 40 };
    return v;
  }
  fermer(): void { this.guirlandes?.detruire(); this.guirlandes = null; this.ciel?.detruire(); this.ciel = null; this.vue?.detruire(); this.vue = this.source = this.village = null; }

  /** Voile entre deux cartes. */
  voiler(ms = 150): Promise<void> { return this.fondu('fadeOut', ms); }
  devoiler(ms = 260): Promise<void> { return this.fondu('fadeIn', ms); }
  private fondu(sens: 'fadeOut' | 'fadeIn', ms: number): Promise<void> {
    const c = this.scene.cameras.main;
    c.resetFX();
    return new Promise(f => { let fait = false; const fin = () => { if (!fait) { fait = true; f(); } }; c[sens](ms, 22, 16, 12, (_: unknown, k: number) => { if (k >= 1) fin(); }); setTimeout(fin, ms + 400); });
  }

  private maj(t: number, dt: number): void {
    this.vue?.maj(t, dt);
    this.tenant?.maj(t, dt);
    this.jauger();
  }
  /** Qualité automatique : trois secondes trop lentes de suite, et l'on passe au cran du dessous. */
  private jauger(): void {
    if (!this.vue || !jeu.charge || jeu.compte.options.qualite !== 'auto' || document.hidden) return;
    const m = this.mesure, d = this.scene.game.loop.rawDelta;
    if (m.repos > 0) { m.repos--; return; }
    if (d > 400) return;
    m.somme += d; m.n++;
    if (m.somme < 3000) return;
    const moyenne = m.somme / m.n, rang = RANGS.indexOf(this.qualite);
    this.mesure = { somme: 0, n: 0, repos: 30 };
    if (moyenne > (this.scene.game.loop.hasFpsLimit ? 45 : 30) && rang > 0) { stockage.ecrire('qualite', RANGS[rang - 1]!); this.ecran.regler(RANGS[rang - 1]!); this.vue.camera.redimensionner(this.ecran.densite); }
  }
}

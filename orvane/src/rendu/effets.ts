// Les effets de combat : ce qui part du lanceur, ce qui arrive sur la cible. Six matières de cuisine, cinq gestes, et les signes des états.
// Tout se dessine en deux appels (au sol, en l'air) avec une réserve fixe de particules ; le détail est dans fx/.
import type { ObjetAuSol } from '../combat/types';
import type { Case, ElementSort } from '../types/commun';
import type { EtatId } from '../types/contenu';
import type { VueCarte } from './carte';
import { jouerBoss } from './fx/boss';
import { apparaitre, cloche, coup, deposer, ecraser, marquerEtat, soigner, tomber } from './fx/coups';
import { auContact, auLoin, enPose, enSoutien, enZone, sauter } from './fx/gestes';
import { Regie } from './fx/regie';

export interface Point { x: number; y: number }
/** Un sort qui part. */
export interface Geste {
  de: Point; vers: Point; element: ElementSort;
  /** corps : au contact ; distance : projectile ; zone : tombe sur les cases ; soutien : sur soi ou un allié ; pose : dépose quelque chose au sol. */
  genre: 'corps' | 'distance' | 'zone' | 'soutien' | 'pose';
  maitre: boolean; cases: readonly Case[]; sortId: string;
}

export const TEINTE_ELEMENT: Record<ElementSort, number> = { F: 0xff8a3c, E: 0x5cc6ff, T: 0xc98f4e, S: 0xb7f0c6, C: 0xffe25a, N: 0xf4ead6 };

/** Le réglage de l'interface, ou celui de l'appareil. */
const mouvementReduit = (): boolean => document.documentElement.classList.contains('calme') || matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Partout, un point peut être les pieds du personnage, son cœur ou le centre de sa case : l'effet retrouve celui qui s'y tient et se met à sa taille. */
export class Effets {
  private readonly regie: Regie;
  constructor(readonly vue: VueCarte, options: { reduit?: boolean } = {}) { this.regie = new Regie(vue, options.reduit ?? mouvementReduit()); }

  /** Le sort part ; la promesse se tient à l'instant de l'impact. */
  lancer(g: Geste): Promise<void> {
    const r = this.regie, de = r.cible(g.de), vers = r.cible(g.vers), e = g.element;
    switch (g.genre) {
      case 'corps': return auContact(r, e, de, vers, g.maitre);
      case 'distance': return auLoin(r, e, de, vers, g.maitre);
      case 'zone': return enZone(r, e, de, vers, g.cases.length ? g.cases : [], g.maitre);
      case 'soutien': return enSoutien(r, e, de, vers, g.maitre);
      case 'pose': return enPose(r, e, de, vers);
    }
  }
  /** Coup reçu ; `force` : part des Victuailles perdues, 0 à 1. */
  impact(ou: Point, element: ElementSort, force: number, maitre = false): void { coup(this.regie, element, this.regie.cible(ou), force, maitre); }
  soin(ou: Point, force: number): void { soigner(this.regie, this.regie.cible(ou), force); }
  bouclier(ou: Point): void { cloche(this.regie, this.regie.cible(ou)); }
  etat(ou: Point, etat: EtatId): void { marquerEtat(this.regie, this.regie.cible(ou), etat); }
  poser(cases: readonly Case[], element: ElementSort, quoi: ObjetAuSol['quoi']): void { deposer(this.regie, cases, element, quoi); }
  ecrasement(ou: Point): void { ecraser(this.regie, this.regie.cible(ou)); }
  chute(ou: Point, grand: boolean): void { tomber(this.regie, this.regie.cible(ou), grand); }
  apparition(ou: Point): void { apparaitre(this.regie, this.regie.cible(ou)); }
  /** Un rebond saute d'une cible à l'autre ; se tient à l'arrivée. */
  rebond(de: Point, vers: Point, element: ElementSort): Promise<void> { return sauter(this.regie, element, this.regie.cible(de), this.regie.cible(vers)); }
  /** Effet nommé par un module de boss (« hurlement », « vague »…) ; se tient quand il est fini. */
  boss(effet: string, de: Point | null, vers: readonly Case[]): Promise<void> { const r = this.regie; return r.attendre(jouerBoss(r, effet, de && r.cible(de), vers)); }

  /** Efface tout ce qui vole encore ; ce que l'on attendait est tenu pour fait. */
  vider(): void { this.regie.vider(); }
  /** Pour les pages d'essai : arrête le temps des effets, puis l'avance à la main. */
  figer(oui: boolean): void { this.regie.figee = oui; }
  avancer(ms: number): void { this.regie.avancer(ms); }
  get vivantes(): number { return this.regie.budget.n; }
  detruire(): void { this.regie.detruire(); }
}

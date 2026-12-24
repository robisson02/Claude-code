// Peint le sol d'une carte dans une ou plusieurs grandes textures, une fois pour toutes.
import * as Phaser from 'phaser';
import type { CarteJouable } from '../../types/api';
import { PLAN } from '../constantes';
import { chargerSols } from '../images';
import { type DonneesSol, creerBruitSol, preparerSol } from './donnees-sol';
import type { Matiere } from './matieres';
import { matiere } from './matieres';
import { COTE_DONNEES, PEINTRE } from './nuanceur';

export interface OptionsSol {
  /** Pixels de texture par unité monde (1,2 à 2,4). */
  finesse: number;
  /** Matière des flancs et falaises. */
  flancs: string;
  teinte?: [number, number, number];
  /** Dessiné par-dessus la peinture, avant de la figer (ombres des décors…), en unités monde. */
  dessus?: () => Phaser.GameObjects.GameObject[];
}
/** Largeur de sol peinte autour du terrain, en unités monde : au-delà, tout est fondu. */
export const MARGE_SOL = 150;
let serie = 0;

export class SolPeint {
  readonly images: Phaser.GameObjects.Image[] = [];
  readonly donnees: DonneesSol;
  readonly cadre: { x: number; y: number; w: number; h: number };
  private readonly cles: string[] = [];
  private readonly n = ++serie;
  private detruit = false;

  private constructor(private readonly scene: Phaser.Scene, carte: CarteJouable, private readonly o: OptionsSol) {
    this.donnees = preparerSol(carte);
    const b = carte.boite;
    this.cadre = { x: b.x - MARGE_SOL + 32, y: b.y - MARGE_SOL + 16, w: b.w + MARGE_SOL * 2 - 64, h: b.h + MARGE_SOL * 2 - 32 };
    scene.renderer.on(Phaser.Renderer.Events.RESTORE_WEBGL, this.repeindre, this);
  }

  static async peindre(scene: Phaser.Scene, carte: CarteJouable, o: OptionsSol): Promise<SolPeint> {
    const s = new SolPeint(scene, carte, o);
    await chargerSols(scene, [...s.donnees.matieres, matiere(o.flancs)].map(m => m.texture));
    if (!s.detruit) s.repeindre();
    return s;
  }

  private donneesTexture(nom: string, d: Uint8Array, cote: number): string {
    const cle = `sol:${this.n}:${nom}`, t = this.scene.textures;
    if (t.exists(cle)) t.remove(cle);
    t.addUint8Array(cle, d, cote, cote)?.setFilter(Phaser.Textures.FilterMode.LINEAR);
    this.cles.push(cle);
    return cle;
  }

  /** (Re)peint tout : au départ, et quand le téléphone a perdu ses textures. */
  repeindre(): void {
    const { scene, donnees: d, cadre: c } = this, t = scene.textures;
    for (const i of this.images) i.destroy();
    this.images.length = 0;
    this.oublierTextures();
    if (!t.exists('sol:bruit')) t.addUint8Array('sol:bruit', creerBruitSol(), 256, 256)?.setFilter(Phaser.Textures.FilterMode.LINEAR);
    const flancs = matiere(this.o.flancs), tex = (m: Matiere) => (t.exists(`sol:${m.texture}`) ? `sol:${m.texture}` : '__WHITE');
    const textures = [...d.matieres.map(tex), tex(flancs), this.donneesTexture('a', d.poidsA, COTE_DONNEES), this.donneesTexture('b', d.poidsB, COTE_DONNEES), this.donneesTexture('cases', d.cases, COTE_DONNEES), 'sol:bruit'];
    const reglages: Record<string, number | number[]> = {
      uM0: 0, uM1: 1, uM2: 2, uM3: 3, uM4: 4, uM5: 5, uFlanc: 6, uPoidsA: 7, uPoidsB: 8, uCases: 9, uBruit: 10,
      uPF: param(flancs), uTF: flancs.teinte, uTeinte: this.o.teinte ?? [1, 1, 1], uBornes: d.bornes, uHaut: d.haut, uBas: d.bas, uPalier: 14,
      uEauDouce: d.eauDouce ? 1 : 0, uRugueux: 0.3, uDedans: 0.4, uFranc: d.franc ? 1 : 0, uPilotis: d.pilotis ? 1 : 0, uMer: d.mer ? 1 : 0
    };
    d.matieres.forEach((m, i) => { reglages[`uP${i}`] = param(m); reglages[`uT${i}`] = m.teinte; });
    const f = this.o.finesse, nx = Math.ceil(c.w * f / 2048), ny = Math.ceil(c.h * f / 2048), w = c.w / nx, h = c.h / ny, pw = Math.ceil(w * f), ph = Math.ceil(h * f);
    const dessus = this.o.dessus?.() ?? [];
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const cle = `sol:${this.n}:${i}-${j}`, dyn = t.addDynamicTexture(cle, pw, ph, false);
      if (!dyn) continue;
      this.cles.push(cle);
      const ox = c.x + i * w, oy = c.y + j * h;
      const nu = new Phaser.GameObjects.Shader(scene, { name: 'PeintreSol', fragmentSource: PEINTRE, initialUniforms: { ...reglages, uOrigine: [ox, oy], uTaille: [w, h] } } as never, ox, oy, w, h, textures);
      nu.setOrigin(0, 0);
      for (const [n, v] of Object.entries({ ...reglages, uOrigine: [ox, oy], uTaille: [w, h] })) nu.setUniform(n, v);
      dyn.camera.setOrigin(0, 0).setZoom(pw / w, ph / h).setScroll(ox, oy);
      dyn.clear().draw(nu);
      for (const o of dessus) dyn.draw(o);
      dyn.render();
      nu.destroy();
      this.images.push(scene.add.image(ox, oy, cle).setOrigin(0).setScale(w / pw, h / ph).setDepth(PLAN.sol));
    }
    for (const o of dessus) o.destroy();
  }

  private oublierTextures(): void {
    for (const k of this.cles) if (this.scene.textures.exists(k)) this.scene.textures.remove(k);
    this.cles.length = 0;
  }
  detruire(): void {
    this.detruit = true;
    this.scene.renderer.off(Phaser.Renderer.Events.RESTORE_WEBGL, this.repeindre, this);
    for (const i of this.images) i.destroy();
    this.oublierTextures();
  }
}

const param = (m: Matiere): number[] => [1 / m.periode, m.aligne ? -1 : m.droite ? 0 : 1, m.bord, m.grain];

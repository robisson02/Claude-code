// Le dessin des effets : images peintes, lueurs et rubans partent ensemble, dans l'ordre voulu, en un seul appel de dessin.
// La fusion reste toujours normale : une lueur s'ajoute à l'image parce que le nuanceur sort son opacité à zéro (LUEUR).
import * as Phaser from 'phaser';
import { CADRES, FORMES, creerFormes } from './formes';

export type Contexte = Phaser.Renderer.WebGL.DrawingContext;
export type Rendu = Phaser.Renderer.WebGL.WebGLRenderer;
export type TextureGL = Phaser.Renderer.WebGL.Wrappers.WebGLTextureWrapper;

/**
 * PEINT : l'image, teintée. LUEUR : de la lumière en plus (`sombre` = part d'opacité gardée, 0 à 255). MATIERE : du gris vers une couleur, de `sombre` à `teinte`.
 * ARDENT : une image peinte dont la lumière s'ajoute, sans les franges pâles de son détourage.
 */
export const PEINT = 0, LUEUR = 9, MATIERE = 10, ARDENT = 11;
export type Mode = typeof PEINT | typeof LUEUR | typeof MATIERE | typeof ARDENT;
export const eclaire = (m: Mode): boolean => m === LUEUR || m === ARDENT;

const NOM = 'LotOrvane', PAR_LOT = 512;
const TEINTE = `vec4 applyTint(vec4 texture)
{
    if (texture.a <= 0.0) return vec4(0.0);
    float mode = floor(outTintEffect.a + 0.5), a = texture.a * outTint.a;
    vec3 c = texture.rgb / texture.a;
    if (mode == 11.0) { a *= smoothstep(0.12, 0.5, texture.a); mode = 9.0; }
    if (mode == 9.0) return vec4(c * outTint.bgr * a, a * outTintEffect.r);
    if (mode == 10.0)
    {
        float l = dot(c, vec3(0.299, 0.587, 0.114));
        return vec4(mix(mix(outTintEffect.bgr, outTint.bgr, smoothstep(0.12, 0.8, l)), vec3(1.0), smoothstep(0.82, 1.0, l) * 0.55) * a, a);
    }
    return vec4(c * outTint.bgr * a, a);
}`;

/** Le lot de Phaser, avec nos trois fusions, et deux textures à la fois même sur téléphone (Phaser s'y limite à une). */
class Lot extends Phaser.Renderer.WebGL.RenderNodes.BatchHandlerQuad {
  constructor(m: Phaser.Renderer.WebGL.RenderNodes.RenderNodeManager) {
    super(m, { name: NOM, instancesPerBatch: PAR_LOT } as Phaser.Types.Renderer.WebGL.RenderNodes.BatchHandlerConfig);
    this.programManager.replaceAddition('Tint', { name: 'TeinteOrvane', additions: { fragmentHeader: TEINTE, fragmentProcess: 'fragColor = applyTint(fragColor);' }, tags: ['TINT'], disable: false } as Phaser.Types.Renderer.WebGL.ShaderAdditionConfig);
  }
  override updateTextureCount(): void { super.updateTextureCount(Math.min(2, this.manager.renderer.maxTextures)); }
}
function lotDe(r: Rendu): Lot {
  const n = r.renderNodes;
  if (!n.hasNode(NOM)) n.addNodeConstructor(NOM, Lot as never);
  return n.getNode(NOM) as unknown as Lot;
}

const OPTIONS = { multiTexturing: true, lighting: null, smoothPixelArt: null } as unknown as Phaser.Types.Renderer.WebGL.RenderNodes.BatchHandlerQuadRenderOptions;
const emballer = (rgb: number, a: number): number => (((a >= 1 ? 255 : a <= 0 ? 0 : (a * 255) | 0) << 24) | rgb) >>> 0;

/** Le crayon : il pose des quadrilatères en unités du monde. Un seul pour tout le jeu, valable pendant qu'une feuille se dessine. */
class Crayon {
  private lot!: Lot; private ctx!: Contexte; private readonly tex: TextureGL[] = [];
  private a = 1; private b = 0; private c = 0; private d = 1; private e = 0; private f = 0;
  /** Ce que montre la caméra, en unités du monde. */
  x0 = 0; y0 = 0; x1 = 0; y1 = 0;

  ouvrir(r: Rendu, ctx: Contexte, formes: TextureGL, atlas: TextureGL): this {
    const cam = ctx.camera!, m = (cam.getViewMatrix(!ctx.useCanvas) as Phaser.GameObjects.Components.TransformMatrix).matrix, v = cam.worldView;
    this.lot = lotDe(r); this.ctx = ctx; this.tex[0] = formes; this.tex[1] = atlas;
    this.a = m[0]!; this.b = m[1]!; this.c = m[2]!; this.d = m[3]!; this.e = m[4]!; this.f = m[5]!;
    this.x0 = v.x; this.y0 = v.y; this.x1 = v.x + v.width; this.y1 = v.y + v.height;
    return this;
  }
  /**
   * Une image centrée en (x, y), de demi-taille l × h, tournée de l'angle (cos, sin), puis aplatie. `ax`, `ay` : décalage du centre, en parts de demi-taille
   * (ay = −1 : l'image est posée sur son bas).
   */
  image(n: number, mode: Mode, x: number, y: number, l: number, h: number, cos: number, sin: number, aplat: number, teinte: number, alpha: number, sombre: number, ax = 0, ay = 0): void {
    const r = l + h; // une borne large suffit pour écarter ce qu'on ne voit pas
    if (alpha <= 0.004 || x + r * 2 < this.x0 || x - r * 2 > this.x1 || y + r * 2 < this.y0 || y - r * 2 > this.y1) return;
    const q = CADRES[n]!, gx = l * (ax - 1), dx = l * (ax + 1), hy = h * (ay - 1), by = h * (ay + 1);
    const X0 = x + gx * cos - hy * sin, Y0 = y + (gx * sin + hy * cos) * aplat, X1 = x + gx * cos - by * sin, Y1 = y + (gx * sin + by * cos) * aplat;
    const X2 = x + dx * cos - hy * sin, Y2 = y + (dx * sin + hy * cos) * aplat, X3 = x + dx * cos - by * sin, Y3 = y + (dx * sin + by * cos) * aplat;
    const t = emballer(teinte, alpha), { a, b, c, d, e, f } = this;
    this.lot.batchWithUV(this.ctx, this.tex[q.tex]!, a * X0 + c * Y0 + e, b * X0 + d * Y0 + f, a * X1 + c * Y1 + e, b * X1 + d * Y1 + f, a * X2 + c * Y2 + e, b * X2 + d * Y2 + f, a * X3 + c * Y3 + e, b * X3 + d * Y3 + f,
      q.u0, q.v0, q.u0, q.v1, q.u1, q.v0, q.u1, q.v1, mode, t, t, t, t, OPTIONS, sombre, sombre, sombre, sombre);
  }
  /** Un quadrilatère libre (rubans, nappes) : coins en haut à gauche, en bas à gauche, en haut à droite, en bas à droite ; `u` de 0 à 1 dans la forme. */
  quad(n: number, mode: Mode, x0: number, y0: number, x1: number, y1: number, x2: number, y2: number, x3: number, y3: number, u0: number, u1: number, teinteA: number, alphaA: number, teinteB: number, alphaB: number, sombre: number): void {
    const q = CADRES[n]!, U0 = q.u0 + (q.u1 - q.u0) * u0, U1 = q.u0 + (q.u1 - q.u0) * u1, g = emballer(teinteA, alphaA), h = emballer(teinteB, alphaB), { a, b, c, d, e, f } = this;
    this.lot.batchWithUV(this.ctx, this.tex[q.tex]!, a * x0 + c * y0 + e, b * x0 + d * y0 + f, a * x1 + c * y1 + e, b * x1 + d * y1 + f, a * x2 + c * y2 + e, b * x2 + d * y2 + f, a * x3 + c * y3 + e, b * x3 + d * y3 + f,
      U0, q.v0, U0, q.v1, U1, q.v0, U1, q.v1, mode, g, g, h, h, OPTIONS, sombre, sombre, sombre, sombre);
  }
}
const crayon = new Crayon();
export type { Crayon };

/** Étend sur toute la vue une texture qui représente le cadre (x, y, w, h) du monde ; au-delà du cadre, son bord se prolonge. */
export function etendre(r: Rendu, ctx: Contexte, tex: TextureGL, x: number, y: number, w: number, h: number): void {
  const cam = ctx.camera!, m = (cam.getViewMatrix(!ctx.useCanvas) as Phaser.GameObjects.Components.TransformMatrix).matrix, v = cam.worldView, x0 = v.x - 40, y0 = v.y - 40, x1 = v.x + v.width + 40, y1 = v.y + v.height + 40;
  const X = (X: number, Y: number) => m[0]! * X + m[2]! * Y + m[4]!, Y = (X: number, Y: number) => m[1]! * X + m[3]! * Y + m[5]!, u0 = (x0 - x) / w, u1 = (x1 - x) / w, v0 = 1 - (y0 - y) / h, v1 = 1 - (y1 - y) / h, t = 0xffffffff;
  lotDe(r).batchWithUV(ctx, tex, X(x0, y0), Y(x0, y0), X(x0, y1), Y(x0, y1), X(x1, y0), Y(x1, y0), X(x1, y1), Y(x1, y1), u0, v0, u0, v1, u1, v0, u1, v1, PEINT, t, t, t, t, OPTIONS, 0, 0, 0, 0);
}

/** Un seul objet dans la liste d'affichage, qui se dessine lui-même. Caché quand il n'a rien à montrer : il ne coûte alors rien. */
export abstract class Porteur {
  protected readonly porteur: Phaser.GameObjects.Image;
  /** `horsListe` : il ne se montre pas à l'écran, on le dessine à la main dans une texture. */
  constructor(readonly scene: Phaser.Scene, profondeur: number, horsListe = false) {
    creerFormes(scene);
    this.porteur = horsListe ? new Phaser.GameObjects.Image(scene, 0, 0, FORMES, 'halo') : scene.add.image(0, 0, FORMES, 'halo').setDepth(profondeur).setVisible(false);
    this.porteur.addRenderStep((r, _o, ctx) => { const c = ctx as Contexte; if (c.camera) this.dessiner(r as Rendu, c); }, 0);
  }
  protected abstract dessiner(r: Rendu, ctx: Contexte): void;
  /** L'objet de Phaser, pour le dessiner à la main dans une texture. */
  get affiche(): Phaser.GameObjects.Image { return this.porteur; }
  montrer(oui: boolean): void { if (this.porteur.visible !== oui) this.porteur.setVisible(oui); }
  detruire(): void { this.porteur.destroy(); }
}

/** Une feuille, qui se remplit au crayon : formes calculées et images peintes d'un atlas. */
export abstract class Feuille extends Porteur {
  private readonly formes: Phaser.Textures.Texture; private readonly peintes: Phaser.Textures.Texture;
  constructor(scene: Phaser.Scene, profondeur: number, horsListe = false, atlas = 'atlas:effets') {
    super(scene, profondeur, horsListe);
    this.formes = scene.textures.get(FORMES); this.peintes = scene.textures.get(scene.textures.exists(atlas) ? atlas : FORMES);
  }
  protected abstract tracer(c: Crayon): void;
  protected dessiner(r: Rendu, ctx: Contexte): void { this.tracer(crayon.ouvrir(r, ctx, this.formes.source[0]!.glTexture!, this.peintes.source[0]!.glTexture!)); }
}

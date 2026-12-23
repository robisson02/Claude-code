// Les textes du plateau : une police dessinée une seule fois (blanche, cernée de sombre), que le jeu teinte à la volée.
import * as Phaser from 'phaser';

const SIGNES = ' 0123456789+-−×/%.,:;!?…’\'"()«»&ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyzÀÂÄÇÉÈÊËÎÏÔÖÙÛÜŒàâäçéèêëîïôöùûüœ\u00a0\u202f';
/** Police du plateau : gros chiffres et étiquettes. */
export const POLICE = 'plateau';
const CORPS = 46, CERNE = 9, HAUT = 66;

/** Fabrique la police ; à appeler après le chargement des polices de la page. */
export async function creerPolice(scene: Phaser.Scene): Promise<void> {
  if (scene.cache.bitmapFont.exists(POLICE)) return;
  const famille = `800 ${CORPS}px "Bricolage", "Atkinson", system-ui, sans-serif`;
  try { await document.fonts.load(famille, 'Éa0'); } catch { /* police de secours */ }
  if (scene.cache.bitmapFont.exists(POLICE)) return;
  const L = 1024, essai = document.createElement('canvas').getContext('2d')!;
  essai.font = famille;
  const places: { s: string; x: number; y: number; w: number; avance: number }[] = [];
  let x = 0, y = 0;
  for (const s of new Set(SIGNES)) {
    const avance = essai.measureText(s === '\u202f' ? '\u00a0' : s).width * (s === '\u202f' ? 0.6 : 1), w = Math.ceil(avance) + CERNE * 2;
    if (x + w > L) { x = 0; y += HAUT + 2; }
    places.push({ s, x, y, w, avance }); x += w + 2;
  }
  const H = 2 ** Math.ceil(Math.log2(y + HAUT)), t = scene.textures.createCanvas(POLICE, L, H)!, g = t.context;
  g.font = famille; g.textBaseline = 'alphabetic'; g.lineJoin = 'round';
  for (const p of places) {
    const bx = p.x + CERNE, by = p.y + 49;
    g.strokeStyle = 'rgba(14,10,8,.92)'; g.lineWidth = CERNE; g.strokeText(p.s, bx, by);
    const d = g.createLinearGradient(0, p.y + 12, 0, by); d.addColorStop(0, '#ffffff'); d.addColorStop(0.55, '#ffffff'); d.addColorStop(1, '#dcd6cc');
    g.fillStyle = d; g.fillText(p.s, bx, by);
  }
  t.refresh();
  const chars: Record<number, object> = {};
  for (const p of places) {
    chars[p.s.charCodeAt(0)] = {
      x: p.x, y: p.y, width: p.w, height: HAUT, centerX: Math.floor(p.w / 2), centerY: Math.floor(HAUT / 2), xOffset: -CERNE, yOffset: 0, xAdvance: p.avance, data: {}, kerning: {},
      u0: p.x / L, v0: 1 - p.y / H, u1: (p.x + p.w) / L, v1: 1 - (p.y + HAUT) / H
    };
  }
  scene.cache.bitmapFont.add(POLICE, { data: { retroFont: false, font: POLICE, size: CORPS, lineHeight: HAUT, chars }, texture: POLICE, frame: null });
}

/** Un texte du plateau, centré ; `corps` en unités monde. */
export function ecrire(scene: Phaser.Scene, texte: string, corps: number, teinte = 0xffffff): Phaser.GameObjects.BitmapText {
  const t = scene.add.bitmapText(0, 0, POLICE, texte, corps);
  t.setOrigin(0.5).setTint(teinte);
  return t;
}

// Un faux terrain pour juger l'interface par-dessus : les sols peints en vue 3/4, quelques décors.
import { D } from '../src/donnees';

export function terrain(hote: HTMLElement, combat: boolean): void {
  const c = document.createElement('canvas'), k = devicePixelRatio || 1, l = innerWidth, t = innerHeight, g = c.getContext('2d')!;
  c.width = l * k; c.height = t * k; c.style.cssText = 'width:100%;height:100%';
  hote.append(c);
  const image = (u: string) => new Promise<HTMLImageElement>(f => { const i = new Image(); i.onload = () => f(i); i.src = u; });
  void Promise.all([image('/ressources/sols/herbe.webp'), image('/ressources/sols/terre.webp')]).then(([herbe, terre]) => {
    g.scale(k, k);
    g.fillStyle = '#17423B'; g.fillRect(0, 0, l, t);
    const L = 48, H = 27, cx = l / 2, cy = t / 2 - (combat ? 30 : 0), n = Math.ceil((l / L + t / H) / 2) + 2;
    const motif = (i: HTMLImageElement) => { const m = g.createPattern(i, 'repeat')!; m.setTransform(new DOMMatrix().scale(.35, .35)); return m; };
    const mh = motif(herbe), mt = motif(terre);
    for (let x = -n; x <= n; x++) for (let y = -n; y <= n; y++) {
      if (combat && (Math.abs(x) > 7 || Math.abs(y) > 7)) continue;
      const px = cx + ((x - y) * L) / 2, py = cy + ((x + y) * H) / 2;
      g.beginPath(); g.moveTo(px, py - H / 2); g.lineTo(px + L / 2, py); g.lineTo(px, py + H / 2); g.lineTo(px - L / 2, py); g.closePath();
      g.fillStyle = Math.abs(x + (y > 2 ? 1 : 0)) < 2 && !combat ? mt : mh; g.fill();
      g.fillStyle = (x + y) % 2 ? 'rgb(0 0 0 / .05)' : 'rgb(255 255 255 / .05)'; g.fill();
    }
  });
  hote.dataset.zones = String(D.tout.zones.length);
}

// Essais navigateur : sert dist/ (ou un autre dossier) en local et ouvre une page de téléphone.
import { createServer } from 'node:http';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { extname, join } from 'node:path';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

export const RACINE = join(import.meta.dirname, '..', '..');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.mp3': 'audio/mpeg', '.woff2': 'font/woff2', '.svg': 'image/svg+xml' };

export function servir(dossier = join(RACINE, 'dist')) {
  return new Promise(ok => {
    const s = createServer((q, r) => {
      const chemin = join(dossier, decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html'));
      if (!existsSync(chemin) || !statSync(chemin).isFile()) { r.writeHead(404); return r.end(); }
      r.writeHead(200, { 'content-type': TYPES[extname(chemin)] ?? 'application/octet-stream', 'cache-control': 'no-store' });
      r.end(readFileSync(chemin));
    });
    s.listen(0, () => ok({ url: `http://localhost:${s.address().port}/`, fermer: () => s.close() }));
  });
}

/** Ouvre le jeu. o : { w, h, dsf, tel, url, sauvegarde (objet mis dans le stockage), reduit, processeur (ralentissement) }. */
export async function ouvrir(o = {}) {
  const w = o.w ?? 390, h = o.h ?? 844, tel = o.tel !== false;
  const srv = o.url ? null : await servir(o.dossier);
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: o.dsf ?? (tel ? 2 : 1), isMobile: tel, hasTouch: tel, locale: 'fr-FR', reducedMotion: o.reduit ? 'reduce' : 'no-preference' });
  if (o.sauvegarde) await ctx.addInitScript(s => { try { localStorage.setItem('orvane.compte', s); } catch { /* rien */ } }, JSON.stringify(o.sauvegarde));
  const page = await ctx.newPage();
  const erreurs = [];
  page.on('console', m => { if (m.type() === 'error') erreurs.push(m.text()); });
  page.on('pageerror', e => erreurs.push(`pageerror: ${e.message}`));
  const cdp = await ctx.newCDPSession(page);
  if (o.processeur) await cdp.send('Emulation.setCPUThrottlingRate', { rate: o.processeur });
  await page.goto(o.url ?? srv.url);
  const fermer = async () => { await b.close(); srv?.fermer(); };
  const toucher = (x, y) => (tel ? page.touchscreen.tap(x, y) : page.mouse.click(x, y));
  return { page, ctx, cdp, erreurs, fermer, toucher, w, h, url: o.url ?? srv.url };
}

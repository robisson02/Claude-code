// Contrôle sans oreille, dans un vrai navigateur : la page essais/son.html rend tout, on mesure et on dit ce qui cloche.
//   NODE_PATH=$(npm root -g) node tests/audio/controle.mjs [--url http://localhost:5199/] [--longs] [--image planche.png]
// Il faut le serveur de développement (npx vite --port 5199). --longs : aussi les nappes et les fonds. Code de sortie 1 s'il y a une faute.
import { writeFileSync } from 'node:fs';
import { ouvrir } from '../navigateur/outils.mjs';

const option = (nom, defaut) => { const i = process.argv.indexOf(`--${nom}`); return i < 0 ? defaut : process.argv[i + 1]; };
const url = `${option('url', 'http://localhost:5199/').replace(/\/?$/, '/')}essais/son.html`, { page, erreurs, fermer } = await ouvrir({ url, tel: false, w: 1650, h: 900 });
const fautes = [], etendue = (l, k) => [Math.min(...l.map(x => x[k])), Math.max(...l.map(x => x[k]))].map(v => +v.toFixed(3)).join(' à ');
try {
  // Sans rechargement à chaud : un fichier enregistré pendant la mesure ne l'interrompt pas.
  await page.addInitScript(() => { window.WebSocket = class extends EventTarget { send() { /* sourd */ } close() { /* sourd */ } }; });
  await page.goto(url); erreurs.length = 0;
  await page.waitForFunction(() => window.pret, null, { timeout: 20000 });
  // Chaque touche est aussi rendue vingt fois : le ramasse-miettes du navigateur a déjà coupé des échos, une fois sur trente.
  for (const [quoi, m] of [['bruitages', await page.evaluate(() => window.toutMesurer())], ['touches des fonds', await page.evaluate(() => window.mesurerTouches(20))]]) {
    for (const s of m) for (const f of s.fautes) fautes.push(`${s.nom} : ${f}`);
    console.log(`${m.length} ${quoi}`);
    for (const [k, titre] of [['duree', 'durée (s)'], ['crete', 'crête'], ['debut', 'premier échantillon'], ['fin', 'dernier échantillon'], ['force', 'force (dB)'], ['centre', 'centre de gravité (Hz)']]) console.log(`  ${titre.padEnd(24)} ${etendue(m, k)}`);
  }
  if (option('image')) writeFileSync(option('image'), Buffer.from(await page.evaluate(() => window.planche.toDataURL('image/png').split(',')[1]), 'base64'));
  if (process.argv.includes('--longs')) {
    for (const [genre, rendre, noms] of await page.evaluate(() => [['nappe', 'rendreNappe', window.musiques], ['fond', 'rendreLit', window.fonds]])) for (const nom of noms) {
      const r = await page.evaluate(([f, n]) => window[f](n), [rendre, nom]), canaux = r.canaux.map(c => { const b = Buffer.from(c, 'base64'); return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); });
      let crete = 0, somme = 0;
      for (const x of canaux) for (const v of x) { crete = Math.max(crete, Math.abs(v)); somme += v * v; }
      const moyenne = 10 * Math.log10(somme / canaux.length / canaux[0].length), couture = Math.max(...canaux.map(x => Math.abs(x[0] - x[x.length - 1])));
      console.log(`  ${genre} ${nom.padEnd(14)} ${(canaux[0].length / r.sr).toFixed(1).padStart(5)} s, moyenne ${moyenne.toFixed(1)} dB, crête ${crete.toFixed(2)}, couture ${couture.toFixed(3)}, fait en ${Math.round(r.ms)} ms`);
      if (crete >= 1) fautes.push(`${genre} ${nom} : sature (${crete.toFixed(2)})`);
      if (moyenne < -50 || !Number.isFinite(moyenne)) fautes.push(`${genre} ${nom} : muet`);
      if (couture > 0.15) fautes.push(`${genre} ${nom} : la boucle claque (${couture.toFixed(2)})`);
    }
  }
} catch (e) { fautes.push(`contrôle interrompu : ${e.message}`); }
await fermer();
for (const e of erreurs) fautes.push(`console : ${e}`);
console.log(fautes.length ? fautes.join('\n') : 'aucune faute');
process.exitCode = fautes.length ? 1 : 0;

// Page d'essai du ciel : lumière, météo, eau.
//   /essais/ciel.html                                          : choisir l'heure et le temps au doigt
//   /essais/ciel.html?carte=marais-chou.legubrumes&h=19.5&t=20 : une carte à 19 h 30, figée après 20 secondes de ciel
//   meteo=neige (ou rien) : impose un temps ; force=1 : sa force, de 0 à 1 ; pays=purenees : la recette, la lumière et le ciel d'un autre pays
//   ou=eau, ou=lampe, ou=<début d'un nom de décor>&n=2, case=24,19 : où regarder ; qualite=basse, reduit=1, zoom=0.88, dx=…&dy=… (décalage en unités du monde), pions=0, sans=1 (sans ciel, pour comparer), sort=… (des effets, voir la page des effets)
import * as Phaser from 'phaser';
import type { Case } from '../src/types/commun';
import type { TypeMeteo } from '../src/types/contenu';
import { monde } from '../src/monde';
import { D } from '../src/donnees';
import { VueCarte } from '../src/rendu/carte';
import { Ciel } from '../src/rendu/ciel';
import { creerEcran } from '../src/rendu/ecran';
import { Gestes } from '../src/rendu/gestes';
import { chargerAtlas, image } from '../src/rendu/images';
import { compterDessins } from './compteur';

const q = new URLSearchParams(location.search), num = (n: string, d: number) => Number(q.get(n) ?? d), menu = document.getElementById('m')!;
const ecran = creerEcran('t', {
  async create(this: Phaser.Scene) {
    const vraie = monde.carte(q.get('carte') ?? 'sables-d-olonne.dune-part'), pays = q.get('pays') ?? vraie.zone, voisin = pays !== vraie.zone && D.tout.zones.some(z => z.id === pays) ? D.zone(pays).biome : null, base = D.zone(vraie.zone).biome;
    const type = (q.has('meteo') ? (q.get('meteo') === 'rien' ? null : q.get('meteo')) : voisin?.meteo?.type ?? vraie.ambiance.meteo) as TypeMeteo | null, lumiere = q.has('lumiere') ? Object.fromEntries(['jour', 'soir', 'nuit'].map((k, i) => [k, `#${q.get('lumiere')!.split(',')[i]}`])) as typeof base.lumiere : (voisin ?? vraie.ambiance).lumiere;
    const carte = { ...vraie, zone: pays, ambiance: { meteo: type, lumiere } }, biome = { ...base, lumiere, meteo: { type: type ?? 'neige', frequence: 0.25 } } as typeof base;
    await chargerAtlas(this, ['c-pres-sales', 'c-sables-d-olonne']);
    const v = await VueCarte.ouvrir(this, carte, biome, { qualite: (q.get('qualite') ?? 'haute') as 'haute', densite: ecran.densite });
    // ou=eau : au milieu de l'eau ; ou=lampe : près de la première lumière ; ou=<décor> : devant lui
    let d = (q.get('case')?.split(',').map(Number) as Case | undefined) ?? carte.depart; const ou = q.get('ou');
    if (ou === 'eau') { let m = 0; carte.terrain.forEach((l, y) => l.forEach((_, x) => { let n = 0; for (let j = -4; j <= 4; j++) for (let i = -4; i <= 4; i++) if (carte.terrain[y + j]?.[x + i] === 'eau') n += 5 - Math.max(Math.abs(i), Math.abs(j)); if (n > m) { m = n; d = [x, y]; } })); }
    else if (ou) { const m = ou === 'lampe' ? /lanterne|torche|four|phare|lamp|reverb|loupiote|nuit|bazar|passe-plat|maison/ : new RegExp(ou), o = carte.decors.filter(e => m.test(e.id))[num('n', 0)]; if (o) d = o.case; }
    const p = v.point(d);
    v.camera.poser(p.x + num('dx', 0), p.y + num('dy', 0), num('zoom', v.camera.zoomNormal()));
    const libre = (n: number): Case => { let c: Case | null = null; for (let k = 0; !c && k < 40; k++) c = monde.caseLibre(vraie, [d[0] + ((n + k) * 7) % 9 - 4, d[1] + ((n + k) * 5) % 9 - 4], x => [...v.pions.values()].some(o => o.case[0] === x[0] && o.case[1] === x[1])); return c ?? d; };
    if (num('pions', 1)) ['bouc-emissaire', 'sali-corne', 'mouton-sale'].forEach((n, i) => { const o = v.ajouter(n, { avant: image(n)!, hauteur: [92, 80, 88][i]! }, { case: i ? libre(i * 3) : d, camp: i > 1 ? 'ennemi' : 'ami', regard: (['SO', 'SE', 'SO'] as const)[i]! }); o.anneau(true, i === 0); });
    let ciel: Ciel | null = q.has('sans') ? null : new Ciel(v, { qualite: v.options.qualite, reduit: q.has('reduit') });
    ciel?.temperer(q.has('force') ? num('force', 1) : 1); ciel?.heure(num('h', 12));
    if (q.has('t')) { ciel?.figer(true); for (let k = num('t', 10) * 1000; k > 0; k -= 250) ciel?.avancer(Math.min(250, k)); }
    const dessins = compterDessins(this.game); let n = 0, somme = 0;
    this.events.on('update', (t: number, dt: number) => { v.maj(q.has('t') ? 1000 : t, dt); n++; somme += dt; });
    new Gestes(this.game.canvas, { toucher: () => undefined, glisser: (dx, dy) => v.camera.glisser(dx, dy), lacher: (x, y) => v.camera.lacher(x, y), pincer: (f, x, y) => v.camera.pincer(f, x, y), survol: () => undefined });
    Object.assign(window, { v, ecran, Ciel, get ciel() { return ciel; }, mesures: () => ({ images: Math.round(1000 * n / somme), objets: this.children.length, dessins: dessins() }) });
    if (!q.has('t')) {
      const r = Object.assign(document.createElement('input'), { type: 'range', min: '0', max: '24', step: '0.05', value: String(num('h', 12)) }), texte = document.createElement('span'), dire = () => { texte.textContent = `${Math.floor(Number(r.value))} h ${String(Math.round(Number(r.value) % 1 * 60)).padStart(2, '0')}`; ciel?.heure(Number(r.value)); };
      r.oninput = dire; menu.append(r, texte); dire();
      const s = document.createElement('select'); for (const x of ['rien', 'neige', 'pluie', 'brume', 'sable', 'feuilles', 'petales', 'prospectus', 'embruns', 'cendres']) s.append(new Option(x, x, false, x === (type ?? 'rien')));
      s.onchange = () => { q.set('meteo', s.value); q.set('h', r.value); location.search = q.toString(); }; menu.append(s);
      const b = document.createElement('button'); b.textContent = 'défile'; b.onclick = () => { setInterval(() => { r.value = String((Number(r.value) + 0.05) % 24); dire(); }, 60); }; menu.append(b);
      const c = document.createElement('button'); c.textContent = 'avec / sans'; c.onclick = () => { if (ciel) { ciel.detruire(); ciel = null; } else { ciel = new Ciel(v, { qualite: v.options.qualite, reduit: q.has('reduit') }); ciel.temperer(1); dire(); } }; menu.append(c);
    }
    setTimeout(() => Object.assign(window, { pret: true }), 200);
  }
});

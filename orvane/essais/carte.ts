// Page d'essai de la vue de carte : /essais/carte.html?carte=sables-d-olonne.dune-part&zoom=0.85&calques=1
import * as Phaser from 'phaser';
import type { Case } from '../src/types/commun';
import { monde } from '../src/monde';
import { D } from '../src/donnees';
import { VueCarte } from '../src/rendu/carte';
import { Gestes } from '../src/rendu/gestes';
import { chargerAtlas, image } from '../src/rendu/images';
import { creerEcran } from '../src/rendu/ecran';

const q = new URLSearchParams(location.search), num = (n: string, d: number) => Number(q.get(n) ?? d);
const ecran = creerEcran('t', {
  async create(this: Phaser.Scene) {
    const carte = monde.carte(q.get('carte') ?? 'sables-d-olonne.dune-part'), t0 = performance.now(), biome = D.zone(carte.zone).biome;
    await chargerAtlas(this, ['c-pres-sales', 'c-sables-d-olonne']);
    const v = await VueCarte.ouvrir(this, carte, biome, { qualite: (q.get('qualite') ?? 'haute') as 'haute', densite: ecran.densite }), d = carte.depart;
    if (num('zoom', 0)) v.camera.poser(v.point(d).x + num('dx', 0), v.point(d).y + num('dy', 0), num('zoom', 0.85)); else v.camera.poser(v.point(d).x, v.point(d).y);
    const libre = (n: number): Case => { let c: Case | null = null; for (let k = 0; !c && k < 40; k++) c = monde.caseLibre(carte, [d[0] + ((n + k) * 7) % 9 - 4, d[1] + ((n + k) * 5) % 9 - 4], x => [...v.pions.values()].some(p => p.case[0] === x[0] && p.case[1] === x[1])); return c ?? d; };
    ['bouc-emissaire', 'sali-corne', 'mouton-sale', 'vivaloup', 'grain-de-sel'].forEach((n, i) => {
      const p = v.ajouter(n, { avant: image(n)!, hauteur: [92, 80, 88, 128, 74][i]! }, { case: i ? libre(i * 3) : d, camp: i > 1 ? 'ennemi' : 'ami', regard: (['SO', 'SE', 'SO', 'NE'] as const)[i % 4] });
      p.anneau(true, i === 0); p.barreDeVie([1, 0.7, 0.4, 0.2, 0.9][i]!, i === 1 ? 0.3 : 0); if (i === 3) { p.etiquette('Le Vivaloup'); p.marqueurs([{ fx: 'fx-flamme' }, { fx: 'fx-etoiles' }, { fx: 'fx-bouclier' }]); }
    });
    if (q.has('calques')) {
      const sols: Case[] = []; carte.terrain.forEach((l, y) => l.forEach((t, x) => { if (t === 'sol') sols.push([x, y]); }));
      v.calques.grille(sols);
      v.calques.poser('pas', sols.filter(c => Math.abs(c[0] - d[0]) + Math.abs(c[1] - d[1]) <= 3), 'pas');
      v.calques.poser('portee', sols.filter(c => { const n = Math.abs(c[0] - d[0] - 7) + Math.abs(c[1] - d[1]); return n <= 3 && n > 0; }), 'portee');
      v.calques.poser('zone', sols.filter(c => Math.abs(c[0] - d[0]) + Math.abs(c[1] - d[1] - 7) <= 2), 'zone');
      v.calques.poser('danger', sols.filter(c => Math.abs(c[0] - d[0] + 7) + Math.abs(c[1] - d[1]) <= 2), 'danger');
      v.calques.poser('sur', sols.filter(c => Math.abs(c[0] - d[0]) + Math.abs(c[1] - d[1] + 6) <= 1), 'sur');
      v.calques.poser('viseur', [[d[0] + 2, d[1] + 2]], 'viseur');
      const ch = monde.chemin(carte, d, libre(5)); if (ch) v.calques.chemin([d, ...ch.filter(c => c[0] !== d[0] || c[1] !== d[1])]);
      v.flotter('−128', v.pions.get('sali-corne')!, { teinte: 0xffd0a0, duree: 60000 }); v.flotter('Coup de maître !', v.pions.get('vivaloup')!, { teinte: 0xffd86b, corps: 17, duree: 60000 }); v.flotter('+42', v.pions.get('mouton-sale')!, { teinte: 0x9bf59b, duree: 60000 });
    }
    const moi = v.pions.get('bouc-emissaire')!;
    new Gestes(this.game.canvas, {
      toucher: (x, y) => { const m = v.camera.versMonde(x, y), c = v.caseEn(m.x, m.y); if (!c) return; const ch = monde.chemin(carte, moi.prochaineCase(), c); if (ch) { v.calques.poser('destination', [c], 'destination'); void moi.bifurquer(ch); } },
      glisser: (dx, dy) => v.camera.glisser(dx, dy), lacher: (x, y) => v.camera.lacher(x, y), pincer: (f, x, y) => v.camera.pincer(f, x, y),
      survol: p => { const m = p && v.camera.versMonde(p.x, p.y), c = m && v.caseEn(m.x, m.y); v.pointee = c; v.calques.poser('viseur', c ? [c] : [], 'viseur'); }
    });
    let n = 0, lent = 0, somme = 0;
    this.events.on('update', (t: number, dt: number) => { v.maj(t, dt); n++; somme += dt; lent = Math.max(lent, dt); });
    Object.assign(window, { v, monde, D, ecran, mesures: () => ({ ouverture: Math.round(ouverture), images: Math.round(1000 * n / somme), lent }) });
    const ouverture = performance.now() - t0;
    if (num('marche', 0)) { const ch = monde.chemin(carte, d, libre(num('marche', 0))); if (ch) void moi.marcher(ch); }
    setTimeout(() => Object.assign(window, { pret: true }), 200);
  }
});

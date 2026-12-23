// Page d'essai du rendu : npx vite --port 5199, puis /essais/rendu.html?carte=champs&zoom=0.8
import * as Phaser from 'phaser';
import type { CarteJouable } from '../src/types/api';
import { chargerAtlas } from '../src/rendu/images';
import { image } from '../src/rendu/images';
import { SolPeint } from '../src/rendu/sol/peintre';
import { ombresDecors, poserDecors } from '../src/rendu/decors';
import { Corps } from '../src/rendu/creature';
import { PALIER, pointX, pointY, profondeur } from '../src/rendu/constantes';

const q = new URLSearchParams(location.search), num = (n: string, d: number) => Number(q.get(n) ?? d);
new Phaser.Game({
  type: Phaser.WEBGL, parent: 't', backgroundColor: '#1c2a26', scale: { mode: Phaser.Scale.RESIZE, width: '100%', height: '100%' },
  render: { antialias: true, roundPixels: false, mipmapFilter: 'LINEAR_MIPMAP_LINEAR' } as never,
  scene: {
    async create(this: Phaser.Scene) {
      const carte: CarteJouable = await (await fetch(`/essais/cartes/${q.get('carte') ?? 'champs'}.json`)).json();
      const decors = poserDecors(carte), t0 = performance.now();
      await chargerAtlas(this, ['communs', 'proto-monstres']);
      const t1 = performance.now(), sol = await SolPeint.peindre(this, carte, { finesse: num('finesse', 2), flancs: q.get('flancs') ?? 'terre', dessus: () => ombresDecors(this, decors) });
      for (const d of decors) this.add.image(d.x, d.y, d.image.cle, d.image.nom).setOrigin(d.miroir ? 1 - d.piedX / d.w : d.piedX / d.w, 1).setScale(d.w / d.image.w, d.h / d.image.h).setFlipX(d.miroir).setDepth(d.prof);
      const corps: Corps[] = [], anims = (q.get('anims') ?? 'repos,marche,attaque,incantation,coup,victoire,repos,repos').split(',');
      ['bouc-emissaire', 'sali-corne', 'grain-de-sel', 'mouton-sale', 'mouette-saunier', 'vivaloup', 'lezard-prix', 'proxi-mite'].forEach((n, i) => {
        const im = image(n)!, k = new Corps(this, { avant: im, hauteur: [92, 80, 74, 88, 92, 128, 150, 150][i]! }), libres = carte.terrain.flatMap((l, y) => l.map((t, x) => [x, y, t] as const)).filter(([x, y, t]) => t === 'sol' && Math.abs(x + y - 42 - (i % 4) * 4 + 6) < 1 && Math.abs(x - y - (i % 3) * 5 + 5) < 2), c = libres[0] ?? [20, 20];
        k.x = pointX(c[0], c[1]); k.y = pointY(c[0], c[1]) - carte.relief[c[1]]![c[0]]! * PALIER + 5; k.profondeur(profondeur(c[0], c[1], 5)); k.regarder((['SO', 'SE', 'SO', 'NE'] as const)[i % 4]!);
        corps.push(k); const a = anims[i % anims.length] as 'repos', rejouer = () => { void k.jouer(a, { duree: a === 'marche' || a === 'repos' ? 0 : undefined }).then(() => { if (a !== 'repos' && a !== 'marche') this.time.delayedCall(300, rejouer); }); }; rejouer();
      });
      this.events.on('update', (t: number) => corps.forEach(k => k.maj(t)));
      const c = this.cameras.main, b = carte.boite;
      c.setZoom(num('zoom', 0.8)); c.centerOn(b.x + b.w / 2 + num('dx', 0), b.y + b.h / 2 + num('dy', 0));
      Object.assign(window, { pret: true, mesures: { images: t1 - t0, sol: performance.now() - t1 }, sol, carte, jeu: this.game });
    }
  }
});

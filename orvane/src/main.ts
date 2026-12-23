// Démarrage du jeu. SQUELETTE : complété à l'intégration (scènes Phaser, interface, chargement).
import './ui/styles.css';
import * as Phaser from 'phaser';

const jeu = new Phaser.Game({
  type: Phaser.WEBGL,
  parent: 'terrain',
  backgroundColor: '#0D2D2A',
  scale: { mode: Phaser.Scale.RESIZE, width: '100%', height: '100%' },
  render: { antialias: true, roundPixels: false },
  scene: {
    create(this: Phaser.Scene) {
      this.add.text(this.scale.width / 2, this.scale.height / 2, 'Orvane', { fontFamily: 'serif', fontSize: '48px', color: '#C5A572' }).setOrigin(0.5);
    }
  }
});
(window as unknown as { __orvane: unknown }).__orvane = { jeu, version: Phaser.VERSION };

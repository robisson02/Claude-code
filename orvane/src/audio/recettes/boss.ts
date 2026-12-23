// Les Grandes Enseignes : un grondement, un rire de caisse enregistreuse, l'annonce d'un gros coup.
import { cor, sonnette } from '../instruments';
import type { Recettes } from './index';

export const BOSS: Recettes<'boss'> = {
  'boss-grondement': { d: 2.4, stereo: true, faire(a) {
    // Une gorge énorme : des impulsions graves et irrégulières, dans une bouche qui s'ouvre puis se referme.
    const bouche = a.corps([[[[0, 240], [0.55, 470], [1.6, 260]], 2.6, 1], [[[0, 580], [0.55, 980], [1.6, 640]], 3.4, 0.75], [[[0, 1500], [0.55, 2100], [1.6, 1500]], 4, 0.22]]), gorge = a.chaleur(2.2, bouche);
    const souffle = [[0, 0], [0.16, 0.45], [0.55, 1], [1.05, 0.7], [1.65, 0]] as const;
    a.frottement({ d: 1.65, cadence: [[0, 46], [0.5, 78], [1.65, 40]], jeu: 0.2, g: 1, env: souffle, vers: gorge });
    a.frottement({ d: 1.65, cadence: [[0, 69], [0.5, 118], [1.65, 60]], jeu: 0.24, g: 0.55, env: souffle, vers: gorge });
    a.bruit({ couleur: 'brun', g: 0.9, env: souffle, tremble: [27, 0.8], filtres: [['lowpass', 520]], vers: gorge });
    a.ton({ f: [[0, 48], [0.5, 66], [1.6, 41]], g: 0.4, env: souffle });
    // les rayons tremblent
    for (let i = 0; i < 9; i++) a.frappe('ferblanc', { t: 0.35 + i * 0.075 + a.entre(0, 0.03), f: a.entre(700, 1150), g: 0.05 * Math.sin((Math.PI * (i + 1)) / 10), duree: 0.7, eclat: 0.6, pan: a.entre(-0.7, 0.7) });
    a.piece(0.8, 0.24, 1700);
  } },
  'boss-rire': { d: 2.5, stereo: true, faire(a) {
    // « ha, ha, ha » : une voix de tôle, une touche de caisse à chaque éclat
    ([[0, 215, 0.85], [0.17, 200, 1], [0.33, 186, 0.95], [0.48, 172, 0.9], [0.62, 158, 0.8], [0.77, 140, 0.75]] as const).forEach(([t, f, g], i) => {
      const a_ = a.corps([[[[0, 560], [0.03, 760], [0.11, 640]], 5, 1], [[[0, 1000], [0.03, 1220], [0.11, 1100]], 7, 0.75], [2450, 8, 0.28]], undefined, t);
      a.frottement({ t, d: 0.13, cadence: [[0, f * 1.12], [0.03, f * 1.2], [0.13, f * 0.9]], jeu: 0.035, g: 0.95 * g, env: [[0, 0], [0.018, 1], [0.07, 0.75], [0.13, 0]], vers: a_ });
      a.bruit({ t, g: 0.16 * g, env: [[0, 0.6], [0.02, 1], [0.12, 0]], vers: a_ });
      a.frappe('ferblanc', { t: t - (i ? 0.012 : 0), f: 900 + (i % 2) * 130, g: 0.24 * g, duree: 0.4, eclat: 0.7, pan: i % 2 ? 0.35 : -0.35 });
    });
    // le tiroir s'ouvre
    a.bruit({ t: 0.98, couleur: 'rose', g: 0.4, env: [[0, 0], [0.05, 1], [0.13, 0]], tremble: [70, 0.7], filtres: [['bandpass', [[0, 800], [0.13, 1900]], 1.2]] });
    sonnette(a, { t: 1.03, f: 'la6', g: 0.34, d: 1 }); sonnette(a, { t: 1.03, f: 'mi6', g: 0.16, d: 0.8 });
    a.frappe('planche', { t: 1.11, f: 175, g: 0.6, eclat: 0.8 }); a.frappe('ferblanc', { t: 1.11, f: 760, g: 0.35, duree: 0.9, eclat: 0.7 });
    ([[1.17, 2350, -0.3], [1.22, 2790, 0.3], [1.3, 2500, 0], [1.4, 2620, 0.4]] as const).forEach(([t, f, pan], i) => a.frappe('piece', { t, f, g: 0.17 - i * 0.03, pan, eclat: 0.7 }));
    a.piece(0.45, 0.17, 3000);
  } },
  'boss-annonce': { d: 1.9, stereo: true, faire(a) {
    ([[0, 0.85], [0.23, 1]] as const).forEach(([t, g]) => {
      a.frappe('marmite', { t, f: 185, g: 0.7 * g, eclat: 1.25, duree: 1.05 }); a.frappe('fonte', { t, f: 370, g: 0.45 * g, duree: 1.4 }); a.frappe('planche', { t, f: 165, g: 0.5 * g, eclat: 0.8 });
      a.bruit({ t, couleur: 'brun', g: 0.7 * g, a: 0.003, r: 0.05, filtres: [['lowpass', 700]] });
    });
    cor(a, { t: 0.23, f: 'do#4', g: 0.17, d: 0.36, pan: -0.25 }); cor(a, { t: 0.23, f: 're4', g: 0.16, d: 0.36, pan: 0.25 }); cor(a, { t: 0.23, f: 'fa#3', g: 0.17, d: 0.36 });
    a.piece(0.65, 0.2, 2000);
  } }
};

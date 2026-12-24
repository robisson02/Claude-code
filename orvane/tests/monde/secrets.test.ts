// Les secrets du vrai monde : chacun a sa place, son dessin, un signe qu'on voit et qu'on atteint à pied, habitants et récoltes en place.
import { beforeAll, describe, expect, it } from 'vitest';
import { chargerDisque } from '../../outils/charge-disque';
import { D, installer } from '../../src/donnees';
import { monde } from '../../src/monde';
import { type PoseSecret, ecart, secretsDe, tailleSigne } from '../../src/monde/secrets';
import { image } from '../../src/rendu/images';
import { partCachee, poserDecors } from '../../src/rendu/pose';
import type { CarteJouable } from '../../src/types/api';
import type { Case } from '../../src/types/commun';

let poses: { carte: CarteJouable; pose: PoseSecret }[] = [];
beforeAll(() => {
  installer(chargerDisque());
  poses = [...new Set(D.tout.secrets.map(s => s.carte))].flatMap(id => { const carte = monde.carte(id); return secretsDe(carte).map(pose => ({ carte, pose })); });
});
/** Montre d'un coup tous ceux qui échouent. */
const partout = (f: (p: PoseSecret, c: CarteJouable) => string | false): string[] => poses.flatMap(({ carte, pose }) => { const r = f(pose, carte); return r ? [`${pose.def.id} : ${r}`] : []; });

describe('les secrets du monde', () => {
  it('ont tous une place sur leur carte, toujours la même', () => {
    expect(poses.map(p => p.pose.def.id).sort()).toEqual(D.tout.secrets.map(s => s.id).sort());
    for (const { carte, pose } of poses.slice(0, 6)) expect(secretsDe(carte).find(p => p.def.id === pose.def.id)).toEqual(pose);
  });

  it('ont un signe dessiné', () => {
    expect(partout(p => p.decor < 0 && !image(p.def.signe) && `« ${p.def.signe} » n'a pas d'image`)).toEqual([]);
  });

  it('ont un signe que rien ne cache', () => {
    expect(partout((p, c) => { const k = partCachee(poserDecors(c), c, p.case, ...tailleSigne(p.def)); return k > 0.5 && `caché à ${Math.round(k * 100)} %`; })).toEqual([]);
  });

  it('se touchent à pied, malgré les habitants, les récoltes et les autres signes', () => {
    expect(partout((p, c) => {
      const pris = new Set([...c.pnj.map(q => q.case), ...c.recoltes.map(r => r.case)].map(String));
      for (const q of secretsDe(c)) if (q.decor < 0) pris.add(String(q.case));
      const occupee = ([x, y]: Case): boolean => pris.has(String([x, y]));
      return !p.acces.some(q => !occupee(q) && (String(q) === String(c.depart) || monde.chemin(c, c.depart, q, occupee))) && 'aucun accès';
    })).toEqual([]);
  });

  it('dont il faut faire le tour laissent la place d\'en faire le tour', () => {
    expect(partout((p, c) => {
      if (p.def.geste.type !== 'tourner') return false;
      const tour: Case[] = [];
      for (let y = 0; y < c.hauteur; y++) for (let x = 0; x < c.largeur; x++) if (ecart(p, [x, y]) === 1) tour.push([x, y]);
      return !tour.every(([x, y]) => c.terrain[y]?.[x] === 'sol') && 'le tour est bouché';
    })).toEqual([]);
  });
});

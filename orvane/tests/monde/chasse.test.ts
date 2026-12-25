// Les pistes de la chasse aux Tresses d'or : tout droit, jusqu'à un décor que l'on n'a pas déjà vu en chemin, et que l'on peut toucher.
import { beforeAll, describe, expect, it } from 'vitest';
import { chargerDisque } from '../../outils/charge-disque';
import { D } from '../../src/donnees';
import { estChezSoi } from '../../src/donnees/chez-soi';
import { monde } from '../../src/monde';
import { PISTE, piste, toutDroit, traces } from '../../src/monde/chasse';
import { decorNomme } from '../../src/monde/decors';
import { graphe, OPPOSE } from '../../src/monde/graphe';
import { aPied, secretsDe } from '../../src/monde/secrets';
import { creerAlea } from '../../src/noyau/alea';

describe('les pistes', () => {
  let departs: string[] = [];
  // Aucune chasse ne part du large : on n'y voit guère que de la crème
  beforeAll(() => { chargerDisque(); departs = creerAlea('essai des pistes').melange([...graphe().noeuds.keys()].filter(id => !estChezSoi(id) && !['salle', 'boss'].includes(D.carte(id).carte.role) && !D.carte(id).zone.startsWith('mer-'))).slice(0, 60); });

  it('montrent un décor nommé, que l\'on ne voit pas avant la bonne carte, et que l\'on peut aller toucher', () => {
    const alea = creerAlea('pistes'), sans: string[] = [];
    for (const id of departs) {
      const p = piste(id, alea);
      if (!p) { sans.push(id); continue; }
      const l = toutDroit(id, p.bord), rang = l.indexOf(p.carte), c = monde.carte(p.carte), t = traces(c).get(p.decor);
      expect(rang, `${id} → ${p.carte}`).toBeGreaterThan(0);
      for (const avant of l.slice(0, rang)) expect(monde.carte(avant).decors.some(d => d.id === p.decor), `${p.decor} se voit déjà sur ${avant}`).toBe(false);
      expect(decorNomme(p.decor)?.nom).toBeTruthy();
      expect(t?.length ?? 0).toBeGreaterThan(0);
      expect(t!.length).toBeLessThanOrEqual(PISTE.nombre);
      const libre = aPied(c);
      for (const x of t!) { expect(x.acces.length).toBeGreaterThan(0); expect(x.acces.every(libre)).toBe(true); }
      expect(secretsDe(c).some(s => s.decor >= 0 && c.decors[s.decor]!.id === p.decor)).toBe(false);
    }
    expect(sans).toEqual([]);
  });

  it('ne reviennent pas sur leurs pas, ni sur un décor déjà fouillé, tant qu\'il y a mieux', () => {
    const alea = creerAlea('longue piste');
    let demiTours = 0, redites = 0, pas = 0;
    for (const id of departs.slice(0, 12)) {
      const faits: string[] = [];
      let ici = id, venu: ReturnType<typeof piste> = null;
      for (let k = 0; k < 8; k++) {
        const p = piste(ici, alea, { faits, venu: venu?.bord });
        if (!p) break;
        pas++; if (venu && p.bord === OPPOSE[venu.bord]) demiTours++; if (faits.includes(p.decor)) redites++;
        faits.push(p.decor); ici = p.carte; venu = p;
      }
    }
    expect(pas).toBe(96);
    expect(redites).toBe(0);
    expect(demiTours / pas).toBeLessThan(0.1);
  });

  it('ne mènent jamais au large : la malle n\'y trouverait pas de terre d\'où sortir', () => {
    const alea = creerAlea('le large'), rives = D.zone('iles-flottantes').cartes.map(c => c.id), mer = D.zone('mer-de-creme').cartes.map(c => c.id);
    let vues = 0;
    for (const id of [...rives, ...mer]) for (let k = 0; k < 12; k++) {
      const p = piste(id, alea);
      if (p) { vues++; expect(monde.carte(p.carte).flot, `${id} → ${p.carte}`).toBeUndefined(); }
    }
    expect(vues).toBeGreaterThan(100);
  });
  it('restent dans les pays permis', () => {
    const alea = creerAlea('pays permis'), permise = (z: string) => { const n = D.zone(z).niveaux; return !n || n[0] <= 15; };
    for (let k = 0; k < 20; k++) {
      const p = piste('grand-etal.descente', alea, { permise });
      expect(p).not.toBeNull();
      expect(permise(D.carte(p!.carte).zone), p!.carte).toBe(true);
    }
  });
});

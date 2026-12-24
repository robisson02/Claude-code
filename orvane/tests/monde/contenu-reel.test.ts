// Le vrai monde, tel qu'il est écrit dans donnees/ (complet ou non) : chaque carte se fait, et le graphe ne se plaint de rien.
import { existsSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { beforeAll, describe, expect, it } from 'vitest';
import { chargerDisque } from '../../outils/charge-disque';
import { D, installer } from '../../src/donnees';
import { monde } from '../../src/monde';
import { genererEnDetail } from '../../src/monde/generateur';
import { contexteDe, graphe } from '../../src/monde/graphe';
import { compteDe } from './outils';

const dossier = fileURLToPath(new URL('../../donnees/zones', import.meta.url));
// Une zone en cours d'écriture n'a pas encore sa fiche : on attend qu'elle soit là
const zones = existsSync(dossier) ? readdirSync(dossier).filter(z => existsSync(`${dossier}/${z}/zone.json`)) : [];

describe.skipIf(!zones.length)(`les zones écrites (${zones.length})`, () => {
  let ids: string[] = [];
  beforeAll(() => { installer(chargerDisque()); ids = monde.toutesLesCartes().map(c => c.id); });

  it('chaque carte tient toutes les promesses', () => {
    expect(ids.length).toBeGreaterThan(0);
    // Dans un plan fait main, ce qui cloche vient du dessin : c'est au validateur du contenu de le dire
    expect(ids.flatMap(id => { const c = contexteDe(id), d = genererEnDetail(c); return !c.plan && (d.defauts.length || d.essai < 0) ? [`${id} : ${d.defauts.join(' ; ') || 'carte de secours'}`] : []; })).toEqual([]);
  });

  it('chaque groupe a des monstres connus, chaque récolte sa ressource', () => {
    const c = compteDe(16, 16);
    for (const id of ids) {
      for (const g of monde.groupes(c, id)) { expect(g.membres.length, id).toBeGreaterThan(0); expect(monde.difficulte(c, g).score).toBeGreaterThan(0); }
      expect(monde.pointsDeRecolte(c, id).length, id).toBe(monde.carte(id).recoltes.length);
      for (const p of monde.passages(c, id)) expect(p.passage.texte, id).toBeTruthy();
    }
  });

  it('ce qu\'un pays annonce y pousse vraiment, sur une carte au moins', () => {
    const pousse = (carte: string, r: string): number => monde.carte(carte).recoltes.filter(x => x.ressource === r).length;
    expect(D.tout.zones.flatMap(z => z.recoltes.filter(r => !z.cartes.some(c => pousse(c.id, r.ressource))).map(r => `${z.id} : ${r.ressource}`))).toEqual([]);
    // Et l'on sait où sans dessiner la carte : de quoi mener la boussole
    expect(D.tout.zones.flatMap(z => z.cartes.flatMap(c => monde.pousses(c.id).filter(r => !pousse(c.id, r.ressource)).map(r => `${c.id} : ${r.ressource}`)))).toEqual([]);
  });

  it('un artisan qui débute trouve à sa taille en sortant du premier village', () => {
    for (const z of D.tout.zones.filter(q => q.niveaux?.[0] === 1)) {
      const village = z.cartes.find(c => c.role === 'village')!, voisines = Object.values(graphe().noeuds.get(village.id)!.voisines);
      expect(voisines.length, z.id).toBeGreaterThan(0);
      const notes = voisines.flatMap(id => Array.from({ length: 40 }, (_, k) => { const c = compteDe(1); c.monde.temps = 1000 + 977 * k; return monde.groupes(c, id).map(g => monde.difficulte(c, g).note); }).flat());
      expect(notes.filter(n => n === 'mortel').length / notes.length, `${z.id} : part de groupes mortels pour un niveau 1 seul`).toBeLessThan(0.2);
    }
  });
});

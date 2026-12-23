// Le vrai monde, tel qu'il est écrit dans donnees/ (complet ou non) : chaque carte se fait, et le graphe ne se plaint de rien.
import { existsSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { beforeAll, describe, expect, it } from 'vitest';
import { chargerDisque } from '../../outils/charge-disque';
import { installer } from '../../src/donnees';
import { monde } from '../../src/monde';
import { genererEnDetail } from '../../src/monde/generateur';
import { contexteDe } from '../../src/monde/graphe';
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
});

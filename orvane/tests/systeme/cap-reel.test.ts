// La boussole sur le vrai contenu : chaque étape de chaque quête mène à quelqu'un, à des monstres, à une récolte… et pas seulement « quelque part au village ».
import { beforeAll, describe, expect, it } from 'vitest';
import { chargerDisque } from '../../outils/charge-disque';
import { D, contenuCourant } from '../../src/donnees';
import { jeu } from '../../src/noyau/jeu';
import { systeme } from '../../src/systeme';
import { ciblesDeQuete } from '../../src/systeme/cap';
import { creerObjets } from '../../src/systeme/objets';
import type { Cible } from '../../src/types/api';
import type { Artisan, Compte } from '../../src/types/etat';

let compte: Compte, a: Artisan;
beforeAll(() => {
  chargerDisque(); jeu.sansSauvegarde();
  compte = systeme.nouveauCompte();
  a = systeme.creerArtisan(compte, { nom: 'Essai', classe: 'levainqueur', apparence: { sexe: 'f' } as Artisan['apparence'], niveau: 200 });
  jeu.installer(compte);
});
/** Ce qui se voit du doigt en arrivant ; rien de tout cela : un village par défaut. */
const precise = (c: Cible): boolean => !!(c.pnj || c.porte || c.monstres || c.ressource || c.passage || c.etabli || c.porter);
/** Ce qui se fait n'importe où : la boussole ramène au village. */
const PARTOUT = ['niveau', 'commande'];

describe('la boussole, dans le vrai jeu', () => {
  it('montre quelque chose de précis à chaque étape de chaque quête', () => {
    // Ce qu'une conversation donne est déjà dans le sac quand l'étape suivante le demande
    const offerts = new Set([...contenuCourant().dialogues.values()].flatMap(d => d.noeuds.flatMap(n => n.reponses.flatMap(r => (r.actions ?? []).flatMap(x => (x.type === 'donner' ? [x.objet] : []))))));
    const vagues: string[] = [];
    for (const q of D.tout.quetes) for (const e of q.etapes) {
      a.quetes = { [q.id]: { etat: 'encours', etape: e.id, compteurs: e.objectifs.map(() => 0) } };
      a.sac = e.objectifs.flatMap(o => (o.type === 'rapporter' && offerts.has(o.objet) ? creerObjets(o.objet, o.n, 'essai') : []));
      const cibles = ciblesDeQuete(a, q.id), lieux = new Set(e.objectifs.flatMap(o => (o.type === 'visiter' ? [o.carte] : [])));
      const vu = cibles.some(c => precise(c) || c.cartes.some(x => lieux.has(x)));
      if (!cibles.length || (!vu && !e.objectifs.every(o => PARTOUT.includes(o.type)))) vagues.push(`${q.id}/${e.id} : ${e.objectifs.map(o => o.type).join(', ')}`);
    }
    expect(vagues).toEqual([]);
  });

  it('mène au Moineau-Prix, qui n\'a pas de donjon, chez qui le défie, et le signale', () => {
    a.quetes = { 'petit-a-petit-l-oiseau-fait-son-prix': { etat: 'encours', etape: 'e7', compteurs: [0] } };
    expect(ciblesDeQuete(a, 'petit-a-petit-l-oiseau-fait-son-prix')).toEqual([{ cartes: ['grand-etal.halles'], pnj: 'moineau-du-beffroi' }]);
    expect(systeme.marqueurPnj(compte, a, 'moineau-du-beffroi')).toBe('etape');
  });
});

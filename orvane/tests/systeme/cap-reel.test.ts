// La boussole sur le vrai contenu : chaque étape de chaque quête mène à quelqu'un, à des monstres, à une récolte… et pas seulement « quelque part au village ».
import { beforeAll, describe, expect, it } from 'vitest';
import { chargerDisque } from '../../outils/charge-disque';
import { D, contenuCourant } from '../../src/donnees';
import { monde } from '../../src/monde';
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

  it('trouve au rendez-vous la bête qu\'une quête demande, sur chaque carte où elle mène, et de nouveau après un combat', () => {
    const absentes: string[] = [], trop: string[] = [];
    const nombre = (id: string) => D.carte(id).carte.groupes?.nombre?.[1] ?? 4;
    let vues = 0;
    for (const n of [1, 3]) {
      while (compte.artisans.length < n) systeme.creerArtisan(compte, { nom: 'Renfort', classe: 'bouchevalier', apparence: { sexe: 'f' } as Artisan['apparence'], niveau: 200 });
      systeme.definirBrigade(compte, compte.artisans.slice(0, n).map(x => x.id));
      for (const q of D.tout.quetes) for (const e of q.etapes) {
        a.quetes = { [q.id]: { etat: 'encours', etape: e.id, compteurs: e.objectifs.map(() => 0) } }; a.sac = [];
        const cartes = new Set(ciblesDeQuete(a, q.id).filter(c => c.monstres?.length).flatMap(c => c.cartes));
        for (const id of cartes) {
          const voulus = systeme.proies(compte, id);
          if (!voulus.length) continue;
          delete compte.monde.groupes[id];
          for (let fois = 0; fois < 3; fois++) {
            const g = monde.groupes(compte, id); vues++;
            const absent = voulus.slice(0, monde.carte(id).groupes.length).some(l => !g.some(x => x.membres.some(m => l.includes(m.monstre))));
            if (absent) absentes.push(`${q.id}/${e.id} ${id} (brigade de ${n}, ${fois})`);
            if (new Set(g.map(x => x.uid.split('.')[0])).size !== g.length) trop.push(`${id} : deux groupes à la même place`);
            for (const x of g.filter(y => voulus.some(l => y.membres.some(m => l.includes(m.monstre))))) monde.groupeVaincu(compte, id, x.uid);
          }
          // La quête finie, tout revient à l'ordinaire
          a.quetes = {}; compte.monde.temps += 1000; const apres = monde.groupes(compte, id);
          if (apres.length > nombre(id)) trop.push(`${id} : ${apres.length} groupes après la quête ${q.id}`);
          a.quetes = { [q.id]: { etat: 'encours', etape: e.id, compteurs: e.objectifs.map(() => 0) } };
          delete compte.monde.groupes[id];
        }
      }
    }
    systeme.definirBrigade(compte, [a.id]); a.quetes = {};
    expect(vues).toBeGreaterThan(1000);
    expect(absentes).toEqual([]); expect(trop).toEqual([]);
  });

  it('n\'envoie pas chercher une bête du pays sur la carte que les sbires ont envahie, tant qu\'il n\'est pas libéré', () => {
    const q = 'pour-des-queues-de-cerises', envahie = 'foret-noire.coulee-douce', cartes = () => ciblesDeQuete(a, q).flatMap(c => c.cartes);
    a.quetes = { [q]: { etat: 'encours', etape: 'e1', compteurs: [1, 0] } };
    expect(cartes()).not.toContain(envahie);
    compte.monde.zonesLiberees['foret-noire'] = true; expect(cartes()).toContain(envahie); delete compte.monde.zonesLiberees['foret-noire'];
    // Un sbire qui se cache derrière une conversation : on mène à qui le démasquer, et un signe flotte au-dessus de sa tête
    a.quetes = { [q]: { etat: 'encours', etape: 'e2', compteurs: [1, 0] } };
    expect(ciblesDeQuete(a, q)).toMatchObject([{ cartes: ['foret-noire.bois-gourmand'], pnj: 'fausse-mere-grand' }]); expect(systeme.proies(compte, envahie)).toEqual([]);
    expect(systeme.marqueurPnj(compte, a, 'fausse-mere-grand')).toBe('etape');
    a.quetes = {}; expect(systeme.marqueurPnj(compte, a, 'fausse-mere-grand')).not.toBe('etape');
  });

  it('mène au Moineau-Prix, qui n\'a pas de donjon, chez qui le défie, et le signale', () => {
    a.quetes = { 'petit-a-petit-l-oiseau-fait-son-prix': { etat: 'encours', etape: 'e7', compteurs: [0] } };
    expect(ciblesDeQuete(a, 'petit-a-petit-l-oiseau-fait-son-prix')).toEqual([{ cartes: ['grand-etal.halles'], pnj: 'moineau-du-beffroi' }]);
    expect(systeme.marqueurPnj(compte, a, 'moineau-du-beffroi')).toBe('etape');
  });
});

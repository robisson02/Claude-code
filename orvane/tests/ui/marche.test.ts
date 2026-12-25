// La marche de carte en carte : un toucher sur la boussole mène jusqu'au bout, et jamais plus loin.
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { chargerDisque } from '../../outils/charge-disque';
import { D } from '../../src/donnees';
import { jeu } from '../../src/noyau/jeu';
import { Marche } from '../../src/scenes/marche';
import { systeme } from '../../src/systeme';
import type { Artisan, Compte } from '../../src/types/etat';

const VILLAGE = 'pres-sales.bele-ile-en-pres';
let c: Compte, a: Artisan;
beforeAll(() => { chargerDisque(); jeu.sansSauvegarde(); });
beforeEach(() => {
  c = systeme.nouveauCompte(); jeu.installer(c);
  a = systeme.creerArtisan(c, { nom: 'Ana', classe: 'levainqueur', apparence: { sexe: 'f' } as Artisan['apparence'], niveau: 60 });
  systeme.arriver(c, { carte: VILLAGE });
});
/** Ce que fait l'écran : un toucher, puis on continue tant que la marche le dit. Rend les cartes traversées. */
function marcher(presents: (c: { monstres?: string[] }) => boolean = () => false): string[] {
  const m = new Marche(), cap = () => systeme.cap(c, a, presents), vues: string[] = [];
  let k = cap();
  if (!k?.route) return vues;
  m.partir(k, a);
  do {
    vues.push(k!.route!.vers); expect(systeme.arriver(c, { carte: k!.route!.vers, moyen: 'marche' }).ok).toBe(true);
    k = cap(); expect(vues.length).toBeLessThan(400);
  } while (m.continuer(k, a));
  return vues;
}

describe('la marche de carte en carte', () => {
  it('va jusqu’au repère d’un seul toucher, et ne repart pas vers la quête', () => {
    const but = 'hauts-de-cuisse.vide-grenouille', r = systeme.routeVers(c, but)!;
    expect(r.cartes).toBeGreaterThan(3);
    expect(systeme.poserRepere(c, but).ok).toBe(true);
    const vues = marcher();
    expect(vues).toHaveLength(r.cartes); expect(a.position.carte).toBe(but);
    // Le repère est servi : la boussole parle d'autre chose, on ne la suit pas
    expect(systeme.repere(c)).toBeNull();
  });
  it('un décor à reconnaître se cherche carte après carte', () => {
    c.compteurs['pnj:ella-trouve'] = 1; systeme.arriver(c, { carte: 'grand-etal.descente' });
    expect(systeme.commencerChasse(c, false).ok).toBe(true);
    const cap = systeme.cap(c, a)!, m = new Marche();
    expect(cap.cible.decor).toBeTruthy(); expect(m.partir(cap, a)).toBe(false);
    systeme.arriver(c, { carte: cap.route!.vers, moyen: 'marche' });
    expect(m.continuer(systeme.cap(c, a), a)).toBe(false);
  });
  /** L'histoire des Prés-Salés, quand il ne reste qu'à trouver les moutons. */
  const chasser = () => { const q = D.quete('revenons-a-nos-moutons'), e = q.etapes[0]!; a.quetes[q.id] = { etat: 'encours', etape: e.id, compteurs: e.objectifs.map(o => (o.type === 'tuer' ? 0 : 1)) }; systeme.suivreQuete(a, q.id); };
  it('un monstre qui se cache : un tour du pays, jamais deux', () => {
    chasser(); const vues = marcher();
    expect(vues.length).toBeGreaterThan(4); expect(vues.length).toBeLessThanOrEqual(D.zone('pres-sales').cartes.length + 4);
    expect(new Set(vues.slice(0, -1)).size).toBe(vues.length - 1);
  });
  it('des lieux à voir : on s’arrête à chacun', () => {
    const q = D.quete('petit-a-petit-l-oiseau-fait-son-prix'), e = q.etapes[0]!; expect(e.objectifs.filter(o => o.type === 'visiter').length).toBeGreaterThan(2);
    a.quetes[q.id] = { etat: 'encours', etape: e.id, compteurs: e.objectifs.map(() => 0) }; systeme.suivreQuete(a, q.id);
    marcher();
    expect(systeme.progression(a, q.id)!.objectifs.filter(o => o.fait >= o.total)).toHaveLength(1);
  });
  it('un monstre en vue : on s’arrête là', () => { chasser(); expect(marcher(() => a.position.carte !== VILLAGE)).toHaveLength(1); });
  it('sans boussole ou une fois arrêtée, elle ne reprend pas toute seule', () => {
    const m = new Marche();
    expect(m.continuer(systeme.cap(c, a), a)).toBe(false);
    systeme.poserRepere(c, 'hauts-de-cuisse.vide-grenouille');
    const cap = systeme.cap(c, a)!;
    expect(m.partir(cap, a)).toBe(true); m.arreter();
    systeme.arriver(c, { carte: cap.route!.vers });
    expect(m.continuer(systeme.cap(c, a), a)).toBe(false);
  });
});

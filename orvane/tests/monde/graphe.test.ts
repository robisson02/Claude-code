// Le graphe du monde (BIBLE §4.2 et §4.3) : la place des cartes, leurs voisines, les bords fermés, les sorties forcées, les passages.
import { beforeEach, describe, expect, it } from 'vitest';
import { monde, verifierCarte } from '../../src/monde';
import { graphe } from '../../src/monde/graphe';
import type { Bord } from '../../src/types/commun';
import type { CarteDef } from '../../src/types/contenu';
import type { Contenu } from '../../src/donnees/charge';
import { compteDe, installerEssai } from './outils';

const BORDS: readonly Bord[] = ['N', 'E', 'S', 'O'];
const OPPOSE: Record<Bord, Bord> = { N: 'S', S: 'N', E: 'O', O: 'E' };
const PAS: Record<Bord, [number, number]> = { N: [0, -1], S: [0, 1], E: [1, 0], O: [-1, 0] };
const toutes = () => monde.toutesLesCartes();
const carteDe = (c: Contenu, id: string): CarteDef => c.cartes.get(id)!.carte;

describe('la place des cartes', () => {
  beforeEach(() => { installerEssai(); });

  it('suit la carte du monde : Grand-Étal au milieu, les Prés-Salés à l\'ouest, de -7 à 7', () => {
    expect(monde.coordonnees('etal.carte-5')).toEqual([0, 0]);
    expect(monde.coordonnees('pres.carte-5')).toEqual([-3, 0]);
    expect(monde.coordonnees('faubourg.carte-5')).toEqual([0, 3]);
    expect(monde.coordonnees('iles.carte-1')).toEqual([-7, -7]);
    expect(monde.coordonnees('friches.carte-9')).toEqual([7, 7]);
    for (const c of toutes()) if (c.coord) {
      const [x, y] = c.coord, bloc = monde.zoneDe(c.id).bloc!;
      expect([Math.round(x / 3) + 0, Math.round(y / 3) + 0], c.id).toEqual([...bloc]);
      expect(Math.max(Math.abs(x), Math.abs(y))).toBeLessThanOrEqual(7);
      expect(monde.carteAux(x, y)).toBe(c.id);
    }
    expect(monde.carteAux(50, 50)).toBeNull();
  });

  it('laisse sans coordonnées ce qui est sous terre, à l\'intérieur ou hors du monde', () => {
    for (const id of ['patacombes.carte-1', 'fournil.carte-1', 'pres.interieur', 'pres.salle-1', 'pres.boss', 'astrelier.carte-1']) expect(monde.coordonnees(id), id).toBeNull();
  });

  it('connaît toutes les cartes, chacune une fois, avec son nom, sa zone et son rôle', () => {
    const l = toutes();
    expect(l).toHaveLength(27 * 14 + 10);   // la mer n'a pas de donjon
    expect(new Set(l.map(c => c.id)).size).toBe(l.length);
    for (const c of l) { expect(c.nom).toBeTruthy(); expect(monde.zoneDe(c.id).id).toBe(c.zone); }
    expect(l.find(c => c.id === 'pres.boss')).toMatchObject({ zone: 'pres', role: 'boss', coord: null });
  });

  it('dit clairement quand une carte n\'existe pas', () => { expect(() => monde.carte('nulle-part')).toThrow(/introuvable/); });
});

describe('les voisines', () => {
  it('se suivent dans un bloc, et d\'un bloc à l\'autre', () => {
    installerEssai();
    expect(BORDS.map(b => monde.voisine('pres.carte-5', b))).toEqual(['pres.carte-2', 'pres.carte-6', 'pres.carte-8', 'pres.carte-4']);
    expect(monde.voisine('pres.carte-6', 'E')).toBe('etal.carte-4');
    expect(monde.voisine('pres.carte-3', 'N')).toBe('brie.carte-9');
  });

  it('sont toujours réciproques, et ce sont les cartes d\'à côté', () => {
    installerEssai();
    let liens = 0;
    for (const c of toutes()) for (const b of BORDS) {
      const v = monde.voisine(c.id, b);
      if (!v) continue;
      liens++;
      expect(monde.voisine(v, OPPOSE[b]), `${c.id} ${b} → ${v}`).toBe(c.id);
      if (c.coord) expect(monde.coordonnees(v), `${c.id} ${b}`).toEqual([c.coord[0] + PAS[b][0], c.coord[1] + PAS[b][1]]);
    }
    expect(liens).toBeGreaterThan(700);
  });

  it('ne manquent que là où un côté est fermé, au bout du monde, ou au bord de la mer', () => {
    const c = installerEssai();
    for (const k of toutes()) for (const b of BORDS) {
      if (!k.coord || monde.voisine(k.id, b)) continue;
      const v = monde.carteAux(k.coord[0] + PAS[b][0], k.coord[1] + PAS[b][1]);
      if (!v) continue;
      const ferme = carteDe(c, k.id).sorties?.[b] === null || carteDe(c, v).sorties?.[OPPOSE[b]] === null, mer = k.zone !== monde.zoneDe(v).id && [k.zone, monde.zoneDe(v).id].some(z => z === 'abyscuits' || z === 'pleine-mer');
      expect(ferme || mer, `${k.id} et ${v} devraient se toucher`).toBe(true);
    }
  });

  it('un bord fermé d\'un côté l\'est aussi de l\'autre', () => {
    installerEssai(undefined, c => { carteDe(c, 'pres.carte-5').sorties = { N: null }; });
    expect(monde.voisine('pres.carte-5', 'N')).toBeNull();
    expect(monde.voisine('pres.carte-2', 'S')).toBeNull();
    expect(monde.carte('pres.carte-2').sorties.map(s => s.bord)).not.toContain('S');
    expect(verifierCarte(monde.carte('pres.carte-2'))).toEqual([]);
  });

  it('une sortie forcée mène où elle le dit, et l\'on peut en revenir', () => {
    installerEssai(undefined, c => { carteDe(c, 'pres.carte-1').sorties = { O: 'pres.interieur' }; });
    expect(monde.voisine('pres.carte-1', 'O')).toBe('pres.interieur');
    expect(monde.voisine('pres.interieur', 'E')).toBe('pres.carte-1');
    expect(monde.carte('pres.interieur').sorties.map(s => [s.bord, s.vers])).toEqual([['E', 'pres.carte-1']]);
    // Une sortie vers une carte qui n'existe pas (encore) ferme le bord, et se signale
    installerEssai(undefined, c => { carteDe(c, 'pres.carte-1').sorties = { O: 'atlantide.carte-1' }; });
    expect(monde.voisine('pres.carte-1', 'O')).toBeNull();
    expect(graphe().alertes.join()).toContain('atlantide.carte-1');
  });

  it('la mer ne se quitte pas à pied, sauf si une sortie le dit', () => {
    installerEssai();
    for (const c of toutes().filter(k => k.zone === 'abyscuits')) for (const b of BORDS) { const v = monde.voisine(c.id, b); if (v) expect(monde.zoneDe(v).id).toBe('abyscuits'); }
    installerEssai(undefined, c => { carteDe(c, 'pres.carte-4').sorties = { O: 'abyscuits.carte-6' }; });
    expect(monde.voisine('pres.carte-4', 'O')).toBe('abyscuits.carte-6');
    expect(monde.voisine('abyscuits.carte-6', 'E')).toBe('pres.carte-4');
  });

  it('s\'ouvrent face à face : on sort d\'une carte où l\'on entre dans l\'autre', () => {
    installerEssai();
    for (const c of toutes().filter(k => k.coord && (k.coord[0] + k.coord[1]) % 2 === 0)) for (const s of monde.carte(c.id).sorties) {
      const la = monde.carte(s.vers).sorties.find(o => o.bord === OPPOSE[s.bord])!;
      expect(la.vers).toBe(c.id);
      expect(la.cases).toHaveLength(s.cases.length);
      // En haut et en bas on garde sa colonne à l'écran, à gauche et à droite sa rangée
      const long = ([x, y]: [number, number]) => (s.bord === 'N' || s.bord === 'S' ? x - y : x + y);
      s.cases.forEach((q, k) => expect(Math.abs(long(q) - long(la.cases[k]!)), `${c.id} ${s.bord}`).toBeLessThanOrEqual(2));
    }
  });
});

describe('un monde incomplet', () => {
  it('ferme les bords des zones absentes, et toutes ses cartes restent bonnes', () => {
    installerEssai(['pres', 'etal']);
    expect(toutes()).toHaveLength(2 * 14);
    expect(monde.voisine('pres.carte-6', 'E')).toBe('etal.carte-4');
    for (const [id, b] of [['pres.carte-3', 'N'], ['pres.carte-9', 'S'], ['pres.carte-4', 'O'], ['etal.carte-6', 'E'], ['etal.carte-8', 'S']] as const) expect(monde.voisine(id, b), `${id} ${b}`).toBeNull();
    for (const c of toutes()) expect(verifierCarte(monde.carte(c.id)), c.id).toEqual([]);
  });

  it('marche avec une seule zone, sous terre et sans la zone du dessus', () => {
    installerEssai(['patacombes']);
    for (const c of toutes()) expect(verifierCarte(monde.carte(c.id)), c.id).toEqual([]);
    expect(toutes().filter(c => c.role !== 'salle' && c.role !== 'boss' && c.role !== 'interieur').some(c => BORDS.some(b => monde.voisine(c.id, b)))).toBe(true);
  });

  it('oublie un passage vers une carte absente, et le signale', () => {
    installerEssai(['pres'], c => { c.zones.get('pres')!.passages.push({ id: 'vers-rien', moyen: 'barque', carte: 'pres.carte-2', vers: 'iles.carte-5', texte: 'Embarquer' }); });
    expect(monde.carte('pres.carte-2').passages).toEqual([]);
    expect(graphe().alertes.join()).toContain('vers-rien');
  });

  it('se remet à jour quand le contenu change', () => {
    installerEssai(['pres']);
    const avant = monde.carte('pres.carte-6');
    expect(monde.carte('pres.carte-6')).toBe(avant);
    installerEssai(['pres', 'etal']);
    expect(monde.voisine('pres.carte-6', 'E')).toBe('etal.carte-4');
    expect(monde.carte('pres.carte-6').sorties.map(s => s.bord)).toContain('E');
  });
});

describe('les passages du monde', () => {
  const compte = () => compteDe(20), ids = (carte: string) => monde.passages(compte(), carte).map(p => p.passage.id);

  it('ont leur retour, sauf à sens unique', () => {
    installerEssai();
    const aller = monde.passages(compte(), 'etal.carte-5').find(p => p.passage.id === 'patacombes-escalier')!;
    const retour = monde.passages(compte(), aller.passage.vers).find(p => p.passage.vers === 'etal.carte-5');
    expect(retour?.passage).toMatchObject({ id: 'patacombes-escalier.retour', moyen: 'escalier' });
    installerEssai(undefined, c => { for (const p of c.zones.get('pres')!.passages) p.sensUnique = true; });
    expect(ids('pres.interieur')).toEqual([]);
  });

  it('chaque village a son Four banal, et un seul par zone', () => {
    installerEssai();
    for (const z of new Set(toutes().map(c => c.zone))) {
      const fours = toutes().filter(c => c.zone === z).flatMap(c => graphe().noeuds.get(c.id)!.passages.filter(p => p.moyen === 'four-banal').map(() => c.role));
      expect(fours, z).toEqual(['village']);
    }
  });

  it('chaque donjon a sa porte, qui mène à sa première salle', () => {
    installerEssai();
    const portes = toutes().filter(c => c.role === 'entree-donjon');
    expect(portes).toHaveLength(27);
    for (const c of portes) expect(monde.passages(compte(), c.id).find(p => p.passage.moyen === 'porte')?.passage.vers, c.id).toBe(`${c.zone}.salle-1`);
  });

  it('un contenu sans faute ne donne aucune alerte', () => { installerEssai(); expect(graphe().alertes).toEqual([]); });
});

// Les textes calculés par l'interface : typographie, ardoise d'aperçu, barre de sorts, réponses d'un dialogue, ticket.
import { describe, expect, it } from 'vitest';
import type { ApercuDeplacement, ApercuSort, CaseBarre, CibleApercu } from '../../src/types/api';
import type { Condition, NoeudDialogue } from '../../src/types/contenu';
import type { Combattant } from '../../src/combat/types';
import { fr } from '../../src/ui/base/francais';
import { iconeReponse, reponsesMontrees } from '../../src/ui/base/reponses';
import { marque, ranger, texteRayon } from '../../src/ui/hud/cases';
import { texteApercu } from '../../src/ui/hud/texte-apercu';
import { partAvant, pointFaible, resumeCombat } from '../../src/ui/hud/ticket';

const INSECABLE = '\u00A0', FINE = '\u202F';

describe('fr', () => {
  it('met de vraies apostrophes et des espaces insécables', () => {
    expect(fr('C\'est cuit !')).toBe(`C’est cuit${FINE}!`);
    expect(fr('Il reste 3 CM et 12500 Blé')).toBe(`Il reste 3${INSECABLE}CM et 12500${INSECABLE}Blé`);
  });
  it('garde les coordonnées d\'un seul tenant, avec de vrais moins', () => {
    expect(fr('La Pointe-de-Brie (-3, 12)')).toBe(`La Pointe-de-Brie (−3,${INSECABLE}12)`);
    expect(fr('Rends-toi en [-1, -4], puis reviens (10 Blé, 2 pains)')).toBe(`Rends-toi en [−1,${INSECABLE}−4], puis reviens (10${INSECABLE}Blé, 2${INSECABLE}pains)`);
  });
  it('contracte les articles des noms propres, et eux seuls', () => {
    expect(fr('Parler à Le Compagnon du Tour')).toBe('Parler au Compagnon du Tour');
    expect(fr('Va à Les Sablés-d\'Olonne')).toBe('Va aux Sablés-d’Olonne');
    expect(fr('Le retour de Le Sphinx, le trésor de Les Halles')).toBe('Le retour du Sphinx, le trésor des Halles');
    expect(fr('Apprends à le cuire, puis parle à Léon')).toBe('Apprends à le cuire, puis parle à Léon');
  });
});

describe('l\'ardoise d\'aperçu', () => {
  const cible = (x: Partial<CibleApercu>): CibleApercu => ({ id: 'm1', nom: 'Moutarde', camp: 'monstres', allie: false, degats: null, soin: null, bouclier: null, tombe: null, effets: [], ...x });
  const sort = (x: Partial<ApercuSort>): ApercuSort => ({ ok: true, sortId: 's', case: [3, 3], zone: [], chanceMaitre: 0, cm: 3, cibles: [], poses: [], rebonds: [], eclatement: null, ...x });

  it('dit les dégâts, le coup de maître, la chute et les effets', () => {
    const t = texteApercu(sort({ chanceMaitre: 12, cibles: [cible({ degats: { min: 18, max: 24, maitreMin: 30, maitreMax: 36 }, tombe: 'possible', effets: [{ type: 'retrait', quoi: 'pas', n: 2, cible: 'm1' }] })] }), 'Coup de pétrin');
    expect(t).toMatchObject({ titre: 'Coup de pétrin', note: 'coup de maître 12 %' });
    expect(t.lignes).toHaveLength(1);
    expect(t.lignes[0]!.mots.map(m => [m.ton, m.texte])).toEqual([['degats', '−18 à −24'], ['maitre', '−30 à −36'], ['chute', 'peut tomber'], ['effet', '−2 Pas']]);
  });
  it('écrit une seule valeur quand il n\'y a pas de hasard, et annonce une chute sûre', () => {
    const [l] = texteApercu(sort({ cibles: [cible({ degats: { min: 9, max: 9, maitreMin: null, maitreMax: null }, tombe: 'sur' })] }), 'x').lignes;
    expect(l!.mots.map(m => m.texte)).toEqual(['−9', 'tombe !']);
  });
  it('donne la raison d\'un boss et ne montre jamais une ardoise vide', () => {
    expect(texteApercu(sort({ cibles: [cible({ raison: 'De face, rien ne le blesse' })] }), 'x').lignes[0]!.mots).toEqual([{ ton: 'note', texte: 'De face, rien ne le blesse' }]);
    expect(texteApercu(sort({}), 'x').lignes.map(l => l.nom)).toEqual(['Personne dans la zone']);
  });
  it('sépare ce qui frappe tout de suite de ce qui éclatera plus tard', () => {
    const degats = { min: 5, max: 7, maitreMin: null, maitreMax: null };
    const t = texteApercu(sort({ poses: [{ type: 'pose', quoi: 'fournee', tours: 2 }], eclatement: { zone: [], tours: 2, cibles: [cible({ degats })] } }), 'Fournée');
    expect(t.lignes.map(l => l.nom)).toEqual(['Fournée : éclate dans 2 tours', 'À l’éclatement, si personne ne bouge :', 'Moutarde']);
  });
  it('dit ce que coûte une marche, et ce que retient le Rideau', () => {
    const pas: ApercuDeplacement = { ok: true, case: [2, 2], cout: 2, chemin: [], pasRestants: 1, cmRestants: 6, perte: { cm: 1, pas: 0 }, rideau: [] }, t = texteApercu(pas, '');
    expect(t.note).toBe('il restera 1 Pas et 6 CM');
    expect(t.lignes.map(l => l.nom)).toEqual(['−2 Pas', 'Le Rideau te retient :']);
    expect(texteApercu({ ...pas, perte: { cm: 0, pas: 0 } }, '').lignes).toHaveLength(1);
  });
});

describe('la barre de sorts', () => {
  const c = (id: string, x: Partial<CaseBarre> = {}): CaseBarre => ({ id, nom: id, element: 'F', cm: 3, emplacement: 1, rang: 1, rayon: { min: 1, max: 1, modifiable: false }, disponible: true, raison: null, relance: 0, lancesCeTour: 0, parTour: 0, chanceMaitre: 0, ...x });

  it('commence par le Coup d\'outil, suit l\'ordre du joueur, puis garde le reste comme il vient', () => {
    const l = [c('a'), c('b'), c('outil', { emplacement: 0 }), c('c'), c('objet:1', { objet: { ref: 'pain', reste: 2 } })];
    expect(ranger(l, ['c', 'pain', 'a']).map(x => x.id)).toEqual(['outil', 'c', 'objet:1', 'a', 'b']);
    expect(l.map(x => x.id)).toEqual(['a', 'b', 'outil', 'c', 'objet:1']);
  });
  it('écrit sur chaque case ce qui la retient', () => {
    expect(marque(c('a', { relance: 2, lancesCeTour: 1, parTour: 1 }))).toEqual({ genre: 'relance', texte: '2' });
    expect(marque(c('a', { lancesCeTour: 1, parTour: 3 }))).toEqual({ genre: 'reste', texte: '2/3' });
    expect(marque(c('a', { objet: { ref: 'pain', reste: 4 } }))).toEqual({ genre: 'objet', texte: '× 4' });
    for (const raison of ['Déjà 3 posés : plafond atteint', 'Déjà 3 pièges posés', 'Plus de place pour un Commis']) expect(marque(c('a', { raison }))).toEqual({ genre: 'plein', texte: 'plein' });
    expect(marque(c('a', { raison: 'Il manque 2 CM' }))).toBeNull();
    expect(marque(c('a'))).toBeNull();
  });
  it('dit le Rayon en mots simples', () => {
    expect([[0, 0], [1, 1], [0, 1], [3, 3], [2, 6]].map(([min, max]) => texteRayon({ min: min!, max: max!, modifiable: false }))).toEqual(['sur soi', 'au contact', 'au contact', 'Rayon 3', 'Rayon 2 à 6']);
  });
});

describe('les réponses d\'un dialogue', () => {
  const noeud = (reponses: NoeudDialogue['reponses']): NoeudDialogue => ({ id: 'n', texte: '', reponses });
  const niveau: Condition = { type: 'niveau', min: 36 }, ble: Condition = { type: 'ble', min: 40 }, quete: Condition = { type: 'quete', quete: 'q', etat: 'faite' };
  /** Comme les systèmes : ils ne gardent que les réponses ouvertes, et en ajoutent une s'il n'en reste aucune. */
  const montrer = (brut: NoeudDialogue, vraies: Condition[] = []) => {
    const remplie = (c: Condition) => vraies.includes(c) || (c.type === 'niveau' && c.max === Infinity), ouvertes = brut.reponses.filter(r => !r.condition || remplie(r.condition));
    return reponsesMontrees(brut, noeud(ouvertes.length ? ouvertes : [{ texte: 'Continuer' }]), remplie, c => `il manque ${c.type}`);
  };

  it('grisent ce que le joueur peut encore réunir, et taisent ce qui gâcherait l\'histoire', () => {
    const l = montrer(noeud([{ texte: 'Tiens, 40 Blé.', condition: ble }, { texte: 'Le secret…', condition: quete }, { texte: 'Au revoir' }]));
    expect(l.map(r => [r.texte, r.raison])).toEqual([['Tiens, 40 Blé.', 'il manque ble'], ['Au revoir', null]]);
  });
  it('ne montrent qu\'une variante d\'une même phrase, celle qui est ouverte', () => {
    const l = montrer(noeud([{ texte: 'Je peux aider ?', vers: 'offre', condition: niveau }, { texte: 'Je peux aider ?', vers: 'plus-tard' }, { texte: 'Salut' }]));
    expect(l.map(r => [r.texte, r.vers, r.raison])).toEqual([['Je peux aider ?', 'plus-tard', null], ['Salut', null, null]]);
    const deux = montrer(noeud([{ texte: 'Tiens.', condition: ble }, { texte: 'Tiens.', vers: 'b', condition: niveau }, { texte: 'Salut' }]));
    expect(deux.map(r => [r.texte, r.raison])).toEqual([['Tiens.', 'il manque ble'], ['Salut', null]]);
  });
  it('laissent toujours une porte de sortie', () => {
    const l = montrer(noeud([{ texte: 'Tiens, 40 Blé.', condition: ble }]));
    expect(l.map(r => [r.texte, r.raison])).toEqual([['Tiens, 40 Blé.', 'il manque ble'], ['Continuer', null]]);
  });
  it('portent l\'icône de ce qu\'elles font', () => {
    expect(iconeReponse({ vers: null, actions: [{ type: 'boutique', boutique: 'b' }] })).toBe('menu-boutique');
    expect(iconeReponse({ vers: null, actions: [] })).toBe('menu-retour');
    expect(iconeReponse({ vers: 'suite', actions: [] })).toBe('menu-messages');
  });
});

describe('le ticket', () => {
  const monstre = (nom: string, max: number, vivant: boolean, conservation: Partial<Combattant['conservation']> = {}) => ({ genre: 'monstre', camp: 'monstres', nom, victuaillesMax: max, vivant, conservation: { F: 0, E: 0, T: 0, S: 0, C: 0, ...conservation } }) as unknown as Combattant;

  it('fait partir la jauge d\'XP de là où elle en était', () => {
    const xp = (n: number) => n * 100;
    expect(partAvant(250, 25, 2, xp)).toBeCloseTo(.25);
    expect(partAvant(320, 90, 2, xp)).toBeCloseTo(.3);
    expect(partAvant(10, 50, 2, xp)).toBe(0);
  });
  it('conseille contre le plus coriace encore debout, si quelque chose le gêne vraiment', () => {
    const l = [monstre('Petit', 50, true, { F: -30 }), monstre('Gros', 300, true, { E: -15, F: 10 }), monstre('Parti', 900, false, { T: -50 })];
    expect(pointFaible({ combattants: l })).toEqual({ nom: 'Gros', element: 'E' });
    expect(pointFaible({ combattants: [monstre('Lisse', 80, true, { F: -2 })] })).toBeNull();
    expect(pointFaible({ combattants: [] })).toBeNull();
  });
  it('résume le service', () => {
    const l = [monstre('a', 1, false), monstre('b', 1, false), monstre('c', 1, true)];
    expect(resumeCombat({ combattants: l.slice(0, 2), manche: 6, resultat: null }, true)).toBe('2 ennemis servis en 6 manches');
    expect(resumeCombat({ combattants: l, manche: 6, resultat: null }, false)).toBe('2 ennemis servis sur 3');
  });
});

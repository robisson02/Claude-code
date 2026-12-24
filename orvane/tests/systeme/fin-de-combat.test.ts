// La fin de combat, sur des combats joués pour de vrai par le moteur.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { systeme } from '../../src/systeme';
import { combat } from '../../src/combat';
import { E } from '../../src/combat/interne';
import { D } from '../../src/donnees';
import { monde } from '../../src/monde';
import type { Artisan, Compte } from '../../src/types/etat';
import { aller, clair, combattre, creer, donner, entendu, gagner, jouer, messages, preparer } from './contenu';

let compte: Compte, a: Artisan;
beforeEach(() => { compte = preparer(); a = creer(compte, { niveau: 5 }); });

describe('victoire', () => {
  it('donne l\'expérience et le Blé de l\'Addition, le butin, et garde les Victuailles restantes', () => {
    const { etat, r } = gagner(compte, { monstres: ['mulot', 'epi'], niveau: 2 });
    const addition = E(etat).resultat!.addition, ligne = r.parArtisan[a.id]!;
    expect(r.victoire).toBe(true);
    expect(ligne.xp).toBe(addition.xp[a.id]);
    expect(ligne.xp).toBeGreaterThan(0);
    expect(ligne.ble).toBe(addition.ble[a.id]);
    expect(a.ble).toBe(ligne.ble);
    expect(a.victuailles).toBe(combat.trouver(etat, a.id)!.victuailles);
    for (const o of addition.objets[a.id]!) expect(systeme.compter(a, o.objet)).toBeGreaterThanOrEqual(o.n);
    expect(systeme.compter(a, 'poil')).toBeGreaterThanOrEqual(1);
    expect(r.bestiaire.sort()).toEqual(['epi', 'mulot']);
    expect(compte.compteurs['monstres-vaincus']).toBe(2);
    expect(compte.compteurs.victoires).toBe(1);
    expect(entendu['combat:fin']).toHaveLength(1);
    expect(entendu['combat:fin']![0]!.resultat).toBe(r);
  });

  it('ne se compte qu\'une fois, même redemandée', () => {
    const { etat, contexte, r } = gagner(compte), avant = JSON.stringify(compte);
    expect(systeme.finDeCombat(compte, etat, contexte)).toBe(r);
    expect(JSON.stringify(compte)).toBe(avant);
    expect(entendu['combat:fin']).toHaveLength(1);
  });

  it('un combat qui n\'est pas fini ne rapporte rien, et compte normalement plus tard', () => {
    const { etat, contexte } = combattre(compte, { jouer: false }), avant = JSON.stringify(compte);
    const r = systeme.finDeCombat(compte, etat, contexte);
    expect(r).toMatchObject({ victoire: false, parArtisan: {}, bestiaire: [], quetes: [], succes: [], zoneLiberee: null, feve: null });
    expect(JSON.stringify(compte)).toBe(avant);
    jouer(etat);
    expect(systeme.finDeCombat(compte, etat, contexte).victoire).toBe(true);
  });

  it('suit le rythme choisi pour l\'expérience, pas pour le Blé', () => {
    const lent = gagner(compte, { niveau: 3 }).r.parArtisan[a.id]!;
    compte = preparer();
    a = creer(compte, { niveau: 5 });
    compte.options.rythmeXp = 8;
    const vite = gagner(compte, { niveau: 3 }).r.parArtisan[a.id]!;
    expect(vite.xp).toBe(8 * lent.xp);
    expect(vite.ble).toBe(lent.ble);
  });

  it('fait monter de plusieurs niveaux d\'un coup, avec les sorts et les points', () => {
    const b = creer(compte, { nom: 'Rapide' });
    systeme.definirBrigade(compte, [b.id]);
    compte.options.rythmeXp = 8;
    donner(b, 'pelle');
    const { r } = gagner(compte, { monstres: ['mulot', 'mulot', 'mulot', 'mulot'], pret: [0, 1, 2, 3].map(i => combat.instancierMonstre(D.monstre('mulot'), 10, `m${i}`, { victuailles: 0.02, degats: 0.01 })) });
    const l = r.parArtisan[b.id]!;
    expect(r.victoire).toBe(true);
    expect(l.niveaux).toBeGreaterThanOrEqual(2);
    expect(b.niveau).toBe(1 + l.niveaux);
    expect(l.pointsGagnes).toBe(5 * l.niveaux);
    expect(systeme.caracteristiques(b).capital.reste).toBe(l.pointsGagnes);
    expect(l.sortsGagnes.map(s => s.id)).toEqual(systeme.sortsConnus(b).flatMap(s => [...(s.debloque && s.base.niveau > 1 ? [s.base.id] : []), ...(s.declinaisonDebloquee ? [s.declinaison!.id] : [])]));
    expect(b.victuailles).toBe(systeme.caracteristiques(b).victuaillesMax);
    expect(entendu['niveau:gagne']!.at(-1)).toMatchObject({ id: b.id, niveau: b.niveau });
  });

  it('au niveau 200, plus d\'expérience mais toujours le butin', () => {
    const b = creer(compte, { nom: 'Maître', niveau: 200 });
    systeme.definirBrigade(compte, [b.id]);
    const xp = b.xp, { r } = gagner(compte, { niveau: 10 });
    expect(r.parArtisan[b.id]).toMatchObject({ xp: 0, niveaux: 0, pointsGagnes: 0 });
    expect(b.niveau).toBe(200);
    expect(b.xp).toBe(xp);
    expect(systeme.compter(b, 'poil')).toBeGreaterThan(0);
  });

  it('retire du sac les objets utilisés pendant le combat', () => {
    const { etat, contexte } = combattre(compte, { jouer: false });
    expect(systeme.compter(a, 'pain-de-route')).toBe(3);
    E(etat).combattants.find(c => c.id === a.id)!.interne.objetsUtilises['pain-de-route'] = 2;
    jouer(etat);
    const utilises = E(etat).combattants.find(c => c.id === a.id)!.interne.objetsUtilises['pain-de-route']!;
    systeme.finDeCombat(compte, etat, contexte);
    expect(systeme.compter(a, 'pain-de-route')).toBe(Math.max(0, 3 - utilises));
  });

  it('prévient le monde qu\'un groupe est tombé, seulement en cas de victoire', () => {
    const vaincu = vi.spyOn(monde, 'groupeVaincu').mockImplementation(() => {});
    gagner(compte, { contexte: { groupe: 'g1' } });
    expect(vaincu).toHaveBeenCalledWith(compte, 'prairie.champ', 'g1');
    vaincu.mockClear();
    const { etat, contexte } = combattre(compte, { jouer: false, contexte: { groupe: 'g2' } });
    combat.commencer(etat);
    combat.abandonner(etat, a.id);
    expect(systeme.finDeCombat(compte, etat, contexte).victoire).toBe(false);
    expect(vaincu).not.toHaveBeenCalled();
  });

  it('partage entre les artisans de la brigade, chacun sa ligne', () => {
    const b = creer(compte, { nom: 'Praline', classe: 'patissorcier', niveau: 5 });
    systeme.definirBrigade(compte, [a.id, b.id]);
    const { etat, r } = gagner(compte, { monstres: ['mulot', 'mulot'], niveau: 3 }), x = E(etat).resultat!.addition;
    expect(Object.keys(r.parArtisan).sort()).toEqual([a.id, b.id].sort());
    for (const y of [a, b]) expect(r.parArtisan[y.id]).toMatchObject({ xp: x.xp[y.id], ble: x.ble[y.id] });
  });
});

describe('objets de quête et pièces uniques', () => {
  it('les objets de quête ne tombent que pour qui les cherche, et jamais en trop', () => {
    gagner(compte);
    expect(systeme.compter(a, 'oreille')).toBe(0);
    expect(systeme.accepterQuete(compte, a, 'q-rapporter').ok).toBe(true);
    const { r } = gagner(compte, { monstres: ['mulot', 'mulot', 'mulot', 'mulot'].slice(0, 3), graine: 3 });
    expect(r.victoire).toBe(true);
    expect(systeme.compter(a, 'oreille')).toBe(2);
    expect(r.quetes).toContain('q-rapporter');
    gagner(compte, { graine: 4 });
    expect(systeme.compter(a, 'oreille')).toBe(2);
  });
  it('un objet de quête ne se refuse jamais deux combats de suite', () => {
    const compte = preparer(), a = creer(compte), butin = D.monstre('mulot').butin.find(b => b.objet === 'oreille')!, avant = butin.taux;
    systeme.accepterQuete(compte, a, 'q-rapporter');
    butin.taux = 0;
    try {
      gagner(compte); expect(systeme.compter(a, 'oreille'), 'premier combat : pas de chance').toBe(0);
      gagner(compte); expect(systeme.compter(a, 'oreille'), 'deuxième : il tombe').toBe(1);
      gagner(compte); expect(systeme.compter(a, 'oreille')).toBe(1);
      gagner(compte); expect(systeme.compter(a, 'oreille')).toBe(2);
      gagner(compte); gagner(compte); expect(systeme.compter(a, 'oreille'), 'la quête a son compte').toBe(2);
    } finally { butin.taux = avant; }
  });

  it('une pièce unique ne tombe qu\'une fois par artisan, même portée', () => {
    gagner(compte, { monstres: ['mulot', 'mulot'] });
    expect(systeme.compter(a, 'mulotin')).toBe(1);
    const uid = a.sac.find(o => o.ref === 'mulotin')!.uid;
    expect(systeme.equiper(a, uid).ok).toBe(true);
    gagner(compte, { graine: 11 });
    expect(systeme.compter(a, 'mulotin')).toBe(0);
    expect(a.equipement.mascotte?.ref).toBe('mulotin');
  });

  it('fait avancer les quêtes de chasse et les annonce dans le résultat', () => {
    for (const q of ['q-tuer', 'q-famille', 'q-groupe']) expect(systeme.accepterQuete(compte, a, q).ok).toBe(true);
    const { r } = gagner(compte, { monstres: ['mulot', 'mulot'], niveau: 1 });
    expect(r.quetes.sort()).toEqual(['q-famille', 'q-groupe', 'q-tuer']);
    expect(systeme.progression(a, 'q-tuer')!.objectifs[0]).toMatchObject({ fait: 2, total: 3 });
    expect(systeme.progression(a, 'q-famille')!.complete).toBe(true);
    expect(systeme.progression(a, 'q-groupe')!.objectifs[0]).toMatchObject({ fait: 1, total: 2 });
  });
});

describe('défaite', () => {
  /** Des monstres bien trop forts. */
  const perdre = (o: Parameters<typeof combattre>[1] = {}) => gagner(compte, { pret: [combat.instancierMonstre(D.monstre('mulot'), 10, 'brute', { victuailles: 50, degats: 50 })], ...o });

  it('la brigade se réveille au four avec 1 Victuaille, sans rien perdre', () => {
    donner(a, 'meule', 3);
    a.ble = 77;
    aller(a, 'prairie.champ', [2, 2]);
    const sac = structuredClone(a.sac), equipement = structuredClone(a.equipement), { etat, r } = perdre();
    const utilises = E(etat).combattants.find(c => c.id === a.id)!.interne.objetsUtilises['pain-de-route'] ?? 0;
    expect(r.victoire).toBe(false);
    expect(a.victuailles).toBe(1);
    expect(a.position.carte).toBe('prairie.village');
    expect(a.sac.filter(o => o.ref !== 'pain-de-route')).toEqual(sac.filter(o => o.ref !== 'pain-de-route'));
    expect(systeme.compter(a, 'pain-de-route')).toBe(3 - utilises);
    expect(a.equipement).toEqual(equipement);
    expect(a.ble).toBe(77 + r.parArtisan[a.id]!.ble);
    expect(r.parArtisan[a.id]!.objets).toEqual([]);
    expect(compte.compteurs.defaites).toBe(1);
    expect(compte.compteurs['monstres-vaincus']).toBeUndefined();
    expect(r.bestiaire).toEqual(['mulot']);
  });

  it('au repos, les Victuailles remontent avec le temps de jeu', () => {
    perdre();
    const max = systeme.caracteristiques(a).victuaillesMax;
    systeme.avancerTemps(compte, 1);
    systeme.avancerTemps(compte, 600);
    expect(a.victuailles).toBe(max);
  });

  it('un équipier hors du combat rentre avec les autres ; un artisan hors brigade ne bouge pas', () => {
    const b = creer(compte, { nom: 'Praline', classe: 'patissorcier' }), c = creer(compte, { nom: 'Loin' });
    aller(c, 'caverne.camp', [1, 1]);
    systeme.definirBrigade(compte, [a.id, b.id]);
    aller(c, 'caverne.camp', [1, 1]);
    aller(b, 'prairie.champ', [3, 3]);
    perdre();
    expect(b.position.carte).toBe('prairie.village');
    expect(c.position.carte).toBe('caverne.camp');
    expect(c.victuailles).toBe(systeme.caracteristiques(c).victuaillesMax);
  });

  it('l\'abandon ne donne rien', () => {
    const { etat, contexte } = combattre(compte, { jouer: false }), xp = a.xp;
    combat.commencer(etat);
    combat.abandonner(etat, a.id);
    const r = systeme.finDeCombat(compte, etat, contexte);
    expect(r.parArtisan[a.id]).toEqual({ xp: 0, ble: 0, objets: [], niveaux: 0, sortsGagnes: [], pointsGagnes: 0 });
    expect(a.xp).toBe(xp);
    expect(a.victuailles).toBe(1);
  });

  it('perdre le combat d\'entraînement du didacticiel ne coûte rien', () => {
    aller(a, 'prairie.champ', [2, 2]);
    const { r } = perdre({ contexte: { special: 'didacticiel' } });
    expect(r.victoire).toBe(false);
    expect(a.victuailles).toBe(systeme.caracteristiques(a).victuaillesMax);
    expect(systeme.compter(a, 'pain-de-route')).toBe(3);
    expect(a.position.carte).toBe('prairie.champ');
  });
});

describe('boss et donjon', () => {
  /** Un boss presque vaincu, pour des combats courts. */
  const petitBoss = (id = 'meunier') => [combat.instancierMonstre(D.boss(id), D.boss(id).niveaux[0], id, { victuailles: 0.05, degats: 0.01 })];
  const auBoss = (o: Parameters<typeof combattre>[1] = {}, difficulte = 0) => {
    compte.monde.donjonEnCours = { donjon: 'moulin', salle: 3, difficulte, artisans: compte.brigade };
    return gagner(compte, { pret: petitBoss(), contexte: { carteId: 'prairie.moulin-boss', donjon: { id: 'moulin', salle: 3, difficulte }, boss: 'meunier' }, ...o });
  };

  it('premier passage : objets, Blé, Fève, titre, une pièce du boss garantie ; la zone est libérée', () => {
    const ble = a.ble, { etat, r } = auBoss();
    expect(r.victoire).toBe(true);
    const l = r.parArtisan[a.id]!, recus = l.objets.map(o => o.ref);
    expect(recus).toContain('soupe');
    expect(systeme.compter(a, 'soupe')).toBe(2);
    expect(recus).toContain('meule');
    expect(recus.filter(x => x === 'toque-meunier' || x === 'tablier-meunier')).toHaveLength(1);
    expect(r.feve).toBe('feve-terroir');
    expect(systeme.compter(a, 'feve-terroir')).toBe(1);
    expect(a.ble - ble).toBe(E(etat).resultat!.addition.ble[a.id]! + 100);
    expect(r.zoneLiberee).toBe('prairie');
    expect(entendu['zone:liberee']).toEqual([{ zone: 'prairie' }]);
    expect(compte.monde.donjonsFinis.moulin).toMatchObject({ fois: 1, meilleurDifficulte: 0 });
    expect(messages().some(m => m.includes('Meunier d\'honneur'))).toBe(true);
    expect(systeme.titres(compte, a)).toContain('Meunier d\'honneur');
    expect(r.succes.map(s => s.id)).toContain('s-zone');
  });

  it('deuxième passage : le butin seul, et la zone ne se libère pas deux fois', () => {
    auBoss();
    const { etat, r } = auBoss({ graine: 9 });
    expect(r.victoire).toBe(true);
    expect(r.zoneLiberee).toBeNull();
    expect(r.feve).toBeNull();
    expect(r.parArtisan[a.id]!.objets.map(o => o.ref).filter(x => x !== 'meule' && x !== 'farine')).toEqual([]);
    expect(r.parArtisan[a.id]!.ble).toBe(E(etat).resultat!.addition.ble[a.id]);
    expect(compte.monde.donjonsFinis.moulin!.fois).toBe(2);
    expect(entendu['zone:liberee']).toHaveLength(1);
  });

  it('chaque artisan a son premier passage ; la pièce garantie en est une qu\'il n\'a pas', () => {
    auBoss();
    const b = creer(compte, { nom: 'Praline', classe: 'patissorcier', niveau: 5 });
    donner(b, 'toque-meunier');
    systeme.definirBrigade(compte, [a.id, b.id]);
    const { r } = auBoss({ graine: 5 });
    expect(r.parArtisan[b.id]!.objets.map(o => o.ref)).toContain('tablier-meunier');
    expect(r.parArtisan[a.id]!.objets.map(o => o.ref)).not.toContain('soupe');
    expect(r.feve).toBe('feve-terroir');
  });

  it('une zone à deux donjons se libère au second', () => {
    const { r } = gagner(compte, { pret: petitBoss('foreur'), contexte: { carteId: 'caverne.puits-boss', donjon: { id: 'puits', salle: 3, difficulte: 0 }, boss: 'foreur' } });
    expect(r.victoire).toBe(true);
    expect(r.zoneLiberee).toBeNull();
    const autre = gagner(compte, { pret: petitBoss('fondeur'), contexte: { carteId: 'caverne.fournaise-boss', donjon: { id: 'fournaise', salle: 3, difficulte: 0 }, boss: 'fondeur' } });
    expect(autre.r.zoneLiberee).toBe('caverne');
  });

  it('une victoire dans une salle avance d\'une salle, une défaite garde la progression', () => {
    donner(a, 'cle-moulin');
    expect(systeme.entrerDonjon(compte, 'moulin', 0).ok).toBe(true);
    const c = systeme.combatDonjon(compte)!;
    gagner(compte, { pret: c.monstres.map(m => ({ ...m, victuailles: 1 })), contexte: c.contexte });
    expect(compte.monde.donjonEnCours).toMatchObject({ donjon: 'moulin', salle: 1 });
    expect(systeme.salleSuivante(compte)).toEqual({ type: 'salle', salle: 1 });
    gagner(compte, { pret: [combat.instancierMonstre(D.monstre('mulot'), 10, 'brute', { victuailles: 50, degats: 50 })], contexte: systeme.combatDonjon(compte)!.contexte });
    expect(compte.monde.donjonEnCours).toMatchObject({ donjon: 'moulin', salle: 1 });
    expect(a.position.carte).toBe('prairie.village');
    expect(systeme.compter(a, 'cle-moulin')).toBe(0);
    expect(systeme.entrerDonjon(compte, 'moulin', 0).ok).toBe(true);
    expect(a.position.carte).toBe('prairie.moulin-2');
  });

  it('juge les défis d\'après le combat', () => {
    const { r } = auBoss();
    expect(r.victoire).toBe(true);
    const tenus = compte.monde.donjonsFinis.moulin!.defis;
    for (const d of ['rapide', 'debout', 'solo', 'petit']) expect(tenus).toContain(d);
    for (const d of ['commande', 'secret']) expect(tenus).not.toContain(d);
    expect(compte.compteurs.defis).toBe(tenus.length);
    expect(r.succes.map(s => s.id)).toContain('s-defi');
  });

  it('compte aussi les défis d\'un boss sans donjon, et ne les annonce qu\'une fois', () => {
    const seul = () => gagner(compte, { pret: [combat.instancierMonstre(D.boss('meunier'), 8, 'meunier-1', { victuailles: 0.01, degats: 0.01 })], contexte: { boss: 'meunier' } }).r;
    expect(seul().victoire).toBe(true);
    expect(compte.compteurs).toMatchObject({ 'defi:meunier:rapide': 1, 'defi:meunier:debout': 1, 'defi:meunier:solo': 1 });
    expect(compte.compteurs['defi:meunier:secret']).toBeUndefined();
    expect(compte.monde.donjonsFinis).toEqual({});
    expect(compte.monde.zonesLiberees).toEqual({});
    const dits = messages().filter(t => t.startsWith('Défi réussi')).length, comptes = compte.compteurs.defis;
    expect(dits).toBe(comptes);
    seul();
    expect(compte.compteurs['defi:meunier:rapide']).toBe(2);
    expect(messages().filter(t => t.startsWith('Défi réussi'))).toHaveLength(dits);
    expect(compte.compteurs.defis).toBe(comptes);
  });

  it('le Service du soir rapporte plus d\'expérience et de Blé', () => {
    auBoss();
    const { etat, r } = auBoss({ graine: 9 }, 2), x = E(etat).resultat!.addition;
    expect(r.parArtisan[a.id]!.xp).toBe(Math.round(x.xp[a.id]! * 1.3));
    expect(r.parArtisan[a.id]!.ble).toBe(Math.round(x.ble[a.id]! * 1.3));
    expect(compte.monde.donjonsFinis.moulin!.meilleurDifficulte).toBe(2);
  });

  it('un contenu disparu en plein combat ne casse rien', () => {
    const { etat, contexte } = combattre(compte, { pret: petitBoss(), contexte: { carteId: 'zone-perdue.carte', donjon: { id: 'donjon-perdu', salle: 0, difficulte: 0 }, boss: 'boss-perdu' } });
    const r = systeme.finDeCombat(compte, etat, contexte);
    expect(r.victoire).toBe(true);
    expect(r.parArtisan[a.id]!.xp).toBeGreaterThan(0);
    expect(r.zoneLiberee).toBeNull();
    expect(clair(JSON.stringify(r))).not.toContain('NaN');
  });
});

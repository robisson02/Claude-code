// L'aventure : quêtes, dialogues, donjons, succès, voyages, temps qui passe, conditions du contenu.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { systeme } from '../../src/systeme';
import { D, installer } from '../../src/donnees';
import { construire } from '../../src/donnees/charge';
import { monde } from '../../src/monde';
import type { EvenementJeu } from '../../src/types/api';
import type { ActionDialogue, Condition, DialogueDef } from '../../src/types/contenu';
import type { Artisan, Compte } from '../../src/types/etat';
import { aller, clair, creer, donner, entendu, fichiers, messages, ok, preparer, refus } from './contenu';

let compte: Compte, a: Artisan;
beforeEach(() => { compte = preparer(); a = creer(compte); });
const JOURNEE = 1440;
const accepter = (...ids: string[]) => { for (const id of ids) ok(systeme.accepterQuete(compte, a, id)); };
const objectif = (id: string, i = 0) => { const o = systeme.progression(a, id)!.objectifs[i]!; return [o.fait, o.total]; };
const parler = (pnj: string, qui = a) => systeme.dialogue(compte, qui, D.pnj(pnj));
/** Choisit la réponse dont le texte correspond, comme le fait l'écran. */
function repondre(d: DialogueDef, noeud: string | undefined, motif: RegExp, qui = a) {
  const n = systeme.noeudDialogue(compte, qui, d, noeud)!, r = n.reponses.find(x => motif.test(clair(x.texte)));
  if (!r) throw new Error(`Pas de réponse ${motif} parmi : ${n.reponses.map(x => x.texte).join(' | ')}`);
  return { vers: r.vers, ...(r.actions ? systeme.executer(compte, qui, r.actions) : { effets: [] as ActionDialogue[], textes: [] as string[], refuse: false }) };
}

describe('objectifs de quête, un par sorte', () => {
  const signaler = (e: EvenementJeu) => systeme.signaler(compte, e);
  const cas: [string, () => unknown, number, number][] = [
    ['q-tuer', () => { signaler({ type: 'monstre-vaincu', monstre: 'epi', n: 5 }); signaler({ type: 'monstre-vaincu', monstre: 'mulot', n: 2 }); }, 2, 3],
    ['q-famille', () => { signaler({ type: 'monstre-vaincu', monstre: 'epi', n: 1 }); signaler({ type: 'monstre-vaincu', monstre: 'taupe', n: 1 }); }, 1, 2],
    ['q-groupe', () => { signaler({ type: 'groupe-vaincu', zone: 'caverne' }); signaler({ type: 'groupe-vaincu', zone: 'prairie' }); }, 1, 2],
    ['q-boss', () => { signaler({ type: 'boss-vaincu', boss: 'foreur', zone: 'caverne' }); signaler({ type: 'boss-vaincu', boss: 'meunier', zone: 'prairie' }); }, 1, 1],
    ['q-donjon', () => { signaler({ type: 'donjon-fini', donjon: 'puits', difficulte: 0 }); signaler({ type: 'donjon-fini', donjon: 'moulin', difficulte: 0 }); }, 1, 1],
    ['q-parler', () => { parler('boulanger'); parler('marchande'); }, 1, 1],
    ['q-visiter', () => ok(systeme.arriver(compte, { carte: 'prairie.champ' })), 1, 1],
    ['q-recolter', () => { signaler({ type: 'recolte', ressource: 'sel-gris', metier: 'saunier', n: 3 }); signaler({ type: 'recolte', ressource: 'ble-mur', metier: 'moissonneur', n: 1 }); }, 1, 2],
    ['q-fabriquer', () => { donner(a, 'farine', 2); ok(systeme.fabriquer(compte, a, 'fournee', 1)); }, 2, 4],
    ['q-voyager', () => { a.ble = 1000; ok(systeme.allumerFour(compte, 'prairie.village')); ok(systeme.allumerFour(compte, 'caverne.camp')); ok(systeme.voyagerParFour(compte, 'caverne.camp')); }, 1, 1],
    ['q-equiper', () => { for (const x of ['toque-paille', 'sabots-paille', 'bague-paille']) ok(systeme.equiper(a, donner(a, x)[0]!)); }, 1, 1],
    ['q-niveau', () => systeme.gagnerXp(compte, a, systeme.xpNiveau(4)), 4, 6],
    ['q-commande', () => signaler({ type: 'commande-reussie', commande: 'fait-minute' }), 1, 1],
    ['q-vendre', () => ok(systeme.vendre(compte, a, donner(a, 'farine', 5)[0]!, 3)), 1, 2],
    ['q-acheter', () => { a.ble = 500; ok(systeme.acheter(compte, a, 'epicerie', 'pain-de-route', 1)); }, 1, 1],
    ['q-livrer', () => { signaler({ type: 'compteur', compteur: 'achats', n: 1 }); signaler({ type: 'compteur', compteur: 'commandes-du-jour', n: 1 }); }, 1, 1],
    ['q-concours', () => signaler({ type: 'compteur', compteur: 'concours-matchs', n: 1 }), 1, 1]
  ];
  it.each(cas)('%s', (id, faire, fait, total) => {
    if (systeme.empechementQuete(compte, a, D.quete(id))) a.niveau = 5;
    accepter(id);
    const debut = objectif(id);
    faire();
    expect(objectif(id)).toEqual([fait, total]);
    expect(debut[0]).toBeLessThan(fait);
    const p = systeme.progression(a, id)!;
    expect(p.objectifs[0]!.texte.length).toBeGreaterThan(5);
    expect(clair(p.objectifs[0]!.texte)).not.toMatch(/undefined|…|NaN/);
    expect(p.complete).toBe(fait >= total);
    expect(entendu['quete:change']!.flatMap(q => q.quetes)).toContain(id);
  });
  it('rapporter : compte ce qu\'on porte, et ne le prend qu\'en le remettant', () => {
    accepter('q-rapporter');
    donner(a, 'oreille');
    expect(objectif('q-rapporter')).toEqual([1, 2]);
    parler('boulanger');
    expect(systeme.compter(a, 'oreille'), 'pas à moitié').toBe(1);
    donner(a, 'oreille');
    expect(systeme.marqueurPnj(compte, a, 'boulanger')).toBe('a-rendre');
    expect(systeme.quetesARendre(a, 'boulanger').map(q => q.id)).toEqual(['q-rapporter']);
    parler('boulanger');
    expect(systeme.compter(a, 'oreille')).toBe(0);
    expect(objectif('q-rapporter')).toEqual([2, 2]);
    ok(systeme.terminerQuete(compte, a, 'q-rapporter'));
    expect(systeme.compter(a, 'oreille')).toBe(0);
  });
  it('des événements fous ne cassent rien', () => {
    accepter('q-tuer');
    for (const n of [NaN, -5, Infinity]) signaler({ type: 'monstre-vaincu', monstre: 'mulot', n });
    signaler({ type: 'monstre-vaincu', monstre: 'licorne', n: 2 });
    signaler({ type: 'inconnu' } as never);
    expect(objectif('q-tuer')[0]).toBe(0);
    expect(Object.values(compte.compteurs).every(Number.isFinite)).toBe(true);
  });
});

describe('quêtes', () => {
  it('se proposent par PNJ, selon le niveau et les préalables, l\'histoire d\'abord', () => {
    const l = systeme.quetesProposees(compte, a, 'boulanger').map(q => q.id);
    expect(l[0]).toBe('q-principale');
    expect(l).not.toContain('q-suite');
    expect(systeme.quetesProposees(compte, a, 'marchande').map(q => q.id)).toEqual(['q-jour']);
    expect(refus(systeme.accepterQuete(compte, a, 'q-haute'))).toMatch(/niveau 47/);
    expect(clair(refus(systeme.accepterQuete(compte, a, 'q-suite')))).toMatch(/La Reconquête/);
    expect(refus(systeme.accepterQuete(compte, a, 'perdue'))).toMatch(/n'existe plus/);
    accepter('q-tuer');
    expect(refus(systeme.accepterQuete(compte, a, 'q-tuer'))).toMatch(/déjà/);
  });
  it('une quête de classe est réservée à sa classe et à son niveau', () => {
    expect(refus(systeme.accepterQuete(compte, a, 'q-chef'))).toMatch(/niveau 200/);
    const b = creer(compte, { nom: 'Praline', classe: 'patissorcier', niveau: 200 });
    expect(refus(systeme.accepterQuete(compte, b, 'q-chef'))).toMatch(/Levainqueur/);
  });
  it('avance d\'étape en étape, puis se rend une seule fois, avec le choix', () => {
    accepter('q-principale');
    expect(a.queteSuivie).toBe('q-principale');
    parler('marchande');
    expect(systeme.progression(a, 'q-principale')!.etape.id).toBe('chasser');
    systeme.signaler(compte, { type: 'monstre-vaincu', monstre: 'mulot', n: 5 });
    expect(objectif('q-principale')).toEqual([2, 2]);
    systeme.signaler(compte, { type: 'groupe-vaincu', zone: 'prairie' });
    expect(systeme.progression(a, 'q-principale')!.etape.id).toBe('finir');
    expect(refus(systeme.terminerQuete(compte, a, 'q-principale'))).toMatch(/pas encore finie/);
    parler('boulanger');
    expect(refus(systeme.terminerQuete(compte, a, 'q-principale'))).toMatch(/récompense/);
    expect(refus(systeme.terminerQuete(compte, a, 'q-principale', 'farine'))).toMatch(/récompense/);
    ok(systeme.terminerQuete(compte, a, 'q-principale', 'sabots-paille'));
    expect(a.ble).toBe(50);
    expect(a.xp).toBe(100);
    expect(systeme.compter(a, 'farine')).toBe(5);
    // Rien aux pieds : la récompense s'y met toute seule
    expect([a.equipement.sabots?.ref, systeme.compter(a, 'sabots-paille'), systeme.compter(a, 'toque-paille')]).toEqual(['sabots-paille', 0, 0]);
    expect(systeme.titres(compte, a)).toEqual(['Ami du fournil']);
    // L'interface fait un bruit à chaque pas : prise, trois étapes remplies, finie.
    expect(entendu['quete:pas']!.map(q => q.pas)).toEqual(['prise', 'etape', 'etape', 'etape', 'finie']);
    const avant = JSON.stringify(compte);
    expect(refus(systeme.terminerQuete(compte, a, 'q-principale', 'toque-paille'))).toMatch(/déjà rendu/);
    expect(JSON.stringify(compte)).toBe(avant);
    expect(systeme.quetesProposees(compte, a, 'boulanger').map(q => q.id)).toContain('q-suite');
  });
  it('se finit seule quand personne ne l\'attend', () => {
    accepter('q-seule');
    systeme.signaler(compte, { type: 'monstre-vaincu', monstre: 'epi', n: 1 });
    expect(a.quetes['q-seule']!.etat).toBe('faite');
    expect(a.xp).toBe(20);
    expect(messages().some(m => /Quête terminée/.test(m))).toBe(true);
    expect(entendu['quete:pas']!.at(-1)).toEqual({ quete: 'q-seule', pas: 'finie' });
  });
  it('une quête du jour revient le lendemain, en temps de jeu', () => {
    accepter('q-jour');
    systeme.signaler(compte, { type: 'recolte', ressource: 'ble-mur', metier: 'moissonneur', n: 1 });
    ok(systeme.terminerQuete(compte, a, 'q-jour'));
    expect(refus(systeme.accepterQuete(compte, a, 'q-jour'))).toMatch(/demain/);
    compte.monde.temps += JOURNEE;
    ok(systeme.accepterQuete(compte, a, 'q-jour'));
    expect(objectif('q-jour')).toEqual([0, 1]);
  });
  it('s\'abandonne, sauf l\'histoire ; la quête suivie passe à une autre', () => {
    accepter('q-tuer', 'q-principale');
    expect(refus(systeme.abandonnerQuete(a, 'q-principale'))).toMatch(/principale/);
    ok(systeme.abandonnerQuete(a, 'q-tuer'));
    expect(a.queteSuivie).toBe('q-principale');
    expect(refus(systeme.abandonnerQuete(a, 'q-tuer'))).toMatch(/pas en cours/);
    ok(systeme.suivreQuete(a, null));
    expect(a.queteSuivie).toBeUndefined();
  });
  it('une quête dont le contenu a disparu dort sans gêner', () => {
    accepter('q-tuer', 'q-famille');
    const f = fichiers();
    f['zones/prairie/quetes.json'] = (f['zones/prairie/quetes.json'] as { id: string }[]).filter(q => q.id !== 'q-tuer');
    installer(construire(f));
    systeme.signaler(compte, { type: 'monstre-vaincu', monstre: 'mulot', n: 1 });
    expect(systeme.progression(a, 'q-tuer')).toBeNull();
    expect(refus(systeme.terminerQuete(compte, a, 'q-tuer'))).toMatch(/n'existe plus/);
    expect(systeme.quetesEnCours(a).map(q => q.id)).toEqual(['q-famille']);
    expect(objectif('q-famille')).toEqual([1, 2]);
    parler('boulanger');
  });
  it('la brigade avance ensemble, mais chacun sa récolte', () => {
    const b = creer(compte, { nom: 'Praline', classe: 'patissorcier' });
    ok(systeme.definirBrigade(compte, [a.id, b.id]));
    for (const x of [a, b]) for (const q of ['q-tuer', 'q-recolter']) ok(systeme.accepterQuete(compte, x, q));
    systeme.signaler(compte, { type: 'monstre-vaincu', monstre: 'mulot', n: 3 });
    systeme.signaler(compte, { type: 'recolte', ressource: 'ble-mur', metier: 'moissonneur', n: 2 });
    expect(systeme.progression(b, 'q-tuer')!.complete).toBe(true);
    expect(systeme.progression(b, 'q-recolter')!.complete).toBe(false);
    expect(compte.compteurs['monstres-vaincus']).toBe(3);
  });
});

describe('dialogues', () => {
  it('ouvre par la bonne entrée, avec les réponses possibles seulement', () => {
    const d = parler('boulanger'), n = systeme.noeudDialogue(compte, a, d)!;
    expect(n.texte).toBe('Bonjour !');
    expect(n.reponses.map(r => r.texte)).toContain('Je suis levainqueur.');
    const b = creer(compte, { nom: 'Praline', classe: 'patissorcier' });
    expect(systeme.noeudDialogue(compte, b, parler('boulanger', b))!.reponses.map(r => r.texte)).not.toContain('Je suis levainqueur.');
    compte.monde.zonesLiberees.prairie = true;
    const l = systeme.noeudDialogue(compte, a, parler('boulanger'))!;
    expect(l.texte).toBe('Le village revit !');
    expect(l.reponses.length).toBeGreaterThan(0);
  });
  it('un PNJ sans dialogue écrit parle quand même', () => {
    expect(systeme.noeudDialogue(compte, a, parler('mineur'))!.reponses.length).toBeGreaterThan(0);
  });
  it('propose les quêtes, les prend, les rend avec le choix de la récompense', () => {
    let d = parler('boulanger');
    const { vers } = repondre(d, undefined, /La Reconquête/);
    expect(systeme.noeudDialogue(compte, a, d, vers)!.texte).toBe('Résumé de q-principale.');
    expect(repondre(d, vers, /J'accepte/).textes.map(clair)).toEqual(['Nouvelle quête : « La Reconquête »']);
    expect(repondre(d, vers, /J'accepte/).refuse, 'double appui').toBe(true);
    parler('marchande');
    systeme.signaler(compte, { type: 'monstre-vaincu', monstre: 'mulot', n: 2 });
    systeme.signaler(compte, { type: 'groupe-vaincu', zone: 'prairie' });
    d = parler('boulanger');
    const rendre = repondre(d, undefined, /C'est fait : La Reconquête/).vers;
    expect(clair(systeme.noeudDialogue(compte, a, d, rendre)!.texte)).toMatch(/100 XP, 50 Blé, 5 × farine.*un objet au choix/);
    const choix = repondre(d, rendre, /Avec plaisir/).vers;
    expect(systeme.noeudDialogue(compte, a, d, choix)!.reponses.map(r => r.texte)).toEqual(['toque paille', 'sabots paille']);
    const fin = repondre(d, choix, /toque/);
    expect(fin.refuse).toBe(false);
    expect(fin.effets).toEqual([{ type: 'fin' }]);
    expect(fin.textes.map(clair).join(' ')).toContain('Aussitôt dit, aussitôt porté !');
    expect([a.equipement.toque?.ref, systeme.compter(a, 'toque-paille')]).toEqual(['toque-paille', 0]);
    expect(a.ble).toBe(50);
    expect(repondre(d, choix, /sabots/).refuse, 'double validation').toBe(true);
    expect(systeme.compter(a, 'sabots-paille')).toBe(0);
    expect(a.ble).toBe(50);
  });
  it('les actions se font toutes ou pas du tout', () => {
    donner(a, 'farine', 2);
    a.ble = 3;
    const r = repondre(parler('boulanger'), undefined, /fournée/);
    expect(r.refuse).toBe(true);
    expect(clair(r.textes[0])).toMatch(/Il te manque : 2 Blé/);
    expect(systeme.compter(a, 'farine')).toBe(2);
    a.ble = 12;
    expect(repondre(parler('boulanger'), undefined, /fournée/).refuse).toBe(false);
    expect([a.ble, systeme.compter(a, 'farine'), systeme.compter(a, 'pain-de-route')]).toEqual([7, 0, 6]);
    expect(repondre(parler('boulanger'), undefined, /fournée/).refuse).toBe(true);
  });
  it('rend à l\'écran ce qui lui revient, et soigne la brigade', () => {
    const actions: ActionDialogue[] = [{ type: 'boutique', boutique: 'epicerie' }, { type: 'ouvrir', panneau: 'banque' }, { type: 'voyager', carte: 'caverne.camp' }, { type: 'combat', groupe: ['mulot'] }, { type: 'fin' }];
    expect(systeme.executer(compte, a, actions).effets).toEqual(actions);
    a.victuailles = 1;
    systeme.executer(compte, a, [{ type: 'soigner' }, { type: 'xp', montant: 60 }]);
    expect(a.victuailles).toBe(systeme.caracteristiques(a).victuaillesMax);
    expect(a.xp).toBe(60);
  });
  it('dialogue d\'une étape : il remplace celui du PNJ, puis la quête se rend', () => {
    const f = fichiers();
    (f['zones/prairie/dialogues.json'] as DialogueDef[]).push({ id: 'dlg-etape', entrees: [{ noeud: 'debut' }], noeuds: [{ id: 'debut', texte: 'Tu viens de la part du boulanger ?', reponses: [{ texte: 'Oui.', actions: [{ type: 'terminer-quete', quete: 'q-parler' }] }] }] });
    (f['zones/prairie/quetes.json'] as { id: string; etapes: { dialogue?: string }[] }[]).find(q => q.id === 'q-parler')!.etapes[0]!.dialogue = 'dlg-etape';
    installer(construire(f));
    accepter('q-parler');
    expect(systeme.marqueurPnj(compte, a, 'marchande')).toBe('etape');
    const d = parler('marchande');
    expect(systeme.noeudDialogue(compte, a, d)!.texte).toMatch(/boulanger/);
    expect(repondre(d, undefined, /Oui/).refuse).toBe(false);
    expect(a.quetes['q-parler']!.etat).toBe('faite');
    expect(a.ble).toBe(10);
  });
  it('marque les PNJ : à rendre, étape, à prendre', () => {
    expect(systeme.marqueurPnj(compte, a, 'boulanger')).toBe('a-prendre');
    expect(systeme.marqueurPnj(compte, a, 'mineur')).toBe('a-prendre');
    accepter('q-feve');
    expect(systeme.marqueurPnj(compte, a, 'mineur')).toBe('a-rendre');
    ok(systeme.terminerQuete(compte, a, 'q-feve'));
    expect(systeme.compter(a, 'feve-flambee')).toBe(1);
    expect(systeme.marqueurPnj(compte, a, 'mineur')).toBeNull();
  });
});

describe('donjons', () => {
  beforeEach(() => { donner(a, 'cle-moulin', 3); aller(a, 'prairie.porte'); });
  const vaincre = () => { compte.monde.donjonEnCours!.salle++; return systeme.salleSuivante(compte); };

  it('la clé ouvre, les salles s\'enchaînent, puis le boss, puis la sortie', () => {
    ok(systeme.entrerDonjon(compte, 'moulin', 0));
    expect(systeme.compter(a, 'cle-moulin')).toBe(2);
    expect(a.position.carte).toBe('prairie.moulin-1');
    expect(systeme.visite(compte)).toMatchObject({ type: 'salle', salle: 0, total: 4, dedans: true });
    expect(systeme.salleSuivante(compte), 'sans combat, rien n\'avance').toEqual({ type: 'salle', salle: 0 });
    expect(vaincre()).toEqual({ type: 'salle', salle: 1 });
    expect(vaincre()).toEqual({ type: 'salle', salle: 2 });
    expect(vaincre()).toEqual({ type: 'boss', salle: 3 });
    expect(a.position.carte).toBe('prairie.moulin-boss');
    expect(vaincre()).toEqual({ type: 'fini', salle: 4 });
    expect(a.position).toMatchObject({ carte: 'prairie.porte', case: [5, 5] });
    expect(compte.monde.donjonEnCours).toBeUndefined();
    expect(systeme.salleSuivante(compte)).toEqual({ type: 'fini', salle: 0 });
  });
  it('le groupe suit la taille de la brigade ; le boss vient avec ses gardes', () => {
    ok(systeme.entrerDonjon(compte, 'moulin', 0));
    expect(systeme.combatDonjon(compte)!.monstres).toHaveLength(1);
    systeme.quitterDonjon(compte);
    const b = creer(compte, { nom: 'Praline' }), c = creer(compte, { nom: 'Noix' });
    ok(systeme.definirBrigade(compte, [a.id, b.id, c.id]));
    ok(systeme.entrerDonjon(compte, 'moulin', 0));
    const salle = systeme.combatDonjon(compte)!;
    expect(salle.monstres).toHaveLength(3);
    expect(salle.contexte).toMatchObject({ carteId: 'prairie.moulin-1', donjon: { id: 'moulin', salle: 0, difficulte: 0 } });
    compte.monde.donjonEnCours!.salle = 3;
    const boss = systeme.combatDonjon(compte)!;
    expect(boss.contexte).toMatchObject({ carteId: 'prairie.moulin-boss', boss: 'meunier' });
    expect(boss.monstres.length).toBe(2);
    expect(systeme.compter(a, 'cle-moulin'), 'une clé par visite, pas par artisan').toBe(1);
  });
  it('sort et reprend sans clé là où il en était ; abandonner perd la clé', () => {
    ok(systeme.entrerDonjon(compte, 'moulin', 0));
    vaincre();
    ok(systeme.sortirDonjon(compte));
    expect(a.position.carte).toBe('prairie.porte');
    expect(systeme.visite(compte)).toMatchObject({ salle: 1, dedans: false });
    ok(systeme.entrerDonjon(compte, 'moulin', 0));
    expect(a.position.carte).toBe('prairie.moulin-2');
    expect(systeme.compter(a, 'cle-moulin')).toBe(2);
    donner(a, 'cle-puits');
    expect(clair(refus(systeme.entrerDonjon(compte, 'puits', 0)))).toMatch(/déjà en cours : « Donjon moulin »/);
    systeme.quitterDonjon(compte);
    expect(a.position.carte).toBe('prairie.porte');
    expect(compte.monde.donjonEnCours).toBeUndefined();
    ok(systeme.entrerDonjon(compte, 'puits', 0));
  });
  it('refuse sans clé, un donjon inconnu, une difficulté fermée ou folle', () => {
    expect(clair(refus(systeme.entrerDonjon(compte, 'puits', 0)))).toMatch(/clé de ce donjon : « cle puits »/);
    expect(refus(systeme.entrerDonjon(compte, 'perdu', 0))).toMatch(/fermé/);
    expect(refus(systeme.entrerDonjon(compte, 'moulin', 1))).toMatch(/fini le donjon une fois/);
    for (const d of [-1, 4, 0.5, NaN]) expect(refus(systeme.entrerDonjon(compte, 'moulin', d))).toMatch(/difficulté/);
    expect(systeme.compter(a, 'cle-moulin')).toBe(3);
  });
  it('le Service du soir s\'ouvre degré par degré', () => {
    compte.monde.donjonsFinis.moulin = { fois: 1, meilleurDifficulte: 0, defis: [] };
    expect(systeme.difficulteOuverte(compte, 'moulin')).toBe(1);
    expect(refus(systeme.entrerDonjon(compte, 'moulin', 2))).toMatch(/niveau 1/);
    ok(systeme.entrerDonjon(compte, 'moulin', 1));
    const m = systeme.combatDonjon(compte)!;
    expect(m.contexte.donjon!.difficulte).toBe(1);
    expect(m.options).toMatchObject({ donjon: true });
    compte.monde.donjonsFinis.moulin.meilleurDifficulte = 3;
    expect(systeme.difficulteOuverte(compte, 'moulin')).toBe(3);
  });
  it('dans un donjon, les Victuailles ne remontent pas et la brigade ne change pas', () => {
    const b = creer(compte, { nom: 'Praline' });
    ok(systeme.entrerDonjon(compte, 'moulin', 0));
    a.victuailles = 10;
    systeme.avancerTemps(compte, 500);
    expect(a.victuailles).toBe(10);
    expect(refus(systeme.definirBrigade(compte, [a.id, b.id]))).toMatch(/donjon/);
    expect(refus(systeme.mener(compte, b.id))).toMatch(/donjon/);
  });
  it('une salle dont les monstres ont disparu est passée', () => {
    const f = fichiers(), d = (f['zones/prairie/donjons.json'] as { salles: { groupes: string[][] }[] }[])[0]!;
    d.salles[1]!.groupes = [['licorne'], ['licorne'], [], []];
    installer(construire(f));
    ok(systeme.entrerDonjon(compte, 'moulin', 0));
    expect(vaincre()).toEqual({ type: 'salle', salle: 2 });
  });
});

describe('succès', () => {
  const de = (id: string) => { const s = systeme.succes(compte).find(x => x.def.id === id)!; return [s.progres, s.total, s.obtenu]; };
  it('chaque sorte de condition a son avancement chiffré', () => {
    a.niveau = 4;
    systeme.signaler(compte, { type: 'monstre-vaincu', monstre: 'mulot', n: 3 });
    donner(a, 'farine'); donner(a, 'poil');
    ok(systeme.arriver(compte, { carte: 'prairie.village' }));
    ok(systeme.equiper(a, donner(a, 'toque-paille')[0]!));
    expect(de('s-compteur')).toEqual([3, 5, false]);
    expect(de('s-zone')).toEqual([0, 1, false]);
    expect(de('s-defi')).toEqual([0, 1, false]);
    expect(de('s-monstres')).toEqual([1, 2, false]);
    expect(de('s-quete')).toEqual([0, 1, false]);
    expect(de('s-niveau')).toEqual([4, 10, false]);
    expect(de('s-metier')).toEqual([1, 5, false]);
    expect(de('s-panoplie')).toEqual([1, 3, false]);
    expect(de('s-collection')).toEqual([2, 3, false]);
    expect(de('s-cartes')).toEqual([1, 2, false]);
  });
  it('s\'obtient une fois, avec annonce et titre, et ne se perd plus', () => {
    systeme.signaler(compte, { type: 'monstre-vaincu', monstre: 'mulot', n: 9 });
    expect(de('s-compteur')).toEqual([5, 5, true]);
    systeme.signaler(compte, { type: 'monstre-vaincu', monstre: 'mulot', n: 1 });
    expect(entendu['succes:obtenu']!.map(s => s.succes.id)).toEqual(['s-compteur']);
    for (const x of ['toque-paille', 'sabots-paille', 'bague-paille']) ok(systeme.equiper(a, donner(a, x)[0]!));
    expect(de('s-panoplie')).toEqual([3, 3, true]);
    ok(systeme.desequiper(a, 'toque'));
    expect(de('s-panoplie')).toEqual([3, 3, true]);
    expect(systeme.pointsDeSucces(compte)).toEqual({ points: 20, total: 110 });
  });
  it('un titre se porte une fois gagné', () => {
    expect(refus(systeme.choisirTitre(compte, a, 'Libérateur'))).toMatch(/pas encore gagné/);
    compte.succes['s-zone'] = { obtenu: 1 };
    ok(systeme.choisirTitre(compte, a, 'Libérateur'));
    expect(a.titre).toBe('Libérateur');
    ok(systeme.choisirTitre(compte, a, null));
    expect(a.titre).toBeUndefined();
  });
});

describe('voyages et temps', () => {
  it('arriver sur une carte la découvre une fois et la brigade suit', () => {
    const b = creer(compte, { nom: 'Praline' });
    ok(systeme.definirBrigade(compte, [a.id, b.id]));
    ok(systeme.arriver(compte, { carte: 'prairie.champ', case: [3, 3], regard: 'NO' }));
    ok(systeme.arriver(compte, { carte: 'prairie.village' }));
    ok(systeme.arriver(compte, { carte: 'prairie.champ' }));
    expect(b.position.carte).toBe('prairie.champ');
    expect(entendu['carte:entree']!.filter(e => e.carte === 'prairie.champ').map(e => e.premiere)).toEqual([true, false]);
    expect(entendu['carte:entree']!.map(e => e.pays), 'un pays ne se découvre qu\'une fois').toEqual([true, false, false]);
    ok(systeme.arriver(compte, { carte: 'caverne.camp' }));
    expect(entendu['carte:entree']!.at(-1)).toEqual({ carte: 'caverne.camp', premiere: true, pays: true });
    ok(systeme.arriver(compte, { carte: 'prairie.village' }));
    expect(refus(systeme.arriver(compte, { carte: 'perdue' }))).toMatch(/nulle part/);
    a.ble = 5;
    expect(refus(systeme.arriver(compte, { carte: 'prairie.village', prix: 8 }))).toMatch(/8 Blé/);
    ok(systeme.arriver(compte, { carte: 'prairie.village', prix: 5 }));
    expect(a.ble).toBe(0);
  });
  it('les Fours banals : allumés pour le compte, payants, de four à four', () => {
    vi.spyOn(monde, 'prixVoyage').mockReturnValue(30);
    expect(refus(systeme.voyagerParFour(compte, 'caverne.camp'))).toMatch(/près d'un Four banal/);
    expect(systeme.allumerFour(compte, 'prairie.village')).toEqual({ ok: true, nouveau: true });
    expect(systeme.allumerFour(compte, 'prairie.village').nouveau).toBe(false);
    expect(refus(systeme.voyagerParFour(compte, 'caverne.camp'))).toMatch(/pas encore allumé/);
    compte.monde.fours.push('caverne.camp');
    expect(refus(systeme.voyagerParFour(compte, 'caverne.camp'))).toMatch(/30 Blé/);
    a.ble = 100;
    ok(systeme.voyagerParFour(compte, 'caverne.camp'));
    expect(a).toMatchObject({ ble: 70, dernierFour: 'caverne.camp', position: { carte: 'caverne.camp' } });
    expect(systeme.lieuDeRepos(compte, a)).toBe('caverne.camp');
  });
  it('retour au four, sans payer', () => {
    ok(systeme.allumerFour(compte, 'prairie.village'));
    aller(a, 'prairie.champ');
    ok(systeme.retourAuFour(compte, a));
    expect(a.position.carte).toBe('prairie.village');
    expect(refus(systeme.retourAuFour(compte, a))).toMatch(/déjà/);
  });
  it('le repos est plus rapide près d\'un four, et se compte en temps de jeu', () => {
    const max = systeme.caracteristiques(a).victuaillesMax, repos = (carte: string) => { aller(a, carte); a.victuailles = 1; for (let i = 0; i < 20; i++) systeme.avancerTemps(compte, 1); return a.victuailles - 1; };
    ok(systeme.allumerFour(compte, 'prairie.village'));
    const [pres, loin] = [repos('prairie.village'), repos('prairie.champ')];
    expect(loin).toBeGreaterThan(max * 0.08);
    expect(loin).toBeLessThanOrEqual(max * 0.11);
    expect(pres).toBeGreaterThan(3 * loin);
    systeme.avancerTemps(compte, 5000);
    expect(a.victuailles).toBe(max);
  });
  it('un temps fou ou négatif est ignoré', () => {
    const t = compte.monde.temps;
    for (const s of [NaN, -100, 0, Infinity]) systeme.avancerTemps(compte, s);
    expect(compte.monde.temps).toBe(t);
  });
  it('conclut les ventes du Comptoir en passant', () => {
    donner(a, 'farine', 5);
    ok(systeme.mettreEnVente(compte, a, 'farine', 5, 20));
    let ventes = 0;
    for (let i = 0; i < 300; i++) ventes += systeme.avancerTemps(compte, 60).ventes.length;
    expect(ventes).toBe(1);
  });
});

describe('conditions', () => {
  const vrai = (c: Condition) => systeme.evaluer(c, compte, a);
  it('toutes les sortes, et ce qui manque en clair', () => {
    a.niveau = 12; a.ble = 40;
    donner(a, 'farine', 2);
    a.quetes['q-tuer'] = { etat: 'encours', etape: 'seule', compteurs: [0] };
    compte.monde.fours.push('prairie.village');
    compte.succes['s-zone'] = { obtenu: 1 };
    const oui: Condition[] = [
      { type: 'niveau', min: 12 }, { type: 'niveau', max: 12 }, { type: 'quete', quete: 'q-tuer', etat: 'encours', etape: 'seule' }, { type: 'quete', quete: 'q-boss', etat: 'jamais' }, { type: 'objet', objet: 'farine', n: 2 }, { type: 'objet', objet: 'pelle' },
      { type: 'classe', classe: 'levainqueur' }, { type: 'metier', metier: 'cuisinier', niveau: 1 }, { type: 'ble', min: 40 }, { type: 'four-allume', zone: 'prairie' }, { type: 'succes', succes: 's-zone' },
      { type: 'heure', de: 7, a: 9 }, { type: 'heure', de: 22, a: 9 }, { type: 'et', conditions: [] }, { type: 'ou', conditions: [{ type: 'ble', min: 999 }, { type: 'ble', min: 1 }] }, { type: 'non', condition: { type: 'ble', min: 999 } }
    ];
    const non: Condition[] = [
      { type: 'niveau', min: 13 }, { type: 'niveau', max: 11 }, { type: 'quete', quete: 'q-tuer', etat: 'faite' }, { type: 'quete', quete: 'q-tuer', etat: 'jamais' }, { type: 'quete', quete: 'perdue', etat: 'faite' }, { type: 'zone-liberee', zone: 'prairie' }, { type: 'objet', objet: 'farine', n: 3 },
      { type: 'classe', classe: 'traitreur' }, { type: 'metier', metier: 'cuisinier', niveau: 5 }, { type: 'ble', min: 41 }, { type: 'four-allume', zone: 'caverne' }, { type: 'succes', succes: 's-quete' }, { type: 'heure', de: 18, a: 7 },
      { type: 'et', conditions: [{ type: 'ble', min: 1 }, { type: 'ble', min: 999 }] }, { type: 'ou', conditions: [{ type: 'ble', min: 998 }, { type: 'ble', min: 999 }] }, { type: 'non', condition: { type: 'ble', min: 1 } }, { type: 'inconnue' } as never
    ];
    for (const c of oui) { expect(vrai(c), JSON.stringify(c)).toBe(true); expect(systeme.expliquer(c, compte, a)).toBeNull(); }
    for (const c of non) { expect(vrai(c), JSON.stringify(c)).toBe(false); expect(clair(systeme.expliquer(c, compte, a)!), JSON.stringify(c)).toMatch(/^[A-ZÀÉ].{8,}\.$/); }
    expect(systeme.evaluer(undefined, compte, a)).toBe(true);
  });
});

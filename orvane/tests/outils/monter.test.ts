// Le montage des zones : la notation des sorts, la zone modèle, les fiches de boss, et des fautes que l'auteur comprend.
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { lireQuantite } from '../../outils/montage/atelier';
import { Carnet } from '../../outils/montage/carnet';
import { compilerSort } from '../../outils/montage/sorts';
import { monter } from '../../outils/montage/monter';
import { deposer, lireCommuns } from '../../outils/monter-zones';
import { DONNEES, lireJson } from '../../outils/lib/json';
import { verifierSort } from '../../outils/validation/sorts';
import type { BossDef, DialogueDef, MonstreDef, ObjetDef, QueteDef, SortDef, ZoneDef } from '../../src/types/contenu';
import { BOSS, casting, communs, conseils, copie, fautes, fiche, MODELE, monterModele, type Libre } from './aide';

const qui = { id: 'scarabeignet', nom: 'Scarabeignet', element: 'T' as const, dessins: ['garde-oignon'] };
const lire = (sort: Libre): { s: SortDef | null; k: Carnet } => { const k = new Carnet('essai.json'); return { s: compilerSort(sort, qui, 'sorts[0]', k), k }; };
const bon = (sort: Libre): SortDef => { const { s, k } = lire(sort); expect(k.fautes, String(sort)).toEqual([]); expect(verifierSort(s!, 'monstre'), String(sort)).toEqual([]); return s!; };

describe('la notation des sorts', () => {
  it('lit les réglages et les effets', () => {
    expect(bon('Boule de pâte | 3 cm, 1-5 ligne, relance 2 : degats 0.8 + pousse 2 | Elle roule.')).toMatchObject({
      id: 'scarabeignet.boule-de-pate', nom: 'Boule de pâte', cm: 3, rayon: { min: 1, max: 5 }, lancer: 'ligne', relance: 2, cible: 'ennemi', touche: 'ennemis',
      effets: [{ type: 'degats', puissance: 0.8 }, { type: 'pousse', cases: 2 }], texte: 'Elle roule.'
    });
  });
  it('calcule la puissance quand elle n\'est pas écrite : plus le sort coûte, plus il frappe', () => {
    const force = (t: string): number => bon(`Coup | ${t} | Paf.`).effets[0]!.puissance!;
    expect(force('4 cm : degats')).toBeGreaterThan(force('3 cm : degats'));
    expect(force('3 cm, 1-6 : degats')).toBeLessThan(force('3 cm : degats'));
    expect(force('3 cm, relance 3 : degats')).toBeGreaterThan(force('3 cm : degats'));
  });
  it('met dans une nappe tout ce qui suit les deux-points', () => {
    const s = bon('Flaque | 3 cm, 1-4, relance 3 : degats 0.3 + pose nappe croix 1 2t entree : degats 0.3 + retire 1 pas | Ça colle.');
    expect(s.effets).toHaveLength(2);
    expect(s.effets[1]).toMatchObject({ type: 'pose', quoi: 'nappe', tours: 2, declenche: 'entree', zone: { forme: 'croix', taille: 1 }, touche: 'ennemis', effets: [{ type: 'degats' }, { type: 'retire', quoi: 'pas', n: 1 }] });
  });
  it('un sort sur soi qui pose une nappe hostile reste un sort sur soi', () => {
    const s = bon('Vallée des larmes | 3 cm, soi, relance 3 : pose nappe rond 2 : degats 0.3 | Ça pique.');
    expect([s.cible, s.touche, s.effets[0]!.touche]).toEqual(['soi', 'allies', 'ennemis']);
  });
  it('allonge une protection qui finirait avant de servir, et le dit', () => {
    const { s, k } = lire('Carapace | 2 cm, soi, relance 3 : bouclier 1.2 1t | Clac.');
    expect(s!.effets[0]!.tours).toBe(2);
    expect(k.conseils).toHaveLength(1);
  });
  it('fait venir un Commis décrit à part', () => {
    const s = bon({ sort: 'Au travail | 4 cm, 1-2, relance 3 : invoque | Un Garde-oignon arrive.', commis: { nom: 'Garde-oignon', victuailles: 0.25, coup: 'Coup d\'échalote' } });
    expect(s.effets[0]).toMatchObject({ type: 'invoque', commis: { nom: 'Garde-oignon' } });
  });

  it.each([
    ['degats 1 + pouse 2', 'pousse'], ['3 cm : degats+pousse 2', ''], ['3 cm : retire 2 briques', 'retire 2 pas'], ['3 cm, 1-5 lignee : degats', 'ligne'], ['3 cm, crois 1 : degats', 'croix'],
    ['soi, 2 cm : bouclier 2t', ''], ['3 cm : pousse un-peu', ''], ['3 cm : bond : degats', '']
  ])('dit ce qui ne va pas dans « %s »', (notation, indice) => {
    const { k } = lire(`Coup | ${notation} | Paf.`);
    expect(k.fautes.length, 'aucune faute').toBeGreaterThan(0);
    for (const r of k.fautes) { expect(r.champ).toMatch(/^sorts\[0\]/); expect(r.fichier).toBe('essai.json'); expect(r.message.length).toBeGreaterThan(8); }
    if (indice) expect(k.fautes.map(r => `${r.message} ${r.correction}`).join('\n')).toContain(indice);
  });
});

it('lit une quantité, avec ou sans rien devant', () => {
  expect(lireQuantite('sable-fin x3')).toEqual({ reste: 'sable-fin', n: [3, 3] });
  expect(lireQuantite('sable-fin x2-4')).toEqual({ reste: 'sable-fin', n: [2, 4] });
  expect(lireQuantite('x3')).toEqual({ reste: '', n: [3, 3] });
  expect(lireQuantite('boite-x2000')).toEqual({ reste: 'boite-x2000', n: null });
});

describe('la zone modèle', () => {
  const m = monterModele(), lireFichier = <T>(nom: string): T => copie(m.fichiers.get(nom)) as T;

  it('se monte sans faute, avec tous ses fichiers', () => {
    expect(fautes(m)).toEqual([]);
    expect(m.fautesBoss).toEqual([]);
    expect([...m.fichiers.keys()].sort()).toEqual(['boss', 'boutiques', 'dialogues', 'donjons', 'monstres', 'objets', 'panoplies', 'pnj', 'quetes', 'recettes', 'recoltes', 'secrets', 'succes', 'zone'].map(n => `${n}.json`));
  });
  it('donne deux fois la même chose', () => {
    expect(JSON.stringify([...monterModele().fichiers])).toBe(JSON.stringify([...m.fichiers]));
  });
  it('sur le disque, est à jour avec sa fiche (sinon : npm run monter)', () => {
    expect(deposer(monter(casting(), lireJson(join(DONNEES, 'fiches', `${MODELE}.json`)), lireCommuns()), false)).toEqual([]);
  });

  it('donne à chaque monstre des nombres de son rôle, son butin et ses sorts', () => {
    const l = lireFichier<MonstreDef[]>('monstres.json'), role = (r: string) => l.find(x => x.role === r)!;
    expect(l).toHaveLength(6);
    expect(role('tank').multiplicateurs.victuailles).toBeGreaterThan(role('tireur').multiplicateurs.victuailles);
    for (const x of l) { expect(x.sorts.length).toBeGreaterThan(1); expect(x.butin.length).toBeGreaterThan(1); expect(Object.values(x.conservation).some(v => (v ?? 0) < 0), x.id).toBe(true); }
  });
  it('écrit les espaces insécables à la place de l\'auteur', () => {
    const textes = JSON.stringify([...m.fichiers.values()]);
    expect(textes).not.toMatch(/[^\s\u00a0"\\][:;!?](?=[\s"])/u);
    expect(textes).not.toMatch(/ [:;!?%»]/);
  });
  it('mène l\'histoire jusqu\'au donjon, puis chez celui qui l\'a demandée', () => {
    const q = lireFichier<QueteDef[]>('quetes.json').find(x => x.type === 'principale')!;
    expect(q.etapes.at(-2)!.objectifs).toMatchObject([{ type: 'donjon' }]);
    expect(q.etapes.at(-1)!.objectifs).toMatchObject([{ type: 'parler', pnj: q.donneur }]);
    expect(JSON.stringify(lireFichier<DialogueDef[]>('dialogues.json').find(d => d.id === q.etapes.at(-1)!.dialogue))).toContain('"terminer-quete"');
  });
  it('range les groupes et les salles selon le nombre d\'artisans', () => {
    const z = lireFichier<ZoneDef>('zone.json');
    expect(z.groupes.filter(g => !g.brigadeMin).length).toBeGreaterThanOrEqual(3);
    for (const d of lireFichier<Libre[]>('donjons.json')) for (const s of d.salles) expect(s.groupes.map((g: string[]) => g.length)).toEqual([...s.groupes.map((g: string[]) => g.length)].sort((a, b) => a - b));
  });
  it('ne vend pas les objets de quête', () => {
    const l = lireFichier<ObjetDef[]>('objets.json').filter(o => o.type === 'quete');
    expect(l.length).toBeGreaterThan(0);
    for (const o of l) expect(o.prix, o.id).toBe(0);
  });
});

describe('le boss vient de docs/boss/', () => {
  const avec = (fichesBoss: Record<string, unknown>, f: Libre = fiche()) => monterModele(f, { ...communs, fichesBoss }), boss = (m: ReturnType<typeof avec>) => (m.fichiers.get('boss.json') as BossDef[])[0]!;

  it('prend la fiche de l\'équipe des boss', () => {
    expect(boss(avec({ sparadrap: { boss: BOSS } })).sorts.map(s => s.nom)).toEqual(['Bande à la main', 'Tournée générale']);
  });
  it('sans elle, met un boss provisoire et le dit', () => {
    const m = avec({});
    expect(fautes(m)).toEqual([]);
    expect(boss(m).id).toBe('sparadrap');
    expect(conseils(m).join('\n')).toContain('un boss provisoire garde la place');
  });
  it('laisse la zone changer un champ', () => {
    const b = boss(avec({ sparadrap: { boss: BOSS } }, { ...fiche(), boss: { titre: 'Le Rouleau' } }));
    expect([b.titre, b.sorts[0]!.nom]).toEqual(['Le Rouleau', 'Bande à la main']);
  });
  it('une faute de docs/boss/ ne bloque pas la zone, et porte le nom de son fichier', () => {
    const m = avec({ sparadrap: { boss: { ...BOSS, sorts: ['Raté | 3 cm : degat | Oups.'] } } });
    expect(m.fichiers.size).toBe(14);
    expect(m.fautesBoss.map(r => r.fichier)).toEqual(['docs/boss/sparadrap.json']);
  });
  it('une faute de la zone sur le boss bloque la zone', () => {
    const m = avec({ sparadrap: { boss: BOSS } }, { ...fiche(), boss: { sorts: ['Raté | 3 cm : degat | Oups.'] } });
    expect(m.fichiers.size).toBe(0);
    expect(m.carnet.fautes[0]).toMatchObject({ fichier: `donnees/fiches/sables-d-olonne.json` });
  });
});

describe('une fiche fautive dit où et quoi corriger', () => {
  const cas: [string, (f: Libre) => void, string | RegExp][] = [
    ['un champ inconnu', f => { f.sousTitres = 'Oups'; }, /sousTitres/],
    ['un champ manquant', f => { delete f.arrivee; }, /arrivee/],
    ['un monstre oublié', f => { delete f.monstres.scarabeignet; }, /^monstres\.scarabeignet : .*n'est pas décrit/],
    ['un monstre d\'ailleurs', f => { f.monstres['mouton-sale'] = copie(f.monstres.scarabeignet); }, /^monstres\.mouton-sale : /],
    ['un sort illisible', f => { f.monstres.scarabeignet.sorts[1] = 'Boule de pâte | 3 cm, 1-5 ligne : degast'; }, /^monstres\.scarabeignet\.sorts\[1\]/],
    ['un profil illisible', f => { f.panoplie.profil = 'E2 victuaille1'; }, /^panoplie\.profil : /],
    ['une forme qui n\'est pas de l\'emplacement', f => { f.panoplie.pieces.toque = 'sabots | Sur la tête ?'; }, /^panoplie\.pieces\.toque/],
    ['un objet du casting sans texte', f => { delete f.objets[Object.keys(f.objets)[0]!]; }, /^objets\./],
    ['un objet illisible', f => { f.nouveaux.push('pain | Pain sans texte'); }, /^nouveaux\[\d+\] : objet illisible/],
    ['un habitant muet', f => { delete f.pnj.sheherasalade; }, /^pnj\.sheherasalade : .*ne dit rien/],
    ['une action illisible', f => { f.pnj.sphinx.bavardages = [['Ça va ?', ['Oui.', '> Tant mieux. {doner pain}']]]; }, /^pnj\.sphinx\.bavardages\[0\]/],
    ['un objectif illisible', f => { f.chapitre.etapes[0].faire = 'ramener du sable'; }, /^chapitre\.etapes\[0\]\.faire : objectif illisible/],
    ['un objectif sur quelqu\'un d\'inconnu', f => { f.chapitre.etapes[1].faire = 'parler sphynx'; }, /^chapitre\.etapes\[1\]\.faire : .*sphynx/],
    ['une condition illisible', f => { f.secondaires[0].apres = 'quand il pleut'; }, /^secondaires\[0\]\.apres.* : condition illisible/],
    ['une rencontre sans réplique', f => { delete f.chapitre.etapes[1].dit; }, /^chapitre\.etapes\[1\]\.dit : /],
    ['une quête de groupes qu\'on ne sait pas lire', f => { f.secondaires[0].etapes[0] = { faire: 'groupes de scarabées x3' }; }, /^secondaires\[0\]\.etapes\[0\]\.faire : objectif illisible/],
    ['un niveau de carte hors de la zone', f => { f.niveauxCartes = { 'dune-autre-part': '1-3' }; }, /^niveauxCartes\.dune-autre-part : /]
  ];
  it.each(cas)('%s', (_, abimer, attendu) => {
    const f = fiche();
    abimer(f);
    const m = monterModele(f), l = fautes(m);
    expect(l.some(t => (typeof attendu === 'string' ? t.includes(attendu) : attendu.test(t))), l.join('\n') || 'aucune faute').toBe(true);
    expect(m.fichiers.size).toBe(0);
    for (const r of m.carnet.fautes) expect(r.correction.length, r.message).toBeGreaterThan(5);
  });
});

describe('les conversations', () => {
  const dialogue = (f: Libre, id: string): DialogueDef => { const m = monterModele(f); expect(fautes(m)).toEqual([]); return (m.fichiers.get('dialogues.json') as DialogueDef[]).find(d => d.id === id)!; };

  it('compte les groupes à vaincre', () => {
    const f = fiche();
    f.secondaires[2].etapes = [{ faire: 'groupes x3' }];
    f.nouveaux = f.nouveaux.filter((t: string) => !t.includes('Boule en cavale'));
    const m = monterModele(f);
    expect(fautes(m)).toEqual([]);
    expect(JSON.stringify(m.fichiers.get('quetes.json'))).toContain('{"type":"vaincre-groupe","n":3}');
  });
  it('n\'annonce pas une quête qui attend autre chose que des niveaux', () => {
    const f = fiche();
    f.secondaires[0].apres = 'quete chapitre faite';
    const donneur = casting().quetes!.secondaires![0]!.donneur, d = dialogue(f, `${donneur}.dialogue`), refus = d.noeuds.flatMap(n => n.reponses).filter(r => r.vers?.endsWith('trop-tot'));
    expect(refus.length).toBeGreaterThan(0);
    // « Trop tôt » ne se montre que si le chapitre est fini et que seul le niveau manque.
    for (const r of refus) expect(JSON.stringify(r.condition)).toMatch(/"etat":"faite"\}.*\{"type":"non","condition":\{"type":"niveau"/);
  });
  it('un chapitre dit d\'abord de finir celui d\'avant', () => {
    const f = fiche();
    delete f.chapitre.tot; // la phrase d'office, pour un donneur sans la sienne
    const d = dialogue(f, 'marchand-de-sables.dialogue');
    expect(d.noeuds.map(n => n.id)).toEqual(expect.arrayContaining(['plus-tard', 'trop-tot']));
    expect(d.noeuds.find(n => n.id === 'plus-tard')!.texte).toMatch(/^Pas tout de suite/);
  });
  it('un donneur garde sa voix pour dire qu\'il est trop tôt, et dit ce qui manque', () => {
    const f = fiche();
    f.chapitre.tot = 'Revenez plus tard, cher ami.';
    const d = dialogue(f, 'marchand-de-sables.dialogue'), dit = (id: string) => d.noeuds.find(n => n.id === id)!.texte;
    expect(dit('trop-tot')).toMatch(/^Revenez plus tard, cher ami\. \(Au niveau \d+\.\)$/);
    expect(dit('plus-tard')).toMatch(/^Revenez plus tard, cher ami\. \(Après «\u00a0.+\u00a0», .+\.\)$/);
  });
  it('après une mauvaise réponse, le joueur reprend avec les mots de la fiche, sinon avec une phrase toute prête', () => {
    const f = fiche();
    f.secondaires[0].offre = ['Tu me la rends ?', '>! Non. | (Elle grelotte.) | Tiens, garde-la.', '>! Jamais. | Oh.', '> La voilà.', 'Merci. Il fait froid.'];
    const donneur = casting().quetes!.secondaires![0]!.donneur, d = dialogue(f, `${donneur}.dialogue`), rates = d.noeuds.filter(n => /-non-\d$/.test(n.id) && n.id.includes('offre'));
    expect(rates.map(n => n.texte)).toEqual(['(Elle grelotte.)', 'Oh.']);
    expect(rates[0]!.reponses[0]!.texte).toBe('Tiens, garde-la.');
    expect(rates[1]!.reponses[0]!.texte.length).toBeGreaterThan(3);
    expect(new Set(rates.map(n => n.reponses[0]!.vers)).size).toBe(1);
  });
  it('accepter puis refuser, dans cet ordre', () => {
    const d = dialogue(fiche(), 'marchand-de-sables.dialogue'), fin = d.noeuds.filter(n => n.reponses.some(r => r.actions?.some(a => a.type === 'accepter-quete')));
    expect(fin.length).toBeGreaterThan(0);
    for (const n of fin) { expect(n.reponses[0]!.actions?.[0]?.type).toBe('accepter-quete'); expect(n.reponses.length).toBeGreaterThan(1); }
  });
});

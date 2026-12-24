// Les fiches de métier (docs/classes/) : montées à Grand-Étal chez leur maître ; une fiche fautive est dite au bon endroit, et laissée de côté.
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { monterMaitres } from '../../outils/classe';
import { lireJson, RACINE } from '../../outils/lib/json';
import { NIVEAUX_METIER, situer } from '../../outils/montage/classes';
import type { Montage } from '../../outils/montage/monter';
import type { DialogueDef, ObjetDef, PanoplieDef, QueteDef } from '../../src/types/contenu';
import { communs, copie, type Libre } from './aide';

const MODELE = lireJson(join(RACINE, 'docs/classes/levainqueur.json')) as Libre;
const fiche = (changer: (f: Libre) => void = () => undefined): Libre => { const f = copie(MODELE); changer(f); return f; };
const monter = (f: Libre = fiche(), o: Record<string, Libre> = {}): Montage => monterMaitres(communs, { levainqueur: f, ...o });
const liste = <T>(m: Montage, nom: string): T[] => (m.fichiers.get(`${nom}.json`) ?? []) as T[];
const quetes = (m: Montage): QueteDef[] => liste<QueteDef>(m, 'quetes').filter(q => q.type === 'classe'), pieces = (m: Montage): ObjetDef[] => liste<ObjetDef>(m, 'objets').filter(o => o.equipement?.qualite === 'metier');
const dites = (m: Montage): string[] => m.fautesClasses.map(r => `${r.fichier} ${r.champ} : ${r.message}`), maitre = (m: Montage): DialogueDef => liste<DialogueDef>(m, 'dialogues').find(d => d.id === 'eva-lever.dialogue')!;
const sain = monter();

describe('une fiche de métier', () => {
  it('devient cinq quêtes qui se suivent, réservées à la classe', () => {
    const l = quetes(sain);
    expect(dites(sain)).toEqual([]);
    expect(l.map(q => [q.niveau, q.zone, q.donneur])).toEqual(NIVEAUX_METIER.map(n => [n, 'grand-etal', 'eva-lever']));
    l.forEach((q, i) => expect(q.prealables).toEqual([{ type: 'classe', classe: 'levainqueur' }, ...(i ? [{ type: 'quete', quete: l[i - 1]!.id, etat: 'faite' }] : [])]));
  });
  it('donne deux panoplies, un outil et une médaille, chacun avec sa quête', () => {
    const l = quetes(sain), p = liste<PanoplieDef>(sain, 'panoplies').filter(x => x.classe === 'levainqueur'), gains = l.map(q => (q.recompenses.objets ?? []).map(o => o.objet));
    expect(p.map(x => [x.niveau, x.pieces.length])).toEqual([[50, 4], [150, 4]]);
    expect(gains[1]).toEqual(p[0]!.pieces);
    expect(gains[3]).toEqual(p[1]!.pieces);
    expect(gains[2]).toHaveLength(1);
    expect(l[4]!.recompenses.titre).toBe('Bonne pâte');
    expect(pieces(sain).map(o => o.id).sort()).toEqual(gains.flat().sort());
  });
  it('chaque pièce est réservée au métier, sans prix ; l\'outil frappe dans l\'élément de l\'artisan', () => {
    for (const o of pieces(sain)) expect([o.id, o.equipement!.condition?.classe ?? o.equipement!.outil?.classes, o.prix]).toEqual([o.id, ['levainqueur'], 0]);
    expect(pieces(sain).find(o => o.equipement!.emplacement === 'outil')!.equipement!.outil).toMatchObject({ suitLaMain: true, classes: ['levainqueur'] });
    expect(liste<{ objet: string }>(sain, 'recettes').filter(r => pieces(sain).some(o => o.id === r.objet))).toEqual([]);
  });
  it('le maître ne propose que la quête suivante ; un duel gagné se rejoue', () => {
    const ids = quetes(sain).map(q => q.id), d = maitre(sain), proposees = (noeud: string): string[] => [...new Set(d.noeuds.find(n => n.id === noeud)!.reponses.flatMap(r => {
      const vers = d.noeuds.find(n => n.id === r.vers), suite = [vers, ...d.noeuds.filter(n => n.id.startsWith(`${vers?.id}-`))];
      return suite.flatMap(n => n?.reponses.flatMap(x => x.actions?.flatMap(a => (a.type === 'accepter-quete' ? [a.quete] : [])) ?? []) ?? []);
    }))], revanche = (noeud: string): boolean => d.noeuds.find(n => n.id === noeud)!.reponses.some(r => r.actions?.some(a => a.type === 'duel'));
    expect(['metier', 'q1-encours', 'q1-ensuite', 'q3-ensuite', 'q5-ensuite', 'accueil'].map(proposees)).toEqual([[ids[0]], [], [ids[1]], [ids[3]], [], []]);
    expect(['metier', 'q2-ensuite', 'q3-encours', 'q3-ensuite', 'q4-encours', 'q5-ensuite', 'accueil'].map(revanche)).toEqual([false, false, false, true, true, true, false]);
  });
  it('un duel est seul dans son étape : une réponse l\'engage, l\'autre le remet à plus tard', () => {
    const q = quetes(sain)[2]!, e = q.etapes.find(x => x.objectifs.some(o => o.type === 'duel'))!, fin = liste<DialogueDef>(sain, 'dialogues').find(d => d.id === e.dialogue)!.noeuds.at(-1)!;
    expect(e.objectifs).toHaveLength(1);
    expect(fin.reponses.map(r => r.actions?.map(a => a.type) ?? [])).toEqual([['duel'], []]);
    expect(q.etapes.at(-1)!.objectifs, 'on revient lui parler après').toEqual([{ type: 'parler', pnj: 'eva-lever' }]);
  });
});

describe('une fiche fautive', () => {
  const cas: [string, (f: Libre) => void, RegExp][] = [
    ['une quête de moins', f => { f.quetes.pop(); }, /quetes/],
    ['un champ mal écrit', f => { f.quetes[0].etape = []; }, /quetes\[0\]\.etape /],
    ['le maître d\'un autre métier', f => { f.maitre = 'lou-demer'; }, /^docs\/classes\/levainqueur\.json maitre : /],
    ['une autre classe que son fichier', f => { f.classe = 'merlanceur'; }, /classe : la fiche dit/],
    ['un sort inconnu', f => { f.outil.change = 'fournaise cm-1'; }, /outil\.change.* : .*fournaise/],
    ['un changement plus lourd que la pièce', f => { f.outil.change = 'fournee cm-2 rayon+3 tour+2'; }, /outil/],
    ['une pièce sans texte', f => { f.panoplies['50'].pieces.toque = 'Bonnet de nuit | bonnet'; }, /panoplies\.50\.pieces\.toque : pièce illisible/],
    ['un nom de panoplie déjà pris', f => { f.panoplies['150'].nom = f.panoplies['50'].nom; }, /panoplies\.150\.nom : .*existe déjà/],
    ['un titre de quête déjà pris', f => { f.quetes[1].titre = 'Goûte que goûte'; }, /quetes\[1\]\.titre/],
    ['un duel et un autre objectif', f => { f.quetes[2].etapes[2].faire = ['duel', 'geste x2']; }, /quetes\[2\]\.etapes\[2\]/],
    ['un plat offert par un maître', f => { f.nouveaux.push('plat | Tartine | lourd | Une tartine.'); }, /nouveaux\[4\]/]
  ];
  it.each(cas)('%s : dite au bon endroit, et le pays se monte sans elle', (_, abimer, ou) => {
    const m = monter(fiche(abimer));
    expect(dites(m).some(t => ou.test(t)), dites(m).join('\n') || 'aucune faute').toBe(true);
    expect(quetes(m)).toEqual([]);
    expect(pieces(m)).toEqual([]);
    expect(liste<QueteDef>(m, 'quetes').some(q => q.type === 'principale')).toBe(true);
  });
  it('un fichier illisible, un métier qui n\'existe pas', () => {
    const m = monterMaitres(communs, { levainqueur: new Error('virgule en trop'), plombier: {} });
    expect(dites(m).join('\n')).toMatch(/levainqueur\.json.*virgule en trop/);
    expect(dites(m).join('\n')).toMatch(/plombier/);
    expect(liste<QueteDef>(m, 'quetes').length).toBeGreaterThan(0);
  });
  it('n\'emporte pas les fiches saines avec elle', () => {
    const m = monter(fiche(), { merlanceur: { classe: 'merlanceur' } });
    expect(dites(m).every(t => t.startsWith('docs/classes/merlanceur.json'))).toBe(true);
    expect(quetes(m)).toHaveLength(5);
  });
});

it('chaque champ renvoie au fichier où l\'auteur l\'a écrit', () => {
  const ou = situer('donnees/fiches/grand-etal.json');
  expect(ou('classes.levainqueur.quetes[1].titre')).toEqual({ fichier: 'docs/classes/levainqueur.json', champ: 'quetes[1].titre' });
  expect(ou('pnj.eva-lever.accueil')).toEqual({ fichier: 'donnees/fiches/grand-etal.json', champ: 'pnj.eva-lever.accueil' });
});

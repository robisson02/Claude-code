// Un boss secret : aucun donjon ne mène à lui, son pays se libère sans lui, et une quête d'un autre pays peut l'envoyer chercher.
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { accueillir, bossDe, bossSecretsDuFichier, tousLesBossDe, type BossSecretCasting } from '../../outils/lib/casting';
import { lireCastings } from '../../outils/lib/fichiers';
import { DONNEES, lireJson } from '../../outils/lib/json';
import { monter } from '../../outils/montage/monter';
import { valider } from '../../outils/validation/valider';
import type { BossDef, DialogueDef, MonstreDef, ObjetDef, QueteDef, RecetteDef, SuccesDef, ZoneDef } from '../../src/types/contenu';
import { BOSS, casting, communs, contenu, copie, fautes, fiche, MODELE, type Libre } from './aide';

const GEANT: BossSecretCasting = {
  id: 'geant', nom: 'Le Géant', titre: 'Personne ne l\'attendait', taille: 2.8, pays: MODELE, niveau: 200, ressource: { id: 'ongle-de-geant', nom: 'Ongle de géant', icone: 'griffe', couleurs: ['#A8332A'] },
  invites: [{ id: 'puce-de-geant', nom: 'Puce de géant', taille: 0.5 }], defis: ['Gagner d\'une main.', 'Gagner debout.', 'Gagner avant midi.']
};
const FICHE: Libre = {
  boss: { ...copie(BOSS), defis: ['D\'une main | brigade 1', 'Debout | sans-tomber', 'Avant midi | manches 12'], gardes: [['puce-de-geant', [0, 1, 1, 1]]] },
  invites: { 'puce-de-geant': { role: 'melee', element: 'T', famille: 'momie', texte: 'Elle saute plus haut que lui.', sorts: ['Piqûre | 3 cm : degats'] } }
};
const k = accueillir(casting(), GEANT), avec = { ...communs, castings: communs.castings.map(c => (c.zone === MODELE ? k : c)), fichesBoss: { ...communs.fichesBoss, geant: FICHE }, mecaniques: [...communs.mecaniques, 'geant'] };
/** La fiche modèle, avec ce que laisse le géant. */
const sienne = (): Libre => { const f = fiche(); f.objets['ongle-de-geant'] = 'Il en a perdu un bout en frappant à la porte.'; f.nouveaux.push('bague | Bague de géant | T2 victuailles1, niveau 200, qualite boss, #C79A5B #A8332A, recette ongle-de-geant x4 + ficelle-de-cuisine x6 | Elle fait aussi ceinture.'); return f; };
/** Quelqu'un mène à lui : sans cela, ce qu'il laisse ne peut pas s'obtenir. */
const guettee = (): Libre => { const f = sienne(); f.pnj['guetteur'] = { nom: 'Le guetteur', carte: 'dune-autre-part', dessin: 'merlanceur h', accueil: ['Il passe.', '> Par ici ! {combat geant}'] }; return f; };
const montee = (f = sienne()) => monter(k, f, avec), lu = <T>(m: ReturnType<typeof montee>, nom: string) => m.fichiers.get(nom) as T;

describe('un boss secret', () => {
  it('se range à part dans le casting de son pays', () => {
    expect(bossDe(k).map(b => b.id)).toEqual(['sparadrap']);
    expect(tousLesBossDe(k).map(b => b.id)).toEqual(['sparadrap', 'geant']);
    expect(k.invites!.map(i => i.id)).toContain('puce-de-geant');
    expect(bossSecretsDuFichier('_hors-zone', { a: { id: 'a' }, geant: GEANT })).toEqual([GEANT]);
    expect(bossSecretsDuFichier('sables-d-olonne', { geant: GEANT })).toEqual([]);
    expect(lireCastings().fiches.find(c => c.zone === 'massif-centrale')!.bossSecret?.id).toBe('colissos');
  });

  it('se monte à son niveau, avec ses invités, son butin et ses défis', () => {
    const m = montee();
    expect(fautes(m)).toEqual([]);
    expect(fautes(montee(guettee()))).toEqual([]);
    expect(m.fautesBoss).toEqual([]);
    const boss = lu<BossDef[]>(m, 'boss.json'), g = boss.find(b => b.id === 'geant')!, puce = lu<MonstreDef[]>(m, 'monstres.json').find(x => x.id === 'puce-de-geant')!;
    expect(boss.filter(b => !b.secret).map(b => b.id)).toEqual(['sparadrap']);
    expect(g).toMatchObject({ secret: true, niveaux: [200, 200], zone: MODELE, butin: [{ objet: 'ongle-de-geant', taux: 100, n: [2, 3] }] });
    expect(g.defis.map(d => d.texte)).toEqual(GEANT.defis);
    expect(puce).toMatchObject({ zone: MODELE, niveaux: [200, 200] });
    expect(lu<ObjetDef[]>(m, 'objets.json').find(o => o.id === 'bague-de-geant')).toMatchObject({ niveau: 200, icone: { couleurs: ['#C79A5B', '#A8332A'] }, equipement: { qualite: 'boss' } });
    expect(lu<RecetteDef[]>(m, 'recettes.json').find(r => r.objet === 'bague-de-geant')!.ingredients).toContainEqual({ objet: 'ongle-de-geant', n: expect.any(Number) });
  });

  it('ne retient pas son pays : ni donjon, ni bestiaire ; ses succès restent cachés', () => {
    const m = montee(), z = lu<ZoneDef>(m, 'zone.json'), l = lu<SuccesDef[]>(m, 'succes.json'), siens = l.filter(s => JSON.stringify(s.condition).includes('geant'));
    expect(z.donjons).toEqual(['pyramide-de-conserves']);
    expect([...z.monstres, ...z.rares]).not.toContain('puce-de-geant');
    expect(siens.map(s => s.condition)).toEqual([
      { type: 'monstres', monstres: ['geant'] }, { type: 'compteur', compteur: 'defi:geant:d-une-main', n: 1 }, { type: 'compteur', compteur: 'defi:geant:debout', n: 1 }, { type: 'compteur', compteur: 'defi:geant:avant-midi', n: 1 }
    ]);
    expect(siens.every(s => s.cache)).toBe(true);
    expect(l.filter(s => s.condition.type === 'defi')).toHaveLength(3);
  });

  it('ne gêne pas le validateur, pourvu que quelqu\'un mène à lui', () => {
    const dits = (fiche: Libre) => {
      const f = contenu();
      for (const [nom, v] of montee(fiche).fichiers) f[`zones/${MODELE}/${nom}`] = copie(v);
      const { rapport } = valider(f, { casting: avec.castings, mecaniques: avec.mecaniques, strict: false });
      return rapport.problemes.filter(p => /geant/i.test(JSON.stringify(p)) || (p.fichier.endsWith(`${MODELE}/boss.json`) && /donjon/.test(p.message))).map(p => `${p.gravite} ${p.ou} ${p.message}`).filter(t => !/dessin|image/.test(t));
    };
    expect(dits(guettee())).toEqual([]);
    expect(dits(sienne()).join('\n')).toMatch(/personne ne peut/);
  });

  it('se laisse défier par une conversation, et chercher par la quête d\'un autre pays', () => {
    const d = lu<DialogueDef[]>(montee(guettee()), 'dialogues.json').find(x => x.id.startsWith('guetteur'))!;
    expect(d.noeuds.flatMap(n => n.reponses.flatMap(r => r.actions ?? []))).toContainEqual({ type: 'combat', groupe: ['geant'] });

    // Un autre pays : le géant, son guetteur et ce qu'il laisse se citent par leur nom exact.
    const loin = communs.castings.find(c => c.zone === 'grand-etal')!, g = copie(lireJson(join(DONNEES, 'fiches', 'grand-etal.json'))) as Libre;
    g.secondaires.push({ titre: 'Trop grand pour la porte', donneur: 'mere-fournil', niveau: 197, resume: 'Un géant.', offre: ['Il est grand.', '> J\'y vais.', '> Non.'], encours: 'Alors ?', etapes: [{ faire: 'parler guetteur', texte: 'Le guetteur l\'a vu.', dit: ['Il est passé.'] }, { faire: 'boss geant' }, { faire: 'rapporter ongle-de-geant a mere-fournil' }], rendue: ['Merci.'] });
    const m = monter(loin, g, { ...avec, gens: new Map([...(avec.gens ?? []), ['guetteur', 'Le guetteur']]) });
    expect(fautes(m)).toEqual([]);
    const q = (m.fichiers.get('quetes.json') as QueteDef[]).find(x => x.id === 'trop-grand-pour-la-porte')!;
    expect(q.etapes.flatMap(e => e.objectifs)).toEqual([{ type: 'parler', pnj: 'guetteur' }, { type: 'vaincre-boss', boss: 'geant' }, { type: 'rapporter', objet: 'ongle-de-geant', n: 1, a: 'mere-fournil' }]);
    expect(q.etapes[1]!.texte.replace(/\u00a0/g, ' ')).toBe('Affronte le Géant.');
    expect(q.etapes[2]!.texte).toContain('Ongle de géant');
  });
});

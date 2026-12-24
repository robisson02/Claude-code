// Une étape de quête qui a sa conversation ne compte qu'au bout de celle-ci : partir au milieu ne coûte rien.
import { beforeEach, describe, expect, it } from 'vitest';
import { systeme } from '../../src/systeme';
import { D } from '../../src/donnees';
import type { Fichiers } from '../../src/donnees/charge';
import type { ActionDialogue, DialogueDef, QueteDef } from '../../src/types/contenu';
import type { Artisan, Compte } from '../../src/types/etat';
import { clair, creer, donner, ok, preparer } from './contenu';

let compte: Compte, a: Artisan;
const parler = (pnj: string, qui = a) => systeme.dialogue(compte, qui, D.pnj(pnj));
const noeud = (d: DialogueDef, id?: string, qui = a) => systeme.noeudDialogue(compte, qui, d, id)!;
const textes = (d: DialogueDef, id?: string) => noeud(d, id).reponses.map(r => clair(r.texte));
function repondre(d: DialogueDef, id: string | undefined, motif: RegExp, qui = a) {
  const r = noeud(d, id, qui).reponses.find(x => motif.test(clair(x.texte)));
  if (!r) throw new Error(`Pas de réponse ${motif} parmi : ${noeud(d, id, qui).reponses.map(x => x.texte).join(' | ')}`);
  return { vers: r.vers, ...(r.actions ? systeme.executer(compte, qui, r.actions) : { effets: [] as ActionDialogue[], textes: [] as string[], refuse: false }) };
}
const quete = (id: string, etapes: QueteDef['etapes'], o: Partial<QueteDef> = {}): QueteDef => ({
  id, nom: `Quête ${id}`, type: 'secondaire', zone: 'prairie', niveau: 1, donneur: 'boulanger', prealables: [], resume: `Résumé de ${id}.`, etapes, recompenses: { ble: 10 }, ...o
});

beforeEach(() => {
  compte = preparer(ajouter);
  a = creer(compte, { nom: 'Mirabelle' });
});
function ajouter(f: Fichiers): void {
  (f['zones/prairie/dialogues.json'] as DialogueDef[]).push(
    { id: 'dlg-cle', entrees: [{ noeud: 'debut' }], noeuds: [
      { id: 'debut', texte: 'Tu as mes oreilles ?', reponses: [{ texte: 'Les voilà.', vers: 'merci' }, { texte: 'Montre ton étal.', vers: 'debut', actions: [{ type: 'boutique', boutique: 'epicerie' }] }] },
      { id: 'merci', texte: 'Voici la clé.', reponses: [{ texte: 'Merci !', actions: [{ type: 'donner', objet: 'pain-de-route', n: 1 }, { type: 'fin' }] }] }
    ] },
    { id: 'dlg-lot', entrees: [{ noeud: 'tout', condition: { type: 'et', conditions: [{ type: 'objet', objet: 'oreille', n: 2 }, { type: 'objet', objet: 'farine' }] } }, { noeud: 'attend' }], noeuds: [
      { id: 'attend', texte: 'Il m\'en faut plus.', reponses: [{ texte: 'J\'y retourne.' }] },
      { id: 'tout', texte: 'Tout y est !', reponses: [{ texte: 'Prendre la clé.', vers: 'apres', actions: [{ type: 'donner', objet: 'pain-de-route', n: 1 }] }, { texte: 'Je garde tout.' }] },
      { id: 'apres', texte: 'Bonne route.', reponses: [{ texte: 'Merci !' }] }
    ] },
    { id: 'dlg-mot', entrees: [{ noeud: 'debut' }], noeuds: [{ id: 'debut', texte: 'Un mot pour toi.', reponses: [{ texte: 'J\'écoute.', vers: 'fin' }] }, { id: 'fin', texte: 'C\'est tout.', reponses: [] }] }
  );
  (f['zones/prairie/quetes.json'] as QueteDef[]).push(
    quete('q-cle', [{ id: 'porter', texte: '', objectifs: [{ type: 'rapporter', objet: 'oreille', n: 2, a: 'marchande' }], dialogue: 'dlg-cle' }, { id: 'chasser', texte: '', objectifs: [{ type: 'tuer', monstre: 'mulot', n: 1 }] }]),
    quete('q-lot', [{ id: 'porter', texte: '', objectifs: [{ type: 'rapporter', objet: 'oreille', n: 2, a: 'marchande' }, { type: 'rapporter', objet: 'farine', n: 1, a: 'marchande' }], dialogue: 'dlg-lot' }, { id: 'chasser', texte: '', objectifs: [{ type: 'tuer', monstre: 'mulot', n: 1 }] }]),
    quete('q-mot', [{ id: 'ecouter', texte: '', objectifs: [{ type: 'parler', pnj: 'marchande' }], dialogue: 'dlg-mot' }, { id: 'suite', texte: '', objectifs: [{ type: 'tuer', monstre: 'mulot', n: 1 }] }]),
    quete('q-dernier-mot', [{ id: 'ecouter', texte: '', objectifs: [{ type: 'parler', pnj: 'marchande' }], dialogue: 'dlg-mot' }]),
    quete('q-service', [{ id: 'chasser', texte: '', objectifs: [{ type: 'tuer', monstre: 'mulot', n: 1 }] }], { donneur: 'marchande' })
  );
}

describe('conversation d\'une étape', () => {
  it('partir au milieu ne prend rien et ne fait rien avancer', () => {
    ok(systeme.accepterQuete(compte, a, 'q-cle'));
    donner(a, 'oreille', 2);
    const d = parler('marchande');
    expect(repondre(d, undefined, /Les voilà/).vers).toBe('merci');
    repondre(d, undefined, /étal/);
    expect([systeme.compter(a, 'oreille'), a.quetes['q-cle']!.etape]).toEqual([2, 'porter']);
    expect(systeme.marqueurPnj(compte, a, 'marchande')).toBe('etape');
  });
  it('au bout de l\'échange, les objets changent de main et l\'étape avance, une seule fois', () => {
    ok(systeme.accepterQuete(compte, a, 'q-cle'));
    donner(a, 'oreille', 5);
    const d = parler('marchande'), r = repondre(d, 'merci', /Merci/);
    expect(r.refuse).toBe(false);
    expect(r.textes.map(clair)).toEqual([expect.stringMatching(/^Tu donnes 2 × /), expect.stringMatching(/^Tu reçois /)]);
    expect(r.effets).toEqual([{ type: 'fin' }]);
    expect([systeme.compter(a, 'oreille'), systeme.compter(a, 'pain-de-route'), a.quetes['q-cle']!.etape]).toEqual([3, 4, 'chasser']);
  });
  it('sans les objets, la même conversation ne valide rien', () => {
    ok(systeme.accepterQuete(compte, a, 'q-cle'));
    donner(a, 'oreille', 1);
    repondre(parler('marchande'), 'merci', /Merci/);
    expect([systeme.compter(a, 'oreille'), a.quetes['q-cle']!.etape]).toEqual([1, 'porter']);
  });
  it('deux objets demandés à la même personne se donnent ensemble, jamais à moitié', () => {
    ok(systeme.accepterQuete(compte, a, 'q-lot'));
    donner(a, 'oreille', 2);
    repondre(parler('marchande'), undefined, /J'y retourne/);
    expect([systeme.compter(a, 'oreille'), a.quetes['q-lot']!.etape, a.quetes['q-lot']!.compteurs]).toEqual([2, 'porter', [0, 0]]);
    donner(a, 'farine', 1);
    const d = parler('marchande');
    expect(noeud(d).texte).toBe('Tout y est !');
    expect(repondre(d, undefined, /Je garde/).refuse).toBe(false);
    expect([a.quetes['q-lot']!.etape, systeme.compter(a, 'farine')], 'partir sans le cadeau laisse l\'étape ouverte').toEqual(['porter', 1]);
    const suite = repondre(d, undefined, /Prendre la clé/);
    expect([systeme.compter(a, 'oreille'), systeme.compter(a, 'farine'), systeme.compter(a, 'pain-de-route'), a.quetes['q-lot']!.etape]).toEqual([0, 0, 4, 'chasser']);
    repondre(d, suite.vers, /./);
    expect(systeme.compter(a, 'pain-de-route')).toBe(4);
  });
  it('prendre une autre quête au milieu ramène à la conversation', () => {
    ok(systeme.accepterQuete(compte, a, 'q-mot'));
    const d = parler('marchande'), vers = repondre(d, undefined, /q-service/).vers, r = repondre(d, vers, /J'accepte/);
    expect(r.effets).toEqual([]);
    expect(a.quetes['q-service']!.etat).toBe('encours');
    expect(noeud(d, r.vers).texte).toBe('Un mot pour toi.');
    expect(textes(d, r.vers).some(t => /q-service/.test(t)), 'déjà prise : elle ne se propose plus').toBe(false);
    expect(a.quetes['q-mot']!.etape).toBe('ecouter');
    repondre(d, repondre(d, r.vers, /écoute/).vers, /./);
    expect(a.quetes['q-mot']!.etape).toBe('suite');
  });
  it('deux quêtes attendent le même habitant : chacune compte à son tour', () => {
    ok(systeme.accepterQuete(compte, a, 'q-mot'));
    ok(systeme.accepterQuete(compte, a, 'q-cle'));
    donner(a, 'oreille', 2);
    let d = parler('marchande');
    const premiere = noeud(d).texte;
    expect([a.quetes['q-mot']!.etape, a.quetes['q-cle']!.etape]).toEqual(['ecouter', 'porter']);
    if (premiere === 'Un mot pour toi.') repondre(d, 'fin', /./); else repondre(d, 'merci', /Merci/);
    expect([a.quetes['q-mot']!.etape, a.quetes['q-cle']!.etape].sort()).toEqual(premiere === 'Un mot pour toi.' ? ['porter', 'suite'] : ['chasser', 'ecouter']);
    d = parler('marchande');
    expect(noeud(d).texte).not.toBe(premiere);
  });
  it('dernière étape à écouter : la quête se rend dans la foulée', () => {
    ok(systeme.accepterQuete(compte, a, 'q-dernier-mot'));
    const d = parler('marchande'), rendre = repondre(d, undefined, /C'est fait/).vers;
    expect(a.quetes['q-dernier-mot']!.etat).toBe('encours');
    expect(repondre(d, rendre, /Avec plaisir/).refuse).toBe(false);
    expect([a.quetes['q-dernier-mot']!.etat, a.ble]).toEqual(['faite', 10]);
  });
  it('la brigade avance ensemble', () => {
    const b = creer(compte, { nom: 'Praline', classe: 'patissorcier' });
    ok(systeme.definirBrigade(compte, [a.id, b.id]));
    ok(systeme.accepterQuete(compte, a, 'q-mot')); ok(systeme.accepterQuete(compte, b, 'q-mot'));
    const d = parler('marchande');
    expect(b.quetes['q-mot']!.etape).toBe('ecouter');
    repondre(d, 'fin', /./);
    expect([a.quetes['q-mot']!.etape, b.quetes['q-mot']!.etape]).toEqual(['suite', 'suite']);
  });
});

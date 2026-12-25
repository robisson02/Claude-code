// Deux artisans qui avancent ensemble : les 177 quêtes, menées par le premier, doivent aller au bout pour les deux. Avec le vrai contenu ; les combats sont supposés gagnés.
import { beforeAll, describe, expect, it } from 'vitest';
import { chargerDisque } from '../../outils/charge-disque';
import { contenuCourant, D } from '../../src/donnees';
import { jeu } from '../../src/noyau/jeu';
import { systeme } from '../../src/systeme';
import type { EvenementJeu } from '../../src/types/api';
import type { ClasseId } from '../../src/types/commun';
import type { ActionDialogue, Condition, MetierId, NoeudDialogue, ObjectifDef, QueteDef } from '../../src/types/contenu';
import type { Artisan, Compte } from '../../src/types/etat';

const remis = new Set<string>();
beforeAll(() => {
  chargerDisque();
  jeu.sansSauvegarde();
  for (const d of contenuCourant().dialogues.values()) for (const n of d.noeuds) for (const r of n.reponses) for (const a of r.actions ?? []) if (a.type === 'donner') remis.add(a.objet);
});
const classeDe = (q: QueteDef): ClasseId => (JSON.stringify(q.prealables).match(/"classe":"([a-z]+)"/)?.[1] ?? 'levainqueur') as ClasseId;
const faite = (a: Artisan, id: string): void => { a.quetes[id] = { etat: 'faite', etape: D.quete(id).etapes.at(-1)!.id, compteurs: [], fin: 1 }; };
/** Ce que la quête demande avant : fait, pour l'artisan. */
function preparer(q: QueteDef, a: Artisan, compte: Compte, vu = new Set<string>()): void {
  const voir = (c: Condition): void => {
    if (c.type === 'et') c.conditions.forEach(voir);
    if (c.type === 'ou') voir(c.conditions[0]!);
    if (c.type === 'non' && c.condition.type === 'quete' && c.condition.etat === 'jamais') voir({ ...c.condition, etat: 'faite' });
    if (c.type === 'zone-liberee' && c.zone) compte.monde.zonesLiberees[c.zone] = true;
    if (c.type === 'quete' && c.etat !== 'jamais' && !vu.has(c.quete)) { vu.add(c.quete); faite(a, c.quete); preparer(D.quete(c.quete), a, compte, vu); }
  };
  q.prealables.forEach(voir);
}
const donner = (a: Artisan, ref: string, n: number): void => { for (const o of systeme.creerObjets(ref, n, `essai/${a.id}`)) systeme.ajouterObjet(a, o); };
/** Parle au PNJ et suit la conversation jusqu'à la réponse voulue, puis jusqu'au bout. Vrai si elle existe. */
function parler(compte: Compte, pnj: string, veut: (a: ActionDialogue & { quete?: string }) => boolean): boolean {
  const a = systeme.artisanActif(compte)!, d = systeme.dialogue(compte, a, D.pnj(pnj)), vus = new Set<string>(), noeud = (id?: string) => systeme.noeudDialogue(compte, a, d, id);
  type R = NoeudDialogue['reponses'][number];
  const file: { n: NoeudDialogue; chemin: R[] }[] = [{ n: noeud()!, chemin: [] }];
  for (let x = file.shift(); x; x = file.shift()) {
    if (vus.has(x.n.id)) continue;
    vus.add(x.n.id);
    for (const r of x.n.reponses) {
      const chemin = [...x.chemin, r];
      if (r.actions?.some(y => veut(y as ActionDialogue & { quete?: string }))) {
        for (const y of chemin) if (y.actions && systeme.executer(compte, a, y.actions).refuse) return false;
        for (let s: R | undefined = r, tours = 0; s?.vers && tours < 20; tours++) { s = noeud(s.vers)?.reponses[0]; if (s?.actions) systeme.executer(compte, a, s.actions); }
        return true;
      }
      const suite = r.vers ? noeud(r.vers) : null;
      if (suite) file.push({ n: suite, chemin });
    }
  }
  return false;
}
/** Fait ce que demande un objectif. Ce qui est personnel, chacun le fait en menant. */
function accomplir(compte: Compte, q: QueteDef, o: ObjectifDef): void {
  const [A, B] = compte.artisans as [Artisan, Artisan], dit = (e: EvenementJeu, n = 1) => { for (let i = 0; i < n; i++) systeme.signaler(compte, e); };
  const chacun = (f: (a: Artisan) => void) => { for (const a of [B, A]) { systeme.mener(compte, a.id); f(a); } };
  const metier = (m?: MetierId): MetierId => m ?? 'cuisinier';
  switch (o.type) {
    case 'tuer': dit({ type: 'monstre-vaincu', monstre: o.monstre ?? D.tout.monstres.find(m => m.famille === o.famille)!.id, n: o.n }); break;
    case 'vaincre-groupe': dit({ type: 'groupe-vaincu', zone: q.zone ?? '' }, o.n); break;
    case 'vaincre-boss': dit({ type: 'boss-vaincu', boss: o.boss, zone: q.zone ?? '' }); break;
    case 'donjon': dit({ type: 'donjon-fini', donjon: o.donjon, difficulte: 0 }); break;
    case 'visiter': systeme.arriver(compte, { carte: o.carte }); break;
    case 'voyager': dit({ type: 'voyage', moyen: o.moyen }, o.n); break;
    case 'commande': dit({ type: 'commande-reussie', commande: o.commande ?? 'fait-main' }, o.n); break;
    case 'duel': dit({ type: 'duel-gagne', pnj: o.pnj }); break;
    case 'geste': dit({ type: 'geste', classe: A.classe, n: o.n }); break;
    case 'chasse': dit({ type: 'compteur', compteur: 'chasses', n: o.n }); break;
    case 'recolter': chacun(() => { const r = D.tout.recoltes.find(x => (o.ressource ? x.id === o.ressource : x.metier === o.metier))!; dit({ type: 'recolte', ressource: r.id, metier: r.metier, n: o.n }); }); break;
    case 'fabriquer': chacun(a => { const objet = o.objet ?? 'pain-de-route'; dit({ type: 'fabrication', objet, metier: metier(o.metier), n: o.n }); donner(a, objet, o.n); }); break;
    case 'ville': chacun(() => dit(o.geste === 'vendre' ? { type: 'vente', ble: 1 } : { type: 'compteur', compteur: { acheter: 'achats', livrer: 'commandes-du-jour', concours: 'concours-matchs', prime: 'primes' }[o.geste], n: 1 }, o.n)); break;
    case 'equiper': chacun(a => { for (const ref of o.panoplie ? D.panoplie(o.panoplie).pieces : [o.objet ?? D.tout.objets.find(x => x.equipement?.emplacement === 'toque' && x.niveau <= a.niveau && !x.equipement.condition)!.id]) { donner(a, ref, 1); systeme.equiper(a, a.sac.findLast(x => x.ref === ref)!.uid); } }); break;
    case 'rapporter': if (!remis.has(o.objet) || D.tout.monstres.some(m => m.butin.some(b => b.objet === o.objet))) for (const a of [A, B]) donner(a, o.objet, Math.max(0, o.n - systeme.compter(a, o.objet))); break;
    default: break;
  }
}
/** Joue une quête à deux. Renvoie l'état des deux à la fin. */
function jouer(q: QueteDef): [Artisan, Artisan] {
  const compte = systeme.nouveauCompte();
  jeu.installer(compte);
  for (const nom of ['Ana', 'Bo']) systeme.creerArtisan(compte, { nom, classe: classeDe(q), apparence: { sexe: 'f' } as Artisan['apparence'], niveau: 200 });
  systeme.definirBrigade(compte, compte.artisans.map(a => a.id));
  const [A, B] = compte.artisans as [Artisan, Artisan];
  for (const a of [A, B]) preparer(q, a, compte);
  if (q.donneur && D.existe('pnj', q.donneur)) parler(compte, q.donneur, a => a.type === 'accepter-quete' && a.quete === q.id);
  for (let tour = 0; tour < 40 && A.quetes[q.id]?.etat === 'encours'; tour++) {
    const p = systeme.progression(A, q.id)!, valide = (a: { type: string; quete?: string }) => a.type === 'valider-etape' && a.quete === q.id;
    for (const { def, fait, total } of p.objectifs) if (fait < total || def.type === 'rapporter') accomplir(compte, q, def);
    for (const { def } of p.objectifs) {
      if (A.quetes[q.id]!.etape !== p.etape.id || A.quetes[q.id]!.etat === 'faite') break;
      if (def.type === 'parler') parler(compte, def.pnj, valide);
      if (def.type === 'rapporter') parler(compte, def.a ?? q.donneur, valide);
    }
    for (const x of D.tout.pnj) if (systeme.quetesARendre(A, x.id).some(y => y.id === q.id)) { parler(compte, x.id, a => a.type === 'terminer-quete' && a.quete === q.id); break; }
  }
  return [A, B];
}

describe('à deux', () => {
  it('toutes les quêtes vont au bout pour les deux, récompense au choix comprise', () => {
    const enPlan: string[] = [], pieces: string[] = [], ou = (a: Artisan, q: QueteDef) => (a.quetes[q.id]?.etat === 'faite' ? 'faite' : a.quetes[q.id]?.etape ?? 'pas prise');
    for (const q of D.tout.quetes) {
      const [A, B] = jouer(q);
      if (ou(A, q) !== 'faite' || ou(B, q) !== 'faite') enPlan.push(`${q.id} : ${ou(A, q)} / ${ou(B, q)}`);
      // Bêtes, outils, vêtements : au sac ou déjà portés, chacun a les siens
      const siennes = (a: Artisan) => [...a.sac, ...Object.values(a.equipement)].filter(o => D.objet(o.ref).equipement).map(o => o.ref).sort().join();
      if (siennes(A) !== siennes(B)) pieces.push(`${q.id} : ${siennes(A)} / ${siennes(B)}`);
    }
    expect(enPlan).toEqual([]);
    expect(pieces).toEqual([]);
  });
  it('une dernière étape qui remet un objet à quelqu\'un d\'autre se finit chez lui, pas chez qui a donné la quête', () => {
    const vues: string[] = [];
    for (const q of D.tout.quetes) {
      const e = q.etapes.at(-1)!, o = e.objectifs.find((x): x is Extract<ObjectifDef, { type: 'rapporter' }> => x.type === 'rapporter' && !!x.a && x.a !== q.donneur);
      if (!o) continue;
      vues.push(q.id);
      const compte = systeme.nouveauCompte();
      jeu.installer(compte);
      const a = systeme.creerArtisan(compte, { nom: 'Ana', classe: classeDe(q), apparence: { sexe: 'f' } as Artisan['apparence'], niveau: 200 }), prete = (pnj?: string) => systeme.quetesARendre(a, pnj).some(x => x.id === q.id);
      preparer(q, a, compte);
      a.quetes[q.id] = { etat: 'encours', etape: e.id, compteurs: e.objectifs.map(() => 0) };
      a.queteSuivie = q.id;
      donner(a, o.objet, o.n);
      expect([prete(), prete(q.donneur), systeme.marqueurPnj(compte, a, q.donneur) === 'a-rendre', systeme.ciblesDeQuete(a, q.id).map(c => c.pnj)], q.id).toEqual([false, false, false, [o.a]]);
      expect(parler(compte, q.donneur, x => x.type === 'terminer-quete' && x.quete === q.id), `${q.id} chez ${q.donneur}`).toBe(false);
      expect(parler(compte, o.a!, x => x.type === 'terminer-quete' && x.quete === q.id), `${q.id} chez ${o.a}`).toBe(true);
      expect([a.quetes[q.id]!.etat, systeme.compter(a, o.objet)], q.id).toEqual(['faite', 0]);
      const bete = (e.dialogue ? contenuCourant().dialogues.get(e.dialogue)!.noeuds : []).flatMap(n => n.reponses.flatMap(r => r.actions ?? [])).filter(x => x.type === 'donner');
      for (const b of bete) expect(systeme.compter(a, b.objet) + Object.values(a.equipement).filter(x => x.ref === b.objet).length, `${q.id} : ${b.objet}`).toBeGreaterThan(0);
    }
    expect(vues.length).toBeGreaterThan(5);
  });
  it('aucune conversation ne fait avancer l\'étape avant d\'avoir tout donné : partir au milieu ne coûte rien', () => {
    const tot: string[] = [], compte = new Set(['donner', 'ble', 'xp', 'etape', 'accepter-quete', 'terminer-quete']);
    for (const q of D.tout.quetes) for (const e of q.etapes) {
      const noeuds = e.dialogue ? contenuCourant().dialogues.get(e.dialogue)!.noeuds : [], suite = (id: string | undefined) => noeuds.find(n => n.id === id)?.reponses ?? [];
      for (const r of noeuds.flatMap(n => n.reponses)) if (r.vers && r.actions?.some(a => compte.has(a.type))) {
        const vus = new Set([r.vers]);
        for (const id of vus) for (const s of suite(id)) { if (s.actions?.some(a => a.type === 'donner')) tot.push(`${q.id}/${e.id} : « ${r.texte} » avant « ${s.texte} »`); if (s.vers) vus.add(s.vers); }
      }
    }
    expect(tot).toEqual([]);
  });
  it('à deux, la première quête coiffe les deux, et l\'expérience d\'une conversation va aux deux', () => {
    const compte = systeme.nouveauCompte();
    jeu.installer(compte);
    for (const nom of ['Ana', 'Bo']) systeme.creerArtisan(compte, { nom, classe: 'levainqueur', apparence: { sexe: 'f' } as Artisan['apparence'] });
    systeme.definirBrigade(compte, compte.artisans.map(a => a.id));
    for (const a of compte.artisans) a.quetes['premier-service'] = { etat: 'encours', etape: 'e3', compteurs: [0] };
    const avant = compte.artisans.map(a => a.xp);
    expect(parler(compte, 'mere-fournil-du-fourneau', a => a.type === 'donner' && a.objet === 'toque-d-apprenti')).toBe(true);
    expect(compte.artisans.map((a, i) => [a.quetes['premier-service']!.etape, systeme.compter(a, 'toque-d-apprenti'), a.xp > avant[i]!])).toEqual([['e4', 1, true], ['e4', 1, true]]);
  });

  const HISTOIRE = 'petit-a-petit-l-oiseau-fait-son-prix', LETTRE = 'lettre-a-la-corporation';
  const duo = (): { compte: Compte; A: Artisan; B: Artisan } => {
    const compte = systeme.nouveauCompte();
    jeu.installer(compte);
    for (const nom of ['Ana', 'Bo']) systeme.creerArtisan(compte, { nom, classe: 'levainqueur', apparence: { sexe: 'f' } as Artisan['apparence'], niveau: 15 });
    systeme.definirBrigade(compte, compte.artisans.map(a => a.id));
    const [A, B] = compte.artisans as [Artisan, Artisan];
    for (const a of [A, B]) preparer(D.quete(HISTOIRE), a, compte);
    return { compte, A, B };
  };
  it('une ancienne partie où l\'équipier n\'a jamais eu la lettre la lui rend, une seule fois', () => {
    const { compte, B } = duo();
    B.quetes[HISTOIRE] = { etat: 'encours', etape: 'e2', compteurs: D.quete(HISTOIRE).etapes[1]!.objectifs.map(() => 0) };
    const r = systeme.chargerCompte(JSON.stringify(compte)), lui = r.compte.artisans[1]!;
    expect(systeme.compter(lui, LETTRE)).toBe(1);
    expect(r.reparations.join()).toMatch(/Bo\s:\s«\sLettre/);
    const encore = systeme.chargerCompte(JSON.stringify(r.compte));
    expect(systeme.compter(encore.compte.artisans[1]!, LETTRE)).toBe(1);
    expect(encore.reparations).toEqual([]);
  });
  it('une monture de quête due à l\'équipier d\'une ancienne partie lui revient, une seule fois', () => {
    const { compte, A, B } = duo(), id = 'un-grand-bol-d-air', bete = 'hippo-campagne';
    for (const a of [A, B]) faite(a, id);
    donner(A, bete, 1);
    const vieux = JSON.parse(JSON.stringify(compte)); vieux.version = 2;
    const r = systeme.chargerCompte(vieux), combien = (c: Compte) => c.artisans.map(a => systeme.compter(a, bete));
    expect(combien(r.compte)).toEqual([1, 1]);
    expect(combien(systeme.chargerCompte(JSON.stringify(r.compte)).compte)).toEqual([1, 1]);
  });
  it('une bête remise au milieu d\'une quête encore ouverte revient aussi à l\'équipier, sans jamais doubler', () => {
    const { compte, A, B } = duo(), q = D.quete('prives-de-desert'), bete = 'fennectar', apres = q.etapes.find(e => e.id === 'e4')!, combien = (c: Compte) => c.artisans.map(a => systeme.compter(a, bete));
    for (const a of [A, B]) a.quetes[q.id] = { etat: 'encours', etape: apres.id, compteurs: apres.objectifs.map(() => 0) };
    donner(A, bete, 1);
    const vieux = JSON.parse(JSON.stringify(compte)); vieux.version = 2;
    const { compte: c } = systeme.chargerCompte(vieux);
    expect(combien(c)).toEqual([1, 1]);
    // Reprise du début, la conversation ne la redonne ni à l'un ni à l'autre
    jeu.installer(c);
    for (const a of c.artisans) systeme.executer(c, a, [{ type: 'valider-etape', quete: q.id, etape: 'e3', pnj: 'x' } as unknown as ActionDialogue, { type: 'donner', objet: bete, n: 1 } as ActionDialogue]);
    expect(combien(c)).toEqual([1, 1]);
    // Avant l'étape du cadeau, personne n'y a droit
    for (const a of [A, B]) a.quetes[q.id] = { etat: 'encours', etape: 'e2', compteurs: [0] };
    const tot = JSON.parse(JSON.stringify(compte)); tot.version = 2; tot.artisans[0].sac = [];
    expect(combien(systeme.chargerCompte(tot).compte)).toEqual([0, 0]);
  });
  it('abandonner et reprendre une quête ne donne pas une deuxième monture', () => {
    const { compte, A } = duo(), q = D.quete('ne-sous-une-bonne-feuille'), don = q.etapes.map(e => contenuCourant().dialogues.get(e.dialogue ?? '')).flatMap(d => d?.noeuds ?? []).flatMap(n => n.reponses).flatMap(r => r.actions ?? []).find(a => a.type === 'donner')!;
    A.niveau = 200;
    for (let i = 0; i < 3; i++) systeme.executer(compte, A, [{ type: 'valider-etape', quete: q.id, etape: q.etapes[0]!.id, pnj: 'x' } as unknown as ActionDialogue, don]);
    // La première va droit à sa place ; il n'y en a pas d'autre dans le sac
    expect([A.equipement.monture?.ref ?? A.equipement.mascotte?.ref, systeme.compter(A, don.objet)]).toEqual([don.objet, 0]);
  });
  it('le Moineau-Prix du chapitre attend chaque artisan du compte, même si un autre l\'a déjà battu', () => {
    const { compte, B } = duo();
    systeme.signaler(compte, { type: 'boss-vaincu', boss: 'moineau-prix', zone: 'grand-etal' });
    systeme.mener(compte, B.id);
    expect(systeme.combatImplantation(compte)).toBeNull();
    const i = D.quete(HISTOIRE).etapes.findIndex(e => e.objectifs.some(o => o.type === 'vaincre-boss'));
    B.quetes[HISTOIRE] = { etat: 'encours', etape: D.quete(HISTOIRE).etapes[i]!.id, compteurs: [0] };
    expect(systeme.combatImplantation(compte)?.monstres.length).toBeGreaterThan(0);
    systeme.signaler(compte, { type: 'boss-vaincu', boss: 'moineau-prix', zone: 'grand-etal' });
    expect(systeme.combatImplantation(compte)).toBeNull();
  });
});

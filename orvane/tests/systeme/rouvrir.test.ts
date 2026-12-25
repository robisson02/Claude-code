// Fermer le jeu n'importe quand, jouer à plusieurs : tout le vrai contenu passé en revue pour ce que la relecture avait trouvé de travers.
import { beforeAll, describe, expect, it } from 'vitest';
import { chargerDisque } from '../../outils/charge-disque';
import { combat } from '../../src/combat';
import { verifierFin } from '../../src/combat/chute';
import { E } from '../../src/combat/interne';
import { contenuCourant, D } from '../../src/donnees';
import { monde } from '../../src/monde';
import { carteDeCombat } from '../../src/combat/cartes';
import { jeu } from '../../src/noyau/jeu';
import { systeme } from '../../src/systeme';
import type { ObjectifDef, QueteDef } from '../../src/types/contenu';
import type { ArtisanEtendu } from '../../src/systeme/etendu';
import type { Artisan, Compte } from '../../src/types/etat';

beforeAll(() => { chargerDisque(); jeu.sansSauvegarde(); });
const neuf = (n = 1, niveau = 200): { compte: Compte; l: Artisan[] } => {
  const compte = systeme.nouveauCompte(); jeu.installer(compte);
  const l = ['Ana', 'Bo'].slice(0, n).map(nom => systeme.creerArtisan(compte, { nom, classe: 'levainqueur', apparence: { sexe: 'f' } as Artisan['apparence'], niveau }));
  systeme.definirBrigade(compte, l.map(a => a.id));
  return { compte, l };
};
const rouvrir = (c: Compte): Compte => { const r = systeme.chargerCompte(JSON.stringify(c)).compte; jeu.installer(r); return r; };
const donner = (a: Artisan, ref: string, n = 1): void => { for (const o of systeme.creerObjets(ref, n, `essai/${a.id}`)) systeme.ajouterObjet(a, o); };
const total = (c: Compte, ref: string): number => [...c.gardeManger.objets, ...c.artisans.flatMap(a => a.sac)].filter(o => o.ref === ref).reduce((n, o) => n + (o.n ?? 1), 0);
/** Gagne le combat de la salle où l'on est, sans le jouer. */
const gagner = (compte: Compte): void => {
  const c = systeme.combatDonjon(compte)!, carte = monde.carte(c.contexte.carteId);
  const etat = combat.creerCombat({ carte: carteDeCombat(carte, carte.depart), graine: carte.id, artisans: systeme.brigade(compte).map(a => systeme.preparerCombat(a, 'ia')), monstres: c.monstres, options: { ...c.options, commande: 'auto' } });
  combat.commencer(etat);
  for (const x of E(etat).combattants) if (x.camp === 'monstres') { x.vivant = false; x.victuailles = 0; }
  verifierFin(E(etat), []);
  systeme.finDeCombat(compte, etat, c.contexte);
};
const quetes = (): QueteDef[] => D.tout.quetes.filter(q => q.type !== 'jour');
const encours = (a: Artisan, q: QueteDef, i: number, fait: (o: ObjectifDef) => boolean = () => false): void => {
  const e = q.etapes[i]!;
  a.quetes[q.id] = { etat: 'encours', etape: e.id, compteurs: e.objectifs.map(o => (fait(o) ? ('n' in o && o.n) || 1 : 0)) };
};

describe('rouvrir le jeu', () => {
  it('ne coupe l\'appétit de personne : chaque plat fait encore son effet', () => {
    const plats = D.tout.objets.filter(o => o.consommable?.effets.some(e => e.type === 'bonus')), perdus: string[] = [];
    for (const o of plats) {
      const { compte, l: [a] } = neuf(); a!.victuailles = 1; donner(a!, o.id);
      systeme.utiliserObjet(compte, a!, a!.sac.find(x => x.ref === o.id)!.uid);
      const repas = (x: Artisan) => JSON.stringify((x as ArtisanEtendu).repas), avant = repas(a!); expect(avant, o.id).toBeTruthy();
      if (repas(rouvrir(compte).artisans[0]!) !== avant) perdus.push(o.id);
    }
    expect(plats.length).toBeGreaterThan(30); expect(perdus).toEqual([]);
  });

  it('sur l\'addition du boss, ramène la brigade devant la porte du donjon', () => {
    const enfermes: string[] = [];
    for (const d of D.tout.donjons) {
      const { compte, l: [a] } = neuf(); donner(a!, d.cle); systeme.arriver(compte, { carte: d.porte.carte });
      expect(systeme.entrerDonjon(compte, d.id, 0).ok, d.id).toBe(true);
      for (let i = 0; i <= d.salles.length; i++) { gagner(compte); if (i < d.salles.length) systeme.salleSuivante(compte); }
      expect(systeme.visite(compte)?.type, d.id).toBe('fini');
      const r = rouvrir(compte), ou = r.artisans[0]!.position.carte;
      if (systeme.visite(r) || ou !== d.porte.carte) enfermes.push(`${d.id} : ${ou}`);
    }
    expect(enfermes).toEqual([]);
  });

  it('ne double pas un objet de quête rangé au garde-manger, et rend toujours celui qui manque', () => {
    const doubles: string[] = [], oublies: string[] = []; let vus = 0;
    for (const q of quetes()) q.etapes.forEach((e, i) => {
      const recus = new Map<string, number>();
      for (const d of q.etapes.slice(0, i).map(x => x.dialogue)) for (const n of contenuCourant().dialogues.get(d ?? '')?.noeuds ?? []) for (const r of n.reponses) for (const x of r.actions ?? []) if (x.type === 'donner') recus.set(x.objet, Math.max(recus.get(x.objet) ?? 0, x.n ?? 1));
      for (const o of e.objectifs) {
        const n = o.type === 'rapporter' ? recus.get(o.objet) : undefined;
        if (o.type !== 'rapporter' || !n || D.objet(o.objet).type !== 'quete') continue;
        const { compte, l: [a] } = neuf(); encours(a!, q, i);
        if (total(rouvrir(structuredClone(compte)), o.objet) < Math.min(o.n, n)) oublies.push(`${q.id}/${o.objet}`);
        jeu.installer(compte); donner(a!, o.objet, n); systeme.deposer(compte, a!, o.objet, n); vus++;
        if (total(rouvrir(compte), o.objet) !== n) doubles.push(`${q.id}/${o.objet}`);
      }
    });
    expect(vus).toBeGreaterThan(30); expect(doubles).toEqual([]); expect(oublies).toEqual([]);
  });

  it('au milieu d\'un donjon, la visite est toujours là, dans la même salle', () => {
    const d = D.tout.donjons[0]!, { compte, l: [a] } = neuf(); donner(a!, d.cle); systeme.arriver(compte, { carte: d.porte.carte });
    systeme.entrerDonjon(compte, d.id, 0); gagner(compte); systeme.salleSuivante(compte);
    const r = rouvrir(compte);
    expect(systeme.visite(r)).toMatchObject({ salle: 1, dedans: true }); expect(r.artisans[0]!.position.carte).toBe(d.salles[1]!.carte.id);
  });
});

describe('une quête à plusieurs', () => {
  /** Parle à cette personne et prend la conversation par tous ses chemins jusqu'à ce que la quête avance. */
  const conclure = (compte: Compte, pnj: string, avance: (c: Compte) => boolean): boolean => {
    const essayer = (c: Compte, d: ReturnType<typeof systeme.dialogue>, id: string | undefined, vus: readonly string[]): boolean => {
      const n = systeme.noeudDialogue(c, systeme.artisanActif(c)!, d, id);
      if (!n || vus.includes(n.id)) return false;
      return n.reponses.some(r => {
        const copie = structuredClone(c); jeu.installer(copie);
        if (r.actions && systeme.executer(copie, systeme.artisanActif(copie)!, r.actions).refuse) return false;
        return avance(copie) || (!!r.vers && essayer(copie, d, r.vers, [...vus, n.id]));
      });
    };
    jeu.installer(compte);
    const d = systeme.dialogue(compte, systeme.artisanActif(compte)!, D.pnj(pnj));
    return avance(compte) || essayer(compte, d, undefined, []);
  };

  it('un équipier prêt à remettre ses affaires les garde quand un autre parle à la même personne, puis finit son étape en menant', () => {
    const coinces: string[] = []; let vus = 0;
    for (const q of quetes()) q.etapes.forEach((e, i) => {
      for (const qui of new Set(e.objectifs.flatMap(o => (o.type === 'rapporter' ? [o.a ?? q.donneur] : [])))) {
        if (!D.existe('pnj', qui)) continue;
        const pourLui = (o: ObjectifDef): boolean => (o.type === 'rapporter' ? (o.a ?? q.donneur) === qui : o.type === 'parler' && o.pnj === qui);
        const pret = (): { compte: Compte; id: string } => {
          const { compte, l: [a, b] } = neuf(2);
          for (const z of D.tout.zones) compte.monde.zonesLiberees[z.id] = true;
          encours(b!, q, i, o => !pourLui(o));
          for (const o of e.objectifs) if (o.type === 'rapporter' && pourLui(o)) donner(b!, o.objet, o.n);
          systeme.mener(compte, a!.id);
          return { compte, id: b!.id };
        };
        const { compte, id } = pret(), avance = (c: Compte): boolean => { const x = c.artisans.find(a => a.id === id)!.quetes[q.id]!; return x.etat === 'faite' || x.etape !== e.id; };
        const seul = pret(); systeme.mener(seul.compte, id);
        if (!conclure(seul.compte, qui, avance)) continue;
        vus++;
        systeme.dialogue(compte, systeme.artisanActif(compte)!, D.pnj(qui)); systeme.mener(compte, id);
        if (!conclure(compte, qui, avance)) coinces.push(`${q.id}/${e.id}`);
      }
    });
    expect(vus).toBeGreaterThan(100); expect(coinces).toEqual([]);
  });

  it('une remise restée à moitié faite dans une ancienne partie se conclut quand même', () => {
    const q = D.quete('calcul-mental'), i = q.etapes.findIndex(e => e.objectifs.some(o => o.type === 'rapporter')), o = q.etapes[i]!.objectifs.find(x => x.type === 'rapporter')!;
    const { compte, l: [a] } = neuf(); encours(a!, q, i, () => true);
    expect(conclure(compte, ('a' in o && o.a) || q.donneur, c => c.artisans[0]!.quetes[q.id]!.etat === 'faite')).toBe(true);
  });

  it('chacun trouve qui sa quête demande, même si un autre a déjà libéré le pays', () => {
    const absents: string[] = [], { compte, l: [a] } = neuf(), faite = (id: string): void => { a!.quetes[id] = { etat: 'faite', etape: D.quete(id).etapes.at(-1)!.id, compteurs: [], fin: 0 }; };
    for (const z of D.tout.zones) compte.monde.zonesLiberees[z.id] = true;
    const avant = (q: QueteDef): string[] => q.prealables.flatMap(c => (c.type === 'quete' && c.etat === 'faite' ? [c.quete, ...avant(D.quete(c.quete))] : []));
    const vient = (id: string): boolean => { const c = D.pnj(id).condition, t = compte.monde.temps; for (let k = 0; k < 24; k++) { compte.monde.temps = t + 60 * k; if (!c || systeme.evaluer(c, compte, a!)) return true; } return false; };
    for (const q of quetes()) {
      a!.quetes = {}; avant(q).forEach(faite);
      if (D.existe('pnj', q.donneur) && !vient(q.donneur)) absents.push(`${q.id} : ${q.donneur} pour la prendre`);
      q.etapes.forEach((e, i) => {
        encours(a!, q, i);
        for (const o of e.objectifs) { const id = o.type === 'parler' || o.type === 'duel' ? o.pnj : o.type === 'rapporter' ? o.a ?? q.donneur : null; if (id && D.existe('pnj', id) && !vient(id)) absents.push(`${q.id}/${e.id} : ${id}`); }
      });
    }
    expect(absents).toEqual([]);
  });

  it('rejoindre la brigade sur la carte où l\'on était attendu compte comme y être venu', () => {
    const q = D.tout.quetes.find(x => x.etapes[0]!.objectifs.length === 1 && x.etapes[0]!.objectifs[0]!.type === 'visiter')!, o = q.etapes[0]!.objectifs[0]!, { compte, l: [a, b] } = neuf(2);
    systeme.definirBrigade(compte, [a!.id]);
    if (o.type === 'visiter') systeme.arriver(compte, { carte: o.carte });
    encours(b!, q, 0); systeme.definirBrigade(compte, [a!.id, b!.id]);
    expect(b!.quetes[q.id]!.etat === 'faite' || b!.quetes[q.id]!.etape !== q.etapes[0]!.id).toBe(true);
  });
});

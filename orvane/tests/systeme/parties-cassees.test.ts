// Des parties bien remplies, cassées au hasard : le jeu les ouvre quand même, et tout ce que l'écran demande répond.
import { beforeAll, describe, expect, it } from 'vitest';
import { chargerDisque } from '../../outils/charge-disque';
import { D } from '../../src/donnees';
import { monde } from '../../src/monde';
import { creerAlea } from '../../src/noyau/alea';
import { jeu } from '../../src/noyau/jeu';
import { systeme } from '../../src/systeme';
import { CHEZ_SOI } from '../../src/systeme/constantes';
import type { Alea } from '../../src/types/commun';
import type { Artisan, Compte } from '../../src/types/etat';

type Libre = Record<string | number, unknown>;
beforeAll(() => { chargerDisque(); jeu.sansSauvegarde(); });
const copie = <T>(x: T): T => JSON.parse(JSON.stringify(x)) as T;

/** Un peu de tout : deux artisans habillés, des quêtes, une chasse, des affiches, un repère, une tenue au portemanteau, des succès. */
function riche(): Compte {
  const c = systeme.nouveauCompte(); jeu.installer(c);
  const [ana, bo] = (['levainqueur', 'merlanceur'] as const).map((classe, i) => systeme.creerArtisan(c, { nom: ['Ana', 'Bo'][i]!, classe, apparence: { sexe: 'f' } as Artisan['apparence'], niveau: 60 })) as [Artisan, Artisan];
  systeme.definirBrigade(c, [ana.id, bo.id]); systeme.arriver(c, { carte: 'foret-noire.bedaine-bedaine' });
  for (const a of [ana, bo]) {
    a.ble = 5000;
    for (const d of D.tout.objets.filter(o => (o.equipement && o.niveau >= 50 && o.niveau <= 60) || (o.type === 'consommable' && o.niveau <= 60)).slice(0, 30)) for (const o of systeme.creerObjets(d.id, 2, a.id + d.id)) systeme.ajouterObjet(a, o);
    systeme.equiperMeilleur(a); systeme.repartir(a); systeme.accrocher(a, 0);
    for (const q of systeme.quetesProposees(c, a).slice(0, 6)) systeme.accepterQuete(c, a, q.id);
    a.quetes[CHEZ_SOI.quete] = { etat: 'faite', etape: 'e2', compteurs: [1, 1] };
  }
  for (const d of ['bergerie-superette', 'mare-au-bazar']) c.monde.donjonsFinis[d] = { fois: 2, meilleurDifficulte: 0, defis: [] };
  systeme.primes(c); systeme.commencerChasse(c, true); systeme.poserRepere(c, 'pres-sales.bele-ile-en-pres');
  systeme.avancerTemps(c, 90);
  return c;
}
/** La même partie à trois moments : dehors, dans l'Arrière-boutique, au fond d'un donjon. */
function modeles(): Compte[] {
  const c = riche(), l = [copie(c)];
  expect(systeme.entrerChezSoi(c).ok).toBe(true); l.push(copie(c)); systeme.sortirDeChezSoi(c);
  const d = D.donjon('chateau-des-fins-de-serie'), a = systeme.artisanActif(c);
  for (const o of systeme.creerObjets(d.cle, 1, 'clef')) systeme.ajouterObjet(a, o);
  systeme.arriver(c, { carte: d.porte.carte }); expect(systeme.entrerDonjon(c, d.id, 0).ok).toBe(true); l.push(copie(c));
  return l;
}
/** Tous les endroits d'une partie, rangés par sorte, pour casser aussi souvent un champ rare qu'un champ répété mille fois. */
function endroits(o: unknown): (string | number)[][][] {
  const parSorte = new Map<string, (string | number)[][]>();
  const voir = (x: unknown, p: (string | number)[]): void => {
    if (!x || typeof x !== 'object') return;
    for (const k of Object.keys(x)) { const q = [...p, k], sorte = q.map(y => (/^\d+$/.test(String(y)) ? '#' : String(y))).join('.').replace(/(quetes|compteurs|bestiaire|succes|donjonsFinis|recoltes|groupes|equipement)\.[^.]+/g, '$1.*'); parSorte.set(sorte, [...(parSorte.get(sorte) ?? []), q]); voir((x as Libre)[k], q); }
  };
  voir(o, []); return [...parSorte.values()];
}
const POUBELLE: unknown[] = [undefined, null, '', 'nulle-part', 0, -1, 1e12, 0.5, true, false, [], {}, [null], { a: 1 }, 'NaN', [[1, 2]], '9999999999999'];
const pioche = <T>(alea: Alea, l: readonly T[]): T => l[alea.entier(0, l.length - 1)]!;
function casser(alea: Alea, c: Libre, lieux: (string | number)[][][]): string {
  const fait: string[] = [];
  for (let n = alea.entier(1, 4); n > 0; n--) {
    const p = pioche(alea, pioche(alea, lieux)); let o: Libre | undefined = c;
    for (const x of p.slice(0, -1)) o = o && typeof o === 'object' ? o[x] as Libre : undefined;
    if (!o || typeof o !== 'object') continue;
    const v = pioche(alea, POUBELLE), x = p.at(-1)!;
    if (v !== undefined) o[x] = copie(v); else if (Array.isArray(o)) o.splice(Number(x), 1); else delete o[x];
    fait.push(`${p.join('.')} = ${JSON.stringify(v)}`);
  }
  return fait.join(' ; ');
}
/** Ce que le titre, la carte et les panneaux lisent. */
function tourDuProprietaire(c: Compte): void {
  jeu.installer(c); const chef = systeme.artisanActif(c), ici = chef.position.carte;
  expect(systeme.brigade(c).length).toBeGreaterThan(0);
  for (const a of c.artisans) { systeme.caracteristiques(a); systeme.sortsConnus(a); systeme.quetesPour(a); systeme.preparerCombat(a, 'ia'); systeme.portemanteau(a); for (const m of D.tout.metiers) systeme.niveauMetier(a, m.id); }
  systeme.cap(c, chef); systeme.chezSoi(c); systeme.chasse(c); systeme.primes(c); systeme.implantation(c); systeme.concours(c); systeme.serviceSansFin(c); systeme.visite(c); systeme.commandeDuJour(c); systeme.succes(c); systeme.curiosites(c);
  monde.carte(ici); monde.groupes(c, ici); monde.passages(c, ici); monde.pointsDeRecolte(c, ici); systeme.quetesProposees(c, chef);
  systeme.avancerTemps(c, 5); systeme.chezSoi(c)?.dedans ? systeme.sortirDeChezSoi(c) : systeme.entrerChezSoi(c);
}

describe('des parties cassées au hasard', () => {
  it('s\'ouvrent toutes, se lisent partout, et une partie réparée n\'a plus rien à réparer', () => {
    const l = modeles().map(m => ({ m, lieux: endroits(m) })), alea = creerAlea('parties cassées'), pannes: string[] = [], instables: string[] = []; let vides = 0, dites = 0;
    for (let i = 0; i < 240; i++) {
      const { m, lieux } = l[i % l.length]!, c = copie(m), fait = casser(alea, c as unknown as Libre, lieux);
      try {
        const r = systeme.chargerCompte(c); if (r.reparations.length) dites++;
        // La liste entière a été détruite : c'est la copie de secours qui répond (`jeu.charger`)
        if (!r.compte.artisans.length) { vides++; continue; }
        const encore = systeme.chargerCompte(copie(r.compte)).reparations; if (encore.length) instables.push(`${fait} → ${encore.join(' | ')}`);
        tourDuProprietaire(r.compte);
      } catch (e) { pannes.push(`${fait} → ${String((e as Error).stack ?? e).split('\n').slice(0, 3).join(' < ')}`); }
    }
    expect(pannes).toEqual([]); expect(instables).toEqual([]);
    // Assez de casse pour que l'essai serve à quelque chose, et presque toujours quelqu'un à sauver
    expect(dites).toBeGreaterThan(60); expect(vides).toBeLessThan(12);
  });
});

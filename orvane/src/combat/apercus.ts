// L'aperçu d'un sort : on le joue sur des copies de l'état, au plus bas et au plus haut, sans rien tirer au hasard.
import type { Case } from '../types/commun';
import type { ApercuSort, CibleApercu } from '../types/api';
import { copie, copieCase, refus } from './base';
import { sortDe, trouver, verifActif } from './combattants';
import { casesZone } from './grille';
import type { Etat, Force } from './interne';
import { executerSort, raisonLancer, zoneDe } from './lancer';
import { eclater } from './poses';
import { chanceMaitre } from './sorts';
import type { Evenement } from './types';
import { vueInterne } from './vues';

type Compte = { degats: number[]; soin: number[]; bouclier: number; tombe: boolean[]; effets: Evenement[]; raison?: string };
type Table = Map<string, Compte>;

function compter(table: Table, x: Evenement, mode: number): boolean {
  const id = 'cible' in x && x.cible ? x.cible : x.type === 'tombe' ? x.id : null;
  if (!id) return false;
  let p = table.get(id);
  if (!p) table.set(id, p = { degats: [0, 0, 0, 0], soin: [0, 0, 0, 0], bouclier: 0, tombe: [false, false, false, false], effets: [] });
  if (x.type === 'degats') { p.degats[mode]! += x.valeur; if (x.raison) p.raison = x.raison; }
  else if (x.type === 'soin') p.soin[mode]! += x.valeur;
  else if (x.type === 'tombe') p.tombe[mode] = true;
  else if (mode === 0) { if (x.type === 'bouclier') p.bouclier += x.valeur; if (x.type !== 'declenchement') p.effets.push(x); }
  return true;
}
const MODES: Force[] = [{ jet: 'min', maitre: false }, { jet: 'max', maitre: false }, { jet: 'min', maitre: true }, { jet: 'max', maitre: true }];

export function apercuSort(etat: Etat, id: string, sortId: string, cs?: Case): ApercuSort | { ok: false; raison: string } {
  const c = trouver(etat, id);
  if (!c || !c.vivant) return refus('Combattant absent');
  const sort = sortDe(c, sortId);
  if (!sort) return refus('Sort inconnu');
  const ou = cs ?? (sort.cible === 'soi' ? c.case! : (cs as unknown as Case)), r = verifActif(etat, id) ?? raisonLancer(etat, c, sort, ou);
  if (r) return refus(r);
  // Un objet posé a son propre taux de coup de maître : sa fourchette maître se montre aussi.
  const chance = chanceMaitre(c, sort.maitre);
  const chancePose = sort.effets.reduce((m, b) => (b.type === 'pose' && typeof b.maitre === 'number' ? Math.max(m, chanceMaitre(c, b.maitre)) : m), 0);
  const avecMaitre = chance > 0 || chancePose > 0, vue = vueInterne(etat, c.camp);
  const cibles: Table = new Map(), eclats: Table = new Map(), poses: Evenement[] = [], rebonds: Evenement[] = [];
  let zoneEclat: Case[] | null = null, toursEclat = 0;

  MODES.slice(0, avecMaitre ? 4 : 2).forEach((force, mode) => {
    const e = copie(vue), k = trouver(e, id)!, ev: Evenement[] = [], suite: Evenement[] = [];
    e.interne.apercu = force;
    executerSort(e, k, sortDe(k, sortId)!, copieCase(ou), ev);
    for (const x of ev) {
      const compte = compter(cibles, x, mode);
      if (mode > 0) continue;
      if (!compte && ['pose', 'invoque', 'bond', 'dans-le-dos', 'echange'].includes(x.type)) poses.push(x);
      if (x.type === 'rebond') rebonds.push(x);
    }
    // Une fournée qui cuit : ce qu'elle ferait si elle éclatait maintenant (les cibles peuvent bouger d'ici là).
    for (const x of ev) {
      if (x.type !== 'pose' || x.quoi !== 'fournee' || x.tours <= 0) continue;
      const o = e.sol.find(y => y.id === x.objet);
      if (!o) continue;
      if (mode === 0) { zoneEclat = casesZone(e, o.zone, o.origine, o.case, k.orientation).map(z => z.case); toursEclat = x.tours; }
      eclater(e, o, suite);
    }
    for (const x of suite) compter(eclats, x, mode);
  });

  const fourchette = (t: number[]) => (t[1] || t[3] ? { min: t[0]!, max: t[1]!, maitreMin: avecMaitre ? t[2]! : null, maitreMax: avecMaitre ? t[3]! : null } : null);
  const lister = (table: Table): CibleApercu[] => [...table].map(([idc, p]) => {
    const k = trouver(vue, idc);
    return {
      id: idc, nom: k?.nom ?? idc, camp: k?.camp ?? '', allie: k?.camp === c.camp, degats: fourchette(p.degats), soin: fourchette(p.soin), bouclier: p.bouclier || null,
      tombe: p.tombe[0] ? 'sur' : p.tombe.some(Boolean) ? 'possible' : null, effets: p.effets, ...(p.raison ? { raison: p.raison } : {})
    };
  });
  return {
    ok: true, sortId, case: copieCase(ou), zone: zoneDe(etat, c, sort, ou), chanceMaitre: chance || chancePose, cm: sort.cm, cibles: lister(cibles), poses, rebonds,
    eclatement: zoneEclat ? { zone: zoneEclat, tours: toursEclat, cibles: lister(eclats) } : null
  };
}

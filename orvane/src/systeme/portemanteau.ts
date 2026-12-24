// Le portemanteau : des tenues entières gardées prêtes (pièces, points, sorts), qu'on enfile d'un toucher.
import { D } from '../donnees';
import { ELEMENTS } from '../types/commun';
import type { Resultat } from '../types/api';
import type { Artisan, CapitalArtisan, Emplacement, InstanceObjet, TenueGardee } from '../types/etat';
import { pieces } from './caracteristiques';
import { EMPLACEMENTS } from './constantes';
import { poserTenue } from './equipement';
import { objet, qualiteJet } from './objets';
import { refus } from './outils';
import { capitalTotal, capitalUtilise } from './points';
import { changement, grouper } from './signaux';
import { barre, sortsConnus } from './sorts';

/** Les patères de chaque artisan. */
export const PATERES = 4;

/** Une patère : ce qu'elle garde, si c'est ce qu'on porte en ce moment (tout ce qui en reste), et le nom de ce qui n'est plus là. */
export interface Patere { tenue: TenueGardee | null; portee: boolean; manque: string[] }

const memesPoints = (a: CapitalArtisan, b: CapitalArtisan): boolean => a.victuailles === b.victuailles && ELEMENTS.every(e => a.affinites[e] === b.affinites[e]);
const choisis = (a: Artisan): TenueGardee['sorts'] => Object.fromEntries(sortsConnus(a).filter(s => s.debloque).map(s => [s.emplacement, s.choisi]));
const nom = (ref: string): string => (D.existe('objet', ref) ? objet(ref).nom : 'une pièce disparue');
const gardee = (a: Artisan, i: number): TenueGardee | null => a.portemanteau?.[i] ?? null;

/** Les exemplaires d'une tenue parmi ce que l'artisan porte et transporte : le même d'abord, sinon le meilleur du même modèle. */
function retrouver(a: Artisan, t: TenueGardee): { choix: { emplacement: Emplacement; uid: string }[]; manque: string[] } {
  const tout = [...pieces(a.equipement).map(([, o]) => o), ...a.sac], pris = new Set<string>(), trouve = new Map<Emplacement, InstanceObjet>(), voulues = Object.entries(t.pieces) as [Emplacement, { uid: string; ref: string }][];
  const prendre = (p: Emplacement, o: InstanceObjet | undefined): void => { if (o) { pris.add(o.uid); trouve.set(p, o); } };
  for (const [p, { uid, ref }] of voulues) prendre(p, tout.find(o => o.uid === uid && o.ref === ref));
  for (const [p, { ref }] of voulues) if (!trouve.has(p)) prendre(p, tout.filter(o => o.ref === ref && !pris.has(o.uid)).sort((x, y) => (qualiteJet(y) ?? 0) - (qualiteJet(x) ?? 0))[0]);
  return { choix: [...trouve].map(([emplacement, o]) => ({ emplacement, uid: o.uid })), manque: voulues.filter(([p]) => !trouve.has(p)).map(([, { ref }]) => nom(ref)) };
}
export function portemanteau(a: Artisan): Patere[] {
  const sorts = choisis(a);
  return Array.from({ length: PATERES }, (_, i): Patere => {
    const tenue = gardee(a, i);
    if (!tenue) return { tenue, portee: false, manque: [] };
    const { choix, manque } = retrouver(a, tenue);
    const portee = choix.length === pieces(a.equipement).length && choix.every(c => a.equipement[c.emplacement]?.uid === c.uid) && memesPoints(a.capital, tenue.capital) && Object.entries(sorts).every(([n, v]) => (tenue.sorts[+n] ?? 'base') === v);
    return { tenue, portee, manque };
  });
}
/** Garde sur cette patère ce que l'artisan porte, où vont ses points, et ses sorts. */
export function accrocher(a: Artisan, i: number): Resultat {
  if (!Number.isInteger(i) || i < 0 || i >= PATERES) return refus('Cette patère n\'existe pas.');
  const l = Array.from({ length: PATERES }, (_, k) => gardee(a, k));
  l[i] = { pieces: Object.fromEntries(pieces(a.equipement).map(([p, o]) => [p, { uid: o.uid, ref: o.ref }])), capital: structuredClone(a.capital), sorts: choisis(a), barre: [...a.barre] };
  a.portemanteau = l;
  changement('portemanteau', a);
  return { ok: true };
}
export function decrocher(a: Artisan, i: number): Resultat {
  if (!gardee(a, i)) return refus('Cette patère est déjà vide.');
  a.portemanteau![i] = null;
  if (!a.portemanteau!.some(Boolean)) delete a.portemanteau;
  changement('portemanteau', a);
  return { ok: true };
}
/** Enfile la tenue d'une patère. Ce qui n'est plus dans le sac laisse sa place vide ; les points gagnés depuis restent à placer. */
export function enfiler(a: Artisan, i: number): Resultat & { manque: string[] } {
  const t = gardee(a, i);
  if (!t) return { ...refus('Cette patère est vide : garde d\'abord une tenue.'), manque: [] };
  const { choix, manque } = retrouver(a, t);
  grouper('equipement', () => {
    poserTenue(a, choix, () => { if (capitalUtilise(t.capital) <= capitalTotal(a.niveau)) a.capital = structuredClone(t.capital); });
    a.sorts = { ...a.sorts, ...t.sorts }; a.barre = [...t.barre]; a.barre = barre(a);
    changement('sorts', a);
  });
  return { ok: true, manque };
}
/** Une pièce gardée sur une patère : on y tient. Les numéros des patères, à partir de 1. */
export const pateresDe = (a: Artisan, uid: string): number[] => (a.portemanteau ?? []).flatMap((t, i) => (t && Object.values(t.pieces).some(p => p?.uid === uid) ? [i + 1] : []));

/** Une sauvegarde abîmée : ne reste que ce qui a la bonne forme. */
export function portemanteauSur(v: unknown): Artisan['portemanteau'] {
  if (!Array.isArray(v)) return undefined;
  const table = (x: unknown): Record<string, unknown> => (x && typeof x === 'object' && !Array.isArray(x) ? x as Record<string, unknown> : {}), entier = (x: unknown): number => (typeof x === 'number' && Number.isInteger(x) && x >= 0 ? x : 0);
  const l = Array.from({ length: PATERES }, (_, i): TenueGardee | null => {
    if (!v[i] || typeof v[i] !== 'object') return null;
    const t = table(v[i]), capital = table(t.capital), affinites = table(capital.affinites);
    return {
      pieces: Object.fromEntries(Object.entries(table(t.pieces)).flatMap(([p, o]) => { const { uid, ref } = table(o); return (EMPLACEMENTS as readonly string[]).includes(p) && typeof uid === 'string' && typeof ref === 'string' ? [[p, { uid, ref }]] : []; })),
      capital: { affinites: Object.fromEntries(ELEMENTS.map(e => [e, entier(affinites[e])])) as CapitalArtisan['affinites'], victuailles: entier(capital.victuailles) },
      sorts: Object.fromEntries(Object.entries(table(t.sorts)).filter(([n, x]) => /^\d+$/.test(n) && (x === 'base' || x === 'declinaison'))) as TenueGardee['sorts'],
      barre: Array.isArray(t.barre) ? t.barre.map(x => (typeof x === 'string' ? x : '')) : []
    };
  });
  return l.some(Boolean) ? l : undefined;
}

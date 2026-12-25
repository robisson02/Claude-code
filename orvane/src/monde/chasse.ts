// Les pistes de la chasse aux Tresses d'or : une direction, et un décor nommé à reconnaître en marchant tout droit.
// Un bon indice se voit pour la première fois sur la bonne carte : il n'est ni au départ, ni sur les cartes que l'on traverse avant.
import type { CarteJouable } from '../types/api';
import type { Alea, Bord, Case } from '../types/commun';
import { decorNomme } from './decors';
import { BORDS, OPPOSE, noeud } from './graphe';
import { monde } from '.';
import { aPied, autourDe, secretsDe } from './secrets';

export interface Piste {
  /** On marche tout droit par ce bord… */
  bord: Bord;
  /** … jusqu'à voir ce décor, sur cette carte. */
  decor: string;
  carte: string;
}
/** `plusLoin` : cartes à traverser, au plus. `nombre` : un décor répété davantage sur une carte n'est plus un repère. `haut` : en cases ; plus bas, le doigt le manque. `duPays` : le poids d'un décor propre au pays ; les curiosités, semées partout, en ont un de 1. */
export const PISTE = { plusLoin: 4, nombre: 4, haut: 0.85, duPays: 2.5 };

/** Un décor que l'on peut aller fouiller, et les cases d'où on le touche. */
export interface Trace { decor: string; case: Case; emprise: [number, number]; acces: Case[] }

/** Les décors d'une carte qui peuvent servir d'indice, par nom. `nombre` : au plus tant du même. */
export function traces(c: CarteJouable, nombre: number = PISTE.nombre): Map<string, Trace[]> {
  const parNom = new Map<string, CarteJouable['decors']>(), l = new Map<string, Trace[]>();
  for (const d of c.decors) { const n = decorNomme(d.id); if (n && n.usage !== 'donjon' && n.hauteur >= PISTE.haut) parNom.set(d.id, [...(parNom.get(d.id) ?? []), d]); }
  if (!parNom.size) return l;
  const libre = aPied(c), dans = ([x, y]: Case, { case: [a, b], emprise: [w, h] = [1, 1] }: CarteJouable['decors'][number]): boolean => x <= a && x > a - w && y <= b && y > b - h;
  // Un décor que l'on touche déjà pour autre chose (un passage, un secret) ne se fouille pas
  const pris = new Set([...c.decors.filter(d => c.passages.some(p => dans(p.case, d))).map(d => d.id), ...secretsDe(c).filter(s => s.decor >= 0).map(s => c.decors[s.decor]!.id)]);
  for (const [decor, poses] of parNom) {
    if (poses.length > nombre || pris.has(decor)) continue;
    const bons = poses.map(d => ({ decor, case: d.case, emprise: d.emprise ?? [1, 1] as [number, number] })).map(t => ({ ...t, acces: autourDe(t).filter(libre) })).filter(t => t.acces.length);
    if (bons.length) l.set(decor, bons);
  }
  return l;
}

/** Les cartes que l'on traverse en marchant tout droit, celle du départ comprise. `permise` : on ne s'aventure pas dans un pays trop rude. */
export function toutDroit(depart: string, bord: Bord, permise: (zone: string) => boolean = () => true, plusLoin: number = PISTE.plusLoin): string[] {
  const l = [depart];
  for (let v = monde.voisine(depart, bord); v && l.length <= plusLoin && !l.includes(v) && permise(noeud(v).zone.id); v = monde.voisine(v, bord)) l.push(v);
  return l;
}

/** Un indice au départ de cette carte ; null si aucun chemin n'en montre. `faits` : décors déjà fouillés, à éviter. `venu` : par où l'on est arrivé ici : on ne revient sur ses pas qu'à défaut. */
export function piste(depart: string, alea: Alea, o: { permise?: (zone: string) => boolean; faits?: readonly string[]; venu?: Bord | undefined } = {}): Piste | null {
  const demiTour = o.venu && OPPOSE[o.venu], bords = [...alea.melange(BORDS.filter(b => b !== demiTour)), ...(demiTour ? [demiTour] : [])], faits = new Set(o.faits);
  // De plus en plus souple : un décor déjà fouillé vaut mieux que pas d'indice, un décor répété aussi
  for (const [sauf, nombre] of [[faits, PISTE.nombre], [new Set<string>(), PISTE.nombre], [new Set<string>(), 12]] as const) for (const bord of bords) {
    const vus = new Set<string>(), possibles: { valeur: Piste; poids: number }[] = [];
    toutDroit(depart, bord, o.permise).forEach((id, k) => {
      const c = monde.carte(id), noms = [...new Set(c.decors.map(d => d.id))];
      // Rien au large : la malle n'y trouverait pas la place de sortir de terre
      if (k && !c.flot) for (const decor of traces(c, nombre).keys()) if (!vus.has(decor) && !sauf.has(decor)) possibles.push({ valeur: { bord, decor, carte: id }, poids: (decorNomme(decor)?.usage === 'curiosite' ? 1 : PISTE.duPays) / k });
      for (const n of noms) vus.add(n);
    });
    const p = alea.pondere(possibles);
    if (p) return p;
  }
  return null;
}

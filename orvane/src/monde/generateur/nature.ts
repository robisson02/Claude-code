// Le squelette des pays de plein air : une grande clairière, une ou deux autres en quinconce, des chemins souples qui relient tout.
import type { Bord } from '../../types/commun';
import { type Arene, type Ebauche, pointSortie } from './ebauche';
import { borne } from './geometrie';
import { coteFosse, creuserFosse, franchir, surLaRive } from './formes';
import { ARENE, CHEMIN } from './toile';
import { type Point, courbe, distanceTrace, ondule } from './traces';

/** Choisit la clairière principale et les autres : un « S » qui descend la carte. Le rôle de la carte commande. */
export function choisirArenes(e: Ebauche): void {
  const { alea, style, ctx } = e, ouvert = (b: Bord) => !e.fermes.includes(b), role = ctx.role;
  const grand = role === 'village' ? 1.6 : role === 'remarquable' ? 2.4 : e.traits.has('clairiere') ? 1.4 : 0;
  const r = Math.min(10.8, style.clairiere[0] + alea.suivant() * (style.clairiere[1] - style.clairiere[0]) + grand), cote = alea.chance(0.5) ? 1 : -1, calme = grand > 1.5 ? 0.4 : 1;
  const u = cote * (1.5 + alea.suivant() * 2.5) * calme + (ouvert('E') ? 0 : -1.5) + (ouvert('O') ? 0 : 1.5);
  const v = 27 + alea.entier(-3, 3) * calme + (ouvert('N') ? 0 : -2) + (ouvert('S') ? 0 : 2) + (role === 'entree-donjon' ? 3 : 0);
  e.centre = { u: borne(u, -5.5, 5.5), v: borne(v, 21, 33), r };
  e.arenes = [e.centre];
  if (role === 'entree-donjon') {
    // L'esplanade de la porte, au fond, du côté opposé à la sortie du nord
    const nord = ctx.sorties.find(s => s.bord === 'N'), s = nord ? (nord.centre > 0 || (nord.centre === 0 && cote > 0) ? -1 : 1) : cote;
    e.arenes.push({ u: s * (nord ? 7.2 : 3), v: 15, r: 5 });
    return;
  }
  if (role === 'village' || role === 'remarquable') return;
  const s = Math.sign(e.centre.u) || 1;
  const seconde = (haut: boolean): Arene => ({ u: -s * (3.5 + alea.suivant() * 2.5), v: haut ? 9.5 + alea.suivant() * 2 : 43 + alea.suivant() * 2, r: 4.7 + alea.suivant() * 1.1 });
  const haute = ouvert('N') || alea.chance(0.55), basse = ouvert('S') || alea.chance(0.55) || !haute;
  if (haute) e.arenes.push(seconde(true));
  if (basse) e.arenes.push(seconde(false));
}

/** Relie les sorties aux clairières, par-dessus la rivière s'il y en a une. */
export function tracerChemins(e: Ebauche, o: { ondulation?: number; large?: (bord: Bord) => number; routes?: boolean } = {}): void {
  const { ctx, t, alea, style, centre } = e, demi = style.chemin, a = (n: string) => e.traits.has(n);
  const haute = e.arenes.find(x => x !== centre && x.v < centre.v - 6), basse = e.arenes.find(x => x !== centre && x.v > centre.v + 6), donjon = ctx.role === 'entree-donjon';
  const tirer = (points: Point[], w: number, peint = true): void => {
    const g = alea.suivant() * 6, tr = courbe(points, x => w * (o.routes ? 1 : 0.9 + 0.2 * Math.abs(Math.sin(x * 5 + g))));
    if (peint) e.traces.push(tr);
    t.ouvrir((u, v) => distanceTrace(tr, u, v), CHEMIN);
  };
  const relier = (de: Point, vers: Point, w: number, droit = false, peint = true): void => {
    const pont = franchir(e, de, vers), etapes: Point[] = [de, ...pont, vers], points: Point[] = [];
    // Sur un pont on file droit ; ailleurs on ondule.
    for (let k = 0; k < etapes.length - 1; k++) {
      const tablier = pont.length === 2 && k === 1, cote = e.fosse ? coteFosse(e.fosse, k ? vers : de) : 0;
      const seg = tablier ? [etapes[k]!, etapes[k + 1]!] : ondule(alea, etapes[k]!, etapes[k + 1]!, droit ? 0.4 : o.ondulation ?? 2.2, 1).map(p => surLaRive(e, p, cote, w + 0.5));
      points.push(...(k ? seg.slice(1) : seg));
    }
    tirer(points.map(([u, v]) => [borne(u, -12.5, 12.5), borne(v, 2, 52)]), w, peint);
  };
  const c: Point = [centre.u, centre.v];
  if (haute) relier([haute.u, haute.v], c, demi, false, !o.routes || donjon);
  if (basse) relier([basse.u, basse.v], c, demi, false, !o.routes);
  for (const s of ctx.sorties) {
    const ns = s.bord === 'N' || s.bord === 'S', grand = a('croisement') || a(ns ? 'chemin-NS' : 'chemin-EO'), w = demi * (o.large?.(s.bord) ?? (grand ? 1.3 : 1)), bord = pointSortie(s, -1), pas = e.fosse ? surLaRive(e, pointSortie(s, 4), coteFosse(e.fosse, bord), w + 0.5) : pointSortie(s, 4);
    const but = grand || o.routes ? centre : s.bord === 'N' && haute && !donjon ? haute : s.bord === 'S' && basse ? basse : centre;
    tirer([bord, pas], w * 1.02);
    relier(pas, [but.u, but.v], w, grand || !!o.routes);
  }
}

/** Ouvre les clairières (contour irrégulier), creuse la rivière, pose les ponts. */
export function ouvrir(e: Ebauche, rond = false): void {
  const { t, bruit } = e;
  for (const a of e.arenes) t.ouvrir((u, v) => Math.hypot(u - a.u, (v - a.v) / 1.1) - a.r * (1 + (rond ? 0.05 : 0.2) * bruit(u + a.v, v - a.u, 6)), ARENE);
  creuserFosse(e);
  for (const f of e.travaux) f();
  e.travaux = [];
  t.mesurerRecul();
}

// Le panier : on coche plusieurs objets dans une grille, puis on les vend, dépose ou reprend d'un coup.
import type { InstanceObjet } from '../../../types/etat';
import { nombreCourt } from '../../../noyau/textes';
import { h, type Enfant } from '../../dom';
import type { Contexte } from '../../panneaux';
import { caseDuSac, type Rangee } from './objets';
import { compter, parLots } from './pieces';

/** `choisis` : la quantité prise de chaque pile ; `dernier` : la pile dont on règle la quantité. */
export interface Panier { choisis: Record<string, number>; dernier: string; montres: number }
export const panierVide = (): Panier => ({ choisis: {}, dernier: '', montres: 0 });
export const vider = (p: Panier): void => { p.choisis = {}; p.dernier = ''; };

/** Ce qu'il y a dans le panier ; ce qui a quitté la liste entre-temps en sort. */
export function contenu(p: Panier, liste: readonly InstanceObjet[]): { inst: InstanceObjet; n: number }[] {
  const la = new Map(liste.map(o => [o.uid, o]));
  for (const uid of Object.keys(p.choisis)) if (!la.has(uid)) delete p.choisis[uid];
  if (!(p.dernier in p.choisis)) p.dernier = '';
  return Object.entries(p.choisis).map(([uid, n]) => { const inst = la.get(uid)!; return { inst, n: p.choisis[uid] = Math.min(n, inst.n) }; });
}

export interface Grille { hote: HTMLElement; tout: () => void; marquer: () => void }
/** La grille à cocher : toucher prend toute la pile, toucher encore la repose. Rien n'est redessiné, seules les coches changent. `tient` : ce que « Tout cocher » laisse. */
export function grillePanier(c: Pick<Contexte<unknown>, 'corps' | 'quitter'>, p: Panier, liste: readonly Rangee[], o: { cle: string; mieux?: ReadonlySet<string>; tient?: (r: Rangee) => boolean; dessous?: (r: Rangee) => Enfant; change: () => void }): Grille {
  const hote = h('div.grille-objets.grille-panier'), piles = new Map(liste.map(r => [r.inst.uid, r.inst.n]));
  const cocher = (b: HTMLElement) => {
    const uid = b.dataset.uid!, n = p.choisis[uid], pris = b.querySelector('.case-objet__pris'), dit = n !== undefined && n < piles.get(uid)! ? nombreCourt(n) : '';
    b.setAttribute('aria-pressed', String(n !== undefined));
    if (n === undefined) pris?.remove();
    else if (pris) pris.textContent = dit;
    else b.append(h('span.case-objet__pris', { 'aria-hidden': 'true' }, dit));
  };
  const marquer = () => hote.querySelectorAll<HTMLElement>('.case-objet').forEach(cocher);
  const toucher = (r: Rangee) => {
    const { uid, n } = r.inst;
    if (uid in p.choisis) { delete p.choisis[uid]; if (p.dernier === uid) p.dernier = ''; } else { p.choisis[uid] = n; p.dernier = uid; }
    marquer();
    o.change();
  };
  parLots({ corps: c.corps, quitter: c.quitter, etat: p as unknown as Record<string, unknown> }, hote, liste, r => {
    const b = caseDuSac(r, { cle: `${o.cle}-${r.inst.uid}`, mieux: o.mieux?.has(r.inst.uid), choisi: false, clic: () => toucher(r) });
    b.dataset.uid = r.inst.uid;
    cocher(b);
    return o.dessous ? h('div.case-et-prix', null, b, o.dessous(r)) : b;
  });
  return { hote, marquer, tout: () => { const l = liste.filter(r => !o.tient?.(r)), tous = l.every(r => r.inst.uid in p.choisis); vider(p); if (!tous) for (const r of l) p.choisis[r.inst.uid] = r.inst.n; marquer(); o.change(); } };
}
/** Le compteur de la dernière pile touchée. */
export function compteurPanier(p: Panier, liste: readonly InstanceObjet[], redessiner: () => void, suivre?: () => void): HTMLElement | null {
  const o = p.dernier ? liste.find(x => x.uid === p.dernier) : undefined;
  return o && o.n > 1 ? compter(p.choisis[o.uid] ?? o.n, o.n, { cle: 'panier', poser: n => { p.choisis[o.uid] = n; }, suivre, redessiner }) : null;
}

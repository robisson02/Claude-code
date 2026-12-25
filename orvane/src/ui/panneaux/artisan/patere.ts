// Le portemanteau, sous l'artisan en pied : quatre patères, une tenue entière sur chacune.
import { son } from '../../../audio';
import { systeme } from '../../../systeme';
import { enumerer } from '../../../systeme/outils';
import type { Patere } from '../../../systeme/portemanteau';
import { message } from '../../../noyau/bus';
import { pluriel } from '../../../noyau/textes';
import { ELEMENTS, type Element } from '../../../types/commun';
import type { Artisan, Emplacement, TenueGardee } from '../../../types/etat';
import { iconeObjet, iconeUi } from '../../../rendu/icones';
import { choisir } from '../../base/boites';
import { bouton, element, fr } from '../../composants';
import { h } from '../../dom';
import { nomElement } from './mots';
import { dire } from './pieces';

/** Les éléments où vont ses points, les deux plus forts. */
const forts = (t: TenueGardee): Element[] => ELEMENTS.filter(e => t.capital.affinites[e] > 0).sort((a, b) => t.capital.affinites[b] - t.capital.affinites[a]).slice(0, 2);
const VISIBLES: readonly Emplacement[] = ['toque', 'tablier', 'outil', 'medaille', 'ceinture', 'sabots'];
/** Ce qu'on voit pendre : la toque, sinon la première pièce qui se voit. */
const piece = (t: TenueGardee): string | null => { const p = VISIBLES.find(x => t.pieces[x]); return p ? t.pieces[p]!.ref : Object.values(t.pieces)[0]?.ref ?? null; };
const pendue = (t: TenueGardee, taille: number): HTMLElement => { const ref = piece(t); return ref ? iconeObjet(systeme.objet(ref), taille) : iconeUi('menu-artisan', taille); };
/** « Flambée et Terroir, 9 pièces ». */
function decrire(t: TenueGardee): string {
  const els = forts(t).map(nomElement), n = Object.keys(t.pieces).length;
  return `${els.length ? enumerer(els) : t.capital.victuailles ? 'Victuailles' : 'Sans points'}, ${n ? pluriel(n, 'pièce') : 'rien sur le dos'}`;
}

function garder(a: Artisan, i: number): void { dire(systeme.accrocher(a, i), `Tenue gardée sur la patère ${i + 1} : pièces, points et sorts.`, 'equiper'); }
async function ouGarder(a: Artisan, l: readonly Patere[]): Promise<void> {
  // La même tenue pend déjà : on la remet à sa place, avec l'ordre des sorts d'aujourd'hui
  const deja = l.findIndex(p => p.portee && !p.manque.length);
  if (deja >= 0) { garder(a, deja); return; }
  if (l.every(p => !p.tenue)) { garder(a, 0); return; }
  const v = await choisir('Garder ma tenue', l.map((p, i) => ({ id: String(i), texte: p.tenue ? `Remplacer la patère ${i + 1}` : `Patère ${i + 1}`, detail: p.tenue ? decrire(p.tenue) : 'Vide', icone: p.tenue ? pendue(p.tenue, 34) : 'menu-plus' })), { texte: 'Pièces, points et sorts : tout reviendra d’un toucher.' });
  if (v !== null) garder(a, Number(v));
}
async function toucher(a: Artisan, p: Patere, i: number): Promise<void> {
  if (!p.tenue) { garder(a, i); return; }
  if (p.portee) {
    const v = await choisir(`Patère ${i + 1}`, [...(p.manque.length ? [{ id: 'garder', texte: 'La garder comme ça', detail: `Sans ${enumerer(p.manque)}.` }] : []), { id: 'vider', texte: 'Vider la patère', detail: 'Tu gardes tout sur toi.' }], { texte: 'Tu portes cette tenue.', annuler: 'Laisser' });
    if (v === 'garder') garder(a, i); else if (v) dire(systeme.decrocher(a, i), 'La patère est libre.');
    return;
  }
  const r = systeme.enfiler(a, i);
  if (!r.ok) { dire(r); return; }
  son.jouer('equiper');
  message(fr(`Tenue ${i + 1} : ${decrire(p.tenue)}.`), 'succes');
  if (r.manque.length) message(fr(`Plus dans ton sac : ${enumerer(r.manque)}.`), 'refus');
}

/** « Sur la patère 2 », si la pièce fait partie d'une tenue gardée. */
export function surPatere(a: Artisan, uid: string): string | null {
  const l = systeme.pateresDe(a, uid).map(String);
  return l.length ? l.length > 1 ? `Sur les patères ${enumerer(l)}` : `Sur la patère ${l[0]}` : null;
}
export function portemanteau(a: Artisan): HTMLElement {
  const l = systeme.portemanteau(a);
  return h('section.portemanteau', { 'aria-label': 'Portemanteau' },
    l.map((p, i) => {
      const t = p.tenue, b = h(`button.patere${t ? '' : '.patere--vide'}`, { type: 'button', data: { cle: `patere-${i}` }, 'aria-pressed': t ? String(p.portee) : null, 'aria-label': fr(`Patère ${i + 1} : ${t ? `${decrire(t)}${p.portee ? ', portée' : ''}${p.manque.length ? ', incomplète' : ''}` : 'vide'}`), onclick: () => void toucher(a, p, i) },
        t ? [pendue(t, 36), h('span.patere__points', { 'aria-hidden': 'true' }, forts(t).map(e => element(e, 17)))] : null);
      if (p.manque.length) b.append(h('span.patere__manque', { 'aria-hidden': 'true' }, '!'));
      return b;
    }),
    bouton('Garder', { genre: 'ardoise', petit: true, cle: 'garder-tenue', etiquette: 'Garder ma tenue sur une patère', clic: () => void ouGarder(a, l) }),
    l.some(p => p.tenue) ? null : h('p.portemanteau__mot', null, 'Garde ici jusqu’à quatre tenues : pièces, points et sorts. Un toucher, et tu changes de tout.'));
}

// La barre de sorts du combat : dans l'ordre choisi par le joueur, sur une ou deux rangées. Un appui long ouvre la fiche.
import type { CaseBarre } from '../../types/api';
import type { Combattant } from '../../combat/types';
import { D } from '../../donnees';
import { iconeObjet, iconeSort, iconeUi } from '../../rendu/icones';
import { appuiLong, h } from '../dom';
import { infobulle } from '../base/bulles';
import { partie, poserAttribut, poserTexte } from './outils';

/** L'ordre de la barre : le Coup d'outil, puis ce que le joueur a rangé, puis le reste. */
export function ranger(cases: readonly CaseBarre[], ordre: readonly string[]): CaseBarre[] {
  const place = (c: CaseBarre): number => { if (c.emplacement === 0) return -1; const i = ordre.indexOf(c.objet?.ref ?? c.id); return i < 0 ? ordre.length : i; };
  return cases.map((c, i) => ({ c, i, p: place(c) })).sort((a, b) => a.p - b.p || a.i - b.i).map(x => x.c);
}

/** Au-delà, la barre passe sur deux rangées. */
const RANGEE = 6;

export type Marque = { genre: 'relance' | 'plein' | 'reste' | 'objet'; texte: string } | null;
/** Le repère écrit sur une case : tours à attendre, plafond atteint, lancers qui restent ce tour, quantité d'un objet. */
export function marque(c: CaseBarre): Marque {
  if (c.objet) return { genre: 'objet', texte: `× ${c.objet.reste}` };
  if (c.relance > 0) return { genre: 'relance', texte: String(c.relance) };
  if (c.raison && /plafond atteint|pièges posés|place pour un Commis/.test(c.raison)) return { genre: 'plein', texte: 'plein' };
  if (c.parTour > 0 && c.lancesCeTour > 0) return { genre: 'reste', texte: `${Math.max(0, c.parTour - c.lancesCeTour)}/${c.parTour}` };
  return null;
}
const RAPPEL: Record<string, string> = { F: 'Flambée', E: 'Eaudace', T: 'Terroir', S: 'Soufflé', C: 'Éclair', N: 'neutre' };
export const nomElement = (e: string): string => RAPPEL[e] ?? 'neutre';
export const texteRayon = (r: CaseBarre['rayon']): string => (r.max === 0 ? 'sur soi' : r.max === 1 && r.min <= 1 ? 'au contact' : r.min === r.max ? `Rayon ${r.max}` : `Rayon ${r.min} à ${r.max}`);

interface Gestes { choisir(c: CaseBarre): void; fiche(c: CaseBarre): void }

export function creerBarre(g: Gestes): { racine: HTMLElement; maj(c: Combattant, cases: CaseBarre[], choisi: string | null): void; toucher(n: number): void } {
  const racine = h('div.sorts', { role: 'group', 'aria-label': 'Sorts et objets' }), redessiner = partie(racine), boutons = new Map<string, HTMLElement>();
  let vues = new Map<string, CaseBarre>();
  // S'il reste des sorts à droite ou à gauche, le bord s'estompe.
  const bords = () => { const m = racine.scrollWidth - racine.clientWidth; poserAttribut(racine, 'data-bords', m < 4 ? null : racine.scrollLeft < 4 ? 'suite' : racine.scrollLeft > m - 4 ? 'debut' : 'deux'); };
  racine.addEventListener('scroll', bords, { passive: true });
  new ResizeObserver(bords).observe(racine);

  const icone = (c: CaseBarre, qui: Combattant): HTMLElement => {
    if (c.objet) return D.existe('objet', c.objet.ref) ? iconeObjet(D.objet(c.objet.ref), 44) : iconeUi('menu-boutique', 44);
    const s = qui.sorts.find(x => x.id === c.id);
    return s ? iconeSort(s, 46) : iconeUi('ui-epee', 44);
  };
  const dessiner = (c: CaseBarre, qui: Combattant): HTMLElement => {
    const b = h('button', { class: `sort sort--${c.objet ? 'objet' : 'sort'}`, type: 'button', style: { '--el': `var(--${c.element})` }, data: { cle: `sort-${c.id}` }, onclick: () => g.choisir(vues.get(c.id)!) },
      h('span.sort__image', null, icone(c, qui)), qui.sorts.some(s => s.id === c.id && s.declinaisonDe) ? h('span.sort__declinaison', { 'aria-hidden': 'true' }) : null,
      h('span.sort__cm', null, c.cm), h('span.sort__marque', { hidden: true }));
    appuiLong(b, () => g.fiche(vues.get(c.id)!));
    infobulle(b, () => { const v = vues.get(c.id)!; return [h('strong', null, v.nom), h('p', null, `${v.cm} CM${v.objet ? '' : `, ${texteRayon(v.rayon)}`}`), v.raison ? h('p', null, v.raison) : null]; });
    return b;
  };

  return {
    racine,
    maj(qui, cases, choisi) {
      vues = new Map(cases.map(c => [c.id, c]));
      if (redessiner(`${qui.id}:${cases.map(c => c.id).join()}`, () => { boutons.clear(); return cases.map(c => { const b = dessiner(c, qui); boutons.set(c.id, b); return b; }); })) { racine.dataset.rangees = cases.length > RANGEE ? '2' : '1'; requestAnimationFrame(bords); }
      for (const c of cases) {
        const b = boutons.get(c.id)!, m = marque(c), e = b.querySelector<HTMLElement>('.sort__marque')!, cher = !!c.raison && /^Pas assez de coups de main/.test(c.raison);
        poserAttribut(b, 'aria-pressed', String(c.id === choisi || c.objet?.ref === choisi));
        poserAttribut(b, 'aria-disabled', c.disponible ? null : 'true');
        poserAttribut(b, 'data-cher', cher ? 'oui' : null);
        poserAttribut(b, 'data-marque', m?.genre ?? null);
        poserAttribut(b, 'aria-label', `${c.nom}, ${c.cm} CM${c.objet ? '' : `, ${nomElement(c.element)}, ${texteRayon(c.rayon)}`}${c.raison ? `. ${c.raison}` : ''}`);
        poserTexte(b.querySelector('.sort__cm')!, String(c.cm));
        e.hidden = !m;
        if (m) poserTexte(e, m.texte);
      }
    },
    toucher(n) { [...boutons.values()][n]?.click(); }
  };
}

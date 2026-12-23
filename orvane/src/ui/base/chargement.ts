// Le voile de chargement : ce qui se prépare, et où l'on en est.
import { h } from '../dom';
import { fr } from '../composants';
import { couche } from './couches';

let voile: HTMLElement | null = null;

export function chargement(texte: string | null, part?: number): void {
  if (texte === null) {
    if (!voile) return;
    const v = voile;
    voile = null;
    v.classList.add('part');
    setTimeout(() => v.remove(), 320);
    return;
  }
  if (!voile) {
    voile = h('div.chargement', { role: 'progressbar', 'aria-valuemin': 0, 'aria-valuemax': 100 },
      h('img.chargement__toque', { src: './ressources/ui/toque-or.webp', alt: '' }), h('p.chargement__texte'), h('div.chargement__barre', null, h('span')));
    couche('attente').append(voile);
  }
  voile.querySelector('.chargement__texte')!.textContent = fr(texte);
  const barre = voile.querySelector<HTMLElement>('.chargement__barre')!, p = part === undefined ? null : Math.round(100 * Math.min(1, Math.max(0, part)));
  barre.classList.toggle('chargement__barre--sans-fin', p === null);
  barre.firstElementChild!.setAttribute('style', p === null ? '' : `width:${p}%`);
  if (p === null) voile.removeAttribute('aria-valuenow'); else voile.setAttribute('aria-valuenow', String(p));
}
